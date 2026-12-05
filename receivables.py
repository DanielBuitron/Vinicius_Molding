"""Payment dates, calendar entries and automatic reminders."""

import re
from datetime import date, datetime, time, timedelta, timezone
from email.message import EmailMessage

import campaigns
import operations


COLOMBIA = timezone(timedelta(hours=-5))
CHANNELS = ("panel", "email", "whatsapp")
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
    if value != "panel" and not contact_channel(customer, value):
        raise operations.OperationError(400, "La ficha necesita un correo o celular válido para ese canal.")
    return value


def collection_channel(customer):
    return customer.get("collectionChannel") or ("whatsapp" if contact_channel(customer, "whatsapp") else "panel")


def manual_state(store, entry_id, day):
    record = store.get("collectionManualReminders", {}).get(entry_id, {})
    return record.get("state", "") if record.get("day") == day else ""


def automatic_states(store, day):
    states = {}
    for notice in store.get("collectionNotices", {}).values():
        if day not in (notice.get("attemptDay"), notice.get("noticeOn")) or notice["channel"] == "panel":
            continue
        entry_ids = notice["entryIds"] if notice["phase"] == "reminder" else [notice["entryId"]]
        for item in entry_ids:
            if item not in states or states[item] not in DELIVERY_CLAIMED:
                states[item] = notice["state"]
    return states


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


def calendar_entries(store, actor=None, *, as_of=None):
    as_of = as_of or local_now().date()
    customers = {row["id"]: row for row in store.get("fieldCustomers", [])}
    states = automatic_states(store, as_of.isoformat()) if actor is not None else {}
    dues, reviews, undated, reminders = [], [], [], []
    for order in store.get("fieldOrders", []):
        customer = customers.get(order["customerId"])
        if not customer or (actor is not None and not operations.can_view_field_order(order, customer, actor)):
            continue
        summary = operations.order_summary(order)
        common = {"customerId": customer["id"], "siteName": order["siteName"], "orderId": order["id"],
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
                entry["reminderPhone"] = contact_channel(customer, "whatsapp")
                entry["reminderChannel"] = collection_channel(customer)
                entry["manualReminderState"] = manual_state(store, entry["id"], as_of.isoformat())
                entry["automaticReminderState"] = states.get(entry["id"], "")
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
            "reminder": "Recordatorio de cobro"}[phase]


def plan_notices(store, now=None):
    now = now or local_now()
    today = now.date().isoformat()
    entries = calendar_entries(store, as_of=now.date())
    upcoming = {row["id"]: row for row in entries["dues"] + entries["reviews"]}
    customers = {row["id"]: row for row in store.get("fieldCustomers", [])}
    notices = store.setdefault("collectionNotices", {})
    changed = False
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
        channel = collection_channel(customer)
        external = bool(not repeating and not review and entry["automation"] and contact_channel(customer, channel)
                        and (phase != "scheduled" or (entry["dueOn"] > today and customer.get("collectionChannel") == channel))
                        and (entry["dueOn"] >= today or customer.get("collectionChannel") == channel))
        state = "pendiente" if external else "panel"
        key = notice_key(entry, phase)
        if key in notices:
            notice = notices[key]
            if notice["state"] in ("panel", "pendiente") and (notice["channel"], notice["state"]) != (channel, state):
                notice.update(channel=channel, state=state)
                changed = True
            continue
        notices[key] = {"entryId": entry["id"], "phase": phase, "customerId": customer["id"],
                        "at": now.astimezone(timezone.utc).isoformat(), "readBy": [],
                        "state": state, "channel": channel}
        changed = True
    daily = {}
    if now.time() >= time(9):
        for entry in entries["reminders"]:
            if entry["automation"] and entry["noticeOn"] == today:
                daily.setdefault(entry["customerId"], []).append(entry["id"])
    for customer_id, entry_ids in daily.items():
        key = f"recordatorio:{customer_id}:{today}"
        customer = customers[customer_id]
        channel = collection_channel(customer)
        state = "pendiente" if contact_channel(customer, channel) else "panel"
        existing = notices.get(key)
        if not existing:
            notices[key] = {"entryIds": entry_ids, "phase": "reminder", "customerId": customer_id, "noticeOn": today,
                            "at": now.astimezone(timezone.utc).isoformat(), "readBy": [], "state": state, "channel": channel}
            changed = True
        elif existing["state"] in ("panel", "pendiente") and any(
                existing.get(field) != value for field, value in (("state", state), ("channel", channel), ("entryIds", entry_ids))):
            existing.update(state=state, channel=channel, entryIds=entry_ids)
            changed = True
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
    for key, record in store.get("collectionNotices", {}).items():
        if record["state"] == "omitido" or actor["id"] in record.get("dismissedBy", []):
            continue
        if record["phase"] == "reminder":
            dues = [upcoming[entry_id] for entry_id in record["entryIds"] if entry_id in upcoming]
            if not dues:
                continue
            body = " · ".join(f'{row["siteName"]} {row["dueOn"]}: {money(row["balance"])}' for row in dues)
            day = record["noticeOn"]
        else:
            due = upcoming.get(record["entryId"])
            if not due or (record["phase"] == "scheduled" and notice_key(due, "due") in store["collectionNotices"]):
                continue
            body = f'{due["siteName"]} · {due["dueOn"]}'
            if "balance" in due:
                body += " · " + money(due["balance"])
            day = due["dueOn"]
        notes.append({"id": "cobro:" + key, "type": "cobro", "title": notice_title(record["phase"]), "body": body, "day": day,
                      "at": record["at"], "read": actor["id"] in record["readBy"], "delivery": record["state"],
                      "href": "#/panel/cobros?fecha=" + day})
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


def send_notice(notice, entry, customer, settings, whatsapp, linked_send=None):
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
        email["From"] = campaigns.smtp_settings()["from"]
        email["To"] = address
        email["Subject"] = "Vinicius Molding · " + notice_title(phase)
        email.set_content(text)
        campaigns.send_email(email)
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
