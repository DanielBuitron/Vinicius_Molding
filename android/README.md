# Vinicius Móvil para Android

La app será un contenedor Android ligero de tipo Trusted Web Activity (TWA). La pantalla y la lógica permanecen en `viniciusmolding.com`; por eso usa el mismo inicio de sesión, permisos, rutas, clientes, cobros, GPS, avisos y API del panel. No copia datos ni credenciales a una base local de la APK.

## Flujo móvil

- Abre directamente `/?app=rutas#/login`.
- Se publicará para descarga directa en `https://viniciusmolding.com/descargas/vinicius-movil.apk`.
- La app de trabajo solo admite el login y las secciones autenticadas del panel. Si un enlace intenta abrir el catálogo o una página pública, vuelve al login.
- Tras iniciar sesión, el panel lleva al asesor a Rutas y al administrador al panel móvil.
- Ubicación y avisos siguen solicitándose desde Android/navegador cuando el usuario los activa.
- La APK requiere conexión a Internet para comunicarse con el sitio. El service worker puede mostrar el recurso de contingencia, pero no habilita operaciones desconectadas.

## Empaquetado

La configuración de Bubblewrap se conserva en `twa-manifest.json` y el proyecto nativo reproducible en `generated/`. Se compiló `Vinicius Móvil` versión 1.0.0, código 2, como APK firmada para descarga directa. El archivo que se publica es `../web/descargas/vinicius-movil.apk`.

La APK abre `/?app=rutas#/login`, habilita geolocalización delegada a Android y notificaciones, y se comunica con el mismo dominio y backend. La asociación de dominio usa `../web/.well-known/assetlinks.json`; debe conservar la misma huella SHA-256 del certificado con cada compilación.

La llave de distribución está en `private/vinicius-release.keystore` y su contraseña en `private/signing-password.txt`. Esa carpeta está excluida de Git y no se publica. Hay que conservar ambos archivos y guardar una copia de respaldo cifrada y restringida: sin esa llave no se podrán firmar actualizaciones que Android acepte sobre esta instalación.

Para volver a compilar se requiere Node.js, JDK 17 y Android SDK Command-line Tools oficiales con sus licencias aceptadas. Ejecutar Bubblewrap `build` desde `generated/` con `BUBBLEWRAP_KEYSTORE_PASSWORD` y `BUBBLEWRAP_KEY_PASSWORD` definidos desde el archivo privado. Mantener `appVersionCode` creciente y el mismo certificado; si se cambia, actualizar `assetlinks.json` y los usuarios tendrán que instalarla como una app distinta.

## Distribución segura

La APK se descarga desde `https://viniciusmolding.com/descargas/vinicius-movil.apk`. Android puede pedir permiso para instalar desde el navegador y Play Protect puede analizarla. La app no desactiva ni intenta evitar esas protecciones.

La clave de firma es permanente para las actualizaciones. Nunca se incluye en Git, en la APK ni se envía por chat.
