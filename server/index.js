import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline, Readable } from 'node:stream';
import { format } from 'node:util';
import express from 'express';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { all, asegura, borraDatos, get, id, MEDIA_DIR, roomCode, run, tx } from './db.js';
import { checkPassword, claveIp, endSession, hashPassword, limiter, newReset, setPassword, startSession, useReset, userOf } from './auth.js';
import { correoClave, correoOn } from './correo.js';
import { esc, LEGAL, legalOk, paginaLegal, titular } from './legal.js';
import { cleanAvatar, cleanConfig, cleanItem, issue, str } from './items.js';
import { MARCA, TIPOS } from '../public/js/catalogo.js';
import { adaptados, comprimido, pagina } from './estaticos.js';
import { zip } from './zip.js';
import { dropRoom, enJuego, freshState, getRoom } from './live.js';
import { MEDIA_RE, releaseMedia, saveImage, sweepMedia } from './media.js';
import { activeSub, capacityOf, checkout, closeCheckouts, enCola, fijaAforos, handleHook, paymentsOn, portal, verify } from './pay.js';
import { enVenta, FREE_CAPACITY, PLANS } from './plans.js';
import { montarAdmin, totpVale } from './admin.js';
import { conClave, cuidado, montarApi } from './api.js';
import { MANDO } from './operaciones.js';
import { web } from './ajustes.js';
import { abre, apunta, arranca, bienvenida, confirma, cuenta, daBaja, origenDe, responde, suma, vuelca } from './marketing.js';
import { hayActivas, mensajePagina, montarWeb, olvida, siembra, SOFARRA } from './web.js';
import { PACKS, template } from './templates.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const MAX_CONTRIBS = 500;
// Los fallos se ven también en el panel de administración.
const aLaConsola = console.error;
let apuntando = false;
console.error = (...x) => {
  aLaConsola(...x);
  if (apuntando) return;
  apuntando = true;
  try { run('INSERT INTO avisos (created, texto) VALUES (?,?)', Date.now(), format(...x).slice(0, 1500)); run('DELETE FROM avisos WHERE id <= (SELECT MAX(id) - 500 FROM avisos)'); } catch { /* la base no responde: queda en la consola */ }
  apuntando = false;
};
const app = express();
app.disable('x-powered-by');
const hayProxy = () => ['1', 'cloudflare'].includes(process.env.TRUST_PROXY);
if (hayProxy()) app.set('trust proxy', 1);
// Con un túnel de Cloudflare, la dirección de quien visita viene en esta cabecera, que siempre pone Cloudflare. Solo vale si no se puede llegar al servidor por otro camino.
const deCloudflare = (req) => { const ip = process.env.TRUST_PROXY === 'cloudflare' && req.headers['cf-connecting-ip']; if (ip) req.headers['x-forwarded-for'] = ip; };
app.use((req, _res, next) => { deCloudflare(req); next(); });

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new Fail(status, msg); };
const ipDe = (req) => claveIp(req.ip);
const baseUrl = (req) => (process.env.BASE_URL || `${req.protocol}://${req.headers.host}`).replace(/\/$/, '');
// Las tiendas exigen su propio sistema de cobro: desde las aplicaciones no se vende nada ni se enseñan precios.
const enApp = (req) => /HazPinaApp\//.test(req.headers['user-agent'] || '');
const sameOrigin = (req) => {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === req.headers.host || o === new URL(process.env.BASE_URL || 'http://x.invalid').origin; } catch { return false; }
};

app.use((req, res, next) => {
  // Safari antiguo no entiende que 'self' incluye la conexión en directo: se le dice la dirección exacta.
  const host = /^[\w.:[\]-]+$/.test(req.headers.host || '') ? `ws://${req.headers.host} wss://${req.headers.host}` : '';
  res.set({
    'Content-Security-Policy': `default-src 'self'; object-src 'none'; img-src 'self' data: blob:; connect-src 'self' ${host}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`,
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()', 'Cross-Origin-Opener-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

app.get('/salud', (_req, res) => { get('SELECT 1 x'); res.json({ ok: true, version: process.env.VERSION || undefined }); });
// Solo desde el propio servidor: lo pregunta el actualizador antes de reiniciar.
app.get('/ocupado', (req, res) => (/^(::1|(::ffff:)?127\.0\.0\.1)$/.test(req.socket.remoteAddress || '') && !req.headers['x-forwarded-for'] ? res.json({ salas: enJuego().length }) : fail(404, 'Esta página no existe')));

// Stripe firma el cuerpo tal cual llega: va antes del parser JSON.
app.post('/api/stripe', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  if (!verify(req.body, req.headers['stripe-signature'])) return res.status(400).end();
  handleHook(JSON.parse(req.body));
  asegura();
  res.json({ ok: true });
});

// Con una clave de acceso no hay cookie de por medio: otra web no puede aprovecharse de ella.
app.use('/api', conClave({ fail, ipDe }));
app.use('/api', (req, _res, next) => { if (req.method !== 'GET' && !req.clave && !sameOrigin(req)) fail(403, 'Origen no permitido'); next(); });
// Solo las fotos pueden pesar, y antes de leerlas se mira si quien las manda puede hacerlo.
const contribLimit = limiter(400, 10 * 60e3), json = express.json({ limit: '1mb' }), jsonFoto = express.json({ limit: '7mb' });
const byToken = (t) => get('SELECT e.* FROM events e JOIN users u ON u.id=e.user_id WHERE e.contrib_token=? AND u.suspendido IS NULL', String(t)) || fail(404, 'Este enlace ya no funciona. Pide uno nuevo a quien organiza.');
app.use('/api', (req, res, next) => {
  const [, foto, token] = /^\/(?:(eventos\/[^/]+\/foto|admin\/foto)|aportar\/([^/]+))$/.exec(req.path) || [];
  if (req.method !== 'POST' || !(foto || token)) return json(req, res, next);
  if (foto && !req.clave && !userOf(req)) fail(401, 'Entra con tu cuenta');
  if (token) { if (!contribLimit(ipDe(req))) fail(429, 'Demasiados envíos seguidos. Prueba en unos minutos.'); byToken(token); }
  jsonFoto(req, res, next);
});
app.use('/api', (req, _res, next) => { req.body ??= {}; next(); }, cuidado(fail));

const auth = (req, _res, next) => { if (!req.clave) req.user = userOf(req); if (!req.user) fail(401, 'Entra con tu cuenta'); next(); };
const owned = (req, _res, next) => {
  req.ev = get('SELECT * FROM events WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!req.ev) fail(404, 'Ese evento no existe');
  next();
};

// ---------- cuentas ----------
const loginLimit = limiter(20, 15 * 60e3), loginIp = limiter(150, 15 * 60e3), subeLimit = limiter(400e6, 24 * 60 * 60e3), creaLimit = limiter(100, 60 * 60e3), signupLimit = limiter(20, 60 * 60e3), resetLimit = limiter(10, 60 * 60e3), resetMail = limiter(3, 60 * 60e3), malCodigo = limiter(10, 15 * 60e3);
const goodPass = (p) => { const pass = String(p || ''); return pass.length < 8 || pass.length > 200 ? fail(400, 'La contraseña necesita al menos 8 caracteres') : pass; };
const CORREO = /^[^\s@,;<>"()]+@[^\s@,;<>"()]+\.[^\s@,;<>"()]+$/;
// La sesión de administración dura un día: da acceso a los datos de todos.
const entra = (req, res, u) => startSession(res, u.id, req.secure, u.rol === 'admin' ? 1 : undefined);
const pubUser = (u) => ({ name: u.name, email: u.email, ...(u.rol === 'admin' && { admin: true, totp: Boolean(u.totp) }), billing: Boolean(u.stripe_customer) && paymentsOn,
  subs: Object.keys(PLANS).filter((p) => PLANS[p].mode === 'subscription' && activeSub(u.id, p)) });

app.post('/api/registro', async (req, res) => {
  if (!signupLimit(ipDe(req))) fail(429, 'Demasiados intentos. Prueba dentro de un rato.');
  const email = str(req.body.email, 200).toLowerCase(), name = str(req.body.name, 80), pass = goodPass(req.body.password);
  if (!CORREO.test(email)) fail(400, 'Revisa el correo');
  if (!web().altas) fail(403, 'Ahora mismo no se pueden crear cuentas nuevas. Prueba más adelante o escríbenos.');
  if (!name) fail(400, 'Escribe un nombre');
  if (req.body.terms !== true) fail(400, 'Acepta las condiciones para crear la cuenta');
  const hash = await hashPassword(pass);
  if (get('SELECT 1 x FROM users WHERE email=?', email)) fail(409, 'Ya hay una cuenta con ese correo. Entra con ella.');
  const uid = id();
  run('INSERT INTO users (id, email, name, pass, created, terms, origen) VALUES (?,?,?,?,?,?,?)', uid, email, name, hash, Date.now(), Date.now(), enApp(req) ? 'aplicación' : origenDe(req));
  bienvenida(email, name);
  if (req.body.noticias === true) apunta(email, 'registro');
  startSession(res, uid, req.secure);
  asegura();
  res.json({ ok: true });
});
app.post('/api/entrar', async (req, res) => {
  const email = str(req.body.email, 200).toLowerCase();
  if (!loginIp(ipDe(req)) || !loginLimit(`${ipDe(req)}|${email}`)) fail(429, 'Demasiados intentos. Prueba dentro de un rato.');
  const u = get('SELECT * FROM users WHERE email=?', email);
  if (!(await checkPassword(String(req.body.password || '').slice(0, 200), u?.pass))) fail(401, 'El correo o la contraseña no coinciden');
  if (u.suspendido) fail(403, 'Esta cuenta está suspendida. Escríbenos si crees que es un error.');
  if (u.totp) {
    if (!req.body.codigo) return res.json({ pide: 'codigo' });
    // Aquí solo se llega con la contraseña buena, así que nadie puede bloquear la cuenta de otro.
    if (malCodigo.lleno(u.id)) fail(429, 'Demasiados códigos equivocados. Prueba dentro de un cuarto de hora.');
    if (!totpVale(u.id, u.totp, req.body.codigo)) {
      malCodigo(u.id);
      if (malCodigo.lleno(u.id)) console.error(`Diez códigos equivocados al entrar con ${u.email}. Si no has sido tú, cambia la contraseña: alguien la sabe.`);
      fail(401, 'Ese código no vale. Escribe el que sale ahora en tu aplicación.');
    }
  }
  entra(req, res, u);
  res.json({ ok: true });
});
app.post('/api/olvido', (req, res) => {
  if (!correoOn) fail(503, 'Ahora mismo no podemos mandar correos. Escríbenos y te ayudamos.');
  if (!resetLimit(ipDe(req))) fail(429, 'Demasiados intentos. Prueba dentro de un rato.');
  const email = str(req.body.email, 200).toLowerCase(), u = get('SELECT id, email FROM users WHERE email=?', email);
  // La respuesta es siempre la misma y no espera al envío: no revela si el correo tiene cuenta.
  if (u && resetMail(u.email)) correoClave(u.email, newReset(u.id)).catch((e) => console.error('Correo:', e.message));
  res.json({ ok: true });
});
app.post('/api/clave', async (req, res) => {
  if (!resetLimit(ipDe(req))) fail(429, 'Demasiados intentos. Prueba dentro de un rato.');
  const pass = goodPass(req.body.password), uid = useReset(req.body.token) || fail(400, 'Ese enlace ha caducado o ya se ha usado. Pide otro.');
  await setPassword(uid, pass);
  run('UPDATE users SET verificado=1 WHERE id=?', uid); // el enlace solo llega a su buzón
  const u = get('SELECT * FROM users WHERE id=?', uid);
  asegura();
  // El enlace del correo no se salta el segundo paso ni una suspensión.
  if (u.totp || u.suspendido) return res.json({ entrar: true });
  entra(req, res, u);
  res.json({ ok: true });
});
// Antes de borrar algo que se puede estar pagando en otra pestaña, se cierra ese pago.
const sinPagosAMedias = async (userId, test) => {
  const r = await enCola(userId, () => closeCheckouts(userId, test));
  if (r === 'pendiente') fail(409, 'Hay un pago en marcha. Espera a que se confirme.');
  if (r === 'pagado') fail(409, 'Se acaba de confirmar un pago. Recarga la página y revísalo antes de borrar.');
};
const confirmPass = async (req) => {
  if (req.clave) return; // hace sus veces el permiso «delicado», que ya se ha comprobado
  if (!loginLimit(`cuenta|${req.user.id}`)) fail(429, 'Demasiados intentos. Prueba dentro de un rato.');
  if (!(await checkPassword(String(req.body.password || '').slice(0, 200), req.user.pass))) fail(403, 'Esa no es tu contraseña actual');
};
app.post('/api/cuenta/clave', auth, async (req, res) => {
  const nueva = goodPass(req.body.nueva);
  await confirmPass(req);
  await setPassword(req.user.id, nueva);
  entra(req, res, req.user);
  asegura();
  res.json({ ok: true });
});
// La usa quien borra su cuenta y también el panel de administración.
const borraCuenta = async (u, desdePanel = false) => {
  await sinPagosAMedias(u.id);
  // Las de Stripe se seguirían cobrando sin cuenta desde la que cancelarlas.
  if (hayActivas(u.id)) fail(409, 'Antes hay que cancelar la suscripción, para que no se siga cobrando. En cuanto esté cancelada, se podrá borrar la cuenta.');
  for (const ev of all('SELECT * FROM events WHERE user_id=?', u.id)) deleteEvent(ev);
  borraDatos(u, desdePanel || Boolean(u.verificado));
};
app.post('/api/cuenta/borrar', auth, async (req, res) => {
  await confirmPass(req);
  if (req.user.rol === 'admin') fail(409, 'Es una cuenta de administración. Quítale antes ese papel desde el servidor.');
  await borraCuenta(req.user);
  res.clearCookie('sid').json({ ok: true });
});
// Hasta que se confirma el correo, la cuenta no puede ver ni cambiar una suscripción que quizá hizo otra persona.
const noticiasDe = (u) => { const c = get('SELECT status, origen FROM contactos WHERE email=?', u.email); return c && (u.verificado || (c.status === 'pendiente' && ['registro', 'cuenta'].includes(c.origen))) ? c.status : null; };
app.post('/api/cuenta/noticias', auth, (req, res) => {
  const u = req.user, si = req.body.si === true;
  if (si) apunta(u.email, 'cuenta', !u.verificado); else if (u.verificado) daBaja(u.email); else run("DELETE FROM contactos WHERE email=? AND status='pendiente' AND origen IN ('registro','cuenta')", u.email);
  asegura(); res.json({ noticias: si && !u.verificado ? 'pendiente' : noticiasDe(u) });
});
app.post('/api/opinion', auth, (req, res) => {
  const ev = get('SELECT kind FROM events WHERE user_id=? AND terminado IS NOT NULL ORDER BY terminado DESC', req.user.id) || fail(409, 'Podrás opinar cuando hayas terminado un evento');
  const body = str(req.body.body, 600), firma = str(req.body.firma, 60), nota = Number(req.body.nota);
  if (body.length < 10 || !firma || !Number.isInteger(nota) || nota < 1 || nota > 5) fail(400, 'Pon una nota, tu opinión y cómo quieres firmar');
  run("INSERT INTO opiniones (id, user_id, kind, firma, body, nota, created) VALUES (?,?,?,?,?,?,?) ON CONFLICT (user_id) DO UPDATE SET kind=excluded.kind, firma=excluded.firma, body=excluded.body, nota=excluded.nota, status='pendiente', created=excluded.created", id(), req.user.id, ev.kind, firma, body, nota, Date.now());
  olvida(); res.json({ ok: true });
});

// ---------- contacto y boletín ----------
const escribeLimit = limiter(8, 60 * 60e3), boletinLimit = limiter(10, 60 * 60e3);
// Un aviso como mucho cada hora, para enterarse sin tener el panel abierto.
const avisoLimit = limiter(1, 60 * 60e3);
const avisaContacto = () => { if (titular.correo && correoOn && avisoLimit('x')) responde(titular.correo, { subject: 'Mensajes nuevos en Haz Piña', body: 'Alguien ha escrito desde la web.\n\n**[Verlo en el panel](/admin#mensajes)**' }); };
const ASUNTOS = ['medida', 'duda', 'grande', 'ayuda', 'factura', 'denuncia'];
app.post('/api/contacto', (req, res) => {
  const b = req.body, email = str(b.email, 200).toLowerCase(), name = str(b.name, 80);
  // Lo que pregunta la página de preparación a medida va delante del mensaje.
  const datos = b.tipo === 'medida' ? [['Empresa', b.empresa], ['Teléfono', b.telefono], ['Para cuándo', b.cuando], ['Cuánta gente', b.gente]].map(([k, v]) => [k, str(v, 120)]).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}\n`).join('') : '';
  const body = String(b.body || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 4000);
  if (b.web) return res.json({ ok: true }); // campo trampa: solo lo rellenan los robots
  if (!escribeLimit(ipDe(req))) fail(429, 'Has mandado varios mensajes seguidos. Prueba dentro de un rato.');
  if (!name || !CORREO.test(email) || body.length < 5) fail(400, 'Rellena tu nombre, tu correo y el mensaje');
  run('INSERT INTO mensajes (id, tipo, name, email, body, created) VALUES (?,?,?,?,?,?)', id(), ASUNTOS.includes(b.tipo) ? b.tipo : 'duda', name, email, datos + (datos && '\n') + body, Date.now());
  avisaContacto(); res.json({ ok: true });
});
app.post('/api/boletin', (req, res) => {
  if (req.body.web) return res.json({ ok: true });
  if (!correoOn) fail(503, 'Ahora mismo no podemos apuntarte. Prueba más adelante.');
  if (!boletinLimit(ipDe(req))) fail(429, 'Demasiados intentos. Prueba dentro de un rato.');
  const email = str(req.body.email, 200).toLowerCase();
  if (!CORREO.test(email)) fail(400, 'Revisa el correo');
  apunta(email, 'web'); res.json({ ok: true });
});
const conToken = (uso, req) => abre(uso, req.body.token) || fail(400, 'Este enlace no es válido. Copia la dirección completa del correo.');
app.post('/api/boletin/confirmar', (req, res) => { if (!confirma(conToken('boletin', req))) fail(410, 'Este enlace ha caducado. Vuelve a apuntarte desde la web.'); asegura(); res.json({ ok: true }); });
app.post('/api/boletin/baja', (req, res) => { daBaja(conToken('baja', req)); asegura(); res.json({ ok: true }); });
app.post('/api/salir', (req, res) => { endSession(req, res); res.json({ ok: true }); });
app.get('/api/yo', auth, (req, res) => { const u = pubUser(req.user); res.json({ ...u, billing: u.billing && !enApp(req), noticias: noticiasDe(req.user), opina: Boolean(get('SELECT 1 x FROM events WHERE user_id=? AND terminado IS NOT NULL', req.user.id)) && !get('SELECT 1 x FROM opiniones WHERE user_id=?', req.user.id) }); });
app.get('/api/planes', (req, res) => res.json({ sofarra: enApp(req) ? null : SOFARRA, medida: !enApp(req) && web().medida ? { desde: web().medidaDesde } : null, plans: enApp(req) ? {} : enVenta(), free: FREE_CAPACITY, paymentsOn: paymentsOn && !enApp(req), correoOn, enApp: enApp(req) }));

// ---------- eventos ----------
const itemsOf = (evId) => all('SELECT * FROM items WHERE event_id=? ORDER BY pos', evId).map((i) => ({ id: i.id, type: i.type, data: JSON.parse(i.data) }));
const contribsOf = (evId) => all('SELECT * FROM contribs WHERE event_id=? ORDER BY created DESC', evId)
  .map((c) => ({ id: c.id, author: c.author, kind: c.kind, status: c.status, image: c.media, ...JSON.parse(c.data) }));
const fullEvent = (ev) => ({
  id: ev.id, rev: ev.rev, kind: ev.kind, title: ev.title, code: ev.code, contribToken: ev.contrib_token, config: cleanConfig(JSON.parse(ev.config), ev.kind),
  phase: JSON.parse(ev.state).phase, capacity: capacityOf(ev), players: get('SELECT COUNT(*) n FROM players WHERE event_id=?', ev.id).n,
  items: itemsOf(ev.id).map((i) => ({ id: i.id, type: i.type, ...i.data, issue: issue(i) })), contribs: contribsOf(ev.id),
});
const insertItems = (evId, items) => items.slice(0, 100).forEach((raw, pos) => {
  const { type, data } = cleanItem(raw);
  run('INSERT INTO items (id, event_id, pos, type, data) VALUES (?,?,?,?,?)', id(), evId, pos, type, JSON.stringify(data));
});
const createEvent = (userId, kind, title, config, items) => creaLimit(userId) ? tx(() => {
  const evId = id();
  run('INSERT INTO events (id, user_id, kind, title, code, contrib_token, config, state, created) VALUES (?,?,?,?,?,?,?,?,?)',
    evId, userId, kind, title, roomCode(), id(9), JSON.stringify(config), JSON.stringify(freshState()), Date.now());
  insertItems(evId, items);
  return evId;
}) : fail(429, 'Has creado muchos eventos seguidos. Prueba dentro de un rato.');

app.get('/api/eventos', auth, (req, res) => res.json(all(`SELECT e.*, (SELECT COUNT(*) FROM items WHERE event_id=e.id) items, (SELECT COUNT(*) FROM players WHERE event_id=e.id) players,
    (SELECT COUNT(*) FROM contribs WHERE event_id=e.id AND status='pending') pending FROM events e WHERE user_id=? ORDER BY created DESC`, req.user.id)
  .map((e) => ({ id: e.id, kind: e.kind, title: e.title, code: e.code, items: e.items, pending: e.pending, phase: JSON.parse(e.state).phase, capacity: capacityOf(e), look: cleanConfig(JSON.parse(e.config), e.kind).look, players: e.players }))));
app.post('/api/eventos', auth, (req, res) => {
  const kind = req.body.kind, title = str(req.body.title, 80), who = str(req.body.who, 60);
  if (!Object.hasOwn(TIPOS, String(kind))) fail(400, 'Elige qué vas a montar');
  if (!title) fail(400, 'Ponle un nombre');
  res.json({ id: createEvent(req.user.id, kind, title, { ...cleanConfig({ look: { theme: req.body.theme } }, kind), who }, template(kind, who)) });
});
app.get('/api/eventos/:id', auth, owned, (req, res) => res.json(fullEvent(req.ev)));
app.put('/api/eventos/:id', auth, owned, (req, res) => {
  if (!['lobby', 'end'].includes(JSON.parse(req.ev.state).phase)) fail(409, 'El concurso está en directo. Termínalo para poder editarlo.');
  // Dos editores abiertos a la vez: el segundo no pisa al primero sin saberlo. La misma pestaña sí puede repetir un guardado.
  const tab = str(req.body.tab, 24) || id(), c = req.body.config, k = req.clave && c && typeof c === 'object';
  if (req.clave && req.body.rev && req.ev.rev !== req.body.rev) fail(409, 'Este evento ha cambiado desde que lo leíste. Vuelve a leerlo.');
  if (req.body.tab && req.ev.rev !== req.body.rev && !req.ev.rev.startsWith(`${tab}:`)) fail(409, 'Este evento se ha cambiado en otra ventana. Recarga la página para seguir.');
  const rev = `${tab}:${id()}`, title = str(req.body.title, 80) || req.ev.title;
  const old = JSON.parse(req.ev.config), config = { ...cleanConfig({ ...old, ...c, ...(k && { look: { ...old.look, ...c.look }, sound: { ...old.sound, ...c.sound } }) }, req.ev.kind), who: old.who };
  const before = [...itemsOf(req.ev.id).map((i) => i.data.image), old.look?.logo];
  tx(() => {
    run('UPDATE events SET title=?, config=?, rev=? WHERE id=?', title, JSON.stringify(config), rev, req.ev.id);
    if (req.clave && !Array.isArray(req.body.items)) return; // no ha dicho nada de las pruebas: se quedan
    run('DELETE FROM items WHERE event_id=?', req.ev.id);
    insertItems(req.ev.id, Array.isArray(req.body.items) ? req.body.items : []);
  });
  const quedan = new Set([...itemsOf(req.ev.id).map((i) => i.data.image), config.look?.logo]);
  releaseMedia(before.filter((f) => f && !quedan.has(f)));
  getRoom(req.ev.id, false)?.reload();
  res.json({ rev, issues: itemsOf(req.ev.id).map(issue) });
});
const copiaEvento = (ev, uid, title) => createEvent(uid, ev.kind, title.slice(0, 80), JSON.parse(ev.config), itemsOf(ev.id).map((i) => ({ type: i.type, ...i.data })));
app.post('/api/eventos/:id/duplicar', auth, owned, (req, res) => res.json({ id: copiaEvento(req.ev, req.user.id, `${req.ev.title} (copia)`) }));
function deleteEvent(ev) {
  const media = [...itemsOf(ev.id).map((i) => i.data.image), ...contribsOf(ev.id).map((c) => c.image), JSON.parse(ev.config).look?.logo];
  dropRoom(ev.id);
  run('DELETE FROM events WHERE id=?', ev.id);
  releaseMedia(media);
}
app.delete('/api/eventos/:id', auth, owned, async (req, res) => { await sinPagosAMedias(req.user.id, (c) => c.event_id === req.ev.id); deleteEvent(req.ev); res.json({ ok: true }); });
app.post('/api/eventos/:id/foto', auth, owned, (req, res) => {
  if (!subeLimit(req.user.id, String(req.body.photo || '').length * 0.75 + 20e3)) fail(429, 'Has subido muchas fotos hoy. Prueba mañana.');
  const image = saveImage(req.body.photo) || fail(400, 'No hemos podido leer esa imagen. Usa JPG, PNG o WebP.');
  res.json({ image });
});
app.get('/api/eventos/:id/resultados.csv', auth, owned, (req, res) => {
  // Las celdas que empiezan por = + - @ se ejecutarían como fórmula en Excel.
  const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`;
  const rows = all('SELECT name, team, score FROM players WHERE event_id=? ORDER BY score DESC, joined', req.ev.id);
  res.type('text/csv').attachment('resultados.csv').send(`\ufeff${[['Nombre', 'Equipo', 'Puntos'], ...rows.map((p) => [p.name, p.team, p.score])].map((r) => r.map(cell).join(';')).join('\r\n')}`);
});
app.get('/api/eventos/:id/fotos.zip', auth, owned, (req, res) => {
  const fotos = contribsOf(req.ev.id).filter((c) => c.image && fs.existsSync(path.join(MEDIA_DIR, c.image))).reverse();
  if (!fotos.length) fail(404, 'Todavía no hay fotos de invitados');
  const clean = (t) => t.replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 40) || 'invitado';
  res.type('zip').attachment('fotos-invitados.zip');
  pipeline(Readable.from(zip(fotos.map((c, i) => ({ name: `${String(i + 1).padStart(3, '0')} ${clean(c.author)}${path.extname(c.image)}`, read: () => fs.readFileSync(path.join(MEDIA_DIR, c.image)) })))), res, (e) => { if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error(e); });
});
app.get('/api/biblioteca', auth, (_req, res) => res.json(PACKS.map((p) => ({ ...p, items: p.items.map((i) => { const { type, data } = cleanItem(i); return { type, ...data }; }) }))));
// Si alguien llena el álbum de basura, quien organiza lo limpia de una vez y cambia el enlace.
app.post('/api/eventos/:id/enlace', auth, owned, (req, res) => {
  const fotos = all("SELECT media FROM contribs WHERE event_id=? AND status='pending' AND media IS NOT NULL", req.ev.id).map((c) => c.media);
  run("DELETE FROM contribs WHERE event_id=? AND status='pending'", req.ev.id);
  run('UPDATE events SET contrib_token=? WHERE id=?', id(9), req.ev.id);
  releaseMedia(fotos);
  getRoom(req.ev.id, false)?.reload();
  res.json({ ok: true });
});
app.patch('/api/eventos/:id/aportaciones/:cid', auth, owned, (req, res) => {
  const c = get('SELECT * FROM contribs WHERE id=? AND event_id=?', req.params.cid, req.ev.id) || fail(404, 'Esa aportación ya no existe');
  if (req.body.status === 'deleted') { run('DELETE FROM contribs WHERE id=?', c.id); if (c.media) releaseMedia([c.media]); }
  else if (['approved', 'pending'].includes(req.body.status)) run('UPDATE contribs SET status=? WHERE id=?', req.body.status, c.id);
  else fail(400, 'Acción desconocida');
  getRoom(req.ev.id, false)?.loadWall();
  res.json({ ok: true });
});

// El mando y la pantalla van por conexión en directo. Esto es lo mismo para quien usa la API.
const enDirecto = (room) => room.views().host();
app.get('/api/eventos/:id/directo', auth, owned, (req, res) => res.json(enDirecto(getRoom(req.ev.id))));
app.post('/api/eventos/:id/mando', auth, owned, (req, res) => {
  const { accion, objeto, activo, sonido } = req.body, room = getRoom(req.ev.id), antes = JSON.stringify(room.state);
  if (typeof accion !== 'string' || !Object.hasOwn(MANDO, accion)) fail(400, `Esa acción no existe. Las que hay son: ${Object.keys(MANDO).join(', ')}`);
  if (['ir_a', 'expulsar', 'ocultar'].includes(accion) && !objeto) fail(400, 'Falta «objeto»');
  if (accion === 'expulsar' && !room.players.has(String(objeto))) fail(404, 'Ese participante no está');
  room.command({ a: MANDO[accion], seq: room.state.seq, id: objeto, v: { ranking: 'ranking', album: 'wall', automatico: activo === true, bolas_solas: activo !== false, sonido, reto_sumar: 1, reto_restar: -1 }[accion] });
  if (!['automatico', 'sonido', 'expulsar'].includes(accion) && JSON.stringify(room.state) === antes) fail(409, 'Eso no se puede hacer en este momento del concurso');
  res.json(enDirecto(room));
});

// ---------- cobros ----------
app.post('/api/pagar', auth, async (req, res) => {
  if (enApp(req)) fail(403, 'Desde la aplicación no se puede comprar');
  if (!paymentsOn) fail(503, 'El pago en línea todavía no está activado');
  const plan = Object.hasOwn(enVenta(), req.body.plan) ? PLANS[req.body.plan] : fail(400, 'Ese plan no existe');
  const anual = req.body.anual === true && plan.anual > 0;
  const ev = req.body.event ? get('SELECT * FROM events WHERE id=? AND user_id=?', String(req.body.event), req.user.id) : null;
  if (plan.mode === 'payment' && !ev) fail(400, 'Elige para qué evento es');
  const url = await enCola(req.user.id, async () => {
    const r = await closeCheckouts(req.user.id, (c) => (plan.mode === 'payment' ? c.event_id === ev.id : c.plan === req.body.plan));
    if (r === 'pendiente') fail(409, 'Ya hay un pago en marcha para esto. Te avisará Stripe cuando se confirme.');
    if (r === 'pagado') fail(409, 'Ese pago ya está hecho. Recarga la página.');
    if (plan.mode === 'payment' && (get('SELECT capacity FROM events WHERE id=?', ev.id)?.capacity ?? Infinity) >= plan.capacity) fail(409, 'Este evento ya tiene ese plan');
    if (plan.mode === 'subscription' && activeSub(req.user.id, req.body.plan)) fail(409, 'Ya tienes esa suscripción');
    return checkout(req.user, req.body.plan, plan.mode === 'payment' ? ev : null, baseUrl(req), anual);
  });
  res.json({ url });
});
app.post('/api/facturacion', auth, async (req, res) => {
  if (!paymentsOn || !req.user.stripe_customer) fail(400, 'Todavía no tienes pagos');
  res.json({ url: await portal(req.user, baseUrl(req)) });
});

// ---------- público: jugar y aportar ----------
// Límites altos a propósito: todo un bar o un banquete sale a internet con la misma IP.
const lookLimit = limiter(5000, 10 * 60e3), joinLimit = limiter(3000, 10 * 60e3), wsLimit = limiter(2000, 30e3);
const MAX_ENVIOS = 40, envioLimit = limiter(MAX_ENVIOS, 24 * 60 * 60e3), pesoLimit = limiter(1.5e9, 24 * 60 * 60e3);
const sinSaludo = new Map(); // conexiones abiertas por cada red que aún no han dicho quiénes son
const byCode = (c) => get('SELECT e.* FROM events e JOIN users u ON u.id=e.user_id WHERE e.code=? AND u.suspendido IS NULL', str(c, 10).toUpperCase());

app.get('/api/sala/:code', (req, res) => {
  if (!lookLimit(ipDe(req))) fail(429, 'Demasiados intentos. Prueba en unos minutos.');
  const ev = byCode(req.params.code) || fail(404, 'No hay ningún concurso con ese código');
  const { teams, look } = cleanConfig(JSON.parse(ev.config), ev.kind);
  res.json({ title: ev.title, code: ev.code, kind: ev.kind, teams, look });
});
app.post('/api/sala/:code/unirse', (req, res) => {
  if (!joinLimit(ipDe(req))) fail(429, 'Demasiados intentos. Prueba en unos minutos.');
  const ev = byCode(req.params.code) || fail(404, 'No hay ningún concurso con ese código');
  const name = str(req.body.name, 20) || fail(400, 'Escribe tu nombre'), room = getRoom(ev.id), teams = room.ev.config.teams;
  if (room.state.phase === 'end') fail(409, 'Este concurso ya ha terminado');
  if (teams.length && !teams.includes(req.body.team)) fail(400, 'Elige tu equipo');
  if ([...room.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase())) fail(409, 'Ese nombre ya está cogido. Prueba con otro.');
  if (room.players.size >= capacityOf(ev)) fail(409, 'La sala está llena. Avisa a quien organiza.');
  const p = { id: id(), event_id: ev.id, token: id(24), name, team: teams.length ? req.body.team : null, score: 0, streak: 0, avatar: cleanAvatar(req.body.avatar), joined: Date.now() };
  run('INSERT INTO players (id, event_id, token, name, team, avatar, joined) VALUES (?,?,?,?,?,?,?)', p.id, p.event_id, p.token, p.name, p.team, JSON.stringify(p.avatar), p.joined);
  room.addPlayer(p); suma('jugadores');
  res.json({ token: p.token });
});

app.get('/api/aportar/:token', (req, res) => { const ev = byToken(req.params.token); const c = cleanConfig(JSON.parse(ev.config), ev.kind); res.json({ title: ev.title, kind: ev.kind, look: c.look, peticiones: c.peticiones.filter((p) => p.text) }); });
app.post('/api/aportar/:token', (req, res) => {
  const ev = byToken(req.params.token), b = req.body, author = str(b.author, 40), text = str(b.text, 240);
  if (!author) fail(400, 'Escribe tu nombre');
  const pide = b.peticion !== undefined && (cleanConfig(JSON.parse(ev.config), ev.kind).peticiones.find((p) => p.id === b.peticion && p.text) || fail(409, 'Quien organiza ha cambiado las preguntas. Recarga la página.'));
  if (pide) b.kind = { foto: 'photo', mentira: 'question' }[pide.tipo] || 'anecdote';
  // Un tope por persona, y otro por evento para el disco: así nadie llena solo el álbum de los demás.
  let quien = /(?:^|;\s*)quien=([a-f0-9]{24})/.exec(req.headers.cookie || '')?.[1];
  if (!quien) res.cookie('quien', (quien = id()), { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 30 * 864e5 });
  if (!envioLimit(`${ev.id}|${quien}`)) fail(429, 'Ya has mandado muchas cosas. ¡Gracias! Deja sitio a los demás.');
  if (b.kind === 'photo' && !pesoLimit(ev.id, String(b.photo || '').length * 0.75)) fail(429, 'Hoy ya no caben más fotos. Prueba mañana.');
  if (!['photo', 'anecdote', 'question'].includes(b.kind)) fail(400, 'Elige qué quieres mandar');
  if (get('SELECT COUNT(*) n FROM contribs WHERE event_id=?', ev.id).n >= MAX_CONTRIBS) fail(409, 'El álbum está completo. ¡Gracias igualmente!');
  const data = { text };
  if (b.kind === 'question' && pide) {
    // La mentira va primero: es la respuesta que hay que acertar.
    data.options = [0, 1, 2].map((i) => str(b.options?.[i], 80)); data.text = `¿Cuál es la mentira de ${author}?`;
    if (new Set(data.options.map((o) => o.toLowerCase())).size < 3 || data.options.includes('')) fail(400, 'Escribe dos verdades y una mentira, las tres distintas');
  } else if (b.kind === 'question') {
    data.options = (Array.isArray(b.options) ? b.options : []).map((o) => str(o, 80)).filter(Boolean).slice(0, 4);
    if (!text || data.options.length < 2) fail(400, 'Escribe la pregunta, la respuesta buena y al menos una falsa');
  } else if (b.kind === 'anecdote' && !text) fail(400, pide ? 'Escribe tu respuesta' : 'Cuenta la anécdota');
  if (pide) data.peticion = { id: pide.id, text: pide.text };
  const media = b.kind === 'photo' ? saveImage(b.photo, 3e6) || fail(400, 'No hemos podido leer esa foto. Prueba con otra.') : null;
  run('INSERT INTO contribs (id, event_id, author, kind, data, media, status, created) VALUES (?,?,?,?,?,?,?,?)', id(), ev.id, author, b.kind, JSON.stringify(data), media, 'pending', Date.now());
  res.json({ ok: true });
});

const qr = async (res, url) => res.type('svg').set('Cache-Control', 'no-cache').send(await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#10231c', light: '#ffffff' } }));
app.get('/qr/jugar/:code', (req, res) => (/^[A-Z0-9]{5}$/.test(req.params.code) ? qr(res, `${baseUrl(req)}/j/${req.params.code}`) : fail(404, 'No existe')));
app.get('/qr/aportar/:token', (req, res) => (/^[a-f0-9]{18}$/.test(req.params.token) ? qr(res, `${baseUrl(req)}/aportar/${req.params.token}`) : fail(404, 'No existe')));

// ---------- ficheros y páginas ----------
app.use('/media', (req, _res, next) => (MEDIA_RE.test(req.path.slice(1)) ? next() : fail(404, 'No existe')), express.static(MEDIA_DIR, { immutable: true, maxAge: '30d' }));
for (const pkg of ['@fontsource-variable/archivo', '@fontsource-variable/bodoni-moda', '@fontsource/shrikhand', '@fontsource/bowlby-one'])
  app.use('/fuentes', express.static(path.join(ROOT, 'node_modules', pkg, 'files'), { immutable: true, maxAge: '365d' }));
app.get('/js/jsqr.js', comprimido(fs.readFileSync(path.join(ROOT, 'node_modules/jsqr/dist/jsQR.js')), 'text/javascript', 'public, max-age=2592000'));
app.use(adaptados(PUBLIC));
app.use(express.static(PUBLIC, { index: false, redirect: false }));
// Con esto, los enlaces y los QR se abren en la aplicación de quien la tenga instalada.
const { ANDROID_SHA256 = '', APPLE_EQUIPO = '' } = process.env, APP_ID = 'com.hazpina.app', ENLACES = ['/j/*', '/pantalla/*', '/aportar/*', '/entrar', '/app'];
app.get('/.well-known/assetlinks.json', (_req, res) => res.json(ANDROID_SHA256 ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: ANDROID_SHA256.split(',').map((x) => x.trim()) } }] : []));
app.get('/.well-known/apple-app-site-association', (_req, res) => res.json({ applinks: { details: APPLE_EQUIPO ? [{ appIDs: [`${APPLE_EQUIPO}.${APP_ID}`], components: ENLACES.map((p) => ({ '/': p })) }] : [] } }));
const page = (file) => comprimido(pagina(PUBLIC, file), 'text/html');
montarApi(app, { auth, fail, confirmPass, baseUrl, ipDe, puerto: () => server.address().port });
montarAdmin(app, { auth, fail, confirmPass, borraCuenta, copiaEvento, baseUrl, borraEvento: async (ev) => { await sinPagosAMedias(ev.user_id, (c) => c.event_id === ev.id); deleteEvent(ev); } });
montarWeb(app, { baseUrl, enApp, cuenta, fail });
// Los enlaces de los correos abren una página con un botón: algunos antivirus visitan los enlaces solos.
const boton = (accion, token, texto, bien) => `<form data-accion="${accion}" data-token="${esc(token)}" data-bien="${bien}"><button class="btn fuerte">${texto}</button><p class="dicho" role="status"></p></form>`;
app.get('/boletin/:token', (req, res) => res.set('Cache-Control', 'no-store').send(mensajePagina(baseUrl(req), 'Confirma que quieres recibir nuestros correos', 'Ideas para tus eventos y novedades, de vez en cuando.', boton('/api/boletin/confirmar', req.params.token, 'Sí, apúntame', 'Listo. Ya estás en la lista.'))));
app.get('/baja/:token', (req, res) => res.set('Cache-Control', 'no-store').send(mensajePagina(baseUrl(req), 'Dejar de recibir correos', 'No te mandaremos más novedades ni ideas. Seguirás recibiendo lo imprescindible de tu cuenta, si la tienes.', boton('/api/boletin/baja', req.params.token, 'Darme de baja', 'Hecho. No recibirás más.'))));
// El botón «Cancelar suscripción» que ponen Gmail y otros llama aquí directamente.
app.post('/baja/:token', (req, res) => { const email = abre('baja', req.params.token); if (!email) fail(400, 'Este enlace no es válido'); daBaja(email); res.end(); });
app.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\n${['admin', 'api', 'panel', 'cuenta', 'evento', 'directo', 'pantalla', 'j', 'aportar', 'cartel', 'boletin', 'baja', 'qr', 'conexiones', 'autorizar', 'oauth', 'mcp'].map((x) => `Disallow: /${x}/`).join('\n')}\nDisallow: /panel$\nDisallow: /cuenta$\nDisallow: /admin$\n\nSitemap: ${baseUrl(req)}/sitemap.xml\n`));
app.get('/admin', (req, res, next) => { const u = userOf(req); if (!u) return res.redirect('/entrar?volver=/admin'); return u.rol === 'admin' ? next() : fail(404, 'Esta página no existe'); });
app.get('/legal/:doc', (req, res) => (Object.hasOwn(LEGAL, req.params.doc) ? res.type('html').send(paginaLegal(req.params.doc, enApp(req))) : fail(404, 'Esta página no existe')));
for (const [route, file] of [['/app', 'app'], ['/entrar', 'entrar'], ['/panel', 'panel'], ['/cuenta', 'cuenta'], ['/conexiones', 'conexiones'], ['/autorizar', 'conexiones'], ['/evento/:id', 'evento'], ['/directo/:id', 'directo'],
  ['/pantalla/:code', 'pantalla'], ['/j/:code', 'jugar'], ['/aportar/:token', 'aportar'], ['/cartel/:id', 'cartel'], ['/admin', 'admin']]) app.get(route, page(`${file}.html`));

app.use((req) => fail(404, 'Esta página no existe'));
app.use((err, req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500 && !(err instanceof Fail)) console.error(err);
  const msg = err instanceof Fail ? err.message : status === 413 ? 'La foto pesa demasiado' : status < 500 ? 'Petición no válida' : 'Algo ha fallado. Prueba otra vez.';
  if (/^\/(api|oauth|mcp)\b/.test(req.path)) return res.status(status).json({ error: msg });
  res.status(status).type('html').send(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(msg)}</title><script src="/js/arranque.js"></script><link rel="stylesheet" href="/css/base.css"><main class="mensaje"><h1>${esc(msg)}</h1><a class="btn fuerte" href="/">Ir al inicio</a></main></html>`);
});

// ---------- tiempo real ----------
export const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  if (req.url !== '/ws' || !sameOrigin(req)) return socket.destroy();
  // Igual que req.ip: detrás del servidor web, la última dirección la escribe él y no se puede inventar.
  deCloudflare(req);
  req.ip = (hayProxy() && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || socket.remoteAddress;
  // En un local todos salen por la misma dirección: un abuso no puede dejar fuera al mando ni a la tele de la casa.
  if ((!wsLimit(ipDe(req)) || (sinSaludo.get(ipDe(req)) || 0) >= 600) && !userOf(req)) return socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
  wss.handleUpgrade(req, socket, head, (ws) => connect(ws, req));
});

// Medir la red de cada aparato sirve para repartir bien los turnos, y para soltar pronto a quien se ha quedado sin conexión.
// Se cuentan avisos sin contestar, no segundos: si quien se queda parado es el servidor, al volver no echa a toda la sala.
const LATIDO = Number(process.env.LATIDO_MS ?? 4000), CALLADO = 5;
const late = (ws) => { ws.callado++; ws.pingEn = Date.now(); ws.ping(String(ws.pingEn)); };
const MAX_TELES = 30, MAX_COPIAS = 6;

function connect(ws, req) {
  let sock = null, room = null, budget = 40, espera = ipDe(req);
  sinSaludo.set(espera, (sinSaludo.get(espera) || 0) + 1);
  const saluda = () => { if (!espera) return; const n = sinSaludo.get(espera) - 1; if (n > 0) sinSaludo.set(espera, n); else sinSaludo.delete(espera); espera = null; };
  ws.callado = 0; ws.red = [];
  const refill = setInterval(() => { budget = 40; }, 5000);
  const hello = setTimeout(() => { if (!sock) ws.close(4000, 'sin saludo'); }, 10000);
  ws.on('pong', (d) => { ws.callado = 0; if (String(d) === String(ws.pingEn)) { ws.red.push(Date.now() - ws.pingEn); if (ws.red.length > 6) ws.red.shift(); } });
  ws.on('error', () => ws.terminate());
  ws.on('message', (raw) => {
    if (--budget < 0) return ws.close(4008, 'demasiados mensajes');
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (!sock) {
        if (m.t !== 'hello') return;
        let ev = null, playerId = null;
        if (m.role === 'host') { const u = userOf(req); ev = u && get('SELECT * FROM events WHERE id=? AND user_id=?', String(m.id), u.id); }
        else if (m.role === 'screen') { ev = byCode(m.code); if (!ev && !lookLimit(ipDe(req))) return ws.terminate(); }
        else if (m.role === 'player') {
          const p = get('SELECT p.id, p.event_id FROM players p JOIN events e ON e.id=p.event_id JOIN users u ON u.id=e.user_id WHERE p.token=? AND u.suspendido IS NULL', String(m.token));
          ev = p && get('SELECT * FROM events WHERE id=? AND code=?', p.event_id, str(m.code, 10));
          playerId = ev ? p.id : null;
        }
        if (!ev) { ws.send('{"t":"gone"}'); return ws.close(4004, 'no existe'); }
        clearTimeout(hello); saluda();
        sock = { ws, role: m.role, playerId, last: null };
        room = getRoom(ev.id);
        const iguales = [...room.sockets].filter((s) => s.role === m.role && s.playerId === playerId);
        // La tele abierta con la cuenta de quien organiza entra siempre.
        if (m.role === 'screen' && userOf(req)?.id !== ev.user_id && iguales.length >= MAX_TELES) { sock = room = null; return ws.close(4009, 'demasiadas pantallas'); }
        if (m.role !== 'screen' && iguales.length >= MAX_COPIAS) iguales[0].ws.close(4009, 'abierto en otro sitio');
        room.attach(sock);
        late(ws); setTimeout(() => { if (ws.readyState === 1) late(ws); }, 1000);
        // Si se cierra la sesión o cambia la contraseña, el mando abierto con la anterior deja de valer.
        if (m.role === 'host') ws.vigente = () => userOf(req)?.id === ev.user_id;
      } else if (m.t === 'p') { if (Number.isFinite(m.c)) ws.send(`{"t":"p","c":${m.c},"now":${Date.now()}}`); }
      else if (sock.role === 'host' && m.t === 'cmd') { if (ws.vigente()) room.command(m); else ws.close(1012, 'sesión cerrada'); }
      else if (sock.role === 'player' && sock.playerId && m.t === 'answer') { const text = room.answer(sock.playerId, m, sock); if (text) ws.send(JSON.stringify({ t: 'toast', text })); }
      else if (sock.role === 'player' && sock.playerId && m.t === 'team') room.setTeam(sock.playerId, m.team);
      else if (sock.role === 'screen' && m.t === 'sound') room.soundState(sock, m);
      else if (sock.role === 'player' && sock.playerId && m.t === 'buzz') room.buzz(sock.playerId, m, sock);
      else if (sock.role === 'player' && sock.playerId && m.t === 'react') room.react(sock, m.v);
      else if (sock.role === 'player' && sock.playerId && m.t === 'claim') { const text = room.claim(sock.playerId, m, sock); ws.send(JSON.stringify({ t: 'toast', text: text || '', de: 'claim' })); }
    } catch (e) { console.error(e); }
  });
  ws.on('close', () => { saluda(); clearInterval(refill); clearTimeout(hello); if (room && !room.dead) room.detach(sock); });
}
setInterval(() => { for (const ws of wss.clients) { if (ws.callado > CALLADO) ws.terminate(); else if (ws.vigente && !ws.vigente()) ws.close(1012, 'sesión cerrada'); else late(ws); } }, LATIDO).unref();

siembra(); fijaAforos(); arranca();
sweepMedia();
setInterval(() => { try { sweepMedia(); } catch (e) { console.error(e); } }, 6 * 3600e3).unref();

// El túnel y Caddy guardan las conexiones más de los 5 segundos que da Node: si se cierra una justo al usarla, esa petición falla.
server.keepAliveTimeout = 120e3;
const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`${MARCA} en http://localhost:${server.address().port} · cobros ${paymentsOn ? 'activados' : 'desactivados'}`));
if (!legalOk) console.warn('Aviso: faltan datos del titular en los textos legales. Ejecuta: npm run comprobar');

// Al actualizar, el servidor se para con aviso: los móviles se reconectan solos y la partida sigue donde estaba.
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
  vuelca();
  for (const ws of wss.clients) ws.close(1012, 'reinicio');
  server.close(); server.closeAllConnections();
  setTimeout(() => process.exit(0), 300);
});
