# Instagram: Unified Login (trabajo en curso)

No activar en producción. El publicador, la autorización, el almacenamiento, el panel y el programador aún no están integrados de extremo a extremo. La migración no fue aplicada.

- Unified Login utiliza `graph.facebook.com`, una configuración de Facebook Login for Business y un Business Integration System User Access Token. No utilizar la renovación de 60 días de Instagram Login; la vigencia depende de la configuración y debe comprobarse en Meta.
- Los permisos de publicación son `instagram_basic` e `instagram_content_publish`; el manejo de tokens BISU requiere `business_management` y el ID del portfolio del cliente. Solicitar sólo lo que corresponda al flujo final.
- `scripts/inspect-instagram-token.ts` usa `META_APP_ID`, `META_APP_SECRET`, `META_ACCESS_TOKEN` e `INSTAGRAM_ACCOUNT_ID` exclusivamente desde el entorno del proceso y consulta metadatos sin publicar. No imprimir ni registrar esos valores. `META_APP_SECRET` y `META_ACCESS_TOKEN` son secretos.
- Todavía no hay callback OAuth implementado ni ruta de administración; no registrar una URL de redirección imaginaria. Al implementar el flujo, la URL HTTPS exacta deberá registrarse en la configuración de Meta.
- No se requieren webhooks para la operación de publicación implementada; sí podrían requerirse para otras funciones o configuraciones de Meta.

Referencia: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication

## Preview de diagnóstico

La rama de Instagram sólo expone `/instagram-preview` en dominios Preview de Vercel protegidos por SSO. Las demás rutas de aplicación devuelven 404; las variables Supabase y OpenAI de esta rama apuntan a valores de prueba no funcionales. Este Preview no permite probar funciones con escritura ni debe usarse como panel de producción. El diagnóstico necesita `META_APP_ID`, `INSTAGRAM_ACCOUNT_ID`, `META_APP_SECRET` y `META_ACCESS_TOKEN` definidos específicamente para esta rama en Preview. Nunca usar valores de producción de Supabase para ensayos con escritura.
