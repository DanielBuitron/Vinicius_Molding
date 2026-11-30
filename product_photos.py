"""Ordered product galleries and optimized uploads."""

import base64
import binascii
import hashlib
import io
import re
from contextlib import contextmanager

from PIL import Image, ImageOps, UnidentifiedImageError


MAX_PHOTOS = 8
DEFAULT_COVER = "assets/estudio/detalles/cera-moldeadora-envase.webp"
UPLOAD_DIR = "assets/product-uploads"
PHOTO_PATH = re.compile(r"assets/(?:[a-z0-9_-]+/)+[a-z0-9_.-]+\.(?:jpe?g|png|webp)", re.I)
DATA_PREFIX = re.compile(r"data:image/(?:jpe?g|png|webp);base64,", re.I)


def webp(image, side, quality):
    copy = image.copy()
    copy.thumbnail((side, side), Image.Resampling.LANCZOS)
    output = io.BytesIO()
    copy.save(output, "WEBP", quality=quality, method=4)
    return output.getvalue()


def decode_photo(value):
    prefix = DATA_PREFIX.match(value)
    if not prefix:
        raise ValueError("Selecciona una imagen JPG, PNG o WebP.")
    try:
        blob = base64.b64decode(value[prefix.end():], validate=True)
        with Image.open(io.BytesIO(blob)) as source:
            if source.format not in ("JPEG", "PNG", "WEBP") or source.width * source.height > 16_000_000:
                raise ValueError("Formato o dimensiones inválidas.")
            image = ImageOps.exif_transpose(source).convert("RGBA")
            full = webp(image, 1440, 88)
            thumb = webp(image, 480, 82)
    except (ValueError, OSError, binascii.Error, UnidentifiedImageError, Image.DecompressionBombError) as exc:
        raise ValueError("Una de las fotos no es válida o es demasiado grande.") from exc
    key = hashlib.sha256(full).hexdigest()[:32]
    return f"{UPLOAD_DIR}/{key}.webp", full, thumb


def whatsapp_image(source, cache_root):
    """Use a small JPEG for WhatsApp clients rather than a WebP sticker."""
    key = hashlib.sha256(source.read_bytes()).hexdigest()[:32]
    target = cache_root / "whatsapp-photos" / (key + ".jpg")
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(source) as image:
            image = image.convert("RGBA")
            image.thumbnail((840, 840), Image.Resampling.LANCZOS)
            flattened = Image.new("RGB", image.size, "#16141a")
            flattened.paste(image, mask=image.getchannel("A"))
            temporary = target.with_suffix(".tmp")
            try:
                flattened.save(temporary, format="JPEG", quality=85, optimize=True)
                temporary.replace(target)
            finally:
                temporary.unlink(missing_ok=True)
    return target


def prepare_album(web, body):
    """Validate the entire album before writing any files."""
    photos = body.get("photos")
    if "photos" not in body:
        legacy = body.get("image")
        if not isinstance(legacy, str) or not legacy.startswith("data:image"):
            return None, {}
        photos = [legacy]
    if not isinstance(photos, list) or not 1 <= len(photos) <= MAX_PHOTOS:
        raise ValueError(f"La galería debe tener de 1 a {MAX_PHOTOS} fotos.")
    gallery, uploads = [], {}
    for value in photos:
        if not isinstance(value, str):
            raise ValueError("La galería contiene una foto inválida.")
        if value.startswith("data:"):
            path, full, thumb = decode_photo(value)
            uploads[path] = full
            uploads[path.removesuffix(".webp") + "-480.webp"] = thumb
        else:
            path = value.split("?", 1)[0]
            if not PHOTO_PATH.fullmatch(path) or not (web / path).is_file():
                raise ValueError("Una de las fotos seleccionadas ya no está disponible.")
        if path not in gallery:
            gallery.append(path)
    return gallery, uploads


@contextmanager
def write_uploads(web, uploads):
    """Publish immutable files and undo new writes if the store fails."""
    created = []
    try:
        for path, data in uploads.items():
            target = web / path
            if target.exists():
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            pending = target.with_suffix(".tmp")
            try:
                pending.write_bytes(data)
                pending.replace(target)
            finally:
                pending.unlink(missing_ok=True)
            created.append(target)
        yield
    except BaseException:
        for target in created:
            target.unlink(missing_ok=True)
        raise
