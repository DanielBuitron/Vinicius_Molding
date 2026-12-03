"""Segmented, opt-in email and WhatsApp campaigns."""

import hashlib
import json
import os
import re
import secrets
import smtplib
import ssl
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage

from operations import OperationError, phone_key, stamp, text
from campaign_media import media_file


PERMISSION = {"whatsapp": "allowWhatsAppCampaigns", "email": "allowEmailCampaigns"}


def locality_key(value):
    return "".join(ch for ch in unicodedata.normalize("NFKD", value.casefold()) if not unicodedata.combining(ch)).strip()


def campaign_input(body, attachments=()):
    channel = body.get("channel")
    scope = body.get("scope")
    if channel == "whatsapp" and body.get("transport") == "session":
        source = body.get("source")
        if source not in ("customers", "contacts"):
            raise OperationError(400, "Selecciona clientes de Vinicius o contactos de WhatsApp.")
        if source == "contacts" and body.get("contactPermission") not in (True, "1"):
            raise OperationError(400, "Confirma que los contactos autorizaron el envío comercial.")
        message = text(body, "message", 3000, required=not attachments)
        selected = body.get("contactIds", [])
        if not isinstance(selected, list) or len(selected) > 5000 or any(
                not isinstance(jid, str) or not re.fullmatch(r"\d{1,24}@(s\.whatsapp\.net|lid)", jid) for jid in selected):
            raise OperationError(400, "La selección de contactos no es válida.")
        return {"channel": channel, "transport": "session", "source": source,
                "title": text(body, "title", 100, required=True), "message": message,
                "scope": "general", "locality": text(body, "locality", 100) if source == "customers" else "",
                "department": text(body, "department", 100) if source == "customers" else "",
                "contactIds": sorted(set(selected)) if source == "contacts" else [], "attachments": attachments}
    if channel not in PERMISSION or scope not in ("general", "ciudad", "pueblo"):
        raise OperationError(400, "Selecciona el canal y el tipo de segmentación.")
    locality = text(body, "locality", 100) if scope != "general" else ""
    details = {"channel": channel, "scope": scope, "locality": locality, "title": text(body, "title", 100, required=True)}
    if channel == "email":
        details.update(subject=text(body, "subject", 120, required=True), message=text(body, "message", 4000, required=True))
        if any(ch in details["subject"] for ch in "\r\n"):
            raise OperationError(400, "El asunto debe ir en una sola línea.")
    else:
        language = text(body, "language", 12, required=True)
        variables = text(body, "variables", 1200).splitlines()
        if not re.fullmatch(r"[a-z]{2,3}(?:_[A-Z]{2})?", language):
            raise OperationError(400, "Revisa el nombre y el idioma de la plantilla de Meta.")
        if len(variables) > 10 or any(len(row.strip()) > 120 for row in variables):
            raise OperationError(400, "Usa hasta 10 variables de 120 caracteres por línea.")
        details.update(language=language, variables=[item.strip() for item in variables if item.strip()])
        if attachments:
            templates = {kind: template_name(body, key) for kind, key in (("image", "imageTemplate"), ("video", "videoTemplate"))
                         if any(item["mime"].startswith(kind + "/") for item in attachments)}
            details["templates"] = templates
        else:
            details["template"] = template_name(body, "template")
    if attachments:
        details["attachments"] = attachments
    return details


def template_name(body, key):
    name = text(body, key, 100)
    if not re.fullmatch(r"[a-z0-9_]+", name):
        labels = {"template": "", "imageTemplate": " con encabezado de imagen", "videoTemplate": " con encabezado de video"}
        raise OperationError(400, "Indica el nombre de la plantilla aprobada" + labels[key] + ".")
    return name


def messages_per_recipient(job):
    return max(1, len(job.get("attachments", []))) if job["channel"] == "whatsapp" else 1


def address(customer, channel):
    if not customer.get(PERMISSION[channel]):
        return ""
    if channel == "email":
        return (customer.get("email") or "").strip().casefold()
    value = re.sub(r"\D", "", customer.get("phone") or "")
    if len(value) == 10 and value.startswith("3"):
        value = "57" + value
    return value if 11 <= len(value) <= 15 else ""


def campaign_audience(customers, draft):
    rows = []
    seen = set()
    for customer in customers:
        recipient = address(customer, draft["channel"])
        if not recipient or recipient in seen:
            continue
        sites = customer.get("sites", [])
        if draft.get("transport") == "session":
            department = locality_key(draft.get("department", ""))
            city = locality_key(draft["locality"])
            sites = [site for site in sites if
                     (not department or locality_key(site.get("department") or "") == department) and
                     (not city or locality_key(site.get("city") or "") == city)]
            if (department or city) and not sites:
                continue
        if draft["scope"] != "general":
            locality = locality_key(draft["locality"])
            sites = [site for site in sites if site.get("kind", "ciudad") == draft["scope"] and
                     (not locality or locality_key(site.get("city") or "") == locality)]
            if not sites:
                continue
        rows.append({"customerId": customer["id"], "name": customer["name"], "address": recipient,
                     "locality": sites[0].get("city", "") if sites else "", "state": "pendiente"})
        seen.add(recipient)
    return rows


def linked_audience(customers, draft, contacts, opt_out):
    if draft["source"] == "customers":
        return [row for row in campaign_audience(customers, draft) if phone_key(row["address"]) not in opt_out]
    approved = set(draft["contactIds"])
    declined = {address({**item, "allowWhatsAppCampaigns": True}, "whatsapp")
                for item in customers if not item.get("allowWhatsAppCampaigns")}
    declined.discard("")
    rows = []
    seen = set()
    for item in sorted(contacts, key=lambda contact: contact["jid"]):
        jid = item["jid"]
        phone = item.get("phone", "")
        target = phone or jid
        if jid not in approved or jid in opt_out or phone_key(phone) in opt_out or phone in declined or target in seen:
            continue
        seen.add(target)
        rows.append({"customerId": jid, "name": item["name"], "address": target, "jid": jid,
                     "locality": "", "state": "pendiente"})
    return rows


def fingerprint(draft, audience):
    data = json.dumps([draft, audience], sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(data).hexdigest()


def campaign_summary(job):
    state = ("Enviando" if any(row["state"] == "enviando" for row in job["recipients"]) else
             "En cola" if any(row["state"] == "pendiente" for row in job["recipients"]) else "Finalizada")
    return {"id": job["id"], "title": job["title"], "channel": job["channel"], "scope": job["scope"],
            "source": job.get("source", ""), "department": job.get("department", ""),
            "locality": job["locality"], "createdAt": job["createdAt"], "status": state,
            "total": len(job["recipients"]), "sent": sum(row["state"] == "enviado" for row in job["recipients"]),
            "failed": sum(row["state"] == "fallido" for row in job["recipients"]),
            "uncertain": sum(row["state"] == "incierto" for row in job["recipients"]),
            "skipped": sum(row["state"] == "omitido" for row in job["recipients"]),
            "partial": sum(row["state"] == "parcial" for row in job["recipients"]),
            "attachments": len(job.get("attachments", [])), "messagesPerRecipient": messages_per_recipient(job)}


def make_job(draft, audience, request_id, actor):
    return {**draft, "id": request_id, "createdAt": stamp(), "createdBy": actor["id"], "recipients": audience}


def smtp_settings():
    return {name: os.environ.get("VM_SMTP_" + name.upper(), "").strip()
            for name in ("host", "port", "security", "user", "password", "from")}


def readiness(whatsapp):
    smtp = smtp_settings()
    return {"whatsapp": bool(whatsapp["token"] and whatsapp["phoneNumberId"]),
            "email": bool(smtp["host"] and smtp["from"])}


def personalize(value, recipient):
    return value.replace("{nombre}", recipient["name"]).replace("{localidad}", recipient["locality"])


def deliver_email(job, recipient, unsubscribe_url, folder=None):
    settings = smtp_settings()
    message = EmailMessage()
    message["From"] = settings["from"]
    message["To"] = recipient["address"]
    message["Subject"] = personalize(job["subject"], recipient)
    message["List-Unsubscribe"] = "<" + unsubscribe_url + ">"
    message.set_content(personalize(job["message"], recipient) + "\n\nDejar de recibir correos: " + unsubscribe_url)
    for item in job.get("attachments", []):
        kind, subtype = item["mime"].split("/")
        message.add_attachment(media_file(folder, item["id"]).read_bytes(), maintype=kind,
                               subtype=subtype, filename=item["name"])
    send_email(message)


def send_email(message):
    settings = smtp_settings()
    security = settings["security"] or "starttls"
    if security not in ("starttls", "ssl"):
        raise ValueError("El correo requiere STARTTLS o SSL.")
    port = int(settings["port"] or (465 if security == "ssl" else 587))
    context = ssl.create_default_context()
    if security == "ssl":
        connection = smtplib.SMTP_SSL(settings["host"], port, timeout=15, context=context)
    else:
        connection = smtplib.SMTP(settings["host"], port, timeout=15)
    with connection as client:
        if security == "starttls":
            client.starttls(context=context)
        if settings["user"]:
            client.login(settings["user"], settings["password"])
        client.send_message(message)


def deliver_whatsapp(job, recipient, settings, media=None):
    kind, media_id = media if media else (None, None)
    name = job["templates"][kind] if kind else job["template"]
    template = {"name": name, "language": {"code": job["language"]}}
    components = []
    if media:
        components.append({"type": "header", "parameters": [{"type": kind, kind: {"id": media_id}}]})
    if job["variables"]:
        components.append({"type": "body", "parameters": [
            {"type": "text", "text": personalize(value, recipient)} for value in job["variables"]
        ]})
    if components:
        template["components"] = components
    payload = {"messaging_product": "whatsapp", "to": recipient["address"], "type": "template", "template": template}
    data = meta_request(settings, "messages", json.dumps(payload).encode("utf-8"), "application/json")
    if not data.get("messages"):
        raise ValueError("Meta no confirmó la recepción del mensaje.")


def upload_whatsapp_media(settings, folder, item):
    return upload_meta_file(settings, media_file(folder, item["id"]), item["mime"])


def upload_meta_file(settings, path, mime):
    boundary = "Vinicius" + secrets.token_hex(12)
    extension = mime.split("/", 1)[1]
    prefix = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="messaging_product"\r\n\r\nwhatsapp\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="type"\r\n\r\n{mime}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="vinicius.{extension}"\r\n'
        f'Content-Type: {mime}\r\n\r\n'
    ).encode("ascii")
    data = prefix + path.read_bytes() + f"\r\n--{boundary}--\r\n".encode("ascii")
    result = meta_request(settings, "media", data, "multipart/form-data; boundary=" + boundary)
    media_id = result.get("id")
    if not isinstance(media_id, str) or not media_id:
        raise ValueError("Meta no confirmó la carga del archivo.")
    return media_id


def meta_request(settings, resource, data, content_type):
    version = os.environ.get("VM_META_GRAPH_VERSION", "v23.0")
    if not re.fullmatch(r"v\d+\.\d+", version):
        raise ValueError("Versión de Meta inválida.")
    endpoint = f"https://graph.facebook.com/{version}/{urllib.parse.quote(settings['phoneNumberId'], safe='')}/{resource}"
    request = urllib.request.Request(endpoint, data=data, method="POST",
                                     headers={"Authorization": "Bearer " + settings["token"], "Content-Type": content_type})
    with urllib.request.urlopen(request, timeout=45 if resource == "media" else 20) as response:
        return json.load(response)
