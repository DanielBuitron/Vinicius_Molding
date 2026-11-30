"""Private, bounded media uploads for campaign drafts."""

import base64
import binascii
import json
import re
import time
from pathlib import Path

from PIL import Image

from operations import OperationError


MAX_FILES = 8
MAX_TOTAL = 18_000_000
MAX_PART = 640_000
FORMATS = {
    ".jpg": ("image/jpeg", 5_000_000, "JPEG"),
    ".jpeg": ("image/jpeg", 5_000_000, "JPEG"),
    ".png": ("image/png", 5_000_000, "PNG"),
    ".mp4": ("video/mp4", 16_000_000, None),
}
FILE_ID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")


def valid_id(value):
    return isinstance(value, str) and FILE_ID.fullmatch(value)


def read_details(folder, key):
    filename = folder / (key + ".json")
    return json.loads(filename.read_text(encoding="utf-8")) if filename.is_file() else None


def save_details(folder, key, details):
    pending = folder / (key + ".tmp")
    canonic = folder / (key + ".json")
    pending.write_text(json.dumps(details, ensure_ascii=False), encoding="utf-8")
    pending.chmod(0o600)
    pending.replace(canonic)


def content_matches(file, image_format):
    try:
        if image_format:
            with Image.open(file) as image:
                if image.format != image_format or image.width * image.height > 24_000_000:
                    return False
                image.verify()
            return True
        total = file.stat().st_size
        with file.open("rb") as handle:
            position, boxes = 0, set()
            for _ in range(1024):
                handle.seek(position)
                header = handle.read(8)
                if len(header) != 8:
                    break
                length = int.from_bytes(header[:4], "big")
                kind = header[4:]
                minimum = 8
                if length == 1:
                    minimum = 16
                    length = int.from_bytes(handle.read(8), "big")
                elif length == 0:
                    length = total - position
                if length < minimum or position + length > total:
                    return False
                if length > minimum:
                    boxes.add(kind)
                position += length
            return position == total and {b"ftyp", b"moov", b"mdat"} <= boxes
    except (ValueError, OSError, SyntaxError, Image.DecompressionBombError):
        return False


def upload_part(folder, actor, body):
    key, name = body.get("uploadId"), body.get("name")
    offset, total = body.get("offset"), body.get("total")
    encoded = body.get("chunk")
    if (not valid_id(key) or not isinstance(name, str) or not 1 <= len(name) <= 120 or
            re.search(r"[/\\\x00-\x1f\x7f]", name) or type(offset) is not int or type(total) is not int):
        raise OperationError(400, "Revisa los datos del archivo.")
    format_info = FORMATS.get(Path(name).suffix.lower())
    if not format_info:
        raise OperationError(400, "Selecciona fotos JPG o PNG, o videos MP4.")
    mime, limit, image_format = format_info
    if not 0 <= offset < total <= limit:
        raise OperationError(400, "El archivo supera el límite de su formato.")
    if not isinstance(encoded, str) or len(encoded) > (MAX_PART + 2) // 3 * 4:
        raise OperationError(400, "El fragmento del archivo es inválido.")
    try:
        chunk = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise OperationError(400, "El fragmento del archivo es inválido.") from None
    if not chunk or len(chunk) > MAX_PART or offset + len(chunk) > total:
        raise OperationError(400, "El tamaño del fragmento no coincide.")

    details = read_details(folder, key)
    if details is None:
        if offset:
            raise OperationError(409, "La carga expiró. Vuelve a seleccionar el archivo.")
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        details = {"owner": actor["id"], "name": name, "size": total, "mime": mime, "complete": False}
        save_details(folder, key, details)
    elif details["owner"] != actor["id"]:
        raise OperationError(404, "No se encontró el archivo.")
    elif (name, total) != (details["name"], details["size"]):
        raise OperationError(409, "Los datos del archivo cambiaron. Vuelve a seleccionarlo.")

    file = media_file(folder, key)
    current = file.stat().st_size if file.is_file() else 0
    if offset < current and offset + len(chunk) <= current:
        with file.open("rb") as stored:
            stored.seek(offset)
            if stored.read(len(chunk)) != chunk:
                raise OperationError(409, "El archivo cambió durante la carga.")
    elif offset == current:
        with file.open("ab") as target:
            target.write(chunk)
        file.chmod(0o600)
        current += len(chunk)
    else:
        raise OperationError(409, "La carga se desincronizó. Vuelve a seleccionar el archivo.")

    if current == total and not details["complete"]:
        if not content_matches(file, image_format):
            file.unlink(missing_ok=True)
            (folder / (key + ".json")).unlink(missing_ok=True)
            raise OperationError(400, "El contenido del archivo no coincide con un JPG, PNG o MP4 válido.")
        details["complete"] = True
        save_details(folder, key, details)
    return {"offset": current, "complete": details["complete"]}


def resolve_media(folder, actor, keys):
    if not isinstance(keys, list) or len(keys) > MAX_FILES or not all(valid_id(key) for key in keys):
        raise OperationError(400, f"Selecciona hasta {MAX_FILES} archivos.")
    if len(set(keys)) != len(keys):
        raise OperationError(400, "La campaña contiene archivos repetidos.")
    attachments = []
    for key in keys:
        info = read_details(folder, key)
        file = media_file(folder, key)
        if not info or info["owner"] != actor["id"] or not info["complete"] or not file.is_file() or file.stat().st_size != info["size"]:
            raise OperationError(400, "Uno de los archivos no ha terminado de cargar o ya no está disponible.")
        attachments.append({"id": key, "name": info["name"], "size": info["size"], "mime": info["mime"]})
    if sum(item["size"] for item in attachments) > MAX_TOTAL:
        raise OperationError(400, "El total de los archivos no puede superar 18 MB.")
    return attachments


def media_file(folder, key):
    return folder / (key + ".part")


def reap_drafts(folder, jobs):
    in_use = {item["id"] for job in jobs if any(row["state"] in ("pendiente", "enviando") for row in job["recipients"])
              for item in job.get("attachments", [])}
    cutoff = time.time() - 86400
    for record in folder.glob("*.json"):
        if not valid_id(record.stem) or record.stem in in_use:
            continue
        file = media_file(folder, record.stem)
        last_write = max(record.stat().st_mtime, file.stat().st_mtime if file.is_file() else 0)
        if last_write < cutoff:
            file.unlink(missing_ok=True)
            record.unlink(missing_ok=True)
