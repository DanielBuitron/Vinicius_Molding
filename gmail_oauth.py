"""Google authorization for the collection mailbox."""

import base64
import hashlib
import json
import os
import re
import secrets
import tempfile
import threading
import time
from email import policy
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


CALLBACK = "/api/auth/google-mail/callback"
SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send"
TOKEN_URL = "https://oauth2.googleapis.com/token"
SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
_lock = threading.Lock()
_access = {}


class WrongAccount(ValueError):
    pass


class Unavailable(ConnectionRefusedError):
    """Google did not receive a send request, or explicitly rejected it temporarily."""


def load(directory):
    try:
        return json.loads((directory / ".gmail-oauth.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def _save(directory, config):
    directory.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=directory, prefix=".gmail-oauth-", suffix=".json",
                                     encoding="utf-8", delete=False) as output:
        temporary = output.name
        try:
            json.dump(config, output)
            output.close()
            os.replace(temporary, directory / ".gmail-oauth.json")
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
    _access.pop(directory, None)


def configure(directory, credentials, email, redirect):
    client = credentials.get("web") if isinstance(credentials, dict) else None
    if not isinstance(client, dict):
        raise ValueError("Sube el JSON de un cliente de Google de tipo Aplicación web.")
    client_id = client.get("client_id")
    client_secret = client.get("client_secret")
    redirects = client.get("redirect_uris")
    if not isinstance(client_id, str) or not re.fullmatch(r"[A-Za-z0-9_.-]+\.apps\.googleusercontent\.com", client_id):
        raise ValueError("El identificador del cliente de Google no es válido.")
    if not isinstance(client_secret, str) or not re.fullmatch(r"[A-Za-z0-9_.-]{8,256}", client_secret):
        raise ValueError("El archivo debe contener el secreto del cliente OAuth de Google.")
    if not isinstance(email, str) or not re.fullmatch(r"[A-Za-z0-9_.+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", email):
        raise ValueError("Escribe el correo de Google que enviará los avisos.")
    if not isinstance(redirects, list) or redirect not in redirects:
        raise ValueError("Agrega la URL de redirección indicada al cliente de Google y vuelve a descargar el JSON.")
    values = {"client_id": client_id, "client_secret": client_secret, "email": email.lower()}
    with _lock:
        config = load(directory)
        if any(config.get(key) != value for key, value in values.items()):
            _save(directory, {**values, "version": secrets.token_urlsafe(24)})


def status(directory):
    config = load(directory)
    return {"configured": bool(config), "connected": bool(config.get("refresh_token")), "email": config.get("email", "")}


def sender(directory):
    config = load(directory)
    if not config.get("refresh_token"):
        return None
    return config["email"], config["version"]


def authorize(config, redirect, state, verifier):
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).decode("ascii").rstrip("=")
    return "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
        "client_id": config["client_id"], "redirect_uri": redirect,
        "scope": "openid email " + SEND_SCOPE, "response_type": "code",
        "login_hint": config["email"], "access_type": "offline", "prompt": "consent select_account",
        "state": state, "code_challenge": challenge, "code_challenge_method": "S256",
    })


def _token(config, **fields):
    body = urlencode({"client_id": config["client_id"], "client_secret": config["client_secret"], **fields}).encode()
    request = Request(TOKEN_URL, data=body, headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urlopen(request, timeout=12) as response:
        return json.load(response)


def exchange(config, code, redirect, verifier):
    token = _token(config, grant_type="authorization_code", code=code, redirect_uri=redirect, code_verifier=verifier)
    if not token.get("refresh_token") or SEND_SCOPE not in token.get("scope", "").split():
        raise ValueError("Se requiere el permiso para enviar correo de Gmail.")
    request = Request("https://openidconnect.googleapis.com/v1/userinfo",
                      headers={"Authorization": "Bearer " + token["access_token"]})
    with urlopen(request, timeout=12) as response:
        account = json.load(response)
    if account.get("email_verified") is not True or account.get("email", "").lower() != config["email"]:
        raise WrongAccount()
    return token["refresh_token"]


def connect(directory, version, refresh_token):
    with _lock:
        config = load(directory)
        if config.get("version") != version:
            return False
        _save(directory, {**config, "version": secrets.token_urlsafe(24), "refresh_token": refresh_token})
        return True


def _access_token(directory, version):
    with _lock:
        config = load(directory)
        if config.get("version") != version or not config.get("refresh_token"):
            raise Unavailable("Vuelve a conectar el correo en la agenda de cobros.")
        cached = _access.get(directory)
        if cached and cached[0] == version and cached[2] > time.monotonic():
            return cached[1]
    try:
        result = _token(config, grant_type="refresh_token", refresh_token=config["refresh_token"])
        token = result["access_token"]
        # Leave a margin for requests in flight near the token expiry.
        expires = time.monotonic() + max(0, int(result.get("expires_in", 3600)) - 60)
    except HTTPError as error:
        if error.code in (400, 401) and _error_has(error, "invalid_grant", "invalid_client", "unauthorized_client"):
            with _lock:
                current = load(directory)
                if current.get("version") == version:
                    current.pop("refresh_token", None)
                    _save(directory, current)
        raise Unavailable("No se pudo renovar la autorización de Google.") from None
    except (OSError, ValueError, KeyError):
        raise Unavailable("No se pudo renovar la autorización de Google.") from None
    with _lock:
        if load(directory).get("version") != version:
            raise Unavailable("Cambió la conexión de Google.")
        _access[directory] = (version, token, expires)
    return token


def _error_has(error, *reasons):
    with error:
        body = error.read(8192)
    return any(b'"' + reason.encode("ascii") + b'"' in body for reason in reasons)


def send(directory, version, message):
    raw = base64.urlsafe_b64encode(message.as_bytes(policy=policy.SMTP)).decode("ascii").rstrip("=")
    payload = json.dumps({"raw": raw}).encode()
    token = _access_token(directory, version)
    request = Request(SEND_URL, data=payload, headers={
        "Authorization": "Bearer " + token, "Content-Type": "application/json",
    })
    try:
        with urlopen(request, timeout=20):
            return
    except HTTPError as error:
        if error.code == 401:
            with _lock:
                if (_access.get(directory) or (None,))[0] == version:
                    _access.pop(directory)
            error.close()
            raise Unavailable("Gmail requiere renovar la autorización.") from None
        if error.code == 429 or (error.code == 403 and _error_has(
                error, "accessNotConfigured", "SERVICE_DISABLED", "userRateLimitExceeded", "rateLimitExceeded", "dailyLimitExceeded")):
            error.close()
            raise Unavailable("Gmail no está listo para enviar en este momento.") from None
        error.close()
        if error.code < 500:
            raise ValueError("Gmail rechazó el correo.") from None
        raise OSError("Gmail no confirmó el envío.") from None
    except URLError:
        raise OSError("Gmail no confirmó el envío.") from None
