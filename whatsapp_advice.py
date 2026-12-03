"""Grounded, read-only answers for WhatsApp product and store questions."""

import json
import os
import re
import urllib.error
import urllib.request


ADVICE = re.compile(r"\b(sirven?|usos?|usar?|aplic[a-z]*|funciona(?:ria)?|recomiend[a-z]*|sugier[a-z]*|conviene|beneficios?|ingredientes|contiene|para que|cual|que prefieres|busco|diferencias?|compara[r]?|es buen[oa]|me ayuda)\b")
HEALTH = re.compile(
    r"\b(alergias?|irrit[a-z]*|heridas?|dermatitis|embaraz[a-z]*|lactancia|alopecia|infeccion|tratamiento medico|"
    r"medicament[a-z]*|parches sin (?:pelo|cabello)|(?:pelo|cabello) a mechones|caida (?:brusca|repentina)|"
    r"zonas calvas|huecos en (?:la cabeza|el cabello)|dolor en el cuero cabelludo)\b"
)
STYLING = {
    "cera-brillo": ("Da forma y definición con brillo medio.",
                    "Trabaja una pequeña cantidad entre las palmas y distribúyela sobre el cabello seco o semiseco."),
    "cera-fibra": ("Marca la textura con un acabado húmedo.",
                   "Distribuye una pequeña cantidad entre las manos y aplícala al cabello semiseco, definiendo con los dedos."),
    "pasta": ("Ayuda a marcar secciones y peinados con estructura. Su acabado es brillante.",
              "Trabaja poca cantidad entre las palmas y aplica de medios a puntas sobre cabello seco."),
    "pomada": ("Ayuda a controlar el peinado y deja un acabado mate.",
               "Empieza con poca cantidad, repártela entre las palmas y da forma al cabello seco."),
    "gel-cubre-canas": ("Ayuda a disimular visualmente las canas y deja un acabado húmedo.",
                        "Sigue las instrucciones de la etiqueta para aplicar una cantidad pequeña en las zonas deseadas."),
    "cera-kids": ("Sirve para peinar con fijación suave.", "Sigue las indicaciones y la edad recomendada en la etiqueta."),
}
COSMETIC_USE = {
    "shampoo-proteccion": "Está pensado para el cuidado del cabello que se debilita o se parte. Por ejemplo, durante el lavado distribúyelo suavemente con las yemas y enjuaga según la etiqueta.",
    "shampoo-carbon": "Es un shampoo para la limpieza del cuero cabelludo con exceso de grasa o escamas. Por ejemplo, aplícalo durante el lavado, masajea suavemente y enjuaga según la etiqueta.",
    "tonico": "Es un producto de cuidado cosmético del cuero cabelludo. Úsalo en las zonas indicadas en la etiqueta y sigue sus instrucciones.",
    "serum-barba": "Ayuda a suavizar y arreglar la barba. Por ejemplo, después de lavarla, distribuye el producto según la etiqueta y péinala en la dirección del vello.",
    "ducha-intima": "Es para la limpieza íntima externa. Por ejemplo, úsala durante la ducha siguiendo las indicaciones del envase y enjuaga.",
    "shaving-gel": "Facilita el deslizamiento de la cuchilla. Por ejemplo, extiéndelo sobre la zona de afeitado humedecida y enjuaga al terminar.",
    "splash": "Es un splash corporal con eucalipto y mentol. Por ejemplo, úsalo como paso final después de la ducha, sobre la zona que indica la etiqueta.",
    "kit-restaurador": "Incluye shampoo de protección capilar y tónico orgánico. El shampoo es para el lavado y el tónico es un paso separado de cuidado cosmético, según sus respectivas etiquetas.",
}
NEEDS = (
    ("caida", r"\b(caida|anticaida|quiebre|pelo quebradizo|cabello quebradizo|se me cae|se cae el (?:pelo|cabello)|"
     r"perdiendo (?:el )?(?:pelo|cabello|densidad)|pierdo (?:el )?(?:pelo|cabello)|el (?:pelo|cabello) se (?:cae|parte)|"
     r"se (?:me )?(?:parte|quiebra|rompe) el (?:pelo|cabello)|(?:menos|perdida de) densidad|pelitos cortos)\b", "shampoo-proteccion"),
    ("cuero_cabelludo", r"\b(caspa|anticaspa|escamas|grasa|engras[a-z]*|(?:pelo|cabello|cuero cabelludo) gras[oa]|raices grasas)\b", "shampoo-carbon"),
    ("afeitado", r"\b(afeitar|afeitado|afeito|rasurar|rasurado|cuchilla)\b", "shaving-gel"),
    ("higiene", r"\b(higiene intima|bano intimo|ducha intima|limpieza intima)\b", "ducha-intima"),
    ("barba", r"\b(barba|bigote)\b", "serum-barba"),
    ("cuerpo", r"\b(splash|refrescar el cuerpo|aroma para el cuerpo|aroma corporal)\b", "splash"),
    ("kids", r"\b(ninos?|ninas?|infantil|kids)\b", "cera-kids"),
    ("canas", r"\b(canas|cubrecanas)\b", "gel-cubre-canas"),
    ("mate", r"\b(mate|sin brillo|acabado natural)\b", "pomada"),
    ("textura", r"\b(rizad[oa]s?|rizos?|ondulad[oa]s?|textura|acabado humedo|efecto mojado)\b", "cera-fibra"),
    ("fijacion", r"\b(estructura|peinado marcado|fijacion (?:fuerte|alta)|(?:cabello|pelo|peinado) firme|firme y moldead[oa]|"
     r"no me dura el peinado|mi peinado no dura|que (?:me )?aguante el peinado|que el peinado dure)\b", "pasta"),
    ("brillo", r"\b(brillo medio|con brillo|moldear|moldead[oa]|dar forma|fijacion|definicion|peinarme|controlar el peinado)\b", "cera-brillo"),
    ("mate", r"\b(cabello fino|pelo fino|cabello delgado)\b", "pomada"),
)
NO_PHOTO = re.compile(r"\b(?:no (?:tengo|quiero|puedo (?:mandar|enviar|tomar))|sin) (?:una |la )?(?:foto|fotos|imagen|imagenes)\b")
COMBINE = re.compile(r"\b(?:combin[a-z]*|complement[a-z]*|(?:armar|quiero|una|que) rutina|usar juntos|en que orden)\b")
ALTERNATIVES = re.compile(
    r"\b(?:otr[oa]s? (?:productos?|opcion(?:es)?|alternativas?|me sirve[n]?|me recomiendas?)|"
    r"(?:que|cuales) mas|(?:que|cual(?:es)?) otr[ao]s? (?:tienen?|sirve[n]?|recomiendas?|hay|puedo usar)|"
    r"(?:alguna|algun|hay) otr[oa]s?|algo distinto|algo diferente|alternativas?)\b|^(?:y )?otr[oa]s?$"
)
STYLE_CHOICES = re.compile(r"\b(?:que productos|cuales|varias opciones|opciones|alternativas|que mas)\b")
STYLE_GOAL = re.compile(r"\b(?:peinado|peinar(?:me|lo|la)?|arreglar(?:me)? el cabello)\b")
STYLE_ORDER = {
    "peinado": ("cera-brillo", "pomada", "pasta", "cera-fibra"),
    "fijacion": ("pasta", "pomada", "cera-brillo", "cera-fibra"),
    "mate": ("pomada", "cera-brillo", "pasta", "cera-fibra"),
    "brillo": ("cera-brillo", "pasta", "cera-fibra", "pomada"),
    "textura": ("cera-fibra", "cera-brillo", "pasta", "pomada"),
}
CONTINUE = re.compile(r"\b(?:se (?:me )?(?:parte|quiebra|rompe)|sale de raiz|desde la raiz|tambien cae|"
                      r"como (?:lo|la|se) (?:us[oa]|aplic[oa]))\b")
PROBLEM = re.compile(r"\b(?:tengo|sufro|problemas?|busco|se me|me preocupa|necesito algo|que productos?)\b")
GUIDED_PRODUCT = re.compile(r"\b(?:minoxidil|derm[ao]roller|microagujas)\b", re.I)
PREVIOUS_USE = re.compile(r"\b(?:como|cuando|donde) (?:lo|la|se) (?:uso|usa|aplico|aplica)\b")


def advice_question(question):
    return bool(ADVICE.search(question) or HEALTH.search(question))


def advice_context(question, matched, previous=None):
    topic = next((key for key, pattern, _ in NEEDS if re.search(pattern, question)), None)
    if not topic and not matched and STYLE_GOAL.search(question) and (advice_question(question) or STYLE_CHOICES.search(question)):
        topic = previous if previous in STYLE_ORDER else "peinado"
    followup = bool(NO_PHOTO.search(question) or COMBINE.search(question) or ALTERNATIVES.search(question)
                    or (previous and CONTINUE.search(question)))
    if (topic and (not matched or PROBLEM.search(question))) or followup:
        return topic or previous, True
    return topic, advice_question(question) or bool(re.search(r"\bseda\b", question))


def guided_product(product):
    if not product:
        return False
    keys = (product.get("id"), product.get("name"), product.get("description"), *(product.get("ingredients") or []))
    return any(GUIDED_PRODUCT.search(str(value or "")) for value in keys)


def available_product(by_id, pid):
    product = by_id.get(pid)
    return product if product and product.get("active", True) and product.get("stock") != 0 else None


def styling_recommendations(question, products, topic, shown):
    order = STYLE_ORDER.get(topic)
    alternatives = ALTERNATIVES.search(question)
    if not order or COMBINE.search(question):
        return None
    by_id = {item["id"]: item for item in products}
    if not (alternatives or STYLE_CHOICES.search(question) or
            (topic == "peinado" and STYLE_GOAL.search(question)) or
            (topic != "peinado" and not available_product(by_id, order[0]))):
        return None
    options = [product for pid in order if (product := available_product(by_id, pid))]
    if not options:
        return "Por ahora no tengo un producto de peinado disponible. ¿Quieres que te comunique con un asesor?", []
    if alternatives:
        options = [product for product in options if product["id"] not in shown]
        if not options:
            return "Ya vimos las opciones disponibles. ¿Prefieres que te ayude a escoger según la fijación o el acabado?", []
    options = options[:2]
    lines = [f"• {product['name']}: {STYLING[product['id']][0]}" for product in options]
    lead = "También te puede servir:" if len(options) == 1 else "Para tu peinado, te pueden servir:"
    return lead + "\n" + "\n".join(lines) + "\n\n¿Cuál te gustaría probar?", options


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


def hair_advice(question, by_id):
    if re.search(r"\b(?:desde la raiz|sale de raiz|menos densidad|perdiendo (?:el )?(?:pelo|cabello|densidad))\b", question):
        return ("Si notas menos densidad o se desprenden cabellos completos, lo más útil es que dermatología revise la causa. "
                "Mientras tanto, lava con suavidad, seca sin frotar y evita los peinados tirantes.", None)
    shampoo = available_product(by_id, "shampoo-proteccion")
    tonic = available_product(by_id, "tonico")
    kit = available_product(by_id, "kit-restaurador")
    if not shampoo:
        return ("Si lo que ves son cabellos que se parten, puedes empezar con un lavado suave y secar sin frotar. "
                "Si notas menos densidad o la caída persiste, consulta con dermatología. ¿Qué has notado al peinarte?", None)
    reply = (f"Si ves pelitos cortos que se parten al lavar o peinar, te sugiero el {shampoo['name']} para el cuidado del cabello quebradizo. "
             "Por ejemplo, úsalo durante el lavado según la etiqueta y seca el cabello a toques con la toalla.")
    selected = shampoo
    if kit and tonic and re.search(r"\b(?:kit|combo)\b", question):
        reply += f" Si quieres ambos pasos en un kit, el {kit['name']} incluye el shampoo y el {tonic['name']} para el cuidado cosmético del cuero cabelludo."
        selected = kit
    elif tonic and (COMBINE.search(question) or ALTERNATIVES.search(question)):
        reply += f" Puedes complementar el lavado con el {tonic['name']} como paso aparte de cuidado cosmético, según su etiqueta."
        selected = None
    reply += ("\n\nSi notas menos densidad, aparecen zonas despobladas o la caída persiste, consulta con dermatología. "
              "¿Ves cabellos que se parten o notas menos densidad al peinarte?")
    return reply, selected


def routine_example(question, target, by_id):
    if not COMBINE.search(question):
        return ""
    if target["id"] in STYLING:
        shampoo_id = "shampoo-carbon" if re.search(r"\b(?:grasa|caspa|escamas)\b", question) else "shampoo-proteccion"
        shampoo = available_product(by_id, shampoo_id)
        if shampoo:
            return (f"\n\nPara combinar limpieza y peinado, primero lava con {shampoo['name']} y enjuaga. "
                    f"Luego usa {target['name']} sobre el cabello en la condición que indique su etiqueta.")
    if target["id"] in ("shaving-gel", "serum-barba"):
        gel = available_product(by_id, "shaving-gel")
        serum = available_product(by_id, "serum-barba")
        if gel and serum:
            return (f"\n\nSi te afeitas el contorno y conservas la barba, usa {gel['name']} al rasurar el contorno "
                    f"y aplica {serum['name']} en el vello que conserves, siguiendo ambas etiquetas.")
    return ""


def compare_products(products):
    descriptions = [f"• {item['name']} · {item.get('finish') or item.get('size') or 'Consulta su presentación en la ficha.'}"
                    for item in products[:4]]
    return "Estas son las diferencias del catálogo:\n" + "\n".join(descriptions) + "\n¿Cuál es tu prioridad: el acabado, la fijación o el cuidado?"


def product_answer(question, products, explicit, context, topic=None):
    if HEALTH.search(question):
        return ("Por lo que describes, consulta con un profesional de salud antes de probar un producto nuevo. "
                "Si te preocupa la caída o el cuero cabelludo, dermatología puede ayudarte a revisar la causa."), None
    if re.search(r"\bseda\b", question) and not any("seda" in (item.get("name") or "").casefold() for item in products):
        return ("¿Te refieres a la cera moldeadora o a un producto que dice «seda» en la etiqueta? "
                "Si me das el nombre exacto, te explico para qué sirve."), None
    by_id = {row["id"]: row for row in products}
    sought = re.sub(r"\b(?:sin|evitar|no quiero) minoxidil\b", "", question)
    if (guided_product(explicit) and sought == question) or (not topic and guided_product(context)) or GUIDED_PRODUCT.search(sought):
        product = explicit or (context if guided_product(context) else None)
        intro = f"{product['name']}. " if product else ""
        return (intro + "Para decidir si te conviene un producto con minoxidil o una rutina con microagujas, consulta con un profesional. "
                "El equipo puede ayudarte a identificar la presentación y revisar la etiqueta."), None
    if topic == "caida":
        reply, product = hair_advice(question, by_id)
        if explicit and explicit["id"] in STYLING:
            reply = f"{explicit['name']} se usa para el peinado. " + reply
        return ("Con tu descripción basta. " + reply if NO_PHOTO.search(question) else reply), product
    primary = next((pid for key, _, pid in NEEDS if key == topic), None)
    refers_back = (not topic or PREVIOUS_USE.search(question) or
                   (COMBINE.search(question) and (topic == "peinado" or (context or {}).get("id") == primary)))
    target = explicit or (context if refers_back else None)
    target = target or available_product(by_id, primary)
    if not target:
        if NO_PHOTO.search(question):
            return "Con tu descripción basta. Cuéntame qué estás notando o qué resultado quieres lograr y te oriento.", None
        return "Cuéntame qué estás notando, qué tipo de cabello tienes o qué acabado buscas, y te ayudo a elegir.", None
    name = target["name"]
    if ALTERNATIVES.search(question) and not COMBINE.search(question):
        return f"Además de {name}, ¿qué otro resultado te gustaría lograr? Así te puedo orientar mejor.", None
    ingredients = target.get("ingredients") or []
    if re.search(r"\b(ingredientes|contiene)\b", question) and ingredients:
        return f"{name} incluye {', '.join(ingredients)}. Puedes revisar el listado completo en la etiqueta.", target
    if guided_product(target):
        return f"{name}. Para revisar si esa presentación es adecuada para ti, consulta con un profesional.", None
    styling = STYLING.get(target["id"])
    if styling:
        usage = styling[1] if PREVIOUS_USE.search(question) else " ".join(styling)
    else:
        usage = COSMETIC_USE.get(target["id"]) or target.get("summary") or target.get("description")
    if not usage:
        return f"Puedo ayudarte a identificar {name}. Para el modo de uso exacto, sigue las indicaciones de la etiqueta.", target
    if re.search(r"\b(fino|fina|delgado)\b", question) and target["id"] in STYLING:
        usage += " Si tu cabello es fino, comienza con muy poca cantidad para evitar que pierda volumen."
    elif re.search(r"\b(grueso|gruesa|abundante)\b", question) and target["id"] in STYLING:
        usage += " Si tu cabello es abundante, aplícala en secciones pequeñas para repartirla bien."
    example = routine_example(question, target, by_id)
    return f"{name}. {usage.strip()}{example}", target if not example else None


def facts(products, selected_id=None):
    rows = [row for row in products if row.get("active", True) and not guided_product(row)]
    rows.sort(key=lambda row: row["id"] != selected_id)
    return [{"name": row.get("name"), "size": row.get("size"), "finish": row.get("finish"),
             "summary": (" ".join(STYLING.get(row["id"], ())) or COSMETIC_USE.get(row["id"]) or row.get("summary") or "")[:300], "price_cop": row.get("price"),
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
                         "Da una recomendación cosmética acorde con lo que el cliente quiere lograr y un ejemplo basado en la etiqueta. "
                         "Si el cliente describe un problema de salud, oriéntalo para que consulte con un profesional. No recomiendes minoxidil ni microagujas. "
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
