import base64
import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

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


class WhatsAppTests(unittest.TestCase):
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

    def test_keyless_and_provider_error_fallback(self):
        with patch.dict(os.environ, {"VM_OPENAI_API_KEY": ""}):
            self.assertEqual(whatsapp_advice.model_reply("Hola", [], "Alternativa"), "Alternativa")
        with patch.dict(os.environ, {"VM_OPENAI_API_KEY": "clave-ficticia"}), \
                patch("whatsapp_advice.urllib.request.urlopen", side_effect=TimeoutError):
            self.assertEqual(whatsapp_advice.model_reply("Hola", [], "Alternativa"), "Alternativa")
