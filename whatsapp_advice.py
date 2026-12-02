"""Grounded, read-only answers for WhatsApp product and store questions."""

import json
import os
import re
import urllib.error
import urllib.request


ADVICE = re.compile(r"\b(sirve[n]?|uso[s]?|usa[r]?|aplic[a-z]*|funciona|recomiend[a-z]*|sugier[a-z]*|conviene|beneficio[s]?|ingredientes|contiene|para que|cual|que prefieres|busco)\b")
HEALTH = re.compile(r"\b(alergia[s]?|irrit[a-z]*|heridas?|dermatitis|embaraz[a-z]*|alopecia|tratamiento medico|medicament[a-z]*)\b")
STYLING = {
    "cera-brillo": "Sirve para moldear y dar definición con brillo medio. Trabaja una pequeña cantidad entre las palmas y distribúyela sobre el cabello seco o semiseco. Añade un poco más si necesitas fijación.",
    "cera-fibra": "Da textura y un acabado húmedo. Distribuye una pequeña cantidad entre las manos y aplícala al cabello semiseco, definiendo con los dedos.",
    "pasta": "Ayuda a marcar secciones y peinados con estructura. Trabaja poca cantidad entre las palmas y aplica de medios a puntas sobre cabello seco.",
    "pomada": "Ayuda a controlar el peinado y deja un acabado mate. Empieza con poca cantidad, repártela entre las palmas y da forma al cabello seco.",
    "gel-cubre-canas": "Ayuda a disimular visualmente las canas y deja un acabado húmedo. Sigue las instrucciones de la etiqueta para aplicar una cantidad pequeña en las zonas deseadas.",
    "cera-kids": "Sirve para peinar con fijación suave. Sigue las indicaciones y la edad recomendada en la etiqueta.",
}


def advice_question(question):
    return bool(ADVICE.search(question) or HEALTH.search(question))


def recommendation(question):
    choices = (
        (r"\b(caspa|anticaspa)\b", "shampoo-carbon"),
        (r"\b(nino[s]?|nina[s]?|infantil|kids)\b", "cera-kids"),
        (r"\b(mate|sin brillo|natural|fino|fina|delgado)\b", "pomada"),
        (r"\b(rizad[oa]|rizo[s]?|ondulad[oa]|textura|humedo)\b", "cera-fibra"),
        (r"\b(estructura|peinado marcado|fijacion fuerte)\b", "pasta"),
        (r"\b(brillo|moldear|fijacion|cera)\b", "cera-brillo"),
        (r"\b(barba|bigote)\b", "serum-barba"),
    )
    return next((product for pattern, product in choices if re.search(pattern, question)), "")


def store_answer(question):
    if re.search(r"\b(envio[s]?|envian|envias|entreg[a-z]*|domicilio[s]?|despacho)\b", question):
        return "Coordinamos los envíos desde Cali. Dime tu ciudad o municipio y te ayudamos a confirmar la cobertura, el costo y el tiempo de entrega."
    if re.search(r"\b(pago[s]?|pagar|tarjeta[s]?|transferencia|contraentrega)\b", question):
        return "Puedes revisar el catálogo, armar el carrito y enviarnos el pedido por WhatsApp. El equipo te confirma los medios de pago disponibles para ese pedido."
    if re.search(r"\b(ubicacion|direccion|tienda fisica|donde quedan|de donde son)\b", question):
        return "Vinicius Molding atiende desde Cali. Si buscas retiro o entrega, dime en qué ciudad estás y te orientamos."
    if re.search(r"\b(devolucion|garantia|reclamo|queja|pedido no llega)\b", question):
        return "Puedo ayudarte a canalizar esa consulta. Escríbeme «asesor» y ten a mano la referencia de tu pedido."
    if re.search(r"\b(horario|abren|atienden)\b", question):
        return "Puedes dejar tu consulta por este WhatsApp. Si quieres confirmar horarios de atención o entrega, escribe «asesor»."
    return ""


def product_answer(question, products, explicit, context):
    if HEALTH.search(question):
        return ("Si tienes sensibilidad, irritación o una condición del cuero cabelludo, revisa la etiqueta y consulta con un profesional "
                "antes de aplicar el producto. Si me dices el nombre exacto, puedo ayudarte a revisar sus ingredientes."), None
    if re.search(r"\bseda\b", question) and not any("seda" in (item.get("name") or "").casefold() for item in products):
        return ("¿Te refieres a la cera moldeadora o a un producto que dice «seda» en la etiqueta? "
                "Si me das el nombre exacto, te explico para qué sirve."), None
    by_id = {row["id"]: row for row in products}
    target = explicit or context or by_id.get(recommendation(question))
    if not target:
        return ("Con gusto te oriento. Cuéntame si buscas textura, un acabado mate, brillo o más fijación y cómo es tu cabello."), None
    name = target["name"]
    ingredients = target.get("ingredients") or []
    if re.search(r"\b(ingredientes|contiene)\b", question) and ingredients:
        return f"{name} incluye {', '.join(ingredients)}. Puedes revisar el listado completo en la etiqueta.", target
    if "minoxidil" in (target["id"] + name).casefold() and advice_question(question):
        return (f"{name} contiene minoxidil. Revisa la concentración y las instrucciones de la etiqueta. "
                "Para decidir si es adecuado para ti o cómo incorporarlo a un tratamiento, consulta con un profesional."), target
    usage = STYLING.get(target["id"]) or target.get("summary") or target.get("description")
    if not usage:
        return f"Puedo ayudarte a identificar {name}. Para el modo de uso exacto, sigue las indicaciones de la etiqueta.", target
    if re.search(r"\b(fino|fina|delgado)\b", question) and target["id"] in STYLING:
        usage += " Si tu cabello es fino, comienza con muy poca cantidad para evitar que pierda volumen."
    elif re.search(r"\b(grueso|gruesa|abundante)\b", question) and target["id"] in STYLING:
        usage += " Si tu cabello es abundante, aplícala en secciones pequeñas para repartirla bien."
    return f"{name}. {usage.strip()}", target


def facts(products, selected_id=None):
    rows = [row for row in products if row.get("active", True)]
    rows.sort(key=lambda row: row["id"] != selected_id)
    return [{"name": row.get("name"), "size": row.get("size"), "finish": row.get("finish"),
             "summary": (row.get("summary") or "")[:225], "price_cop": row.get("price"),
             "available": bool(row.get("stock", 0))} for row in rows[:28]]


def model_reply(question, product_facts, fallback):
    token = os.environ.get("VM_OPENAI_API_KEY")
    if not token:
        return fallback
    question = re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\+?\d[\d .()-]{6,}\d", "[dato omitido]", question)
    body = {
        "model": os.environ.get("VM_OPENAI_MODEL", "gpt-4.1-mini"),
        "store": False,
        "max_output_tokens": 180,
        "instructions": ("Eres el asistente de Vinicius Molding en Cali. Responde en español colombiano con amabilidad y hasta 3 frases. "
                         "Usa únicamente los datos del catálogo adjunto. No inventes envíos, horarios, propiedades médicas, precios ni existencias. "
                         "No ejecutas acciones ni recibes datos personales. Si falta información, haz una pregunta breve o ofrece un asesor."),
        "input": json.dumps({"consulta": question[:420], "catalogo": product_facts}, ensure_ascii=False),
    }
    request = urllib.request.Request("https://api.openai.com/v1/responses", method="POST",
                                     data=json.dumps(body).encode("utf-8"), headers={
                                         "Content-Type": "application/json", "Authorization": "Bearer " + token})
    try:
        with urllib.request.urlopen(request, timeout=7) as result:
            data = json.load(result)
        parts = [part.get("text", "") for item in data.get("output", []) for part in item.get("content", [])
                 if item.get("type") == "message" and part.get("type") == "output_text"]
        return " ".join(parts).strip()[:850] or fallback
    except (OSError, ValueError, TypeError, urllib.error.URLError):
        return fallback
