// Contactos, campañas, correos automáticos y estadísticas propias.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { all, get, id, run, tx } from './db.js';
import { guarda, lee } from './ajustes.js';
import { BASE, correoOn, enviar } from './correo.js';
import { claveIp, limiter } from './auth.js';
import { ACTIVE } from './plans.js';

const H = 3600e3, DIA = 24 * H;
export const hoy = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

// ---------- enlaces de confirmar y darse de baja, firmados: no hace falta guardar una clave por persona ----------
const firma = (uso, email) => createHmac('sha256', lee('secreto')).update(`${uso}|${email}`).digest('hex').slice(0, 32);
const enlace = (uso, email) => `${uso}/${Buffer.from(email).toString('base64url')}.${firma(uso, email)}`;
export function abre(uso, token) {
  const [a, f = ''] = String(token).split('.'), email = Buffer.from(a, 'base64url').toString();
  const x = Buffer.from(firma(uso, email)), y = Buffer.from(f);
  return email && x.length === y.length && timingSafeEqual(x, y) ? email : null;
}
export const urlBaja = (email) => `${BASE}/${enlace('baja', email)}`;

// ---------- cola de envío ----------
const encola = (clave, email, tipo, datos = {}, campana = null) =>
  run('INSERT INTO envios (id, clave, email, campana, tipo, datos, cuando) VALUES (?,?,?,?,?,?,?) ON CONFLICT (clave, email) DO NOTHING', id(), clave, email, campana, tipo, JSON.stringify(datos), Date.now()).changes > 0;
// Tres correos al día como mucho a una dirección que nadie ha confirmado, aunque se borre la cuenta y se vuelva a crear.
const porCorreo = limiter(3, DIA);
const sinConfirmar = (clave, email, tipo, datos) => (!porCorreo.lleno(email) && encola(clave, email, tipo, datos) ? porCorreo(email) : false);
export const responde = (email, datos) => encola(`respuesta-${id()}`, email, 'respuesta', datos);

// ---------- contactos: nadie recibe publicidad sin haberlo pedido y confirmado desde su correo ----------
// "avisa": quien lo pide no ha demostrado que el correo es suyo. Se manda el enlace igualmente, sin contarle que ya estaba apuntado.
export function apunta(email, origen, avisa) {
  const c = get('SELECT * FROM contactos WHERE email=?', email);
  if (c?.status === 'activo') { if (avisa) sinConfirmar(`confirma-${hoy()}`, email, 'confirma'); return; }
  if (c) run("UPDATE contactos SET status='pendiente', origen=?, created=? WHERE id=?", origen, Date.now(), c.id);
  else run("INSERT INTO contactos (id, email, status, origen, created) VALUES (?,?,'pendiente',?,?)", id(), email, origen, Date.now());
  // Una petición al día por dirección: nadie puede usar el formulario para molestar a otra persona.
  sinConfirmar(`confirma-${hoy()}`, email, 'confirma');
}
export function confirma(email) {
  run("UPDATE contactos SET status='activo', confirmado=?, baja=NULL WHERE email=? AND status='pendiente'", Date.now(), email);
  run('UPDATE users SET verificado=1 WHERE email=?', email); // ha abierto un enlace que solo llega a ese buzón
  return estadoContacto(email) === 'activo';
}
export function daBaja(email) {
  run("INSERT INTO contactos (id, email, status, origen, created, baja) VALUES (?,?,'baja','baja',?,?) ON CONFLICT (email) DO UPDATE SET status='baja', baja=excluded.baja", id(), email, Date.now(), Date.now());
  run("DELETE FROM envios WHERE email=? AND status='espera' AND tipo NOT IN ('confirma','bienvenida','respuesta')", email);
}
export const estadoContacto = (email) => get('SELECT status FROM contactos WHERE email=?', email)?.status || null;

const VIVA = `EXISTS (SELECT 1 FROM subs s WHERE s.user_id=u.id AND s.status IN (${ACTIVE.map((x) => `'${x}'`).join(',')}))`;
// Quien pagó antes de que hubiera libro de ventas se reconoce por el aforo de sus eventos o por su suscripción.
export const PAGO = `(EXISTS (SELECT 1 FROM pagos p WHERE p.user_id=u.id) OR EXISTS (SELECT 1 FROM events e WHERE e.user_id=u.id AND e.capacity>0) OR EXISTS (SELECT 1 FROM subs s WHERE s.user_id=u.id AND s.id NOT LIKE 'manual_%') OR ${VIVA})`;
export const SEGMENTOS = {
  todos: ['Todos los contactos', ''],
  sincuenta: ['Solo boletín, sin cuenta', 'AND u.id IS NULL'],
  sinevento: ['Con cuenta y sin ningún evento', 'AND u.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM events e WHERE e.user_id=u.id)'],
  gratis: ['Con eventos y sin haber pagado', `AND EXISTS (SELECT 1 FROM events e WHERE e.user_id=u.id) AND NOT ${PAGO}`],
  clientes: ['Han pagado alguna vez', `AND ${PAGO}`],
  suscritos: ['Con suscripción activa', `AND ${VIVA}`],
  bajas: ['Tuvieron suscripción y ya no', `AND EXISTS (SELECT 1 FROM subs s WHERE s.user_id=u.id) AND NOT ${VIVA}`],
  ...Object.fromEntries([['bar', 'bares'], ['boda', 'bodas'], ['cumple', 'cumpleaños'], ['despedida', 'despedidas'], ['empresa', 'empresas']].map(([k, n]) => [`tipo-${k}`, [`Han montado eventos de ${n}`, `AND EXISTS (SELECT 1 FROM events e WHERE e.user_id=u.id AND e.kind='${k}')`]])),
};
const DE = "FROM contactos c LEFT JOIN users u ON u.email=c.email WHERE c.status='activo' AND u.suspendido IS NULL";
export const cuantos = (seg) => get(`SELECT COUNT(*) n ${DE} ${SEGMENTOS[seg][1]}`).n;

// ---------- correos automáticos ----------
export const AUTOS = {
  bienvenida: { nombre: 'Bienvenida', cuando: 'Al crear la cuenta. Es un aviso del servicio y llega a todo el mundo.', servicio: true, asunto: 'Tu cuenta de Haz Piña está lista',
    texto: 'Hola, {nombre}:\n\nYa puedes montar tu primer concurso. Se tarda poco, porque las primeras preguntas vienen escritas.\n\n1. Elige qué vas a celebrar y el estilo.\n2. Cambia las preguntas que quieras.\n3. Abre la pantalla en la tele y prueba con tu móvil.\n\n**[Montar mi concurso](/panel)**\n\nEs gratis con hasta 10 personas por evento. Haz un ensayo antes del día y, si algo no te sale, [escríbenos](/contacto).' },
  sinevento: { nombre: 'Aún sin evento', cuando: 'Dos días después de crear la cuenta, si no ha montado nada.', asunto: '¿Te echamos una mano con el primero?',
    texto: 'Hola, {nombre}:\n\nCreaste tu cuenta y todavía no has montado ningún concurso. Lo más rápido es elegir un tipo de evento y dejar las preguntas que ya trae.\n\n**[Montar el primero](/panel)**\n\nSi prefieres leer antes cómo se organiza, en [el blog](/blog) hay guías paso a paso.' },
  pagoamedias: { nombre: 'Pago sin terminar', cuando: 'Tres horas después de abrir el pago, si no se completa.', asunto: 'Te quedaste a un paso',
    texto: 'Hola, {nombre}:\n\nEmpezaste a contratar un plan y el pago no se completó. No se te ha cobrado nada. Si fue un problema con la tarjeta, puedes intentarlo otra vez desde tu panel.\n\n**[Volver a mi panel](/panel)**\n\nSi tienes una duda antes de decidirte, [pregúntanos](/contacto).' },
  opinion: { nombre: 'Después del evento', cuando: 'Al día siguiente de terminar un evento con tres o más participantes.', asunto: '¿Qué tal fue «{evento}»?',
    texto: 'Hola, {nombre}:\n\nHace poco terminó «{evento}». ¿Nos cuentas cómo fue? Son dos minutos y nos sirve para mejorar.\n\n**[Dejar mi opinión](/panel?opinion=1)**\n\nLas fotos de los invitados y los resultados siguen en tu panel, por si quieres descargarlos.' },
};
export const auto = (k) => ({ activo: true, asunto: AUTOS[k].asunto, texto: AUTOS[k].texto, ...lee('autos')?.[k] });
// Lo que escribe la gente (su nombre, el del evento) no puede colar enlaces en un correo.
const rellena = (t, d) => t.replace(/\{(nombre|evento)\}/g, (x, k) => String(d[k] ?? '').replace(/[[\]()*{}#>\n]|https?:\/\/|www\.|\.(?=\w)/gi, ' ').replace(/\s+/g, ' ').trim());
export const bienvenida = (email, nombre) => auto('bienvenida').activo && sinConfirmar('bienvenida', email, 'bienvenida', { nombre });

export function mensaje(e) {
  const d = JSON.parse(e.datos);
  if (e.tipo === 'confirma') return { subject: 'Confirma tu correo', body: `Alguien, esperamos que tú, ha pedido recibir en esta dirección ideas y novedades de Haz Piña.\n\n**[Sí, quiero recibirlas](/${enlace('boletin', e.email)})**\n\nSi no has sido tú, no hagas nada: sin confirmar no te escribiremos más.` };
  if (e.tipo === 'respuesta') return { subject: d.subject, body: d.body, cita: d.cita };
  if (e.tipo === 'campana') { const c = get('SELECT * FROM campanas WHERE id=?', e.campana); return deCampana(c, d.nombre, e.email); }
  const a = auto(e.tipo);
  return { subject: rellena(a.asunto, d), body: rellena(a.texto, d), utm: e.tipo, ...(!AUTOS[e.tipo].servicio && { baja: urlBaja(e.email) }) };
}
// Quien solo está en el boletín no tiene nombre: el saludo se queda en «Hola:».
export const deCampana = (c, nombre, email) => {
  const t = (x) => (nombre ? rellena(x, { nombre }) : x.replace(/,? *\{nombre\}/g, ''));
  return { subject: t(c.subject), body: t(c.body), baja: urlBaja(email), utm: `c-${c.id.slice(0, 8)}` };
};
let enviando = false, pausa = 0, caido = false;
const SERVICIO = ['confirma', 'bienvenida', 'respuesta'];
// El rechazo es de esa persona o de ese mensaje. Lo demás (contraseña, conexión, cuota agotada) es de la cuenta de correo y afecta a todos.
const esSuyo = (e) => (e.command === 'RCPT TO' || e.command === 'DATA' || e.code === 'EMESSAGE') && !/quota|cuota|limit|too many|\brate\b/i.test(e.message);
export async function despacha() {
  if (!correoOn || enviando || Date.now() < pausa) return;
  // Una campaña se queda detrás de los correos que alguien está esperando.
  const e = get("SELECT * FROM envios WHERE status='espera' AND cuando<=? ORDER BY campana IS NOT NULL, cuando LIMIT 1", Date.now());
  if (!e) return;
  // Puede haberse dado de baja, o haberse parado la campaña, mientras esperaba un reintento.
  if ((!SERVICIO.includes(e.tipo) && estadoContacto(e.email) !== 'activo') || (e.campana && get('SELECT status FROM campanas WHERE id=?', e.campana)?.status !== 'enviando')) {
    run('DELETE FROM envios WHERE id=?', e.id);
    if (e.campana) cierra(e.campana);
    return;
  }
  enviando = true;
  // Se marca antes de mandarlo: si el servidor se reinicia a mitad, es mejor que falte uno que mandarlo dos veces.
  run("UPDATE envios SET status='enviando', intentos=intentos+1 WHERE id=?", e.id);
  try {
    await enviar(e.email, mensaje(e));
    run("UPDATE envios SET status='enviado', enviado=?, datos='{}' WHERE id=?", Date.now(), e.id); caido = false;
  } catch (err) {
    if (!esSuyo(err)) {
      pausa = Date.now() + 10 * 60e3;
      run("UPDATE envios SET status='espera', intentos=?, error=?, cuando=? WHERE id=?", e.intentos, String(err.message).slice(0, 200), pausa, e.id);
      if (!caido) console.error(`El servidor de correo no funciona. Los envíos esperan y se prueba cada diez minutos: ${err.message}`);
      caido = true; return;
    }
    const fin = err.responseCode >= 500 || e.intentos >= 3;
    run('UPDATE envios SET status=?, error=?, cuando=? WHERE id=?', fin ? 'fallo' : 'espera', String(err.message).slice(0, 200), Date.now() + 10 * 60e3 * 3 ** e.intentos, e.id);
    if (fin) console.error(`Correo no entregado (${e.tipo}): ${err.message}`);
  } finally { enviando = false; }
  if (e.campana) cierra(e.campana);
}
const cierra = (cid) => { if (!get("SELECT 1 x FROM envios WHERE campana=? AND status IN ('espera','enviando')", cid)) run("UPDATE campanas SET status='enviada', enviada=? WHERE id=? AND status='enviando'", Date.now(), cid); };
export function lanza(c) {
  tx(() => {
    for (const r of all(`SELECT c.email, u.name ${DE} ${SEGMENTOS[c.segment][1]}`)) encola(`campana-${c.id}`, r.email, 'campana', { nombre: r.name || '' }, c.id);
    run("UPDATE campanas SET status='enviando', enviar=NULL WHERE id=?", c.id);
    cierra(c.id);
  });
}
const conPermiso = (sql, ...a) => all(`SELECT u.email, u.name, x.* FROM (${sql}) x JOIN users u ON u.id=x.uid JOIN contactos c ON c.email=u.email AND c.status='activo' WHERE u.suspendido IS NULL`, ...a);
export function automaticos(now = Date.now()) {
  if (!correoOn) return;
  for (const c of all("SELECT * FROM campanas WHERE status='programada' AND enviar<=?", now)) lanza(c);
  if (auto('sinevento').activo) for (const u of conPermiso('SELECT id uid FROM users WHERE created BETWEEN ? AND ? AND NOT EXISTS (SELECT 1 FROM events e WHERE e.user_id=users.id)', now - 9 * DIA, now - 2 * DIA)) encola('sinevento', u.email, 'sinevento', { nombre: u.name });
  if (auto('pagoamedias').activo) for (const u of conPermiso('SELECT user_id uid, MIN(created) desde FROM checkouts WHERE pendiente=0 AND created BETWEEN ? AND ? GROUP BY user_id', now - DIA, now - 3 * H)) if (!get('SELECT 1 x FROM pagos WHERE user_id=? AND created>?', u.uid, u.desde)) encola(`pago-${hoy(u.desde).slice(0, 7)}`, u.email, 'pagoamedias', { nombre: u.name });
  if (auto('opinion').activo) for (const u of conPermiso('SELECT user_id uid, title FROM events WHERE terminado BETWEEN ? AND ? AND (SELECT COUNT(*) FROM players p WHERE p.event_id=events.id) >= 3', now - 5 * DIA, now - 18 * H)) if (!get('SELECT 1 x FROM opiniones WHERE user_id=?', u.uid)) encola('opinion', u.email, 'opinion', { nombre: u.name, evento: u.title });
  // Lo que ya no hace falta conservar.
  run("DELETE FROM contactos WHERE status='pendiente' AND created<?", now - 30 * DIA);
  run("DELETE FROM envios WHERE status IN ('enviado','fallo') AND tipo IN ('confirma','respuesta') AND cuando<?", now - 30 * DIA);
}

// ---------- estadísticas sin cookies: en disco solo quedan sumas por día ----------
// Para no contar dos veces a la misma persona se usa una huella que solo vive en memoria y cambia cada día.
const MAX = 50000;
let sal = randomBytes(16), dia = hoy(), vistos = new Map(), bufer = new Map();
const huella = (req) => createHash('sha256').update(sal).update(claveIp(req.ip)).update(req.headers['user-agent'] || '').digest('base64url').slice(0, 16);
const BOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|headless|lighthouse|facebookexternalhit|whatsapp|telegram|node|axios|scan|check/i;
const palabra = (x) => (typeof x === 'string' ? x : '').toLowerCase().replace(/[^\p{L}\p{N}._-]/gu, '').slice(0, 40);
const BUSCA = [[/(^|\.)google\./, 'google'], [/(^|\.)bing\.com$/, 'bing'], [/duckduckgo/, 'duckduckgo'], [/instagram/, 'instagram'], [/(facebook|fb)\.com$/, 'facebook'], [/^t\.co$|twitter|^x\.com$/, 'x'], [/linkedin|lnkd/, 'linkedin'], [/tiktok/, 'tiktok'], [/youtube|youtu\.be/, 'youtube'], [/chatgpt|openai/, 'chatgpt']];
function procede(req) {
  const utm = palabra(req.query.utm_source);
  if (utm) return utm;
  try { const u = new URL(req.headers.referer); return u.host === req.headers.host ? 'directo' : BUSCA.find(([re]) => re.test(u.hostname))?.[1] || palabra(u.hostname.replace(/^www\./, '')); } catch { return 'directo'; }
}
const pideNo = (h) => h['sec-gpc'] === '1' || h.dnt === '1';
export function cuenta(req, ruta) {
  if (BOT.test(req.headers['user-agent'] || 'bot') || pideNo(req.headers) || /prefetch|prerender/.test(req.headers['sec-purpose'] || req.headers.purpose || '')) return;
  if (hoy() !== dia) { vuelca(); dia = hoy(); sal = randomBytes(16); vistos = new Map(); }
  const h = huella(req);
  let v = vistos.get(h);
  if (!v) {
    if (vistos.size >= MAX) return;
    vistos.set(h, (v = { origen: procede(req), campana: palabra(req.query.utm_campaign), rutas: new Set() }));
    anota('*', v, true);
  }
  const primera = !v.rutas.has(ruta) && v.rutas.size < 60;
  if (primera) v.rutas.add(ruta);
  anota(ruta, v, primera);
}
function anota(ruta, { origen, campana }, persona) {
  const k = JSON.stringify([ruta, origen, campana]), x = bufer.get(k) || [0, 0];
  if (!bufer.has(k) && bufer.size > 5000) return;
  bufer.set(k, [x[0] + 1, x[1] + (persona ? 1 : 0)]);
}
export const origenDe = (req) => { const v = !pideNo(req.headers) && vistos.get(huella(req)); return v ? [v.origen, v.campana].filter(Boolean).join(' / ') : ''; };
export function vuelca() {
  if (!bufer.size) return;
  const b = bufer; bufer = new Map();
  tx(() => { for (const [k, [v, p]] of b) run('INSERT INTO visitas (dia, ruta, origen, campana, vistas, personas) VALUES (?,?,?,?,?,?) ON CONFLICT (dia, ruta, origen, campana) DO UPDATE SET vistas=vistas+excluded.vistas, personas=personas+excluded.personas', dia, ...JSON.parse(k), v, p); });
}
export const suma = (clave, n = 1) => run('INSERT INTO metricas (dia, clave, n) VALUES (?,?,?) ON CONFLICT (dia, clave) DO UPDATE SET n=n+excluded.n', hoy(), clave, n);

export function arranca() {
  run("UPDATE envios SET status='fallo', error='Se reinició el servidor mientras se enviaba' WHERE status='enviando'");
  for (const c of all("SELECT id FROM campanas WHERE status='enviando'")) cierra(c.id);
  const porMinuto = Math.max(1, Math.min(600, Number(process.env.CORREOS_POR_MINUTO) || 30));
  const seguro = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); } };
  setInterval(seguro(despacha), 60e3 / porMinuto).unref();
  setInterval(seguro(vuelca), 15e3).unref();
  setInterval(seguro(() => automaticos()), 5 * 60e3).unref();
  setInterval(seguro(() => {
    if (lee('limpieza') === hoy()) return;
    guarda('limpieza', hoy());
    run('DELETE FROM visitas WHERE dia<?', hoy(Date.now() - 760 * DIA)); run('DELETE FROM registro WHERE created<?', Date.now() - 730 * DIA); run('DELETE FROM avisos WHERE created<?', Date.now() - 90 * DIA);
  }), H).unref();
}
