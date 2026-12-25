import { createHmac, timingSafeEqual } from 'node:crypto';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function signature(id: string, expiry: string) {
  const secret = process.env.READING_LINK_SECRET || process.env.CRON_SECRET;
  if (!secret) throw new Error('Falta la clave de enlaces de lectura');
  return createHmac('sha256', secret).update('id-astral:reading:v1:' + id + ':' + expiry).digest('base64url');
}
// Read-only access to ONE reading, never an account login. Expires in 30 days.
export function readingLink(id: string, now = Date.now()) {
  if (!uuid.test(id)) throw new Error('Identificador de lectura inválido');
  const expiry = Math.floor((now + 30 * 86400000) / 1000).toString(36);
  const base = new URL(process.env.APP_URL || 'https://idastral.com');
  if (base.protocol !== 'https:') throw new Error('El enlace requiere HTTPS');
  return base.origin + '/lectura/' + id + '?t=' + expiry + '.' + signature(id, expiry);
}
export function validReadingToken(id: string, token: string, now = Date.now()) {
  if (!uuid.test(id) || !/^[0-9a-z]{6,10}\.[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const [expiry, received] = token.split('.');
  if (parseInt(expiry,36) * 1000 <= now) return false;
  const expected = signature(id, expiry);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}
