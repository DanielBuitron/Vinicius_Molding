"""Payment dates, calendar entries and automatic reminders."""

import re
from datetime import datetime, time, timedelta, timezone
from email.message import EmailMessage

import campaigns
import operations


COLOMBIA = timezone(timedelta(hours=-5))
CHANNELS = ("panel", "email", "whatsapp")


def local_now():
    return datetime.now(COLOMBIA)


def money(amount):
    return "$" + f"{amount:,}".replace(",", ".")


def contact_channel(customer, channel):
    if channel == "email":
        return customer.get("email") or ""
    if channel == "whatsapp":
        digits = operations.phone_key(customer.get("phone", ""))
        if len(digits) == 10 and digits.startswith("3"):
            return "57" + digits
        return digits if 11 <= len(digits) <= 15 else ""
    return ""


def customer_channel(customer, value):
    if value not in CHANNELS:
        raise operations.OperationError(400, "Elige el canal de los avisos de cobro.")
    if value != "panel" and not contact_channel(customer, value):
        raise operations.OperationError(400, "La ficha necesita un correo o celular válido para ese canal.")
    return value


def calendar_entries(store, actor=None):
    customers = store.get("fieldCustomers", [])
    if actor is not None:
        customers = [row for row in customers if operations.can_review_customer_activity(row, actor)]
    customers = {row["id"]: row for row in customers}
    dues, reviews, undated = [], [], []
    for order in store.get("fieldOrders", []):
        customer = customers.get(order["customerId"])
        if not customer:
            continue
        summary = operations.order_summary(order)
        common = {"customerId": customer["id"], "siteName": order["siteName"], "orderId": order["id"]}
        balance = summary["balance"]
        if balance <= 0:
            continue
        open_dues = [due for due in summary["dues"] if due["balance"] > 0]
        for due in open_dues:
            dues.append({**common, **due, "id": f'{order["id"]}-{due["index"]}',
                         "automation": due.get("automatic", order.get("automaticCollection", False))})
        unplanned = balance - sum(due["balance"] for due in open_dues)
        if order["mode"] == "venta" and unplanned > 0:
            undated.append({**common, "balance": unplanned})
        if order["mode"] == "consignacion" and order.get("reviewOn"):
            reviews.append({**common, "id": order["id"] + "-revision", "dueOn": order["reviewOn"]})
    key = lambda item: (item["dueOn"], item["id"])
    return {"dues": sorted(dues, key=key), "reviews": sorted(reviews, key=key), "undated": undated}


def assign_date(store, actor, order, body):
    summary = operations.order_summary(order)
    current = sum(due["amount"] for due in order["commitments"])
    missing = summary["balance"] - sum(due["balance"] for due in summary["dues"])
    if order["mode"] != "venta" or missing <= 0:
        raise operations.OperationError(409, "Este pedido ya tiene fecha para todo el saldo.")
    day = operations.iso_date(body.get("dueOn"))
    earliest = max([order["deliveredOn"], *(due["dueOn"] for due in order["commitments"])])
    if day < earliest:
        raise operations.OperationError(400, f"La fecha acordada debe ser el {earliest} o una posterior.")
    order["commitments"].append({"dueOn": day, "amount": order["total"] - current, "automatic": True})
    operations.audit(store, actor, "cobro.agendar", order["id"])
    return operations.order_summary(order)


def notice_key(entry, phase):
    return entry["id"] + ":" + phase


def notice_title(phase):
    return {"scheduled": "Cobro agendado", "due": "Vencimiento de cobro", "review": "Revisión de consignación"}[phase]


def plan_notices(store, now=None):
    now = now or local_now()
    today = now.date().isoformat()
    entries = calendar_entries(store)
    upcoming = {row["id"]: row for row in entries["dues"] + entries["reviews"]}
    customers = {row["id"]: row for row in store.get("fieldCustomers", [])}
    notices = store.setdefault("collectionNotices", {})
    changed = False
    for entry in entries["dues"] + entries["reviews"]:
        review = entry["id"].endswith("-revision")
        if entry["dueOn"] < today or (entry["dueOn"] == today and now.time() >= time(9)):
            phase = "review" if review else "due"
        elif not review and entry["automation"] and entry["dueOn"] >= today:
            phase = "scheduled"
        else:
            continue
        customer = customers[entry["customerId"]]
        channel = customer.get("collectionChannel", "panel")
        external = bool(not review and entry["automation"] and contact_channel(customer, channel)
                        and (phase != "scheduled" or entry["dueOn"] > today))
        key = notice_key(entry, phase)
        if key in notices:
            notice = notices[key]
            if notice["state"] in ("panel", "pendiente") and notice["channel"] != channel:
                notice.update(channel=channel, state="pendiente" if external else "panel")
                changed = True
            continue
        notices[key] = {"entryId": entry["id"], "phase": phase, "customerId": customer["id"],
                        "at": now.astimezone(timezone.utc).isoformat(), "readBy": [],
                        "state": "pendiente" if external else "panel", "channel": channel}
        changed = True
    for key, notice in notices.items():
        entry = upcoming.get(notice["entryId"])
        if notice["state"] == "pendiente" and (
                not entry or (notice["phase"] == "scheduled" and notice_key(entry, "due") in notices)):
            notice["state"] = "omitido"
            changed = True
    return changed


def visible_notices(store, actor, entries=None):
    entries = entries or calendar_entries(store, actor)
    upcoming = {item["id"]: item for item in entries["dues"] + entries["reviews"]}
    notes = []
    for key, record in store.get("collectionNotices", {}).items():
        due = upcoming.get(record["entryId"])
        if not due or record["state"] == "omitido":
            continue
        if record["phase"] == "scheduled" and notice_key(due, "due") in store["collectionNotices"]:
            continue
        body = f'{due["siteName"]} · {due["dueOn"]}'
        if "balance" in due:
            body += " · " + money(due["balance"])
        notes.append({"id": "cobro:" + key, "type": "cobro", "title": notice_title(record["phase"]), "body": body,
                      "at": record["at"], "read": actor["id"] in record["readBy"], "delivery": record["state"],
                      "href": "#/panel/clientes/" + due["customerId"]})
    return sorted(notes, key=lambda item: item["at"], reverse=True)[:80]


def mark_read(store, actor, note_id=None):
    visible = {note["id"] for note in visible_notices(store, actor)}
    for key, record in store.get("collectionNotices", {}).items():
        full_id = "cobro:" + key
        if full_id in visible and (note_id is None or full_id == note_id) and actor["id"] not in record["readBy"]:
            record["readBy"].append(actor["id"])


def calendar_feed(entries, updated):
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vinicius Molding//Agenda de cobros//ES",
             "CALSCALE:GREGORIAN", "X-WR-CALNAME:Agenda de Vinicius"]
    stamp = updated.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    for entry in entries["dues"] + entries["reviews"]:
        title = "Vencimiento Vinicius" if "balance" in entry else "Revision Vinicius"
        lines.extend(["BEGIN:VEVENT", f'UID:{entry["id"]}@vinicius',
                      "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + entry["dueOn"].replace("-", ""),
                      "SUMMARY:" + title, "CLASS:PRIVATE", "TRANSP:TRANSPARENT", "END:VEVENT"])
    return ("\r\n".join([*lines, "END:VCALENDAR", ""])).encode("utf-8")


def send_notice(notice, entry, customer, settings, whatsapp):
    channel = notice["channel"]
    address = contact_channel(customer, channel)
    name = customer["name"]
    ref = entry["orderId"][-8:].upper()
    day = entry["dueOn"]
    balance = money(entry["balance"]) + " COP"
    phase = notice["phase"]
    if channel == "email":
        email = EmailMessage()
        email["From"] = campaigns.smtp_settings()["from"]
        email["To"] = address
        email["Subject"] = "Vinicius Molding · " + notice_title(phase)
        summary = f"El saldo pendiente del pedido {ref} es {balance}. La fecha acordada es el {day}."
        email.set_content(f"Hola {name}.\n\n{summary}\n\nSi ya realizaste el pago, puedes compartir el comprobante con el equipo de Vinicius Molding.")
        campaigns.send_email(email)
    elif channel == "whatsapp":
        template = settings[phase]
        language = settings["language"]
        if not re.fullmatch(r"[a-z0-9_]+", template) or not re.fullmatch(r"[a-z]{2,3}(?:_[A-Z]{2})?", language):
            raise ValueError("Plantilla de cobros inválida.")
        job = {"template": template, "language": language, "variables": [name, day, balance, ref]}
        campaigns.deliver_whatsapp(job, {"name": name, "address": address, "locality": ""}, whatsapp)
