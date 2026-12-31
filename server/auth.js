import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { get, run } from './db.js';

const kdf = promisify(scrypt);
const DAYS = 30;
const sha = (s) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(p) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await kdf(p, salt, 64)).toString('hex')}`;
}
// Se calcula aunque el usuario no exista, para no revelar por el tiempo qué correos están dados de alta.
const DUMMY = `${'00'.repeat(16)}:${'00'.repeat(64)}`;
export async function checkPassword(p, stored) {
  const [salt, hash] = (stored || DUMMY).split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(await kdf(p, salt, 64), hash) && Boolean(stored);
}

export function startSession(res, userId, secure, dias = DAYS) {
  const token = randomBytes(32).toString('hex');
  run('DELETE FROM auth_sessions WHERE expires<?', Date.now());
  run('INSERT INTO auth_sessions VALUES (?,?,?)', sha(token), userId, Date.now() + dias * 864e5);
  res.cookie('sid', token, { httpOnly: true, sameSite: 'lax', secure, maxAge: dias * 864e5 });
}
const readSid = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
export function userOf(req) {
  const sid = readSid(req);
  return (sid && get('SELECT u.* FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? AND u.suspendido IS NULL', sha(sid), Date.now())) || null;
}
export function endSession(req, res) {
  const sid = readSid(req);
  if (sid) run('DELETE FROM auth_sessions WHERE token_hash=?', sha(sid));
  res.clearCookie('sid');
}

// Enlace de un solo uso para poner una contraseña nueva.
export function newReset(userId) {
  const token = randomBytes(32).toString('hex');
  run('DELETE FROM resets WHERE user_id=? OR expires<?', userId, Date.now());
  run('INSERT INTO resets VALUES (?,?,?)', sha(token), userId, Date.now() + 3600e3);
  return token;
}
export function useReset(token) {
  const r = get('SELECT * FROM resets WHERE token_hash=? AND expires>?', sha(String(token)), Date.now());
  if (r) run('DELETE FROM resets WHERE user_id=?', r.user_id);
  return r?.user_id;
}
export async function setPassword(userId, pass) {
  run('UPDATE users SET pass=? WHERE id=?', await hashPassword(pass), userId);
  run('DELETE FROM auth_sessions WHERE user_id=?', userId);
  run('DELETE FROM claves WHERE user_id=?', userId); // quien tuviera una clave tampoco sigue dentro
  run('DELETE FROM resets WHERE user_id=?', userId);
}

// Una conexión IPv6 de casa tiene millones de direcciones: se cuenta por su red (/64).
export function claveIp(ip = '') {
  if (!ip.includes(':') || ip.startsWith('::ffff:')) return ip;
  const [a, b] = ip.split('::'), x = a.split(':').filter(Boolean), y = (b ?? '').split(':').filter(Boolean);
  return [...x, ...(b === undefined ? [] : Array(Math.max(0, 8 - x.length - y.length)).fill('0')), ...y].slice(0, 4).map((h) => h.replace(/^0+(?=.)/, '')).join(':');
}
export function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.reset < now) hits.delete(k); }, windowMs).unref();
  const suma = (key, cuanto = 1) => {
    const now = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, (h = { n: 0, reset: now + windowMs }));
    return (h.n += cuanto) <= max;
  };
  suma.lleno = (key) => { const h = hits.get(key); return Boolean(h && h.reset >= Date.now() && h.n >= max); }; // mira sin contar
  return suma;
}
