# Instagram: despliegue, recuperación y reversión

**No aplicar migraciones, activar ni publicar sin autorización explícita.** Se utilizará el proyecto Supabase existente. La validación con escrituras en ese proyecto requiere aprobación previa, incluso para datos de prueba.

## Antes de desplegar

1. Antes de cualquier cambio, verificar un respaldo reciente recuperable y el procedimiento de restauración en Supabase. Revisar la migración y confirmar ausencia de colisiones de nombres. Tras aprobación expresa, aplicarla en el proyecto existente; comprobar RLS, autenticación de administradores, bucket privado y acceso a URLs firmadas desde una red externa sin sesión. Verificar imágenes JPEG, siete placas y vencimiento de enlaces sin registrar URLs firmadas.
2. Probar generación persistida, reintentos, horario, zona horaria, simulación de API y recuperación de estados `uncertain` sin publicar en Meta.
3. Verificar cuenta y permisos sólo cuando corresponda. No hay panel ni login administrativo de Instagram.
4. Revisar el contenido del primer carrusel y caption (límite 2.200 caracteres); la generación usa la misma llamada que el horóscopo. Mantener `INSTAGRAM_PUBLISH_APPROVED` sin definir o en `false`, y el ajuste `instagram_settings.enabled=false`. No habilitar `INSTAGRAM_CLOUD_CRON_ENABLED`.

## Despliegue controlado, sólo con aprobación

### Respaldo y precondición de recuperación

Consultar **Database → Backups** en el proyecto existente y registrar fecha y estado del punto recuperable, sin iniciar restauración. Si no hay uno disponible, preparar una exportación lógica de roles, esquema y datos con `supabase db dump` según https://supabase.com/docs/guides/deployment/going-into-prod y https://supabase.com/docs/reference/cli/supabase-db-dump; proteger el archivo como información privada, guardarlo fuera del proyecto y comprobar su restauración en una base independiente. Un dump no incluye archivos de Storage; respaldarlos por separado. No afirmar que existe recuperación hasta verificarla. La CLI puede requerir Docker o acceso PostgreSQL; sin ellos, el respaldo queda bloqueado. No contratar PITR ni restaurar producción sin autorización.

1. Registrar commit, despliegue de producción anterior y estado de controles. Respaldar la base y verificar recuperación. Aplicar la migración revisada por el procedimiento habitual de Supabase, sin tocar tablas personalizadas, suscripciones o WhatsApp.
2. El runner de GitHub Actions requiere los secretos listados en el workflow; no copiarlos a registros. Sus credenciales son independientes de las de Vercel y todavía deben configurarse antes de habilitar la automatización.
3. Desplegar sólo con aprobación y verificar que las rutas de administración y publicación de Instagram no existen y que las barreras permanecen apagadas.
4. Para la **primera publicación manual**, obtener autorización específica y preparar una ejecución interna controlada; el runner actual es automático y no expone un botón ni una ruta de publicación manual. Verificar archivos, caption y URLs; no repetir ante resultado ambiguo.
5. La automatización requiere autorización independiente: configurar los secretos de GitHub, habilitar las variables `INSTAGRAM_CLOUD_CRON_ENABLED` e `INSTAGRAM_PUBLISH_APPROVED` y después el ajuste de horario en `instagram_settings`. El workflow corre desde la rama predeterminada y GitHub Actions no garantiza hora exacta.

## Token inválido o permisos retirados

La verificación previa comprueba validez, permisos, vencimiento informado y cuenta asignada antes de generar o publicar. Un estado `invalid` o `unverified` bloquea la publicación; un fallo de red no se presenta como revocación. El estado queda en `instagram_settings`.

Si Meta devuelve el error 190 o 102 durante una llamada al publicador, se registra el error sin secretos y la conexión queda marcada `invalid`; no se trata como error transitorio. Un error del depurador que también podría pertenecer a la credencial de la aplicación se marca `unverified`, no se atribuye automáticamente al token de la cuenta.

Desactivar la automatización y revisar el diagnóstico. El titular debe comprobar en Meta la cuenta, la app y los permisos, y generar o reautorizar un token adecuado si corresponde. Guardarlo directamente como variable sensible en el entorno correcto de Vercel, sin enviarlo por chat, y redeployar para que surta efecto. Verificar nuevamente el diagnóstico; sólo reactivar con autorización. No hay renovación automática. `business_management` sólo se solicita si se decide utilizar la API de gestión de tokens BISU.

Si una publicación quedó `publishing` o `uncertain`, comprobar primero el contenedor en Meta y el perfil de Instagram. **Nunca reintentar a ciegas.** El sistema no reclama estos estados de forma automática.

## Reversión

1. Deshabilitar el workflow mediante sus variables de GitHub y desactivar la configuración en `instagram_settings`. Verificar que no haya ejecuciones activas.
2. Revisar ejecuciones en curso y estados `publishing`/`uncertain`; no iniciar reintentos hasta reconciliar en Meta.
3. Volver al despliegue de Vercel previamente identificado mediante el procedimiento de rollback. Comprobar panel de clientes, suscripciones, lecturas personalizadas y WhatsApp.
4. Conservar tablas, registros y bucket para auditoría y recuperación; no borrar datos ni ejecutar migraciones descendentes sin autorización separada. Validar compatibilidad de la versión anterior con el esquema antes de revertir.
