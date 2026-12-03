"""Web Push registration and delivery for the installed field app."""

import base64
import hashlib
import json
import os
from urllib.parse import urlsplit


PROVIDERS = ("fcm.googleapis.com", "updates.push.services.mozilla.com", "push.services.mozilla.com",
             "push.apple.com", "notify.windows.com")


def subscription(value):
    if not isinstance(value, dict):
        raise ValueError("Suscripción inválida.")
    endpoint = value.get("endpoint", "")
    if not isinstance(endpoint, str) or not endpoint or len(endpoint) > 2048:
        raise ValueError("Suscripción inválida.")
    url = urlsplit(endpoint)
    host = url.hostname or ""
    if (url.scheme != "https" or url.port not in (None, 443) or url.username or url.password or url.fragment or
            not any(host == provider or host.endswith("." + provider) for provider in PROVIDERS)):
        raise ValueError("Este navegador no usa un proveedor de notificaciones compatible.")
    keys = value.get("keys")
    if not isinstance(keys, dict):
        raise ValueError("Suscripción inválida.")
    for key, size in (("p256dh", 65), ("auth", 16)):
        raw = keys.get(key)
        if not isinstance(raw, str) or not raw.isascii() or len(raw) > 120:
            raise ValueError("Suscripción inválida.")
        decoded = base64.b64decode(raw + "=" * (-len(raw) % 4), altchars=b"-_", validate=True)
        if len(decoded) != size:
            raise ValueError("Suscripción inválida.")
    clean = {"endpoint": endpoint, "keys": {key: keys[key] for key in ("p256dh", "auth")}}
    return hashlib.sha256(endpoint.encode()).hexdigest(), clean


def public_key(path):
    from cryptography.hazmat.primitives import serialization as wire
    from cryptography.hazmat.primitives.asymmetric import ec

    if path.is_file():
        key = wire.load_pem_private_key(path.read_bytes(), password=None)
    else:
        key = ec.generate_private_key(ec.SECP256R1())
        pem = key.private_bytes(wire.Encoding.PEM, wire.PrivateFormat.PKCS8, wire.NoEncryption())
        temporary = path.with_suffix(".tmp")
        with os.fdopen(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as handle:
            handle.write(pem)
        temporary.replace(path)
    point = key.public_key().public_bytes(wire.Encoding.X962, wire.PublicFormat.UncompressedPoint)
    return base64.urlsafe_b64encode(point).decode().rstrip("=")


def deliver(subscriber, event, key_path):
    from pywebpush import WebPushException, webpush

    try:
        webpush(subscription_info=subscriber, data=json.dumps(event, ensure_ascii=False),
                vapid_private_key=str(key_path), vapid_claims={"sub": "https://viniciusmolding.com"},
                ttl=1800, timeout=8)
    except WebPushException as err:
        if getattr(err.response, "status_code", 0) in (404, 410):
            return "expired"
        raise
    return "sent"
