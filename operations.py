"""Users and field operations for the Vinicius web panel."""

import math
import hashlib
import json
import re
import secrets
import unicodedata
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone


ROLES = ("admin", "asesor")
ZONES = ("Sur", "Norte", "Centro", "Oriente", "Occidente")
DOCUMENTS = ("CC", "CE", "NIT", "TI", "TE", "PEP", "PPT", "PASAPORTE", "DE")
CREDIT_REMINDER_DAYS = {"semanal": 2, "quincenal": 3}
CREDIT_MONTHS = {"mensual": 1, "bimestral": 2}


class OperationError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def stamp():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def seconds_between(start, end):
    return max(0, int((datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds()))


def text(body, key, limit, *, required=False):
    value = body.get(key, "")
    if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
        raise OperationError(400, f"Revisa el campo {key}.")
    return value.strip()


def integer(body, key, low, high):
    value = body.get(key)
    if type(value) is not int or not low <= value <= high:
        raise OperationError(400, f"{key} debe estar entre {low} y {high}.")
    return value


def public_user(user):
    return {"id": user["id"], "name": user["name"], "username": user["username"],
            "role": user["role"], "active": user.get("active", True)}


def find(rows, record_id, message):
    row = next((item for item in rows if item["id"] == record_id), None)
    if row is None:
        raise OperationError(404, message)
    return row


def revoke_sessions(store, user_id, keep=None):
    store["sessions"] = {token: entry for token, entry in store["sessions"].items()
                         if token == keep or entry["userId"] != user_id}


def audit(store, actor, action, record_id):
    rows = store.setdefault("operationsAudit", [])
    rows.append({"userId": actor["id"], "action": action, "recordId": record_id, "at": stamp()})
    del rows[:-10000]


def update_user(store, actor, user_id, body, hash_pw):
    users = store["users"]
    user = find(users, user_id, "Usuario no encontrado.") if user_id else None
    current = user or {}
    name = text(body, "name", 80, required=True) if "name" in body or not user else current["name"]
    username = text(body, "username", 40, required=True).lower() if not user else current["username"]
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{2,39}", username, re.IGNORECASE | re.ASCII):
        raise OperationError(400, "Usa de 3 a 40 letras, números, puntos o guiones para el usuario.")
    if not user and any(other["username"].casefold() == username for other in users):
        raise OperationError(409, "Ese usuario ya existe.")
    role = body.get("role", current.get("role"))
    active = body.get("active", current.get("active", True))
    if role not in ROLES or type(active) is not bool:
        raise OperationError(400, "Indica un rol y un estado válidos.")
    if user == actor and (role != user["role"] or not active):
        raise OperationError(409, "Otro administrador debe cambiar tu rol o acceso.")
    password = body.get("password", "")
    if not isinstance(password, str) or ((password or not user) and not 10 <= len(password) <= 128):
        raise OperationError(400, "La clave debe tener entre 10 y 128 caracteres.")
    if user and (role != user["role"] or active != user.get("active", True) or password):
        revoke_sessions(store, user_id)
    saved = user if user is not None else {"id": secrets.token_hex(12), "username": username}
    saved.update({"name": name, "role": role, "active": active})
    if password:
        salt = secrets.token_hex(16)
        saved.update({"salt": salt, "passwordHash": hash_pw(password, salt)})
    if user is None:
        users.append(saved)
    audit(store, actor, "usuario.actualizar" if user else "usuario.crear", saved["id"])
    return public_user(saved)


def can_review(actor):
    return actor["role"] == "admin"


def owned(rows, actor):
    return [row for row in rows if can_review(actor) or row["advisorId"] == actor["id"]]


def field_location(body, kind_key, city_key):
    kind = body.get(kind_key) or "ciudad"
    if kind not in ("ciudad", "pueblo", "ciudad-zona"):
        raise OperationError(400, "Selecciona Ciudad o Municipio.")
    zone = text(body, "zone", 20) if kind != "pueblo" else ""
    if kind == "ciudad-zona" or zone:
        zone = next((value for value in ZONES if value.casefold() == zone.casefold()), "")
        if not zone:
            raise OperationError(400, "Selecciona Norte, Sur, Oriente u Occidente.")
    return {"kind": "pueblo" if kind == "pueblo" else "ciudad",
            city_key: text(body, city_key, 100, required=True),
            "department": text(body, "department", 100), "zone": zone}


def proposal(body):
    return {**field_location(body, "kind", "locality"),
            "estimateMinutes": integer(body, "estimateMinutes", 1, 1440)}


def route_summary(route):
    return {**{key: val for key, val in route.items() if key not in ("stops", "points", "history", "endPoint")},
            "deliveredCount": sum(bool(stop.get("deliveredAt")) for stop in route["stops"]),
            "actualSeconds": seconds_between(route["startedAt"], route["finishedAt"]) if route.get("finishedAt") else None}


def route_detail(route, store):
    samples = route["points"]
    stops = []
    records = []
    points = list(samples)
    customers = {customer["id"]: customer for customer in store.get("fieldCustomers", [])}
    owners = {site["id"]: customer for customer in customers.values() for site in customer["sites"]}
    for original in route["stops"]:
        customer = customers.get(original.get("customerId")) or owners.get(original.get("siteId") or original["id"])
        stop = {**original, "customerId": customer["id"], "customerName": customer["name"]} if customer else original
        records.append(stop)
        at = stop.get("registeredAt") or stop.get("deliveredAt") or stop.get("arrivedAt")
        position = stop.get("position")
        if position:
            points.append(position)
        if not position and at and samples:
            recorded_at = datetime.fromisoformat(at)
            gap = lambda item: abs((datetime.fromisoformat(item["at"]) - recorded_at).total_seconds())
            nearest = min(samples, key=gap)
            if gap(nearest) <= 60:
                position = nearest
        if position:
            stops.append({"name": stop.get("customerName") or stop["name"],
                          "lat": position["lat"], "lng": position["lng"], "at": at})
    points.sort(key=lambda item: item["at"])
    if route.get("endPoint"):
        points.append(route["endPoint"])
    stops.sort(key=lambda item: item["at"])
    metres = sum(point_distance(start, end) for start, end in zip(points, points[1:]))
    return {**route_summary(route), "stops": records, "points": points, "history": route["history"],
            "mapStops": stops, "gpsAtFinish": bool(route.get("endPoint")), "distanceMeters": round(metres)}


def point_distance(start, end):
    lat1, lat2 = math.radians(start["lat"]), math.radians(end["lat"])
    dlat = lat2 - lat1
    dlng = math.radians(end["lng"] - start["lng"])
    haversine = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 12_742_000 * math.asin(math.sqrt(min(1, haversine)))


def record_action(store, actor, route, action, at, note=""):
    route["history"].append({"action": action, "at": at, "by": actor["name"], "note": note})
    route["updatedAt"] = at
    audit(store, actor, "ruta." + action, route["id"])


def customer_sites(store):
    return [site for customer in store.get("fieldCustomers", []) for site in customer["sites"]]


def route_stop(site):
    return {key: site[key] for key in ("id", "name", "address", "city", "department", "zone") if key in site}


def route_position(value, at):
    if not isinstance(value, dict):
        raise OperationError(400, "Se necesita una ubicación GPS válida.")
    point = {"at": at}
    for coord, limit in (("lat", 90), ("lng", 180)):
        number = value.get(coord)
        if type(number) not in (float, int) or not -limit <= number <= limit or not math.isfinite(number):
            raise OperationError(400, "Coordenadas GPS inválidas.")
        point[coord] = round(number, 6)
    if "accuracy" in value:
        accuracy = value["accuracy"]
        if type(accuracy) not in (float, int) or not 0 <= accuracy <= 100:
            raise OperationError(400, "La precisión GPS debe estar entre 0 y 100 metros.")
        point["accuracy"] = round(accuracy, 1)
    return point


def record_stop_delivery(store, actor, route, stop, data):
    if not isinstance(data, dict):
        raise OperationError(400, "Revisa los datos de la entrega o el saldo.")
    at = stop.get("deliveredAt") or stop.get("registeredAt")
    site_id = stop.get("siteId") or (stop["id"] if stop.get("deliveredAt") and not stop.get("registeredAt") else "")
    customer_id = stop.get("customerId")
    if not at or not (site_id or customer_id):
        raise OperationError(409, "Registra una visita o entrega a un cliente para agregar el valor.")
    customer = next((row for row in store.get("fieldCustomers", [])
                     if (row["id"] == customer_id if customer_id else
                         any(site["id"] == site_id for site in row["sites"]))), None)
    if customer is None:
        raise OperationError(404, "No se encontró el cliente de la parada.")
    request_id = hashlib.sha256((route["id"] + ":" + stop["id"]).encode("utf-8")).hexdigest()[:32]
    delivered = datetime.fromisoformat(at).astimezone(timezone(timedelta(hours=-5))).date()
    order = record_delivery(store, actor, customer, {**data, "siteId": site_id, "requestId": request_id}, delivered)
    if stop.get("delivery"):
        return False
    stop["delivery"] = {key: order[key] for key in ("id", "customerId", "total", "terms")}
    return True


def record_stop_payment(store, actor, route, stop, data):
    if not isinstance(data, dict):
        raise OperationError(400, "Selecciona el saldo al que corresponde el dinero recogido.")
    order_id = text(data, "orderId", 55, required=True)
    previous = stop.get("payment")
    if previous and previous["orderId"] != order_id:
        raise OperationError(409, "La parada ya tiene un pago aplicado a otro saldo.")
    order = next((row for row in store.get("fieldOrders", [])
                  if row["id"] == order_id and row["customerId"] == stop["customerId"]), None)
    if not order:
        raise OperationError(404, "No se encontró ese saldo para el cliente de la parada.")
    if not can_record_field_payment(order, actor):
        raise OperationError(403, "Solo quien registró el saldo o Administración puede confirmar este pago.")
    paid_on = datetime.fromisoformat(stop["registeredAt"]).astimezone(timezone(timedelta(hours=-5))).date().isoformat()
    request_id = hashlib.sha256((route["id"] + ":" + stop["id"] + ":pago").encode("utf-8")).hexdigest()[:32]
    updated = apply_field_payment(store, actor, order, {**data, "paidOn": paid_on, "requestId": request_id})
    if previous:
        return False
    payment = next(row for row in updated["payments"] if row.get("requestId") == request_id)
    stop["payment"] = {"orderId": order_id, "amount": payment["amount"], "method": payment["method"],
                       "remaining": updated["balance"]}
    return True


def record_route_stop(store, actor, route, body, at):
    request_id = text(body, "requestId", 55, required=True)
    kind = body.get("kind")
    if kind not in ("normal", "cliente", "entrega", "saldo", "cobro"):
        raise OperationError(400, "Selecciona el tipo de parada.")
    customer_id = text(body, "customerId", 55)
    site_id = text(body, "siteId", 55)
    customers = store.get("fieldCustomers", [])
    customer = None
    if customer_id:
        customer = find(customers, customer_id, "Cliente no encontrado.")
    elif site_id:
        customer = next((row for row in customers if any(site["id"] == site_id for site in row["sites"])), None)
        if not customer:
            raise OperationError(404, "Elige el cliente de la parada.")
    if kind != "normal" and not customer:
        raise OperationError(400, "Elige el cliente de la parada.")
    site = find(customer["sites"], site_id, "La sede no corresponde al cliente.") if site_id else None
    if (kind == "cobro" and "delivery" in body) or (kind != "cobro" and "payment" in body):
        raise OperationError(400, "Selecciona un registro que corresponda al tipo de parada.")
    if kind == "saldo" and (not isinstance(body.get("delivery"), dict) or body["delivery"].get("terms") != "saldo"):
        raise OperationError(400, "Indica el saldo que quedó pendiente.")
    prior = next((stop for stop in route["stops"] if stop["id"] == request_id), None)
    if prior:
        expected_customer = customer["id"] if customer else ""
        if (prior.get("kind") != kind or prior.get("siteId", "") != site_id or
                prior.get("customerId", expected_customer) != expected_customer):
            raise OperationError(409, "Ese identificador pertenece a otra parada.")
        if kind == "cobro":
            record_stop_payment(store, actor, route, prior, body.get("payment"))
            return None
        if "delivery" in body and record_stop_delivery(store, actor, route, prior, body["delivery"]):
            return prior["name"]
        return None
    position = route_position(body.get("position"), at)
    stop = {"name": "Parada normal"}
    if site:
        stop = {**route_stop(site), "siteId": site_id}
    if customer:
        stop.update(name=customer["name"], customerId=customer["id"], customerName=customer["name"])
    stop.update(id=request_id, kind=kind, registeredAt=at, position=position)
    if kind == "entrega":
        stop["deliveredAt"] = at
    if "delivery" in body:
        record_stop_delivery(store, actor, route, stop, body["delivery"])
    if kind == "cobro":
        record_stop_payment(store, actor, route, stop, body.get("payment"))
    route["stops"].append(stop)
    return stop["name"]


def create_route(store, actor, body):
    site = None
    if body.get("siteId"):
        site = find(customer_sites(store), body["siteId"], "Sede no encontrada.")
        kind = site.get("kind", "ciudad")
        if kind == "ciudad" and body.get("kind") == "ciudad-zona":
            kind = "ciudad-zona"
        body = {**body, "kind": kind, "locality": site["city"],
                "department": site.get("department") or body.get("department", ""),
                "zone": body.get("zone", site.get("zone", ""))}
    route = {**proposal(body), "id": secrets.token_hex(12), "advisorId": actor["id"], "advisorName": actor["name"],
             "status": "propuesta", "createdAt": stamp(), "stops": [], "points": [], "history": []}
    record_action(store, actor, route, "proponer", route["createdAt"])
    if site:
        route["stops"].append(route_stop(site))
        record_action(store, actor, route, "agregar-parada", route["createdAt"], site["name"])
    store.setdefault("fieldRoutes", []).insert(0, route)
    return route_detail(route, store)


def change_route(store, actor, route, body):
    action = body.get("action")
    state = route["status"]
    at = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    note = ""
    if action in ("aprobar", "observar"):
        if not can_review(actor):
            raise OperationError(403, "Solo un administrador puede revisar rutas.")
        if state != "propuesta":
            raise OperationError(409, "Esta ruta ya fue revisada.")
        note = text(body, "note", 500, required=action == "observar")
        route["status"] = "aprobada" if action == "aprobar" else "observada"
    else:
        if actor["role"] != "asesor" or actor["id"] != route["advisorId"]:
            raise OperationError(403, "Esta acción corresponde al asesor de la ruta.")
        if action == "reenviar" and state == "observada":
            route.update(proposal(body), status="propuesta")
        elif action == "agregar-parada" and state in ("propuesta", "observada", "aprobada", "en_curso"):
            site = find(customer_sites(store), body.get("siteId"), "Sede no encontrada.")
            if any(stop["id"] == site["id"] for stop in route["stops"]):
                raise OperationError(409, "Esa sede ya está en la ruta.")
            route["stops"].append(route_stop(site))
            note = site["name"]
        elif action == "iniciar" and state == "aprobada":
            route.update(status="en_curso", startedAt=at)
        elif action == "marcar-parada" and state == "en_curso":
            note = record_route_stop(store, actor, route, body, at)
            if note is None:
                return route_detail(route, store)
        elif action == "registrar-valor-parada" and state in ("en_curso", "finalizada"):
            stop = find(route["stops"], body.get("stopId"), "Parada no encontrada.")
            if not record_stop_delivery(store, actor, route, stop, body.get("delivery")):
                return route_detail(route, store)
            note = stop["name"]
        elif action == "finalizar" and state == "en_curso":
            if any(stop.get("arrivedAt") and not stop.get("departedAt") for stop in route["stops"]):
                raise OperationError(409, "Registra la salida de la visita abierta antes de finalizar.")
            if body.get("position"):
                route["endPoint"] = route_position(body["position"], at)
            route.update(status="finalizada", finishedAt=at)
        elif action in ("llegada", "entrega", "salida") and state == "en_curso":
            stop = find(route["stops"], body.get("siteId"), "Parada no encontrada.")
            if action == "llegada":
                if stop.get("arrivedAt"):
                    raise OperationError(409, "La llegada de esta sede ya quedó registrada.")
                if any(row.get("arrivedAt") and not row.get("departedAt") for row in route["stops"]):
                    raise OperationError(409, "Registra la salida de la visita abierta antes de iniciar otra.")
                stop["arrivedAt"] = at
            elif not stop.get("arrivedAt") or stop.get("departedAt") or (action == "entrega" and stop.get("deliveredAt")):
                raise OperationError(409, "La acción no corresponde al estado de esta visita.")
            elif action == "entrega":
                if body.get("position"):
                    stop["position"] = route_position(body["position"], at)
                stop["deliveredAt"] = at
            elif action == "salida":
                stop["departedAt"] = at
                stop["durationSeconds"] = seconds_between(stop["arrivedAt"], at)
            note = stop["name"]
        else:
            raise OperationError(409, "La acción no corresponde al estado de la ruta.")
    record_action(store, actor, route, action, at, note)
    return route_detail(route, store)


def add_points(route, actor, body):
    if actor["role"] != "asesor" or actor["id"] != route["advisorId"]:
        raise OperationError(403, "Solo el asesor de la ruta puede registrar su ubicación.")
    items = body.get("points")
    if not isinstance(items, list) or not 1 <= len(items) <= 60:
        raise OperationError(400, "Envía entre 1 y 60 puntos de ubicación.")
    seen = {point["id"] for point in route["points"]}
    added = []
    for item in items:
        if not isinstance(item, dict):
            raise OperationError(400, "Punto de ubicación inválido.")
        key = item.get("id")
        if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,55}", key):
            raise OperationError(400, "Identificador del punto inválido.")
        if key in seen:
            continue
        if route["status"] != "en_curso":
            raise OperationError(409, "La ruta debe estar en curso para registrar nuevas posiciones.")
        try:
            at = datetime.fromisoformat(str(item.get("at", "")).replace("Z", "+00:00"))
        except ValueError:
            raise OperationError(400, "Hora GPS inválida.") from None
        if not at.tzinfo or not datetime.fromisoformat(route["startedAt"]) <= at <= datetime.now(timezone.utc) + timedelta(minutes=2):
            raise OperationError(400, "La hora GPS debe corresponder a la ruta activa.")
        point = {"id": key, **route_position(item, at.astimezone(timezone.utc).isoformat(timespec="milliseconds"))}
        added.append(point)
        seen.add(key)
    if len(route["points"]) + len(added) > 6000:
        raise OperationError(409, "La ruta alcanzó el límite de puntos GPS.")
    route["points"].extend(added)
    route["points"].sort(key=lambda point: point["at"])
    return {"count": len(route["points"]), "last": route["points"][-1] if route["points"] else None}


def phone_key(value):
    digits = re.sub(r"[^0-9]", "", value)
    return digits[2:] if len(digits) == 12 and digits.startswith("57") else digits


def colombian_phone(value):
    if not re.fullmatch(r"[+0-9 ().-]+", value):
        return ""
    number = re.sub(r"[^0-9]", "", value)
    if number.startswith("0057"):
        number = number[2:]
    if len(number) == 12 and number.startswith("57"):
        number = number[2:]
    elif value.startswith("+"):
        return ""
    if re.fullmatch(r"(?:3[0-9]{9}|60[1245678][0-9]{7})", number):
        return "57" + number
    return ""


def split_nit(document):
    number, dash, digit = document.partition("-")
    if dash and re.fullmatch(r"[0-9]+", number.strip()) and re.fullmatch(r"[0-9]", digit.strip()):
        return number.strip(), digit.strip()
    return document, ""


def search_customers(customers, search, document_type):
    def folded(value):
        letters = unicodedata.normalize("NFKD", value.casefold())
        return " ".join("".join(letter for letter in letters if not unicodedata.combining(letter)).split())

    query = folded(search or "")
    digits = re.sub(r"\D", "", query) if re.fullmatch(r"[0-9+().\s-]+", query) else ""
    tokens = query.split()
    exact, partial = [], []
    for row in customers:
        if document_type and row["documentType"] != document_type:
            continue
        if not query:
            partial.append(row)
            continue
        name = folded(row["name"])
        document = folded(row["document"])
        documents = (document,)
        if row["documentType"] == "NIT":
            base, digit = split_nit(document)
            digit = row.get("verificationDigit") or digit
            documents = (base, base + "-" + digit) if digit else (base,)
        email = folded(row.get("email") or "")
        phones = ()
        if digits:
            national = phone_key(row["phone"])
            number = colombian_phone(row["phone"])
            phones = (national, number) if number else (national,)
        if query in (name, email) or query in documents or digits in phones:
            exact.append(row)
        elif any(query in value for value in documents) or query in email or any(digits in number for number in phones) or all(token in name for token in tokens):
            partial.append(row)
    return exact + partial


def customer_site(body):
    return {"id": secrets.token_hex(12), "name": text(body, "business", 100, required=True),
            "address": text(body, "address", 170, required=True), **field_location(body, "localityKind", "city"),
            "contact": text(body, "contact", 90)}


def can_review_customer_activity(customer, actor):
    creator = customer.get("createdBy") or customer.get("advisorId")
    return can_review(actor) or creator == actor["id"]


def customer_view(customer, actor):
    fields = ("id", "name", "documentType", "document", "verificationDigit", "phone", "phoneExtension", "email", "createdAt", "sites")
    if can_review_customer_activity(customer, actor):
        fields += ("allowWhatsAppCampaigns", "allowEmailCampaigns", "collectionChannel")
    return {key: customer[key] for key in fields if key in customer}


def customer_email(body, *, required=False):
    email = text(body, "email", 130, required=required)
    if email and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise OperationError(400, "Escribe un correo electrónico válido.")
    return email


def create_customer(store, actor, body, *, from_workbook=False):
    doc_type = body.get("documentType")
    document = text(body, "document", 36, required=True)
    raw_phone = text(body, "phone", 30, required=True)
    phone = phone_key(raw_phone)
    email = customer_email(body)
    if doc_type not in DOCUMENTS or not re.fullmatch(r"[A-Z0-9][A-Z0-9 -]{1,35}", document.upper()):
        raise OperationError(400, "Revisa el tipo y el número de documento.")
    if not 7 <= len(phone) <= 15:
        raise OperationError(400, "Revisa el teléfono.")
    if from_workbook:
        international = colombian_phone(raw_phone)
        if not international:
            raise OperationError(400, "Indica un teléfono colombiano completo (+57 y 10 dígitos).")
        phone = "+" + international
    if doc_type == "NIT":
        document, digit = split_nit(document)
        if digit:
            separate_digit = text(body, "verificationDigit", 1)
            if separate_digit and separate_digit != digit:
                raise OperationError(400, "Revisa que el dígito de verificación coincida con el NIT.")
            body = {**body, "verificationDigit": digit}
    rows = store.setdefault("fieldCustomers", [])
    if any(row["documentType"] == doc_type and
           (split_nit(row["document"])[0] if doc_type == "NIT" else row["document"]).upper() == document.upper()
           for row in rows):
        raise OperationError(409, "Ya existe una ficha con ese tipo y número de documento.")
    if not from_workbook and any(phone_key(row["phone"]) == phone for row in rows):
        raise OperationError(409, "Ya existe una ficha con ese teléfono.")
    customer = {"id": secrets.token_hex(12), "name": text(body, "name", 100, required=True), "documentType": doc_type,
                "document": document, "phone": phone, "email": email, "createdBy": actor["id"],
                "createdAt": stamp(), "sites": [customer_site(body)]}
    for key, label, limit in (("verificationDigit", "el dígito de verificación", 1), ("phoneExtension", "la extensión del teléfono", 8)):
        value = text(body, key, limit)
        if value:
            if not re.fullmatch(r"[0-9]+", value):
                raise OperationError(400, f"Revisa {label}.")
            customer[key] = value
    set_contact_permissions(customer, body)
    rows.insert(0, customer)
    audit(store, actor, "cliente.crear", customer["id"])
    return customer


def set_contact_permissions(customer, body):
    for key in ("allowWhatsAppCampaigns", "allowEmailCampaigns"):
        if key not in body:
            continue
        if type(body[key]) is not bool:
            raise OperationError(400, "Revisa los permisos de contacto.")
        if key == "allowEmailCampaigns" and body[key] and not customer.get("email"):
            raise OperationError(400, "El correo del cliente es necesario para autorizar este canal.")
        customer[key] = body[key]


def iso_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise OperationError(400, "Indica una fecha válida.")
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        raise OperationError(400, "Indica una fecha válida.") from None


def order_summary(order):
    paid = sum(payment["amount"] for payment in order["payments"])
    remaining_payment = paid
    dues = []
    for index, commitment in enumerate(order["commitments"]):
        applied = min(commitment["amount"], remaining_payment)
        dues.append({**commitment, "balance": commitment["amount"] - applied, "index": index})
        remaining_payment -= applied
    balance = 0 if order.get("terms") == "consignacion" else order["total"] - paid
    return {**order, "paid": paid, "balance": balance, "dues": dues}


def can_view_field_order(order, customer, actor):
    if order.get("terms") == "consignacion":
        return True
    if order.get("recordedBy"):
        return can_review(actor) or order["recordedBy"] == actor["id"]
    return can_review_customer_activity(customer, actor)


def can_record_field_payment(order, actor):
    return can_review(actor) or order.get("recordedBy") == actor["id"]


def credit_due(delivered, frequency):
    if frequency not in CREDIT_MONTHS:
        return delivered + timedelta(days=7 if frequency == "semanal" else 15)
    year, zero_based_month = divmod(delivered.year * 12 + delivered.month - 1 + CREDIT_MONTHS[frequency], 12)
    month = zero_based_month + 1
    return date(year, month, min(delivered.day, monthrange(year, month)[1]))


def record_delivery(store, actor, customer, body, delivered):
    total = integer(body, "total", 1, 999999999)
    terms = body.get("terms")
    frequency = text(body, "frequency", 12)
    if terms not in ("contado", "credito", "consignacion", "saldo"):
        raise OperationError(400, "Selecciona contado, crédito, consignación o saldo por cobrar.")
    if terms == "credito" and frequency not in (CREDIT_REMINDER_DAYS.keys() | CREDIT_MONTHS.keys()):
        raise OperationError(400, "Selecciona el plazo del crédito.")
    if terms == "consignacion" and frequency not in CREDIT_MONTHS:
        raise OperationError(400, "Selecciona uno o dos meses para revisar la consignación.")
    sites = customer["sites"]
    default_site = sites[0]["id"] if sites else None
    site = find(sites, body.get("siteId") or default_site, "Sede no encontrada.")
    request_id = text(body, "requestId", 55)
    signature = hashlib.sha256(json.dumps([actor["id"], site["id"], total, terms, frequency]).encode("utf-8")).hexdigest()
    rows = store.setdefault("fieldOrders", [])
    if request_id:
        prior = next((row for row in rows if row["customerId"] == customer["id"] and row.get("requestId") == request_id), None)
        if prior:
            if prior.get("requestSignature") != signature:
                raise OperationError(409, "Ese identificador pertenece a otra entrega.")
            return order_summary(prior)
    day = delivered.isoformat()
    entry = {"id": secrets.token_hex(12), "customerId": customer["id"], "siteId": site["id"], "siteName": site["name"],
             "mode": "venta", "total": total, "terms": terms, "recordedBy": actor["id"], "deliveredOn": day, "createdAt": stamp(),
             "commitments": [], "payments": []}
    if terms == "credito":
        entry.update(frequency=frequency, automaticCollection=True,
                     commitments=[{"dueOn": credit_due(delivered, frequency).isoformat(), "amount": total}])
    elif terms == "saldo":
        entry.update(automaticCollection=True, commitments=[{"dueOn": day, "amount": total}])
    elif terms == "consignacion":
        entry.update(mode="consignacion", merchandiseRemaining=total, reviewOn=credit_due(delivered, frequency).isoformat())
    else:
        entry["payments"].append({"amount": total, "paidOn": day, "method": "Contado", "by": actor["name"], "at": stamp()})
    if request_id:
        entry.update(requestId=request_id, requestSignature=signature)
    rows.insert(0, entry)
    audit(store, actor, "entrega.registrar", entry["id"])
    return order_summary(entry)


def update_consignment(store, actor, order, body):
    if order.get("terms") != "consignacion":
        raise OperationError(400, "Selecciona una consignación.")
    if not can_review(actor) and actor["id"] != order["recordedBy"]:
        raise OperationError(403, "Solo quien registró la consignación o Administración puede actualizarla.")
    remaining = integer(body, "remaining", 0, order["total"])
    if remaining == order["merchandiseRemaining"]:
        return order_summary(order)
    if body.get("previous") != order["merchandiseRemaining"]:
        raise OperationError(409, "La consignación cambió. Recarga la ficha y vuelve a intentarlo.")
    order["merchandiseRemaining"] = remaining
    audit(store, actor, "consignacion.actualizar", order["id"])
    return order_summary(order)


def record_order(store, actor, customer, body):
    request_id = text(body, "requestId", 55)
    signature = hashlib.sha256(json.dumps(body, sort_keys=True).encode("utf-8")).hexdigest()
    if request_id:
        prior = next((order for order in store.get("fieldOrders", []) if order["customerId"] == customer["id"]
                      and order.get("requestId") == request_id), None)
        if prior:
            if prior.get("requestSignature") != signature:
                raise OperationError(409, "Ese identificador pertenece a otro pedido.")
            return order_summary(prior)
    site = find(customer["sites"], body.get("siteId"), "Sede no encontrada.")
    mode = body.get("mode")
    if mode not in ("venta", "consignacion"):
        raise OperationError(400, "Indica venta o consignación.")
    items = body.get("items")
    if not isinstance(items, list) or not 1 <= len(items) <= 30 or not all(isinstance(item, dict) for item in items):
        raise OperationError(400, "Registra de 1 a 30 productos.")
    lines = []
    for item in items:
        product = find(store["products"], item.get("productId"), "Producto no encontrado.")
        lines.append({"productId": product["id"], "name": product["name"],
                      "quantity": integer(item, "quantity", 1, 10000), "unitPrice": integer(item, "unitPrice", 1, 999999999)})
    delivered_on = iso_date(body.get("deliveredOn"))
    total = sum(line["quantity"] * line["unitPrice"] for line in lines)
    terms = body.get("terms")
    payments = []
    commitments = body.get("commitments", [])
    if terms is not None:
        if mode != "venta" or terms not in ("contado", "credito") or commitments:
            raise OperationError(400, "Selecciona contado o crédito para registrar la venta.")
        if terms == "credito":
            commitments = [{"dueOn": body.get("dueOn"), "amount": total}]
            paid = integer({"paid": body.get("initialPayment", 0)}, "paid", 0, total - 1)
        else:
            paid = total
        if paid:
            payments.append({"amount": paid, "paidOn": delivered_on,
                             "method": "Pago al registrar la venta", "by": actor["name"], "at": stamp()})
    if not isinstance(commitments, list) or len(commitments) > 12 or not all(isinstance(item, dict) for item in commitments):
        raise OperationError(400, "Registra hasta 12 compromisos de pago.")
    dues = sorted(({"dueOn": iso_date(row.get("dueOn")), "amount": integer(row, "amount", 1, total)}
                   for row in commitments), key=lambda row: row["dueOn"])
    if sum(row["amount"] for row in dues) > total or any(row["dueOn"] < delivered_on for row in dues):
        raise OperationError(400, "Revisa las fechas y los importes de los compromisos de pago.")
    review = iso_date(body.get("reviewOn")) if mode == "consignacion" and body.get("reviewOn") else ""
    if review and review < delivered_on:
        raise OperationError(400, "La visita de revisión debe quedar después de la entrega o ese mismo día.")
    order = {"id": secrets.token_hex(12), "customerId": customer["id"], "siteId": site["id"], "siteName": site["name"],
             "mode": mode, "items": lines, "total": total, "commitments": dues, "payments": payments,
             "deliveredOn": delivered_on, "reviewOn": review, "createdAt": stamp()}
    if dues:
        order["automaticCollection"] = True
    if request_id:
        order.update(requestId=request_id, requestSignature=signature)
    store.setdefault("fieldOrders", []).insert(0, order)
    audit(store, actor, "pedido.registrar", order["id"])
    return order_summary(order)


def apply_field_payment(store, actor, order, body):
    request_id = text(body, "requestId", 55)
    prior = next((payment for payment in order["payments"] if request_id and payment.get("requestId") == request_id), None)
    if prior:
        if any(prior[key] != body.get(key) for key in ("amount", "paidOn", "method")):
            raise OperationError(409, "Ese identificador ya se usó para otro abono.")
        return order_summary(order)
    balance = order_summary(order)["balance"]
    if balance <= 0:
        raise OperationError(409, "El pedido ya quedó pagado.")
    amount = integer(body, "amount", 1, balance)
    paid_on = iso_date(body.get("paidOn"))
    method = text(body, "method", 45, required=True)
    if paid_on < order["deliveredOn"]:
        raise OperationError(400, "El pago debe corresponder a la fecha de entrega o a una posterior.")
    order["payments"].append({"id": secrets.token_hex(12), "amount": amount, "paidOn": paid_on, "method": method,
                              "by": actor["name"], "at": stamp(), "requestId": request_id})
    audit(store, actor, "pedido.abonar", order["id"])
    return order_summary(order)
