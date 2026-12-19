import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
export const usernamePattern = /^[A-Za-z0-9_]{3,30}$/;
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normalizeEmail = value => String(value ?? '').trim().toLowerCase();
export function validPassword(p) { return typeof p === 'string' && Buffer.byteLength(p) >= 8 && Buffer.byteLength(p) <= 72; }
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 64);
  return 'scrypt:' + salt + ':' + derived.toString('hex');
}
export async function verifyPassword(password, stored) {
  if (!validPassword(password) || typeof stored !== 'string') return false;
  const [format, salt, hash] = stored.split(':');
  if (format !== 'scrypt' || !/^[0-9a-f]{32}$/.test(salt) || !/^[0-9a-f]{128}$/.test(hash)) return false;
  const derived = await scrypt(password, salt, 64);
  return timingSafeEqual(derived, Buffer.from(hash, 'hex'));
}
export const makeToken = () => randomBytes(32).toString('hex');
export const digestToken = token => createHash('sha256').update(token).digest('hex');
export function getSessionToken(request) {
  const cookie = request.headers.get('cookie') || '';
  return cookie.match(/(?:^|;\s*)student_session=([a-f0-9]{64})(?:;|$)/)?.[1] || null;
}
export function sessionCookie(token, request, clear = false) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return 'student_session=' + (clear ? '' : token) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + (clear ? 0 : 28800) + secure;
}
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  return origin === new URL(request.url).origin;
}
