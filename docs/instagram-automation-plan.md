# Instagram: Unified Login (trabajo en curso)

No activar en producción: se requiere revisión integral, una base de prueba independiente y autorización expresa. La migración no fue aplicada.

- Unified Login utiliza `graph.facebook.com`, una configuración de Facebook Login for Business y un Business Integration System User Access Token. No utilizar la renovación de 60 días de Instagram Login; la vigencia depende de la configuración y debe comprobarse en Meta.
- Los permisos de publicación son `instagram_basic` e `instagram_content_publish`; el manejo de tokens BISU requiere `business_management` y el ID del portfolio del cliente. Solicitar sólo lo que corresponda al flujo final.
- `scripts/inspect-instagram-token.ts` usa `META_APP_ID`, `META_APP_SECRET`, `META_ACCESS_TOKEN` e `INSTAGRAM_ACCOUNT_ID` exclusivamente desde el entorno del proceso y consulta metadatos sin publicar. No imprimir ni registrar esos valores. `META_APP_SECRET` y `META_ACCESS_TOKEN` son secretos.
- Para una única cuenta se puede usar el token generado en Meta; no se necesita un callback OAuth para esa modalidad.
- No se requieren webhooks para la operación de publicación implementada; sí podrían requerirse para otras funciones o configuraciones de Meta.

Referencia: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication

## Preview de diagnóstico

La rama de Instagram sólo expone `/instagram-preview` en dominios Preview de Vercel protegidos por SSO. Las demás rutas de aplicación devuelven 404; las variables Supabase y OpenAI de esta rama apuntan a valores de prueba no funcionales. Este Preview no permite probar funciones con escritura ni debe usarse como panel de producción. El diagnóstico necesita `META_APP_ID`, `INSTAGRAM_ACCOUNT_ID`, `META_APP_SECRET` y `META_ACCESS_TOKEN` definidos específicamente para esta rama en Preview. Nunca usar valores de producción de Supabase para ensayos con escritura.

## Integración propuesta, sin activar

- Panel `/panel/instagram`: sólo usuarios autenticados cuyos UUID estén en `INSTAGRAM_ADMIN_USER_IDS` (lista separada por comas). Necesita migración y acceso Supabase ya existentes. Las operaciones POST comprueban el origen con `APP_URL`.
- Trabajador `/api/instagram/cron`: requiere `CRON_SECRET`; no publica salvo que `INSTAGRAM_PUBLISH_APPROVED=true`, `VERCEL_ENV=production` y el panel tenga automatización activada. La publicación manual también exige aprobación, aunque no requiere que el interruptor automático esté activo.
- El workflow `.github/workflows/instagram-cron.yml` consulta cada cinco minutos desde GitHub Actions sólo en la rama predeterminada, si `INSTAGRAM_CLOUD_CRON_ENABLED=true`; el secreto `INSTAGRAM_CRON_SECRET` debe coincidir con `CRON_SECRET`. GitHub no garantiza precisión de minutos ni entrega exacta. No habilitar ni configurar estos controles hasta autorizar el despliegue.
- Las respuestas ambiguas de publicación quedan en `uncertain` y no se reintentan; verificar en Meta antes de cualquier intervención. Las publicaciones `publishing` tampoco se reintentan ciegamente.
- `META_ACCESS_TOKEN`, `META_APP_SECRET`, `CRON_SECRET` y la clave de cifrado son secretos; no subirlos a Git ni imprimirlos. `INSTAGRAM_ACCOUNT_ID` y `META_APP_ID` identifican la cuenta y la aplicación.
