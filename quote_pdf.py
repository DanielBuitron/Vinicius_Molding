"""Branded, print-safe Vinicius quotation."""

from datetime import timedelta, timezone
from xml.sax.saxutils import escape

from PIL import Image as RasterImage
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


INK = HexColor("#141216")
MUTED = HexColor("#55535C")
RED = HexColor("#C51E32")
RULE = HexColor("#E5E0E0")
WIDTH = A4[0] - 96


def render_quote(output, rows, reference, name, phone, date, logo, photo_for, money, total):
    doc = SimpleDocTemplate(str(output), pagesize=A4, leftMargin=42, rightMargin=42,
                            topMargin=113, bottomMargin=76, title=f"Cotización {reference}", author="Vinicius Molding")
    body = ParagraphStyle("quote-body", fontName="Helvetica", fontSize=10, leading=14, textColor=INK)
    heading = ParagraphStyle("quote-heading", parent=body, fontName="Helvetica-Bold", fontSize=12, leading=15)
    caption = ParagraphStyle("quote-caption", parent=body, fontSize=9, leading=12, textColor=MUTED)
    left, right = 48, A4[0] - 48
    height = A4[1]

    def frame(canvas, document):
        canvas.saveState()
        canvas.setFillColor(INK)
        canvas.rect(0, height - 89, A4[0], 89, fill=1, stroke=0)
        canvas.setFillColor(RED)
        canvas.rect(0, height - 5, A4[0], 5, fill=1, stroke=0)
        if logo.is_file():
            canvas.drawImage(str(logo), left, height - 67, width=118, height=43, preserveAspectRatio=True, mask="auto", anchor="w")
        else:
            canvas.setFillColor(white)
            canvas.setFont("Helvetica-Bold", 13)
            canvas.drawString(left, height - 50, "VINICIUS MOLDING")
        canvas.setFillColor(white)
        canvas.setFont("Helvetica-Bold", 21)
        canvas.drawRightString(right, height - 42, "Cotización")
        canvas.setFillColor(HexColor("#EFE5E5"))
        canvas.setFont("Helvetica", 10)
        canvas.drawRightString(right, height - 62, reference)
        canvas.setStrokeColor(RULE)
        canvas.line(left, 61, right, 61)
        canvas.setFillColor(INK)
        canvas.setFont("Helvetica-Bold", 9)
        canvas.drawString(left, 45, "Vinicius Molding  ·  Cali, Valle del Cauca")
        canvas.drawRightString(right, 45, str(document.page))
        canvas.setFont("Helvetica", 9)
        canvas.setFillColor(MUTED)
        for x, label, url in ((left, "viniciusmolding.com", "https://viniciusmolding.com/"),
                              (left + 125, "Instagram · @viniciusmolding", "https://www.instagram.com/viniciusmolding/"),
                              (left + 304, "TikTok · @viniciusmolding", "https://www.tiktok.com/@viniciusmolding")):
            canvas.drawString(x, 29, label)
            canvas.linkURL(url, (x, 26, x + canvas.stringWidth(label, "Helvetica", 9), 40))
        canvas.restoreState()

    issued = date.astimezone(timezone(timedelta(hours=-5))).strftime("%d/%m/%Y · %I:%M %p")
    customer = escape(name or "Cliente de WhatsApp")
    identity = [Paragraph(customer, heading),
                Paragraph(("WhatsApp · +" + escape(phone)) if phone else "Pedido por WhatsApp", caption)]
    meta = Table([[identity, Paragraph("Fecha de emisión<br/>" + issued, caption)]],
                 colWidths=[WIDTH - 162, 162], hAlign="LEFT")
    meta.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"),
                              ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    story = [meta, Spacer(1, 17)]
    grid = [["Foto", "Producto", "Cant.", "Unitario", "Subtotal"]]
    for row in rows:
        photo = photo_for(row)
        thumbnail = ""
        if photo:
            try:
                thumbnail = Image(photo, width=50, height=50, kind="bound", mask="auto")
            except (OSError, ValueError):
                pass
        product_name = Paragraph(escape(row["name"]), heading)
        details = " · ".join(escape(str(row.get(key) or "")) for key in ("size", "sku") if row.get(key))
        qty, price = row["qty"], row["price"]
        grid.append([thumbnail, [product_name, Paragraph(details, caption)] if details else product_name,
                     str(qty), money(price), money(qty * price)])
    table = Table(grid, colWidths=[66, WIDTH - 272, 49, 78, 79], repeatRows=1, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), INK),
        ("TEXTCOLOR", (0, 0), (-1, 0), white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (2, 0), (2, -1), "CENTER"),
        ("ALIGN", (3, 0), (-1, -1), "RIGHT"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, HexColor("#F8F5F4")]),
        ("LINEBELOW", (0, 1), (-1, -1), .5, RULE),
    ]))
    summary = Table([["TOTAL  ·  COP", money(total)]], colWidths=[WIDTH - 162, 162])
    summary.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), RED),
                                 ("TEXTCOLOR", (0, 0), (-1, -1), white),
                                 ("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"),
                                 ("FONTSIZE", (0, 0), (-1, -1), 13),
                                 ("ALIGN", (1, 0), (1, 0), "RIGHT"),
                                 ("LEFTPADDING", (0, 0), (-1, -1), 12),
                                 ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                                 ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
                                 ("TOPPADDING", (0, 0), (-1, -1), 12)]))
    story += [table, KeepTogether([Spacer(1, 12), summary, Spacer(1, 13),
              Paragraph("Un asesor se comunicará contigo para confirmar el contacto, la disponibilidad y los datos de envío.", body)])]
    doc.build(story, onFirstPage=frame, onLaterPages=frame)


def thumbnail(path, buffer):
    with RasterImage.open(path) as source:
        image = source.convert("RGBA")
    image.thumbnail((240, 240), RasterImage.Resampling.LANCZOS)
    background = RasterImage.new("RGBA", image.size, "#eae3d8")
    background.alpha_composite(image)
    background.convert("RGB").save(buffer, format="JPEG", quality=86)
    buffer.seek(0)
    return buffer
