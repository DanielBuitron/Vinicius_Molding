"""Import and export customer records as an Excel workbook."""

import base64
import binascii
import io
import unicodedata
import zipfile
import operations


COLUMNS = {
    "name": "Nombre", "documentType": "Tipo de documento", "document": "Número de documento",
    "phone": "Teléfono", "email": "Correo", "business": "Nombre comercial", "address": "Dirección",
    "department": "Departamento", "city": "Ciudad o municipio", "localityKind": "Tipo de población",
    "zone": "Zona", "contact": "Persona de contacto",
    "allowWhatsAppCampaigns": "Autoriza WhatsApp", "allowEmailCampaigns": "Autoriza correo",
}
REQUIRED_COLUMNS = ("name", "documentType", "document", "phone", "address", "city")
MAX_ROWS = 500


def normalized(value):
    value = unicodedata.normalize("NFKD", str(value or "").strip()).casefold()
    return "".join(letter for letter in value if not unicodedata.combining(letter))


def headers():
    lookup = {normalized(value): key for key, value in COLUMNS.items()}
    lookup.update({"documento": "document", "celular": "phone", "telefono celular": "phone",
                   "email": "email", "correo electronico": "email", "ciudad": "city",
                   "municipio": "city", "localidad": "city", "tipo de localidad": "localityKind",
                   "ciudad o pueblo": "localityKind", "nombres": "name"})
    return lookup


def cell_text(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def workbook_rows(encoded):
    from openpyxl import load_workbook
    from openpyxl.utils.exceptions import InvalidFileException
    if not isinstance(encoded, str) or len(encoded) > 930000:
        raise operations.OperationError(400, "El archivo Excel supera el tamaño permitido.")
    try:
        content = base64.b64decode(encoded, validate=True)
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            if len(archive.infolist()) > 128 or sum(item.file_size for item in archive.infolist()) > 8_000_000:
                raise ValueError("Tamaño excedido")
        book = load_workbook(io.BytesIO(content), read_only=True, data_only=True, keep_links=False)
        try:
            sheet = book.active
            if sheet is None or sheet.max_column and sheet.max_column > 64:
                raise ValueError("Hoja inválida")
            return list(sheet.iter_rows(min_row=1, max_row=MAX_ROWS + 2, max_col=min(sheet.max_column or 64, 64), values_only=True))
        finally:
            book.close()
    except (ValueError, TypeError, OSError, KeyError, binascii.Error, zipfile.BadZipFile, InvalidFileException) as exc:
        raise operations.OperationError(400, "Selecciona un archivo Excel .xlsx válido y usa la primera hoja.") from exc


def import_customers(store, actor, body):
    rows = workbook_rows(body.get("file"))
    mapping = headers()
    columns = [mapping.get(normalized(header)) for header in (rows[0] if rows else ())]
    missing = [COLUMNS[key] for key in REQUIRED_COLUMNS if key not in columns]
    if missing:
        raise operations.OperationError(400, "Faltan columnas: " + ", ".join(missing) + ".")
    if len(set(col for col in columns if col)) != sum(bool(col) for col in columns):
        raise operations.OperationError(400, "La primera fila contiene encabezados repetidos.")
    if len(rows) > MAX_ROWS + 1 and any(cell_text(cell) for cell in rows[-1]):
        raise operations.OperationError(400, f"Importa hasta {MAX_ROWS} clientes por archivo.")
    trial = {"users": store["users"], "fieldCustomers": list(store.get("fieldCustomers", [])),
             "operationsAudit": list(store.get("operationsAudit", []))}
    errors, imported = [], 0
    for number, values in enumerate(rows[1:MAX_ROWS + 1], 2):
        data = {field: cell_text(value) for field, value in zip(columns, values) if field}
        if not any(data.values()):
            continue
        data["documentType"] = data.get("documentType", "").upper()
        kind = normalized(data.get("localityKind")) or "ciudad"
        data["localityKind"] = "pueblo" if kind == "municipio" else kind
        data["business"] = data.get("business") or data.get("name")
        for field in ("allowWhatsAppCampaigns", "allowEmailCampaigns"):
            data[field] = normalized(data.get(field)) in ("si", "true", "1")
        try:
            operations.create_customer(trial, actor, data)
            imported += 1
        except operations.OperationError as exc:
            errors.append({"row": number, "message": str(exc)})
    preview = body.get("preview") is not False
    if not preview and imported:
        store["fieldCustomers"] = trial["fieldCustomers"]
        store["operationsAudit"] = trial["operationsAudit"]
    return {"accepted": imported, "errors": errors, "preview": preview}


def export_customers(customers):
    from openpyxl import Workbook
    from openpyxl.utils import get_column_letter
    book = Workbook()
    sheet = book.active
    sheet.title = "Clientes"
    sheet.append(list(COLUMNS.values()))
    sheet.freeze_panes = "E2"
    for index, heading in enumerate(COLUMNS.values(), 1):
        column = sheet.column_dimensions[get_column_letter(index)]
        column.width = max(len(heading) + 2, 20)
        column.number_format = "@"
    for customer in customers:
        site = (customer.get("sites") or [{}])[0]
        fields = {**customer, "business": site.get("name", ""), "address": site.get("address", ""),
                  "city": site.get("city", ""), "department": site.get("department", ""),
                  "localityKind": "Municipio" if site.get("kind") == "pueblo" else "Ciudad",
                  "zone": site.get("zone", ""), "contact": site.get("contact", "")}
        for key in ("allowWhatsAppCampaigns", "allowEmailCampaigns"):
            fields[key] = "Sí" if customer.get(key) else "No"
        sheet.append([cell_text(fields.get(key)) for key in COLUMNS])
        for cell in sheet[sheet.max_row]:
            cell.data_type = "s"
    stream = io.BytesIO()
    book.save(stream)
    return base64.b64encode(stream.getvalue()).decode("ascii")
