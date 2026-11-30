# Despliegue Vinicius Molding (RackNerd + Cloudflare + Django)

## Qué incluye
- `backend/` Django + Gunicorn (API, WhatsApp inbound, SPA)
- `wa-bridge/` Baileys (WhatsApp vinculado)
- `deploy/docker-compose.yml` Nginx + Postgres + web + bridge
- Perfil `cloudflare` con `cloudflared` (túnel sin abrir puertos)

## Pasos en el VPS (RackNerd)
1. Instala Docker: `bash deploy/bootstrap-vps.sh`
2. Sube el repo a `/opt/vinicius-molding`
3. Copia entorno: `cp .env.example .env` y edita claves/dominio
4. Levanta stack: `docker compose -f deploy/docker-compose.yml up -d --build`
5. En Cloudflare Zero Trust → Tunnels → crea túnel → copia el token a `CLOUDFLARE_TUNNEL_TOKEN`
6. Public hostname: `viniciusmolding.com` → servicio `http://nginx:80`
7. Arranca túnel: `docker compose -f deploy/docker-compose.yml --profile cloudflare up -d cloudflared`
8. Vincula WhatsApp desde el panel (`/#/panel` → QR dispositivos vinculados)

## Local (desarrollo)
- Tienda actual: `python server.py` (puerto 8080) + bridge automático
- Django: `cd backend && python manage.py runserver 8000`

### Panel de operaciones

El panel de rutas usa `server.py` y el almacenamiento de la tienda. Abre `/#/login` en el mismo origen de la API. El administrador puede crear asesores desde **Usuarios y roles**. Las cuentas con el rol anterior Responsable pasan a Asesor comercial y conservan sus claves. En una instalación vacía proporciona `VM_ADMIN_PASSWORD` antes de arrancar.

Para probar permisos, fotos, Excel, rutas, campañas y respuestas con datos desechables ejecuta `python -m unittest discover -s tests`. La ubicación empieza al iniciar una ruta con permiso del navegador. Mantén abierta la pantalla durante la caminata. El panel registra los puntos, la distancia aproximada y la duración. Usa `localhost` o HTTPS.

La tarjeta muestra primero el trazado registrado y debajo la ubicación en Google Maps. Durante una ruta activa se actualizan ambos al recibir puntos nuevos. Para dibujar el trazado principal sobre Google Maps, habilita Maps JavaScript API y configura una clave de navegador en `VM_GOOGLE_MAPS_BROWSER_KEY` o en `googleMaps.browserKey` dentro de `config.json`. Restringe la clave a Maps JavaScript API y a los orígenes autorizados del panel.

### Integraciones de atención y campañas

En **Clientes** puedes descargar la plantilla Excel, revisar las filas antes de importarlas y exportar el directorio autorizado para tu cuenta. Los permisos de contacto comercial se registran por canal en la ficha del cliente.

El bot vinculado por QR usa las reglas de catálogo y atiende solicitudes de baja. Para complementar preguntas abiertas con un modelo, configura `VM_OPENAI_API_KEY` y, si lo necesitas, `VM_OPENAI_MODEL` en el entorno privado del servicio.

Las campañas de WhatsApp usan una plantilla aprobada de Meta y requieren la cuenta Cloud API configurada en el panel. Configura `VM_META_APP_SECRET` en el servicio para validar las notificaciones de Meta. El correo usa `VM_SMTP_HOST`, `VM_SMTP_PORT`, `VM_SMTP_SECURITY` (`starttls` o `ssl`), `VM_SMTP_USER`, `VM_SMTP_PASSWORD` y `VM_SMTP_FROM`. `VM_CAMPAIGN_PUBLIC_URL` puede definir el origen HTTPS para los enlaces de baja.

El servicio procesa los envíos confirmados en segundo plano y comprueba que la autorización siga vigente. El historial muestra los envíos confirmados por el proveedor, fallidos, omitidos y los que requieren verificación después de una interrupción.
