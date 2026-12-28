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

export function startSession(res, userId, secure) {
  const token = randomBytes(32).toString('hex');
  run('DELETE FROM auth_sessions WHERE expires<?', Date.now());
  run('INSERT INTO auth_sessions VALUES (?,?,?)', sha(token), userId, Date.now() + DAYS * 864e5);
  res.cookie('sid', token, { httpOnly: true, sameSite: 'lax', secure, maxAge: DAYS * 864e5 });
}
const readSid = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
export function userOf(req) {
  const sid = readSid(req);
  return (sid && get('SELECT u.* FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?', sha(sid), Date.now())) || null;
}
export function endSession(req, res) {
  const sid = readSid(req);
  if (sid) run('DELETE FROM auth_sessions WHERE token_hash=?', sha(sid));
  res.clearCookie('sid');
}

export function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.reset < now) hits.delete(k); }, windowMs).unref();
  return (key) => {
    const now = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, (h = { n: 0, reset: now + windowMs }));
    return ++h.n <= max;
  };
}
