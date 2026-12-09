"""Published storefront copy and layout."""

import re
from urllib.parse import urlsplit

from operations import OperationError


LAYOUT = {
    "home": ("presentacion", "estilo"),
    "menu": ("estilo", "inicio", "catalogo", "testimonios", "login"),
    "catalog": ("molding", "kits", "combos", "limpieza", "tratamiento", "kids", "cuerpo", "accesorios"),
    "footer": ("marca", "enlaces", "asesor", "redes", "idioma"),
}
TEXT_KEY = re.compile(r"(?:nav|footer|home|inicio|catalog|cat|product|gallery|package|stock|cart|checkout|order|shop|voices|rating|title|brand|contact|review|seo|wa)\.[a-zA-Z0-9_.]{1,64}")
SOCIAL_HOSTS = {"instagram": ("instagram.com", "www.instagram.com"), "tiktok": ("tiktok.com", "www.tiktok.com")}


def published(store):
    return store.get("website") or {"revision": 0, "texts": {}, "layout": {}, "social": {}, "bundleOrder": []}


def validate(body, current):
    if not isinstance(body, dict) or type(body.get("revision")) is not int:
        raise OperationError(400, "Abre la personalización antes de guardar.")
    if body["revision"] != current["revision"]:
        raise OperationError(409, "El sitio cambió desde que abriste el editor. Recarga para revisar la última versión.")
    texts, layout, social, bundle_order = (body.get(key) for key in ("texts", "layout", "social", "bundleOrder"))
    if not all(isinstance(value, dict) for value in (texts, layout, social)):
        raise OperationError(400, "Revisa los textos, la organización y los enlaces de la página.")
    clean_texts = {}
    for lang, rows in texts.items():
        if lang not in ("es", "en", "zh") or not isinstance(rows, dict) or len(rows) > 360:
            raise OperationError(400, "Revisa el idioma de los textos personalizados.")
        for key, value in rows.items():
            if not TEXT_KEY.fullmatch(key) or not isinstance(value, str) or len(value) > 1000:
                raise OperationError(400, "Cada texto personalizado admite hasta 1.000 caracteres.")
        clean_texts[lang] = {key: value.strip() for key, value in rows.items() if value.strip()}
    clean_layout = {}
    for group, rows in layout.items():
        if group not in LAYOUT or not isinstance(rows, list):
            raise OperationError(400, "Revisa las secciones de la página.")
        ids = set()
        for row in rows:
            if (not isinstance(row, dict) or row.get("id") not in LAYOUT[group]
                    or row["id"] in ids or type(row.get("visible")) is not bool):
                raise OperationError(400, "Revisa el orden y la visibilidad de las secciones.")
            ids.add(row["id"])
        if rows and (len(ids) != len(LAYOUT[group]) or group == "home" and not any(row["visible"] for row in rows)):
            raise OperationError(400, "El inicio debe conservar al menos una sección visible.")
        clean_layout[group] = [{"id": row["id"], "visible": row["visible"]} for row in rows]
    clean_social = {}
    for key, value in social.items():
        if key not in SOCIAL_HOSTS or not isinstance(value, str) or len(value) > 240:
            raise OperationError(400, "Revisa los enlaces de redes sociales.")
        if value:
            try:
                link = urlsplit(value)
            except ValueError:
                raise OperationError(400, "Escribe un enlace HTTPS válido de Instagram o TikTok.") from None
            if link.scheme != "https" or link.netloc.lower() not in SOCIAL_HOSTS[key] or not link.path.strip("/"):
                raise OperationError(400, "Escribe el enlace HTTPS al perfil de Instagram o TikTok.")
        clean_social[key] = value
    if (not isinstance(bundle_order, list) or len(bundle_order) > 250
            or any(not isinstance(item, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}", item) for item in bundle_order)
            or len(set(bundle_order)) != len(bundle_order)):
        raise OperationError(400, "Revisa el orden de los combos.")
    return {"revision": current["revision"] + 1, "texts": clean_texts, "layout": clean_layout,
            "social": clean_social, "bundleOrder": bundle_order}


def bundle_contents(rows, product_id):
    if not isinstance(rows, list) or len(rows) > 24:
        raise OperationError(400, "Cada combo admite hasta 24 referencias.")
    result = []
    for row in rows:
        if not isinstance(row, list) or len(row) != 3:
            raise OperationError(400, "Elige el producto, la cantidad y la presentación.")
        item, quantity, presentation = row
        if (not isinstance(item, str) or item == product_id or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}", item)
                or type(quantity) is not int or not 1 <= quantity <= 99 or presentation not in ("", "box", "jar", "skinRoller")):
            raise OperationError(400, "Elige un producto y una cantidad entre 1 y 99.")
        result.append([item, quantity, presentation])
    return result
