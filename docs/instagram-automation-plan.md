# Instagram: implementación pendiente (sin activar)

Estado: diseño preliminar; no se publica ni programa contenido.

## Hallazgos
- `/api/generate-daily-images?type=all` genera ZIP con siete PNG de 1080 × 1350 y `caption.txt`; conservar este contrato para TikTok.
- `/api/general-transits` genera el contenido y caption mediante OpenAI en cada petición; NO es una fuente persistida. Compartir una única generación diaria persistida entre render y publicación para evitar contenido discordante y llamadas adicionales.
- El endpoint de imágenes exige CRON_SECRET. Meta no puede descargarlo directamente; guardar las imágenes generadas en almacenamiento diseñado para acceso temporal por Meta, con expiración suficiente.
- El control administrativo debe ser seguro, estar desactivado por defecto y no permitir publicación desde previews ni pruebas.

## Diseño que falta implementar y probar
1. Persistencia de lote diario por fecha de Buenos Aires, con contenido, caption y siete imágenes generadas una sola vez.
2. Estado de publicación transaccional, exclusión por fecha/cuenta y registro de errores saneados. Una respuesta incierta de media_publish requiere reconciliación; no reintentar a ciegas.
3. Crear contenedores de imágenes, contenedor carrusel y publicar solo cuando Meta los acepte; capturar IDs y estados. Aplicar límites y vigencia de URL/token según documentación vigente.
4. Integrar Instagram Login; guardar token cifrado, gestionar renovación y alertar cuando haga falta reautorizar. No registrar secretos.
5. Control autenticado para habilitar/deshabilitar y cron autorizado; no registrar cron ni habilitarlo hasta aprobación expresa de producción.
6. Pruebas con API simulada, concurrencia, fallas ambiguas y regresión de ZIP manual.

## Configuración Meta
Crear cuenta profesional, aplicación Meta con producto Instagram y autorización Instagram Login con instagram_business_basic e instagram_business_content_publishing. La cuenta, consentimiento y verificaciones requieren intervención del titular. No pegar tokens en chats ni en repositorio.
