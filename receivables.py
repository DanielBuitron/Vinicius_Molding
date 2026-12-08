"""Payment dates, calendar entries and automatic reminders."""

import hashlib
import re
from datetime import date, datetime, time, timedelta, timezone
from email.headerregistry import Address
from email.message import EmailMessage
from email.utils import format_datetime, make_msgid
from urllib.parse import quote

import campaigns
import operations


COLOMBIA = timezone(timedelta(hours=-5))
CHANNELS = ("panel", "email", "whatsapp", "both")
DELIVERY_CHANNELS = ("whatsapp", "email")
DELIVERY_CLAIMED = {"enviando", "enviado", "incierto"}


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
    if value == "both" and not all(contact_channel(customer, channel) for channel in DELIVERY_CHANNELS):
        raise operations.OperationError(400, "Completa el correo y el número de WhatsApp del cliente para usar ambos canales.")
    if value in DELIVERY_CHANNELS and not contact_channel(customer, value):
        raise operations.OperationError(400, "La ficha necesita un correo o celular válido para ese canal.")
    return value


def collection_channel(customer):
    return customer.get("collectionChannel") or ("whatsapp" if contact_channel(customer, "whatsapp") else "panel")


def collection_channels(customer):
    preference = collection_channel(customer)
    if preference == "both":
        return DELIVERY_CHANNELS
    return (preference,) if preference in DELIVERY_CHANNELS else ()


def manual_state(store, entry_id, day):
    record = store.get("collectionManualReminders", {}).get(entry_id, {})
    return record.get("state", "") if record.get("day") == day else ""


def automatic_states(store, day):
    states = {}
    for notice in store.get("collectionNotices", {}).values():
        channel = notice["channel"]
        if (day not in (notice.get("attemptDay"), notice.get("noticeOn")) or channel not in DELIVERY_CHANNELS or
                notice["state"] in ("panel", "omitido")):
            continue
        entry_ids = (notice.get("attemptEntryIds", notice["entryIds"])
                     if notice["phase"] == "reminder" else [notice["entryId"]])
        for item in entry_ids:
            per_channel = states.setdefault(item, {})
            if per_channel.get(channel) not in DELIVERY_CLAIMED:
                per_channel[channel] = notice["state"]
    return states


def calendar_mailbox(value):
    if not isinstance(value, str) or not value.strip():
        return ""
    try:
        address = Address(addr_spec=value.strip())
    except (IndexError, ValueError):
        return ""
    return address.addr_spec if address.domain and address.username and address.addr_spec.isascii() else ""


def calendar_sender(settings):
    if not settings.get("host") or not settings.get("from"):
        return ""
    message = EmailMessage()
    try:
        message["From"] = settings["from"]
        addresses = message["From"].addresses
    except (TypeError, ValueError):
        return ""
    return calendar_mailbox(addresses[0].addr_spec) if len(addresses) == 1 else ""


def invitation_event(entry, customer, now, previous=None):
    email = calendar_mailbox(customer.get("email"))
    if not entry["automation"] or not email or customer.get("collectionChannel") == "panel":
        return None
    due = date.fromisoformat(entry["dueOn"])
    today = now.date()
    reminders = reminder_dates(entry, today)
    if due > today or (due == today and now.time() < time(9)):
        day = due.isoformat()
    elif previous and previous["dueOn"] == entry["dueOn"] and previous["email"] == email:
        day = previous["day"]
    else:
        first_day = today if now.time() < time(9) else today + timedelta(days=1)
        day = next((value.isoformat() for value in reminder_dates(entry, first_day) if value >= first_day), "")
    if not day:
        return None
    return {"id": entry["id"], "email": email, "dueOn": entry["dueOn"], "day": day,
            "alarms": [value.isoformat() for value in reminders if value < due]}


def calendar_invitation_state(store, entry, customer, now, sender):
    prior = store.get("collectionInvitations", {}).get(entry["id"], {})
    previous = prior_invitation_event(prior, now)
    event = invitation_event(entry, customer, now, previous)
    if not event:
        return {}
    state = "pendiente" if sender else "sin_correo"
    if previous == event and (not sender or prior.get("organizer") == sender):
        state = prior["state"]
    return {"calendarInviteState": state, "calendarInviteDay": event["day"]}


def prior_invitation_event(prior, now):
    if prior.get("method") != "REQUEST":
        return None
    event = prior["event"]
    if prior["state"] == "pendiente" and event_timestamp(event["day"]) <= now:
        return None
    return event


def reminder_dates(entry, as_of):
    due = date.fromisoformat(entry["dueOn"])
    frequency = entry["frequency"]
    if frequency in operations.CREDIT_MONTHS:
        delivered = date.fromisoformat(entry["deliveredOn"])
        dates = {delivered + timedelta(days=22), due - timedelta(days=3)}
    else:
        dates = {due - timedelta(days=offset)
                 for offset in range(1, operations.CREDIT_REMINDER_DAYS.get(frequency, 0) + 1)}
    if entry["followUntilPaid"] and as_of >= due:
        elapsed = max(2, (as_of - due).days)
        dates.add(due + timedelta(days=elapsed + elapsed % 2))
    return sorted(dates)


def calendar_entries(store, actor=None, *, as_of=None, sender=None):
    now = local_now()
    as_of = as_of or now.date()
    customers = {row["id"]: row for row in store.get("fieldCustomers", [])}
    states = automatic_states(store, as_of.isoformat()) if actor is not None else {}
    if sender is None:
        sender = calendar_sender(campaigns.smtp_settings()) if actor is not None else ""
    dues, reviews, undated, reminders = [], [], [], []
    for order in store.get("fieldOrders", []):
        customer = customers.get(order["customerId"])
        if not customer or (actor is not None and not operations.can_view_field_order(order, customer, actor)):
            continue
        summary = operations.order_summary(order)
        common = {"customerId": customer["id"], "customerName": customer["name"],
                  "siteName": order["siteName"], "orderId": order["id"],
                  "deliveredOn": order["deliveredOn"]}
        if order.get("terms") == "consignacion":
            if order["merchandiseRemaining"]:
                reviews.append({**common, "id": order["id"] + "-revision", "dueOn": order["reviewOn"],
                                "merchandiseRemaining": order["merchandiseRemaining"]})
            continue
        balance = summary["balance"]
        if balance <= 0:
            continue
        open_dues = [due for due in summary["dues"] if due["balance"] > 0]
        for due in open_dues:
            frequency = order.get("frequency", "")
            follow_until_paid = order.get("terms") == "saldo" or frequency in operations.CREDIT_MONTHS
            entry = {**common, **due, "id": f'{order["id"]}-{due["index"]}', "frequency": frequency,
                     "followUntilPaid": follow_until_paid, "terms": order.get("terms", ""),
                     "automation": due.get("automatic", order.get("automaticCollection", False))}
            if actor is not None:
                entry["canRecordPayment"] = operations.can_record_field_payment(order, actor)
                entry["reminderPhone"] = contact_channel(customer, "whatsapp")
                entry["reminderChannel"] = collection_channel(customer)
                entry["reminderChannels"] = collection_channels(customer)
                entry["manualReminderState"] = manual_state(store, entry["id"], as_of.isoformat())
                channel_states = states.get(entry["id"], {})
                entry["automaticReminderStates"] = channel_states
                entry["automaticReminderState"] = channel_states.get(entry["reminderChannel"], "")
                entry.update(calendar_invitation_state(store, entry, customer, now, sender))
            dues.append(entry)
            reminders.extend({**entry, "noticeOn": day.isoformat()} for day in reminder_dates(entry, as_of))
        unplanned = balance - sum(due["balance"] for due in open_dues)
        if order["mode"] == "venta" and unplanned > 0:
            undated.append({**common, "balance": unplanned})
        if order["mode"] == "consignacion" and order.get("reviewOn"):
            reviews.append({**common, "id": order["id"] + "-revision", "dueOn": order["reviewOn"]})
    key = lambda item: (item["dueOn"], item["id"])
    return {"dues": sorted(dues, key=key), "reviews": sorted(reviews, key=key), "undated": undated,
            "reminders": sorted(reminders, key=lambda row: (row["noticeOn"], row["dueOn"], row["id"]))}


def claim_calendar_invitation(store, now, sender):
    records = store.setdefault("collectionInvitations", {})
    entries = {row["id"]: row for row in calendar_entries(store, as_of=now.date())["dues"]}
    customers = {row["id"]: row for row in store.get("fieldCustomers", [])}
    for entry_id in dict.fromkeys([*records, *entries]):
        prior = records.get(entry_id, {})
        if prior.get("state") == "enviando":
            continue
        entry = entries.get(entry_id)
        previous = prior_invitation_event(prior, now)
        target = invitation_event(entry, customers[entry["customerId"]], now, previous) if entry else None
        active = prior.get("active")
        if active and active["organizer"] == sender and (not target or target["email"] != active["event"]["email"]):
            method, event = "CANCEL", active["event"]
        elif target:
            method, event = "REQUEST", target
        else:
            continue
        same = (method, event, sender) == (prior.get("method"), prior.get("event"), prior.get("organizer"))
        if same:
            retry_at = prior.get("retryAt")
            if prior["state"] != "pendiente" or not retry_at or datetime.fromisoformat(retry_at) > now:
                continue
        sequence = prior["sequence"] if same else prior.get("sequence", -1) + 1
        record = {"event": event, "method": method, "organizer": sender, "state": "enviando",
                  "sequence": sequence, "active": active,
                  "attempts": (prior.get("attempts", 0) if same else 0) + 1}
        records[entry_id] = record
        return record
    return None


def complete_calendar_invitation(record, state):
    if record["method"] == "REQUEST" and state in ("enviado", "incierto"):
        record["active"] = {"event": record["event"], "organizer": record["organizer"]}
    if record["method"] == "CANCEL" and state == "enviado":
        record.update(state="cancelado", active=None)
    else:
        record["state"] = state


def event_timestamp(day):
    return datetime.combine(date.fromisoformat(day), time(9), COLOMBIA).astimezone(timezone.utc)


def invitation_calendar(event, now, *, method, organizer, sequence):
    label = "Recordatorio de pago Vinicius Molding"
    reason = "Fecha de pago registrada: " + date.fromisoformat(event["dueOn"]).strftime("%d/%m/%Y")
    utc = "%Y%m%dT%H%M%SZ"
    start = event_timestamp(event["day"])
    identity = "\n".join((event["id"], event["email"], organizer))
    uid = hashlib.sha256(identity.encode()).hexdigest()[:32] + "@viniciusmolding.com"
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vinicius Molding//Cobros//ES", "CALSCALE:GREGORIAN"]
    lines.append("METHOD:" + method)
    lines.extend(["BEGIN:VEVENT", "UID:" + uid, "DTSTAMP:" + now.astimezone(timezone.utc).strftime(utc),
                  "DTSTART:" + start.strftime(utc), "DTEND:" + (start + timedelta(minutes=15)).strftime(utc),
                  f"SEQUENCE:{sequence}", "SUMMARY:" + label, "DESCRIPTION:" + reason,
                  "CLASS:PRIVATE", "TRANSP:TRANSPARENT",
                  "STATUS:" + ("CANCELLED" if method == "CANCEL" else "CONFIRMED")])
    attendee = "ATTENDEE;RSVP=TRUE:" if method == "REQUEST" else "ATTENDEE:"
    lines.extend(["ORGANIZER:mailto:" + quote(organizer, safe="@"),
                  attendee + "mailto:" + quote(event["email"], safe="@")])
    if method != "CANCEL":
        for day in event["alarms"]:
            if event_timestamp(day) < now:
                continue
            lines.extend(["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + label,
                          "TRIGGER;VALUE=DATE-TIME:" + event_timestamp(day).strftime(utc), "END:VALARM"])
    lines.extend(["END:VEVENT", "END:VCALENDAR"])
    folded = []
    for line in lines:
        # All iCalendar fields above use ASCII. A continuation starts with one space.
        while len(line) > 75:
            folded.append(line[:75])
            line = " " + line[75:]
        folded.append(line)
    return "\r\n".join([*folded, ""]).encode("ascii")


def invitation_email(record, configured_from, now):
    event = record["event"]
    method = record["method"]
    message = EmailMessage()
    message["From"] = configured_from
    message["To"] = event["email"]
    message["Date"] = format_datetime(now)
    message["Message-ID"] = make_msgid(domain=record["organizer"].rsplit("@", 1)[1])
    day = date.fromisoformat(event["day"]).strftime("%d/%m/%Y")
    due = date.fromisoformat(event["dueOn"]).strftime("%d/%m/%Y")
    if method == "CANCEL":
        message["Subject"] = "Aviso de calendario cancelado · Vinicius Molding"
        message.set_content(f"Se canceló el recordatorio de pago que habíamos agendado para el {day}.")
    else:
        message["Subject"] = "Invitación de calendario · Vinicius Molding"
        message.set_content(f"Fecha de pago registrada: {due}.\n\n"
                            f"Te invitamos a agregar a tu calendario el recordatorio del {day} "
                            "a las 9:00 a. m., hora de Colombia.")
    data = invitation_calendar(event, now, method=method, organizer=record["organizer"], sequence=record["sequence"])
    message.add_alternative(data, maintype="text", subtype="calendar",
                           params={"method": method, "charset": "UTF-8", "component": "VEVENT"})
    return message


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
    return {"scheduled": "Cobro agendado", "due": "Vencimiento de cobro", "review": "Revisión de consignación",
            "reminder": "Recordatorio de cobro", "upcoming": "Cobro próximo"}[phase]


def notice_jobs(notices, key):
    yield notices[key]
    for channel in DELIVERY_CHANNELS:
        job = notices.get(key + ":" + channel)
        if job is not None:
            yield job


def plan_notice(notices, key, fields, channels):
    base = notices.get(key)
    changed = base is None
    if base is None:
        base = {"channel": channels[0] if channels else "panel", "state": "panel", "readBy": [], **fields}
        notices[key] = base
    for channel in channels:
        if channel != base["channel"] and key + ":" + channel not in notices:
            notices[key + ":" + channel] = {**fields, "noticeKey": key, "channel": channel,
                                            "state": "pendiente"}
            changed = True
    for job in notice_jobs(notices, key):
        if job["state"] not in ("panel", "pendiente"):
            continue
        state = "pendiente" if job["channel"] in channels else "panel"
        entry_ids = fields.get("entryIds")
        if job["state"] != state or (entry_ids is not None and job.get("entryIds") != entry_ids):
            job["state"] = state
            if entry_ids is not None:
                job["entryIds"] = entry_ids
            changed = True
    return changed


def plan_notices(store, now=None):
    now = now or local_now()
    today = now.date().isoformat()
    entries = calendar_entries(store, as_of=now.date())
    upcoming = {row["id"]: row for row in entries["dues"] + entries["reviews"]}
    customers = {row["id"]: row for row in store.get("fieldCustomers", [])}
    notices = store.setdefault("collectionNotices", {})
    changed = False
    horizon = (now.date() + timedelta(days=2)).isoformat()
    for entry in entries["dues"]:
        key = notice_key(entry, "upcoming")
        if today < entry["dueOn"] <= horizon and key not in notices:
            notices[key] = {"entryId": entry["id"], "phase": "upcoming", "customerId": entry["customerId"],
                            "at": now.astimezone(timezone.utc).isoformat(), "readBy": [],
                            "state": "panel", "channel": "panel"}
            changed = True
    for entry in entries["dues"] + entries["reviews"]:
        repeating = entry.get("frequency") or entry.get("followUntilPaid")
        review = entry["id"].endswith("-revision")
        if entry["dueOn"] < today or (entry["dueOn"] == today and now.time() >= time(9)):
            phase = "review" if review else "due"
        elif not repeating and not review and entry["automation"] and entry["dueOn"] >= today:
            phase = "scheduled"
        else:
            continue
        customer = customers[entry["customerId"]]
        explicit = bool(customer.get("collectionChannel"))
        external = (not repeating and not review and entry["automation"] and
                    (phase != "scheduled" or (entry["dueOn"] > today and explicit)) and
                    (entry["dueOn"] >= today or explicit))
        channels = tuple(channel for channel in collection_channels(customer)
                         if external and contact_channel(customer, channel))
        key = notice_key(entry, phase)
        changed |= plan_notice(notices, key, {"entryId": entry["id"], "phase": phase, "customerId": customer["id"],
                                             "at": now.astimezone(timezone.utc).isoformat()}, channels)
    daily = {}
    if now.time() >= time(9):
        for entry in entries["reminders"]:
            if entry["automation"] and entry["noticeOn"] == today:
                daily.setdefault(entry["customerId"], []).append(entry["id"])
    for customer_id, entry_ids in daily.items():
        key = f"recordatorio:{customer_id}:{today}"
        customer = customers[customer_id]
        channels = tuple(channel for channel in collection_channels(customer) if contact_channel(customer, channel))
        changed |= plan_notice(notices, key, {"entryIds": entry_ids, "phase": "reminder", "customerId": customer_id,
                                             "noticeOn": today, "at": now.astimezone(timezone.utc).isoformat()}, channels)
    for key, notice in notices.items():
        if notice["phase"] == "reminder":
            if notice["state"] == "pendiente" and (notice["noticeOn"] != today or notice["customerId"] not in daily):
                notice["state"] = "omitido"
                changed = True
            continue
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
    notices = store.get("collectionNotices", {})
    for key, record in notices.items():
        if record.get("noticeKey"):
            continue
        deliveries = {job["channel"]: job["state"] for job in notice_jobs(notices, key)
                      if job["channel"] in DELIVERY_CHANNELS and job["state"] not in ("panel", "omitido")}
        if actor["id"] in record.get("dismissedBy", []) or (
                record["state"] == "omitido" and not deliveries and record["phase"] not in ("due", "review")):
            continue
        payment = {}
        if record["phase"] == "reminder":
            dues = [upcoming[entry_id] for entry_id in record["entryIds"] if entry_id in upcoming]
            if not dues:
                continue
            body = " · ".join(f'{row["customerName"]} {row["dueOn"]}: {money(row["balance"])}' for row in dues)
            day = record["noticeOn"]
        else:
            due = upcoming.get(record["entryId"])
            if not due or (record["phase"] in ("scheduled", "upcoming") and notice_key(due, "due") in notices):
                continue
            body = f'{due["customerName"]} · {due["dueOn"]}'
            if "balance" in due:
                body += " · " + money(due["balance"])
            if due.get("canRecordPayment"):
                payment = {"paymentHref": f'#/panel/clientes/{due["customerId"]}?cobro={due["orderId"]}'}
            day = due["dueOn"]
        states = set(deliveries.values())
        delivery = "parcial" if len(states) > 1 else next(iter(states), "panel")
        notes.append({"id": "cobro:" + key, "type": "cobro", "title": notice_title(record["phase"]), "body": body, "day": day,
                      "at": record["at"], "read": actor["id"] in record["readBy"], "delivery": delivery, "deliveries": deliveries,
                      "href": "#/panel/cobros?fecha=" + day, **payment})
    return sorted(notes, key=lambda item: item["at"], reverse=True)[:80]


def manual_reminder_message(store, entry, customer, today):
    display_day = lambda value: date.fromisoformat(value).strftime("%d/%m/%Y")
    total = sum(operations.order_summary(order)["balance"] for order in store["fieldOrders"]
                if order["customerId"] == customer["id"])
    due = "Venció el" if entry["dueOn"] < today else "Fecha de pago:"
    return (f'Hola {customer["name"]}, te recordamos el pago pendiente con Vinicius Molding.\n\n'
            f'{due} {display_day(entry["dueOn"])}. Registro del {display_day(entry["deliveredOn"])}.\n'
            f'Valor a recoger: {money(entry["balance"])} COP. Saldo total pendiente: {money(total)} COP.\n\n'
            "Si ya pagaste, puedes compartirnos el comprobante. Gracias.")


def calendar_feed(entries, updated):
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vinicius Molding//Agenda de cobros//ES",
             "CALSCALE:GREGORIAN", "X-WR-CALNAME:Agenda de Vinicius"]
    stamp = updated.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    for entry in entries["dues"] + entries["reviews"]:
        title = "Vencimiento Vinicius" if "balance" in entry else "Revision Vinicius"
        lines.extend(["BEGIN:VEVENT", f'UID:{entry["id"]}@vinicius',
                      "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + entry["dueOn"].replace("-", ""),
                      "SUMMARY:" + title, "CLASS:PRIVATE", "TRANSP:TRANSPARENT", "END:VEVENT"])
    for entry in entries.get("reminders", []):
        day = entry["noticeOn"].replace("-", "")
        lines.extend(["BEGIN:VEVENT", f'UID:{entry["id"]}-{day}@vinicius', "DTSTAMP:" + stamp,
                      "DTSTART:" + day + "T140000Z", "SUMMARY:Recordatorio de cobro Vinicius",
                      "CLASS:PRIVATE", "TRANSP:TRANSPARENT", "BEGIN:VALARM", "TRIGGER:PT0S", "ACTION:DISPLAY",
                      "DESCRIPTION:Recordatorio de cobro Vinicius", "END:VALARM", "END:VEVENT"])
    return ("\r\n".join([*lines, "END:VCALENDAR", ""])).encode("utf-8")


def send_notice(notice, entry, customer, settings, whatsapp, linked_send=None, *, mail_from=None, mail_send=None):
    channel = notice["channel"]
    address = contact_channel(customer, channel)
    name = customer["name"]
    phase = notice["phase"]
    if phase == "reminder":
        display_day = lambda value: date.fromisoformat(value).strftime("%d/%m/%Y")
        notice_day = notice.get("noticeOn", "")
        agenda = "; ".join(f'{"Venció el " if row["dueOn"] < notice_day else ""}'
                           f'{display_day(row["dueOn"])} {"por el saldo registrado el" if row.get("terms") == "saldo" else "por la entrega del"} '
                           f'{display_day(row["deliveredOn"])} ({money(row["balance"])} COP)'
                           for row in entry["dues"])
        amount = money(sum(row["balance"] for row in entry["dues"])) + " COP"
        total = money(entry["customerBalance"]) + " COP"
        intro = ("Te recordamos que tienes un pago pendiente con Vinicius Molding."
                 if any(row["dueOn"] < notice_day for row in entry["dues"])
                 else "Te recordamos que nuestro asesor comercial pasará a recoger el pago.")
        summary = (f"{intro} Fechas de cobro: {agenda}. "
                   f"Total a recoger: {amount}. Saldo total pendiente con Vinicius Molding: {total}.")
        variables = [name, agenda, amount, total]
    else:
        ref = entry["orderId"][-8:].upper()
        day = entry["dueOn"]
        balance = money(entry["balance"]) + " COP"
        summary = f"El saldo pendiente del pedido {ref} es {balance}. La fecha acordada es el {day}."
        variables = [name, day, balance, ref]
    text = f"Hola {name}.\n\n{summary}\n\nSi ya realizaste el pago, puedes compartir el comprobante con el equipo de Vinicius Molding."
    if channel == "email":
        email = EmailMessage()
        email["From"] = mail_from or campaigns.smtp_settings()["from"]
        email["To"] = address
        email["Subject"] = "Vinicius Molding · " + notice_title(phase)
        email.set_content(text)
        (mail_send or campaigns.send_email)(email)
    elif channel == "whatsapp":
        if linked_send:
            linked_send(address, text)
            return
        template = settings[phase]
        language = settings["language"]
        if not re.fullmatch(r"[a-z0-9_]+", template) or not re.fullmatch(r"[a-z]{2,3}(?:_[A-Z]{2})?", language):
            raise ValueError("Plantilla de cobros inválida.")
        job = {"template": template, "language": language, "variables": variables}
        campaigns.deliver_whatsapp(job, {"name": name, "address": address, "locality": ""}, whatsapp)
