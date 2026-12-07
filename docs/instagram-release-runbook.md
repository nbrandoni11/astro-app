# Instagram: despliegue, recuperación y reversión

**No aplicar migraciones, activar ni publicar sin autorización explícita.** Se utilizará el proyecto Supabase existente. La validación con escrituras en ese proyecto requiere aprobación previa, incluso para datos de prueba.

## Antes de desplegar

1. Antes de cualquier cambio, verificar un respaldo reciente recuperable y el procedimiento de restauración en Supabase. Revisar la migración y confirmar ausencia de colisiones de nombres. Tras aprobación expresa, aplicarla en el proyecto existente; comprobar RLS, autenticación de administradores, bucket privado y acceso a URLs firmadas desde una red externa sin sesión. Verificar imágenes JPEG, siete placas y vencimiento de enlaces sin registrar URLs firmadas.
2. Probar panel, generación persistida, reintentos, horario, zona horaria, simulación de API y recuperación de estados `uncertain`. Verificar que el contenido de ejemplo no contiene datos reales y que no se llama a Meta para publicar.
3. Confirmar cuenta, permisos `instagram_basic` y `instagram_content_publish`, tipo, validez, vencimiento y cuenta asignada mediante el diagnóstico. Un valor 0 de Meta no evita revocaciones. Confirmar la configuración exacta de `APP_URL` y UUID de la persona autorizada; el control de origen exige coincidencia exacta.
4. Revisar el contenido del primer carrusel y caption (límite 2.200 caracteres); la generación usa la misma llamada que el horóscopo. Mantener `INSTAGRAM_PUBLISH_APPROVED` sin definir o en `false`, y el ajuste `instagram_settings.enabled=false`. No habilitar `INSTAGRAM_CLOUD_CRON_ENABLED`.

## Despliegue controlado, sólo con aprobación

### Respaldo y precondición de recuperación

Consultar **Database → Backups** en el proyecto existente y registrar fecha y estado del punto recuperable, sin iniciar restauración. Si no hay uno disponible, preparar una exportación lógica de roles, esquema y datos con `supabase db dump` según https://supabase.com/docs/guides/deployment/going-into-prod y https://supabase.com/docs/reference/cli/supabase-db-dump; proteger el archivo como información privada, guardarlo fuera del proyecto y comprobar su restauración en una base independiente. Un dump no incluye archivos de Storage; respaldarlos por separado. No afirmar que existe recuperación hasta verificarla. La CLI puede requerir Docker o acceso PostgreSQL; sin ellos, el respaldo queda bloqueado. No contratar PITR ni restaurar producción sin autorización.

1. Registrar commit, despliegue de producción anterior y estado de controles. Respaldar la base y verificar recuperación. Aplicar la migración revisada por el procedimiento habitual de Supabase, sin tocar tablas personalizadas, suscripciones o WhatsApp.
2. Configurar las variables existentes requeridas en el entorno correspondiente, sin copiar valores a registros: `APP_URL`, `CRON_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `META_APP_ID`, `META_APP_SECRET`, `META_ACCESS_TOKEN`, `INSTAGRAM_ACCOUNT_ID`, `INSTAGRAM_ADMIN_USER_IDS`. Todas las credenciales son privadas. No se requiere OAuth ni callback para importar manualmente el token existente.
3. Desplegar la versión aprobada conservando los interruptores apagados. Verificar que `/panel/instagram` sólo permite el UUID autorizado, probar el diagnóstico y verificar que la publicación permanece bloqueada. Evitar ejecutar el generador en producción durante la validación si no se autorizó su costo.
4. Para la **primera publicación manual**, obtener autorización específica, verificar los siete archivos, caption y URLs, establecer el control de aprobación y usar el botón manual una sola vez. Confirmar el ID devuelto y la publicación en Instagram; no repetir ante resultado ambiguo.
5. La automatización requiere autorización independiente: configurar el secreto `INSTAGRAM_CRON_SECRET` de GitHub para coincidir con `CRON_SECRET`, habilitar `INSTAGRAM_CLOUD_CRON_ENABLED`, y activar el horario en el panel. El workflow corre sólo desde la rama predeterminada; GitHub Actions no garantiza hora exacta. Verificar la zona horaria y el primer disparo.

## Token inválido o permisos retirados

La verificación previa comprueba validez, permisos, vencimiento informado y cuenta asignada antes de generar o publicar. Un estado `invalid` o `unverified` bloquea la publicación; un fallo de red no se presenta como revocación. El panel muestra el último estado automático y ofrece diagnóstico de lectura.

Si Meta devuelve el error 190 o 102 durante una llamada al publicador, se registra el error sin secretos y la conexión queda marcada `invalid`; no se trata como error transitorio. Un error del depurador que también podría pertenecer a la credencial de la aplicación se marca `unverified`, no se atribuye automáticamente al token de la cuenta.

Desactivar la automatización y revisar el diagnóstico. El titular debe comprobar en Meta la cuenta, la app y los permisos, y generar o reautorizar un token adecuado si corresponde. Guardarlo directamente como variable sensible en el entorno correcto de Vercel, sin enviarlo por chat, y redeployar para que surta efecto. Verificar nuevamente el diagnóstico; sólo reactivar con autorización. No hay renovación automática. `business_management` sólo se solicita si se decide utilizar la API de gestión de tokens BISU.

Si una publicación quedó `publishing` o `uncertain`, comprobar primero el contenedor en Meta y el perfil de Instagram. **Nunca reintentar a ciegas.** El sistema no reclama estos estados de forma automática.

## Reversión

1. Desactivar en el panel la automatización y deshabilitar el workflow mediante su variable de GitHub. Quitar o poner en `false` la aprobación de publicación en Vercel y redeployar si se modifican variables. Verificar que el endpoint no pueda publicar.
2. Revisar ejecuciones en curso y estados `publishing`/`uncertain`; no iniciar reintentos hasta reconciliar en Meta.
3. Volver al despliegue de Vercel previamente identificado mediante el procedimiento de rollback. Comprobar panel de clientes, suscripciones, lecturas personalizadas y WhatsApp.
4. Conservar tablas, registros y bucket para auditoría y recuperación; no borrar datos ni ejecutar migraciones descendentes sin autorización separada. Validar compatibilidad de la versión anterior con el esquema antes de revertir.
