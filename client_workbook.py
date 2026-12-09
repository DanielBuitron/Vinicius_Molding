"""Import and export customer records as an Excel workbook."""

import base64
import binascii
import io
import re
import unicodedata
import zipfile
import operations


COLUMNS = {
    "name": "Nombre", "documentType": "Tipo de documento", "document": "Número de documento",
    "phone": "Teléfono", "email": "Correo", "business": "Nombre comercial", "address": "Dirección",
    "department": "Departamento", "city": "Ciudad o municipio", "localityKind": "Tipo de población",
    "zone": "Zona", "contact": "Persona de contacto",
    "allowWhatsAppCampaigns": "Autoriza WhatsApp", "allowEmailCampaigns": "Autoriza correo",
    "verificationDigit": "Dígito de verificación", "phoneExtension": "Extensión del teléfono",
}
REQUIRED_COLUMNS = ("name", "documentType", "document", "phone", "address", "city")
MAX_ROWS = 3000
HEADER_ROWS = 25
MAX_SHEET_ROW = MAX_ROWS + HEADER_ROWS + 1
DOCUMENT_ALIASES = {
    "cedula de ciudadania": "CC", "cedula de extranjeria": "CE", "nit": "NIT",
    "permiso especial de permanencia pep": "PEP", "permiso especial de permanencia": "PEP",
    "tarjeta de identidad": "TI", "tarjeta de extranjeria": "TE",
    "documento de identificacion extranjero": "DE", "permiso por proteccion temporal": "PPT",
}


def normalized(value):
    value = unicodedata.normalize("NFKD", str(value or "").strip()).casefold()
    folded = "".join(letter for letter in value if not unicodedata.combining(letter))
    return " ".join(folded.split()).rstrip(".")


def headers():
    lookup = {normalized(value): key for key, value in COLUMNS.items()}
    lookup.update({"documento": "document", "celular": "phone", "telefono celular": "phone",
                   "email": "email", "correo electronico": "email", "ciudad": "city",
                   "municipio": "city", "localidad": "city", "tipo de localidad": "localityKind",
                   "ciudad o pueblo": "localityKind", "nombres": "name",
                   "nombre tercero": "name", "tipo de identificacion": "documentType",
                   "identificacion": "document", "digito verificacion": "verificationDigit",
                   "nombres contacto": "contact"})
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
            if sheet.max_row and sheet.max_row > MAX_SHEET_ROW:
                raise operations.OperationError(400, "Importa hasta 3.000 filas de clientes por archivo.")
            return list(sheet.iter_rows(max_row=sheet.max_row or MAX_SHEET_ROW,
                                        max_col=sheet.max_column or 64, values_only=True))
        finally:
            book.close()
    except (ValueError, TypeError, OSError, KeyError, binascii.Error, zipfile.BadZipFile, InvalidFileException) as exc:
        raise operations.OperationError(400, "Selecciona un archivo Excel .xlsx válido y usa la primera hoja.") from exc


def find_headers(rows):
    mapping = headers()
    best = REQUIRED_COLUMNS
    for index, row in enumerate(rows[:HEADER_ROWS]):
        names = [normalized(value) for value in row]
        columns = [mapping.get(name) for name in names]
        missing = [key for key in REQUIRED_COLUMNS if key not in columns]
        if not missing:
            recognized = [key for key in columns if key]
            if len(set(recognized)) != len(recognized):
                raise operations.OperationError(400, f"La fila {index + 1} contiene encabezados repetidos.")
            report = {"nombre tercero", "tipo de identificacion", "identificacion"}.issubset(names)
            return index, columns, report
        if len(missing) < len(best):
            best = missing
    raise operations.OperationError(400, "Faltan columnas: " + ", ".join(COLUMNS[key] for key in best) + ".")


def report_phone(value):
    match = re.fullmatch(r"(\d*)\s*-\s*(\d*)\s*-\s*(\d*)", value)
    if not match:
        return value, ""
    prefix, number, extension = match.groups()
    # The export uses a separate dialing prefix, main number and extension.
    if not prefix.strip("0") or (len(prefix) == 3 and len(number) == 10 and number.startswith("3")):
        prefix = ""
    return prefix + number, extension


def import_customers(store, actor, body):
    rows = workbook_rows(body.get("file"))
    heading, columns, third_party_report = find_headers(rows)
    trial = {"users": store["users"], "fieldCustomers": list(store.get("fieldCustomers", [])),
             "operationsAudit": list(store.get("operationsAudit", []))}
    errors, imported = [], 0
    for number, values in enumerate(rows[heading + 1:], heading + 2):
        data = {field: cell_text(value) for field, value in zip(columns, values) if field}
        if not any(data.values()):
            continue
        if third_party_report and normalized(data.get("name")).startswith("procesado en:") and len(set(filter(None, data.values()))) == 1:
            continue
        if imported + len(errors) >= MAX_ROWS:
            raise operations.OperationError(400, "Importa hasta 3.000 filas de clientes por archivo.")
        doc_type = data.get("documentType", "")
        data["documentType"] = DOCUMENT_ALIASES.get(normalized(doc_type), doc_type.upper())
        if third_party_report:
            data["phone"], data["phoneExtension"] = report_phone(data["phone"])
            if data["documentType"] != "NIT":
                data.pop("verificationDigit", None)
        kind = normalized(data.get("localityKind")) or "ciudad"
        data["localityKind"] = "pueblo" if kind == "municipio" else kind
        data["business"] = data.get("business") or data.get("name")
        for field in ("allowWhatsAppCampaigns", "allowEmailCampaigns"):
            data[field] = normalized(data.get(field)) in ("si", "true", "1")
        missing = [COLUMNS[key] for key in REQUIRED_COLUMNS if not data.get(key)]
        if missing:
            errors.append({"row": number, "message": "Completa " + ", ".join(missing) + "."})
            continue
        try:
            operations.create_customer(trial, actor, data, from_workbook=True)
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
