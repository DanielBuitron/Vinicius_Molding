import json
import base64
import io
import os
import tempfile
import threading
import unittest
from datetime import date, datetime, timedelta, timezone
from email import policy
from email.parser import BytesParser
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch
from uuid import uuid4

import server


class QuietHandler(server.Handler):
    def log_message(self, *args):
        pass


class FieldOperationsTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        for mock in (patch.object(server, "DATA", Path(directory.name) / "store.json"),
                     patch.object(server, "read_config", return_value={}), patch.object(server, "_LOGIN_FAILS", {}),
                     patch.object(server, "BRIDGE_URL", "http://127.0.0.1:1"),
                     patch.dict(os.environ, {"VM_ADMIN_PASSWORD": "prueba-admin-local"})):
            mock.start()
            self.addCleanup(mock.stop)
        self.http = server.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        self.addCleanup(self.http.server_close)
        threading.Thread(target=self.http.serve_forever, daemon=True).start()
        self.addCleanup(self.http.shutdown)
        self.admin, self.admin_user = self.login("admin", "prueba-admin-local")
        self.advisor, self.advisor_user = self.create_user("asesor1", "asesor")
        self.other, _ = self.create_user("asesor2", "asesor")

    def request(self, method, path, cookie=None, data=None, expected=200, origin=None):
        headers = {"Cookie": cookie} if cookie else {}
        if data is not None:
            headers["Content-Type"] = "application/json"
        if origin:
            headers["Origin"] = origin
        con = HTTPConnection(*self.http.server_address, timeout=5)
        try:
            con.request(method, path, body=json.dumps(data) if data is not None else None, headers=headers)
            response = con.getresponse()
            payload = json.loads(response.read())
            self.assertEqual(response.status, expected, payload)
            return payload, response.getheader("Set-Cookie")
        finally:
            con.close()

    def login(self, username, password):
        payload, cookie = self.request("POST", "/api/auth/login", data={"username": username, "password": password})
        self.assertIn("HttpOnly", cookie)
        self.assertNotIn("passwordHash", payload["user"])
        return cookie.split(";", 1)[0], payload["user"]

    def create_user(self, name, role):
        self.request("POST", "/api/operations/users", self.admin,
                     {"name": name, "username": name, "role": role, "password": "prueba-operaciones"}, 201)
        return self.login(name.upper(), "prueba-operaciones")

    def create_customer(self):
        customer = {"name": "Cliente Prueba", "documentType": "PASAPORTE", "document": "A00120", "phone": "+57 3001002000",
                    "business": "Barbería Central", "address": "Calle 1", "city": "Cali"}
        payload, _ = self.request("POST", "/api/operations/customers", self.advisor, customer, 201)
        self.request("POST", "/api/operations/customers", self.advisor, customer, 409)
        return payload["customer"]

    def test_permissions_and_revocation_apply_to_existing_api(self):
        self.request("GET", "/api/operations/routes", expected=401)
        self.request("GET", "/api/admin/settings", self.advisor, expected=403)
        self.request("GET", "/api/orders", self.other, expected=403)
        self.request("GET", "/api/operations/users", self.other, expected=403)
        self.request("PATCH", "/api/operations/users/" + self.admin_user["id"], self.admin, {"active": False}, 409)
        path = "/api/operations/users/" + self.advisor_user["id"]
        self.request("PATCH", path, self.admin, {"role": "responsable"}, origin="https://otro.example", expected=403)
        self.request("PATCH", path, self.admin, {"role": "responsable"}, 400)
        self.request("PATCH", path, self.admin, {"role": "admin"})
        self.request("GET", "/api/operations/routes", self.advisor, expected=401)
        current, user = self.login("asesor1", "prueba-operaciones")
        self.assertEqual(user["role"], "admin")
        self.request("PATCH", path, self.admin, {"active": False})
        self.request("GET", "/api/operations/routes", current, expected=401)
        self.request("POST", "/api/auth/login", data={"username": "asesor1", "password": "prueba-operaciones"}, expected=401)

    def test_customer_email_can_be_added_from_the_shared_directory(self):
        customer = self.create_customer()
        directory = "/api/operations/customers"
        path = directory + "/" + customer["id"]
        email_path = path + "/email"
        self.assertTrue(self.request("GET", path, self.other)[0]["customer"]["canEditEmail"])
        self.request("PATCH", email_path, self.other, {"email": "incorrecto"}, 400)
        email = "cliente@example.invalid"
        saved = self.request("PATCH", email_path, self.other, {"email": email, "previous": ""})[0]["customer"]
        self.assertEqual(saved["email"], email)
        self.assertFalse(self.request("GET", path, self.other)[0]["customer"]["canEditEmail"])
        self.request("PATCH", email_path, self.other, {"email": "otro@example.invalid"}, 403)
        self.assertTrue(self.request("GET", path, self.advisor)[0]["customer"]["canEditEmail"])
        self.request("PATCH", path + "/permissions", self.admin, {"allowEmailCampaigns": True})
        self.request("PATCH", path + "/collection", self.admin, {"channel": "both"})
        self.request("PATCH", email_path, self.admin, {"email": "nuevo@example.invalid", "previous": ""}, 409)
        revised = self.request("PATCH", email_path, self.admin,
                               {"email": "nuevo@example.invalid", "previous": email})[0]["customer"]
        self.assertFalse(revised["allowEmailCampaigns"])
        self.assertEqual(revised["collectionChannel"], "both")
        matches = self.request("GET", directory + "?q=nuevo%40example.invalid", self.other)[0]["customers"]
        self.assertEqual([row["id"] for row in matches], [customer["id"]])

    def test_google_maps_configuration_requires_a_panel_session(self):
        endpoint = "/api/operations/map-config"
        with patch.dict(os.environ, {"VM_GOOGLE_MAPS_BROWSER_KEY": "simulated-browser-key"}):
            self.request("GET", endpoint, expected=401)
            payload, _ = self.request("GET", endpoint, self.advisor)
            self.assertEqual(payload, {"googleMapsBrowserKey": "simulated-browser-key"})

    def test_website_customization_is_published_only_by_an_admin(self):
        path = "/api/admin/website"
        settings = {"revision": 0, "texts": {"es": {"inicio.slogan": "Un nuevo estilo"}},
                    "layout": {"home": [{"id": "estilo", "visible": True}, {"id": "presentacion", "visible": False}]},
                    "social": {"instagram": "https://www.instagram.com/viniciusmolding/"}, "bundleOrder": []}
        self.request("GET", path, expected=401)
        self.request("PUT", path, self.advisor, settings, 403)
        self.request("PUT", path, self.admin, settings, 403, origin="https://otro.example")
        self.request("PUT", path, self.admin, {**settings, "social": {"instagram": "javascript:alert(1)"}}, 400)
        self.request("PUT", path, self.admin, {**settings, "layout": {"home": [
            {"id": "estilo", "visible": False}, {"id": "presentacion", "visible": False},
        ]}}, 400)
        result, _ = self.request("PUT", path, self.admin, settings)
        self.request("PUT", path, self.admin, settings, 409)
        catalog, _ = self.request("GET", "/api/products")
        self.assertEqual(result["website"], {**settings, "revision": 1})
        self.assertEqual(catalog["website"], result["website"])
        self.assertGreater(len(catalog["products"]), 0)

    def test_bundle_components_and_display_status_are_shared_with_catalog(self):
        path = "/api/admin/products"
        details = {"id": "combo-demo", "name": "Combo demo", "category": "combos", "price": 72000, "stock": 3,
                   "summary": "Cuidado diario", "customContent": True, "bundleContents": [["cera-fibra", 2, "box"]]}
        self.request("POST", path, self.admin, {**details, "bundleContents": [["combo-demo", 1, ""]]}, 400)
        self.request("POST", path, self.admin, details)
        catalog, _ = self.request("GET", "/api/products")
        public = next(row for row in catalog["products"] if row["id"] == "combo-demo")
        self.assertEqual(public["bundleContents"], details["bundleContents"])
        self.assertEqual(public["price"], 72000)
        self.assertTrue(public["customContent"])
        self.request("PUT", path + "/combo-demo", self.admin, {"active": False})
        catalog, _ = self.request("GET", "/api/products")
        self.assertIn("combo-demo", catalog["hiddenProducts"])
        self.assertFalse(any(row["id"] == "combo-demo" for row in catalog["products"]))

    def test_whatsapp_profiles_require_admin_and_return_only_an_image(self):
        account = "573000000001@s.whatsapp.net"
        jid = "573000000002@s.whatsapp.net"
        path = f"/api/admin/whatsapp/profile-photo?account={account}&jid={jid}"
        with patch.object(server, "bridge_request", return_value=b"\xff\xd8\xffdemo") as bridge:
            self.request("GET", path, expected=401)
            self.request("GET", path, self.advisor, expected=403)
            self.request("GET", path.replace(account, ""), self.admin, expected=404)
            bridge.assert_not_called()
            connection = HTTPConnection(*self.http.server_address, timeout=5)
            try:
                connection.request("GET", path, headers={"Cookie": self.admin})
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(response.getheader("Content-Type"), "image/jpeg")
                self.assertIn("private", response.getheader("Cache-Control"))
                self.assertEqual(response.read(), b"\xff\xd8\xffdemo")
            finally:
                connection.close()
            self.assertIn("/profile-photo?", bridge.call_args.args[0])
            bridge.return_value = b"<svg/>"
            self.request("GET", path, self.admin, expected=404)

    def test_whatsapp_chat_switch_persists_for_a_contact_before_the_first_message(self):
        account = "573000000001@s.whatsapp.net"
        phone = "573000000002"
        jid = phone + "@s.whatsapp.net"
        endpoint = "/api/admin/whatsapp"
        with server.LOCK:
            store = server.load_store()
            store["whatsappHistoryOwner"] = account
            server.save_store(store)
        contact = {"name": "Contacto Demo", "phone": phone, "jid": jid}
        switch = {"account": account, "chatId": phone, "jid": jid, "chatAutoReply": False}
        with patch.object(server, "linked_workspace", return_value={"account": account, "contacts": [contact]}):
            self.request("POST", endpoint, self.advisor, switch, 403)
            self.request("POST", endpoint, self.admin, {**switch, "account": jid}, 409)
            self.request("POST", endpoint, self.admin, switch)
            stored = server.load_store()["whatsappChats"][phone]
            self.assertEqual(stored["name"], "Contacto Demo")
            self.assertFalse(stored["autoReply"])
            self.request("POST", endpoint, self.admin, {**switch, "chatAutoReply": True})
            self.assertTrue(server.load_store()["whatsappChats"][phone]["autoReply"])

    def test_whatsapp_status_publish_checks_account_and_has_no_incoming_media_route(self):
        account = "573000000001@s.whatsapp.net"
        jid = "573000000002@s.whatsapp.net"
        contacts = [{"jid": jid, "name": "Cliente Demo", "phone": "573000000002"}]
        base = "/api/admin/whatsapp/"
        audience = base + "status-audience?account=" + account
        payload = {"account": account, "contactIds": [jid], "text": "Estado de prueba", "backgroundColor": "#422331"}
        with patch.object(server, "linked_workspace", return_value={"account": account, "contacts": contacts}), \
                patch.object(server, "bridge_request", return_value={"contacts": contacts}) as bridge:
            self.request("GET", audience, expected=401)
            self.request("GET", audience, self.advisor, expected=403)
            self.request("GET", base + "status-media?id=estado", self.admin, expected=404)
            bridge.assert_not_called()
            self.assertEqual(self.request("GET", audience, self.admin)[0], {"contacts": contacts})
            bridge.reset_mock()
            self.request("POST", base + "statuses", self.admin, {**payload, "account": jid}, 409)
            self.request("POST", base + "statuses", self.admin, {**payload, "backgroundColor": "rojo"}, 400)
            bridge.assert_not_called()
            bridge.return_value = {"ok": True}
            self.request("POST", base + "statuses", self.admin, payload)
            bridge.assert_called_once_with("/publish-status", "POST", {
                "account": account, "text": "Estado de prueba", "recipients": [jid], "backgroundColor": "#422331", "media": None,
            }, timeout=90)

    def test_city_route_review_stops_and_position_retry(self):
        path = "/api/operations/routes"
        proposal = {"kind": "ciudad-zona", "department": "Valle del Cauca", "locality": "Cali", "estimateMinutes": 150}
        self.request("POST", path, self.advisor, proposal, 400)
        proposal["zone"] = "Norte"
        self.request("POST", path, self.admin, proposal, 403)
        data, _ = self.request("POST", path, self.advisor, proposal, 201)
        endpoint = path + "/" + data["route"]["id"]
        self.request("GET", endpoint, self.other, expected=404)
        self.request("PATCH", endpoint, self.advisor, {"action": "aprobar"}, 403)
        self.request("PATCH", endpoint, self.admin, {"action": "observar", "note": "Confirma la zona"})
        self.request("PATCH", endpoint, self.advisor, {**proposal, "action": "reenviar"})
        self.request("PATCH", endpoint, self.admin, {"action": "aprobar"})
        site = self.create_customer()["sites"][0]["id"]
        self.request("PATCH", endpoint, self.advisor, {"action": "agregar-parada", "siteId": site})
        self.request("PATCH", endpoint, self.advisor, {"action": "agregar-parada", "siteId": site}, 409)
        self.request("PATCH", endpoint, self.advisor, {"action": "iniciar"})
        pos = {"id": "punto-01", "lat": 3.44, "lng": -76.53, "at": datetime.now(timezone.utc).isoformat()}
        self.request("POST", endpoint + "/points", self.admin, {"points": [pos]}, 403)
        self.request("POST", endpoint + "/points", self.advisor, {"points": [{**pos, "lat": 100}]}, 400)
        for _ in range(2):
            gps, _ = self.request("POST", endpoint + "/points", self.advisor, {"points": [pos]})
            self.assertEqual(gps["count"], 1)
        for action in ("llegada", "entrega"):
            self.request("PATCH", endpoint, self.advisor, {"action": action, "siteId": site})
            self.request("PATCH", endpoint, self.advisor, {"action": action, "siteId": site}, 409)
        self.request("PATCH", endpoint, self.advisor, {"action": "finalizar"}, 409)
        self.request("PATCH", endpoint, self.advisor, {"action": "salida", "siteId": site})
        data, _ = self.request("PATCH", endpoint, self.advisor, {"action": "finalizar"})
        self.assertEqual(data["route"]["status"], "finalizada")
        self.assertEqual(data["route"]["deliveredCount"], 1)
        self.assertEqual(data["route"]["mapStops"][0]["lat"], 3.44)
        self.assertGreaterEqual(data["route"]["actualSeconds"], 0)
        self.request("POST", endpoint + "/points", self.advisor, {"points": [{**pos, "id": "punto-02"}]}, 409)
        self.request("GET", endpoint, self.admin)
        village, _ = self.request("POST", path, self.advisor, {"kind": "pueblo", "locality": "Dagua", "estimateMinutes": 50}, 201)
        self.assertEqual(village["route"]["zone"], "")

    def test_customer_lookup_site_and_payment_balances(self):
        customer = self.create_customer()
        path = "/api/operations/customers"
        for query in ("type=PASAPORTE&q=a00120", "q=3001002000", "q=cliente"):
            data, _ = self.request("GET", path + "?" + query, self.other)
            self.assertEqual([row["document"] for row in data["customers"]], ["A00120"])
        endpoint = path + "/" + customer["id"]
        directory, _ = self.request("GET", endpoint, self.other)
        self.assertEqual(directory["customer"]["id"], customer["id"])
        self.assertNotIn("advisorId", directory["customer"])
        self.request("POST", endpoint + "/sites", self.other, {"business": "Sucursal Centro", "address": "Calle 2", "city": "Cali"}, 201)
        order = {"siteId": customer["sites"][0]["id"], "mode": "venta", "deliveredOn": "2026-11-23",
                 "items": [{"productId": "cera-brillo", "quantity": 2, "unitPrice": 36000}],
                 "commitments": [{"dueOn": "2026-11-30", "amount": 72000}]}
        self.request("POST", endpoint + "/orders", self.advisor, order, 403)
        data, _ = self.request("POST", endpoint + "/orders", self.admin, order, 201)
        self.assertEqual(data["order"]["total"], 72000)
        other_view, _ = self.request("GET", endpoint, self.other)
        self.assertEqual(other_view["orders"], [])
        payment_path = "/api/operations/orders/" + data["order"]["id"] + "/payments"
        payment = {"amount": 20000, "paidOn": "2026-11-25", "method": "Transferencia", "requestId": "prueba-abono"}
        self.request("POST", payment_path, self.other, payment, 403)
        for _ in range(2):
            data, _ = self.request("POST", payment_path, self.admin, payment, 201)
            self.assertEqual(data["order"]["balance"], 52000)
        dues, _ = self.request("GET", "/api/operations/receivables", self.admin)
        self.assertEqual(dues["dues"][0]["balance"], 52000)
        self.request("POST", payment_path, self.admin, {**payment, "amount": 52000, "requestId": "pago-final"}, 201)
        dues, _ = self.request("GET", "/api/operations/receivables", self.admin)
        self.assertEqual(dues["dues"], [])

    def test_shared_sites_supply_departments_municipalities_and_optional_zones(self):
        base = "/api/operations"
        customer = {"name": "Cliente Compartido", "documentType": "CC", "document": "000952", "phone": "3120000421",
                    "email": "compartido@example.invalid", "business": "Sede Norte", "address": "Calle 4",
                    "department": "Valle del Cauca", "city": "Cali", "localityKind": "ciudad-zona"}
        self.request("POST", base + "/customers", self.advisor, customer, 400)
        data, _ = self.request("POST", base + "/customers", self.advisor, {**customer, "zone": "norte"}, 201)
        self.request("POST", base + "/customers", self.other, {**customer, "zone": "Norte"}, 409)
        site = data["customer"]["sites"][0]
        self.assertEqual((site["department"], site["city"], site["zone"]), ("Valle del Cauca", "Cali", "Norte"))
        found, _ = self.request("GET", base + "/customers?q=compartido%40example.invalid", self.other)
        self.assertEqual([row["id"] for row in found["customers"]], [data["customer"]["id"]])
        routes, _ = self.request("GET", base + "/routes", self.other)
        self.assertEqual([row["id"] for row in routes["sites"]], [site["id"]])
        proposed, _ = self.request("POST", base + "/routes", self.other,
                                   {"siteId": site["id"], "estimateMinutes": 20}, 201)
        route = proposed["route"]
        self.assertEqual((route["department"], route["locality"], route["zone"]), ("Valle del Cauca", "Cali", "Norte"))
        self.assertEqual(route["stops"][0]["department"], "Valle del Cauca")
        self.request("GET", base + "/routes/" + route["id"], self.advisor, expected=404)
        for place, kind in (("Palmira", "ciudad"), ("Dagua", "pueblo")):
            data, _ = self.request("POST", base + "/routes", self.other,
                                   {"locality": place, "kind": kind, "department": "Valle del Cauca", "estimateMinutes": 20}, 201)
            self.assertEqual(data["route"]["zone"], "")

    def test_walking_route_without_stops_records_distance_and_duration(self):
        data, _ = self.request("POST", "/api/operations/routes", self.advisor,
                               {"kind": "pueblo", "locality": "Prueba", "estimateMinutes": 20}, 201)
        path = "/api/operations/routes/" + data["route"]["id"]
        self.request("PATCH", path, self.admin, {"action": "aprobar"})
        self.request("PATCH", path, self.advisor, {"action": "iniciar"})
        positions = [{"id": "gps-" + str(i), "lat": 3.44 + i / 10000, "lng": -76.53,
                      "accuracy": 12, "at": datetime.now(timezone.utc).isoformat()} for i in range(3)]
        for _ in range(3):
            payload, _ = self.request("POST", path + "/points", self.advisor, {"points": positions})
            self.assertEqual(payload["count"], 3)
        data, _ = self.request("PATCH", path, self.advisor, {"action": "finalizar"})
        self.assertGreater(data["route"]["distanceMeters"], 20)
        self.assertGreaterEqual(data["route"]["actualSeconds"], 0)

    def test_active_route_records_unplanned_stops_and_exact_close(self):
        path = "/api/operations/routes"
        draft = {"kind": "pueblo", "department": "Valle del Cauca", "locality": "Dagua", "estimateMinutes": 25}
        endpoint = path + "/" + self.request("POST", path, self.advisor, draft, 201)[0]["route"]["id"]
        stop = {"action": "marcar-parada", "kind": "normal", "requestId": "parada-1",
                "position": {"lat": 3.441, "lng": -76.531, "accuracy": 9}}
        self.request("PATCH", endpoint, self.advisor, stop, 409)
        self.request("PATCH", endpoint, self.admin, {"action": "aprobar"})
        self.request("PATCH", endpoint, self.advisor, {"action": "iniciar"})
        origin = {"id": "inicio", "lat": 3.44, "lng": -76.53, "at": datetime.now(timezone.utc).isoformat()}
        self.request("POST", endpoint + "/points", self.advisor, {"points": [origin]})
        self.request("PATCH", endpoint, self.advisor, {**stop, "position": None}, 400)
        self.request("PATCH", endpoint, self.admin, stop, 403)
        for _ in range(2):
            data = self.request("PATCH", endpoint, self.advisor, stop)[0]["route"]
            self.assertEqual(len(data["stops"]), 1)
            self.assertEqual(data["deliveredCount"], 0)
        close = {"lat": 3.442, "lng": -76.532, "accuracy": 6}
        final = self.request("PATCH", endpoint, self.advisor, {"action": "finalizar", "position": close})[0]["route"]
        self.assertTrue(final["gpsAtFinish"])
        self.assertEqual([point["lat"] for point in final["points"]], [3.44, 3.441, 3.442])
        self.assertEqual([(item["name"], item["lat"]) for item in final["mapStops"]], [("Parada normal", 3.441)])
        self.request("PATCH", endpoint, self.advisor, {**stop, "requestId": "parada-despues"}, 409)

        second = path + "/" + self.request("POST", path, self.advisor, draft, 201)[0]["route"]["id"]
        self.request("PATCH", second, self.admin, {"action": "aprobar"})
        self.request("PATCH", second, self.advisor, {"action": "iniciar"})
        customer = self.create_customer()
        site = customer["sites"][0]
        payload = {**stop, "kind": "entrega", "siteId": site["id"]}
        self.request("PATCH", second, self.advisor, payload)
        again = self.request("PATCH", second, self.advisor, {**payload, "requestId": "parada-2"})[0]["route"]
        self.assertEqual(again["deliveredCount"], 2)
        self.assertEqual([item["siteId"] for item in again["stops"]], [site["id"]] * 2)
        self.assertEqual([item["name"] for item in again["mapStops"]], [customer["name"]] * 2)

    def test_stop_saves_delivery_once_and_can_attach_a_balance_after_closing(self):
        customer = self.create_customer()
        route_path = "/api/operations/routes"
        proposal = {"kind": "pueblo", "locality": "Dagua", "estimateMinutes": 25}
        route = self.request("POST", route_path, self.advisor, proposal, 201)[0]["route"]
        endpoint = route_path + "/" + route["id"]
        client_path = "/api/operations/customers/" + customer["id"]
        stop = {"action": "marcar-parada", "kind": "entrega", "siteId": customer["sites"][0]["id"], "requestId": "entrega-1",
                "position": {"lat": 3.44, "lng": -76.53, "accuracy": 8}}
        finance = {"terms": "credito", "total": 500000, "frequency": "mensual"}
        self.request("PATCH", endpoint, self.admin, {"action": "aprobar"})
        self.request("PATCH", endpoint, self.advisor, {"action": "iniciar"})
        self.request("PATCH", endpoint, self.advisor, {**stop, "delivery": {"terms": "credito", "total": 500000}}, 400)
        self.assertEqual(self.request("GET", endpoint, self.advisor)[0]["route"]["stops"], [])
        self.assertEqual(self.request("GET", client_path, self.advisor)[0]["orders"], [])
        for _ in range(2):
            data = self.request("PATCH", endpoint, self.advisor, {**stop, "delivery": finance})[0]["route"]
            self.assertEqual(len(data["stops"]), 1)
        entry = data["stops"][0]["delivery"]
        self.assertEqual((entry["customerId"], entry["total"], entry["terms"]), (customer["id"], 500000, "credito"))
        finance["total"] = 499999
        self.request("PATCH", endpoint, self.advisor, {**stop, "delivery": finance}, 409)
        self.assertEqual([row["id"] for row in self.request("GET", client_path, self.advisor)[0]["orders"]], [entry["id"]])
        self.request("PATCH", endpoint, self.advisor, {**stop, "kind": "cliente", "requestId": "visita-2"})
        self.request("PATCH", endpoint, self.advisor, {"action": "finalizar"})
        balance = {"action": "registrar-valor-parada", "stopId": "visita-2", "delivery": {"terms": "saldo", "total": 100000}}
        self.request("PATCH", endpoint, self.admin, balance, 403)
        updated = self.request("PATCH", endpoint, self.advisor, balance)[0]["route"]
        self.assertEqual(updated["status"], "finalizada")
        self.assertEqual(len(updated["points"]), 2)
        orders = self.request("GET", client_path, self.advisor)[0]["orders"]
        self.assertEqual(sorted(order["total"] for order in orders), [100000, 500000])
        due = self.request("GET", "/api/operations/receivables", self.advisor)[0]["dues"]
        self.assertEqual(sorted(row["balance"] for row in due), [100000, 500000])

    def test_stop_records_customer_delivery_new_balance_and_collection_without_selecting_a_site(self):
        customer = self.create_customer()
        routes = "/api/operations/routes"
        deliveries = "/api/operations/customers/" + customer["id"] + "/deliveries"
        route_id = self.request("POST", routes, self.advisor, {"kind": "ciudad", "locality": "Cali",
                                                            "estimateMinutes": 30}, 201)[0]["route"]["id"]
        endpoint = routes + "/" + route_id
        self.request("PATCH", endpoint, self.admin, {"action": "aprobar"})
        self.request("PATCH", endpoint, self.advisor, {"action": "iniciar"})
        base = {"action": "marcar-parada", "customerId": customer["id"],
                "position": {"lat": 3.44, "lng": -76.53, "accuracy": 8}}
        visit = self.request("PATCH", endpoint, self.advisor,
                             {**base, "kind": "normal", "requestId": "visita-cliente"})[0]["route"]
        self.assertEqual(visit["stops"][0]["customerName"], customer["name"])
        self.assertEqual(visit["mapStops"][0]["name"], customer["name"])
        delivery = self.request("PATCH", endpoint, self.advisor, {**base, "kind": "entrega", "requestId": "mercancia",
                                "delivery": {"total": 150000, "terms": "credito", "frequency": "semanal"}})[0]["route"]
        self.assertEqual(delivery["stops"][-1]["delivery"]["total"], 150000)
        self.assertEqual(delivery["deliveredCount"], 1)
        debt = {**base, "kind": "saldo", "requestId": "saldo", "delivery": {"terms": "saldo", "total": 100000}}
        order = self.request("PATCH", endpoint, self.advisor, debt)[0]["route"]["stops"][-1]["delivery"]
        self.request("PATCH", endpoint, self.advisor, debt)
        other_order = self.request("POST", deliveries, self.other, {"terms": "saldo", "total": 83000}, 201)[0]["order"]
        payment = {**base, "kind": "cobro", "requestId": "pago", "payment": {"orderId": order["id"], "amount": 40000,
                                                                         "method": "Efectivo"}}
        self.request("PATCH", endpoint, self.advisor, {**payment, "payment": {**payment["payment"], "orderId": other_order["id"]}}, 403)
        self.request("PATCH", endpoint, self.advisor, {**payment, "payment": {**payment["payment"], "amount": 100001}}, 400)
        for _ in range(2):
            route = self.request("PATCH", endpoint, self.advisor, payment)[0]["route"]
            self.assertEqual(len(route["stops"]), 4)
            self.assertEqual(route["stops"][-1]["payment"]["remaining"], 60000)
        self.request("PATCH", endpoint, self.advisor, {**payment, "payment": {**payment["payment"], "amount": 50000}}, 409)
        agenda = self.request("GET", "/api/operations/receivables", self.advisor)[0]
        self.assertTrue(all(row["customerName"] == customer["name"] for row in agenda["dues"]))
        self.assertEqual(next(row for row in agenda["dues"] if row["orderId"] == order["id"])["balance"], 60000)
        self.request("PATCH", endpoint, self.advisor, {**payment, "requestId": "pago-restante",
                                                       "payment": {**payment["payment"], "amount": 60000}})
        agenda = self.request("GET", "/api/operations/receivables", self.advisor)[0]
        self.assertNotIn(order["id"], [row["orderId"] for row in agenda["dues"]])

    def test_excel_preview_import_export_and_email_search(self):
        from openpyxl import Workbook, load_workbook
        book = Workbook()
        book.active.append(["Nombres", "Tipo de documento", "Documento", "Celular", "Correo electrónico", "Dirección",
                            "Municipio", "Ciudad o pueblo", "Autoriza correo", "Departamento", "Zona"])
        book.active.append(["Prueba Demo", "CC", "00042010", "3000005555", "demo@example.invalid", "Calle Demo", "Dagua",
                            "Pueblo", "Sí", "Valle del Cauca", ""])
        book.active.append(["Fila incompleta", "CC", "", "", None, None, "Cali", "Ciudad", "No"])
        stream = io.BytesIO()
        book.save(stream)
        file = base64.b64encode(stream.getvalue()).decode()
        path = "/api/operations/customers"
        result, _ = self.request("POST", path + "/import", self.advisor, {"file": file, "preview": True})
        self.assertEqual((result["accepted"], result["errors"][0]["row"]), (1, 3))
        before, _ = self.request("GET", path, self.advisor)
        self.assertEqual(before["customers"], [])
        self.request("POST", path + "/import", self.advisor, {"file": file, "preview": False})
        result, _ = self.request("GET", path + "?q=DEMO%40example.invalid", self.advisor)
        customer = result["customers"][0]
        self.assertEqual(customer["document"], "00042010")
        self.assertEqual(customer["sites"][0]["kind"], "pueblo")
        self.assertEqual(customer["sites"][0]["department"], "Valle del Cauca")
        self.assertTrue(customer["allowEmailCampaigns"])
        result, _ = self.request("GET", path + "/export", self.advisor)
        book = load_workbook(io.BytesIO(base64.b64decode(result["file"])))
        self.assertEqual(book.active["C2"].value, "00042010")
        headers = [cell.value for cell in book.active[1]]
        self.assertEqual(book.active[2][headers.index("Departamento")].value, "Valle del Cauca")
        book.close()

    def test_excel_third_party_report_detects_headers_and_imports_more_than_500_rows(self):
        from openpyxl import Workbook

        book = Workbook()
        sheet = book.active
        sheet["A2"] = "Reporte de terceros"
        sheet["A4"] = "Clientes"
        headings = ["Nombre tercero", "Tipo de identificación", "Identificación", "Digito verificación", "Sucursal",
                    "Nombre Comercial", "Dirección", "Ciudad", "Teléfono.", "Nombres contacto", "Vendedor", "Estado"]
        for column, title in enumerate(headings, 1):
            sheet.cell(7, column, title)
        sheet.append(["Barbería Demo", "NIT", "900123456", 3, None, "Local Demo", "Calle 1", "Cali",
                      "602-4600001-17", "Contacto demo", None, "Activo"])
        for offset in range(502):
            sheet.append(["Cliente demo", "Cédula de ciudadanía", str(10000000 + offset), 0, None, None,
                          "Carrera 2", "Cali", f"000-{3000000000 + offset}-", None, None, "Activo"])
        sheet.append(["Fila incompleta", "Cédula de ciudadanía", "10009999", None, None, None, None,
                      "Cali", "--", None, None, "Activo"])
        sheet.append(["Procesado en: hoy"] * len(headings))
        stream = io.BytesIO()
        book.save(stream)
        file = base64.b64encode(stream.getvalue()).decode()
        path = "/api/operations/customers"
        preview, _ = self.request("POST", path + "/import", self.advisor, {"file": file, "preview": True})
        self.assertEqual(preview["accepted"], 503)
        self.assertEqual(preview["errors"], [{"row": 511, "message": "Completa Teléfono, Dirección."}])
        self.assertEqual(self.request("GET", path, self.advisor)[0]["customers"], [])
        result, _ = self.request("POST", path + "/import", self.advisor, {"file": file, "preview": False})
        self.assertEqual(result["accepted"], 503)
        business = self.request("GET", path + "?q=900123456&type=NIT", self.advisor)[0]["customers"][0]
        self.assertEqual((business["document"], business["verificationDigit"], business["phone"], business["phoneExtension"]),
                         ("900123456", "3", "+576024600001", "17"))
        self.assertFalse(business["allowWhatsAppCampaigns"])
        mobile = self.request("GET", path + "?q=3000000000", self.advisor)[0]["customers"][0]
        self.assertEqual(mobile["phone"], "+573000000000")
        self.assertTrue(self.request("POST", path + "/import", self.advisor, {"file": file, "preview": True})[0]["errors"])
        self.assertEqual(len(self.request("GET", path, self.advisor)[0]["customers"]), 503)

    def test_excel_checks_typed_identification_and_accepts_shared_colombian_phone(self):
        from openpyxl import Workbook

        book = Workbook()
        book.active.append(["Nombre", "Tipo de documento", "Número de documento", "Dígito de verificación",
                            "Teléfono", "Dirección", "Ciudad"])
        book.active.append(["Negocio Uno", "NIT", "900123456-3", "", "+57 602 460 0001", "Calle 1", "Tuluá"])
        book.active.append(["Negocio Dos", "NIT", "900123457", "4", "6024600001", "Calle 2", "Tuluá"])
        book.active.append(["Persona", "CC", "900123456", "", "00576024600001", "Calle 3", "Tuluá"])
        book.active.append(["Duplicado", "NIT", "900123456", "3", "3000000000", "Calle 4", "Tuluá"])
        book.active.append(["Teléfono local", "CC", "12345", "", "4600001", "Calle 5", "Tuluá"])
        book.active.append(["Teléfono extranjero", "CC", "12346", "", "+54 11 1234 5678", "Calle 6", "Tuluá"])
        stream = io.BytesIO()
        book.save(stream)
        file = base64.b64encode(stream.getvalue()).decode()
        path = "/api/operations/customers"
        preview, _ = self.request("POST", path + "/import", self.advisor, {"file": file, "preview": True})
        self.assertEqual(preview["accepted"], 3)
        self.assertEqual(preview["errors"], [
            {"row": 5, "message": "Ya existe una ficha con ese tipo y número de documento."},
            {"row": 6, "message": "Indica un teléfono colombiano completo (+57 y 10 dígitos)."},
            {"row": 7, "message": "Indica un teléfono colombiano completo (+57 y 10 dígitos)."},
        ])
        self.request("POST", path + "/import", self.advisor, {"file": file, "preview": False})
        shared, _ = self.request("GET", path + "?q=%2B576024600001", self.advisor)
        self.assertEqual(len(shared["customers"]), 3)
        self.assertTrue(all(row["phone"] == "+576024600001" for row in shared["customers"]))
        nit, _ = self.request("GET", path + "?q=900123456-3&type=NIT", self.advisor)
        self.assertEqual([(row["document"], row["verificationDigit"]) for row in nit["customers"]], [("900123456", "3")])
        chat = {"name": "+576024600001", "phone": "576024600001"}
        server.wa_add_customer_names([chat], shared["customers"])
        self.assertEqual(chat["name"], "+576024600001")

    def test_live_directory_filters_and_exports_only_selected_customers(self):
        from openpyxl import load_workbook

        path = "/api/operations/customers"
        base = {"documentType": "CC", "address": "Calle Demo", "city": "Cali", "business": "Sede de prueba"}
        first = self.request("POST", path, self.advisor, {**base, "name": "Ángela Vásquez", "document": "00042010",
                             "phone": "+57 3131234567", "email": "uno@example.invalid"}, 201)[0]["customer"]
        second = self.request("POST", path, self.other, {**base, "name": "Ángela Díaz", "document": "00042011",
                              "documentType": "CE", "phone": "3141234567", "email": "dos@example.invalid"}, 201)[0]["customer"]
        third = self.request("POST", path, self.advisor, {**base, "name": "Álvaro Santos", "document": "00042012",
                             "phone": "3151234567"}, 201)[0]["customer"]
        for query, matches in (
            ("q=angela+vasq", [first]), ("q=0004201&type=CE", [second]),
            ("q=%2B57+313123", [first]), ("q=314123", [second]), ("q=UNO%40exam", [first]),
        ):
            with self.subTest(query=query):
                result = self.request("GET", f"{path}?{query}", self.advisor)[0]
                self.assertEqual([row["id"] for row in result["customers"]], [row["id"] for row in matches])
        selected = {"ids": [second["id"], first["id"], second["id"]]}
        self.request("POST", path + "/export", data=selected, expected=401)
        self.request("POST", path + "/export", self.advisor, selected, 404)
        self.request("POST", path + "/export", self.advisor, {"ids": []}, 400)
        result = self.request("POST", path + "/export", self.admin, selected)[0]
        book = load_workbook(io.BytesIO(base64.b64decode(result["file"])), read_only=True)
        try:
            records = list(book.active.iter_rows(min_row=2, max_col=3, values_only=True))
            self.assertEqual([row[2] for row in records], [second["document"], first["document"]])
            self.assertNotIn(third["document"], {row[2] for row in records})
        finally:
            book.close()

    def test_campaign_media_upload_and_preview_use_admin_session(self):
        from PIL import Image
        sample = io.BytesIO()
        Image.new("RGB", (20, 20), "red").save(sample, "PNG")
        data = sample.getvalue()
        endpoint = "/api/operations/campaigns"
        key = str(uuid4())
        packet = {"uploadId": key, "name": "cera.png", "offset": 0, "total": len(data),
                  "chunk": base64.b64encode(data).decode()}
        self.request("POST", endpoint + "/media", self.advisor, packet, 403)
        result, _ = self.request("POST", endpoint + "/media", self.admin, packet)
        self.assertTrue(result["complete"])
        body = {"name": "Cliente Demo", "documentType": "CC", "document": "198765",
                "phone": "3000001000", "city": "Cali", "address": "Calle Demo",
                "business": "Barbería Demo", "allowWhatsAppCampaigns": True}
        self.request("POST", "/api/operations/customers", self.advisor, body, 201)
        draft = {"channel": "whatsapp", "scope": "ciudad", "locality": "Cali",
                 "title": "Novedades", "imageTemplate": "novedad_foto", "language": "es_CO", "mediaIds": [key]}
        result, _ = self.request("POST", endpoint, self.admin, draft)
        self.assertEqual((result["total"], result["attachments"], result["messagesPerRecipient"]), (1, 1, 1))
        self.assertFalse(result["ready"])
        self.request("POST", endpoint, self.admin, {**draft, "imageTemplate": ""}, 400)

    def test_credit_creates_calendar_and_notice_without_advisor_action(self):
        customer = self.create_customer()
        route = "/api/operations/customers/" + customer["id"]
        starts = server.receivables.local_now().date()
        due = (starts + timedelta(days=3)).isoformat()
        body = {"siteId": customer["sites"][0]["id"], "mode": "venta", "terms": "credito",
                "deliveredOn": starts.isoformat(), "dueOn": due, "initialPayment": 20000, "requestId": "venta-automatico-01",
                "items": [{"productId": "cera-brillo", "quantity": 2, "unitPrice": 36000}]}
        ids = [self.request("POST", route + "/orders", self.admin, body, 201)[0]["order"]["id"] for _ in range(2)]
        self.assertEqual(ids[0], ids[1])
        agenda = "/api/operations/receivables"
        data, _ = self.request("GET", agenda, self.advisor)
        self.assertEqual([(row["dueOn"], row["balance"]) for row in data["dues"]], [(due, 52000)])
        self.assertEqual([item["title"] for item in data["notifications"]], ["Cobro agendado"])
        outsider, _ = self.request("GET", agenda, self.other)
        self.assertEqual(outsider["dues"], [])
        self.request("POST", agenda + "/calendar", self.advisor, {"enabled": True}, 403)
        feed, _ = self.request("POST", agenda + "/calendar", self.admin, {"enabled": True})
        from urllib.parse import urlsplit
        parts = urlsplit(feed["calendarUrl"])
        calendar_path = parts.path + "?" + parts.query

        def calendar_status():
            con = HTTPConnection(*self.http.server_address, timeout=5)
            try:
                con.request("GET", calendar_path)
                result = con.getresponse()
                return result.status, result.read().decode("utf-8")
            finally:
                con.close()

        status, ical = calendar_status()
        self.assertEqual(status, 200)
        self.assertIn("DTSTART;VALUE=DATE:" + due.replace("-", ""), ical)
        self.assertNotIn(customer["name"], ical)
        self.assertNotIn("52000", ical)
        payment = {"amount": 52000, "paidOn": starts.isoformat(), "method": "Transferencia", "requestId": "pago-final"}
        self.request("POST", "/api/operations/orders/" + ids[0] + "/payments", self.admin, payment, 201)
        data, _ = self.request("GET", agenda, self.advisor)
        self.assertEqual(data["dues"], [])
        self.assertNotIn("BEGIN:VEVENT", calendar_status()[1])
        self.request("POST", agenda + "/calendar", self.admin, {"enabled": False})
        self.assertEqual(calendar_status()[0], 404)

    def test_cash_sale_never_creates_debt_or_calendar_entry(self):
        customer = self.create_customer()
        data, _ = self.request("POST", "/api/operations/customers/" + customer["id"] + "/orders", self.admin,
                               {"siteId": customer["sites"][0]["id"], "mode": "venta", "terms": "contado",
                                "deliveredOn": "2026-10-21",
                                "items": [{"productId": "cera-brillo", "quantity": 1, "unitPrice": 36000}]}, 201)
        self.assertEqual((data["order"]["balance"], data["order"]["dues"]), (0, []))

    def test_collection_queue_uses_authorized_channels_and_current_balance(self):
        customer = self.create_customer()
        route = "/api/operations/customers/" + customer["id"]
        self.request("PATCH", route + "/collection", self.admin, {"channel": "whatsapp"})
        start = datetime(2026, 11, 30, 8, tzinfo=server.receivables.COLOMBIA)
        sale = {"siteId": customer["sites"][0]["id"], "mode": "venta", "terms": "credito",
                "deliveredOn": "2026-11-30", "dueOn": "2026-12-02",
                "items": [{"productId": "cera-brillo", "quantity": 2, "unitPrice": 36000}]}
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server.campaigns, "readiness", return_value={"whatsapp": False}) as channels, \
                patch.object(server.campaigns, "deliver_whatsapp") as transport, \
                patch.dict(os.environ, {"VM_COLLECTION_WA_SCHEDULED_TEMPLATE": "agendado_demo",
                                        "VM_COLLECTION_WA_DUE_TEMPLATE": "vence_demo",
                                        "VM_COLLECTION_WA_LANGUAGE": "es_CO"}):
            order = self.request("POST", route + "/orders", self.admin, sale, 201)[0]["order"]
            self.assertFalse(server.next_collection_notice())
            transport.assert_not_called()
            channels.return_value = {"whatsapp": True}
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            job, to, _ = transport.call_args.args
            self.assertEqual((job["template"], job["variables"][2], to["address"]),
                             ("agendado_demo", "$72.000 COP", "573001002000"))
            payments = "/api/operations/orders/" + order["id"] + "/payments"
            self.request("POST", payments, self.admin,
                         {"amount": 20000, "paidOn": "2026-11-30", "method": "Transferencia", "requestId": "abono-prueba"}, 201)
            clock.return_value = start + timedelta(days=2, minutes=59)
            self.assertFalse(server.next_collection_notice())
            clock.return_value = start + timedelta(days=2, hours=1)
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            job = transport.call_args.args[0]
            self.assertEqual((job["template"], job["variables"][2]), ("vence_demo", "$52.000 COP"))
            self.assertEqual(transport.call_count, 2)

    def test_reminder_button_uses_registered_whatsapp_and_the_current_balance(self):
        customer = self.create_customer()
        agenda = "/api/operations/receivables"
        start = datetime(2027, 2, 2, 9, tzinfo=server.receivables.COLOMBIA)
        linked = {"connected": True, "me": {"id": "573000000000:7@s.whatsapp.net"}}
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server, "ensure_wa_bridge"), patch.object(server, "bridge_status", return_value={}) as status, \
                patch.object(server, "bridge_request", return_value={"ok": True}) as send:
            route = "/api/operations/customers/" + customer["id"] + "/deliveries"
            order = self.request("POST", route, self.advisor, {"total": 100000, "terms": "saldo"}, 201)[0]["order"]
            payment_url = "/api/operations/orders/" + order["id"] + "/payments"
            self.request("POST", payment_url, self.advisor, {"amount": 20000, "paidOn": "2027-02-02", "method": "Efectivo"}, 201)
            data, _ = self.request("GET", agenda, self.advisor)
            self.assertEqual(data["dues"][0]["reminderPhone"], "573001002000")
            endpoint = agenda + "/" + data["dues"][0]["id"] + "/reminder"
            self.request("POST", endpoint, data={}, expected=401)
            self.request("POST", endpoint, self.other, {}, 404)
            self.request("POST", endpoint, self.advisor, {}, 503)
            send.assert_not_called()
            status.return_value = linked
            self.request("POST", endpoint, self.advisor, {})
            self.request("POST", endpoint, self.admin, {}, 409)
            send.assert_called_once()
            message = send.call_args.args[2]
            self.assertEqual(message["account"], "573000000000@s.whatsapp.net")
            self.assertEqual(message["jid"], "573001002000@s.whatsapp.net")
            self.assertIn("$80.000 COP", message["text"])
            self.assertIn("02/02/2027", message["text"])
            self.assertEqual(self.request("GET", agenda, self.advisor)[0]["dues"][0]["manualReminderState"], "enviado")
            clock.return_value = start + timedelta(days=1)
            send.side_effect = TimeoutError
            self.request("POST", endpoint, self.advisor, {}, 502)
            self.request("POST", endpoint, self.advisor, {}, 409)
            self.assertEqual(send.call_count, 2)
            self.request("POST", payment_url, self.advisor, {"amount": 80000, "paidOn": "2027-02-03", "method": "Efectivo"}, 201)
            self.request("POST", endpoint, self.advisor, {}, 404)

    def test_due_reminder_uses_linked_whatsapp_without_meta_or_a_manual_click(self):
        customer = self.create_customer()
        endpoint = "/api/operations/customers/" + customer["id"]
        agenda = "/api/operations/receivables"
        start = datetime(2026, 12, 3, 9, tzinfo=server.receivables.COLOMBIA)
        connected = {"connected": True, "me": {"id": "573000000000:7@s.whatsapp.net"}}
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server, "bridge_status", return_value={}) as bridge, \
                patch.object(server, "bridge_request", return_value={"ok": True}) as send, \
                patch.object(server.campaigns, "deliver_whatsapp") as cloud:
            due = self.request("POST", endpoint + "/deliveries", self.advisor,
                               {"total": 100000, "terms": "saldo"}, 201)[0]["order"]
            self.assertEqual(self.request("GET", endpoint, self.admin)[0]["customer"]["collectionChannel"], "whatsapp")
            self.assertFalse(server.next_collection_notice())
            clock.return_value = start + timedelta(days=2, minutes=-1)
            bridge.return_value = connected
            self.assertFalse(server.next_collection_notice())
            clock.return_value = start + timedelta(days=2)
            bridge.return_value = {}
            self.assertFalse(server.next_collection_notice())
            self.assertEqual(self.request("GET", agenda, self.admin)[0]["dues"][0]["automaticReminderState"], "pendiente")
            send.assert_not_called()
            payment_url = "/api/operations/orders/" + due["id"] + "/payments"
            self.request("POST", payment_url, self.advisor,
                         {"amount": 20000, "paidOn": "2026-12-05", "method": "Efectivo"}, 201)
            bridge.return_value = connected
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            send.assert_called_once()
            self.assertEqual(send.call_args.args[:2], ("/send", "POST"))
            payload = send.call_args.args[2]
            self.assertEqual(payload["account"], "573000000000@s.whatsapp.net")
            self.assertEqual(payload["to"], "573001002000")
            self.assertIn("Venció el 03/12/2026", payload["text"])
            self.assertIn("Total a recoger: $80.000 COP", payload["text"])
            self.assertIn("Saldo total pendiente con Vinicius Molding: $80.000 COP", payload["text"])
            row = self.request("GET", agenda, self.admin)[0]["dues"][0]
            self.assertEqual(row["automaticReminderState"], "enviado")
            self.request("POST", agenda + "/" + row["id"] + "/reminder", self.admin, {}, 409)

            self.request("PATCH", endpoint + "/collection", self.admin, {"channel": "panel"})
            clock.return_value = start + timedelta(days=4)
            self.assertFalse(server.next_collection_notice())
            self.request("PATCH", endpoint + "/collection", self.admin, {"channel": "whatsapp"})
            self.assertTrue(server.next_collection_notice())
            self.request("POST", payment_url, self.advisor,
                         {"amount": 80000, "paidOn": "2026-12-07", "method": "Efectivo"}, 201)
            clock.return_value = start + timedelta(days=6)
            self.assertFalse(server.next_collection_notice())
            self.assertEqual(send.call_count, 2)
            cloud.assert_not_called()

    def test_automatic_reminder_excludes_balance_already_reminded_manually_today(self):
        customer = self.create_customer()
        endpoint = "/api/operations/customers/" + customer["id"]
        agenda = "/api/operations/receivables"
        start = datetime(2026, 12, 3, 9, tzinfo=server.receivables.COLOMBIA)
        connected = {"connected": True, "me": {"id": "573000000000@s.whatsapp.net"}}
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server, "bridge_status", return_value=connected), \
                patch.object(server, "ensure_wa_bridge"), patch.object(server, "bridge_request", return_value={"ok": True}) as send:
            for amount in (100000, 30000):
                self.request("POST", endpoint + "/deliveries", self.advisor, {"total": amount, "terms": "saldo"}, 201)
            row = next(item for item in self.request("GET", agenda, self.admin)[0]["dues"] if item["balance"] == 100000)
            clock.return_value = start + timedelta(days=2, minutes=-1)
            self.request("POST", agenda + "/" + row["id"] + "/reminder", self.admin, {})
            clock.return_value = start + timedelta(days=2)
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            self.assertEqual(send.call_count, 2)
            self.assertIn("Total a recoger: $30.000 COP", send.call_args.args[2]["text"])
            self.assertIn("Saldo total pendiente con Vinicius Molding: $130.000 COP", send.call_args.args[2]["text"])

    def test_collection_reminders_keep_independent_whatsapp_and_email_deliveries(self):
        customer = self.create_customer()
        endpoint = "/api/operations/customers/" + customer["id"]
        agenda = "/api/operations/receivables"
        notices = "/api/admin/notifications"
        start = datetime(2027, 2, 2, 9, tzinfo=server.receivables.COLOMBIA)
        self.request("PATCH", endpoint + "/collection", self.admin, {"channel": "both"}, 400)
        with server.LOCK:
            store = server.load_store()
            store["fieldCustomers"][0]["email"] = "cliente@example.invalid"
            server.save_store(store)
        self.request("PATCH", endpoint + "/collection", self.advisor, {"channel": "both"}, 403)
        self.request("PATCH", endpoint + "/collection", self.admin, {"channel": "both"})
        self.assertEqual(self.request("GET", endpoint, self.admin)[0]["customer"]["collectionChannel"], "both")
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server.campaigns, "readiness", return_value={"whatsapp": False, "email": False}) as ready, \
                patch.object(server.campaigns, "smtp_settings", return_value={"from": "vinicius@example.invalid"}), \
                patch.object(server, "collection_whatsapp_account", return_value="573000000000@s.whatsapp.net"), \
                patch.object(server, "send_linked_collection_message") as send_wa, \
                patch.object(server.campaigns, "send_email") as send_mail:
            order = self.request("POST", endpoint + "/deliveries", self.advisor, {"total": 100000, "terms": "saldo"}, 201)[0]["order"]
            clock.return_value += timedelta(days=2)
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            row = self.request("GET", agenda, self.advisor)[0]["dues"][0]
            self.assertEqual(row["reminderChannels"], ["whatsapp", "email"])
            self.assertEqual(row["automaticReminderStates"], {"whatsapp": "enviado", "email": "pendiente"})
            send_wa.assert_called_once()
            send_mail.assert_not_called()
            self.request("POST", "/api/operations/orders/" + order["id"] + "/payments", self.advisor,
                         {"amount": 40000, "paidOn": "2027-02-04", "method": "Efectivo"}, 201)
            ready.return_value["email"] = True
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            send_mail.assert_called_once()
            mail = send_mail.call_args.args[0]
            self.assertEqual(mail["To"], "cliente@example.invalid")
            self.assertIn("$60.000 COP", mail.get_content())
            send_wa.assert_called_once()
            reminders = [item for item in self.request("GET", notices, self.advisor)[0]["notifications"]
                         if item["title"] == "Recordatorio de cobro"]
            self.assertEqual(len(reminders), 1)
            self.assertEqual(reminders[0]["deliveries"], {"whatsapp": "enviado", "email": "enviado"})

    def test_enabling_both_preserves_the_whatsapp_reminder_already_sent_today(self):
        customer = self.create_customer()
        endpoint = "/api/operations/customers/" + customer["id"]
        start = datetime(2027, 2, 2, 9, tzinfo=server.receivables.COLOMBIA)
        with server.LOCK:
            store = server.load_store()
            store["fieldCustomers"][0]["email"] = "cliente@example.invalid"
            server.save_store(store)
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server.campaigns, "readiness", return_value={"whatsapp": False, "email": True}), \
                patch.object(server.campaigns, "smtp_settings", return_value={"from": "vinicius@example.invalid"}), \
                patch.object(server, "collection_whatsapp_account", return_value="573000000000@s.whatsapp.net"), \
                patch.object(server, "send_linked_collection_message") as send_wa, \
                patch.object(server.campaigns, "send_email") as send_mail:
            self.request("POST", endpoint + "/deliveries", self.advisor, {"total": 100000, "terms": "saldo"}, 201)
            clock.return_value += timedelta(days=2)
            self.assertTrue(server.next_collection_notice())
            send_wa.assert_called_once()
            send_mail.assert_not_called()
            self.request("PATCH", endpoint + "/collection", self.admin, {"channel": "both"})
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            send_wa.assert_called_once()
            send_mail.assert_called_once()

    def test_panel_alerts_and_quotes_can_be_read_and_removed_per_user(self):
        customer = self.create_customer()
        when = datetime(2027, 2, 2, 10, tzinfo=server.receivables.COLOMBIA)
        endpoint = "/api/admin/notifications"
        ref = "VM-COT-F01234"
        with patch.object(server.receivables, "local_now", return_value=when):
            route = "/api/operations/customers/" + customer["id"] + "/deliveries"
            self.request("POST", route, self.advisor, {"total": 100000, "terms": "saldo"}, 201)
            with server.LOCK:
                store = server.load_store()
                server.wa_record_quote(store, {"phone": customer["phone"], "name": customer["name"], "cart": []}, ref)
                server.save_store(store)
            panel = self.request("GET", endpoint, self.advisor)[0]
            self.assertNotIn("quotes", panel)
            self.assertNotIn("advisorWaiting", panel)
            self.assertEqual({item["type"] for item in panel["notifications"]}, {"cobro"})
            alert = next(item for item in panel["notifications"] if item["type"] == "cobro")
            self.assertEqual(alert["href"], "#/panel/cobros?fecha=2027-02-02")
            self.assertEqual(alert["day"], "2027-02-02")
            self.request("POST", endpoint, self.advisor, {"id": alert["id"]})
            own_alerts = self.request("GET", endpoint, self.advisor)[0]["notifications"]
            self.assertTrue(next(item for item in own_alerts if item["id"] == alert["id"])["read"])
            self.request("POST", endpoint, self.advisor, {"id": alert["id"], "remove": True})
            self.request("POST", endpoint, self.advisor, {"quoteId": ref}, 403)
            self.request("GET", "/api/staff/quotes", self.advisor, expected=403)
            self.request("GET", "/api/staff/quotes?ref=" + ref, self.advisor, expected=403)
            self.request("GET", "/api/staff/quotes?pdf=1&ref=" + ref, self.advisor, expected=403)
            own_panel = self.request("GET", endpoint, self.advisor)[0]
            self.assertNotIn(alert["id"], [item["id"] for item in own_panel["notifications"]])
            admin_panel = self.request("GET", endpoint, self.admin)[0]
            self.assertFalse(admin_panel["quotes"][0]["read"])
            self.assertFalse(next(item for item in admin_panel["notifications"] if item["id"] == alert["id"])["read"])
            self.request("POST", endpoint, self.admin, {"quoteId": ref})
            self.assertTrue(self.request("GET", "/api/staff/quotes", self.admin)[0]["quotes"][0]["read"])
            self.request("POST", endpoint, self.admin, {"quoteId": ref, "remove": True})
            self.assertEqual(self.request("GET", "/api/staff/quotes", self.admin)[0]["quotes"], [])
            self.assertEqual(self.request("GET", "/api/staff/quotes?ref=" + ref, self.admin)[0]["quote"]["id"], ref)
            self.assertEqual(len(self.request("GET", "/api/operations/receivables", self.advisor)[0]["dues"]), 1)

    def test_installed_push_uses_the_same_role_and_route_scope_as_the_panel(self):
        push_path = "/api/staff/push"
        urls = {}
        for role, cookie in (("admin", self.admin), ("asesor", self.advisor), ("otro", self.other)):
            endpoint = "https://fcm.googleapis.com/fcm/send/prueba-" + role
            keys = {"p256dh": base64.urlsafe_b64encode(bytes(65)).decode(),
                    "auth": base64.urlsafe_b64encode(bytes(16)).decode()}
            self.request("POST", push_path, cookie, {"subscription": {"endpoint": endpoint, "keys": keys}})
            urls[endpoint] = role

        customer = self.create_customer()
        routes = "/api/operations/routes"
        body = {"kind": "pueblo", "locality": "Dagua", "estimateMinutes": 50}
        route = self.request("POST", routes, self.advisor, body, 201)[0]["route"]
        self.request("PATCH", routes + "/" + route["id"], self.admin, {"action": "aprobar"})
        when = datetime(2027, 2, 2, 10, tzinfo=server.receivables.COLOMBIA)
        with patch.object(server.receivables, "local_now", return_value=when):
            self.request("POST", "/api/operations/customers/" + customer["id"] + "/deliveries",
                         self.advisor, {"total": 100000, "terms": "saldo"}, 201)
            with server.LOCK:
                store = server.load_store()
                for kind, title in (("shop", "Catálogo abierto"), ("advisor", "Pide hablar con un asesor"),
                                    ("order", "Nuevo pedido web"), ("quote", "Nueva cotización")):
                    server.wa_push_notification(store, kind, title, "", meta={"advisorId": self.advisor_user["id"]})
                server.save_store(store)
            with patch.object(server.time, "sleep", side_effect=[None] * 10 + [StopIteration]), \
                    patch.object(server.staff_push, "deliver", return_value="sent") as deliver:
                with self.assertRaises(StopIteration):
                    server.run_staff_push()

            for role, cookie in (("admin", self.admin), ("asesor", self.advisor), ("otro", self.other)):
                panel = self.request("GET", "/api/admin/notifications", cookie)[0]
                sent = [call.args[1] for call in deliver.call_args_list if urls[call.args[0]["endpoint"]] == role]
                self.assertCountEqual([row["id"] for row in sent], [row["id"] for row in panel["notifications"]])
                if role == "asesor":
                    self.assertEqual({row["type"] for row in panel["notifications"]}, {"route", "cobro"})
                    self.assertEqual(panel["unreadByType"]["route"], 1)
                    self.assertEqual([row["title"] for row in panel["notifications"] if row["type"] == "route"], ["Ruta aprobada"])
                    self.assertIn("#/panel/rutas/" + route["id"], [row["href"] for row in sent])
                elif role == "otro":
                    self.assertEqual([row["href"] for row in sent], ["#/panel/clientes/" + customer["id"]])
                else:
                    self.assertTrue({"route", "cobro", "customer", "advisor", "quote", "shop", "order"} <=
                                    {row["type"] for row in panel["notifications"]})

    def test_upcoming_alert_links_to_the_advisors_open_payment_without_sending_to_the_customer(self):
        customer = self.create_customer()
        start = datetime(2027, 2, 2, 8, tzinfo=server.receivables.COLOMBIA)
        endpoint = "/api/admin/notifications"
        deliveries = "/api/operations/customers/" + customer["id"] + "/deliveries"
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server.receivables, "send_notice") as send:
            order = self.request("POST", deliveries, self.advisor,
                                 {"total": 100000, "terms": "credito", "frequency": "semanal"}, 201)[0]["order"]
            self.assertEqual(self.request("GET", endpoint, self.advisor)[0]["unreadByType"]["cobro"], 0)
            clock.return_value += timedelta(days=5)
            self.assertFalse(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            payload = self.request("GET", endpoint, self.advisor)[0]
            self.assertEqual(payload["unreadByType"]["cobro"], 1)
            [alert] = payload["notifications"]
            self.assertEqual(alert["title"], "Cobro próximo")
            self.assertEqual(alert["delivery"], "panel")
            self.assertEqual(alert["day"], "2027-02-09")
            self.assertEqual(alert["paymentHref"], "#/panel/clientes/" + customer["id"] + "?cobro=" + order["id"])
            self.assertEqual(self.request("GET", endpoint, self.other)[0]["unreadByType"]["cobro"], 0)
            self.request("POST", "/api/operations/orders/" + order["id"] + "/payments", self.advisor,
                         {"amount": 100000, "paidOn": "2027-02-07", "method": "Efectivo"}, 201)
            self.assertEqual(self.request("GET", endpoint, self.advisor)[0]["unreadByType"]["cobro"], 0)
            send.assert_not_called()

    def test_delivery_amount_only_and_automatic_reminders(self):
        customer = self.create_customer()
        endpoint = "/api/operations/customers/" + customer["id"]
        agenda = "/api/operations/receivables"
        self.request("PATCH", endpoint + "/collection", self.admin, {"channel": "whatsapp"})
        start = datetime(2027, 1, 31, 8, tzinfo=server.receivables.COLOMBIA)
        weekly = {"total": 500000, "terms": "credito", "frequency": "semanal", "requestId": "delivery-week"}
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server.campaigns, "readiness", return_value={"whatsapp": True}), \
                patch.object(server.campaigns, "deliver_whatsapp") as transport, \
                patch.dict(os.environ, {"VM_COLLECTION_WA_REMINDER_TEMPLATE": "recordatorio_demo"}):
            deliveries = endpoint + "/deliveries"
            self.request("POST", deliveries, self.other, {"total": 100, "terms": "credito"}, 400)
            self.request("POST", deliveries, self.other, {"total": 100, "terms": "credito", "frequency": []}, 400)
            self.request("POST", deliveries, data=weekly, expected=401)
            first = self.request("POST", deliveries, self.other, weekly, 201)[0]["order"]
            retry = self.request("POST", deliveries, self.other, weekly, 201)[0]["order"]
            self.assertEqual(first["id"], retry["id"])
            self.assertNotIn("items", first)
            self.request("POST", deliveries, self.advisor, weekly, 409)
            second = self.request("POST", deliveries, self.advisor, {**weekly, "total": 100000, "requestId": "delivery-other"}, 201)[0]["order"]
            cash = self.request("POST", deliveries, self.advisor, {"total": 120000, "terms": "contado"}, 201)[0]["order"]
            self.assertEqual((cash["balance"], cash["dues"]), (0, []))
            for frequency, due, notice_count in (("quincenal", "2027-02-15", 3), ("mensual", "2027-02-28", 2)):
                order = self.request("POST", deliveries, self.advisor, {"total": 300000, "terms": "credito", "frequency": frequency}, 201)[0]["order"]
                self.assertEqual(order["dues"][0]["dueOn"], due)
                entries = self.request("GET", agenda, self.admin)[0]["reminders"]
                self.assertEqual(sum(row["orderId"] == order["id"] for row in entries), notice_count)
            mine = self.request("GET", agenda, self.other)[0]
            self.assertEqual([row["noticeOn"] for row in mine["reminders"]], ["2027-02-05", "2027-02-06"])
            self.assertEqual([row["dueOn"] for row in mine["dues"]], ["2027-02-07"])
            calendar = server.receivables.calendar_feed(mine, start).decode("utf-8")
            self.assertIn("DTSTART:20270205T140000Z", calendar)
            self.assertEqual(calendar.count("BEGIN:VALARM"), 2)
            self.assertEqual(self.request("GET", endpoint, self.other)[0]["orders"][0]["id"], first["id"])
            self.assertFalse(server.next_collection_notice())
            clock.return_value = start + timedelta(days=5, hours=1)
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            job = transport.call_args.args[0]
            self.assertEqual(job["template"], "recordatorio_demo")
            self.assertIn("07/02/2027 por la entrega del 31/01/2027", job["variables"][1])
            self.assertEqual(job["variables"][2:], ["$600.000 COP", "$1.200.000 COP"])
            self.request("POST", "/api/operations/orders/" + second["id"] + "/payments", self.admin,
                         {"amount": 100000, "paidOn": "2027-02-05", "method": "Efectivo"}, 201)
            clock.return_value = start + timedelta(days=6, hours=1)
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            self.assertEqual(transport.call_args.args[0]["variables"][2:], ["$500.000 COP", "$1.100.000 COP"])
            clock.return_value = start + timedelta(days=7, hours=1)
            self.assertFalse(server.next_collection_notice())
            self.assertEqual(transport.call_count, 2)

    def test_delivery_reminder_email_shows_dates_amount_and_balance(self):
        entry = {"dues": [{"dueOn": "2027-03-08", "deliveredOn": "2027-03-01", "balance": 500000}],
                 "customerBalance": 900000}
        with patch.object(server.campaigns, "send_email") as send, \
                patch.object(server.campaigns, "smtp_settings", return_value={"from": "avisos@example.invalid"}):
            server.receivables.send_notice({"phase": "reminder", "channel": "email"}, entry,
                                          {"name": "Cliente", "email": "cliente@example.invalid"}, {}, {})
        message = send.call_args.args[0].get_content()
        self.assertIn("08/03/2027 por la entrega del 01/03/2027", message)
        self.assertIn("Total a recoger: $500.000 COP.", message)
        self.assertIn("Saldo total pendiente con Vinicius Molding: $900.000 COP.", message)

    def test_google_mail_authorization_drives_collection_email_and_calendar(self):
        gmail = server.gmail_oauth
        endpoint = "/api/admin/collection-email"
        agenda = "/api/operations/receivables"
        email = "pagos@example.invalid"
        redirect = server.wa_site_url() + gmail.CALLBACK
        credentials = {"web": {"client_id": "prueba.apps.googleusercontent.com",
                               "client_secret": "secreto-de-prueba",
                               "redirect_uris": [redirect]}}
        setup = {"credentials": credentials, "email": email}
        self.request("POST", endpoint, data=setup, expected=401)
        self.request("POST", endpoint, self.advisor, setup, expected=403)
        self.request("POST", endpoint, self.admin, setup, origin="https://otro.example", expected=403)
        self.request("POST", endpoint, self.admin, setup)
        self.assertNotIn("googleMail", self.request("GET", agenda, self.advisor)[0])

        def begin():
            authorization, _ = self.request("POST", endpoint + "/connect", self.admin, {})
            url = urlsplit(authorization["url"])
            self.assertEqual((url.scheme, url.netloc), ("https", "accounts.google.com"))
            query = parse_qs(url.query)
            self.assertEqual(query["login_hint"], [email])
            self.assertEqual(query["redirect_uri"], [redirect])
            self.assertIn(gmail.SEND_SCOPE, query["scope"][0].split())
            self.assertEqual(query["code_challenge_method"], ["S256"])
            return query["state"][0]

        def callback(state, cookie):
            con = HTTPConnection(*self.http.server_address, timeout=5)
            try:
                con.request("GET", gmail.CALLBACK + "?code=prueba&state=" + state, headers={"Cookie": cookie})
                response = con.getresponse()
                self.assertEqual(response.status, 303)
                self.assertEqual(response.getheader("Referrer-Policy"), "no-referrer")
                self.assertEqual(response.getheader("Cache-Control"), "no-store")
                return response.getheader("Location").rsplit("=", 1)[-1]
            finally:
                con.close()

        messages = []

        def google(request, **_):
            url = request.full_url
            if url == gmail.TOKEN_URL:
                fields = parse_qs(request.data.decode())
                if fields["grant_type"] == ["authorization_code"]:
                    self.assertEqual(fields["code"], ["prueba"])
                    self.assertTrue(fields["code_verifier"][0])
                    payload = {"access_token": "token-demo", "refresh_token": "renovacion-demo", "scope": gmail.SEND_SCOPE}
                else:
                    self.assertEqual(fields["refresh_token"], ["renovacion-demo"])
                    payload = {"access_token": "token-envio", "expires_in": 3600}
            elif url.endswith("/userinfo"):
                self.assertEqual(request.get_header("Authorization"), "Bearer token-demo")
                payload = {"email": email, "email_verified": True}
            else:
                self.assertEqual(url, gmail.SEND_URL)
                self.assertEqual(request.get_header("Authorization"), "Bearer token-envio")
                raw = json.loads(request.data)["raw"]
                decoded = base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4))
                messages.append(BytesParser(policy=policy.default).parsebytes(decoded))
                payload = {}
            return io.BytesIO(json.dumps(payload).encode())

        with patch.object(gmail, "urlopen", side_effect=google) as transport:
            state = begin()
            self.assertEqual(callback(state, self.advisor), "sesion")
            transport.assert_not_called()
            self.assertEqual(callback(state, self.admin), "conectado")
            self.assertEqual(callback(state, self.admin), "sesion")
            status = self.request("GET", agenda, self.admin)[0]["googleMail"]
            self.assertEqual(status, {"configured": True, "connected": True, "email": email, "redirect": redirect})

            contact = {"name": "Cliente de prueba", "documentType": "CC", "document": "000414",
                       "phone": "3000000014", "email": "cliente@example.invalid",
                       "business": "Sede de prueba", "address": "Calle 1", "city": "Cali"}
            day = datetime(2027, 2, 1, 10, tzinfo=server.receivables.COLOMBIA)
            with patch.object(server.receivables, "local_now", return_value=day), \
                    patch.object(server.campaigns, "smtp_settings", return_value={"host": "", "from": ""}):
                customer = self.request("POST", "/api/operations/customers", self.advisor, contact, 201)[0]["customer"]
                customer_path = "/api/operations/customers/" + customer["id"]
                self.request("PATCH", customer_path + "/collection", self.admin, {"channel": "email"})
                self.request("POST", customer_path + "/deliveries", self.advisor,
                             {"total": 120000, "terms": "credito", "frequency": "semanal"}, 201)
                self.assertTrue(server.next_collection_invitation())
                self.assertFalse(server.next_collection_invitation())
            with patch.object(server.receivables, "local_now", return_value=day + timedelta(days=5)), \
                    patch.object(server.campaigns, "smtp_settings", return_value={"host": "", "from": ""}):
                self.assertTrue(server.next_collection_notice())
                self.assertFalse(server.next_collection_notice())
        invitation, notice = messages
        self.assertEqual(invitation["To"], contact["email"])
        self.assertEqual(invitation["From"].addresses[0].addr_spec, email)
        calendar_part = next(part for part in invitation.walk() if part.get_content_type() == "text/calendar")
        self.assertIn("ORGANIZER:mailto:" + email, calendar_part.get_content())
        self.assertIn("Total a recoger: $120.000 COP", notice.get_content())

    def test_customer_calendar_invitation_sends_updates_and_cancellation(self):
        contact = {"name": "Cliente Calendario", "documentType": "CC", "document": "000412",
                   "phone": "3000000012", "email": "usuario+agenda@example.invalid",
                   "business": "Sede de prueba", "address": "Calle 1", "city": "Cali"}
        day = datetime(2026, 12, 5, 10, tzinfo=server.receivables.COLOMBIA)
        settings = {"host": "smtp.example.invalid", "from": "Vinicius Molding <pagos@example.invalid>"}
        with patch.object(server.receivables, "local_now", return_value=day), \
                patch.object(server.campaigns, "smtp_settings", return_value=settings), \
                patch.object(server.campaigns, "send_email") as send:
            customer = self.request("POST", "/api/operations/customers", self.advisor, contact, 201)[0]["customer"]
            endpoint = "/api/operations/customers/" + customer["id"]
            order = self.request("POST", endpoint + "/deliveries", self.advisor, {
                "total": 150000, "terms": "credito", "frequency": "semanal",
            }, 201)[0]["order"]
            self.assertEqual(self.request("GET", "/api/operations/receivables", self.admin)[0]["dues"][0]["calendarInviteState"],
                             "pendiente")
            self.assertTrue(server.next_collection_invitation())
            self.assertFalse(server.next_collection_invitation())
            message = send.call_args.args[0]
            self.assertEqual(message["To"], "usuario+agenda@example.invalid")
            part = next(item for item in message.walk() if item.get_content_type() == "text/calendar")
            self.assertEqual((part.get_content_type(), part.get_param("method")), ("text/calendar", "REQUEST"))
            self.assertEqual(message.get_content_type(), "multipart/alternative")
            self.assertIsNone(part.get_filename())
            invite = part.get_payload(decode=True).decode()
            self.assertIn("ATTENDEE;RSVP=TRUE:mailto:usuario%2Bagenda@example.invalid", invite)
            self.assertIn("ORGANIZER:mailto:pagos@example.invalid", invite)
            self.assertIn("DTSTART:20261212T140000Z", invite)
            self.assertIn("TRIGGER;VALUE=DATE-TIME:20261210T140000Z", invite)
            self.assertIn("TRIGGER;VALUE=DATE-TIME:20261211T140000Z", invite)
            first_uid = next(line for line in invite.splitlines() if line.startswith("UID:"))
            self.assertEqual(self.request("GET", "/api/operations/receivables", self.admin)[0]["dues"][0]["calendarInviteState"],
                             "enviado")

            with server.LOCK:
                store = server.load_store()
                entry = next(row for row in store["fieldOrders"] if row["id"] == order["id"])
                entry["commitments"][0]["dueOn"] = "2026-12-14"
                server.save_store(store)
            self.assertTrue(server.next_collection_invitation())
            change = next(item for item in send.call_args.args[0].walk()
                          if item.get_content_type() == "text/calendar").get_payload(decode=True).decode()
            self.assertIn(first_uid, change)
            self.assertIn("SEQUENCE:1", change)
            self.assertIn("DTSTART:20261214T140000Z", change)
            self.request("POST", "/api/operations/orders/" + order["id"] + "/payments", self.advisor,
                         {"amount": 150000, "paidOn": "2026-12-05", "method": "Efectivo"}, 201)
            self.assertTrue(server.next_collection_invitation())
            self.assertFalse(server.next_collection_invitation())
            part = next(item for item in send.call_args.args[0].walk() if item.get_content_type() == "text/calendar")
            cancel = part.get_payload(decode=True).decode()
            self.assertEqual(part.get_param("method"), "CANCEL")
            self.assertIn(first_uid, cancel)
            self.assertIn("SEQUENCE:2", cancel)
            self.assertIn("STATUS:CANCELLED", cancel)
            self.assertEqual(send.call_count, 3)

    def test_overdue_calendar_invite_waits_for_mail_and_retries_without_a_download(self):
        contact = {"name": "Cliente Demo", "documentType": "CC", "document": "000413",
                   "phone": "3000000013", "email": "cliente@example.invalid",
                   "business": "Sede de prueba", "address": "Calle 1", "city": "Cali"}
        start = datetime(2026, 12, 3, 9, tzinfo=server.receivables.COLOMBIA)
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server.campaigns, "smtp_settings", return_value={}) as smtp, \
                patch.object(server.campaigns, "send_email", side_effect=[
                    server.campaigns.smtplib.SMTPDataError(451, b"Temporal"), None,
                ]) as send:
            customer = self.request("POST", "/api/operations/customers", self.advisor, contact, 201)[0]["customer"]
            endpoint = "/api/operations/customers/" + customer["id"]
            self.request("POST", endpoint + "/deliveries", self.advisor, {"total": 100000, "terms": "saldo"}, 201)
            online = start + timedelta(days=2, hours=2)
            clock.return_value = online
            row = self.request("GET", "/api/operations/receivables", self.advisor)[0]["dues"][0]
            self.assertEqual((row["calendarInviteState"], row["calendarInviteDay"]), ("sin_correo", "2026-12-07"))
            self.assertFalse(server.next_collection_invitation())
            send.assert_not_called()
            route = "/api/operations/receivables/" + row["id"] + "/invitation.ics"
            self.request("GET", route, self.advisor, expected=404)
            smtp.return_value = {"host": "smtp.example.invalid", "from": "pagos@example.invalid"}
            self.assertTrue(server.next_collection_invitation())
            self.assertFalse(server.next_collection_invitation())
            pending = self.request("GET", "/api/operations/receivables", self.advisor)[0]["dues"][0]
            self.assertEqual(pending["calendarInviteState"], "pendiente")
            clock.return_value = online + timedelta(minutes=2)
            self.assertTrue(server.next_collection_invitation())
            self.assertFalse(server.next_collection_invitation())
            self.assertEqual(send.call_count, 2)
            for call in send.call_args_list:
                event = next(item for item in call.args[0].walk()
                             if item.get_content_type() == "text/calendar").get_payload(decode=True).decode()
                self.assertIn("SEQUENCE:0", event)
                self.assertIn("DTSTART:20261207T140000Z", event)
            sent = self.request("GET", "/api/operations/receivables", self.advisor)[0]["dues"][0]
            self.assertEqual(sent["calendarInviteState"], "enviado")

    def test_consignment_value_and_recurring_balance_are_separate(self):
        customer = self.create_customer()
        endpoint = "/api/operations/customers/" + customer["id"]
        orders = "/api/operations/orders/"
        agenda = "/api/operations/receivables"
        self.request("PATCH", endpoint + "/collection", self.admin, {"channel": "whatsapp"})
        start = datetime(2027, 1, 31, 8, tzinfo=server.receivables.COLOMBIA)
        with patch.object(server.receivables, "local_now", return_value=start) as clock, \
                patch.object(server.campaigns, "readiness", return_value={"whatsapp": True}), \
                patch.object(server.campaigns, "deliver_whatsapp") as send, \
                patch.dict(os.environ, {"VM_COLLECTION_WA_REMINDER_TEMPLATE": "recordatorio_demo"}):
            deliveries = endpoint + "/deliveries"
            stock = self.request("POST", deliveries, self.other,
                                 {"total": 1000000, "terms": "consignacion", "frequency": "bimestral"}, 201)[0]["order"]
            self.assertEqual((stock["merchandiseRemaining"], stock["balance"], stock["reviewOn"]), (1000000, 0, "2027-03-31"))
            other_view = self.request("GET", endpoint, self.advisor)[0]["orders"]
            self.assertEqual(other_view[0]["merchandiseRemaining"], 1000000)
            update = orders + stock["id"] + "/consignment"
            self.request("POST", update, self.advisor, {"remaining": 700000, "previous": 1000000}, 403)
            self.request("POST", update, self.other, {"remaining": 700000, "previous": 1000000})
            self.request("POST", update, self.other, {"remaining": 600000, "previous": 1000000}, 409)
            debt = self.request("POST", deliveries, self.other, {"total": 100000, "terms": "saldo"}, 201)[0]["order"]
            payments = orders + debt["id"] + "/payments"
            self.request("POST", payments, self.advisor, {"amount": 100000, "paidOn": "2027-01-31", "method": "Efectivo"}, 403)
            calendar = self.request("GET", agenda, self.admin)[0]
            self.assertEqual(calendar["dues"][0]["balance"], 100000)
            self.assertEqual(calendar["reviews"][0]["merchandiseRemaining"], 700000)
            self.assertFalse(server.next_collection_notice())
            clock.return_value = start + timedelta(days=2, hours=1)
            self.assertTrue(server.next_collection_notice())
            self.assertFalse(server.next_collection_notice())
            self.assertEqual(send.call_args.args[0]["variables"][2:], ["$100.000 COP", "$100.000 COP"])
            self.request("POST", payments, self.other, {"amount": 40000, "paidOn": "2027-02-02", "method": "Efectivo"}, 201)
            clock.return_value = start + timedelta(days=3, hours=1)
            self.assertFalse(server.next_collection_notice())
            clock.return_value = start + timedelta(days=4, hours=1)
            self.assertTrue(server.next_collection_notice())
            self.assertEqual(send.call_args.args[0]["variables"][2:], ["$60.000 COP", "$60.000 COP"])
            self.request("POST", payments, self.other, {"amount": 60000, "paidOn": "2027-02-04", "method": "Efectivo"}, 201)
            clock.return_value = start + timedelta(days=6, hours=1)
            self.assertFalse(server.next_collection_notice())
            calendar = self.request("GET", agenda, self.other)[0]
            self.assertEqual((calendar["dues"], calendar["reminders"]), ([], []))
            credit = self.request("POST", deliveries, self.other, {"total": 200000, "terms": "credito", "frequency": "mensual"}, 201)[0]["order"]
            calendar = self.request("GET", agenda, self.other)[0]
            due_on = date.fromisoformat(credit["dues"][0]["dueOn"])
            delivered = clock.return_value.date()
            self.assertEqual([row["noticeOn"] for row in calendar["reminders"]],
                             [(delivered + timedelta(days=22)).isoformat(), (due_on - timedelta(days=3)).isoformat()])
            credit_two_months = self.request("POST", deliveries, self.other,
                                             {"total": 350000, "terms": "credito", "frequency": "bimestral"}, 201)[0]["order"]
            self.assertEqual(credit_two_months["dues"][0]["dueOn"], "2027-04-06")
            reminders = self.request("GET", agenda, self.other)[0]["reminders"]
            self.assertEqual([row["noticeOn"] for row in reminders if row["orderId"] == credit_two_months["id"]],
                             ["2027-02-28", "2027-04-03"])

    def test_pending_reminder_is_cancelled_when_payment_clears_balance(self):
        customer = self.create_customer()
        route = "/api/operations/customers/" + customer["id"]
        self.request("PATCH", route + "/collection", self.admin, {"channel": "whatsapp"})
        now = server.receivables.local_now().date()
        sale = {"siteId": customer["sites"][0]["id"], "mode": "venta", "terms": "credito",
                "deliveredOn": now.isoformat(), "dueOn": (now + timedelta(days=2)).isoformat(),
                "items": [{"productId": "cera-brillo", "quantity": 1, "unitPrice": 36000}]}
        order = self.request("POST", route + "/orders", self.admin, sale, 201)[0]["order"]
        key = order["id"] + "-0:scheduled"
        self.assertEqual(server.load_store()["collectionNotices"][key]["state"], "pendiente")
        self.request("POST", "/api/operations/orders/" + order["id"] + "/payments", self.admin,
                     {"amount": 36000, "paidOn": now.isoformat(), "method": "Transferencia", "requestId": "liquidado-prueba"}, 201)
        self.assertEqual(server.load_store()["collectionNotices"][key]["state"], "omitido")
