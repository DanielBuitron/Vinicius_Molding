import base64
import io
import json
import os
import tempfile
import unittest
from uuid import uuid4
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

from PIL import Image

import campaign_media
import campaigns
import product_photos
import server
import whatsapp_advice


def demo_photo(color):
    output = io.BytesIO()
    Image.new("RGB", (840, 640), color).save(output, "JPEG")
    return "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode()


class InventoryPhotoTests(unittest.TestCase):
    def test_multiple_uploads_cover_thumbnail_and_rollback(self):
        with tempfile.TemporaryDirectory() as folder:
            web = Path(folder)
            inputs = [demo_photo("#216651"), demo_photo("#dd4878")]
            album, files = product_photos.prepare_album(web, {"photos": inputs})
            self.assertEqual((len(album), len(files)), (2, 4))
            with self.assertRaises(RuntimeError):
                with product_photos.write_uploads(web, files):
                    self.assertTrue((web / album[0]).is_file())
                    raise RuntimeError("fallo simulado antes de guardar")
            self.assertFalse((web / album[0]).is_file())
            with product_photos.write_uploads(web, files):
                self.assertTrue((web / album[0]).is_file())
            reordered, uploads = product_photos.prepare_album(web, {"photos": album[::-1]})
            self.assertEqual(reordered, album[::-1])
            self.assertEqual(uploads, {})
            thumbnail = album[0].replace(".webp", "-480.webp")
            with Image.open(web / thumbnail) as image:
                self.assertEqual(image.format, "WEBP")
                self.assertEqual(max(image.size), 480)
            with self.assertRaises(ValueError):
                product_photos.prepare_album(web, {"photos": [inputs[0], "assets/../config.json"]})

    def test_seed_covers_and_saved_album_survive_store_load(self):
        self.assertTrue(all((server.WEB / item["image"]).is_file() and item["image"].startswith("assets/estudio/")
                            for item in server.SEED_PRODUCTS))
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}):
            store = server.fresh_store()
            store["products"][0].update(image="assets/product-uploads/a.webp", photos=["assets/product-uploads/a.webp"])
            server.save_store(store)
            product = server.public_product(server.load_store()["products"][0])
            self.assertEqual(product["image"], product["photos"][0])


class CampaignTests(unittest.TestCase):
    def customer(self, key, phone, city, kind, allowed=True):
        return {"id": key, "name": "Cliente " + key, "phone": phone, "email": key + "@example.invalid",
                "allowWhatsAppCampaigns": allowed, "allowEmailCampaigns": allowed,
                "sites": [{"city": city, "kind": kind}]}

    def test_linked_audiences_use_location_or_the_selected_saved_contacts(self):
        clients = [self.customer("a", "3000001000", "Jamundí", "pueblo"),
                   self.customer("b", "3000002000", "Jamundí", "ciudad", False),
                   self.customer("c", "3000003000", "Jamundí", "ciudad")]
        clients[0]["sites"][0]["department"] = "Valle del Cauca"
        clients[1]["sites"][0]["department"] = "Valle del Cauca"
        clients[2]["sites"][0]["department"] = "Cauca"
        base = {"channel": "whatsapp", "transport": "session", "title": "Prueba", "message": "Hola"}
        draft = campaigns.campaign_input({**base, "source": "customers", "department": "VALLE DEL CAUCA",
                                          "locality": "jamundi"})
        self.assertEqual([row["customerId"] for row in campaigns.linked_audience(clients, draft, [], {})], ["a"])
        contacts = [{"jid": "573000001000@s.whatsapp.net", "phone": "573000001000", "name": "Ana"},
                    {"jid": "573000002000@s.whatsapp.net", "phone": "573000002000", "name": "Luis"},
                    {"jid": "88008@lid", "phone": "", "name": "Sara"}]
        selection = {**base, "source": "contacts", "contactIds": [item["jid"] for item in contacts]}
        with self.assertRaises(server.operations.OperationError):
            campaigns.campaign_input(selection)
        draft = campaigns.campaign_input({**selection, "contactPermission": "1"})
        eligible = campaigns.linked_audience(clients, draft, contacts, {"3000001000": True})
        self.assertEqual([row["jid"] for row in eligible], ["88008@lid"])

    def test_linked_campaign_waits_for_original_account_and_sends_media_through_bridge(self):
        original = "573111000001@s.whatsapp.net"
        picture = {"id": str(uuid4()), "name": "cera.jpg", "mime": "image/jpeg", "size": 10}
        video = {"id": str(uuid4()), "name": "demo.mp4", "mime": "video/mp4", "size": 25}
        client = self.customer("a", "3000001000", "Cali", "ciudad")
        draft = campaigns.campaign_input({"channel": "whatsapp", "transport": "session", "source": "customers",
                                          "title": "Prueba", "message": "Hola {nombre}"}, [picture, video])
        draft["account"] = original
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}), patch.object(server.time, "sleep"), \
                patch.object(server, "bridge_request") as bridge, patch.object(server, "linked_workspace") as workspace:
            store = server.fresh_store()
            job = campaigns.make_job(draft, campaigns.linked_audience([client], draft, [], {}), "demo", {"id": "admin"})
            store.update(fieldCustomers=[client], campaigns=[job])
            server.save_store(store)
            workspace.return_value = {"account": "573111000002@s.whatsapp.net"}
            self.assertFalse(server.send_next_campaign_recipient())
            bridge.assert_not_called()
            workspace.return_value = {"account": original}
            self.assertTrue(server.send_next_campaign_recipient())
            self.assertTrue(server.send_next_campaign_recipient())
            sent = [call.args[2] for call in bridge.call_args_list]
            self.assertEqual([row["account"] for row in sent], [original, original])
            self.assertEqual([row["media"][0]["type"] for row in sent], ["image", "video"])
            self.assertEqual([row["media"][0]["caption"] for row in sent], ["Hola Cliente a", ""])
            self.assertEqual(campaigns.campaign_summary(server.load_store()["campaigns"][0])["sent"], 1)

    def test_segmentation_consent_and_deduplication(self):
        customers = [self.customer("a", "3000001000", "Jamundí", "ciudad"),
                     self.customer("b", "573000001000", "Jamundi", "ciudad"),
                     self.customer("c", "3000002000", "Dagua", "pueblo"),
                     self.customer("d", "3000003000", "Jamundí", "ciudad", False)]
        base = {"channel": "whatsapp", "title": "prueba", "template": "producto_nuevo", "language": "es_CO"}
        cases = [({"scope": "ciudad", "locality": "JAMUNDI"}, ["a"]),
                 ({"scope": "pueblo", "locality": "Dagua"}, ["c"]), ({"scope": "general"}, ["a", "c"])]
        for scope, expected in cases:
            draft = campaigns.campaign_input({**base, **scope})
            audience = campaigns.campaign_audience(customers, draft)
            self.assertEqual([row["customerId"] for row in audience], expected)
        mail = campaigns.campaign_input({"channel": "email", "scope": "general", "title": "prueba", "subject": "Para ti",
                                         "message": "Hola {nombre}"})
        self.assertEqual(len(campaigns.campaign_audience(customers, mail)), 3)

    def test_worker_checks_current_consent_and_persists_results(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}), patch.object(server.time, "sleep"), \
                patch.object(campaigns, "deliver_whatsapp") as transport:
            store = server.fresh_store()
            customers = [self.customer("a", "3000001000", "Cali", "ciudad"),
                         self.customer("b", "3000002000", "Cali", "ciudad")]
            draft = campaigns.campaign_input({"channel": "whatsapp", "scope": "general", "title": "prueba",
                                              "template": "novedad", "language": "es_CO", "variables": "{nombre}"})
            job = campaigns.make_job(draft, campaigns.campaign_audience(customers, draft), "demo", {"id": "admin"})
            customers[1]["allowWhatsAppCampaigns"] = False
            store.update(fieldCustomers=customers, campaigns=[job])
            server.save_store(store)
            self.assertTrue(server.send_next_campaign_recipient())
            self.assertTrue(server.send_next_campaign_recipient())
            self.assertFalse(server.send_next_campaign_recipient())
            transport.assert_called_once()
            results = campaigns.campaign_summary(server.load_store()["campaigns"][0])
            self.assertEqual((results["sent"], results["skipped"]), (1, 1))

    def test_chunks_accept_retries_and_keep_attachments_private(self):
        from operations import OperationError
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            key = str(uuid4())
            owner = {"id": "dueño"}
            jpeg = base64.b64decode(demo_photo("red").split(",")[1])
            body = {"uploadId": key, "name": "cera.jpg", "total": len(jpeg), "offset": 0}
            position = len(jpeg) // 2
            first = {**body, "chunk": base64.b64encode(jpeg[:position]).decode()}
            for _ in range(2):
                self.assertEqual(campaign_media.upload_part(folder, owner, first), {"offset": position, "complete": False})
            with self.assertRaises(OperationError):
                campaign_media.resolve_media(folder, owner, [key])
            second = {**body, "offset": position, "chunk": base64.b64encode(jpeg[position:]).decode()}
            self.assertTrue(campaign_media.upload_part(folder, owner, second)["complete"])
            self.assertEqual(campaign_media.resolve_media(folder, owner, [key])[0]["mime"], "image/jpeg")
            with self.assertRaises(OperationError):
                campaign_media.resolve_media(folder, {"id": "otro-admin"}, [key])
            with self.assertRaises(OperationError):
                campaign_media.upload_part(folder, owner, {**body, "uploadId": str(uuid4()), "total": 4, "chunk": "eHh4eA=="})

    def test_whatsapp_uses_correct_template_header_and_counts_partial_delivery(self):
        picture = {"id": str(uuid4()), "name": "cera.jpg", "mime": "image/jpeg", "size": 10}
        video = {"id": str(uuid4()), "name": "demo.mp4", "mime": "video/mp4", "size": 25}
        draft = campaigns.campaign_input({"channel": "whatsapp", "scope": "general", "title": "Multimedia",
                                          "imageTemplate": "catalogo_foto", "videoTemplate": "catalogo_video", "language": "es_CO",
                                          "variables": "{nombre}"}, [picture, video])
        recipients = [self.customer("a", "3000001000", "Cali", "ciudad"),
                      self.customer("b", "3000002000", "Cali", "ciudad")]
        audience = campaigns.campaign_audience(recipients, draft)
        with patch.object(campaigns, "meta_request", return_value={"messages": [{"id": "demo"}]}) as sender:
            campaigns.deliver_whatsapp(draft, audience[0], {}, ("video", "video-demo"))
            payload = json.loads(sender.call_args.args[2])
        self.assertEqual(payload["template"]["name"], "catalogo_video")
        self.assertEqual(payload["template"]["components"][0]["parameters"][0]["video"]["id"], "video-demo")
        self.assertEqual(payload["template"]["components"][1]["parameters"][0]["text"], "Cliente a")
        with tempfile.TemporaryDirectory() as directory, patch.object(server, "DATA", Path(directory) / "store.json"), \
                patch.object(server, "read_config", return_value={}), patch.object(server.time, "sleep"), \
                patch.object(campaigns, "upload_whatsapp_media", side_effect=["foto", "video"]) as upload, \
                patch.object(campaigns, "deliver_whatsapp", side_effect=[None, ValueError(), None, None]) as transport:
            store = server.fresh_store()
            store.update(fieldCustomers=recipients, campaigns=[campaigns.make_job(draft, audience, "demo", {"id": "admin"})])
            server.save_store(store)
            for _ in range(4):
                self.assertTrue(server.send_next_campaign_recipient())
            self.assertFalse(server.send_next_campaign_recipient())
            summary = campaigns.campaign_summary(server.load_store()["campaigns"][0])
            self.assertEqual((summary["sent"], summary["partial"], summary["messagesPerRecipient"]), (1, 1, 2))
            self.assertEqual(upload.call_count, 2)
            self.assertEqual([call.args[-1] for call in transport.call_args_list],
                             [("image", "foto"), ("video", "video"), ("image", "foto"), ("video", "video")])

    def test_email_delivers_two_images_and_a_video_in_one_message(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, {
                "VM_SMTP_HOST": "smtp.example.invalid", "VM_SMTP_FROM": "envios@example.invalid", "VM_SMTP_SECURITY": "starttls",
                "VM_SMTP_PORT": "587", "VM_SMTP_USER": "", "VM_SMTP_PASSWORD": ""}), \
                patch.object(campaigns.smtplib, "SMTP") as smtp:
            folder = Path(directory)
            media = [{"id": str(uuid4()), "name": name, "mime": mime} for name,mime in
                     [("frente.jpg", "image/jpeg"), ("detalle.png", "image/png"), ("uso.mp4", "video/mp4")]]
            for item in media:
                campaign_media.media_file(folder, item["id"]).write_bytes(b"Demo")
            draft = campaigns.campaign_input({"channel": "email", "scope": "general", "title": "Multimedia",
                                              "subject": "Hola {nombre}", "message": "Cera nueva"}, media)
            recipient = {"address": "cliente@example.invalid", "name": "Cliente Demo", "locality": "Cali"}
            campaigns.deliver_email(draft, recipient, "https://example.invalid/baja", folder)
            sender = smtp.return_value.__enter__.return_value
            sender.send_message.assert_called_once()
            message = sender.send_message.call_args.args[0]
            self.assertEqual([item.get_filename() for item in message.iter_attachments()], ["frente.jpg", "detalle.png", "uso.mp4"])

class WhatsAppTests(unittest.TestCase):
    def test_catalog_image_intents_use_real_product_views(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"):
            products = server.SEED_PRODUCTS
            expected = server.WEB / "assets/estudio/fotografias/shampoo-proteccion-en-caja.webp"
            cases = (
                ("Mándame fotos del shampoo blanco", None, "shampoo-proteccion", 2),
                ("Foto de la caja del shampoo protección capilar", None, "shampoo-proteccion", 1),
                ("¿Y la caja?", "shampoo-proteccion", "shampoo-proteccion", 1),
                ("¿Otra foto?", "shampoo-proteccion", "shampoo-proteccion", 1),
                ("¿Me sirve la cera moldeadora con cabello fino? Envíame una foto", None, "cera-brillo", 1),
            )
            for question, context, product_id, count in cases:
                with self.subTest(question=question):
                    answer = server.wa_bot_answer(question, products, "0000000000", context)
                    self.assertEqual(answer["productId"], product_id)
                    self.assertEqual(len(answer["media"]), count)
                    for attachment in answer["media"]:
                        self.assertEqual(attachment["mimetype"], "image/jpeg")
                        self.assertTrue(Path(attachment["path"]).is_file())
                    if "foto de la caja" in question.lower():
                        self.assertEqual(answer["media"][0]["path"], str(product_photos.whatsapp_image(expected, Path(folder))))
                    if question == "Mándame fotos del shampoo blanco":
                        directory = expected.parent
                        self.assertEqual([attachment["path"] for attachment in answer["media"]], [
                            str(product_photos.whatsapp_image(directory / f"shampoo-proteccion-{view}.webp", Path(folder)))
                            for view in ("tres-cuartos", "reverso")
                        ])
            answer = server.wa_bot_answer("Foto de la seda", products, "0000000000", "cera-brillo")
            self.assertFalse(answer["media"])
            answer = server.wa_bot_answer("Foto del reverso de la cera moldeadora", products, "0000000000")
            self.assertIn("no encuentro", answer["reply"])
            self.assertFalse(answer["media"])

    def test_buys_the_displayed_product_by_reference(self):
        products = server.SEED_PRODUCTS
        phone = "0000000000"
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"):
            shown = server.wa_bot_answer("Tónico orgánico", products, phone)
            self.assertEqual(shown["productId"], "tonico")
            self.assertEqual(len(shown["media"]), 1)
            self.assertEqual(shown["cart"], [])
            bought = server.wa_bot_answer("Quiero comprar ese", products, phone, shown["productId"])
            self.assertEqual(bought["reply"], "Listo, agregué.")
            self.assertEqual([(r["id"], r["qty"], r["price"]) for r in bought["cart"]], [("tonico", 1, 67000)])
            self.assertEqual(len(bought["actions"]), 3)
            self.assertFalse(bought["media"])
            repeated = server.wa_bot_answer("Quiero comprar el de la foto", products, phone, "tonico", bought["cart"])
            self.assertEqual(repeated["cart"], bought["cart"])
            more = server.wa_bot_answer("Agrega dos de ese", products, phone, "tonico", repeated["cart"])
            self.assertEqual(more["cart"][0]["qty"], 3)
            self.assertEqual(server.wa_bot_answer("Agrégalo", products, phone, "tonico")["cart"][0]["qty"], 1)
            named = server.wa_bot_answer("Quiero comprar dos tónicos orgánicos y una cera y fibra", products, phone)
            self.assertEqual([(r["id"], r["qty"]) for r in named["cart"]], [("tonico", 2), ("cera-fibra", 1)])
            self.assertFalse(server.wa_bot_answer("¿Cómo puedo comprar ese?", products, phone, "tonico")["cart"])
            self.assertFalse(server.wa_bot_answer("Quiero saber del tónico orgánico", products, phone)["cart"])
            listed = server.wa_bot_answer("Quiero ver las ceras", products, phone, "tonico")
            self.assertIsNone(listed["productId"])
            which = server.wa_bot_answer("Quiero comprar ese", products, phone, listed["productId"])
            self.assertIn("Qué producto", which["reply"])
            self.assertFalse(which["cart"])

    def test_sends_the_named_trimmer_without_packaging_and_respects_its_price(self):
        legacy = {"id": "patillera", "name": "Patillera", "price": 0, "image": "assets/products/patillera.jpg"}
        products = [legacy, *server.SEED_PRODUCTS]
        phone = "0000000000"
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"):
            front = server.WEB / "assets/estudio/fotografias/patillera-plateada-frente.webp"
            expected = str(product_photos.whatsapp_image(front, Path(folder)))
            shown = server.wa_bot_answer("Quiero ver la patillera plateada", products, phone)
            self.assertEqual(shown["productId"], "patillera-plateada")
            self.assertEqual(shown["media"][0]["path"], expected)
            again = server.wa_bot_answer("Quiero ver el producto no la caja", products, phone, shown["productId"])
            self.assertEqual(again["media"][0]["path"], expected)
            blue = server.wa_bot_answer("Foto de la patillera azul sin la caja", products, phone, shown["productId"])
            self.assertEqual(blue["media"][0]["path"], str(product_photos.whatsapp_image(
                front.with_name("patillera-azul-frente.webp"), Path(folder))))
            yellow = server.wa_bot_answer("Quiero ver la patillera amarilla", products, phone)
            self.assertEqual(yellow["productId"], "patillera-amarilla")
            self.assertEqual(yellow["media"][0]["path"], str(product_photos.whatsapp_image(
                front.with_name("patillera-amarilla-frente.webp"), Path(folder))))
            consult = server.wa_bot_answer("Me llevo esa", products, phone, again["productId"])
            self.assertIn("confirmarte el precio de Patillera Plateada", consult["reply"])
            self.assertEqual(consult["cart"], [])
            self.assertEqual(consult["actions"], server.WA_ADVISOR_ACTION)
            stocked = {"id": "patillera-plateada", "name": "Patillera Plateada", "price": 99000, "stock": 1}
            offer = server.wa_bot_answer("Quiero comprar esa", [stocked, *products], phone, again["productId"])
            self.assertEqual([(r["id"], r["qty"]) for r in offer["cart"]], [("patillera-plateada", 1)])
            exceeded = server.wa_bot_answer("Agrégala", [stocked, *products], phone, again["productId"], offer["cart"])
            self.assertIn("no hay más unidades", exceeded["reply"])
            self.assertEqual(exceeded["cart"], offer["cart"])

    def test_variant_families_show_labeled_photos_and_remember_the_selection_context(self):
        products = server.SEED_PRODUCTS
        phone = "0000000000"
        cases = (
            ("patilleras", "Colores de patillera", ("Amarilla", "Azul", "Plateada"),
             "la amarilla", "patillera-amarilla"),
            ("muéstrame los cuadros", "Diseños de cuadro redondo", ("Barbershop", "Closed"),
             "muéstrame el diseño Closed", "cuadro-redondo-closed"),
            ("tapetes", "Diseños de tapete", ("Tijeras", "Barber", "Barbershop"),
             "el Barbershop", "tapete-sin-iman-barbershop"),
            ("tapetes magnéticos", "Diseños de tapete", ("Tijeras", "Barber"),
             "el de tijeras", "tapete-con-iman-tijeras"),
        )
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"):
            for question, title, options, choice, expected_id in cases:
                with self.subTest(question=question):
                    shown = server.wa_bot_answer(question, products, phone, "cera-brillo")
                    self.assertIn(title, shown["reply"])
                    self.assertIsNone(shown["productId"])
                    self.assertEqual(len(shown["media"]), len(options))
                    for media, option in zip(shown["media"], options):
                        self.assertIn(option, media["caption"])
                        self.assertIn(option, shown["reply"])
                    chat = {"lastProductId": "cera-brillo"}
                    server.wa_remember_bot_selection(chat, shown)
                    selected = server.wa_bot_answer(choice, products, phone, chat["lastProductId"],
                                                    last_variant_family=chat["lastVariantFamily"])
                    self.assertEqual(selected["productId"], expected_id)
                    self.assertEqual(len(selected["media"]), 1)
                    ambiguous = server.wa_bot_answer("Quiero comprar ese", products, phone,
                                                     last_variant_family=chat["lastVariantFamily"])
                    self.assertFalse(ambiguous["cart"])
            inactive = {"id": "patillera-azul", "name": "Patillera Azul", "active": False}
            visible = server.wa_bot_answer("patilleras", [*products, inactive], phone)
            self.assertNotIn("Azul", visible["reply"])
            self.assertEqual(len(visible["media"]), 2)

    def test_price_clarifies_ambiguous_products_and_missing_price(self):
        products = [*server.SEED_PRODUCTS, {"id": "tonico-23", "name": "Tónico minoxidil 23%", "price": 0}]
        answer = server.wa_bot_answer("Cuánto cuesta el tónico minoxidil", products, "0000000000")
        self.assertIn("12.5%", answer["reply"])
        self.assertIn("23%", answer["reply"])
        self.assertNotIn("$0", answer["reply"])
        self.assertFalse(answer["media"])
        answer = server.wa_bot_answer("Precio del minoxidil 23%", products, "0000000000")
        self.assertIn("Precio por confirmar", answer["reply"])
        answer = server.wa_bot_answer("¿Envían a Palmira?", products, "0000000000")
        self.assertIn("envíos desde Cali", answer["reply"])
        self.assertFalse(answer["media"])

    def test_cloud_auto_reply_uploads_and_sends_image(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "foto.jpg"
            path.write_bytes(b"synthetic-jpeg")
            settings = {"phoneNumberId": "demo", "token": "demo"}
            media = [{"type": "image", "path": str(path), "mimetype": "image/jpeg", "caption": "Shampoo"}]
            with patch.object(campaigns, "meta_request", side_effect=[
                {"messages": [{"id": "text"}]}, {"id": "uploaded"}, {"messages": [{"id": "photo"}]},
            ]) as send:
                self.assertEqual(server.wa_graph_reply(settings, "57 300 000 0000", "Te comparto la foto.", media), 1)
            text, upload, image = [call.args for call in send.call_args_list]
            self.assertEqual(json.loads(text[2])["type"], "text")
            self.assertEqual(upload[1], "media")
            self.assertIn(b"synthetic-jpeg", upload[2])
            self.assertEqual(json.loads(image[2])["image"], {"id": "uploaded", "caption": "Shampoo"})

    def test_prefers_use_cases_and_qualifications(self):
        cases = [
            ("Hola, ¿para qué sirve la cera moldeadora?", None, "brillo medio"),
            ("¿Cómo la aplico si tengo el cabello fino?", "cera-brillo", "volumen"),
            ("¿Para qué sirve la seda?", None, "¿Te refieres"),
            ("Busco algo para cabello rizado con textura", None, "Cera y fibra"),
            ("¿Qué recomienda para acabado mate?", None, "Pomada"),
            ("¿Qué me recomiendan para niños?", None, "fijación suave"),
            ("¿Qué hago si tengo el cuero cabelludo irritado?", None, "profesional"),
            ("¿Aceptan tarjeta para el pago?", None, "medios de pago"),
            ("Hola, ¿hacen envíos a Dagua?", None, "ciudad o municipio"),
            ("¿Dónde queda la tienda física?", None, "Cali"),
            ("¿Qué ingredientes contiene la cera moldeadora?", None, "Keratina"),
            ("Quiero saber cuánto cuesta la cera moldeadora", None, "$36.000 COP"),
            ("¿Me sirve la pomada para el cabello grueso?", None, "secciones pequeñas"),
            ("¿Para qué sirve el tónico Minoxidil 12.5%?", None, "consulta con un profesional"),
            ("¿Cómo aplico el gel cubre canas?", None, "disimular"),
        ]
        for message, recent, expected in cases:
            with self.subTest(message=message):
                answer = server.wa_bot_answer(message, server.SEED_PRODUCTS, "0000000000", recent)
                self.assertIn(expected.casefold(), answer["reply"].casefold())
                self.assertEqual(answer["cart"], [])

    def test_hair_loss_consultation_keeps_context_and_does_not_require_photos(self):
        phone = "0000000000"
        products = server.SEED_PRODUCTS
        chat = {"lastProductId": "cera-brillo"}
        for text in ("Tengo problemas con la caída del pelo", "Que productos tiene para la caída", "No tengo foto"):
            result = server.wa_bot_answer(text, products, phone, chat.get("lastProductId"),
                                          last_advice_topic=server.wa_previous_advice_topic(chat))
            self.assertIn("Shampoo protección capilar", result["reply"])
            self.assertIn("dermatología", result["reply"])
            self.assertIn("Por ejemplo", result["reply"])
            self.assertEqual(result["adviceTopic"], "caida")
            self.assertFalse(result["media"])
            self.assertFalse(result["cart"])
            server.wa_remember_bot_selection(chat, result)
        self.assertIn("Con tu descripción basta", result["reply"])
        complement = server.wa_bot_answer("¿Con qué más lo puedo complementar?", products, phone,
                                          chat["lastProductId"], last_advice_topic=chat["lastAdviceTopic"])
        self.assertIn("Tónico orgánico", complement["reply"])
        self.assertIn("paso aparte de cuidado cosmético", complement["reply"])
        self.assertIsNone(complement["productId"])
        loss = server.wa_bot_answer("Siento que sale de raíz y tengo menos densidad", products, phone,
                                    last_advice_topic=chat["lastAdviceTopic"])
        self.assertIn("dermatología revise la causa", loss["reply"])
        self.assertIsNone(loss["productId"])
        alternatives = server.wa_bot_answer("Tengo caída y no quiero minoxidil", products, phone)
        self.assertIn("Shampoo protección capilar", alternatives["reply"])
        self.assertEqual(server.wa_previous_advice_topic({"messages": [
            {"from": "in", "text": "Se me cae el cabello"}, {"from": "in", "text": "No tengo foto"},
        ]}), "caida")

    def test_whatsapp_consultation_changes_topic_and_offers_different_styling_options(self):
        phone = "573000000002"
        cases = (
            ("Que productos tienes para la caida", ("Shampoo protección capilar", "dermatología"), ()),
            ("Quiero mi cabello firme y moldeado que me recomiendas", ("Pasta moldeadora", "cabello seco"),
             ("¿Te refieres", "Shampoo")),
            ("Quiero saber que productos me sirven para mi peinado", ("Pasta moldeadora", "Pomada"), ("Shampoo",)),
            ("Que otros productos me sirven", ("Cera moldeadora", "Cera y fibra"), ("Pasta moldeadora", "Pomada")),
            ("¿Y cuáles más?", ("Ya vimos las opciones disponibles",), ("Cera moldeadora",)),
            ("Entonces prefiero sin brillo", ("Pomada", "acabado mate"), ("Cera",)),
            ("¿Y cómo la uso?", ("Pomada", "cabello seco"), ("deja un acabado mate",)),
            ("¿Y cuánto cuesta esa?", ("Pomada", "$36.000 COP"), ()),
            ("Quiero comprar esa", ("Listo, agregué.",), ()),
        )
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}):
            handler = object.__new__(server.Handler)
            handler.allow_bridge = lambda: True
            responses = []
            handler.send_json = lambda status, payload: responses.append((status, payload))
            for index, (message, desired, excluded) in enumerate(cases):
                with self.subTest(message=message):
                    handler.read_json = lambda: {"phone": phone, "messageId": f"style-{index}", "text": message}
                    handler.whatsapp_bridge_inbound()
                    status, payload = responses[-1]
                    self.assertEqual(status, 200)
                    for text in desired:
                        self.assertIn(text, payload["reply"])
                    for text in excluded:
                        self.assertNotIn(text, payload["reply"])
                    cart = server.load_store()["whatsappChats"][phone].get("cart", [])
                    self.assertEqual([item["id"] for item in cart], ["pomada"] if index == len(cases) - 1 else [])

    def test_whatsapp_moves_from_curly_hair_styling_to_hair_loss(self):
        phone = "573000000002"
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}):
            store = server.fresh_store()
            store["whatsappChats"][phone] = {"id": phone, "phone": phone, "name": "Prueba",
                                              "lastProductId": "cera-brillo", "lastAdviceTopic": "brillo", "messages": []}
            server.save_store(store)
            handler = object.__new__(server.Handler)
            handler.allow_bridge = lambda: True
            responses = []
            handler.send_json = lambda status, payload: responses.append((status, payload))
            for index, message in enumerate((
                "Que me recomiendas para mi cabello tengo pelo chino",
                "se me esta cayendo el pelo que me funcionaria",
            )):
                handler.read_json = lambda: {"phone": phone, "messageId": f"topic-switch-{index}", "text": message}
                handler.whatsapp_bridge_inbound()
            self.assertEqual([status for status, _ in responses], [200, 200])
            self.assertIn("Cera y fibra", responses[0][1]["reply"])
            self.assertIn("dermatología", responses[1][1]["reply"])
            self.assertIn("Shampoo protección capilar", responses[1][1]["reply"])
            self.assertNotIn("Cera", responses[1][1]["reply"])
            chat = server.load_store()["whatsappChats"][phone]
            self.assertEqual((chat["lastAdviceTopic"], chat["lastProductId"]), ("caida", "shampoo-proteccion"))
            self.assertFalse(chat["cart"])

    def test_previous_product_is_used_only_for_related_advice(self):
        products = server.SEED_PRODUCTS
        phone = "0000000000"
        carried = server.wa_bot_answer("¿Y esa para qué sirve?", products, phone, "cera-brillo")
        self.assertIn("Cera moldeadora", carried["reply"])
        new_need = server.wa_bot_answer("Tengo el pelo muy poroso, ¿qué puedo usar?", products, phone, "cera-brillo")
        self.assertIsNone(new_need["productId"])
        self.assertNotIn("Cera moldeadora", new_need["reply"])
        other = server.wa_bot_answer("Se me está cayendo la tapa, ¿qué hago?", products, phone, "cera-brillo")
        self.assertNotEqual(other.get("adviceTopic"), "caida")
        for message in ("El cabello se me está cayendo demasiado", "Se me está callendo mucho el pelo"):
            result = server.wa_bot_answer(message, products, phone, "cera-brillo")
            self.assertEqual(result["adviceTopic"], "caida")

    def test_styling_alternatives_use_available_products_and_existing_chat_context(self):
        products = [{**item, "stock": 0} if item["id"] == "pasta" else item for item in server.SEED_PRODUCTS]
        reply = server.wa_bot_answer("¿Qué más me sirve?", products, "0000000000", last_product_id="cera-brillo")
        self.assertNotIn("Cera moldeadora", reply["reply"])
        self.assertNotIn("Pasta moldeadora", reply["reply"])
        self.assertIn("Pomada", reply["reply"])
        self.assertIn("Cera y fibra", reply["reply"])
        self.assertFalse(reply["cart"])
        mistaken = server.wa_bot_answer("Agrega una cera moldedora", products, "0000000000")
        self.assertIn("¿Te refieres", mistaken["reply"])
        self.assertFalse(mistaken["cart"])

    def test_spelling_and_shorthand_keep_the_intended_subject(self):
        cases = (
            ("ola q me recomndas pa la cayda", "Shampoo protección capilar"),
            ("k presio kuesta el shampu blanco", "$49.000 COP"),
            ("q diferencia ay entre la pomda y la cera moldeadora", "Pomada · Acabado mate"),
            ("Cuantos ml trae el tonico organico", "65 ml"),
            ("Quiero comprar la patillera amarila", "¿Te refieres a Patillera Amarilla?"),
            ("q redes sociales manejas", "https://www.instagram.com/viniciusmolding/"),
        )
        for message, expected in cases:
            with self.subTest(message=message):
                reply = server.wa_bot_answer(message, server.SEED_PRODUCTS, "0000000000")
                self.assertIn(expected, reply["reply"])
                self.assertFalse(reply["cart"])
        reply = server.wa_bot_answer("que sirbe pa la cara", server.SEED_PRODUCTS, "0000000000")
        self.assertIsNone(reply["productId"])
        self.assertNotIn("Cera moldeadora", reply["reply"])

    def test_bot_reads_inventory_creation_edits_and_removal_without_restarting(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}):
            handler = object.__new__(server.Handler)
            handler.require_user = lambda *args: {"id": "demo", "role": "admin"}
            handler.allow_bridge = lambda: True
            responses = []
            handler.send_json = lambda status, payload: responses.append((status, payload))
            created = {"name": "Bruma Térmica Andina", "id": "bruma-termica-andina", "price": 32000,
                       "stock": 3, "size": "120 ml", "description": "Ayuda a proteger el cabello del calor de la plancha."}
            handler.read_json = lambda: created
            handler.create_product()
            self.assertEqual(responses[-1][0], 200)

            def reply(text, event):
                handler.read_json = lambda: {"phone": "573000000002", "messageId": event, "text": text}
                handler.whatsapp_bridge_inbound()
                self.assertEqual(responses[-1][0], 200)
                return responses[-1][1]["reply"]

            self.assertIn("Bruma Térmica Andina", reply("q sirve para proteger del calor de la plancha", "new"))
            self.assertIn("120 ml", reply("de cuantos ml es la Bruma Térmica Andina", "size"))
            self.assertIn("¿Te refieres a Bruma Térmica Andina?", reply("quiero la bruma termica aninda", "typo"))
            handler.read_json = lambda: {"description": "Brillo medio con aroma a cedro.", "price": 38000,
                                         "ingredients": ["Keratina", "Cedro"]}
            handler.update_product("cera-brillo")
            self.assertEqual(responses[-1][0], 200)
            answer = reply("para q sirbe la cera moldeadora", "edit")
            self.assertIn("aroma a cedro", answer)
            self.assertIn("$38.000 COP", reply("presio de la cera moldeadora", "price"))
            self.assertIn("Cedro", reply("que ingredientes contiene la cera moldeadora", "ingredients"))
            handler.delete_product("cera-brillo")
            self.assertEqual(responses[-1][0], 200)
            self.assertFalse(any(row["id"] == "cera-brillo" for row in server.load_store()["products"]))
            self.assertNotIn("$38.000 COP", reply("presio de la cera moldeadora", "deleted"))

    def test_bot_answers_from_current_public_shop_information(self):
        cfg = {"company": {"email": "tienda@example.invalid", "city": "Cali, Valle del Cauca"}}
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value=cfg), patch.object(server, "write_config"):
            handler = object.__new__(server.Handler)
            handler.require_user = lambda *args: {"id": "demo", "role": "admin"}
            handler.allow_bridge = lambda: True
            responses = []
            handler.send_json = lambda status, payload: responses.append((status, payload))
            handler.read_json = lambda: {"shopAnswers": {
                "hours": "Atención de lunes a viernes de 9 a. m. a 4 p. m.",
                "shipping": "Confirma la cobertura por municipio con un asesor."
            }}
            handler.whatsapp_admin_save()
            self.assertEqual(responses[-1][0], 200)
            for event, message, expected in (
                ("hours", "a q ora abren?", "de 9 a. m. a 4 p. m."),
                ("shipping", "enbian a tulua", "Confirma la cobertura por municipio"),
                ("contact", "cual es el correo?", "tienda@example.invalid"),
            ):
                handler.read_json = lambda: {"phone": "573000000002", "messageId": event, "text": message}
                handler.whatsapp_bridge_inbound()
                self.assertIn(expected, responses[-1][1]["reply"])
            handler.read_json = lambda: {"shopAnswers": {"internal": "dato privado"}}
            handler.whatsapp_admin_save()
            self.assertEqual(responses[-1][0], 400)
            self.assertNotIn("internal", cfg["whatsappApi"]["shopAnswers"])

    def test_advice_gives_relevant_examples_from_available_products_and_handles_red_flags(self):
        products = server.SEED_PRODUCTS
        phone = "0000000000"
        cases = (
            ("Tengo el cabello grasoso y caspa", "Shampoo anticaspa carbón activo", "durante el lavado"),
            ("Mi peinado no dura, ¿qué me recomiendas?", "Pasta moldeadora", "cabello seco"),
            ("Necesito suavizar mi barba", "Serum barba y crecimiento", "péinala"),
            ("¿Qué diferencia hay entre la cera y fibra y la cera moldeadora?", "Acabado húmedo", "Brillo medio"),
            ("¿Qué tienen para la caída y cuál es el precio?", "Shampoo protección capilar", "$49.000 COP"),
            ("¿Cuál minoxidil me recomiendas?", "consulta con un profesional", "presentación"),
        )
        for question, first, second in cases:
            with self.subTest(question=question):
                result = server.wa_bot_answer(question, products, phone, "cera-brillo")
                self.assertIn(first, result["reply"])
                self.assertIn(second, result["reply"])
                self.assertFalse(result["cart"])
        styling = server.wa_bot_answer("¿Con qué otro producto lo combino y en qué orden?", products, phone, "pomada")
        self.assertIn("primero lava con Shampoo protección capilar", styling["reply"])
        self.assertIn("Luego usa Pomada", styling["reply"])
        severe = server.wa_bot_answer("Tengo caída repentina y zonas calvas", products, phone)
        self.assertIn("dermatología", severe["reply"])
        self.assertIsNone(severe["productId"])
        self.assertNotIn("Shampoo", severe["reply"])
        out_of_stock = [{**item, "stock": 0} if item["id"] == "shampoo-proteccion" else item for item in products]
        self.assertIsNone(server.wa_bot_answer("Se me cae el pelo", out_of_stock, phone)["productId"])

    def test_actions_and_handoff_remain_separate(self):
        products = server.SEED_PRODUCTS
        answer = server.wa_bot_answer("Hola, agrega 2 cera moldeadora", products, "0000000000")
        self.assertEqual(answer["cart"][0]["qty"], 2)
        self.assertTrue(server.wa_bot_answer("Quiero hablar con un asesor", products, "0000000000")["pauseBot"])
        self.assertTrue(server.wa_bot_answer("BAJA", products, "0000000000")["optOut"])
        with patch.object(server, "wa_quote_pdf", return_value=(Path("demo.pdf"), "VM-DEMO")):
            quoted = server.wa_bot_answer("cotización", products, "0000000000", cart=answer["cart"])
            self.assertEqual(quoted["quoteRef"], "VM-DEMO")
            self.assertEqual(quoted["media"][0]["type"], "document")

    def test_cart_corrections_and_questions_never_add_a_guessed_product(self):
        products = server.SEED_PRODUCTS
        phone = "573000000000"
        advice = server.wa_bot_answer("¿El baño íntimo sirve para?", products, phone, "cera-brillo")
        self.assertIn("Ducha íntima", advice["reply"])
        self.assertEqual(advice["cart"], [])
        browse = server.wa_bot_answer("Quiero ver las ceras", products, phone, "gel-cubre-canas")
        self.assertEqual(browse["cart"], [])
        starting = server.wa_bot_answer("Agrega un cubre canas", products, phone)["cart"]
        combined = server.wa_bot_answer("Quiero agregar una ducha íntima y una cera moldeadora", products, phone, cart=starting)
        self.assertEqual(combined["reply"], "Listo, agregué.")
        self.assertEqual(len(combined["actions"]), 3)
        corrected = server.wa_bot_answer("No quiero la cubre canas, solo quiero ducha íntima y cera moldeadora",
                                         products, phone, cart=combined["cart"])
        self.assertEqual([(row["id"], row["qty"]) for row in corrected["cart"]], [("ducha-intima", 1), ("cera-brillo", 1)])
        final = server.wa_bot_answer("Quiero pedir solo una cera moldeadora", products, phone, cart=corrected["cart"])
        repeated = server.wa_bot_answer("Y solo 1 cera moldeadora", products, phone, cart=final["cart"])
        self.assertEqual([(row["id"], row["qty"]) for row in repeated["cart"]], [("cera-brillo", 1)])
        old_action = server.wa_bot_answer(combined["actions"][0]["id"], products, phone, cart=repeated["cart"])
        self.assertIn("cambió", old_action["reply"])
        self.assertNotIn("quoteRef", old_action)
        typo = server.wa_bot_answer("Agrega una cera moldedora", products, phone)
        self.assertIn("¿Te refieres", typo["reply"])
        self.assertEqual(typo["cart"], [])

    def test_catalog_uses_main_domain_and_repeated_submit_does_not_double_the_cart(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={"publicSiteUrl": "https://old.example"}):
            store = server.fresh_store()
            phone = "573000000001"
            store["whatsappChats"] = {phone: {"id": phone, "phone": phone, "cart": []}}
            token, url = server.wa_open_shop(store, phone)
            self.assertEqual(url, "https://viniciusmolding.com/#/catalogo?wa=" + token)
            server.save_store(store)
            handler = object.__new__(server.Handler)
            calls = []
            handler.send_json = lambda status, data: calls.append((status, data))
            request = {"productId": "cera-brillo", "qty": 1, "requestId": str(uuid4())}
            handler.whatsapp_catalog_add(token, request)
            handler.whatsapp_catalog_add(token, request)
            self.assertEqual([status for status, _ in calls], [200, 200])
            self.assertTrue(calls[0][1]["chatUrl"].startswith("https://wa.me/"))
            self.assertEqual(server.load_store()["whatsappChats"][phone]["cart"][0]["qty"], 1)

    def test_checkout_handoff_preserves_cart_and_records_the_same_quote_once(self):
        phone = "573000000002"
        company_phone = "573000000001"
        config = {"company": {"whatsapp": company_phone}}
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value=config), patch.object(server, "_PUBLIC_HITS", {}):
            store = server.fresh_store()
            existing = server.wa_web_quote_cart(store["products"], [{"id": "cera-brillo", "qty": 1}])
            store["whatsappChats"] = {phone: {"id": phone, "phone": phone, "messages": [], "cart": existing}}
            server.save_store(store)
            handler = object.__new__(server.Handler)
            handler.headers = {}
            handler.client_address = ("127.0.0.1", 12345)
            handler.allow_bridge = lambda: True
            handler.require_user = lambda *args: {"id": "demo-admin", "role": "admin"}
            responses = []
            handler.send_json = lambda status, payload, *args: responses.append((status, payload))
            order = {"name": "Cliente Web", "city": "Tuluá", "requestId": str(uuid4()),
                     "cart": [{"id": "cera-fibra", "qty": 1, "price": 1}]}
            handler.read_json = lambda: order
            handler.web_checkout_quote()
            self.assertEqual(responses[-1][0], 200)
            checkout = responses[-1][1]
            ref = checkout["quoteRef"]
            params = parse_qs(urlsplit(checkout["chatUrl"]).query)
            self.assertEqual(params["phone"], [company_phone])
            self.assertIn(ref, params["text"][0])
            self.assertIn("$36.000 COP", params["text"][0])
            handler.web_checkout_quote()
            self.assertEqual(responses[-1], (200, checkout))
            self.assertFalse(server.load_store().get("whatsappQuotes"))

            inbound = {"phone": phone, "name": "Perfil WhatsApp", "messageId": "web-1", "text": params["text"][0]}
            handler.read_json = lambda: inbound
            handler.whatsapp_bridge_inbound()
            ack = responses[-1][1]
            self.assertIn("Tu cotización de la página ya está lista", ack["reply"])
            self.assertIn(ref, ack["reply"])
            self.assertIn("Un asesor", ack["reply"])
            self.assertFalse(ack["media"])
            self.assertFalse(ack["actions"])
            handler.whatsapp_bridge_inbound()
            self.assertEqual(responses[-1][1]["reply"], "")
            inbound["messageId"] = "web-2"
            handler.whatsapp_bridge_inbound()
            self.assertEqual(responses[-1][1]["reply"], "")
            saved = server.load_store()
            self.assertEqual(len(saved["whatsappQuotes"]), 1)
            chat = saved["whatsappChats"][phone]
            self.assertEqual(chat["cart"], existing)
            self.assertFalse(chat["autoReply"])
            self.assertTrue(chat["needsAdvisor"])
            self.assertEqual(chat["lastQuoteRef"], ref)
            self.assertEqual(len([msg for msg in chat["messages"] if msg["from"] == "out"]), 1)
            self.assertEqual(len([note for note in saved["notifications"] if note["type"] == "quote"]), 1)
            handler.staff_quotes({"ref": [ref]})
            self.assertEqual(responses[-1][0], 200)
            quote = responses[-1][1]["quote"]
            self.assertEqual((quote["source"], quote["name"], quote["city"], quote["total"]),
                             ("web", "Cliente Web", "Tuluá", 36000))
            files = []
            handler.send_bytes = lambda status, data, mime, headers: files.append((status, data, mime, headers))
            handler.staff_quotes({"ref": [ref], "pdf": ["1"]})
            status, content, mime, headers = files[0]
            self.assertEqual((status, mime), (200, "application/pdf"))
            self.assertTrue(content.startswith(b"%PDF-"))
            self.assertIn(ref, headers["Content-Disposition"])

            inbound.update(phone="573000000003", messageId="forwarded")
            handler.whatsapp_bridge_inbound()
            self.assertIn("referencia de la página no está disponible", responses[-1][1]["reply"])
            self.assertEqual(len(server.load_store()["whatsappQuotes"]), 1)
            inbound.update(messageId="chat-1", text="Quiero una cera moldeadora")
            handler.whatsapp_bridge_inbound()
            self.assertEqual(responses[-1][1]["reply"], "Listo, agregué.")
            action = responses[-1][1]["actions"][0]["id"]
            inbound.update(messageId="chat-2", text=action)
            doc = (Path(folder) / "cotizacion.pdf", "VM-COT-ABCD12")
            with patch.object(server, "wa_quote_pdf", return_value=doc):
                handler.whatsapp_bridge_inbound()
            self.assertEqual([row["source"] for row in server.load_store()["whatsappQuotes"]], ["chat", "web"])

    def test_older_checkout_message_is_a_handoff_even_without_an_automatic_reply(self):
        legacy = ("Hola, quiero hacer un pedido a Vinicius Molding.\n"
                  "Nombre: Cliente demo\nCiudad: Tuluá\n\n1 × Cera y fibra (VM-CF-150) · $ 36.000\n\n"
                  "Total de productos: $ 36.000 COP\n¿Me pueden confirmar el envío?")
        phone = "573000000002"
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={"whatsappApi": {"autoReply": False}}):
            handler = object.__new__(server.Handler)
            handler.allow_bridge = lambda: True
            handler.read_json = lambda: {"phone": phone, "name": "Cliente demo", "text": legacy, "messageId": "legacy"}
            responses = []
            handler.send_json = lambda status, payload: responses.append((status, payload))
            handler.whatsapp_bridge_inbound()
            self.assertEqual(responses[-1][1]["reply"], "")
            store = server.load_store()
            self.assertFalse(store.get("whatsappQuotes"))
            self.assertTrue(store["whatsappChats"][phone]["needsAdvisor"])
            self.assertIn("Pedido recibido desde la página", [note["title"] for note in store["notifications"]])

    def test_cloud_webhook_uses_the_web_quote_instead_of_rebuilding_it(self):
        phone = "573000000002"
        ref = "VM-WEB-0123456789ABCDEF"
        config = {"whatsappApi": {"appSecret": "demo", "token": "demo", "phoneNumberId": "demo"}}
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value=config), patch.object(server, "wa_graph_reply") as send:
            store = server.fresh_store()
            cart = server.wa_web_quote_cart(store["products"], [{"id": "cera-fibra", "qty": 1}])
            store["webQuoteDrafts"] = {"checkout": {"id": ref, "name": "Cliente demo", "city": "Tuluá",
                                                    "at": server.now_iso(), "created": server.time.time(), "cart": cart}}
            server.save_store(store)
            handler = object.__new__(server.Handler)
            msg = {"id": "cloud-1", "from": phone, "text": {"body": "Cotización de la página: " + ref}}
            handler.read_json = lambda secret: {"entry": [{"changes": [{"value": {"messages": [msg]}}]}]}
            handler.send_json = lambda status, payload: self.assertEqual(status, 200)
            handler.whatsapp_webhook_event()
            msg["id"] = "cloud-2"
            handler.whatsapp_webhook_event()
            send.assert_called_once()
            self.assertIn(ref, send.call_args.args[2])
            self.assertEqual(send.call_args.args[3:], ([], []))
            saved = server.load_store()
            self.assertEqual([(row["id"], row["source"]) for row in saved["whatsappQuotes"]], [(ref, "web")])
            self.assertFalse(saved["whatsappChats"][phone]["autoReply"])

    def test_staff_notices_keep_commercial_handoffs_in_administration(self):
        store = {"notifications": [
            {"id": "1", "type": "advisor", "href": "#/panel/whatsapp?chat=123", "readBy": ["ana"]},
            {"id": "2", "type": "quote", "href": "#/panel/cotizaciones/VM-COT-000000"},
            {"id": "3", "type": "route", "title": "Ruta aprobada", "href": "#/panel/rutas/mi-ruta", "meta": {"advisorId": "ana"}, "readBy": ["ana"]},
            {"id": "4", "type": "route", "title": "Ruta aprobada", "href": "#/panel/rutas/otra", "meta": {"advisorId": "otro"}},
            {"id": "5", "type": "order", "href": "#/panel/pedidos"},
        ]}
        with patch.object(server.receivables, "visible_notices", return_value=[]):
            advisor = server.staff_notices(store, {"id": "ana", "role": "asesor"})
            admin = server.staff_notices(store, {"id": "admin", "role": "admin"})
        self.assertEqual([row["id"] for row in advisor], ["3"])
        self.assertEqual(advisor[0]["href"], "#/panel/rutas/mi-ruta")
        self.assertTrue(advisor[0]["read"])
        self.assertEqual([row["id"] for row in admin], list("12345"))
        self.assertFalse(admin[0]["read"])

    def test_previous_chat_history_is_restored_only_for_its_linked_account(self):
        owner = "573000000001@s.whatsapp.net"
        other = "573000000002@s.whatsapp.net"
        previous = {"id": "573000000003", "phone": "573000000003", "name": "Persona",
                    "messages": [{"id": "demo", "from": "in", "text": "Hola", "at": "2026-12-03T12:00:00Z"}]}
        store = {"whatsappChats": {previous["id"]: previous}}
        with patch.object(server, "wa_cfg", return_value={"phone": "573000000001"}):
            self.assertTrue(server.wa_use_linked_history(store, owner))
            self.assertEqual(server.wa_merge_history([], store["whatsappChats"].values())[0]["messages"], previous["messages"])
            self.assertTrue(server.wa_use_linked_history(store, other))
            self.assertEqual(store["whatsappChats"], {})
            self.assertTrue(server.wa_use_linked_history(store, owner))
            self.assertEqual(store["whatsappChats"][previous["id"]]["messages"], previous["messages"])

    def test_bridge_answers_buenas_tardes_once_for_the_same_received_message(self):
        account = "573000000001@s.whatsapp.net"
        phone = "573000000002"
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}):
            store = server.fresh_store()
            store["whatsappHistoryOwner"] = account
            server.save_store(store)
            handler = object.__new__(server.Handler)
            handler.allow_bridge = lambda: True
            handler.read_json = lambda: {"account": account, "phone": phone, "jid": phone + "@s.whatsapp.net",
                                         "name": "Prueba", "messageId": "saludo-1", "text": "Buenas tardes"}
            responses = []
            handler.send_json = lambda status, payload: responses.append((status, payload))
            handler.whatsapp_bridge_inbound()
            handler.whatsapp_bridge_inbound()
            self.assertEqual([status for status, _ in responses], [200, 200])
            self.assertIn("Vinicius Molding", responses[0][1]["reply"])
            self.assertEqual(responses[1][1]["reply"], "")
            self.assertEqual(len(server.load_store()["whatsappChats"][phone]["messages"]), 2)

    def test_bot_reply_only_reaches_delivered_when_whatsapp_reports_it(self):
        account = "573000000001@s.whatsapp.net"
        phone = "573000000002"
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DATA", Path(folder) / "store.json"), \
                patch.object(server, "read_config", return_value={}):
            store = server.fresh_store()
            store["whatsappHistoryOwner"] = account
            store["whatsappChats"] = {phone: {"id": phone, "phone": phone, "messages": [
                {"id": "bot-draft", "from": "out", "bot": True, "delivery": "pending", "text": "Hola"}]}}
            server.save_store(store)
            handler = object.__new__(server.Handler)
            handler.allow_bridge = lambda: True
            handler.send_json = lambda status, response: self.assertEqual(status, 200)
            payload = {"messageId": "provider-id", "replyId": "bot-draft", "phone": phone, "account": account}
            for assigned, expected in (("pending", "pending"), ("sent", "sent"), ("delivered", "delivered"),
                                       ("sent", "delivered"), ("failed", "delivered")):
                handler.read_json = lambda: {**payload, "state": assigned}
                handler.whatsapp_bridge_delivery()
                saved = server.load_store()["whatsappChats"][phone]["messages"][0]
                self.assertEqual(saved["delivery"], expected)

    def test_keyless_and_provider_error_fallback(self):
        with patch.dict(os.environ, {"VM_OPENAI_API_KEY": ""}):
            self.assertEqual(whatsapp_advice.model_reply("Hola", [], "Alternativa"), "Alternativa")
        with patch.dict(os.environ, {"VM_OPENAI_API_KEY": "clave-ficticia"}), \
                patch("whatsapp_advice.urllib.request.urlopen", side_effect=TimeoutError):
            self.assertEqual(whatsapp_advice.model_reply("Hola", [], "Alternativa"), "Alternativa")
