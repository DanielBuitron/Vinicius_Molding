# -*- coding: utf-8 -*-
"""Sitio comercial Vinicius Molding. Sirve la web y la API local."""

import base64
from difflib import SequenceMatcher
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import campaign_media
import campaigns
import client_workbook
import gmail_oauth
import product_photos
import receivables
import staff_push
import website
import whatsapp_advice

import operations

try:
    import qrcode
except Exception:
    qrcode = None

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
DATA = ROOT / "data" / "store.json"
LOCK = threading.Lock()
BRIDGE_PORT = 3100
BRIDGE_URL = "http://127.0.0.1:%s" % BRIDGE_PORT
SERVER_PORT = 8080
_bridge_proc = None
_bridge_lock = threading.Lock()
_campaign_signal = threading.Event()
_collection_signal = threading.Event()
_trm_cache = {"value": 0.0, "date": "", "source": "", "at": 0.0}

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

SEED_PRODUCTS = [
    {
        "id": "cera-brillo",
        "sku": "VM-CB-150",
        "name": "Cera moldeadora",
        "line": "Línea Molding",
        "finish": "Brillo medio",
        "category": "molding",
        "size": "150 g",
        "price": 36000,
        "stock": 56,
        "accent": "#E52C3B",
        "image": "assets/estudio/fotografias/cera-brillo-conjunto.webp",
        "summary": "Define y moldea con brillo medio. Keratina, romero y aloe vera.",
        "description": "Cera moldeadora de brillo medio. Keratina, romero, aloe vera y cera de abeja para un peinado que se mantiene.",
        "ingredients": [
            "Keratina",
            "Romero",
            "Aloe vera",
            "Cera de abeja"
        ],
        "hold": 4,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "cera-fibra",
        "sku": "VM-CF-150",
        "name": "Cera y fibra",
        "line": "Línea Molding",
        "finish": "Acabado húmedo",
        "category": "molding",
        "size": "150 g",
        "price": 36000,
        "stock": 48,
        "accent": "#6D4AFF",
        "image": "assets/estudio/fotografias/cera-fibra-conjunto.webp",
        "summary": "Acabado húmedo con textura, como salido de la barbería.",
        "description": "Cera y fibra en una sola fórmula para un acabado húmedo con textura. Keratina, romero, aloe vera y cera de abeja.",
        "ingredients": [
            "Keratina",
            "Romero",
            "Aloe vera",
            "Cera de abeja"
        ],
        "hold": 4,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "pasta",
        "sku": "VM-PA-150",
        "name": "Pasta moldeadora",
        "line": "Línea Molding",
        "finish": "Brillante",
        "category": "molding",
        "size": "150 g",
        "price": 36000,
        "stock": 34,
        "accent": "#00C8C2",
        "image": "assets/estudio/fotografias/pasta-conjunto.webp",
        "summary": "Brillo elegante y fijación para un aspecto profesional.",
        "description": "Pasta moldeadora brillante. Keratina, romero, aloe vera y cera de abeja.",
        "ingredients": [
            "Keratina",
            "Romero",
            "Aloe vera",
            "Cera de abeja"
        ],
        "hold": 4,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "pomada",
        "sku": "VM-PM-150",
        "name": "Pomada",
        "line": "Línea Molding",
        "finish": "Acabado mate",
        "category": "molding",
        "size": "150 g",
        "price": 36000,
        "stock": 40,
        "accent": "#FFD300",
        "image": "assets/estudio/fotografias/pomada-conjunto.webp",
        "summary": "Control para el cabello rebelde, con acabado mate.",
        "description": "Pomada moldeadora mate. Keratina, romero, aloe vera y cera de abeja para un peinado natural.",
        "ingredients": [
            "Keratina",
            "Romero",
            "Aloe vera",
            "Cera de abeja"
        ],
        "hold": 5,
        "featured": False,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "gel-cubre-canas",
        "sku": "VM-GC-150",
        "name": "Cubre canas",
        "line": "Línea Molding",
        "finish": "Acabado húmedo brillante",
        "category": "molding",
        "size": "150 g",
        "price": 36000,
        "stock": 28,
        "accent": "#C5CAD1",
        "image": "assets/estudio/fotografias/gel-cubre-canas-conjunto.webp",
        "summary": "Cubre las canas con un acabado húmedo brillante.",
        "description": "Gel cubre canas. Acabado húmedo brillante. Keratina, romero, aloe vera y cera de abeja.",
        "ingredients": [
            "Keratina",
            "Romero",
            "Aloe vera",
            "Cera de abeja"
        ],
        "hold": 3,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "cera-kids",
        "sku": "VM-KD-150",
        "name": "Cera niños",
        "line": "Línea Molding",
        "finish": "Fijación suave",
        "category": "kids",
        "size": "150 g",
        "price": 36000,
        "stock": 8,
        "accent": "#E52C3B",
        "image": "assets/estudio/fotografias/cera-kids-conjunto.webp",
        "summary": "Fórmula suave para el cabello de los más jóvenes.",
        "description": "Cera de fibra Kids. Fijación pensada para cabello infantil, con keratina, romero, aloe vera y cera de abeja.",
        "ingredients": [
            "Keratina",
            "Romero",
            "Aloe vera",
            "Cera de abeja"
        ],
        "hold": 3,
        "featured": False,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "shampoo-proteccion",
        "sku": "VM-SH-500",
        "name": "Shampoo protección capilar",
        "line": "Línea Cuidado personal",
        "finish": "Sin sal",
        "category": "limpieza",
        "size": "500 g",
        "price": 49000,
        "stock": 62,
        "accent": "#E52C3B",
        "image": "assets/estudio/fotografias/shampoo-proteccion-frente.webp",
        "summary": "Fortalece el cabello y ayuda a reducir la caída por quiebre. Sin sal.",
        "description": "Shampoo de protección capilar con romero, keratina, cebolla, aloe vera, zanahoria y ácido hialurónico. Fórmula sin sal.",
        "ingredients": [
            "Romero",
            "Keratina",
            "Cebolla",
            "Aloe vera",
            "Zanahoria",
            "Ácido hialurónico"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "shampoo-carbon",
        "sku": "VM-SC-500",
        "name": "Shampoo anticaspa carbón activo",
        "line": "Línea Cuidado personal",
        "finish": "Sin sal",
        "category": "limpieza",
        "size": "500 ml",
        "price": 49000,
        "stock": 44,
        "accent": "#FFD300",
        "image": "assets/estudio/fotografias/shampoo-carbon-frente.webp",
        "summary": "Ayuda a eliminar la caspa y controla el exceso de grasa. Sin sal.",
        "description": "Shampoo de carbón activo. Adiós caspa y picazón. Romero, keratina, cebolla, aloe vera y ácido hialurónico. Sin sal.",
        "ingredients": [
            "Carbón activo",
            "Romero",
            "Keratina",
            "Cebolla",
            "Aloe vera",
            "Ácido hialurónico"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "ducha-intima",
        "sku": "VM-DI-180",
        "name": "Ducha íntima",
        "line": "Línea Cuidado personal",
        "finish": "For men",
        "category": "limpieza",
        "size": "180 g",
        "price": 29000,
        "stock": 38,
        "accent": "#A4D800",
        "image": "assets/estudio/fotografias/ducha-intima-frente.webp",
        "summary": "Higiene masculina. Sin fragancia, colorantes ni parabenos.",
        "description": "Ducha íntima for men. Fórmula sin fragancia, sin colorantes y sin parabenos.",
        "ingredients": [
            "Sin fragancia",
            "Sin colorantes",
            "Sin parabenos"
        ],
        "hold": None,
        "featured": False,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "tonico",
        "sku": "VM-TO-065",
        "name": "Tónico orgánico",
        "line": "Línea Cuidado personal",
        "finish": "Cabello, barba y cejas",
        "category": "tratamiento",
        "size": "65 ml",
        "price": 67000,
        "stock": 31,
        "accent": "#FFD300",
        "image": "assets/estudio/fotografias/tonico-frente.webp",
        "summary": "Nutre, fortalece y estimula el crecimiento.",
        "description": "Tónico orgánico para cabello, barba y cejas. Romero, biotina, queratina, ácido hialurónico y aloe vera.",
        "ingredients": [
            "Romero",
            "Biotina",
            "Queratina",
            "Ácido hialurónico",
            "Aloe vera"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "tonico-minoxidil",
        "sku": "VM-TM-065",
        "name": "Tónico Minoxidil 12.5%",
        "line": "Línea Cuidado personal",
        "finish": "Cabello, barba y cejas",
        "category": "tratamiento",
        "size": "65 ml",
        "price": 47000,
        "stock": 24,
        "accent": "#00C8C2",
        "image": "assets/estudio/fotografias/tonico-minoxidil-frente.webp",
        "summary": "Nutre, fortalece y estimula el crecimiento con minoxidil 12.5%.",
        "description": "Tónico Minoxidil 12.5% para cabello, barba y cejas. Estimula el crecimiento y fortalece el folículo.",
        "ingredients": [
            "Minoxidil 12.5%",
            "Romero",
            "Aloe vera"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "serum-barba",
        "sku": "VM-SB-065",
        "name": "Serum barba y crecimiento",
        "line": "Línea Cuidado personal",
        "finish": "Acondiciona",
        "category": "tratamiento",
        "size": "65 ml",
        "price": 30000,
        "stock": 27,
        "accent": "#A4D800",
        "image": "assets/estudio/fotografias/serum-barba-frente.webp",
        "summary": "Nutre, suaviza y fortalece la barba.",
        "description": "Serum para barba y bigote. Aceite de argán, jojoba y aloe vera para peinarla y darle brillo.",
        "ingredients": [
            "Aceite de argán",
            "Jojoba",
            "Aloe vera"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "splash",
        "sku": "VM-BS-250",
        "name": "Body splash for men",
        "line": "Línea Cuidado personal",
        "finish": "For men",
        "category": "cuerpo",
        "size": "250 ml",
        "price": 29000,
        "stock": 36,
        "accent": "#4BA3DC",
        "image": "assets/estudio/fotografias/splash-frente.webp",
        "summary": "Splash corporal. Eucalipto y mentol.",
        "description": "Body splash for men. Se aplica en la zona del cuerpo que se requiera. Agua, alcohol, eucalipto y mentol.",
        "ingredients": [
            "Eucalipto",
            "Mentol",
            "Alcohol"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "shaving-gel",
        "sku": "VM-SG-250",
        "name": "Shaving gel for men",
        "line": "Línea Cuidado personal",
        "finish": "Con aloe vera",
        "category": "cuerpo",
        "size": "250 ml",
        "price": 29000,
        "stock": 33,
        "accent": "#FF6A00",
        "image": "assets/estudio/fotografias/shaving-gel-frente.webp",
        "summary": "Gel de afeitar for men. Con aloe vera.",
        "description": "Shaving gel for men. Contiene aloe vera. 250 ml.",
        "ingredients": [
            "Aloe vera",
            "Eucalipto",
            "Mentol"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-capilar",
        "sku": "VM-KIT-CAP",
        "name": "Kit Capilar",
        "line": "Kits y combos",
        "finish": "Anticaída",
        "category": "kits",
        "size": "Combo",
        "price": 156000,
        "stock": 18,
        "accent": "#E52C3B",
        "image": "assets/estudio/principales/kit-capilar.webp",
        "summary": "Fortalece el cabello y ayuda a reducir la caída.",
        "description": "Kit Capilar pensado para fortalecer el cabello y ayudar a reducir la caída con una rutina completa.",
        "ingredients": [
            "Shampoo",
            "Tónico",
            "Rutina diaria"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-capilar-avanzado",
        "sku": "VM-KIT-AVA",
        "name": "Kit Capilar Avanzado",
        "line": "Kits y combos",
        "finish": "Con dermaroller",
        "category": "kits",
        "size": "Combo",
        "price": 189000,
        "stock": 14,
        "accent": "#00C8C2",
        "image": "assets/estudio/principales/kit-capilar-avanzado.webp",
        "summary": "Cabello, barba y cejas con dermaroller de microagujas.",
        "description": "Kit Capilar Avanzado para cabello, barba y cejas. Incluye dermaroller para complementar la rutina mediante microagujas.",
        "ingredients": [
            "Tónico",
            "Dermaroller",
            "Cuidado avanzado"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-capilar-avanzado-plus",
        "sku": "VM-KIT-AVP",
        "name": "Kit Capilar Avanzado Plus",
        "line": "Kits y combos",
        "finish": "Barba y cejas",
        "category": "kits",
        "size": "Combo",
        "price": 119000,
        "stock": 16,
        "accent": "#6D4AFF",
        "image": "assets/estudio/principales/kit-capilar-avanzado-plus.webp",
        "summary": "Rutina avanzada para cabello, barba y cejas.",
        "description": "Kit Capilar Avanzado con enfoque en cabello, barba y cejas. Complementa la rutina con dermaroller.",
        "ingredients": [
            "Tónico",
            "Dermaroller"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-capilar-completo",
        "sku": "VM-KIT-COM",
        "name": "Kit Capilar Completo",
        "line": "Kits y combos",
        "finish": "Con dermaroller",
        "category": "kits",
        "size": "Combo",
        "price": 101000,
        "stock": 20,
        "accent": "#FFD300",
        "image": "assets/estudio/principales/kit-capilar-completo.webp",
        "summary": "Rutina completa con dermaroller de microagujas.",
        "description": "Kit capilar completo. El dermaroller complementa la rutina capilar mediante microagujas.",
        "ingredients": [
            "Rutina completa",
            "Dermaroller"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-12-5",
        "sku": "VM-KIT-125",
        "name": "Kit Capilar 12.5%",
        "line": "Kits y combos",
        "finish": "Tónico + rodillo",
        "category": "kits",
        "size": "Combo",
        "price": 67000,
        "stock": 22,
        "accent": "#A4D800",
        "image": "assets/estudio/principales/kit-12-5.webp",
        "summary": "Tónico 12.5% + rodillo para cabello, barba y cejas.",
        "description": "Kit Capilar, Barba y Cejas 12.5%. Incluye tónico y rodillo de microagujas.",
        "ingredients": [
            "Tónico 12.5%",
            "Dermaroller"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-crecimiento-23",
        "sku": "VM-KIT-23",
        "name": "Kit Crecimiento Capilar 23%",
        "line": "Kits y combos",
        "finish": "Anticaída",
        "category": "kits",
        "size": "Combo",
        "price": 205000,
        "stock": 12,
        "accent": "#E52C3B",
        "image": "assets/estudio/principales/kit-crecimiento-23.webp",
        "summary": "Fortalece y ayuda a combatir la caída capilar.",
        "description": "Kit de crecimiento capilar 23% para fortalecer y ayudar a combatir la caída.",
        "ingredients": [
            "Tratamiento 23%",
            "Rutina intensiva"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-organico",
        "sku": "VM-KIT-ORG",
        "name": "Kit Orgánico",
        "line": "Kits y combos",
        "finish": "Con dermaroller",
        "category": "kits",
        "size": "Combo",
        "price": 119000,
        "stock": 15,
        "accent": "#00C8C2",
        "image": "assets/estudio/principales/kit-organico.webp",
        "summary": "Cabello, barba y cejas con dermaroller.",
        "description": "Kit Orgánico para cabello, barba y cejas. Complementa la rutina con dermaroller de microagujas.",
        "ingredients": [
            "Tónico orgánico",
            "Dermaroller"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-organico-avanzado",
        "sku": "VM-KIT-ORA",
        "name": "Kit Orgánico Avanzado",
        "line": "Kits y combos",
        "finish": "Con rodillo",
        "category": "kits",
        "size": "Combo",
        "price": 189000,
        "stock": 11,
        "accent": "#FFD300",
        "image": "assets/estudio/principales/kit-organico-avanzado.webp",
        "summary": "Tratamiento de crecimiento para cabello, barba y cejas + rodillo.",
        "description": "Kit Orgánico Avanzado: tratamiento de crecimiento para cabello, barba y cejas con rodillo de microagujas.",
        "ingredients": [
            "Tónico orgánico",
            "Dermaroller",
            "Rutina avanzada"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
    {
        "id": "kit-restaurador",
        "sku": "VM-KIT-RES",
        "name": "Kit Restaurador Capilar",
        "line": "Kits y combos",
        "finish": "Shampoo + tónico",
        "category": "kits",
        "size": "Combo",
        "price": 205000,
        "stock": 10,
        "accent": "#585E65",
        "image": "assets/estudio/principales/kit-restaurador.webp",
        "summary": "Shampoo + tónico orgánico para combatir la caída.",
        "description": "Kit Restaurador Capilar con shampoo y tónico orgánico. Fortalece y ayuda a combatir la caída capilar.",
        "ingredients": [
            "Shampoo",
            "Tónico orgánico"
        ],
        "hold": None,
        "featured": True,
        "minStock": 6,
        "views": 0,
        "active": True
    },
]

PRODUCT_TEXT_FIELDS = ("name", "line", "finish", "size", "summary", "description", "sku")
PRESERVE = {"price", "stock", "minStock", "views", "active", "category", "ingredients", *PRODUCT_TEXT_FIELDS}
LEGACY_STUDIO_COVERS = {"tonico-23": "assets/estudio/fotografias/tonico-23-frente.webp"}
MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".apk": "application/vnd.android.package-archive",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


def fetch_trm_banrep():
    """TRM oficial del día (Banco de la República / Superfinanciera vía datos.gov.co)."""
    global _trm_cache
    now = time.time()
    if _trm_cache.get("value") and (now - float(_trm_cache.get("at") or 0)) < 3600:
        return dict(_trm_cache)
    query = urllib.parse.urlencode({
        "$order": "vigenciadesde DESC",
        "$limit": "1",
    })
    url = "https://www.datos.gov.co/resource/32sa-8pi3.json?" + query
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "ViniciusMolding/1.0"})
    with urllib.request.urlopen(req, timeout=12) as response:
        rows = json.loads(response.read().decode("utf-8") or "[]")
    row = (rows or [{}])[0]
    value = float(str(row.get("valor") or "0").replace(",", ""))
    if value < 1000:
        raise ValueError("TRM inválida")
    date = str(row.get("vigenciadesde") or "")[:10]
    _trm_cache = {
        "value": value,
        "date": date,
        "source": "Banco de la República / Superfinanciera (TRM)",
        "at": now,
        "ok": True,
    }
    return dict(_trm_cache)


def trm_payload():
    try:
        data = fetch_trm_banrep()
        return {
            "ok": True,
            "usdRate": round(float(data["value"]), 2),
            "date": data.get("date") or "",
            "source": data.get("source") or "TRM",
        }
    except Exception as exc:
        fallback = float((_trm_cache or {}).get("value") or 0) or 4000.0
        return {
            "ok": False,
            "usdRate": round(fallback, 2),
            "date": (_trm_cache or {}).get("date") or "",
            "source": "fallback",
            "error": str(exc),
        }


def now_iso():
    return datetime.now().replace(microsecond=0).isoformat()


def today_key():
    return datetime.now().date().isoformat()


def read_config():
    path = ROOT / "config.json"
    if not path.exists():
        path = ROOT / "config.example.json"
    if not path.exists():
        return {"company": {}, "wompi": {}, "admin": {}, "publicBaseUrl": ""}
    return json.loads(path.read_text(encoding="utf-8"))


def write_config(cfg):
    path = ROOT / "config.json"
    path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def hash_pw(password, salt_hex):
    salt = bytes.fromhex(salt_hex)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return digest.hex()


def fresh_store():
    cfg = read_config()
    admin = cfg.get("admin") or {}
    salt = secrets.token_hex(16)
    password = os.environ.get("VM_ADMIN_PASSWORD") or admin.get("password")
    return {
        "users": [
            {
                "id": "usr_admin",
                "username": admin.get("username") or "admin",
                "name": admin.get("name") or "Administración",
                "salt": salt,
                "passwordHash": hash_pw(password, salt),
                "role": "admin",
            }
        ] if password else [],
        "sessions": {},
        "products": json.loads(json.dumps(SEED_PRODUCTS)),
        "leads": [],
        "comments": [],
        "orders": [],
        "movements": [],
        "analytics": {"days": {}, "events": []},
        "whatsappChats": {},
    }


def load_store():
    DATA.parent.mkdir(parents=True, exist_ok=True)
    if not DATA.exists():
        store = fresh_store()
        save_store(store)
        return store
    store = json.loads(DATA.read_text(encoding="utf-8"))
    store.setdefault("users", [])
    store.setdefault("sessions", {})
    store.setdefault("products", [])
    store.setdefault("leads", [])
    store.setdefault("comments", [])
    store.setdefault("orders", [])
    store.setdefault("movements", [])
    store.setdefault("analytics", {"days": {}, "events": []})
    store.setdefault("whatsappChats", {})
    by_id = {item["id"]: item for item in store["products"]}
    removed = set(store.get("removedSeedProducts", ()))
    dirty = False
    for seed in SEED_PRODUCTS:
        current = by_id.get(seed["id"])
        if current is None:
            if seed["id"] in removed:
                continue
            store["products"].append(json.loads(json.dumps(seed)))
            dirty = True
            continue
        for key, value in seed.items():
            if key == "image" and current.get("photos"):
                continue
            if key not in PRESERVE and current.get(key) != value:
                current[key] = value
                dirty = True
        for key in PRESERVE:
            if key not in current:
                current[key] = seed[key]
                dirty = True
    for product_id, cover in LEGACY_STUDIO_COVERS.items():
        current = by_id.get(product_id)
        if current and not current.get("photos") and current.get("image") != cover:
            current["image"] = cover
            dirty = True
    if not store["users"]:
        initial_users = fresh_store()["users"]
        if initial_users:
            store["users"] = initial_users
            dirty = True
    for user in store["users"]:
        if user.get("role") == "responsable":
            user["role"] = "asesor"
            dirty = True
    if dirty:
        save_store(store)
    return store


def save_store(store):
    DATA.parent.mkdir(parents=True, exist_ok=True)
    tmp = DATA.with_suffix(".tmp")
    tmp.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(DATA)


def public_product(product):
    keys = (
        "id", "sku", "name", "line", "finish", "category", "size", "price",
        "stock", "accent", "image", "photos", "summary", "description", "ingredients",
        "hold", "featured", "active", "bundleContents", "customContent",
    )
    return {key: product.get(key) for key in keys}


def wompi_ready(cfg):
    wompi = cfg.get("wompi") or {}
    return bool(wompi.get("publicKey") and wompi.get("integritySecret"))


def wa_cfg(cfg=None):
    cfg = cfg or read_config()
    company = cfg.get("company") or {}
    wa = cfg.get("whatsappApi") or {}
    phone = "".join(ch for ch in str(company.get("whatsapp") or wa.get("displayPhone") or "573235835137") if ch.isdigit())
    return {
        "phone": phone,
        "token": str(wa.get("token") or "").strip(),
        "phoneNumberId": str(wa.get("phoneNumberId") or "").strip(),
        "verifyToken": str(wa.get("verifyToken") or "vinicius-wa").strip() or "vinicius-wa",
        "autoReply": bool(wa.get("autoReply", True)),
    }


def wa_sync_linked_phone(cfg=None, session=None):
    """Devuelve el número de la sesión vinculada sin cambiar el contacto público."""
    cfg = cfg or read_config()
    session = session if session is not None else bridge_status()
    me = (session or {}).get("me") or {}
    phone = "".join(ch for ch in str(me.get("phone") or "") if ch.isdigit())
    return phone or wa_cfg(cfg)["phone"]


def wa_ready(cfg=None):
    data = wa_cfg(cfg)
    return bool(data["token"] and data["phoneNumberId"])


def wa_send_link(phone, text=""):
    digits = "".join(ch for ch in str(phone or "") if ch.isdigit())
    q = urllib.parse.urlencode({"phone": digits, "text": text or "", "type": "phone_number", "app_absent": "0"})
    return "https://api.whatsapp.com/send/?" + q


def wa_qr_png(phone):
    if qrcode is None:
        return None
    link = wa_send_link(phone)
    img = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=2)
    img.add_data(link)
    img.make(fit=True)
    picture = img.make_image(fill_color="#111b21", back_color="white")
    buf = io.BytesIO()
    picture.save(buf, format="PNG")
    return buf.getvalue()


def node_bin():
    portable = ROOT / ".tools" / "node" / ("node.exe" if os.name == "nt" else "node")
    if portable.exists():
        return str(portable)
    return "node"


def bridge_request(path, method="GET", body=None, timeout=3):
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        BRIDGE_URL + path,
        data=data,
        method=method,
        headers={"Content-Type": "application/json"} if data is not None else {},
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        raw = response.read()
        ctype = response.headers.get("Content-Type") or ""
        if ctype.startswith(("image/", "video/", "audio/")):
            return raw
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))


def bridge_status():
    try:
        data = bridge_request("/status", timeout=2)
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    return {"ok": False, "status": "offline", "connected": False, "hasQr": False}


def collection_whatsapp_account():
    session = bridge_status()
    if session.get("connected"):
        account = (session.get("me") or {}).get("id") or ""
        return re.sub(r":\d+(?=@)", "", account)
    return ""


def send_linked_collection_message(account, phone, message):
    result = bridge_request("/send", "POST", {
        "account": account, "to": phone, "jid": phone + "@s.whatsapp.net", "text": message,
    }, timeout=15)
    if not isinstance(result, dict) or not result.get("ok"):
        raise OSError("WhatsApp no confirmó el envío.")


def linked_workspace(*, since="", include_chats=False):
    try:
        query = urllib.parse.urlencode({"since": since, "directory": "0" if include_chats else "1"})
        data = bridge_request("/workspace?" + query, timeout=4)
        return data if isinstance(data, dict) and data.get("account") else {}
    except (OSError, ValueError):
        return {}


def wa_use_linked_history(store, account):
    owner = store.get("whatsappHistoryOwner")
    if not account or owner == account:
        return False
    old_chats = store.get("whatsappChats", {})
    known_phone = operations.phone_key(wa_cfg()["phone"])
    if owner is not None or not account.endswith("@s.whatsapp.net") or (
            known_phone != operations.phone_key(account.split("@")[0])):
        archived = store.setdefault("whatsappArchivedChats", {})
        if old_chats:
            archived[owner or "legacy"] = old_chats
        store["whatsappChats"] = archived.pop(account, {})
    store["whatsappHistoryOwner"] = account
    return True


def wa_legacy_chat_jid(chat):
    if chat.get("jid"):
        return chat["jid"]
    phone = chat.get("phone") or ""
    return phone + ("@lid" if len(phone) >= 14 else "@s.whatsapp.net") if phone.isdigit() else ""


def wa_human_name(value):
    name = str(value or "").strip()
    if (not any(letter.isalpha() for letter in name) or name.casefold() in ("contacto", "desconocido")
            or re.fullmatch(r"\d+@(?:s\.whatsapp\.net|lid)", name)):
        return ""
    return name


def wa_add_customer_names(rows, customers):
    names = {}
    for customer in customers:
        number = operations.phone_key(customer.get("phone") or "")
        if number:
            names[number] = "" if number in names else customer["name"]
    for row in rows:
        if not wa_human_name(row.get("name")) and row.get("phone"):
            number = operations.phone_key(row["phone"])
            if names.get(number) and not (row.get("jid", "").endswith("@lid") and len(number) >= 14):
                row["name"] = names[number]


def wa_merge_history(chats, previous):
    live = {row["id"]: row for row in chats}
    by_jid = {row["jid"]: row for row in chats if row.get("jid")}
    for old in previous:
        jid = wa_legacy_chat_jid(old)
        if not jid:
            continue
        current = by_jid.get(jid) or live.setdefault(old["id"], {
            "id": old["id"], "jid": jid, "phone": old.get("phone", ""), "name": old.get("name") or old["id"],
            "updatedAt": "", "messages": [],
        })
        if not wa_human_name(current.get("name")) and wa_human_name(old.get("name")):
            current["name"] = old["name"]
        if old.get("autoReply") is False:
            current["autoReply"] = False
        current["needsAdvisor"] = bool(old.get("needsAdvisor"))
        older = old.get("messages") or []
        latest = current.get("messages") or []
        ids = {msg.get("id"): msg for msg in latest}
        first_live = min((msg.get("at", "") for msg in latest), default="")
        entries = list(latest)
        for message in older:
            match = ids.get(message.get("waMessageId") or message.get("id"))
            if match:
                if message.get("bot"):
                    match["bot"] = True
                    if not match.get("delivery"):
                        match["delivery"] = message.get("delivery", "")
            elif message.get("delivery") or not first_live or message.get("at", "") < first_live:
                entries.append(message)
        current["messages"] = sorted(entries, key=lambda msg: msg.get("at", ""))[-80:]
        current["updatedAt"] = max(current.get("updatedAt") or "", old.get("updatedAt") or "")
    return sorted(live.values(), key=lambda row: row.get("updatedAt") or "", reverse=True)


def linked_media(folder, item, caption=""):
    return {"path": str(campaign_media.media_file(folder, item["id"]).resolve()),
            "type": item["mime"].split("/")[0], "mimetype": item["mime"], "caption": caption}


def bridge_qr_png():
    try:
        data = bridge_request("/qr.png", timeout=2)
        if isinstance(data, (bytes, bytearray)) and data:
            return bytes(data)
    except Exception:
        pass
    return None


def ensure_wa_bridge():
    global _bridge_proc
    with _bridge_lock:
        status = bridge_status()
        if status.get("status") and status.get("status") != "offline":
            return True
        if _bridge_proc is not None and _bridge_proc.poll() is None:
            return True
        bridge_dir = ROOT / "wa-bridge"
        entry = bridge_dir / "index.js"
        if not entry.exists():
            return False
        node = node_bin()
        modules = bridge_dir / "node_modules" / "@whiskeysockets" / "baileys"
        if not modules.exists():
            return False
        creationflags = 0
        if os.name == "nt":
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        env = os.environ.copy()
        env["WA_BRIDGE_PORT"] = str(BRIDGE_PORT)
        env["VM_API"] = "http://127.0.0.1:%s" % SERVER_PORT
        try:
            _bridge_proc = subprocess.Popen(
                [node, str(entry)],
                cwd=str(bridge_dir),
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=creationflags,
            )
        except Exception:
            _bridge_proc = None
            return False
        return True


def wa_norm(text):
    import unicodedata
    raw = unicodedata.normalize("NFD", str(text or "").lower())
    raw = "".join(ch for ch in raw if unicodedata.category(ch) != "Mn")
    raw = re.sub(r"\b(\d+)(?=[a-z])", r"\1 ", raw)
    raw = re.sub(r"[^a-z0-9\s]", " ", raw)
    raw = re.sub(r"\s+", " ", raw).strip()
    # Escritura frecuente en el chat y nombres que suelen abreviarse.
    fixes = {
        "q": "que",
        "k": "que",
        "qe": "que",
        "ke": "que",
        "pa": "para",
        "pal": "para el",
        "d": "de",
        "xfa": "por favor",
        "xq": "por que",
        "porfa": "por favor",
        "doro": "foto",
        "fotto": "foto",
        "fotito": "foto",
        "fotitos": "fotos",
        "img": "imagen",
        "manejas": "manejan",
        "maneja": "manejan",
        "tienes": "tienen",
        "tine": "tienen",
        "teneis": "tienen",
        "catalog": "catalogo",
        "katalogo": "catalogo",
        "catalago": "catalogo",
        "catlogo": "catalogo",
        "zeras": "ceras",
        "shampu": "shampoo",
        "shampo": "shampoo",
        "champoo": "shampoo",
        "cabeyo": "cabello",
        "cavello": "cabello",
        "kabeio": "cabello",
        "kaida": "caida",
        "cayda": "caida",
        "recomenda": "recomienda",
        "recomndas": "recomiendas",
        "recomendas": "recomiendas",
        "sirbe": "sirve",
        "sirben": "sirven",
        "presio": "precio",
        "prezio": "precio",
        "kuanto": "cuanto",
        "kuesta": "cuesta",
        "enbian": "envian",
        "enbio": "envio",
        "envioz": "envios",
        "buenaz": "buenas",
        "holaa": "hola",
        "holi": "hola",
        "wuenas": "buenas",
        "ola": "hola",
        "ay": "hay",
        "ora": "hora",
        "pomda": "pomada",
        "minoxodil": "minoxidil",
        "indicame": "indica",
        "indicas": "indica",
        "digame": "dime",
        "pasame": "pasa",
        "mandame": "manda",
        "enviame": "envia",
        "muestrame": "muestra",
        "ensename": "ensena",
        "enseñame": "ensena",
    }
    return " ".join(fixes.get(word, word) for word in raw.split())


def wa_money(value):
    try:
        n = int(value or 0)
    except Exception:
        n = 0
    return "$" + f"{n:,}".replace(",", ".")


def wa_catalog_price(product):
    price = wa_money(product.get("price"))
    return f"{price} COP" if price != "$0" else "Precio por confirmar"


def wa_product_file(product):
    raw = str((product or {}).get("image") or "").split("?", 1)[0].replace("\\", "/").lstrip("/")
    candidates = []
    if product_photos.PHOTO_PATH.fullmatch(raw):
        candidates.append(WEB / raw)
        stem = (WEB / raw).with_suffix("")
        for ext in (".jpg", ".jpeg", ".png", ".webp"):
            candidates.append(Path(str(stem) + ext))
    pid = str((product or {}).get("id") or "").strip()
    if re.fullmatch(r"[a-z0-9_-]+", pid):
        for ext in (".jpg", ".jpeg", ".png", ".webp"):
            candidates.append(WEB / "assets" / "products" / (pid + ext))
    seen = set()
    for path in candidates:
        key = str(path).lower()
        if key in seen:
            continue
        seen.add(key)
        if path.exists() and path.is_file() and path.stat().st_size > 0:
            return path.resolve()
    return None


WA_CATEGORY_HINTS = {
    "molding": (
        "cera", "ceras", "pomada", "pomadas", "pasta", "pastas", "moldear", "moldeadora",
        "fijacion", "fijador", "molding", "cubre canas", "cubrecanas", "minoxidil pasta",
        "cera moldeadora", "cera fibra", "cera brillo",
    ),
    "kits": ("kit", "kits", "combo", "combos", "paquete", "paquetes"),
    "limpieza": ("shampoo", "shampoos", "champu", "champus", "limpieza", "caspa", "carbon"),
    "tratamiento": ("tonico", "tonicos", "serum", "tratamiento", "crecimiento", "barba"),
    "kids": ("kids", "ninos", "nino", "infantil"),
    "cuerpo": ("splash", "afeitar", "shaving", "cuerpo", "ducha"),
}


def wa_match_category(q):
    for cat, hints in WA_CATEGORY_HINTS.items():
        if any(f" {hint} " in f" {q} " for hint in hints):
            return cat
    return ""


def wa_products_in_category(products, category):
    return [item for item in (products or []) if item.get("category") == category and item.get("active", True)]


def wa_list_products(products, title="Estos son", prompt="¿De cuál te mando foto o te agrego una?"):
    lines = [title + ":"]
    for item in products:
        lines.append("• " + " · ".join(filter(None, (item.get("name"), item.get("size"), wa_catalog_price(item)))))
    lines.append(prompt)
    return "\n".join(lines)


def wa_image_reader(path, max_side=220, quality=62):
    """Miniatura liviana para PDFs (evita archivos enormes que WhatsApp no manda)."""
    from io import BytesIO
    from reportlab.lib.utils import ImageReader
    try:
        from PIL import Image
        img = Image.open(path).convert("RGB")
        img.thumbnail((max_side, max_side))
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True)
        buf.seek(0)
        return ImageReader(buf)
    except Exception:
        return ImageReader(str(path))


def wa_find_product(q, products, last_id=None):
    best, score = None, 0
    aliases = {
        "cera-fibra": ("cera fibra", "cera de fibra", "fibra"),
        "cera-brillo": ("cera brillo", "cera moldeadora", "brillo medio"),
        "pasta": ("pasta moldeadora", "pasta fijadora"),
        "pomada": ("pomada mate", "pomada"),
        "gel-cubre-canas": ("cubre canas", "cubrecanas"),
        "pasta-minoxidil": ("pasta minoxidil",),
        "cera-kids": ("cera ninos", "cera kids", "kids"),
        "shampoo-proteccion": ("shampoo proteccion", "anticaida"),
        "shampoo-carbon": ("shampoo carbon", "anticaspa", "carbon activo"),
        "tonico": ("tonico organico",),
        "tonico-minoxidil": ("tonico minoxidil", "minoxidil 12"),
        "serum-barba": ("serum barba", "serum"),
    }
    for item in products or []:
        name = wa_norm(item.get("name") or "")
        bag = wa_norm(" ".join([
            name,
            str(item.get("sku") or ""),
            str(item.get("summary") or ""),
            str(item.get("description") or ""),
            " ".join(item.get("ingredients") or []),
            str(item.get("line") or ""),
            str(item.get("category") or ""),
            str(item.get("id") or ""),
        ]))
        s = 0
        if name and name in q:
            s += 12
        for word in q.split():
            if len(word) > 2 and word in bag:
                s += 3 if len(word) > 4 else 1
        for key in ("cera", "fibra", "brillo", "pasta", "pomada", "shampoo", "tonico", "serum", "splash", "shaving", "ducha", "kids", "minoxidil", "canas", "carbon", "barba", "kit", "organico"):
            if key in q and key in bag:
                s += 4
        for alias in aliases.get(item.get("id") or "", ()):
            if alias in q:
                s += 10
        if last_id and item.get("id") == last_id:
            s += 1
        if s > score:
            best, score = item, s
    if best and score >= 3:
        return best, score
    if last_id:
        hit = next((item for item in (products or []) if item.get("id") == last_id), None)
        if hit:
            return hit, 2
    return None, 0


WA_CATALOG_ALIASES = {
    "cera-fibra": ("cera fibra", "cera de fibra", "cera morada", "ceras de fibra", "ceras y fibra"),
    "cera-brillo": ("cera brillo", "brillo medio", "moldeadora", "cera roja", "ceras moldeadoras"),
    "cera-kids": ("kids", "cera para ninos", "cera infantil"),
    "pasta": ("pasta moldeadora", "pasta fijadora"),
    "pomada": ("pomada", "pomada mate"),
    "gel-cubre-canas": ("cubre canas", "cubrecanas"),
    "shampoo-proteccion": ("shampoo proteccion", "champu proteccion", "shampoo blanco", "shampoo anticaida", "proteccion capilar"),
    "shampoo-carbon": ("shampoo carbon", "shampoo negro", "shampoo anticaspa", "champu anticaspa", "carbon activo", "anticaspa"),
    "tonico": ("tonico organico", "tonicos organicos"),
    "tonico-minoxidil": ("minoxidil 12 5", "minoxidil 12"),
    "tonico-23": ("minoxidil 23",),
    "serum-barba": ("serum", "serum barba", "serum para barba"),
    "splash": ("splash", "body splash"),
    "shaving-gel": ("shaving gel", "gel de afeitar"),
    "ducha-intima": ("baño íntimo", "bano intimo", "jabon intimo", "ducha intima"),
    "patillera-plateada": ("patillera plata", "patillera gris", "recortadora plateada", "patilleras plateadas"),
    "patillera-azul": ("recortadora azul", "patilleras azules"),
    "patillera-amarilla": ("patillera amarilla neon", "recortadora amarilla", "patilleras amarillas"),
    "cuadro-redondo-barbershop": ("cuadro barbershop", "cuadro diseno barbershop"),
    "cuadro-redondo-closed": ("cuadro closed", "cuadro diseno closed"),
    "tapete-con-iman-tijeras": ("tapete tijeras", "tapete diseno tijeras", "tapete magnetico tijeras"),
    "tapete-con-iman-barber": ("tapete barber", "tapete diseno barber", "tapete magnetico barber"),
    "tapete-sin-iman-barbershop": ("tapete barbershop", "tapete diseno barbershop", "tapete sin iman"),
}


# Match the variant IDs in web/js/catalog-accessories.js, including consultation-only options.
WA_ACCESSORY_FAMILIES = {
    "patillera": (r"\b(patilleras?|recortadoras?)\b", "Colores de patillera", "¿Qué color te interesa?", {
        "patillera-amarilla": ("Patillera Amarilla", "amarilla", "amarilla neon"),
        "patillera-azul": ("Patillera Azul", "azul"),
        "patillera-plateada": ("Patillera Plateada", "plateada", "plata", "gris"),
    }),
    "tapete": (r"\btapetes?\b", "Diseños de tapete", "¿Qué diseño te interesa?", {
        "tapete-con-iman-tijeras": ("Tapete magnético · Diseño Tijeras", "tijeras"),
        "tapete-con-iman-barber": ("Tapete magnético · Diseño Barber", "barber"),
        "tapete-sin-iman-barbershop": ("Tapete sin imán · Diseño Barbershop", "barbershop", "sin iman"),
    }),
    "cuadro": (r"\bcuadros?\b", "Diseños de cuadro redondo", "¿Qué diseño te interesa?", {
        "cuadro-redondo-barbershop": ("Cuadro redondo · Diseño Barbershop", "barbershop"),
        "cuadro-redondo-closed": ("Cuadro redondo · Diseño Closed", "closed"),
    }),
}
WA_VARIANT_FAMILY = {pid: family for family, (_, _, _, models) in WA_ACCESSORY_FAMILIES.items() for pid in models}
WA_LEGACY_VARIANTS = {"patillera", "cuadros", "tapete-iman", "tapete-sin-iman"}


def wa_bot_products(inventory):
    known = {item["id"] for item in inventory}
    products = [item for item in inventory if item.get("active", True) and item["id"] not in WA_LEGACY_VARIANTS]
    defaults = {item["id"]: item for item in SEED_PRODUCTS}
    for index, product in enumerate(products):
        seed = defaults.get(product["id"], {})
        changed = [product[field] for field in ("description", "summary")
                   if product.get(field) and product[field] != seed.get(field)]
        if changed:
            products[index] = {**product, "adviceDescription": changed[0]}
    # The storefront also lists these models before an inventory record is created.
    products.extend({"id": pid, "name": name, "category": "accesorios", "price": 0,
                     "image": f"assets/estudio/principales/{pid}.webp"}
                    for _, _, _, variants in WA_ACCESSORY_FAMILIES.values()
                    for pid, (name, *_) in variants.items() if pid not in known)
    return products


def wa_expand_variant_choice(q, family):
    if family not in WA_ACCESSORY_FAMILIES:
        return q
    for pid, (_, *aliases) in WA_ACCESSORY_FAMILIES[family][3].items():
        pattern = "|".join(map(re.escape, aliases))
        choice = re.fullmatch(
            r"(?P<lead>(?:(?:quiero|quisiera|ver|me|muestra|manda|envia|foto|de|del|la|el|diseno|color|"
            r"agrega(?:r|me)?|anade|comprar|llevo|cuanto|cuesta|vale|precio|tienen|y|un[ao]?|dos|tres|\d+|"
            r"patillera|recortadora|tapete|magnetico|con iman|sin iman|cuadro(?: redondo)?)\s+)*)"
            rf"(?:{pattern})(?P<tail> (?:por favor|sin caja))?", q)
        if choice:
            return f"{choice['lead']}{wa_norm(pid)}{choice['tail'] or ''}"
    return q


def wa_variant_options(q, products, family):
    if not family:
        return []
    by_id = {product["id"]: product for product in products}
    ids = WA_ACCESSORY_FAMILIES[family][3]
    if family == "tapete" and "sin iman" not in q and re.search(r"\b(magnetic[oa]s?|(?:con|de) iman)\b", q):
        ids = [pid for pid in ids if pid.startswith("tapete-con-iman-")]
    return [by_id[pid] for pid in ids if pid in by_id]


def wa_catalog_mentions(q, products):
    matches = []
    for product in products:
        identifier = "" if product["id"] in ("tonico", "tonico-minoxidil") else wa_norm(product["id"])
        aliases = (*WA_CATALOG_ALIASES.get(product["id"], ()), wa_norm(product.get("name")),
                   wa_norm(product.get("sku")), identifier)
        for alias in set(aliases) - {""}:
            for hit in re.finditer(r"\b" + re.escape(alias) + r"\b", q):
                matches.append((hit.start(), hit.end(), product["id"]))
    return [(start, end, pid) for start, end, pid in matches if not any(
        other_start <= start and end <= other_end and other_end - other_start > end - start
        for other_start, other_end, _ in matches
    )]


def wa_catalog_matches(q, products):
    kept = {pid for _, _, pid in wa_catalog_mentions(q, products)}
    if not kept and re.search(r"\bminoxidil\b", q):
        return [product for product in products if "minoxidil" in wa_norm(product.get("name"))]
    return [product for product in products if product["id"] in kept]


def wa_catalog_group(q, products, category):
    for pattern, title in ((r"\b(champus?|shampoos?)\b", "shampoo"), (r"\btonicos?\b", "tonico"),
                           (r"\bceras?\b", "cera")):
        if re.search(pattern, q):
            return [product for product in products if wa_norm(product.get("name")).startswith(title + " ")]
    return wa_products_in_category(products, category)


def wa_product_caption(product):
    bits = [
        product.get("name") or "",
        product.get("summary") or product.get("description") or "",
        "Presentación: " + str(product.get("size") or "—"),
        "Precio: " + wa_money(product.get("price")),
    ]
    if product.get("sku"):
        bits.append("Referencia: " + str(product["sku"]))
    return "\n".join(bits)


def wa_catalog_pdf(products):
    from reportlab.lib.colors import HexColor, Color
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.pdfgen import canvas
    from reportlab.lib.utils import ImageReader

    out = ROOT / "data" / "catalogo-vinicius.pdf"
    out.parent.mkdir(parents=True, exist_ok=True)
    width, height = A4
    black = HexColor("#000000")
    red = HexColor("#E52C3B")
    cyan = HexColor("#00C8C2")
    yellow = HexColor("#FFD300")
    gray = HexColor("#585E65")
    lime = HexColor("#A4D800")
    white = HexColor("#FFFFFF")
    soft = HexColor("#141414")

    c = canvas.Canvas(str(out), pagesize=A4)
    items = list(products or [])[:14]

    def paint_header(page_title="Catálogo"):
        c.setFillColor(black)
        c.rect(0, 0, width, height, fill=1, stroke=0)
        c.setFillColor(red)
        c.rect(0, height - 8, width, 8, fill=1, stroke=0)
        c.setFillColor(cyan)
        c.rect(0, height - 11, width * 0.34, 3, fill=1, stroke=0)
        c.setFillColor(yellow)
        c.rect(width * 0.34, height - 11, width * 0.22, 3, fill=1, stroke=0)
        c.setFillColor(lime)
        c.rect(width * 0.56, height - 11, width * 0.44, 3, fill=1, stroke=0)
        logo = WEB / "assets" / "logo-white.png"
        if not logo.exists():
            logo = WEB / "assets" / "logo.png"
        y_logo = height - 48
        if logo.exists():
            try:
                c.drawImage(ImageReader(str(logo)), 22 * mm, y_logo - 4, width=42 * mm, height=14 * mm, mask="auto", preserveAspectRatio=True, anchor="sw")
            except Exception:
                pass
        c.setFillColor(white)
        c.setFont("Helvetica-Bold", 16)
        c.drawRightString(width - 18 * mm, height - 28, "VINICIUS MOLDING")
        c.setFillColor(gray)
        c.setFont("Helvetica", 9)
        c.drawRightString(width - 18 * mm, height - 40, "Somos la solución, no el problema.")
        c.setFillColor(red)
        c.setFont("Helvetica-Bold", 11)
        c.drawString(18 * mm, height - 58, page_title.upper())
        c.setStrokeColor(HexColor("#222222"))
        c.setLineWidth(0.6)
        c.line(18 * mm, height - 64, width - 18 * mm, height - 64)

    def product_card(item, x, y, card_w, card_h):
        c.setFillColor(soft)
        c.roundRect(x, y, card_w, card_h, 8, fill=1, stroke=0)
        c.setStrokeColor(HexColor("#2A2A2A"))
        c.setLineWidth(0.8)
        c.roundRect(x, y, card_w, card_h, 8, fill=0, stroke=1)
        accent = HexColor(str(item.get("accent") or "#E52C3B"))
        c.setFillColor(accent)
        c.rect(x, y + card_h - 4, card_w, 4, fill=1, stroke=0)
        img_path = wa_product_file(item)
        img_box = 28 * mm
        img_x = x + 6 * mm
        img_y = y + card_h - img_box - 10 * mm
        c.setFillColor(black)
        c.roundRect(img_x, img_y, img_box, img_box, 6, fill=1, stroke=0)
        if img_path is not None:
            try:
                c.drawImage(
                    wa_image_reader(img_path, max_side=240, quality=60),
                    img_x + 1.5 * mm,
                    img_y + 1.5 * mm,
                    width=img_box - 3 * mm,
                    height=img_box - 3 * mm,
                    preserveAspectRatio=True,
                    mask="auto",
                    anchor="c",
                )
            except Exception:
                pass
        text_x = img_x + img_box + 5 * mm
        c.setFillColor(white)
        c.setFont("Helvetica-Bold", 11)
        name = str(item.get("name") or "")[:34]
        c.drawString(text_x, y + card_h - 14 * mm, name)
        c.setFillColor(gray)
        c.setFont("Helvetica", 8)
        c.drawString(text_x, y + card_h - 19 * mm, str(item.get("line") or item.get("category") or "Vinicius"))
        c.setFillColor(cyan)
        c.setFont("Helvetica", 8)
        c.drawString(text_x, y + card_h - 24 * mm, str(item.get("size") or "—"))
        summary = str(item.get("summary") or item.get("description") or "")
        c.setFillColor(HexColor("#C9CDD1"))
        c.setFont("Helvetica", 8)
        words = summary.split()
        line = ""
        lines = []
        for word in words:
            trial = (line + " " + word).strip()
            if c.stringWidth(trial, "Helvetica", 8) > card_w - img_box - 14 * mm:
                lines.append(line)
                line = word
            else:
                line = trial
        if line:
            lines.append(line)
        ty = y + card_h - 30 * mm
        for row in lines[:3]:
            c.drawString(text_x, ty, row)
            ty -= 10
        c.setFillColor(yellow)
        c.setFont("Helvetica-Bold", 12)
        c.drawString(text_x, y + 8 * mm, wa_money(item.get("price")))
        if item.get("sku"):
            c.setFillColor(gray)
            c.setFont("Helvetica", 7)
            c.drawRightString(x + card_w - 6 * mm, y + 8 * mm, str(item.get("sku")))

    paint_header("Catálogo oficial")
    c.setFillColor(white)
    c.setFont("Helvetica", 10)
    c.drawString(18 * mm, height - 78, "Cuidado capilar masculino · Cali, Valle del Cauca")
    c.setFillColor(gray)
    c.setFont("Helvetica", 8)
    c.drawString(18 * mm, height - 90, "Molding · Kids · Limpieza · Tratamiento · Cuerpo")

    card_w = width - 36 * mm
    card_h = 42 * mm
    y = height - 108 * mm
    page = 1
    for index, item in enumerate(items):
        if y < 30 * mm:
            c.setFillColor(gray)
            c.setFont("Helvetica", 8)
            c.drawCentredString(width / 2, 14 * mm, "Vinicius Molding · Página %s" % page)
            c.showPage()
            page += 1
            paint_header("Catálogo oficial")
            y = height - 78 * mm
        product_card(item, 18 * mm, y - card_h, card_w, card_h)
        y -= card_h + 6 * mm

    c.setFillColor(gray)
    c.setFont("Helvetica", 8)
    c.drawCentredString(width / 2, 14 * mm, "Vinicius Molding · Página %s · Pedidos por WhatsApp" % page)
    c.save()
    return out


def wa_cart_clone(cart):
    clean = []
    for row in cart or []:
        qty = int(row.get("qty") or 0)
        if qty < 1:
            continue
        clean.append({
            "id": row.get("id"),
            "name": row.get("name") or "",
            "sku": row.get("sku") or "",
            "size": row.get("size") or "",
            "price": int(row.get("price") or 0),
            "image": row.get("image") or "",
            "qty": qty,
        })
    return clean


def wa_cart_total(cart):
    return sum(int(row.get("price") or 0) * int(row.get("qty") or 0) for row in (cart or []))


def wa_cart_text(cart, final=False):
    rows = wa_cart_clone(cart)
    if not rows:
        return "Aún no hay productos. ¿Qué te agrego?"
    lines = ["Tu cotización:"]
    for row in rows:
        sub = int(row["price"]) * int(row["qty"])
        lines.append("• %sx %s = %s" % (row["qty"], row["name"], wa_money(sub)))
    lines.append("Total: " + wa_money(wa_cart_total(rows)))
    return "\n".join(lines)


def wa_cart_add(cart, product, qty):
    rows = wa_cart_clone(cart)
    qty = max(1, min(99, int(qty or 1)))
    found = next((row for row in rows if row.get("id") == product.get("id")), None)
    if found:
        found["qty"] = min(99, int(found["qty"]) + qty)
        found["image"] = product.get("image") or found["image"]
    else:
        rows.append({
            "id": product.get("id"),
            "name": product.get("name") or "",
            "sku": product.get("sku") or "",
            "size": product.get("size") or "",
            "price": int(product.get("price") or 0),
            "image": product.get("image") or "",
            "qty": qty,
        })
    return rows


def wa_cart_remove(cart, product):
    pid = product.get("id")
    return [row for row in wa_cart_clone(cart) if row.get("id") != pid]


WA_QUANTITY_WORDS = {"un": 1, "una": 1, "uno": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5,
                     "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10}
WA_PRODUCT_REFERENCE = r"(?:(?:ese|esa|eso)(?: producto)?|lo|la|el producto|(?:el|la) (?:de la (?:foto|imagen)|ultim[oa]|que me mostraste)|el producto de la (?:foto|imagen))"


def wa_parse_qty_segment(segment):
    segment = re.sub(r"^(\d+)x\s+", r"\1 ", segment)
    word, _, name = segment.partition(" ")
    if not name:
        return 1, segment
    if word in WA_QUANTITY_WORDS or word.isdecimal():
        qty = WA_QUANTITY_WORDS.get(word, int(word[:3]) if word.isdecimal() else 1)
        name = re.sub(r"^(?:x|unidades?|und|uds)\s+", "", name)
        return qty, re.sub(r"^de\s+", "", name)
    return 1, segment


def wa_extract_cart_items(q, products, last=None):
    cleaned = re.sub(
        r"\b(quiero|quisiera|queremos|necesito|comprar|compro|pedido|pedir|pedirme|agrega(?:r|me|lo|la)?|anad(?:e|ir|eme|elo|ela)|suma|sumar|mete|meter|meteme|pon|ponme|ponga|deja|dejar|dejame|dame|regalame|me regalas|al carrito|en el carrito|carrito|cotiza|cotizar|por favor|me llevo|llevar|llevame)\b",
        " ",
        q,
    )
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if re.search(r"\b(?:agregalo|agregala|anadelo|anadela|metelo|metela|me lo llevo|me la llevo)\b", q):
        cleaned = re.sub(r"\b(?:metel[oa]|me l[oa] llevo)\b", "", cleaned).strip() or "ese"
    if not cleaned:
        return []
    mentions = wa_catalog_mentions(cleaned, products)
    parts = []
    start = 0
    for separator in re.finditer(r"\s+(?:y|e)\s+", cleaned):
        if any(left < separator.start() and separator.end() < right for left, right, _ in mentions):
            continue
        parts.append(cleaned[start:separator.start()])
        start = separator.end()
    parts.append(cleaned[start:])
    found = []
    for part in parts:
        qty, name_q = wa_parse_qty_segment(part)
        contextual = re.fullmatch(WA_PRODUCT_REFERENCE, name_q)
        matches = ([last] if last else []) if contextual else wa_catalog_matches(name_q, products)
        if len(matches) != 1:
            return []
        found.append((matches[0], qty))
    return found


def wa_update_cart(result, items, add=False, correcting=False, replace=False):
    updated = [] if replace else result["cart"]
    for product, qty in items:
        name = product["name"]
        if int(product.get("price") or 0) <= 0:
            result.update(reply=f"Un asesor puede confirmarte el precio de {name}. ¿Quieres hablar con un asesor?",
                          actions=WA_ADVISOR_ACTION, productId=product["id"])
            return
        if not add:
            updated = wa_cart_remove(updated, product)
        current = next((row["qty"] for row in updated if row["id"] == product["id"]), 0)
        stock = int(product["stock"]) if product.get("stock") is not None else 99
        available = min(99, stock) - current
        if not 1 <= qty <= available:
            if available > 0:
                result["reply"] = f"Puedes agregar hasta {available} unidades de {name}. ¿Cuántas quieres?"
            else:
                result["reply"] = f"Por ahora no hay más unidades disponibles de {name}."
            result["productId"] = product["id"]
            return
        updated = wa_cart_add(updated, product, qty)
    result.update(cart=updated, productId=items[-1][0]["id"],
                  reply="Listo, corregí el carrito." if correcting else "Listo, agregué.")
    wa_cart_options(result)


def wa_suggest_products(q, products):
    tokens = re.findall(r"\b[a-z0-9]+\b", q)[:80]
    candidates = []
    for product in products:
        score = 0.0
        names = (product.get("name") or "", *WA_CATALOG_ALIASES.get(product["id"], ()))
        for name in names:
            normalized = wa_norm(name)
            words = normalized.split()
            if len(normalized) < 5 or not words:
                continue
            for index in range(len(tokens) - len(words) + 1):
                candidate = " ".join(tokens[index:index + len(words)])
                if re.findall(r"\d+", candidate) != re.findall(r"\d+", normalized):
                    continue
                similarity = SequenceMatcher(None, normalized, candidate).ratio()
                if .79 <= similarity < 1:
                    score = max(score, similarity)
        if score:
            candidates.append((score, product))
    if not candidates:
        return []
    candidates.sort(key=lambda item: item[0], reverse=True)
    return [product for score, product in candidates[:3] if candidates[0][0] - score <= .025]


def wa_suggest_reply(products):
    if len(products) == 1:
        return f"¿Te refieres a {products[0]['name']}?"
    return "Encontré nombres parecidos. ¿Cuál buscas?\n" + "\n".join(f"• {item['name']}" for item in products)


WA_CART_ACTIONS = [
    {"id": "vm_cart_confirm", "title": "Confirmar"},
    {"id": "vm_cart_cancel", "title": "Cancelar"},
    {"id": "vm_cart_correct", "title": "Corregir"},
]
WA_ADVISOR_ACTION = [{"id": "vm_advisor", "title": "Hablar con un asesor"}]
WA_QUOTE_NEXT = "Un asesor se comunicará contigo para confirmar los datos de contacto y de envío."


def wa_cart_signature(cart):
    identity = sorted((str(row["id"]), row["qty"]) for row in wa_cart_clone(cart))
    return hashlib.sha256(json.dumps(identity).encode()).hexdigest()[:16]


def wa_cart_options(result):
    suffix = "_" + wa_cart_signature(result["cart"])
    result["actions"] = [{**button, "id": button["id"] + suffix} for button in WA_CART_ACTIONS]


def wa_requests_advisor(text):
    return bool(re.search(r"\b(asesor[a]?|humano|persona real|agente|atencion humana|hablar con alguien|no bot)\b",
                          wa_norm(text))) or text == "vm_advisor"


def wa_quote_pdf(cart, customer_name="", customer_phone="", ref="", issued_at=None):
    from quote_pdf import render_quote, thumbnail
    rows = wa_cart_clone(cart)
    ref = ref or ("VM-COT-" + secrets.token_hex(3).upper())
    output = DATA.parent / ("cotizacion-%s.pdf" % ref.lower())
    temp = output.with_name(output.name + "." + secrets.token_hex(4) + ".tmp")
    output.parent.mkdir(parents=True, exist_ok=True)

    def image(row):
        path = wa_product_file(row)
        if not path:
            seed = next((item for item in SEED_PRODUCTS if item["id"] == row["id"]), None)
            path = wa_product_file(seed) if seed else None
        if path:
            try:
                return thumbnail(path, io.BytesIO())
            except (OSError, ValueError):
                pass
        return None

    date = datetime.fromisoformat(issued_at or now_iso())
    try:
        render_quote(temp, rows, ref, customer_name, customer_phone, date, WEB / "assets/logo-white.png",
                     image, wa_money, wa_cart_total(rows))
        temp.replace(output)
    finally:
        temp.unlink(missing_ok=True)
    return output, ref


def wa_site_url():
    return "https://viniciusmolding.com"


def wa_shop_url(token):
    return "%s/#/catalogo?wa=%s" % (wa_site_url(), urllib.parse.quote(token, safe=""))


def wa_open_shop(store, phone, jid="", name=""):
    shops = store.setdefault("whatsappShops", {})
    chats = store.setdefault("whatsappChats", {})
    chat = chats.get(phone) or {}
    resolved_jid = (jid or chat.get("jid") or "").strip()
    if not resolved_jid and phone:
        digits = "".join(ch for ch in str(phone) if ch.isdigit())
        if len(digits) >= 14:
            resolved_jid = digits + "@lid"
        elif digits:
            resolved_jid = digits + "@s.whatsapp.net"
    token = secrets.token_urlsafe(9)
    shops[token] = {
        "token": token,
        "phone": phone,
        "jid": resolved_jid,
        "name": name or phone,
        "cart": wa_cart_clone(chat.get("cart")),
        "status": "open",
        "createdAt": now_iso(),
        "updatedAt": now_iso(),
    }
    # Mantener solo las 120 más recientes.
    ordered = sorted(shops.values(), key=lambda item: item.get("updatedAt") or "", reverse=True)
    store["whatsappShops"] = {item["token"]: item for item in ordered[:120]}
    return token, wa_shop_url(token)


def wa_bridge_deliver(phone, jid, text="", media=None):
    ensure_wa_bridge()
    payload = {
        "to": phone,
        "jid": jid or "",
        "text": text or "",
        "media": media or [],
    }
    return bridge_request("/send", method="POST", body=payload, timeout=90)


WA_PHOTO_VIEWS = (
    (r"\b(cajas?|empaque)\b", ("en-caja", "caja-triangular", "caja")),
    (r"\b(cerrad[oa]s?|tapa)\b", ("envase-cerrado",)),
    (r"\b(reverso|atras|trasera|posterior)\b", ("reverso",)),
    (r"\b(abiert[oa]s?|contenido|textura)\b", ("detalle-real",)),
    (r"\b(lado|perfil|angulo|perspectiva)\b", ("tres-cuartos",)),
)

WA_UNBOXED_REQUEST = r"\b(?:(?:no (?:quiero (?:ver )?)?|sin |fuera de )(?:(?:la |el )?caja|(?:el )?empaque)|solo el producto|(?:ver el|foto del) producto)\b"
WA_PHOTO_DIR = "assets/estudio/fotografias"
WA_UNBOXED_ALTERNATIVES = {
    "soplador": ("assets/estudio/detalles/soplador-perfil.webp",),
    "soplador-200w": ("assets/estudio/detalles/soplador-perfil.webp",),
    "porta-cuallero": ("assets/estudio/detalles/porta-cuallero-inclinado.webp",),
}


def wa_product_photo_paths(product):
    pid = product["id"]
    family = WA_VARIANT_FAMILY.get(pid)
    views = ("detalle-real", "envase-cerrado", "frente", "tres-cuartos", "reverso")
    if pid == "shampoo-proteccion":
        views = ("tres-cuartos", "reverso")  # This product's catalog front also includes the box.
    photographed = [f"{WA_PHOTO_DIR}/{pid}-{view}.webp" for view in views]
    unboxed = (*WA_UNBOXED_ALTERNATIVES.get(pid, ()), *photographed)
    if family in ("tapete", "cuadro"):
        unboxed += (f"assets/estudio/principales/{pid}.webp",)
    paths = [path for path in unboxed if (WEB / path).is_file()]
    if paths or family == "patillera":
        return paths
    album = product.get("photos")
    candidates = [product.get("image"), *(album if isinstance(album, list) else [])]
    return [path for path in candidates if isinstance(path, str) and not re.search(r"caja|empaque", Path(path).name, re.I)]


def wa_append_product_image(result, product, path):
    clean = path.split("?", 1)[0]
    image = WEB / clean
    if not product_photos.PHOTO_PATH.fullmatch(clean) or not image.is_file():
        return False
    if image.suffix.lower() == ".webp":
        try:
            image = product_photos.whatsapp_image(image, DATA.parent)
        except (OSError, ValueError):
            return False
    if any(item["path"] == str(image) for item in result["media"]):
        return False
    result.setdefault("media", []).append({
        "type": "image",
        "path": str(image),
        "caption": " · ".join(filter(None, (product.get("name"), product.get("size"), wa_catalog_price(product)))),
        "mimetype": "image/jpeg" if image.suffix.lower() in (".jpg", ".jpeg") else "image/png",
    })
    return True


def wa_attach_product_image(result, product, reply=None, question=""):
    result["productId"] = product.get("id")
    unboxed = re.search(WA_UNBOXED_REQUEST, question)
    requested = () if unboxed else next((angles for pattern, angles in WA_PHOTO_VIEWS if re.search(pattern, question)), ())
    alternative = bool(re.search(r"\b(otra|otras|otro angulo)\b", question)) and not requested
    multiple = bool(re.search(r"\b(fotos|imagenes|otras|angulos)\b", question))
    if requested:
        photos = [f"{WA_PHOTO_DIR}/{product['id']}-{angle}.webp" for angle in requested]
        if WA_VARIANT_FAMILY.get(product["id"]) == "patillera" and requested[0] == "en-caja":
            photos.append(f"assets/estudio/principales/{product['id']}.webp")
    else:
        photos = wa_product_photo_paths(product)
    for path in list(dict.fromkeys(photos))[int(alternative):]:
        if wa_append_product_image(result, product, path) and len(result["media"]) >= (4 if multiple and not requested else 1):
            break
    name = product.get("name") or "el producto"
    if not result["media"]:
        message = f"Por ahora no encuentro esa foto de {name}. Si quieres, te ayudo con la presentación o el modo de uso."
    else:
        message = f"Te comparto {'las fotos' if len(result['media']) > 1 else 'la foto'} de {name}."
    result["reply"] = ((reply + "\n") if reply else "") + message
    return bool(result["media"])


def wa_attach_category_gallery(result, products, limit=8):
    for product in (products or [])[:limit]:
        for path in wa_product_photo_paths(product):
            if wa_append_product_image(result, product, path):
                break


def wa_attach_catalog_pdf(result, products):
    try:
        pdf = wa_catalog_pdf(products)
    except Exception:
        return False
    result.setdefault("media", []).append({
        "type": "document",
        "path": str(pdf),
        "filename": "Catalogo-Vinicius-Molding.pdf",
        "caption": "Catálogo Vinicius Molding",
        "mimetype": "application/pdf",
    })
    return True


def wa_push_notification(store, kind, title, body, href="#/panel/whatsapp", meta=None):
    rows = store.setdefault("notifications", [])
    note = {
        "id": "n_" + secrets.token_hex(6),
        "type": kind or "info",
        "title": title or "Aviso",
        "body": body or "",
        "href": href or "#/panel/whatsapp",
        "at": now_iso(),
        "read": False,
        "meta": meta or {},
    }
    rows.insert(0, note)
    store["notifications"] = rows[:120]
    return note


def staff_notices(store, actor):
    notes = list(receivables.visible_notices(store, actor))
    for note in store.get("notifications", []):
        if actor["id"] in note.get("dismissedBy", []):
            continue
        if actor["role"] == "asesor":
            meta = note.get("meta") or {}
            assigned_route = (note["type"] == "route" and meta.get("advisorId") == actor["id"] and
                              note.get("title") in ("Ruta aprobada", "Ruta con observaciones"))
            new_customer = note["type"] == "customer" and meta.get("registeredBy") != actor["id"]
            if not (assigned_route or new_customer):
                continue
        visible = {**note, "read": actor["id"] in note.get("readBy", []) or
                   (actor["role"] == "admin" and note.get("read", False))}
        notes.append(visible)
    return sorted(notes, key=lambda note: note.get("at", ""), reverse=True)


def staff_quote_view(quote, actor, *, detail=False):
    hidden = {"readBy", "dismissedBy"} if detail else {"readBy", "dismissedBy", "cart"}
    return {**{key: value for key, value in quote.items() if key not in hidden},
            "read": actor["id"] in quote.get("readBy", [])}


def mark_staff_item(record, actor, field):
    users = record.setdefault(field, [])
    if actor["id"] not in users:
        users.append(actor["id"])


def wa_marketing_optout(q):
    return bool(re.fullmatch(r"(baja|stop|unsubscribe|salir)", q) or re.search(
        r"\b(no quiero|dejar de recibir|no mas|no me (?:mandes|envies))\b.*\b(promociones|publicidad|campanas)\b", q))


def wa_record_quote(store, chat, ref, source="chat", *, web_draft=None):
    cart = wa_cart_clone(web_draft["cart"] if web_draft else chat.get("cart"))
    name = web_draft["name"] if web_draft else chat.get("name", "")
    quote = {"id": ref, "phone": chat["phone"], "name": name, "cart": cart,
             "total": wa_cart_total(cart), "source": source, "at": now_iso()}
    if web_draft:
        quote.update(city=web_draft["city"], at=web_draft["at"])
    store.setdefault("whatsappQuotes", []).insert(0, quote)
    chat.update(lastQuoteRef=ref, needsAdvisor=True, autoReply=False)
    if source != "web":
        chat["cart"] = []
    store["whatsappHistoryRevision"] = int(store.get("whatsappHistoryRevision", 0)) + 1
    label = "la página web" if source == "web" else "WhatsApp"
    wa_push_notification(store, "quote", f"Nueva cotización de {label}",
                         f"{ref} · {quote['name'] or quote['phone']} · {wa_money(quote['total'])}",
                         "#/panel/cotizaciones/" + ref, {"phone": quote["phone"], "ref": ref})
    return quote


WA_WEB_QUOTE_REF = r"VM-WEB-[0-9A-F]{16}"
WA_WEB_QUOTE_LIFETIME = 7 * 24 * 60 * 60


def wa_web_quote_cart(products, rows):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100:
        raise operations.OperationError(400, "Agrega al menos un producto a la cotización.")
    catalog = {item["id"]: item for item in products if item.get("active", True) and item.get("price", 0) > 0}
    counts = {}
    for item in rows:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            raise operations.OperationError(400, "Revisa los productos de tu carrito.")
        qty = operations.integer(item, "qty", 1, 99)
        counts[item["id"]] = counts.get(item["id"], 0) + qty
    cart = []
    for pid, qty in counts.items():
        product = catalog.get(pid)
        if not product:
            raise operations.OperationError(409, "Uno de los productos ya no está disponible. Revisa tu carrito.")
        if qty > min(99, int(product.get("stock") or 0)):
            raise operations.OperationError(409, f"Revisa la cantidad disponible de {product['name']}.")
        cart = wa_cart_add(cart, product, qty)
    return cart


def wa_web_quote_handoff(store, chat, text):
    match = re.search(r"\b" + WA_WEB_QUOTE_REF + r"\b", text, re.I)
    if match:
        ref = match[0].upper()
        prior = next((row for row in store.get("whatsappQuotes", []) if row.get("id") == ref), None)
        if prior and operations.phone_key(prior["phone"]) == operations.phone_key(chat["phone"]):
            return ""
        draft = next((row for row in store.get("webQuoteDrafts", {}).values() if row["id"] == ref), None)
        if prior or not draft or time.time() - draft["created"] > WA_WEB_QUOTE_LIFETIME:
            return "Esta referencia de la página no está disponible. Escríbenos «asesor» si necesitas ayuda."
        wa_record_quote(store, chat, ref, "web", web_draft=draft)
        return f"Tu cotización de la página ya está lista ({ref}).\n\n{WA_QUOTE_NEXT}"

    q = wa_norm(text)
    if not (q.startswith("hola quiero hacer un pedido a vinicius molding nombre ") and
            all(label in q for label in (" ciudad ", " total de productos ", " confirmar el envio"))):
        return None
    signature = hashlib.sha256(q.encode("utf-8")).hexdigest()
    if chat.get("lastWebSummary") == signature:
        return ""
    chat.update(lastWebSummary=signature, autoReply=False, needsAdvisor=True)
    store["whatsappHistoryRevision"] = int(store.get("whatsappHistoryRevision", 0)) + 1
    wa_push_notification(store, "advisor", "Pedido recibido desde la página", chat.get("name") or chat["phone"],
                         "#/panel/whatsapp?chat=" + chat["phone"], {"phone": chat["phone"]})
    return f"Recibimos el pedido que preparaste en la página. {WA_QUOTE_NEXT}"


def wa_revoke_campaign_consent(store, phone):
    key = operations.phone_key(phone)
    if key:
        store.setdefault("whatsappCampaignOptOut", {})[key] = True
    for customer in store.get("fieldCustomers", []):
        if operations.phone_key(customer.get("phone", "")) == key:
            customer["allowWhatsAppCampaigns"] = False


def wa_remember_bot_selection(chat, answer):
    selected = answer["productId"]
    if "variantFamily" in answer or selected != chat.get("lastProductId"):
        chat["lastVariantFamily"] = answer.get("variantFamily")
    if "adviceTopic" in answer or "variantFamily" in answer or selected != chat.get("lastProductId"):
        topic = answer.get("adviceTopic")
        if topic in whatsapp_advice.STYLE_ORDER:
            shown = chat.get("lastAdviceProducts", []) if topic == chat.get("lastAdviceTopic") else []
            mentioned = answer.get("adviceProducts", [selected] if selected else [])
            chat["lastAdviceProducts"] = list(dict.fromkeys([*shown, *mentioned]))
        else:
            chat.pop("lastAdviceProducts", None)
        chat["lastAdviceTopic"] = topic
    chat["lastProductId"] = selected


def wa_previous_advice_topic(chat):
    if "lastAdviceTopic" in chat:
        return chat["lastAdviceTopic"]
    for item in reversed(chat.get("messages", [])[-8:]):
        if item.get("from") == "in":
            topic, _ = whatsapp_advice.advice_context(wa_norm(item.get("text")), ())
            if topic:
                return topic
    return None


def wa_bot_answer(text, products, phone, last_product_id=None, cart=None, customer_name="", last_variant_family=None,
                  last_advice_topic=None, last_advice_products=(), shop=None):
    q = wa_norm(text)
    greeting = r"^(hola|buenas tardes|buenas noches|buenos dias|buen dia|buenas|hey|hi)\b"
    remainder = re.sub(greeting, "", q, count=1).strip()
    if remainder:
        q = remainder
    products = wa_bot_products(products)
    last = next((product for product in products if product["id"] == last_product_id), None)
    phone = phone or "573235835137"
    shop = shop or whatsapp_advice.shop_facts({}, wa_site_url(), "")
    cart = wa_cart_clone(cart)
    result = {
        "reply": "",
        "media": [],
        "productId": last_product_id,
        "cart": cart,
        "openShop": False,
        "needsAdvisor": False,
        "pauseBot": False,
    }
    action = re.fullmatch(r"vm_cart_(confirm|cancel|correct)_([a-f0-9]{16})", text.strip())
    if action:
        if action[2] != wa_cart_signature(cart):
            result["reply"] = "El carrito cambió. Revisa el carrito actual antes de continuar."
            if cart:
                wa_cart_options(result)
            return result
        q = {"confirm": "confirmar pedido", "cancel": "cancelar pedido", "correct": "corregir"}[action[1]]
    remembered_family = last_variant_family or WA_VARIANT_FAMILY.get(last_product_id)
    family = next((key for key, (pattern, _, _, _) in WA_ACCESSORY_FAMILIES.items() if re.search(pattern, q)), None)
    if not family and remembered_family in WA_ACCESSORY_FAMILIES and re.search(r"\b(colores|disenos|modelos|opciones)\b", q):
        family = remembered_family
    q = wa_expand_variant_choice(q, family or remembered_family)
    category = wa_match_category(q)
    matches = wa_catalog_matches(q, products)
    previous_topic = last_advice_topic or ("peinado" if last_product_id in whatsapp_advice.STYLE_ORDER["peinado"] else None)
    topic, asks_advice = whatsapp_advice.advice_context(q, matches, previous_topic)
    no_photo = bool(whatsapp_advice.NO_PHOTO.search(q))
    unboxed = bool(re.search(WA_UNBOXED_REQUEST, q))
    unboxed_followup = unboxed and not re.sub(
        r"\b(quiero|quisiera|ver|me|puedes|por favor|foto|fotos|la|el|del|producto|muestra|manda|envia)\b",
        "", re.sub(WA_UNBOXED_REQUEST, "", q),
    ).strip()
    browse_text = re.sub(r"\bde la (?:foto|imagen)\b", "", q)
    browse_intent = bool(re.search(
        r"\b(ver|mira|mirar|muestra|ensena|indica|mostrar|mostrarles|pasa|manda|envia|fotos?|imagen|imagenes|picture)\b",
        browse_text,
    )) or any(k in q for k in ("quiero ver", "necesito ver", "me muestra", "me indica", "me ense"))
    wants_catalog = (
        "catalogo" in q
        or bool(re.fullmatch(r"(?:me (?:indica|dime) )?(?:que productos (?:tienen|manejan|venden)|que venden|ver los productos)", q))
        or (("ver todo" in q or "muestra todo" in q) and "cotiz" not in q)
    ) and "cotiz" not in q and not family
    wants_image = not no_photo and (unboxed or bool(re.search(r"\b(fotos?|imagen(?:es)?|picture|muestra|ensena)\b", browse_text)))
    retry_image = not no_photo and any(k in q for k in (
        "no veo", "no me llega", "no llego", "no llega", "sin foto",
        "no aparece", "no salio", "otra vez la foto", "reenvia", "reenviar",
    ))
    wants_list = any(k in q for k in (
        "tipos", "tipo", "cuales", "que tienen", "que manejan", "manejan", "ofrecen",
        "hay", "opciones", "variedades", "lineas", "indica", "diga", "dime que",
        "que venden", "que productos", "lista",
    ))
    wants_quote = q == "confirmar" or any(k in q for k in (
        "cotizacion", "cotizar", "cotiza", "presupuesto", "confirmar pedido",
        "confirma pedido", "cerrar pedido", "enviar cotizacion", "pdf cotizacion", "manda pdf", "envia pdf", "el pdf",
    ))
    wants_pdf = any(k in q for k in ("pdf", "documento", "archivo")) and ("catalogo" in q or "cotiz" in q or wants_quote)
    wants_cart_view = any(k in q for k in ("carrito", "que llevo", "mi pedido", "resumen"))
    wants_clear = q == "cancelar" or any(k in q for k in ("vaciar", "limpiar carrito", "borra todo", "borrar todo", "cancelar pedido"))
    wants_remove = not (unboxed or no_photo) and bool(
        re.search(r"\b(quita|quitar|elimina|eliminar|sacar|no agregues)\b", q)
        or (not asks_advice and re.search(r"\b(no quiero|sin el|sin la)\b", q)))
    wants_human = wa_requests_advisor(text)
    explicit_add = bool(re.search(r"\b(?:agrega(?:r|me|lo|la)?|anad(?:e|ir|eme|elo|ela)|suma|sumar|ponme|metel[oa]|meteme|llevame)\b|^\d+(?:x| de)\s+", q))
    buy = bool(re.search(r"\b(?:quiero|quisiera|queremos|necesito) (?:comprar|llevar|pedir)\b|^(?:comprar|compro|me (?:l[oa] )?llevo)\b", q))
    purchase_help = bool(re.search(r"\b(?:como|donde) (?:puedo |se puede )?(?:comprar|compro|agregar|agrego|pedir|pido)\b", q))
    asks_price = bool(re.search(r"\b(precio|precios|cuesta|cuestan|cuanto vale|cuanto valen)\b", q))
    asks_details = bool(whatsapp_advice.DETAILS.search(q) or whatsapp_advice.PRESENTATION.search(q)
                        or whatsapp_advice.AVAILABILITY.search(q) or whatsapp_advice.FEATURE.search(q))
    soft_add = bool(re.search(r"\b(quiero|quisiera|queremos|necesito|dame|regalame)\b", q))
    wants_add = (explicit_add or buy or soft_add) and not (asks_advice or asks_price or asks_details or browse_intent or wants_list or wants_image)

    if not q or (re.match(greeting, q) and not remainder):
        result["reply"] = "¡Hola! Soy el asistente de Vinicius Molding. ¿Qué te gustaría lograr con tu peinado o qué producto quieres conocer?"
        result["actions"] = WA_ADVISOR_ACTION
        return result
    if re.match(r"^(gracias|perfecto|listo|ok|dale)\b", q) and len(q) < 40 and not wants_quote and not cart:
        result["reply"] = "Con gusto. Cuando quieras seguimos."
        return result

    if wa_marketing_optout(q):
        result["reply"] = "Listo, dejamos de enviarte promociones por WhatsApp. Puedes seguir escribiéndonos para consultar productos o pedidos."
        result["optOut"] = True
        return result
    if wants_human:
        result["needsAdvisor"] = True
        result["pauseBot"] = True
        result["reply"] = "Perfecto. Voy a dejar la consulta al equipo de Vinicius. Puedes contarnos tu ciudad y el producto o pedido que necesitas revisar."
        return result

    if wants_clear:
        result["cart"] = []
        result["reply"] = "Cancelé el carrito. Puedes empezar de nuevo cuando quieras."
        return result

    if purchase_help:
        result["reply"] = "Dime el producto y cuántas unidades quieres. Puedes agregarlos aquí mismo y revisar el carrito antes de confirmar."
        return result

    if q == "corregir":
        result["reply"] = wa_cart_text(cart) + "\nDime qué producto quieres quitar o cuántas unidades quieres dejar."
        return result

    only = re.search(r"\b(?:solo|solamente|unicamente)\s+(.+)$", q)
    if only and not (asks_advice or asks_price or browse_intent or wants_image or wants_catalog or wants_quote):
        items = wa_extract_cart_items(only[1], products, last)
        if items:
            wa_update_cart(result, items, correcting=True, replace=not re.match(r"^(y|del|de la)\b", q))
            return result
        suggestions = wa_suggest_products(only[1], products)
        result["reply"] = wa_suggest_reply(suggestions) if suggestions else "Dime el nombre y la cantidad de cada producto que quieres dejar."
        return result

    if wants_remove:
        matches = [item for item in wa_catalog_matches(q, products) if any(row["id"] == item["id"] for row in cart)]
        if matches:
            for item in matches:
                cart = wa_cart_remove(cart, item)
            result["cart"] = cart
            result["reply"] = "Listo, quité " + ", ".join(item["name"] for item in matches) + "."
            if cart:
                wa_cart_options(result)
            return result
        result["reply"] = "¿Qué producto de tu carrito quieres quitar?"
        return result

    if wants_quote or (wants_pdf and "cotiz" in q):
        if not cart:
            result["reply"] = "Aún no hay productos. Dime qué quieres, por ejemplo “quiero 2 cera fibra”."
            return result
        pdf, ref = wa_quote_pdf(cart, customer_name=customer_name, customer_phone=phone)
        result["reply"] = "Cotización %s\n%s\n\n%s" % (ref, wa_cart_text(cart, final=True), WA_QUOTE_NEXT)
        result["media"].append({
            "type": "document",
            "path": str(pdf),
            "filename": "Cotizacion-Vinicius-%s.pdf" % ref,
            "caption": "Cotización Vinicius Molding · %s" % ref,
            "mimetype": "application/pdf",
        })
        result["quoteRef"] = ref
        result["needsAdvisor"] = True
        return result

    if wants_cart_view and not wants_add:
        result["reply"] = wa_cart_text(cart)
        if cart:
            wa_cart_options(result)
        return result

    if (wants_catalog or (wants_pdf and "catalogo" in q)) and not asks_advice:
        result["openShop"] = True
        result["productId"] = None
        result["variantFamily"] = None
        result["reply"] = "Aquí tienes el catálogo de Vinicius Molding."
        result["actions"] = WA_ADVISOR_ACTION
        return result

    store_reply = whatsapp_advice.store_answer(q, shop)
    if store_reply and not (wants_add or wants_image):
        result["reply"] = store_reply
        return result
    variants = wa_variant_options(q, products, family) if family else []
    group = wa_catalog_group(q, products, category)
    target = matches[0] if len(matches) == 1 else None
    if not matches and not group and re.search(r"\bl(?:as|os) caras\b", q):
        result["reply"] = "¿Te refieres a las ceras para peinar? Tenemos cera moldeadora, cera y fibra y cera Kids."
        return result
    if not matches and not (unboxed or no_photo or (topic and asks_advice)) and (wants_add or browse_intent or asks_advice or asks_price or asks_details):
        suggestions = wa_suggest_products(q, variants or group or products) if not group or len(q.split()) > 3 else []
        if suggestions:
            result.update(reply=wa_suggest_reply(suggestions), productId=suggestions[0]["id"] if len(suggestions) == 1 else None)
            return result
    if family and not matches:
        _, title, prompt, _ = WA_ACCESSORY_FAMILIES[family]
        result.update(productId=None, variantFamily=family,
                      reply=wa_list_products(variants, title, prompt) if variants else "Por ahora no hay opciones de ese producto.")
        if not asks_price:
            wa_attach_category_gallery(result, variants)
        return result
    if last and q in ("si", "correcto", "esa", "ese", "si esa", "si ese"):
        result["reply"], _ = whatsapp_advice.product_answer(q, products, last, None)
        return result
    followup = not matches and not group and bool(re.fullmatch(
        r"(?:(?:y|me|puedes|por favor|la|el|una|unas|las|otra|otras|manda|envia|pasa|muestra|ensena|"
        r"foto|fotos|imagen|imagenes|de|del|su|sus|ver|caja|reverso|contenido|cerrado|cerrada|otra vez|"
        r"angulo|angulos|cuanto|cuesta|vale|precio|tiene|ese|esa|este|esta)\b\s*)+", q))
    if not target and (followup or ((retry_image or unboxed_followup) and not matches and not group)):
        target = last
    photo_request = not no_photo and (wants_image or retry_image or (browse_intent and (target or group)) or (
        target and followup and any(re.search(pattern, q) for pattern, _ in WA_PHOTO_VIEWS)))

    professional = whatsapp_advice.HEALTH.search(q) or any(whatsapp_advice.guided_product(item) for item in matches)
    if target and asks_details and not professional and not wants_image and not wants_add:
        field_reply = whatsapp_advice.product_field_answer(q, target)
        if field_reply:
            result.update(reply=field_reply, productId=target["id"])
            return result
    if not (matches or target or topic or group or professional or wants_image or wants_add or family):
        found = whatsapp_advice.catalog_answer(q, products)
        if found:
            reply, selected = found
            if asks_price:
                reply += f" {wa_catalog_price(selected)}."
            result.update(reply=reply, productId=selected["id"])
            return result
    if (asks_advice or (asks_details and target)) and (not asks_price or asks_details or not matches or topic == "caida" or professional):
        if len(matches) > 1 and not (topic or professional):
            result["reply"] = whatsapp_advice.compare_products(matches)
            result.update(productId=None, variantFamily=None)
            return result
        if not matches and not professional:
            shown = set(last_advice_products) if topic == last_advice_topic else set()
            if topic == previous_topic and last_product_id:
                shown.add(last_product_id)
            recommendations = whatsapp_advice.styling_recommendations(q, products, topic, shown)
            if recommendations:
                reply, options = recommendations
                result.update(reply=reply, adviceTopic=topic, adviceProducts=[item["id"] for item in options],
                              productId=options[0]["id"] if len(options) == 1 else None)
                if asks_price and options:
                    result["reply"] += "\n\n" + "\n".join(f"{item['name']} · {wa_catalog_price(item)}" for item in options)
                if wants_image:
                    wa_attach_category_gallery(result, options)
                return result
        result["reply"], selected = whatsapp_advice.product_answer(q, products, target, last if not group else None, topic)
        result.update(adviceTopic=topic, productId=selected["id"] if selected else None)
        if selected:
            if asks_price:
                result["reply"] += f"\n\n{selected['name']} · {wa_catalog_price(selected)}."
            if wants_image or retry_image:
                wa_attach_product_image(result, selected, reply=result["reply"], question=q)
        elif not (target or topic or professional) and os.environ.get("VM_OPENAI_API_KEY"):
            result["modelFacts"] = {"products": whatsapp_advice.facts(products, last_product_id, q), "shop": shop}
        return result

    if asks_price or photo_request or wants_list:
        if target and not (wants_list and not matches and group):
            result["productId"] = target["id"]
            price = f"{target['name']} · {wa_catalog_price(target)}." if asks_price else None
            if photo_request:
                wa_attach_product_image(result, target, reply=price, question=q)
            else:
                result["reply"] = price or wa_list_products([target])
            return result
        options = matches or group
        if options:
            result["reply"] = wa_list_products(options, "Estas son las opciones del catálogo")
            result["productId"] = options[0]["id"] if len(options) == 1 else None
            result["variantFamily"] = family
            if photo_request and not re.search(r"\b(una|la) foto (?:del?|de la)\b", q):
                wa_attach_category_gallery(result, options)
        elif asks_price and wants_list:
            result["reply"] = wa_list_products(products[:18], "Precios del catálogo")
        else:
            if asks_price or photo_request:
                result["reply"] = "Claro. ¿De cuál producto necesitas " + ("el precio?" if asks_price else "la foto?")
            else:
                result["reply"] = "Cuéntame qué quieres lograr con tu cabello o qué producto quieres conocer."
        return result

    if wants_add:
        items = wa_extract_cart_items(q, products, last)
        if items:
            wa_update_cart(result, items, add=explicit_add)
        elif matches or group:
            result.update(reply=wa_list_products(matches or group, "Dime cuál quieres agregar y cuántas unidades"),
                          productId=None, variantFamily=family)
        else:
            result["reply"] = "¿Qué producto y cuántas unidades quieres agregar al carrito?"
        return result

    if target:
        wa_attach_product_image(result, target, reply=target["name"] + " · " + wa_catalog_price(target))
        return result

    if matches or group:
        result["reply"] = wa_list_products(matches or group)
        result.update(productId=None, variantFamily=family)
        return result

    if any(k in q for k in ("envio", "entrega", "domicilio", "cali")) and "enviar" not in q:
        result["reply"] = "Coordinamos entrega desde Cali. ¿Para qué ciudad sería?"
        return result
    if any(k in q for k in ("horario", "abren", "atienden")):
        result["reply"] = "Te atendemos por este WhatsApp. ¿Buscas un producto o el catálogo completo?"
        return result
    if any(k in q for k in ("donde quedan", "ubicacion", "direccion", "tienda fisica")):
        result["reply"] = "Somos Vinicius Molding en Cali. ¿Te armo pedido a domicilio o te paso el catálogo?"
        return result
    result["reply"] = "Con gusto te ayudo. Dime qué producto estás mirando o qué acabado buscas. Si prefieres hablar con el equipo, escribe «asesor»."
    result["actions"] = WA_ADVISOR_ACTION
    if os.environ.get("VM_OPENAI_API_KEY"):
        result["modelFacts"] = {"products": whatsapp_advice.facts(products, last_product_id, q), "shop": shop}
    return result


def wa_model_reply(phone, message_id, question, facts, fallback):
    reply = whatsapp_advice.model_reply(question, facts["products"], fallback, facts["shop"])
    if reply != fallback:
        with LOCK:
            store = load_store()
            chat = store.get("whatsappChats", {}).get(phone, {})
            message = next((row for row in chat.get("messages", []) if row["id"] == message_id), None)
            if message:
                message["text"] = reply
                save_store(store)
    return reply


def wa_bot_reply(text, products, phone, last_product_id=None, cart=None, customer_name=""):
    return wa_bot_answer(text, products, phone, last_product_id, cart, customer_name).get("reply") or ""


def wa_graph_send(phone_number_id, token, to_phone, body):
    return wa_graph_message({"phoneNumberId": phone_number_id, "token": token}, to_phone, "text", {
        "preview_url": False, "body": body,
    })


def wa_graph_message(settings, to_phone, kind, content):
    payload = {
        "messaging_product": "whatsapp",
        "to": "".join(ch for ch in str(to_phone) if ch.isdigit()),
        "type": kind,
        kind: content,
    }
    response = campaigns.meta_request(settings, "messages", json.dumps(payload).encode("utf-8"), "application/json")
    if not response.get("messages"):
        raise ValueError("Meta no confirmó la recepción del mensaje.")
    return response


def wa_graph_reply(settings, to_phone, text, media, actions=()):
    if text and actions:
        wa_graph_message(settings, to_phone, "interactive", {
            "type": "button", "body": {"text": text},
            "action": {"buttons": [{"type": "reply", "reply": action} for action in actions]},
        })
    elif text:
        wa_graph_message(settings, to_phone, "text", {"preview_url": False, "body": text})
    sent = 0
    for item in media:
        try:
            path = Path(item["path"])
            kind = item["type"]
            media_id = campaigns.upload_meta_file(settings, path, item["mimetype"])
            content = {"id": media_id, "caption": str(item.get("caption") or "")[:1024]}
            if kind == "document":
                content["filename"] = item.get("filename") or path.name
            wa_graph_message(settings, to_phone, kind, content)
            sent += 1
        except (OSError, ValueError):
            print("WhatsApp Cloud: no se pudo entregar un adjunto.", flush=True)
    if sent < len(media):
        wa_graph_message(settings, to_phone, "text", {"body": "Algunos adjuntos no pudieron enviarse. Puedes pedírmelos otra vez."})
    return sent


def wompi_base(public_key):
    if str(public_key).startswith("pub_prod_"):
        return "https://production.wompi.co/v1"
    return "https://sandbox.wompi.co/v1"


def integrity_signature(reference, amount_cents, currency, secret):
    raw = f"{reference}{amount_cents}{currency}{secret}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def dig(obj, path):
    current = obj
    for part in path.split("."):
        if not isinstance(current, dict) or part not in current:
            return None
        current = current[part]
    return current


def verify_wompi_event(payload, secret):
    signature = payload.get("signature") or {}
    props = signature.get("properties") or []
    checksum = str(signature.get("checksum") or "")
    timestamp = str(payload.get("timestamp") or "")
    if not secret or not checksum or not props:
        return False
    chunks = []
    data = payload.get("data") or {}
    for prop in props:
        value = dig(data, prop)
        chunks.append("" if value is None else str(value))
    raw = "".join(chunks) + timestamp + secret
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return hmac_compare(digest, checksum)


def hmac_compare(left, right):
    try:
        return secrets.compare_digest(left, right)
    except Exception:
        return False


def device_from_ua(ua):
    low = (ua or "").lower()
    if any(token in low for token in ("mobile", "android", "iphone", "ipad")):
        return "Móvil"
    return "Escritorio"


def day_bucket(store, key=None):
    key = key or today_key()
    days = store["analytics"]["days"]
    bucket = days.get(key)
    if bucket is None:
        bucket = {"visits": 0, "sessions": [], "pages": {}, "products": {}, "devices": {}}
        days[key] = bucket
    bucket.setdefault("sessions", [])
    bucket.setdefault("pages", {})
    bucket.setdefault("products", {})
    bucket.setdefault("devices", {})
    return bucket


def apply_payment(store, order, status, transaction_id=None):
    status = (status or "").upper()
    order["status"] = {
        "APPROVED": "aprobado",
        "DECLINED": "rechazado",
        "VOIDED": "anulado",
        "ERROR": "error",
        "PENDING": "pendiente_pago",
    }.get(status, status.lower() or order.get("status"))
    if transaction_id:
        order["transactionId"] = transaction_id
    order["updatedAt"] = now_iso()
    if order["status"] == "aprobado" and not order.get("stockApplied"):
        short = []
        for item in order.get("items") or []:
            product = next((p for p in store["products"] if p["id"] == item["id"]), None)
            if product is None:
                continue
            qty = int(item.get("qty") or 0)
            previous = int(product.get("stock") or 0)
            product["stock"] = max(0, previous - qty)
            if previous < qty:
                short.append(item["id"])
            store["movements"].append({
                "id": "mov_" + secrets.token_hex(4),
                "productId": product["id"],
                "name": product["name"],
                "before": previous,
                "after": product["stock"],
                "reason": "venta " + order["reference"],
                "at": now_iso(),
            })
        order["stockApplied"] = True
        order["stockShort"] = short
        store["movements"] = store["movements"][-200:]


def fetch_transaction(transaction_id, public_key):
    url = f"{wompi_base(public_key)}/transactions/{urllib.parse.quote(transaction_id)}"
    request = urllib.request.Request(url, headers={"Authorization": "Bearer " + public_key})
    with urllib.request.urlopen(request, timeout=12) as response:
        payload = json.loads(response.read().decode("utf-8"))
    return (payload.get("data") or payload)


class PayloadTooLarge(Exception):
    pass


_LOGIN_FAILS = {}
_PUBLIC_HITS = {}
_LIMIT_LOCK = threading.Lock()


def _client_ip(handler):
    peer = handler.client_address[0] if handler.client_address else ""
    if peer in ("127.0.0.1", "::1"):
        forwarded = (handler.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
        if forwarded:
            return forwarded[:64]
    return peer or "unknown"


def rate_limited(bucket, key, limit, window, record=True):
    now = time.time()
    with _LIMIT_LOCK:
        hits = [stamp for stamp in bucket.get(key, []) if now - stamp < window]
        blocked = len(hits) >= limit
        if record and not blocked:
            hits.append(now)
        bucket[key] = hits[-40:]
        return blocked


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "Vinicius"
    sys_version = ""

    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def do_PUT(self):
        self.route("PUT")

    def do_PATCH(self):
        self.route("PATCH")

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, OPTIONS")
        self.apply_security_headers()
        self.end_headers()

    def log_message(self, fmt, *args):
        message = fmt % args
        if "GET /assets/" in message or "GET /favicon" in message:
            return
        if self.path.startswith("/api/operations/customers?"):
            message = message.replace(self.path, "/api/operations/customers", 1)
        if self.path.startswith("/api/campaign-unsubscribe?"):
            message = message.replace(self.path, "/api/campaign-unsubscribe", 1)
        if self.path.startswith("/api/collection-calendar.ics?"):
            message = message.replace(self.path, "/api/collection-calendar.ics", 1)
        if self.path.startswith(gmail_oauth.CALLBACK + "?"):
            message = message.replace(self.path, gmail_oauth.CALLBACK, 1)
        sys.stdout.write("%s  %s\n" % (self.log_date_time_string(), message))

    def route(self, method):
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        if path == "/favicon.ico":
            path = "/assets/favicon.png"
        query = urllib.parse.parse_qs(parsed.query)
        try:
            if path.startswith("/api/"):
                self.handle_api(method, path, query)
                return
            self.serve_static(path)
        except PayloadTooLarge:
            self.send_json(413, {"error": "La solicitud es demasiado grande."})
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            self.close_connection = True
        except Exception as exc:
            sys.stdout.write("error %s\n" % exc)
            self.send_json(500, {"error": "Error interno"})

    def read_json(self, signature_secret=None):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        if length > 1_000_000:
            raise PayloadTooLarge()
        raw = self.rfile.read(length)
        if not raw:
            return {}
        if signature_secret:
            signature = "sha256=" + hmac.new(signature_secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()
            if not secrets.compare_digest(signature, self.headers.get("X-Hub-Signature-256") or ""):
                raise PermissionError("Firma de Meta inválida.")
        return json.loads(raw.decode("utf-8"))

    def is_https(self):
        forwarded = (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
        return forwarded == "https"

    def allowed_origin(self):
        origin = (self.headers.get("Origin") or "").rstrip("/")
        if not origin:
            return ""
        host = (self.headers.get("Host") or "").split(",")[0].strip()
        allowed = {"http://%s" % host, "https://%s" % host, wa_site_url()}
        if origin in allowed:
            return origin
        return ""

    def apply_security_headers(self):
        origin = self.allowed_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Credentials", "true")
            self.send_header("Vary", "Origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)")
        self.send_header("Content-Security-Policy", "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'")
        if self.is_https():
            self.send_header("Strict-Transport-Security", "max-age=15552000")

    def session_cookie(self, token="", clear=False):
        if clear:
            cookie = "vm_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax"
        else:
            cookie = "vm_session=%s; HttpOnly; Path=/; Max-Age=50400; SameSite=Lax" % urllib.parse.quote(token, safe="")
        if self.is_https():
            cookie += "; Secure"
        return cookie

    def send_json(self, code, payload, extra_headers=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.apply_security_headers()
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def send_bytes(self, code, body, content_type, extra_headers=None):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.apply_security_headers()
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def base_url(self):
        host = self.headers.get("Host") or "127.0.0.1:8080"
        if host.lower().split(":")[0] not in ("localhost", "127.0.0.1", "") and not host.startswith("[::1]"):
            return wa_site_url()
        forwarded = (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
        if forwarded in ("http", "https"):
            proto = forwarded
        elif "trycloudflare.com" in host or host.endswith("github.io"):
            proto = "https"
        else:
            proto = "http"
        return proto + "://" + host

    def request_token(self):
        header = self.headers.get("Authorization") or ""
        if header.startswith("Bearer "):
            token = header[7:].strip()
            if token and token != "cookie":
                return token
        raw = self.headers.get("Cookie") or ""
        for part in raw.split(";"):
            name, _, value = part.strip().partition("=")
            if name == "vm_session" and value:
                return urllib.parse.unquote(value)
        return ""

    def current_user(self, store):
        token = self.request_token()
        if not token:
            return None, None
        session = (store.get("sessions") or {}).get(token)
        if not session:
            return None, None
        if session.get("exp", "") < now_iso():
            store["sessions"].pop(token, None)
            return None, None
        user = next((item for item in store["users"] if item["id"] == session.get("userId")
                     and item.get("active", True) and item.get("role") in operations.ROLES), None)
        return user, token

    def require_user(self, store, roles=("admin",)):
        user, _ = self.current_user(store)
        if not user:
            self.send_json(401, {"error": "Inicia sesión para entrar al panel."})
            return None
        if user["role"] not in roles:
            self.send_json(403, {"error": "Tu rol no tiene acceso a esta sección."})
            return None
        return user

    def mobile_panel_request(self):
        return self.headers.get("Sec-CH-UA-Mobile") == "?1" or device_from_ua(self.headers.get("User-Agent")) == "Móvil"

    def handle_api(self, method, path, query):
        if path == gmail_oauth.CALLBACK and method == "GET":
            self.google_mail_callback(query)
            return
        if path in ("/api/admin/collection-email", "/api/admin/collection-email/connect") and method == "POST":
            self.google_mail_settings(path)
            return
        whatsapp_control = (
            path in ("/api/whatsapp/qr", "/api/whatsapp/session", "/api/admin/whatsapp")
            or path.startswith("/api/admin/whatsapp/")
        )
        desktop_only = (path in ("/api/whatsapp/qr", "/api/whatsapp/session", "/api/admin/whatsapp/logout") or
                        path == "/api/admin/whatsapp" and method == "POST")
        if desktop_only and self.mobile_panel_request():
            with LOCK:
                if not self.require_user(load_store()):
                    return
            self.send_json(403, {"error": "Abre el panel de WhatsApp desde un computador."})
            return
        if whatsapp_control and method == "POST" and self.headers.get("Origin") and not self.allowed_origin():
            self.close_connection = True
            self.send_json(403, {"error": "Origen no autorizado."})
            return
        if path == "/api/collection-calendar.ics" and method == "GET":
            self.serve_collection_calendar(query)
            return
        if path == "/api/campaign-unsubscribe" and method in ("GET", "POST"):
            self.campaign_unsubscribe(method, query)
            return
        if path.startswith("/api/operations/"):
            self.field_operations(method, path, query)
            return

        if path == "/api/config" and method == "GET":
            cfg = read_config()
            company = cfg.get("company") or {}
            trm = trm_payload()
            self.send_json(200, {
                "wompiReady": wompi_ready(cfg),
                "currency": (cfg.get("wompi") or {}).get("currency") or "COP",
                "city": company.get("city") or "Cali, Valle del Cauca",
                "whatsapp": company.get("whatsapp") or "",
                "email": company.get("email") or "",
                "webhookUrl": self.base_url() + "/api/wompi/events",
                "usdRate": trm.get("usdRate"),
                "trmDate": trm.get("date") or "",
                "trmSource": trm.get("source") or "",
                "trmOk": bool(trm.get("ok")),
            })
            return

        if path == "/api/trm" and method == "GET":
            self.send_json(200, trm_payload())
            return

        if path == "/api/products" and method == "GET":
            with LOCK:
                store = load_store()
            products = [public_product(item) for item in store["products"] if item.get("active", True)]
            hidden = [item["id"] for item in store["products"] if not item.get("active", True)]
            self.send_json(200, {"products": products, "website": website.published(store),
                                 "hiddenProducts": hidden + store.get("removedCatalogProducts", [])
                                 + store.get("removedSeedProducts", [])})
            return

        if path == "/api/track" and method == "POST":
            body = self.read_json()
            session_id = str(body.get("sessionId") or "")[:80] or "anon"
            page = str(body.get("path") or "/")[:160]
            product_id = str(body.get("productId") or "")[:80]
            ua = (self.headers.get("User-Agent") or "")[:180]
            device = device_from_ua(ua)
            with LOCK:
                store = load_store()
                bucket = day_bucket(store)
                bucket["visits"] += 1
                if session_id not in bucket["sessions"]:
                    if len(bucket["sessions"]) < 8000:
                        bucket["sessions"].append(session_id)
                bucket["pages"][page] = bucket["pages"].get(page, 0) + 1
                bucket["devices"][device] = bucket["devices"].get(device, 0) + 1
                product_name = ""
                if product_id:
                    bucket["products"][product_id] = bucket["products"].get(product_id, 0) + 1
                    product = next((item for item in store["products"] if item["id"] == product_id), None)
                    if product:
                        product["views"] = int(product.get("views") or 0) + 1
                        product_name = product["name"]
                store["analytics"]["events"].append({
                    "at": now_iso(),
                    "sessionId": session_id,
                    "path": page,
                    "productId": product_id,
                    "productName": product_name,
                    "device": device,
                })
                store["analytics"]["events"] = store["analytics"]["events"][-400:]
                save_store(store)
            self.send_json(200, {"ok": True})
            return

        if path == "/api/leads" and method == "POST":
            if rate_limited(_PUBLIC_HITS, "lead:" + _client_ip(self), 20, 3600):
                self.send_json(429, {"error": "Demasiados envíos. Espera un momento."})
                return
            body = self.read_json()
            phone = "".join(ch for ch in str(body.get("phone") or "") if ch.isdigit())
            name = str(body.get("name") or "Cliente").strip()[:80] or "Cliente"
            if len(phone) < 7 or len(phone) > 15:
                self.send_json(400, {"error": "Escribe un celular válido."})
                return
            lead = {
                "id": "lead_" + secrets.token_hex(4),
                "name": name,
                "phone": phone,
                "city": str(body.get("city") or "").strip()[:60],
                "interest": str(body.get("interest") or "").strip()[:80],
                "schedule": str(body.get("schedule") or "").strip()[:40],
                "note": str(body.get("note") or "").strip()[:400],
                "status": "nuevo",
                "at": now_iso(),
            }
            with LOCK:
                store = load_store()
                store["leads"].insert(0, lead)
                store["leads"] = store["leads"][:500]
                save_store(store)
            self.send_json(201, {"ok": True, "lead": {"id": lead["id"]}})
            return

        if path == "/api/comments" and method == "GET":
            with LOCK:
                store = load_store()
                notes = store.get("comments") or []
            self.send_json(200, {"comments": notes[:40]})
            return

        if path == "/api/comments" and method == "POST":
            if rate_limited(_PUBLIC_HITS, "comment:" + _client_ip(self), 12, 3600):
                self.send_json(429, {"error": "Demasiados comentarios. Espera un momento."})
                return
            body = self.read_json()
            name = str(body.get("name") or "").strip()[:40]
            text = str(body.get("text") or "").strip()[:280]
            if len(name) < 2 or len(text) < 8:
                self.send_json(400, {"error": "Escribe tu nombre y el comentario."})
                return
            note = {
                "id": "cmt_" + secrets.token_hex(4),
                "name": name,
                "text": text,
                "at": now_iso(),
            }
            with LOCK:
                store = load_store()
                store.setdefault("comments", [])
                store["comments"].insert(0, note)
                store["comments"] = store["comments"][:80]
                save_store(store)
            self.send_json(201, {"ok": True, "comment": note})
            return

        if path == "/api/checkout" and method == "POST":
            self.checkout()
            return

        if path == "/api/checkout/quote" and method == "POST":
            self.web_checkout_quote()
            return

        if path == "/api/checkout/simulate" and method == "POST":
            self.simulate_payment()
            return

        if path == "/api/orders/status" and method == "GET":
            reference = (query.get("reference") or [""])[0]
            token = (query.get("token") or [""])[0]
            with LOCK:
                store = load_store()
            order = next((item for item in store["orders"] if item["reference"] == reference), None)
            if not order or not token or not secrets.compare_digest(order.get("publicToken", ""), token):
                self.send_json(404, {"error": "No encontramos ese pedido."})
                return
            self.send_json(200, {"order": public_order(order)})
            return

        if path == "/api/wompi/return" and method == "GET":
            self.wompi_return(query)
            return

        if path == "/api/wompi/events" and method == "POST":
            self.wompi_event()
            return

        if path == "/api/whatsapp/qr" and method == "GET":
            with LOCK:
                store = load_store()
                if not self.require_user(store):
                    return
            self.whatsapp_qr(query)
            return

        if path == "/api/whatsapp/session" and method == "GET":
            with LOCK:
                store = load_store()
                if not self.require_user(store):
                    return
            ensure_wa_bridge()
            session = bridge_status()
            self.send_json(200, {
                "ok": True,
                "sessionReady": bool(session.get("connected")),
                "sessionStatus": session.get("status") or "offline",
                "hasQr": bool(session.get("hasQr")),
                "qrAt": session.get("qrAt") or 0,
                "qrUrl": self.base_url() + "/api/whatsapp/qr?mode=session&t=" + str(int(time.time() * 1000)),
                "bridgeError": session.get("lastError") or "",
            })
            return

        if path == "/api/whatsapp/bridge/inbound" and method == "POST":
            self.whatsapp_bridge_inbound()
            return
        if path == "/api/whatsapp/bridge/delivery" and method == "POST":
            self.whatsapp_bridge_delivery()
            return

        if path.startswith("/api/whatsapp/shop/") and path.endswith("/cart") and method == "POST":
            self.whatsapp_shop_cart(path.split("/")[4])
            return

        if path.startswith("/api/whatsapp/shop/") and path.endswith("/confirm") and method == "POST":
            self.whatsapp_shop_confirm(path.split("/")[4])
            return

        if path.startswith("/api/whatsapp/shop/") and method == "GET" and path.count("/") == 4:
            self.whatsapp_shop_get(path.rsplit("/", 1)[-1])
            return

        if path == "/api/whatsapp/webhook" and method == "GET":
            self.whatsapp_webhook_verify(query)
            return

        if path == "/api/whatsapp/webhook" and method == "POST":
            self.whatsapp_webhook_event()
            return

        if path == "/api/admin/whatsapp" and method == "GET":
            self.whatsapp_admin_get(query)
            return

        if path == "/api/admin/whatsapp" and method == "POST":
            self.whatsapp_admin_save()
            return

        if path == "/api/admin/whatsapp/send" and method == "POST":
            self.whatsapp_admin_send()
            return

        if path == "/api/admin/whatsapp/logout" and method == "POST":
            self.whatsapp_admin_logout()
            return

        if path in ("/api/admin/whatsapp/conversation",
                    "/api/admin/whatsapp/message-media", "/api/admin/whatsapp/profile-photo") and method == "GET":
            self.whatsapp_workspace_get(path.rsplit("/", 1)[-1], query)
            return

        if path == "/api/admin/whatsapp/status-audience" and method == "GET":
            self.whatsapp_status_audience(query)
            return

        if path == "/api/admin/whatsapp/statuses" and method == "POST":
            self.whatsapp_publish_status()
            return

        if path == "/api/admin/notifications" and method == "GET":
            self.notifications_admin_get()
            return

        if path == "/api/admin/notifications" and method == "POST":
            self.notifications_admin_save()
            return

        if path == "/api/staff/push" and method in ("GET", "POST"):
            self.staff_push_settings(method)
            return

        if path == "/api/staff/quotes" and method == "GET":
            self.staff_quotes(query)
            return

        if path == "/api/auth/login" and method == "POST":
            self.login()
            return

        if path == "/api/auth/logout" and method == "POST":
            with LOCK:
                store = load_store()
                user, token = self.current_user(store)
                if token:
                    store["sessions"].pop(token, None)
                    key = hashlib.sha256(token.encode()).hexdigest()
                    subscriptions = store.get("staffPush", {})
                    for endpoint in [item for item, sub in subscriptions.items() if sub.get("session") == key]:
                        subscriptions.pop(endpoint, None)
                    save_store(store)
            self.send_json(200, {"ok": True}, {"Set-Cookie": self.session_cookie(clear=True)})
            return

        if path == "/api/auth/password" and method == "POST":
            self.change_password()
            return

        if path == "/api/me" and method == "GET":
            with LOCK:
                store = load_store()
                user, _token = self.current_user(store)
            if not user:
                self.send_json(200, {"user": None})
                return
            self.send_json(200, {"user": operations.public_user(user)})
            return

        if path == "/api/dashboard" and method == "GET":
            self.dashboard()
            return

        if path == "/api/analytics" and method == "GET":
            self.analytics()
            return

        if path == "/api/admin/website" and method in ("GET", "PUT"):
            if method == "PUT" and self.headers.get("Origin") and not self.allowed_origin():
                self.close_connection = True
                self.send_json(403, {"error": "Origen no autorizado."})
                return
            body = self.read_json() if method == "PUT" else None
            with LOCK:
                store = load_store()
                actor = self.require_user(store)
                if not actor:
                    return
                settings = website.published(store)
                if method == "PUT":
                    try:
                        settings = website.validate(body, settings)
                    except operations.OperationError as error:
                        self.send_json(error.status, {"error": str(error)})
                        return
                    store["website"] = settings
                    operations.audit(store, actor, "web.personalizar", str(settings["revision"]))
                    save_store(store)
            self.send_json(200, {"website": settings})
            return

        if path == "/api/admin/products" and method == "GET":
            with LOCK:
                store = load_store()
                if not self.require_user(store):
                    return
                products = store["products"]
                movements = store["movements"][-30:]
            self.send_json(200, {"products": products, "movements": list(reversed(movements))})
            return

        if path == "/api/admin/products" and method == "POST":
            self.create_product()
            return

        if path.startswith("/api/admin/products/") and method == "PUT":
            product_id = path.rsplit("/", 1)[-1]
            self.update_product(product_id)
            return

        if path.startswith("/api/admin/products/") and method == "DELETE":
            product_id = path.rsplit("/", 1)[-1]
            self.delete_product(product_id)
            return

        if path == "/api/admin/settings" and method == "GET":
            with LOCK:
                store = load_store()
                if not self.require_user(store):
                    return
            cfg = read_config()
            wompi = cfg.get("wompi") or {}
            company = cfg.get("company") or {}
            api = wa_cfg(cfg)
            self.send_json(200, {
                "whatsapp": company.get("whatsapp") or api["phone"] or "",
                "publicKey": wompi.get("publicKey") or "",
                "integritySecret": wompi.get("integritySecret") or "",
                "eventsSecret": wompi.get("eventsSecret") or "",
                "currency": wompi.get("currency") or "COP",
                "wompiReady": wompi_ready(cfg),
                "webhookUrl": self.base_url() + "/api/wompi/events",
                **({} if self.mobile_panel_request() else {
                    "whatsappReady": wa_ready(cfg),
                    "whatsappWebhook": self.base_url() + "/api/whatsapp/webhook",
                    "whatsappPhoneNumberId": api["phoneNumberId"],
                    "whatsappVerifyToken": api["verifyToken"],
                    "whatsappAutoReply": api["autoReply"],
                    "whatsappHasToken": bool(api["token"]),
                }),
            })
            return

        if path == "/api/admin/settings" and method == "POST":
            self.update_settings()
            return

        if path == "/api/leads" and method == "GET":
            with LOCK:
                store = load_store()
                if not self.require_user(store):
                    return
                leads = store["leads"]
            self.send_json(200, {"leads": leads})
            return

        if path.startswith("/api/leads/") and method == "PATCH":
            lead_id = path.rsplit("/", 1)[-1]
            self.update_lead(lead_id)
            return

        if path == "/api/orders" and method == "GET":
            with LOCK:
                store = load_store()
                if not self.require_user(store):
                    return
                orders = [
                    {key: value for key, value in order.items() if key != "publicToken"}
                    for order in store["orders"]
                ]
            self.send_json(200, {"orders": orders})
            return

        self.send_json(404, {"error": "Ruta no encontrada."})

    def field_operations(self, method, path, query):
        parts = path.removeprefix("/api/operations/").split("/")
        section = parts[0]
        record_id = parts[1] if len(parts) > 1 else None
        resource = parts[2] if len(parts) == 3 else ""
        try:
            body = {}
            if method in ("POST", "PATCH"):
                if self.headers.get("Origin") and not self.allowed_origin():
                    self.close_connection = True
                    raise operations.OperationError(403, "Origen no autorizado.")
                if self.headers.get_content_type() != "application/json":
                    self.close_connection = True
                    raise operations.OperationError(415, "Envía datos JSON.")
                try:
                    body = self.read_json()
                except (ValueError, UnicodeError):
                    raise operations.OperationError(400, "Los datos JSON no son válidos.") from None
                if not isinstance(body, dict):
                    raise operations.OperationError(400, "Envía un objeto con los datos.")
            if section == "receivables" and record_id and parts[2:] == ["reminder"] and method == "POST":
                self.send_collection_reminder(record_id)
                return
            with LOCK:
                store = load_store()
                roles = ("admin",) if section in ("users", "campaigns") else operations.ROLES
                actor = self.require_user(store, roles)
                if not actor:
                    return
                if len(parts) > 3 or (record_id == "") or (len(parts) == 3 and not resource):
                    raise operations.OperationError(404, "Ruta no encontrada.")
                status, payload = self.field_resource(store, actor, method, section, record_id, resource, query, body)
                if method in ("POST", "PATCH") and not payload.get("preview") and (section, record_id) not in (("campaigns", "media"), ("customers", "export")):
                    collection_changed = resource in ("orders", "deliveries", "payments", "schedule", "collection", "consignment")
                    if section == "routes":
                        action = body.get("action")
                        collection_changed = collection_changed or action == "registrar-valor-parada" or (
                            action == "marcar-parada" and ("delivery" in body or "payment" in body))
                        route = payload.get("route")
                        if route and (method == "POST" and not record_id or action in (
                                "aprobar", "observar", "reenviar", "iniciar", "finalizar")):
                            title = {"aprobar": "Ruta aprobada", "observar": "Ruta con observaciones",
                                     "iniciar": "Ruta iniciada", "finalizar": "Ruta finalizada"}.get(action, "Ruta por revisar")
                            wa_push_notification(store, "route", title, route.get("locality") or "Ruta comercial",
                                                 "#/panel/rutas/" + route["id"], {"advisorId": route.get("advisorId")})
                    elif section == "customers" and method == "POST" and not resource:
                        registered = {"registeredBy": actor["id"]}
                        if customer := payload.get("customer"):
                            wa_push_notification(store, "customer", "Nuevo cliente registrado", customer["name"],
                                                 "#/panel/clientes/" + customer["id"], registered)
                        elif record_id == "import" and payload["accepted"]:
                            count = payload["accepted"]
                            wa_push_notification(store, "customer", "Directorio de clientes actualizado",
                                                 f"Registros importados: {count}", "#/panel/clientes", registered)
                    if collection_changed:
                        receivables.plan_notices(store)
                    save_store(store)
                    if section == "campaigns":
                        _campaign_signal.set()
                    if collection_changed:
                        _collection_signal.set()
            self.send_json(status, payload)
        except operations.OperationError as error:
            self.send_json(error.status, {"error": str(error)})

    def send_collection_reminder(self, entry_id):
        day = receivables.local_now().date()
        today = day.isoformat()
        with LOCK:
            store = load_store()
            actor = self.require_user(store, operations.ROLES)
            if not actor:
                return
            entry = next((row for row in receivables.calendar_entries(store, actor, as_of=day)["dues"]
                          if row["id"] == entry_id), None)
            if not entry:
                raise operations.OperationError(404, "No hay un saldo pendiente para ese cobro.")
            phone = entry["reminderPhone"]
            if not phone:
                raise operations.OperationError(400, "El cliente necesita un número de WhatsApp válido en su ficha.")
            if any(state in receivables.DELIVERY_CLAIMED for state in (
                    entry["manualReminderState"], entry["automaticReminderStates"].get("whatsapp"))):
                raise operations.OperationError(409, "Ya se solicitó un recordatorio para este cobro hoy.")
            customer = operations.find(store["fieldCustomers"], entry["customerId"], "Cliente no encontrado.")
            message = receivables.manual_reminder_message(store, entry, customer, today)
            reminders = store.setdefault("collectionManualReminders", {})
            reminders[entry_id] = {"day": today, "state": "enviando", "by": actor["id"], "at": now_iso()}
            save_store(store)

        state = "incierto"
        error = "WhatsApp no confirmó el envío. Verifica el chat del cliente antes de volver a enviarlo."
        status = 502
        try:
            ensure_wa_bridge()
            account = collection_whatsapp_account()
            if not account:
                state, status = "fallido", 503
                error = "WhatsApp está desconectado. Vincula la cuenta desde el panel de Administración."
            else:
                send_linked_collection_message(account, phone, message)
                state, status = "enviado", 200
        except (OSError, ValueError):
            pass
        with LOCK:
            store = load_store()
            record = store["collectionManualReminders"][entry_id]
            if record["day"] == today:
                record.update(state=state, at=now_iso())
                save_store(store)
        self.send_json(status, {"ok": True} if state == "enviado" else {"error": error})

    def field_resource(self, store, actor, method, section, record_id, resource, query, body):
        if section == "campaigns" and record_id == "media" and not resource and method == "POST":
            return 200, campaign_media.upload_part(DATA.parent / "campaign-media", actor, body)
        if section == "campaigns" and record_id is None:
            ready = campaigns.readiness(wa_cfg())
            jobs = store.setdefault("campaigns", [])
            if method == "GET":
                locations = sorted({(site.get("department") or "", site["city"])
                                    for customer in store.get("fieldCustomers", [])
                                    if customer.get("allowWhatsAppCampaigns")
                                    for site in customer.get("sites", []) if site.get("city")})
                return 200, {"channels": ready, "locations": locations,
                             "campaigns": [campaigns.campaign_summary(job) for job in jobs[-40:][::-1]]}
            if method == "POST":
                return self.prepare_campaign(store, actor, body, jobs, ready)
        if section == "map-config" and method == "GET" and record_id is None:
            maps = read_config().get("googleMaps") or {}
            key = os.environ.get("VM_GOOGLE_MAPS_BROWSER_KEY") or maps.get("browserKey") or ""
            return 200, {"googleMapsBrowserKey": str(key).strip()}
        if section == "users" and not resource:
            if method == "GET" and record_id is None:
                return 200, {"users": [operations.public_user(user) for user in store["users"]]}
            if (method, bool(record_id)) in (("POST", False), ("PATCH", True)):
                user = operations.update_user(store, actor, record_id, body, hash_pw)
                return (201 if method == "POST" else 200), {"user": user}
        if section == "routes":
            routes = operations.owned(store.get("fieldRoutes", []), actor)
            if not record_id and method == "GET":
                sites = operations.customer_sites(store) if actor["role"] == "asesor" else []
                return 200, {"routes": [operations.route_summary(route) for route in routes], "sites": sites}
            if not record_id and method == "POST":
                if actor["role"] != "asesor":
                    raise operations.OperationError(403, "Solo un asesor puede proponer una ruta.")
                return 201, {"route": operations.create_route(store, actor, body)}
            if record_id:
                route = operations.find(routes, record_id, "Ruta no encontrada.")
                if method == "GET" and not resource:
                    return 200, {"route": operations.route_detail(route, store)}
                if method == "PATCH" and not resource:
                    return 200, {"route": operations.change_route(store, actor, route, body)}
                if method == "POST" and resource == "points":
                    return 200, operations.add_points(route, actor, body)
        if section == "customers":
            customers = store.get("fieldCustomers", [])
            if method == "GET" and record_id in ("template", "export") and not resource:
                rows = [row for row in customers if operations.can_review_customer_activity(row, actor)] if record_id == "export" else []
                return 200, {"file": client_workbook.export_customers(rows)}
            if method == "POST" and record_id == "export" and not resource:
                ids = body.get("ids")
                if not isinstance(ids, list) or not ids or any(not isinstance(item, str) or not re.fullmatch(r"[a-f0-9]{24}", item) for item in ids):
                    raise operations.OperationError(400, "Selecciona los clientes que quieres exportar.")
                permitted = {row["id"]: row for row in customers if operations.can_review_customer_activity(row, actor)}
                if any(item not in permitted for item in ids):
                    raise operations.OperationError(404, "Alguno de los clientes seleccionados no está disponible para exportar.")
                return 200, {"file": client_workbook.export_customers(permitted[item] for item in dict.fromkeys(ids))}
            if method == "POST" and record_id == "import" and not resource:
                return 200, client_workbook.import_customers(store, actor, body)
            if not record_id and method == "GET":
                search = (query.get("q") or [""])[0]
                kind = (query.get("type") or [""])[0]
                matches = operations.search_customers(customers, search, kind)
                suggestions = (query.get("suggest") or [""])[0] == "1"
                visible = matches[:12] if suggestions else matches
                return 200, {"customers": [operations.customer_view(row, actor) for row in visible],
                             **({"hasMore": len(matches) > len(visible)} if suggestions else {})}
            if not record_id and method == "POST":
                customer = operations.create_customer(store, actor, body)
                return 201, {"customer": operations.customer_view(customer, actor)}
            if record_id and method == "GET" and not resource:
                customer = operations.find(customers, record_id, "Cliente no encontrado.")
                orders = [operations.order_summary(row) for row in store.get("fieldOrders", []) if row["customerId"] == record_id
                          and operations.can_view_field_order(row, customer, actor)]
                for order in orders:
                    order.pop("items", None)
                view = operations.customer_view(customer, actor)
                can_review = operations.can_review_customer_activity(customer, actor)
                view["canEditEmail"] = can_review or not customer.get("email")
                if can_review:
                    view["collectionChannel"] = receivables.collection_channel(customer)
                return 200, {"customer": view, "orders": orders}
            if record_id and method == "PATCH" and resource == "email":
                customer = operations.find(customers, record_id, "Cliente no encontrado.")
                previous = customer.get("email") or ""
                if previous and not operations.can_review_customer_activity(customer, actor):
                    raise operations.OperationError(403, "Administración o quien registró al cliente puede corregir el correo.")
                email = operations.customer_email(body, required=True)
                if email == previous:
                    return 200, {"customer": operations.customer_view(customer, actor)}
                if body.get("previous", previous) != previous:
                    raise operations.OperationError(409, "El correo cambió. Actualiza la ficha antes de volver a guardar.")
                customer["email"] = email
                if email.casefold() != previous.casefold():
                    customer["allowEmailCampaigns"] = False
                    customer.pop("emailOptOutToken", None)
                operations.audit(store, actor, "cliente.actualizar-correo", record_id)
                return 200, {"customer": operations.customer_view(customer, actor)}
            if record_id and method == "PATCH" and resource == "permissions":
                customer = operations.find(customers, record_id, "Cliente no encontrado.")
                if not operations.can_review_customer_activity(customer, actor):
                    raise operations.OperationError(403, "Administración gestiona los permisos comerciales de este cliente.")
                operations.set_contact_permissions(customer, body)
                operations.audit(store, actor, "cliente.permisos-contacto", record_id)
                return 200, {"customer": operations.customer_view(customer, actor)}
            if record_id and method == "POST" and resource == "orders":
                if not operations.can_review(actor):
                    raise operations.OperationError(403, "Administración registra las ventas y sus fechas de pago.")
                customer = operations.find(customers, record_id, "Cliente no encontrado.")
                return 201, {"order": operations.record_order(store, actor, customer, body)}
            if record_id and method == "POST" and resource == "deliveries":
                customer = operations.find(customers, record_id, "Cliente no encontrado.")
                delivery = operations.record_delivery(store, actor, customer, body, receivables.local_now().date())
                return 201, {"order": delivery}
            if record_id and method == "PATCH" and resource == "collection":
                if not operations.can_review(actor):
                    raise operations.OperationError(403, "Administración configura los avisos de cobro.")
                customer = operations.find(customers, record_id, "Cliente no encontrado.")
                customer["collectionChannel"] = receivables.customer_channel(customer, body.get("channel"))
                operations.audit(store, actor, "cliente.avisos-cobro", record_id)
                return 200, {"customer": operations.customer_view(customer, actor)}
            if record_id and method == "POST" and resource == "sites":
                customer = operations.find(customers, record_id, "Cliente no encontrado.")
                site = operations.customer_site(body)
                if any((row["name"].casefold(), row["address"].casefold(), row["city"].casefold()) ==
                       (site["name"].casefold(), site["address"].casefold(), site["city"].casefold())
                       and (not row.get("department") or not site["department"]
                            or row["department"].casefold() == site["department"].casefold())
                       for row in customer["sites"]):
                    raise operations.OperationError(409, "Esa sede ya está registrada.")
                customer["sites"].append(site)
                operations.audit(store, actor, "cliente.agregar-sede", customer["id"])
                return 201, {"customer": operations.customer_view(customer, actor)}
        if section == "orders" and record_id and method == "POST" and resource in ("payments", "schedule", "consignment"):
            if resource == "schedule" and not operations.can_review(actor):
                raise operations.OperationError(403, "Administración confirma los pagos y acuerdos.")
            customer_ids = {row["id"] for row in store.get("fieldCustomers", [])}
            order = operations.find([row for row in store.get("fieldOrders", []) if row["customerId"] in customer_ids],
                                    record_id, "Pedido no encontrado.")
            if resource == "consignment":
                return 200, {"order": operations.update_consignment(store, actor, order, body)}
            if resource == "payments" and not operations.can_record_field_payment(order, actor):
                raise operations.OperationError(403, "Solo quien registró el saldo o Administración puede confirmar este pago.")
            order = (receivables.assign_date(store, actor, order, body) if resource == "schedule"
                     else operations.apply_field_payment(store, actor, order, body))
            return 201, {"order": order}
        if section == "receivables" and not resource:
            if method == "GET" and record_id == "notices":
                notices = receivables.visible_notices(store, actor)
                return 200, {"notifications": notices, "unread": sum(not note["read"] for note in notices)}
            if method == "GET" and record_id is None:
                gmail = gmail_oauth.sender(DATA.parent)
                entries = receivables.calendar_entries(store, actor, sender=gmail[0] if gmail else None)
                email_settings = {**gmail_oauth.status(DATA.parent), "redirect": wa_site_url() + gmail_oauth.CALLBACK}
                return 200, {**entries, "notifications": receivables.visible_notices(store, actor, entries),
                             **({"googleMail": email_settings} if operations.can_review(actor) else {}),
                             "calendarUrl": self.collection_calendar_url(actor) if operations.can_review(actor) else ""}
            if method == "POST" and record_id == "calendar":
                if not operations.can_review(actor):
                    raise operations.OperationError(403, "El calendario externo se configura desde Administración.")
                if body.get("enabled") is True:
                    actor.setdefault("collectionCalendarToken", secrets.token_urlsafe(24))
                elif body.get("enabled") is False:
                    actor.pop("collectionCalendarToken", None)
                else:
                    raise operations.OperationError(400, "Indica si quieres habilitar el calendario.")
                return 200, {"calendarUrl": self.collection_calendar_url(actor)}
        raise operations.OperationError(404, "Ruta no encontrada.")

    def google_mail_settings(self, path):
        if self.headers.get("Origin") and not self.allowed_origin():
            self.close_connection = True
            self.send_json(403, {"error": "Origen no autorizado."})
            return
        try:
            body = self.read_json()
        except ValueError:
            self.send_json(400, {"error": "El archivo de Google debe ser un JSON válido."})
            return
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            redirect = wa_site_url() + gmail_oauth.CALLBACK
            try:
                if path == "/api/admin/collection-email":
                    if not isinstance(body, dict):
                        raise ValueError("Selecciona el archivo de Google y escribe el correo.")
                    gmail_oauth.configure(DATA.parent, body.get("credentials"), body.get("email"), redirect)
                    self.send_json(200, gmail_oauth.status(DATA.parent))
                    return
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
                return
            config = gmail_oauth.load(DATA.parent)
            if not config:
                self.send_json(409, {"error": "Primero guarda el archivo de configuración de Google."})
                return
            state = secrets.token_urlsafe(32)
            verifier = secrets.token_urlsafe(48)
            store["sessions"][self.request_token()]["googleMail"] = {
                "state": state, "verifier": verifier, "version": config["version"], "expires": time.time() + 600,
            }
            save_store(store)
        self.send_json(200, {"url": gmail_oauth.authorize(config, redirect, state, verifier)})

    def google_mail_callback(self, query):
        result = "sesion"
        state = (query.get("state") or [""])[0]
        code = (query.get("code") or [""])[0]
        pending = None
        if re.fullmatch(r"[A-Za-z0-9_-]{43}", state):
            with LOCK:
                store = load_store()
                actor, token = self.current_user(store)
                session = store["sessions"][token] if actor and actor["role"] == "admin" else {}
                request = session.get("googleMail") or {}
                if secrets.compare_digest(state, request.get("state", "")):
                    session.pop("googleMail")
                    save_store(store)
                    if request["expires"] >= time.time():
                        pending = request
        if pending:
            result = "permiso"
            config = gmail_oauth.load(DATA.parent)
            if code and not query.get("error") and config.get("version") == pending["version"]:
                try:
                    refresh = gmail_oauth.exchange(config, code, wa_site_url() + gmail_oauth.CALLBACK, pending["verifier"])
                except gmail_oauth.WrongAccount:
                    result = "cuenta"
                except (OSError, ValueError, KeyError):
                    result = "error"
                else:
                    result = "sesion"
                    with LOCK:
                        actor, _ = self.current_user(load_store())
                        if actor and actor["role"] == "admin" and gmail_oauth.connect(DATA.parent, pending["version"], refresh):
                            _collection_signal.set()
                            result = "conectado"
        self.send_response(303)
        self.send_header("Location", "/#/panel/cobros?correo=" + result)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def collection_calendar_url(self, actor):
        token = actor.get("collectionCalendarToken")
        return self.base_url() + "/api/collection-calendar.ics?token=" + token if token else ""

    def serve_collection_calendar(self, query):
        token = (query.get("token") or [""])[0]
        if not re.fullmatch(r"[A-Za-z0-9_-]{32}", token):
            self.send_json(404, {"error": "Calendario no disponible."})
            return
        with LOCK:
            store = load_store()
            actor = next((user for user in store["users"] if user.get("active", True) and user.get("role") == "admin"
                          and secrets.compare_digest(token, user.get("collectionCalendarToken", ""))), None)
            entries = receivables.calendar_entries(store, actor) if actor else None
        if entries is None:
            self.send_json(404, {"error": "Calendario no disponible."})
            return
        self.send_bytes(200, receivables.calendar_feed(entries, receivables.local_now()),
                        "text/calendar; charset=utf-8", {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})

    def prepare_campaign(self, store, actor, body, jobs, ready):
        if body.get("channel") == "whatsapp" and self.mobile_panel_request():
            raise operations.OperationError(403, "Las campañas de WhatsApp se gestionan desde un computador.")
        request_id = body.get("requestId")
        prior = next((job for job in jobs if job["id"] == request_id and job["createdBy"] == actor["id"]), None)
        if prior:
            return 200, {"campaign": campaigns.campaign_summary(prior)}
        attachments = campaign_media.resolve_media(DATA.parent / "campaign-media", actor, body.get("mediaIds", []))
        draft = campaigns.campaign_input(body, attachments)
        customers = store.get("fieldCustomers", [])
        if draft.get("transport") == "session":
            workspace = linked_workspace()
            draft["account"] = workspace.get("account", "")
            audience = campaigns.linked_audience(customers, draft, workspace.get("contacts", []),
                                                 store.get("whatsappCampaignOptOut", {}))
            available = bool(draft["account"])
        else:
            audience = campaigns.campaign_audience(customers, draft)
            available = ready[draft["channel"]]
        fingerprint = campaigns.fingerprint(draft, audience)
        if body.get("preview") is not False:
            return 200, {"preview": True, "total": len(audience), "fingerprint": fingerprint,
                         "ready": available, "attachments": len(attachments),
                         "recipients": [{"name": row["name"], "address": row["address"]} for row in audience[:30]]
                         if draft.get("transport") == "session" else [],
                         "messagesPerRecipient": campaigns.messages_per_recipient(draft)}
        if not available:
            raise operations.OperationError(409, "Conecta el canal antes de enviar la campaña.")
        if not audience or fingerprint != body.get("fingerprint"):
            raise operations.OperationError(409, "Revisa de nuevo la campaña y su lista de destinatarios.")
        if not isinstance(request_id, str) or not re.fullmatch(r"[a-f0-9-]{36}", request_id) or any(job["id"] == request_id for job in jobs):
            raise operations.OperationError(400, "La campaña necesita un identificador nuevo.")
        job = campaigns.make_job(draft, audience, request_id, actor)
        if draft["channel"] == "email":
            site = os.environ.get("VM_CAMPAIGN_PUBLIC_URL") or self.base_url()
            if not re.fullmatch(r"https://[a-zA-Z0-9.-]+(?::\d+)?/?", site):
                raise operations.OperationError(409, "Configura el sitio público HTTPS para las bajas de correo.")
            job["publicUrl"] = site.rstrip("/")
        jobs.append(job)
        return 201, {"campaign": campaigns.campaign_summary(job)}

    def campaign_unsubscribe(self, method, query):
        token = (query.get("token") or [""])[0]
        if not re.fullmatch(r"[A-Za-z0-9_-]{32}", token):
            self.send_json(404, {"error": "Enlace inválido."})
            return
        with LOCK:
            store = load_store()
            customer = next((row for row in store.get("fieldCustomers", []) if row.get("emailOptOutToken") == token), None)
            if not customer:
                self.send_json(404, {"error": "Enlace inválido."})
                return
            if method == "POST":
                customer["allowEmailCampaigns"] = False
                save_store(store)
        content = ("<p>La suscripción al correo comercial quedó cancelada.</p>" if method == "POST" else
                   '<form method="post"><button type="submit">Confirmar baja de correo</button></form>')
        self.send_bytes(200, ("<!doctype html><meta charset=utf-8><title>Correo Vinicius Molding</title>"
                              "<h1>Preferencias de correo</h1>" + content).encode("utf-8"),
                        "text/html; charset=utf-8", {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})

    def login(self):
        ip = _client_ip(self)
        if rate_limited(_LOGIN_FAILS, ip, 8, 900, record=False):
            self.send_json(429, {"error": "Demasiados intentos. Espera unos minutos."})
            return
        body = self.read_json()
        username = str(body.get("username") or "").strip()
        password = str(body.get("password") or "")
        with LOCK:
            store = load_store()
            user = next((item for item in store["users"] if item["username"].casefold() == username.casefold()
                         and item.get("active", True) and item.get("role") in operations.ROLES), None)
            dummy_salt = "00" * 16
            digest = hash_pw(password or " ", user["salt"] if user else dummy_salt)
            valid = bool(user) and hmac_compare(digest, user["passwordHash"])
            if not valid:
                rate_limited(_LOGIN_FAILS, ip, 8, 900, record=True)
                self.send_json(401, {"error": "Usuario o clave incorrectos."})
                return
            token = secrets.token_urlsafe(32)
            store["sessions"][token] = {
                "userId": user["id"],
                "exp": (datetime.now() + timedelta(hours=14)).replace(microsecond=0).isoformat(),
            }
            alive = {}
            current = now_iso()
            for key, session in store["sessions"].items():
                if session.get("exp", "") >= current:
                    alive[key] = session
            store["sessions"] = alive
            save_store(store)
            user_out = operations.public_user(user)
        with _LIMIT_LOCK:
            _LOGIN_FAILS.pop(ip, None)
        self.send_json(200, {"ok": True, "user": user_out}, {"Set-Cookie": self.session_cookie(token)})

    def change_password(self):
        body = self.read_json()
        current = str(body.get("current") or "")
        nxt = str(body.get("next") or "")
        if not 10 <= len(nxt) <= 128:
            self.send_json(400, {"error": "La clave nueva debe tener entre 10 y 128 caracteres."})
            return
        with LOCK:
            store = load_store()
            user, token = self.current_user(store)
            if not user:
                self.send_json(401, {"error": "Inicia sesión."})
                return
            if not hmac_compare(hash_pw(current, user["salt"]), user["passwordHash"]):
                self.send_json(400, {"error": "La clave actual no coincide."})
                return
            salt = secrets.token_hex(16)
            user["salt"] = salt
            user["passwordHash"] = hash_pw(nxt, salt)
            operations.revoke_sessions(store, user["id"], keep=token)
            save_store(store)
        self.send_json(200, {"ok": True})

    def update_settings(self):
        body = self.read_json()
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            if "whatsapp" in body and self.mobile_panel_request():
                self.send_json(403, {"error": "Configura WhatsApp desde un computador."})
                return
            cfg = read_config()
            company = cfg.setdefault("company", {})
            wompi = cfg.setdefault("wompi", {})
            if "whatsapp" in body:
                company["whatsapp"] = "".join(ch for ch in str(body.get("whatsapp") or "") if ch.isdigit())[:15]
            if "publicKey" in body:
                wompi["publicKey"] = str(body.get("publicKey") or "").strip()[:160]
            if "integritySecret" in body:
                wompi["integritySecret"] = str(body.get("integritySecret") or "").strip()[:160]
            if "eventsSecret" in body:
                wompi["eventsSecret"] = str(body.get("eventsSecret") or "").strip()[:160]
            if not wompi.get("currency"):
                wompi["currency"] = "COP"
            write_config(cfg)
        self.send_json(200, {"ok": True, "wompiReady": wompi_ready(cfg)})

    def whatsapp_qr(self, query):
        ensure_wa_bridge()
        mode = (query.get("mode") or [""])[0].strip().lower()
        if mode != "link":
            for _ in range(20):
                png = bridge_qr_png()
                if png:
                    self.send_bytes(200, png, "image/png", {"Cache-Control": "no-store"})
                    return
                status = bridge_status()
                if status.get("connected"):
                    self.send_json(409, {"error": "Ya está vinculado.", "connected": True})
                    return
                time.sleep(0.35)
            if mode == "session":
                self.send_json(404, {"error": "Esperando QR de vinculación.", "status": bridge_status().get("status")})
                return
        phone = (query.get("phone") or [""])[0]
        cfg = wa_cfg()
        digits = "".join(ch for ch in str(phone or cfg["phone"]) if ch.isdigit()) or cfg["phone"]
        png = wa_qr_png(digits)
        if not png:
            self.send_json(500, {"error": "No se pudo generar el QR."})
            return
        self.send_bytes(200, png, "image/png", {"Cache-Control": "no-store"})

    def whatsapp_shop_get(self, token):
        token = str(token or "").strip()
        with LOCK:
            store = load_store()
            shop = (store.get("whatsappShops") or {}).get(token)
            if not shop:
                self.send_json(404, {"error": "Este catálogo ya no está disponible. Pide “catálogo” otra vez por WhatsApp."})
                return
            cart = shop.get("cart") or []
            if shop.get("status") != "confirmed":
                chat = store.get("whatsappChats", {}).get(shop["phone"], {})
                cart = chat.get("cart", cart)
            products = [
                {
                    "id": item.get("id"),
                    "name": item.get("name"),
                    "sku": item.get("sku"),
                    "size": item.get("size"),
                    "price": item.get("price"),
                    "image": item.get("image"),
                    "summary": item.get("summary"),
                    "accent": item.get("accent"),
                    "category": item.get("category"),
                    "line": item.get("line"),
                    "stock": item.get("stock"),
                }
                for item in (store.get("products") or [])
                if item.get("active", True)
            ]
        self.send_json(200, {
            "ok": True,
            "token": token,
            "status": shop.get("status") or "open",
            "name": shop.get("name") or "",
            "cart": cart,
            "cartRevision": wa_cart_signature(cart),
            "chatPhone": wa_cfg()["phone"],
            "products": products,
            "city": "Cali, Valle del Cauca",
        })

    def whatsapp_shop_cart(self, token):
        token = str(token or "").strip()
        body = self.read_json()
        if body.get("productId"):
            self.whatsapp_catalog_add(token, body)
            return
        cart = wa_cart_clone(body.get("cart") or [])
        with LOCK:
            store = load_store()
            shops = store.setdefault("whatsappShops", {})
            shop = shops.get(token)
            if not shop:
                self.send_json(404, {"error": "Catálogo no encontrado."})
                return
            if shop.get("status") == "confirmed":
                self.send_json(409, {"error": "Esta cotización ya fue enviada al WhatsApp."})
                return
            catalog = {item.get("id"): item for item in (store.get("products") or [])}
            rebuilt = []
            for row in cart:
                product = catalog.get(row.get("id"))
                if not product:
                    continue
                qty = max(1, min(99, int(row.get("qty") or 1)))
                rebuilt.append({
                    "id": product.get("id"),
                    "name": product.get("name") or "",
                    "sku": product.get("sku") or "",
                    "size": product.get("size") or "",
                    "price": int(product.get("price") or 0),
                    "qty": qty,
                })
            shop["cart"] = rebuilt
            shop["updatedAt"] = now_iso()
            phone = shop.get("phone") or ""
            chats = store.setdefault("whatsappChats", {})
            if phone and phone in chats:
                chats[phone]["cart"] = rebuilt
                chats[phone]["updatedAt"] = now_iso()
            save_store(store)
        self.send_json(200, {"ok": True, "cart": rebuilt, "total": wa_cart_total(rebuilt)})

    def whatsapp_catalog_add(self, token, body):
        request_id = body.get("requestId")
        amount = body.get("qty")
        if not isinstance(request_id, str) or not re.fullmatch(r"[a-f0-9-]{36}", request_id) or type(amount) is not int or not 1 <= amount <= 99:
            self.send_json(400, {"error": "Revisa la cantidad que quieres agregar."})
            return
        with LOCK:
            store = load_store()
            shop = store.get("whatsappShops", {}).get(token)
            if not shop or shop.get("status") != "open":
                self.send_json(404, {"error": "Pide un enlace de catálogo nuevo en WhatsApp."})
                return
            chat = store.get("whatsappChats", {}).get(shop.get("phone"))
            if not chat:
                self.send_json(404, {"error": "Pide un enlace de catálogo nuevo en WhatsApp."})
                return
            requests = shop.setdefault("catalogAdds", [])
            if request_id not in requests:
                product = next((item for item in store.get("products", []) if item["id"] == body["productId"]
                                and item.get("active", True) and item.get("price", 0) > 0), None)
                cart = chat.get("cart") or []
                existing = next((row["qty"] for row in cart if row["id"] == body["productId"]), 0)
                if not product or existing + amount > min(product.get("stock") or 0, 99):
                    self.send_json(409, {"error": "La cantidad solicitada supera la disponibilidad del producto."})
                    return
                chat["cart"] = shop["cart"] = wa_cart_add(cart, product, amount)
                chat["updatedAt"] = shop["updatedAt"] = now_iso()
                shop["catalogAdds"] = (requests + [request_id])[-120:]
                save_store(store)
            message = "Revisar carrito"
            number = wa_cfg()["phone"]
            url = "https://wa.me/" + number + "?" + urllib.parse.urlencode({"text": message})
        self.send_json(200, {"ok": True, "chatUrl": url})

    def whatsapp_shop_confirm(self, token):
        token = str(token or "").strip()
        body = self.read_json()
        cart_in = body.get("cart")
        deliver = None
        with LOCK:
            store = load_store()
            shops = store.setdefault("whatsappShops", {})
            shop = shops.get(token)
            if not shop:
                self.send_json(404, {"error": "Catálogo no encontrado."})
                return
            if shop.get("status") == "confirmed" and shop.get("quoteRef"):
                self.send_json(200, {
                    "ok": True,
                    "already": True,
                    "quoteRef": shop.get("quoteRef"),
                    "message": "La cotización ya fue enviada a tu WhatsApp.",
                })
                return
            catalog = {item.get("id"): item for item in (store.get("products") or [])}
            source = cart_in if cart_in is not None else shop.get("cart") or []
            if body.get("review"):
                source = store.get("whatsappChats", {}).get(shop["phone"], {}).get("cart", [])
                if body.get("cartRevision") != wa_cart_signature(source):
                    self.send_json(409, {"error": "El carrito cambió. Recarga esta página antes de confirmar."})
                    return
            cart = []
            for row in source:
                product = catalog.get((row or {}).get("id"))
                if not product:
                    continue
                qty = max(1, min(99, int((row or {}).get("qty") or 1)))
                cart.append({
                    "id": product.get("id"),
                    "name": product.get("name") or "",
                    "sku": product.get("sku") or "",
                    "size": product.get("size") or "",
                    "price": int(product.get("price") or 0),
                    "qty": qty,
                })
            if not cart:
                self.send_json(400, {"error": "Agrega al menos un producto al carrito."})
                return
            pdf, ref = wa_quote_pdf(cart, customer_name=shop.get("name") or "", customer_phone=shop.get("phone") or "")
            shop["cart"] = cart
            shop["status"] = "confirmed"
            shop["quoteRef"] = ref
            shop["updatedAt"] = now_iso()
            phone = shop.get("phone") or ""
            chats = store.setdefault("whatsappChats", {})
            chat = chats.setdefault(phone, {
                "id": phone,
                "name": shop.get("name") or phone,
                "phone": phone,
                "jid": shop.get("jid") or "",
                "messages": [],
                "updatedAt": now_iso(),
            })
            jid = (shop.get("jid") or chat.get("jid") or "").strip()
            if not jid and phone:
                digits = "".join(ch for ch in str(phone) if ch.isdigit())
                if len(digits) >= 14:
                    jid = digits + "@lid"
                elif digits:
                    jid = digits + "@s.whatsapp.net"
            shop["jid"] = jid
            chat["cart"] = cart
            chat["lastQuoteRef"] = ref
            chat["jid"] = jid
            text = "Cotización %s\n%s\n\n%s" % (ref, wa_cart_text(cart, final=True), WA_QUOTE_NEXT)
            chat["messages"].append({
                "id": "b_" + secrets.token_hex(6),
                "from": "out",
                "text": text,
                "at": now_iso(),
                "bot": True,
                "hasFile": True,
            })
            chat["updatedAt"] = now_iso()
            chat["messages"] = chat["messages"][-80:]
            wa_record_quote(store, chat, ref, source="shop")
            save_store(store)
            deliver = {
                "phone": phone,
                "jid": jid,
                "text": text,
                "media": [{
                    "type": "document",
                    "path": str(pdf),
                    "filename": "Cotizacion-%s.pdf" % ref,
                    "caption": "Cotización Vinicius Molding · %s" % ref,
                    "mimetype": "application/pdf",
                }],
                "quoteRef": ref,
                "total": wa_cart_total(cart),
            }
        try:
            wa_bridge_deliver(deliver["phone"], deliver["jid"], deliver["text"], deliver["media"])
        except Exception as exc:
            self.send_json(502, {
                "error": "Se guardó la cotización, pero no se pudo empujar al WhatsApp.",
                "detail": str(exc),
                "quoteRef": deliver["quoteRef"],
            })
            return
        self.send_json(200, {
            "ok": True,
            "quoteRef": deliver["quoteRef"],
            "total": deliver["total"],
            "message": "Listo. Revisá tu WhatsApp: ya te llegó la cotización.",
        })

    def allow_bridge(self):
        expected = os.environ.get("VM_BRIDGE_SECRET") or ""
        given = self.headers.get("X-VM-Bridge-Secret") or ""
        peer = self.client_address[0] if self.client_address else ""
        if expected:
            if not given or not hmac_compare(given, expected):
                self.send_json(403, {"error": "No autorizado."})
                return False
        elif peer not in ("127.0.0.1", "::1") or self.headers.get("X-Forwarded-For"):
            self.send_json(403, {"error": "Solo local."})
            return False
        return True

    def whatsapp_bridge_delivery(self):
        if not self.allow_bridge():
            return
        body = self.read_json()
        state = body.get("state")
        wa_id = str(body.get("messageId") or "")[:80]
        account = str(body.get("account") or "")
        ranks = {"pending": 1, "failed": 1, "sent": 2, "delivered": 3, "read": 4}
        if not wa_id or state not in ranks:
            self.send_json(400, {"error": "Falta un estado del mensaje."})
            return
        with LOCK:
            store = load_store()
            if store.get("whatsappHistoryOwner") == account:
                chats = store.get("whatsappChats", {})
                candidate = chats.get(body.get("phone")) if body.get("replyId") else None
                rows = [candidate] if candidate else chats.values()
                for chat in rows:
                    message = next((row for row in chat.get("messages", []) if row.get("bot") and
                                    (row.get("waMessageId") == wa_id or (body.get("replyId") and row["id"] == body["replyId"]))), None)
                    if message:
                        current = message.get("delivery")
                        if ranks[state] >= ranks.get(current, 0) or (state == "failed" and current == "sent"):
                            message.update(waMessageId=wa_id, delivery=state)
                            store["whatsappHistoryRevision"] = int(store.get("whatsappHistoryRevision", 0)) + 1
                            save_store(store)
                        break
        self.send_json(200, {"ok": True})

    def web_checkout_quote(self):
        if self.headers.get("Origin") and not self.allowed_origin():
            self.send_json(403, {"error": "Origen no autorizado."})
            return
        if rate_limited(_PUBLIC_HITS, "web-quote:" + _client_ip(self), 24, 3600):
            self.send_json(429, {"error": "Espera un momento antes de solicitar otra cotización."})
            return
        try:
            body = self.read_json()
            if not isinstance(body, dict):
                raise operations.OperationError(400, "Revisa los datos de la cotización.")
            request_id = operations.text(body, "requestId", 36, required=True)
            if not re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", request_id):
                raise operations.OperationError(400, "Vuelve a intentar crear la cotización desde el carrito.")
            name = " ".join(operations.text(body, "name", 80, required=True).split())
            city = " ".join(operations.text(body, "city", 80, required=True).split())
            rows = body.get("cart")
            fingerprint = hashlib.sha256(json.dumps([name, city, rows], sort_keys=True).encode()).hexdigest()
            with LOCK:
                store = load_store()
                now = time.time()
                drafts = store.setdefault("webQuoteDrafts", {})
                draft = drafts.get(request_id)
                if draft and now - draft["created"] <= WA_WEB_QUOTE_LIFETIME:
                    if draft["fingerprint"] != fingerprint:
                        raise operations.OperationError(409, "El carrito cambió. Vuelve a preparar la cotización.")
                else:
                    cart = wa_web_quote_cart(store.get("products", []), rows)
                    draft = {"id": "VM-WEB-" + secrets.token_hex(8).upper(), "name": name, "city": city, "cart": cart,
                             "at": now_iso(), "created": now, "fingerprint": fingerprint}
                    recent = [(key, row) for key, row in drafts.items() if key != request_id
                              and now - row["created"] <= WA_WEB_QUOTE_LIFETIME][-499:]
                    store["webQuoteDrafts"] = {**dict(recent), request_id: draft}
                    save_store(store)
            cart = draft["cart"]
            items = [f"{row['qty']} × {row['name']} ({row['sku']})" for row in cart[:8]]
            if len(cart) > 8:
                items.append(f"Y {len(cart) - 8} productos más en la cotización.")
            text = "\n".join([f"Hola, preparé esta cotización en la página de Vinicius Molding: {draft['id']}.",
                              f"Nombre: {name}", f"Ciudad: {city}", "", *items, "",
                              f"Total de productos: {wa_money(wa_cart_total(cart))} COP.", "¿Me pueden confirmar el envío?"])
            self.send_json(200, {"quoteRef": draft["id"], "chatUrl": wa_send_link(wa_cfg()["phone"], text)},
                           {"Cache-Control": "no-store"})
        except operations.OperationError as exc:
            self.send_json(exc.status, {"error": str(exc)})
        except (ValueError, UnicodeError):
            self.send_json(400, {"error": "Revisa los datos de la cotización."})

    def whatsapp_bridge_inbound(self):
        if not self.allow_bridge():
            return
        body = self.read_json()
        phone = "".join(ch for ch in str(body.get("phone") or "") if ch.isdigit())
        jid = str(body.get("jid") or "").strip()
        account = str(body.get("account") or "")
        text = str(body.get("text") or "").strip()
        name = str(body.get("name") or phone).strip() or phone
        if not phone or not text:
            self.send_json(400, {"error": "Falta teléfono o texto."})
            return
        reply = ""
        media = []
        actions = []
        model_facts = None
        bot_id = "b_" + secrets.token_hex(6)
        with LOCK:
            store = load_store()
            if re.fullmatch(r"\d+@(s\.whatsapp\.net|lid)", account):
                wa_use_linked_history(store, account)
            cfg = read_config()
            api = wa_cfg(cfg)
            chats = store.setdefault("whatsappChats", {})
            chat = chats.setdefault(phone, {
                "id": phone,
                "name": name,
                "phone": phone,
                "jid": jid,
                "messages": [],
                "updatedAt": now_iso(),
            })
            if wa_human_name(name):
                chat["name"] = name
            if jid:
                chat["jid"] = jid
            elif not chat.get("jid") and len(phone) >= 14:
                chat["jid"] = phone + "@lid"
            if phone and phone != chat.get("phone"):
                chat["phone"] = phone
            inbound_id = str(body.get("messageId") or ("m_" + secrets.token_hex(6)))
            if any(message["id"] == inbound_id for message in chat["messages"]):
                self.send_json(200, {"ok": True, "reply": "", "media": []})
                return
            unsubscribe = wa_marketing_optout(wa_norm(text))
            if unsubscribe:
                wa_revoke_campaign_consent(store, phone)
                if jid:
                    store.setdefault("whatsappCampaignOptOut", {})[jid] = True
            chat["messages"].append({
                "id": inbound_id,
                "from": "in",
                "text": text,
                "at": now_iso(),
            })
            is_new_chat = len(chat.get("messages") or []) <= 1
            if is_new_chat:
                wa_push_notification(
                    store,
                    "chat",
                    "Chat nuevo",
                    "%s escribió: %s" % (chat.get("name") or phone, text[:120]),
                    "#/panel/whatsapp",
                    {"phone": phone},
                )
            chat_auto = chat.get("autoReply", True)
            web_reply = None if unsubscribe else wa_web_quote_handoff(store, chat, text)
            if web_reply is not None:
                reply = web_reply if api["autoReply"] and chat_auto else ""
                if reply:
                    chat["messages"].append({"id": bot_id, "from": "out", "text": reply, "at": now_iso(),
                                             "bot": True, "delivery": "pending"})
            elif unsubscribe or (wa_requests_advisor(text) and not chat.get("needsAdvisor")) or (api["autoReply"] and chat_auto):
                answer = wa_bot_answer(
                    text,
                    store.get("products") or [],
                    phone,
                    chat.get("lastProductId"),
                    chat.get("cart") or [],
                    chat.get("name") or name,
                    chat.get("lastVariantFamily"),
                    wa_previous_advice_topic(chat),
                    chat.get("lastAdviceProducts", ()),
                    whatsapp_advice.shop_facts(cfg, wa_site_url(), api["phone"]),
                )
                reply = answer.get("reply") or ""
                media = answer.get("media") or []
                actions = answer.get("actions") or []
                model_facts = answer.get("modelFacts")
                wa_remember_bot_selection(chat, answer)
                if "cart" in answer:
                    chat["cart"] = answer.get("cart") or []
                if answer.get("openShop"):
                    token, shop_url = wa_open_shop(store, phone, chat.get("jid") or jid, chat.get("name") or name)
                    chat["shopToken"] = token
                    reply = (reply + "\n" + shop_url).strip()
                    wa_push_notification(
                        store,
                        "shop",
                        "Catálogo abierto",
                        "%s abrió la tienda WhatsApp" % (chat.get("name") or phone),
                        "#/panel/whatsapp",
                        {"phone": phone, "token": token},
                    )
                if answer.get("quoteRef"):
                    wa_record_quote(store, chat, answer["quoteRef"])
                elif answer.get("needsAdvisor") or answer.get("pauseBot"):
                    chat["autoReply"] = False
                    chat["needsAdvisor"] = True
                    wa_push_notification(
                        store,
                        "advisor",
                        "Pide hablar con un asesor",
                        "%s quiere atención humana" % (chat.get("name") or phone),
                        "#/panel/whatsapp",
                        {"phone": phone},
                    )
                chat["messages"].append({
                    "id": bot_id,
                    "from": "out",
                    "text": reply,
                    "at": now_iso(),
                    "bot": True,
                    "delivery": "pending",
                    "hasFile": bool(media),
                })
            elif not api["autoReply"] or not chat_auto:
                wa_push_notification(
                    store,
                    "advisor",
                    "Bot en pausa · responde tú",
                    "%s escribió: %s" % (chat.get("name") or phone, text[:100]),
                    "#/panel/whatsapp",
                    {"phone": phone},
                )
            chat["updatedAt"] = now_iso()
            chat["messages"] = chat["messages"][-80:]
            fallback = ""
            if len(actions) == 3:
                token, _ = wa_open_shop(store, phone, chat.get("jid") or jid, chat.get("name") or name)
                fallback = wa_site_url() + "/#/tienda/" + token + "?revisar=1"
            elif actions:
                fallback = "Hablar con un asesor: https://wa.me/" + wa_cfg(cfg)["phone"] + "?text=Asesor"
            save_store(store)
        if model_facts:
            reply = wa_model_reply(phone, bot_id, text, model_facts, reply)
        self.send_json(200, {"ok": True, "reply": reply, "replyId": bot_id if reply else "", "media": media,
                             "actions": actions, "fallback": fallback})

    def whatsapp_webhook_verify(self, query):
        mode = (query.get("hub.mode") or [""])[0]
        token = (query.get("hub.verify_token") or [""])[0]
        challenge = (query.get("hub.challenge") or [""])[0]
        expected = wa_cfg()["verifyToken"]
        if mode == "subscribe" and token and secrets.compare_digest(token, expected):
            body = challenge.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_json(403, {"error": "Verify token inválido."})

    def whatsapp_webhook_event(self):
        cfg = read_config()
        secret = os.environ.get("VM_META_APP_SECRET") or (cfg.get("whatsappApi") or {}).get("appSecret")
        if not secret:
            self.send_json(503, {"error": "Falta configurar el secreto de la aplicación de Meta."})
            return
        try:
            body = self.read_json(secret)
        except PermissionError:
            self.send_json(403, {"error": "Firma de Meta inválida."})
            return
        api = wa_cfg(cfg)
        replies = []
        with LOCK:
            store = load_store()
            chats = store.setdefault("whatsappChats", {})
            for entry in body.get("entry") or []:
                for change in entry.get("changes") or []:
                    value = change.get("value") or {}
                    for msg in value.get("messages") or []:
                        sender = str(msg.get("from") or "")
                        interactive = (msg.get("interactive") or {}).get("button_reply") or {}
                        text = (interactive.get("id") or (msg.get("text") or {}).get("body") or "").strip()
                        if not sender or not text:
                            continue
                        chat = chats.setdefault(sender, {
                            "id": sender,
                            "name": sender,
                            "phone": sender,
                            "messages": [],
                            "updatedAt": now_iso(),
                        })
                        contacts = {c.get("wa_id"): c for c in (value.get("contacts") or [])}
                        profile = ((contacts.get(sender) or {}).get("profile") or {}).get("name")
                        if profile:
                            chat["name"] = profile
                        inbound_id = msg.get("id") or ("m_" + secrets.token_hex(6))
                        if any(row["id"] == inbound_id for row in chat["messages"]):
                            continue
                        unsubscribe = wa_marketing_optout(wa_norm(text))
                        if unsubscribe:
                            wa_revoke_campaign_consent(store, sender)
                        chat["messages"].append({
                            "id": inbound_id,
                            "from": "in",
                            "text": text,
                            "at": now_iso(),
                        })
                        chat["updatedAt"] = now_iso()
                        chat["messages"] = chat["messages"][-80:]
                        chat_auto = chat.get("autoReply", True)
                        web_reply = None if unsubscribe else wa_web_quote_handoff(store, chat, text)
                        if web_reply is not None:
                            if web_reply and api["autoReply"] and chat_auto:
                                bot_id = "b_" + secrets.token_hex(6)
                                chat["messages"].append({"id": bot_id, "from": "out", "text": web_reply,
                                                         "at": now_iso(), "bot": True})
                                replies.append((sender, bot_id, text, web_reply, None, [], []))
                            continue
                        if (unsubscribe or
                                (wa_requests_advisor(text) and not chat.get("needsAdvisor")) or
                                (api["autoReply"] and chat_auto)):
                            answer = wa_bot_answer(
                                text,
                                store.get("products") or [],
                                sender,
                                chat.get("lastProductId"),
                                chat.get("cart") or [],
                                chat.get("name") or "",
                                chat.get("lastVariantFamily"),
                                wa_previous_advice_topic(chat),
                                chat.get("lastAdviceProducts", ()),
                                whatsapp_advice.shop_facts(cfg, wa_site_url(), api["phone"]),
                            )
                            wa_remember_bot_selection(chat, answer)
                            if "cart" in answer:
                                chat["cart"] = answer.get("cart") or []
                            if answer.get("quoteRef"):
                                wa_record_quote(store, chat, answer["quoteRef"])
                            note = answer.get("reply") or ""
                            media = answer.get("media") or []
                            if answer.get("openShop"):
                                token, shop_url = wa_open_shop(store, sender, name=chat["name"])
                                chat["shopToken"] = token
                                note = (note + "\n" + shop_url).strip()
                            if answer.get("needsAdvisor") and not answer.get("quoteRef"):
                                chat["autoReply"] = False
                                chat["needsAdvisor"] = True
                                wa_push_notification(store, "advisor", "Pide hablar con un asesor", chat["name"],
                                                     meta={"phone": sender})
                            bot_id = "b_" + secrets.token_hex(6)
                            chat["messages"].append({
                                "id": bot_id,
                                "from": "out",
                                "text": note,
                                "at": now_iso(),
                                "bot": True,
                                "hasFile": bool(media),
                            })
                            replies.append((sender, bot_id, text, note, answer.get("modelFacts"), media, answer.get("actions") or []))
            save_store(store)
        if api["token"] and api["phoneNumberId"]:
            for to_phone, bot_id, question, note, facts, media, actions in replies:
                try:
                    answer = wa_model_reply(to_phone, bot_id, question, facts, note) if facts else note
                    wa_graph_reply(api, to_phone, answer, media, actions)
                except (OSError, ValueError):
                    print("WhatsApp Cloud: no se pudo entregar la respuesta.", flush=True)
        self.send_json(200, {"ok": True})

    def whatsapp_admin_get(self, query):
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            chats = list((store.get("whatsappChats") or {}).values())
        chats.sort(key=lambda item: item.get("updatedAt") or "", reverse=True)
        cfg = read_config()
        api = wa_cfg(cfg)
        ensure_wa_bridge()
        session = bridge_status()
        session_ready = bool(session.get("connected"))
        since = (query.get("since") or [""])[0][:20]
        history_since = (query.get("historySince") or [""])[0][:20]
        history_revision = str(store.get("whatsappHistoryRevision", 0))
        if history_since != history_revision:
            since = ""
        workspace = linked_workspace(since=since, include_chats=True) if session_ready else {}
        if workspace:
            with LOCK:
                store = load_store()
                if wa_use_linked_history(store, workspace["account"]):
                    save_store(store)
                chats = list(store.get("whatsappChats", {}).values())
                history_revision = str(store.get("whatsappHistoryRevision", 0))
        if workspace and not workspace.get("unchanged"):
            live = workspace.get("chats", [])
            jid = (query.get("conversation") or [""])[0][:80]
            if jid and any(chat["jid"] == jid for chat in live):
                try:
                    conversation = bridge_request("/conversation?" + urllib.parse.urlencode(
                        {"jid": jid, "account": workspace["account"]}))
                except (OSError, ValueError):
                    conversation = {}
                for chat in live:
                    if chat["jid"] == jid and "messages" in conversation:
                        chat["messages"] = conversation["messages"]
            chats = wa_merge_history(live, chats)
        contacts = workspace.get("contacts", [])
        wa_add_customer_names([*chats, *contacts], store.get("fieldCustomers", []))
        has_qr = bool(session.get("hasQr"))
        qr_url = self.base_url() + "/api/whatsapp/qr?mode=session&t=" + str(int(time.time() * 1000))
        if not has_qr and not session_ready:
            qr_url = self.base_url() + "/api/whatsapp/qr?mode=session&wait=1&t=" + str(int(time.time() * 1000))
        phone = wa_sync_linked_phone(cfg, session) if session_ready else (api["phone"] or "")
        api = wa_cfg(cfg)
        self.send_json(200, {
            "ready": wa_ready(cfg),
            "sessionReady": session_ready,
            "sessionStatus": session.get("status") or "offline",
            "hasQr": has_qr,
            "qrAt": session.get("qrAt") or 0,
            "bridgeError": session.get("lastError") or "",
            "phone": phone,
            "phoneNumberId": api["phoneNumberId"],
            "verifyToken": api["verifyToken"],
            "autoReply": api["autoReply"],
            "shopAnswers": whatsapp_advice.shop_facts(cfg, wa_site_url(), api["phone"])["answers"],
            "hasToken": bool(api["token"]),
            "webhookUrl": self.base_url() + "/api/whatsapp/webhook",
            "qrUrl": qr_url,
            "openUrl": wa_send_link(phone or api["phone"], "Hola, quiero información de Vinicius Molding"),
            "chats": [] if workspace.get("unchanged") else chats,
            "contacts": contacts,
            "account": workspace.get("account", ""),
            "workspaceRevision": workspace.get("revision", 0),
            "historyRevision": history_revision,
            "workspaceUnchanged": bool(workspace.get("unchanged")),
        })

    def whatsapp_workspace_get(self, resource, query):
        with LOCK:
            if not self.require_user(load_store()):
                return
        args = {key: (query.get(key) or [""])[0][:120] for key in ("id", "jid", "account")}
        photo = resource == "profile-photo"
        if photo and any(not re.fullmatch(r"\d{5,20}@(s\.whatsapp\.net|lid)", args[key]) for key in ("jid", "account")):
            self.send_json(404, {"error": "Foto de perfil no disponible."})
            return
        try:
            data = bridge_request("/" + resource + "?" + urllib.parse.urlencode(args), timeout=25)
        except (OSError, ValueError):
            self.send_json(404, {"error": "Foto de perfil no disponible." if photo else "Esta conversación ya no está disponible."})
            return
        if photo:
            kind = ""
            if isinstance(data, bytes) and len(data) <= 384 * 1024:
                if data.startswith(b"\xff\xd8\xff"):
                    kind = "image/jpeg"
                elif data.startswith(b"\x89PNG\r\n\x1a\n"):
                    kind = "image/png"
                elif data.startswith(b"RIFF") and data[8:12] == b"WEBP":
                    kind = "image/webp"
            if kind:
                self.send_bytes(200, data, kind, {"Cache-Control": "private, max-age=120", "Vary": "Cookie, Authorization",
                                                  "X-Content-Type-Options": "nosniff"})
            else:
                self.send_json(404, {"error": "Foto de perfil no disponible."})
            return
        if isinstance(data, bytes):
            kind = ("video/mp4" if data[4:8] == b"ftyp" else "audio/ogg" if data.startswith(b"OggS")
                    else "image/png" if data.startswith(b"\x89PNG") else "image/jpeg")
            self.send_bytes(200, data, kind, {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})
        else:
            self.send_json(200, data)

    def whatsapp_status_audience(self, query):
        with LOCK:
            if not self.require_user(load_store()):
                return
        account = (query.get("account") or [""])[0]
        if not re.fullmatch(r"\d{5,20}@(s\.whatsapp\.net|lid)", account):
            self.send_json(409, {"error": "Vincula el WhatsApp desde el que quieres publicar."})
            return
        try:
            data = bridge_request("/status-audience?" + urllib.parse.urlencode({"account": account}), timeout=15)
            self.send_json(200, {"contacts": data["contacts"]})
        except urllib.error.HTTPError as error:
            if error.code == 409:
                self.send_json(409, {"error": "Guarda la privacidad de tus estados en el celular y vuelve a abrir el editor."})
            else:
                self.send_json(502, {"error": "No se pudo consultar la audiencia de WhatsApp. Verifica la vinculación."})
        except (OSError, ValueError, KeyError):
            self.send_json(502, {"error": "No se pudo consultar la audiencia de WhatsApp. Verifica la vinculación."})

    def whatsapp_publish_status(self):
        with LOCK:
            actor = self.require_user(load_store())
            if not actor:
                return
        try:
            body = self.read_json()
            if not isinstance(body, dict):
                raise operations.OperationError(400, "Envía un estado válido.")
            workspace = linked_workspace()
            if not workspace or workspace["account"] != body.get("account"):
                raise operations.OperationError(409, "Vincula la cuenta con la que quieres publicar.")
            allowed = {contact["jid"] for contact in workspace.get("contacts", [])}
            recipients = body.get("contactIds")
            if not isinstance(recipients, list) or not recipients or any(
                    not isinstance(jid, str) or jid not in allowed for jid in recipients):
                raise operations.OperationError(400, "Selecciona a quién le quieres mostrar el estado.")
            folder = DATA.parent / "campaign-media"
            items = campaign_media.resolve_media(folder, actor, body.get("mediaIds", []))
            if len(items) > 1:
                raise operations.OperationError(400, "Publica una foto o un video por estado.")
            caption = operations.text(body, "text", 700, required=not items)
            background = body.get("backgroundColor", "")
            if not isinstance(background, str) or (background and not re.fullmatch(r"#[0-9a-fA-F]{6}", background)):
                raise operations.OperationError(400, "Elige un color válido para el estado.")
            payload = {"account": workspace["account"], "text": caption, "recipients": recipients,
                       "backgroundColor": background,
                       "media": linked_media(folder, items[0]) if items else None}
            result = bridge_request("/publish-status", "POST", payload, timeout=90)
            if not isinstance(result, dict) or not result.get("ok"):
                raise ValueError("Estado sin confirmar.")
            self.send_json(200, {"ok": True})
        except operations.OperationError as error:
            self.send_json(error.status, {"error": str(error)})
        except urllib.error.HTTPError as error:
            if error.code == 409:
                self.send_json(409, {"error": "La audiencia de WhatsApp cambió. Vuelve a abrir el editor y revísala."})
            else:
                self.send_json(502, {"error": "WhatsApp no confirmó la publicación. Revísala en tu celular antes de reintentar."})
        except (OSError, ValueError):
            self.send_json(502, {"error": "WhatsApp no confirmó la publicación. Revísala en tu celular antes de reintentar."})

    def whatsapp_admin_save(self):
        body = self.read_json()
        if "chatAutoReply" in body:
            self.whatsapp_chat_switch(body)
            return
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            cfg = read_config()
            company = cfg.setdefault("company", {})
            wa = cfg.setdefault("whatsappApi", {})
            if "shopAnswers" in body:
                answers = body["shopAnswers"]
                if not isinstance(answers, dict) or any(
                    key not in whatsapp_advice.SHOP_FIELDS or not isinstance(value, str) or len(value) > 500
                    for key, value in answers.items()
                ):
                    self.send_json(400, {"error": "Revisa las respuestas de la tienda. Usa hasta 500 caracteres por tema."})
                    return
                current = wa.setdefault("shopAnswers", {})
                current.update({key: value.strip() for key, value in answers.items()})
            if "phone" in body:
                company["whatsapp"] = "".join(ch for ch in str(body.get("phone") or "") if ch.isdigit())[:15]
            if "token" in body:
                token = str(body.get("token") or "").strip()
                if token and token != "********":
                    wa["token"] = token[:500]
            if "phoneNumberId" in body:
                wa["phoneNumberId"] = str(body.get("phoneNumberId") or "").strip()[:80]
            if "verifyToken" in body:
                wa["verifyToken"] = str(body.get("verifyToken") or "vinicius-wa").strip()[:80] or "vinicius-wa"
            if "autoReply" in body:
                wa["autoReply"] = str(body.get("autoReply")).lower() in ("1", "true", "yes", "on", "si", "sí")
            write_config(cfg)
            save_store(store)
        self.send_json(200, {"ok": True, "ready": wa_ready(cfg)})

    def whatsapp_chat_switch(self, body):
        with LOCK:
            if not self.require_user(load_store()):
                return
        setting = body.get("chatAutoReply")
        identifier = str(body.get("chatId") or "")
        jid = str(body.get("jid") or "")
        account = str(body.get("account") or "")
        if type(setting) is not bool or not re.fullmatch(r"\d{5,20}(?:@(s\.whatsapp\.net|lid))?", identifier):
            self.send_json(400, {"error": "Selecciona una conversación válida."})
            return
        target = None
        if account:
            workspace = linked_workspace(include_chats=True)
            if workspace.get("account") != account:
                self.send_json(409, {"error": "La cuenta vinculada de WhatsApp cambió. Vuelve a abrir el chat."})
                return
            target = next((contact for contact in workspace.get("chats", []) + workspace.get("contacts", [])
                           if (identifier in (contact.get("id"), contact.get("phone"), contact.get("jid"))
                               and contact.get("jid") == jid)), None)
        phone = (target or {}).get("phone") or identifier.split("@", 1)[0]
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            if account and store.get("whatsappHistoryOwner") != account:
                self.send_json(409, {"error": "Actualiza el panel para cargar las conversaciones de la cuenta vinculada."})
                return
            chats = store.setdefault("whatsappChats", {})
            chat = chats.get(phone) or next((row for row in chats.values() if jid and row.get("jid") == jid), None)
            if chat is None:
                if not target:
                    self.send_json(404, {"error": "Conversación no encontrada."})
                    return
                chat = {"id": phone, "jid": jid, "phone": phone, "name": target.get("name") or phone, "messages": [], "updatedAt": ""}
                chats[phone] = chat
            chat["autoReply"] = setting
            if setting:
                chat["needsAdvisor"] = False
            store["whatsappHistoryRevision"] = int(store.get("whatsappHistoryRevision", 0)) + 1
            save_store(store)
        self.send_json(200, {"ok": True, "autoReply": setting})

    def notifications_admin_get(self):
        with LOCK:
            store = load_store()
            actor = self.require_user(store, operations.ROLES)
            if not actor:
                return
            notes = staff_notices(store, actor)
            unread = sum(1 for note in notes if not note.get("read"))
            if actor["role"] == "asesor":
                counts = {kind: sum(not row["read"] and row["type"] == kind for row in notes)
                          for kind in ("route", "customer", "cobro")}
                self.send_json(200, {"ok": True, "unread": unread, "notifications": notes[:80], "unreadByType": counts})
                return
            quotes = [staff_quote_view(quote, actor) for quote in store.get("whatsappQuotes", [])
                      if actor["id"] not in quote.get("dismissedBy", [])]
            chats = list((store.get("whatsappChats") or {}).values())
            waiting = sum(1 for chat in chats if chat.get("needsAdvisor"))
            self.send_json(200, {"ok": True, "autoReply": wa_cfg()["autoReply"], "unread": unread,
                                 "advisorWaiting": waiting, "notifications": notes[:80], "quotes": quotes[:40]})

    def notifications_admin_save(self):
        if self.headers.get("Origin") and not self.allowed_origin():
            self.send_json(403, {"error": "Origen no autorizado."})
            return
        body = self.read_json()
        with LOCK:
            store = load_store()
            actor = self.require_user(store, operations.ROLES)
            if not actor:
                return
            ref = str(body.get("quoteId") or "").strip()
            if actor["role"] != "admin" and (ref or "autoReply" in body):
                self.send_json(403, {"error": "Tu rol no tiene acceso a esta sección."})
                return
            cfg = read_config() if actor["role"] == "admin" else None
            if "autoReply" in body:
                if self.mobile_panel_request():
                    self.send_json(403, {"error": "Configura WhatsApp con la cuenta de administración desde un computador."})
                    return
                wa = cfg.setdefault("whatsappApi", {})
                wa["autoReply"] = str(body.get("autoReply")).lower() in ("1", "true", "yes", "on", "si", "sí")
                write_config(cfg)
            note_id = str(body.get("id") or "").strip()
            if ref:
                quote = next((row for row in store.get("whatsappQuotes", []) if row["id"] == ref), None)
                if not quote:
                    self.send_json(404, {"error": "Cotización no encontrada."})
                    return
                mark_staff_item(quote, actor, "dismissedBy" if body.get("remove") else "readBy")
            if note_id or body.get("markAll") or ref:
                eligible = {note["id"] for note in staff_notices(store, actor)}
                for note in store.get("notifications", []):
                    matches_quote = ref and not body.get("remove") and (note.get("meta") or {}).get("ref") == ref
                    if note["id"] in eligible and (body.get("markAll") or note["id"] == note_id or matches_quote):
                        mark_staff_item(note, actor, "dismissedBy" if body.get("remove") else "readBy")
                for key, reminder in store.get("collectionNotices", {}).items():
                    reminder_id = "cobro:" + key
                    if reminder_id in eligible and (body.get("markAll") or reminder_id == note_id):
                        mark_staff_item(reminder, actor, "dismissedBy" if body.get("remove") else "readBy")
            save_store(store)
        self.send_json(200, {"ok": True, **({"autoReply": wa_cfg(cfg)["autoReply"]} if cfg is not None else {})})

    def staff_quotes(self, query):
        reference = (query.get("ref") or [""])[0]
        with LOCK:
            store = load_store()
            actor = self.require_user(store)
            if not actor:
                return
            rows = store.get("whatsappQuotes", [])
            if not reference:
                self.send_json(200, {"quotes": [staff_quote_view(row, actor) for row in rows
                                                if actor["id"] not in row.get("dismissedBy", [])]})
                return
            quote = next((staff_quote_view(row, actor, detail=True) for row in rows if row["id"] == reference), None)
        if not quote or not re.fullmatch(r"(?:VM-COT-[A-F0-9]{6}|" + WA_WEB_QUOTE_REF + r")", reference):
            self.send_json(404, {"error": "Cotización no encontrada."})
            return
        if (query.get("pdf") or [""])[0] == "1":
            file, _ = wa_quote_pdf(quote["cart"], quote.get("name", ""), quote.get("phone", ""), reference, quote.get("at"))
            self.send_bytes(200, file.read_bytes(), "application/pdf", {
                "Cache-Control": "no-store", "Content-Disposition": f'attachment; filename="Cotizacion-{reference}.pdf"',
            })
        else:
            self.send_json(200, {"quote": quote})

    def staff_push_settings(self, method):
        if method == "POST" and self.headers.get("Origin") and not self.allowed_origin():
            self.send_json(403, {"error": "Origen no autorizado."})
            return
        try:
            body = self.read_json() if method == "POST" else {}
            with LOCK:
                store = load_store()
                actor = self.require_user(store, operations.ROLES)
                if not actor:
                    return
                _, token = self.current_user(store)
                if method == "GET":
                    result = {"publicKey": staff_push.public_key(DATA.parent / ".staff-vapid.pem")}
                else:
                    key, value = staff_push.subscription(body.get("subscription"))
                    subscriptions = store.setdefault("staffPush", {})
                    current = subscriptions.get(key, {})
                    if body.get("remove"):
                        if current.get("userId") == actor["id"]:
                            subscriptions.pop(key, None)
                    else:
                        seen = current.get("seen", []) if current.get("userId") == actor["id"] else [
                            note["id"] for note in staff_notices(store, actor)]
                        subscriptions[key] = {"userId": actor["id"], "session": hashlib.sha256(token.encode()).hexdigest(),
                                              "subscription": value, "seen": seen[-300:]}
                    save_store(store)
                    result = {"ok": True}
            self.send_json(200, result)
        except (ValueError, AttributeError) as error:
            self.send_json(400, {"error": str(error)})
        except ImportError:
            self.send_json(503, {"error": "Las notificaciones push todavía no están disponibles."})


    def whatsapp_admin_send(self):
        body = self.read_json()
        if body.get("account"):
            with LOCK:
                actor = self.require_user(load_store())
                if not actor:
                    return
            workspace = linked_workspace(include_chats=True)
            jid = body.get("jid")
            target = next((item for item in workspace.get("contacts", []) + workspace.get("chats", [])
                           if item["jid"] == jid), None)
            if not target and jid and workspace.get("account") == body["account"]:
                with LOCK:
                    current = load_store()
                    if current.get("whatsappHistoryOwner") == body["account"]:
                        target = next((row for row in current.get("whatsappChats", {}).values()
                                       if wa_legacy_chat_jid(row) == jid), None)
            if not target or workspace.get("account") != body["account"]:
                self.send_json(409, {"error": "Este chat ya no está disponible en la cuenta vinculada."})
                return
            try:
                body_text = operations.text(body, "text", 3500)
                folder = DATA.parent / "campaign-media"
                items = campaign_media.resolve_media(folder, actor, body.get("mediaIds", []))
                if not body_text and not items:
                    raise operations.OperationError(400, "Escribe un mensaje o adjunta un archivo.")
                payload = {"account": workspace["account"], "jid": jid, "text": body_text,
                           "media": [linked_media(folder, item) for item in items]}
                bridge_request("/send", "POST", payload, timeout=90)
                if target.get("phone"):
                    with LOCK:
                        store = load_store()
                        chats = store.setdefault("whatsappChats", {})
                        chat = chats.setdefault(target["phone"], {"id": target["phone"], "name": target["name"],
                                                                    "phone": target["phone"], "messages": []})
                        chat.update(jid=jid, autoReply=False, needsAdvisor=False, updatedAt=now_iso())
                        save_store(store)
                self.send_json(200, {"ok": True, "via": "session"})
            except operations.OperationError as error:
                self.send_json(error.status, {"error": str(error)})
            except (OSError, ValueError):
                self.send_json(502, {"error": "WhatsApp no confirmó el envío del mensaje."})
            return
        to_phone = "".join(ch for ch in str(body.get("to") or "") if ch.isdigit())
        text = str(body.get("text") or "").strip()
        if not to_phone or not text:
            self.send_json(400, {"error": "Falta el número o el mensaje."})
            return
        chat_jid = ""
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            cfg = read_config()
            api = wa_cfg(cfg)
            chats = store.setdefault("whatsappChats", {})
            chat = chats.setdefault(to_phone, {
                "id": to_phone,
                "name": to_phone,
                "phone": to_phone,
                "messages": [],
                "updatedAt": now_iso(),
            })
            chat_jid = chat.get("jid") or ""
            chat["autoReply"] = False
            chat["messages"].append({
                "id": "o_" + secrets.token_hex(6),
                "from": "out",
                "text": text,
                "at": now_iso(),
            })
            chat["updatedAt"] = now_iso()
            chat["messages"] = chat["messages"][-80:]
            save_store(store)
        session = bridge_status()
        if session.get("connected"):
            try:
                bridge_request("/send", method="POST", body={"to": to_phone, "jid": chat_jid, "text": text}, timeout=12)
                self.send_json(200, {"ok": True, "via": "session"})
                return
            except Exception as exc:
                self.send_json(502, {"error": "No se pudo enviar por la sesión vinculada.", "detail": str(exc)})
                return
        if api["token"] and api["phoneNumberId"]:
            try:
                wa_graph_send(api["phoneNumberId"], api["token"], to_phone, text)
            except urllib.error.HTTPError as err:
                detail = err.read().decode("utf-8", errors="ignore")
                self.send_json(502, {"error": "WhatsApp API rechazó el envío.", "detail": detail[:400]})
                return
            except Exception as exc:
                self.send_json(502, {"error": "No se pudo enviar por la API.", "detail": str(exc)})
                return
        self.send_json(200, {"ok": True, "via": "local"})

    def whatsapp_admin_logout(self):
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
        ensure_wa_bridge()
        detail = ""
        try:
            bridge_request("/logout", method="POST", body={}, timeout=12)
        except Exception as exc:
            detail = str(exc)
        # Limpieza local por si el bridge no respondió a tiempo
        auth_dir = ROOT / "wa-bridge" / "auth"
        try:
            if auth_dir.exists():
                for child in auth_dir.iterdir():
                    if child.is_file():
                        child.unlink(missing_ok=True)
                    elif child.is_dir():
                        import shutil
                        shutil.rmtree(child, ignore_errors=True)
        except Exception:
            pass
        self.send_json(200, {"ok": True, "detail": detail or "Sesión cerrada. Escanea el QR de nuevo."})

    def _slug_product_id(self, name, existing):
        import unicodedata
        raw = unicodedata.normalize("NFD", str(name or "").lower())
        raw = "".join(ch for ch in raw if unicodedata.category(ch) != "Mn")
        slug = re.sub(r"[^a-z0-9]+", "-", raw).strip("-")[:48] or ("producto-" + secrets.token_hex(3))
        base = slug
        n = 2
        while any(item.get("id") == slug for item in existing):
            slug = "%s-%s" % (base, n)
            n += 1
        return slug

    def create_product(self):
        body = self.read_json()
        name = str(body.get("name") or "").strip()[:120]
        if len(name) < 2:
            self.send_json(400, {"error": "El nombre es obligatorio."})
            return
        try:
            price = int(body.get("price") or 0)
        except Exception:
            price = 0
        if price < 0:
            self.send_json(400, {"error": "El precio no puede ser negativo."})
            return
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            products = store.setdefault("products", [])
            product_id = str(body.get("id") or "").strip() or self._slug_product_id(name, products)
            product_id = re.sub(r"[^a-z0-9\-]", "-", product_id.lower())[:64]
            if any(item.get("id") == product_id for item in products):
                self.send_json(400, {"error": "Ya existe un producto con esa referencia interna."})
                return
            category = str(body.get("category") or "molding").strip()[:40] or "molding"
            product = {
                "id": product_id,
                "sku": str(body.get("sku") or "").strip()[:40],
                "name": name,
                "line": str(body.get("line") or "").strip()[:80],
                "finish": str(body.get("finish") or "").strip()[:80],
                "category": category,
                "size": str(body.get("size") or "").strip()[:40],
                "price": price,
                "stock": max(0, int(body.get("stock") or 0)),
                "minStock": max(0, int(body.get("minStock") or 6)),
                "accent": str(body.get("accent") or "#E52C3B").strip()[:20] or "#E52C3B",
                "image": product_photos.DEFAULT_COVER,
                "summary": str(body.get("summary") or "").strip()[:240],
                "description": str(body.get("description") or "").strip()[:800],
                "ingredients": [],
                "hold": 3,
                "featured": False,
                "views": 0,
                "active": body.get("active") is not False,
            }
            if body.get("customContent") is True:
                product["customContent"] = True
            if "bundleContents" in body:
                try:
                    product["bundleContents"] = website.bundle_contents(body["bundleContents"], product_id)
                except operations.OperationError as error:
                    self.send_json(error.status, {"error": str(error)})
                    return
            raw_ing = body.get("ingredients")
            if isinstance(raw_ing, list):
                parts = [str(item).strip() for item in raw_ing]
            else:
                parts = str(raw_ing or "").replace("·", ",").split(",")
            product["ingredients"] = [part[:80] for part in parts if part.strip()][:16]
            try:
                photos, uploads = product_photos.prepare_album(WEB, body)
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
                return
            if photos is not None:
                product["photos"] = photos
                product["image"] = photos[0]
            products.append(product)
            if product_id in store.get("removedSeedProducts", ()):
                store["removedSeedProducts"].remove(product_id)
            if product_id in store.get("removedCatalogProducts", ()):
                store["removedCatalogProducts"].remove(product_id)
            store["movements"].append({
                "id": "mov_" + secrets.token_hex(4),
                "productId": product["id"],
                "name": product["name"],
                "before": 0,
                "after": product["stock"],
                "reason": "alta de producto",
                "at": now_iso(),
            })
            store["movements"] = store["movements"][-200:]
            with product_photos.write_uploads(WEB, uploads):
                save_store(store)
            saved = dict(product)
        self.send_json(200, {"product": saved})

    def delete_product(self, product_id):
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            products = store.get("products") or []
            product = next((item for item in products if item.get("id") == product_id), None)
            if product is None:
                self.send_json(404, {"error": "Producto no encontrado."})
                return
            store["products"] = [item for item in products if item.get("id") != product_id]
            store["removedCatalogProducts"] = sorted({*store.get("removedCatalogProducts", ()), product_id})
            if any(seed["id"] == product_id for seed in SEED_PRODUCTS):
                store["removedSeedProducts"] = sorted({*store.get("removedSeedProducts", ()), product_id})
            store["movements"].append({
                "id": "mov_" + secrets.token_hex(4),
                "productId": product_id,
                "name": product.get("name") or product_id,
                "before": int(product.get("stock") or 0),
                "after": 0,
                "reason": "baja de producto",
                "at": now_iso(),
            })
            store["movements"] = store["movements"][-200:]
            save_store(store)
        self.send_json(200, {"ok": True, "id": product_id})

    def update_product(self, product_id):
        body = self.read_json()
        with LOCK:
            store = load_store()
            user = self.require_user(store)
            if not user:
                return
            product = next((item for item in store["products"] if item["id"] == product_id), None)
            if product is None:
                self.send_json(404, {"error": "Producto no encontrado."})
                return
            before = int(product.get("stock") or 0)
            if "price" in body:
                price = int(body.get("price") or 0)
                if price < 0:
                    self.send_json(400, {"error": "El precio no puede ser negativo."})
                    return
                product["price"] = price
            if "stock" in body:
                product["stock"] = max(0, int(body.get("stock") or 0))
            if "minStock" in body:
                product["minStock"] = max(0, int(body.get("minStock") or 0))
            if "category" in body:
                product["category"] = str(body.get("category") or product.get("category") or "molding").strip()[:40]
            if body.get("customContent") is True or ("summary" in body and body["summary"] != product.get("summary")):
                product["customContent"] = True
            if "bundleContents" in body:
                try:
                    product["bundleContents"] = website.bundle_contents(body["bundleContents"], product_id)
                except operations.OperationError as error:
                    self.send_json(error.status, {"error": str(error)})
                    return
            for key in PRODUCT_TEXT_FIELDS:
                if key in body:
                    product[key] = str(body.get(key) or "").strip()[:800]
            if "ingredients" in body:
                raw = body.get("ingredients")
                if isinstance(raw, list):
                    parts = [str(item).strip() for item in raw]
                else:
                    parts = str(raw or "").replace("·", ",").split(",")
                product["ingredients"] = [part[:80] for part in parts if part.strip()][:16]
            try:
                photos, uploads = product_photos.prepare_album(WEB, body)
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
                return
            if photos is not None:
                product["photos"] = photos
                product["image"] = photos[0]
            if "active" in body:
                product["active"] = bool(body.get("active"))
            if product["stock"] != before:
                store["movements"].append({
                    "id": "mov_" + secrets.token_hex(4),
                    "productId": product["id"],
                    "name": product["name"],
                    "before": before,
                    "after": product["stock"],
                    "reason": "ajuste de inventario",
                    "at": now_iso(),
                })
                store["movements"] = store["movements"][-200:]
            with product_photos.write_uploads(WEB, uploads):
                save_store(store)
            saved = dict(product)
        self.send_json(200, {"product": saved})

    def update_lead(self, lead_id):
        body = self.read_json()
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            lead = next((item for item in store["leads"] if item["id"] == lead_id), None)
            if lead is None:
                self.send_json(404, {"error": "Contacto no encontrado."})
                return
            status = str(body.get("status") or lead["status"])
            if status not in ("nuevo", "contactado", "cerrado"):
                self.send_json(400, {"error": "Estado no válido."})
                return
            lead["status"] = status
            if "note" in body:
                lead["note"] = str(body.get("note") or "")[:400]
            save_store(store)
            saved = dict(lead)
        self.send_json(200, {"lead": saved})

    def checkout(self):
        body = self.read_json()
        customer = body.get("customer") or {}
        name = str(customer.get("name") or "").strip()[:80]
        phone = "".join(ch for ch in str(customer.get("phone") or "") if ch.isdigit())
        email = str(customer.get("email") or "").strip()[:120]
        city = str(customer.get("city") or "").strip()[:60]
        address = str(customer.get("address") or "").strip()[:160]
        note = str(customer.get("note") or "").strip()[:300]
        if len(name) < 2 or len(phone) < 7:
            self.send_json(400, {"error": "Nombre y celular son obligatorios para el pago."})
            return
        requested = body.get("items") or []
        if not isinstance(requested, list) or not requested:
            self.send_json(400, {"error": "El carrito está vacío."})
            return
        cfg = read_config()
        wompi = cfg.get("wompi") or {}
        currency = wompi.get("currency") or "COP"
        with LOCK:
            store = load_store()
            items = []
            for raw in requested:
                product = next((item for item in store["products"] if item["id"] == raw.get("id")), None)
                if product is None or not product.get("active", True):
                    self.send_json(400, {"error": "Hay un producto que ya no está disponible."})
                    return
                qty = int(raw.get("qty") or 0)
                if qty < 1 or qty > 20:
                    self.send_json(400, {"error": "Revisa las cantidades del carrito."})
                    return
                if qty > int(product.get("stock") or 0):
                    self.send_json(400, {"error": f"No hay stock suficiente de {product['name']}."})
                    return
                items.append({
                    "id": product["id"],
                    "name": product["name"],
                    "sku": product["sku"],
                    "price": int(product["price"]),
                    "qty": qty,
                    "image": product["image"],
                })
            total = sum(item["price"] * item["qty"] for item in items)
            reference = "VM" + datetime.now().strftime("%y%m%d%H%M%S") + secrets.token_hex(2).upper()
            order = {
                "id": "ord_" + secrets.token_hex(4),
                "reference": reference,
                "publicToken": secrets.token_urlsafe(18),
                "items": items,
                "total": total,
                "currency": currency,
                "customer": {
                    "name": name,
                    "phone": phone,
                    "email": email,
                    "city": city,
                    "address": address,
                    "note": note,
                },
                "status": "pendiente_pago",
                "stockApplied": False,
                "at": now_iso(),
                "updatedAt": now_iso(),
            }
            store["orders"].insert(0, order)
            store["orders"] = store["orders"][:400]
            wa_push_notification(store, "order", "Nuevo pedido web", order["reference"], "#/panel/pedidos")
            save_store(store)

        amount_cents = total * 100
        ready = wompi_ready(cfg)
        checkout_url = ""
        if ready:
            signature = integrity_signature(reference, amount_cents, currency, wompi["integritySecret"])
            redirect = self.base_url() + "/api/wompi/return"
            params = {
                "public-key": wompi["publicKey"],
                "currency": currency,
                "amount-in-cents": str(amount_cents),
                "reference": reference,
                "signature:integrity": signature,
                "redirect-url": redirect,
                "customer-data:full-name": name,
                "customer-data:phone-number": phone,
            }
            if email:
                params["customer-data:email"] = email
            if address:
                params["shipping-address:address-line-1"] = address
            if city:
                params["shipping-address:city"] = city
                params["shipping-address:region"] = city
                params["shipping-address:country"] = "CO"
            checkout_url = "https://checkout.wompi.co/p/?" + urllib.parse.urlencode(params)
            with LOCK:
                store = load_store()
                current = next(item for item in store["orders"] if item["reference"] == reference)
                current["amountInCents"] = amount_cents
                current["integrity"] = signature
                save_store(store)

        self.send_json(201, {
            "order": public_order(order),
            "wompiReady": ready,
            "checkoutUrl": checkout_url,
            "amountInCents": amount_cents,
            "currency": currency,
            "reference": reference,
        })

    def simulate_payment(self):
        cfg = read_config()
        if wompi_ready(cfg):
            self.send_json(403, {"error": "Wompi ya está configurado. El pago se confirma con la pasarela."})
            return
        body = self.read_json()
        reference = str(body.get("reference") or "")
        token = str(body.get("token") or "")
        status = str(body.get("status") or "APPROVED").upper()
        if status not in ("APPROVED", "DECLINED"):
            self.send_json(400, {"error": "Estado de simulación no válido."})
            return
        with LOCK:
            store = load_store()
            order = next((item for item in store["orders"] if item["reference"] == reference), None)
            if not order or not token or not secrets.compare_digest(order.get("publicToken", ""), token):
                self.send_json(404, {"error": "No encontramos ese pedido."})
                return
            apply_payment(store, order, status, transaction_id="SIMULADO")
            order["simulated"] = True
            save_store(store)
            saved = public_order(order)
        self.send_json(200, {"order": saved})

    def wompi_return(self, query):
        transaction_id = (query.get("id") or [""])[0]
        cfg = read_config()
        wompi = cfg.get("wompi") or {}
        reference = ""
        token = ""
        if transaction_id and wompi.get("publicKey"):
            try:
                data = fetch_transaction(transaction_id, wompi["publicKey"])
            except Exception:
                data = None
            if data:
                reference = str(data.get("reference") or "")
                status = str(data.get("status") or "")
                with LOCK:
                    store = load_store()
                    order = next((item for item in store["orders"] if item["reference"] == reference), None)
                    if order:
                        apply_payment(store, order, status, transaction_id)
                        token = order.get("publicToken") or ""
                        save_store(store)
        location = self.base_url() + f"/?pedido=1&ref={urllib.parse.quote(reference)}&token={urllib.parse.quote(token)}"
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def wompi_event(self):
        payload = self.read_json()
        cfg = read_config()
        secret = (cfg.get("wompi") or {}).get("eventsSecret") or ""
        if not secret:
            self.send_json(200, {"ok": False, "reason": "events_secret_missing"})
            return
        if not verify_wompi_event(payload, secret):
            self.send_json(400, {"error": "Firma de evento inválida."})
            return
        data = payload.get("data") or {}
        transaction = data.get("transaction") or data
        reference = str(transaction.get("reference") or "")
        status = str(transaction.get("status") or "")
        transaction_id = str(transaction.get("id") or "")
        with LOCK:
            store = load_store()
            order = next((item for item in store["orders"] if item["reference"] == reference), None)
            if order:
                apply_payment(store, order, status, transaction_id)
                save_store(store)
        self.send_json(200, {"ok": True})

    def dashboard(self):
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            snapshot = build_metrics(store)
        self.send_json(200, snapshot)

    def analytics(self):
        with LOCK:
            store = load_store()
            if not self.require_user(store):
                return
            metrics = build_metrics(store)
            events = list(reversed(store["analytics"]["events"][-80:]))
        self.send_json(200, {"metrics": metrics, "events": events})

    def serve_static(self, path):
        relative = path.lstrip("/") or "index.html"
        target = (WEB / relative).resolve()
        if not target.is_relative_to(WEB.resolve()):
            self.send_json(403, {"error": "Ruta bloqueada."})
            return
        if target.is_dir():
            target = target / "index.html"
        if not target.exists() or not target.is_file():
            target = WEB / "index.html"
        body = target.read_bytes()
        content_type = MIME.get(target.suffix.lower(), "application/octet-stream")
        if relative == ".well-known/assetlinks.json":
            content_type = "application/json"
        cache = "public, max-age=31536000, immutable" if relative.startswith(product_photos.UPLOAD_DIR + "/") and target.suffix == ".webp" else "no-cache"
        headers = {"Cache-Control": cache, "X-Content-Type-Options": "nosniff"}
        if relative == "descargas/vinicius-movil.apk":
            headers["Content-Disposition"] = 'attachment; filename="vinicius-movil.apk"'
        self.send_bytes(200, body, content_type, headers)


def public_order(order):
    return {
        "reference": order["reference"],
        "token": order.get("publicToken"),
        "items": order.get("items"),
        "total": order.get("total"),
        "currency": order.get("currency"),
        "status": order.get("status"),
        "customer": {"name": (order.get("customer") or {}).get("name", "")},
        "at": order.get("at"),
        "simulated": bool(order.get("simulated")),
    }


def build_metrics(store):
    days = []
    product_week = {}
    page_week = {}
    device_week = {}
    visits_week = 0
    sessions_week = set()
    for offset in range(13, -1, -1):
        key = (datetime.now().date() - timedelta(days=offset)).isoformat()
        bucket = store["analytics"]["days"].get(key) or {}
        visits = int(bucket.get("visits") or 0)
        sessions = bucket.get("sessions") or []
        days.append({
            "date": key,
            "label": key[8:10] + "/" + key[5:7],
            "visits": visits,
            "sessions": len(sessions),
        })
        if offset <= 6:
            visits_week += visits
            sessions_week.update(sessions)
            for pid, count in (bucket.get("products") or {}).items():
                product_week[pid] = product_week.get(pid, 0) + int(count)
            for page, count in (bucket.get("pages") or {}).items():
                page_week[page] = page_week.get(page, 0) + int(count)
            for device, count in (bucket.get("devices") or {}).items():
                device_week[device] = device_week.get(device, 0) + int(count)
    today = store["analytics"]["days"].get(today_key()) or {}
    products = store["products"]
    names = {item["id"]: item["name"] for item in products}
    top_week = sorted(product_week.items(), key=lambda pair: pair[1], reverse=True)
    top_all = sorted(products, key=lambda item: int(item.get("views") or 0), reverse=True)
    low = [
        {"id": item["id"], "name": item["name"], "stock": item["stock"], "minStock": item["minStock"], "sku": item["sku"]}
        for item in products
        if int(item.get("stock") or 0) <= int(item.get("minStock") or 0)
    ]
    approved = [order for order in store["orders"] if order.get("status") == "aprobado"]
    revenue = sum(int(order.get("total") or 0) for order in approved)
    units = sum(int(item.get("stock") or 0) for item in products)
    inventory_value = sum(int(item.get("stock") or 0) * int(item.get("price") or 0) for item in products)
    top_product = None
    if top_all and int(top_all[0].get("views") or 0) > 0:
        leader = top_all[0]
        top_product = {"id": leader["id"], "name": leader["name"], "views": leader["views"], "image": leader["image"]}
    return {
        "today": {
            "visits": int(today.get("visits") or 0),
            "sessions": len(today.get("sessions") or []),
        },
        "week": {
            "visits": visits_week,
            "sessions": len(sessions_week),
        },
        "days": days,
        "topProduct": top_product,
        "topWeek": [
            {"id": pid, "name": names.get(pid, pid), "views": count}
            for pid, count in top_week[:6]
        ],
        "topAll": [
            {"id": item["id"], "name": item["name"], "views": int(item.get("views") or 0), "image": item["image"]}
            for item in top_all[:6]
        ],
        "pages": [
            {"path": page, "views": count}
            for page, count in sorted(page_week.items(), key=lambda pair: pair[1], reverse=True)[:8]
        ],
        "devices": device_week,
        "lowStock": low,
        "leadsNew": sum(1 for lead in store["leads"] if lead.get("status") == "nuevo"),
        "leadsTotal": len(store["leads"]),
        "orders": len(store["orders"]),
        "ordersPending": sum(1 for order in store["orders"] if order.get("status") == "pendiente_pago"),
        "revenue": revenue,
        "units": units,
        "inventoryValue": inventory_value,
        "recentOrders": [
            {
                "reference": order["reference"],
                "total": order["total"],
                "status": order["status"],
                "name": (order.get("customer") or {}).get("name", ""),
                "at": order.get("at"),
            }
            for order in store["orders"][:5]
        ],
        "recentLeads": store["leads"][:5],
    }


def send_next_campaign_recipient():
    media_folder = DATA.parent / "campaign-media"
    with LOCK:
        has_linked_jobs = any(job.get("transport") == "session" and
                              any(row["state"] == "pendiente" for row in job["recipients"])
                              for job in load_store().get("campaigns", []))
    workspace = linked_workspace() if has_linked_jobs else {}
    with LOCK:
        store = load_store()
        next_recipient = next(((job, row) for job in store.get("campaigns", []) for row in job["recipients"]
                               if row["state"] == "pendiente" and
                               (job.get("transport") != "session" or job.get("account") == workspace.get("account"))), None)
        if not next_recipient:
            campaign_media.reap_drafts(media_folder, store.get("campaigns", []))
            return False
        job, row = next_recipient
        messages_sent = row.get("messagesSent", 0)
        customer = next((item for item in store.get("fieldCustomers", []) if item["id"] == row["customerId"]), None)
        if job.get("transport") == "session":
            # A contact can be removed or opt out while a campaign waits in the queue.
            draft = {**job, "contactIds": [row["customerId"]]}
            audience = campaigns.linked_audience(store.get("fieldCustomers", []), draft,
                                                 workspace.get("contacts", []), store.get("whatsappCampaignOptOut", {}))
            current_recipient = next((item for item in audience if item["customerId"] == row["customerId"]), {})
        else:
            audience = campaigns.campaign_audience([customer], job) if customer else []
            current_recipient = audience[0] if audience else {}
        if current_recipient.get("address") != row["address"]:
            row["state"] = "parcial" if messages_sent else "omitido"
            save_store(store)
            return True
        row["state"] = "enviando"
        unsubscribe = ""
        if job["channel"] == "email":
            token = customer.setdefault("emailOptOutToken", secrets.token_urlsafe(24))
            unsubscribe = job["publicUrl"] + "/api/campaign-unsubscribe?token=" + token
        save_store(store)
    result = "enviado"
    uploaded = None
    try:
        if job["channel"] == "email":
            campaigns.deliver_email(job, row, unsubscribe, media_folder)
        elif job.get("transport") == "session":
            text = campaigns.personalize(job["message"], row) if not messages_sent else ""
            items = job.get("attachments", [])
            payload = {"account": job["account"], "to": row["address"], "jid": row.get("jid", ""),
                       "text": "" if items else text,
                       "media": [linked_media(media_folder, items[messages_sent], text)] if items else []}
            bridge_request("/send", "POST", payload, timeout=90)
        elif job.get("attachments"):
            item = job["attachments"][messages_sent]
            settings = wa_cfg()
            media_id = job.get("mediaOnMeta", {}).get(item["id"])
            if not media_id:
                media_id = campaigns.upload_whatsapp_media(settings, media_folder, item)
                uploaded = item["id"], media_id
            campaigns.deliver_whatsapp(job, row, settings, (item["mime"].split("/")[0], media_id))
        else:
            campaigns.deliver_whatsapp(job, row, wa_cfg())
    except (urllib.error.HTTPError, campaigns.smtplib.SMTPResponseException, ValueError):
        result = "parcial" if messages_sent else "fallido"
    except (urllib.error.URLError, OSError, campaigns.smtplib.SMTPException):
        result = "incierto"
    with LOCK:
        store = load_store()
        saved_job = next(item for item in store["campaigns"] if item["id"] == job["id"])
        saved_row = next(item for item in saved_job["recipients"] if item["customerId"] == row["customerId"])
        if uploaded:
            saved_job.setdefault("mediaOnMeta", {})[uploaded[0]] = uploaded[1]
        if result == "enviado":
            saved_row["messagesSent"] = messages_sent + 1
            if saved_row["messagesSent"] < campaigns.messages_per_recipient(job):
                result = "pendiente"
        saved_row.update(state=result, updatedAt=now_iso())
        save_store(store)
    time.sleep(6 if result == "pendiente" or job.get("transport") == "session" else 1)
    return True


def run_campaign_queue():
    with LOCK:
        store = load_store()
        interrupted = [row for job in store.get("campaigns", []) for row in job["recipients"] if row["state"] == "enviando"]
        if interrupted:
            for row in interrupted:
                row["state"] = "incierto"
            save_store(store)
    _campaign_signal.set()
    while True:
        _campaign_signal.wait(30)
        _campaign_signal.clear()
        try:
            while send_next_campaign_recipient():
                pass
        except Exception:
            sys.stdout.write("La cola de campañas interrumpió el envío; revisa su estado en el panel.\n")


def next_collection_notice():
    cfg = read_config()
    wa = wa_cfg(cfg)
    providers = campaigns.readiness(wa)
    gmail = gmail_oauth.sender(DATA.parent)
    if gmail:
        providers["email"] = True
    settings = cfg.get("receivables") or {}
    templates = {"scheduled": os.environ.get("VM_COLLECTION_WA_SCHEDULED_TEMPLATE") or settings.get("scheduledTemplate", ""),
                 "due": os.environ.get("VM_COLLECTION_WA_DUE_TEMPLATE") or settings.get("dueTemplate", ""),
                 "reminder": os.environ.get("VM_COLLECTION_WA_REMINDER_TEMPLATE") or settings.get("reminderTemplate", ""),
                 "language": os.environ.get("VM_COLLECTION_WA_LANGUAGE") or settings.get("language") or "es_CO"}
    account = collection_whatsapp_account()
    now = receivables.local_now()
    today = now.date().isoformat()
    selected = None
    with LOCK:
        store = load_store()
        dirty = receivables.plan_notices(store, now)
        notices = store["collectionNotices"]
        candidates = [(key, notice) for key, notice in notices.items()
                      if notice["state"] == "pendiente" and notice.get("retryAt", "") <= now.isoformat()]
        if candidates:
            active = {item["id"]: item for item in receivables.calendar_entries(store, as_of=now.date())["dues"]}
            customers = {item["id"]: item for item in store.get("fieldCustomers", [])}
            for key, notice in candidates:
                channel = notice["channel"]
                enabled = providers.get(channel)
                use_linked = channel == "whatsapp" and not (enabled and templates.get(notice["phase"]))
                if not (account if use_linked else enabled):
                    continue
                if use_linked and notice["phase"] == "due" and (
                        notice["entryId"] in active and active[notice["entryId"]]["dueOn"] < today):
                    notice["state"] = "omitido"
                    dirty = True
                    continue
                customer = customers.get(notice["customerId"])
                ids = notice["entryIds"] if notice["phase"] == "reminder" else [notice["entryId"]]
                if channel == "whatsapp":
                    states = {item: receivables.manual_state(store, item, today) for item in ids}
                    if "enviando" in states.values():
                        continue
                    ids = [item for item in ids if states[item] not in receivables.DELIVERY_CLAIMED]
                dues = [active[item] for item in ids if item in active]
                if (not dues or not customer or channel not in receivables.collection_channels(customer) or
                        not receivables.contact_channel(customer, channel)):
                    notice["state"] = "omitido"
                    dirty = True
                    continue
                if notice["phase"] == "reminder":
                    balance = sum(operations.order_summary(order)["balance"] for order in store.get("fieldOrders", [])
                                  if order["customerId"] == notice["customerId"])
                    notice["attemptEntryIds"] = [row["id"] for row in dues]
                    entry = {"dues": dues, "customerBalance": balance}
                else:
                    entry = dues[0]
                notice.update(state="enviando", attemptDay=today)
                dirty = True
                selected = key, notice, entry, customer, use_linked
                break
        if dirty:
            save_store(store)
    if selected is None:
        return False
    key, notice, entry, customer, use_linked = selected
    result = "enviado"
    send_linked = (lambda phone, text: send_linked_collection_message(account, phone, text)) if use_linked else None
    mail = {}
    if gmail and notice["channel"] == "email":
        mail = {"mail_from": f"Vinicius Molding <{gmail[0]}>",
                "mail_send": lambda email: gmail_oauth.send(DATA.parent, gmail[1], email)}
    try:
        receivables.send_notice(notice, entry, customer, templates, wa, send_linked, **mail)
    except gmail_oauth.Unavailable:
        result = "pendiente"
    except urllib.error.HTTPError as error:
        result = "incierto" if use_linked and error.code >= 500 else "fallido"
    except (campaigns.smtplib.SMTPResponseException, ValueError):
        result = "fallido"
    except (urllib.error.URLError, OSError, campaigns.smtplib.SMTPException):
        result = "incierto"
    with LOCK:
        store = load_store()
        record = store["collectionNotices"][key]
        record.update(state=result, updatedAt=now_iso())
        if result == "pendiente":
            record["retryAt"] = (receivables.local_now() + timedelta(minutes=5)).isoformat()
        else:
            record.pop("retryAt", None)
        save_store(store)
    return True


def run_collection_queue():
    with LOCK:
        store = load_store()
        interrupted = [notice for notice in store.get("collectionNotices", {}).values() if notice["state"] == "enviando"]
        calendar = [record for record in store.get("collectionInvitations", {}).values() if record["state"] == "enviando"]
        if interrupted or calendar:
            for notice in interrupted:
                notice["state"] = "incierto"
            for record in calendar:
                receivables.complete_calendar_invitation(record, "incierto")
            save_store(store)
    _collection_signal.set()
    while True:
        _collection_signal.wait(30)
        _collection_signal.clear()
        try:
            while next_collection_notice():
                time.sleep(1)
            while next_collection_invitation():
                time.sleep(1)
        except Exception:
            sys.stdout.write("La agenda de cobros volverá a revisar sus avisos pendientes.\n")


def next_collection_invitation():
    settings = campaigns.smtp_settings()
    gmail = gmail_oauth.sender(DATA.parent)
    sender = gmail[0] if gmail else receivables.calendar_sender(settings)
    if not sender:
        return False
    now = receivables.local_now()
    with LOCK:
        store = load_store()
        record = receivables.claim_calendar_invitation(store, now, sender)
        if not record:
            return False
        save_store(store)
    state = "enviado"
    try:
        if gmail:
            message = receivables.invitation_email(record, f"Vinicius Molding <{sender}>", now)
            gmail_oauth.send(DATA.parent, gmail[1], message)
        else:
            campaigns.send_email(receivables.invitation_email(record, settings["from"], now))
    except campaigns.smtplib.SMTPResponseException as error:
        state = "pendiente" if 400 <= error.smtp_code < 500 else "fallido"
    except campaigns.smtplib.SMTPRecipientsRefused as error:
        codes = [code for code, _ in error.recipients.values()]
        state = "pendiente" if codes and all(400 <= code < 500 for code in codes) else "fallido"
    except ConnectionRefusedError:
        state = "pendiente"
    except ValueError:
        state = "fallido"
    except (campaigns.smtplib.SMTPException, OSError):
        state = "incierto"
    with LOCK:
        store = load_store()
        current = store["collectionInvitations"][record["event"]["id"]]
        if state == "pendiente":
            delay = timedelta(minutes=min(60, 2 ** min(current["attempts"], 6)))
            current["retryAt"] = (receivables.local_now() + delay).isoformat()
        receivables.complete_calendar_invitation(current, state)
        save_store(store)
    return True


def run_staff_push():
    retry_after = {}
    while True:
        time.sleep(10)
        try:
            with LOCK:
                store = load_store()
                if not store.get("staffPush"):
                    continue
                users = {user["id"]: user for user in store["users"] if user.get("active", True)}
                tasks = []
                for endpoint, device in store["staffPush"].items():
                    user = users.get(device["userId"])
                    if not user or time.monotonic() < retry_after.get(endpoint, 0):
                        continue
                    seen = set(device["seen"])
                    fresh = [note for note in reversed(staff_notices(store, user)) if note["id"] not in seen and not note["read"]]
                    if fresh:
                        tasks.append((endpoint, device, fresh[0]))
            for endpoint, device, note in tasks[:20]:
                try:
                    result = staff_push.deliver(device["subscription"], {
                        "id": note["id"], "title": note["title"], "body": "Abre Vinicius para consultar el detalle.",
                        "href": note["href"],
                    }, DATA.parent / ".staff-vapid.pem")
                except Exception:
                    retry_after[endpoint] = time.monotonic() + 120
                    continue
                with LOCK:
                    store = load_store()
                    current = store.get("staffPush", {}).get(endpoint)
                    if not current or current["userId"] != device["userId"]:
                        continue
                    if result == "expired":
                        store["staffPush"].pop(endpoint)
                    else:
                        current["seen"] = (current["seen"] + [note["id"]])[-300:]
                    save_store(store)
        except Exception:
            sys.stdout.write("No se pudo revisar la cola de notificaciones del equipo.\n")


def main():
    global SERVER_PORT, _bridge_proc
    load_store()
    server = None
    host = os.environ.get("VM_BIND", "127.0.0.1")
    if os.environ.get("VM_PORT"):
        ports = [int(os.environ["VM_PORT"])]
    else:
        ports = list(range(8080, 8090))
    port = ports[0]
    for candidate in ports:
        try:
            server = ThreadingHTTPServer((host, candidate), Handler)
            port = candidate
            break
        except OSError:
            server = None
            continue
    if server is None:
        print("No hay un puerto libre para Vinicius Molding.")
        return
    SERVER_PORT = port
    ensure_wa_bridge()
    threading.Thread(target=run_campaign_queue, name="vinicius-campaigns", daemon=True).start()
    threading.Thread(target=run_collection_queue, name="vinicius-receivables", daemon=True).start()
    threading.Thread(target=run_staff_push, name="vinicius-staff-push", daemon=True).start()
    print("")
    print("  Vinicius Molding")
    print("  Tienda    http://%s:%s" % (host, port))
    print("  Panel     http://%s:%s/#/login" % (host, port))
    print("  WhatsApp  vinculación con sesión iniciada")
    print("")
    print("  Detener: Ctrl+C")
    print("", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
        server.shutdown()
        if _bridge_proc is not None and _bridge_proc.poll() is None:
            _bridge_proc.terminate()


if __name__ == "__main__":
    main()
