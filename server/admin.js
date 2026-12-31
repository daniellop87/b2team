// Panel de administración. Solo entra quien tiene el papel de administrador, que se da desde el servidor: npm run admin -- jefe correo@ejemplo.es
import fs from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes } from 'node:crypto';
import { all, asegura, DATA_DIR, get, id, MEDIA_DIR, run, tx } from './db.js';
import { guarda, lee, pedida, relee, TEXTOS, web } from './ajustes.js';
import { aplicaPlanes, ACTIVE, PLANS } from './plans.js';
import { activaCupon, cancelaSub, capacityOf, creaCupon, cupones, fijaAforos, paymentsOn } from './pay.js';
import { newReset } from './auth.js';
import { BASE, componer, correoClave, correoOn, enviar } from './correo.js';
import { AUTOS, auto, automaticos, cuantos, deCampana, hoy, lanza, PAGO, responde, SEGMENTOS } from './marketing.js';
import { enlaceOk, imagenOk } from './md.js';
import { legalOk } from './legal.js';
import { str } from './items.js';
import { dropRoom, enJuego, getRoom } from './live.js';
import { releaseMedia, saveImage } from './media.js';
import { olvida, previa } from './web.js';

const DIA = 864e5, VIVAS = ACTIVE.map((x) => `'${x}'`).join(',');
// ---------- segundo paso para entrar: los códigos de seis cifras de Google Authenticator y similares ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const nuevoTotp = () => [...randomBytes(32)].map((b) => B32[b % 32]).join('');
const totp = (clave, paso) => {
  const bits = [...clave].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join(''), k = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(paso));
  const d = createHmac('sha1', k).update(m).digest(), o = d[19] & 15;
  return String((d.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
};
const usados = new Map();
export function totpVale(uid, clave, codigo) {
  const paso = Math.floor(Date.now() / 30e3), c = String(codigo || '').replace(/\s/g, '');
  const p = [paso, paso - 1, paso + 1].find((x) => totp(clave, x) === c);
  if (p === undefined || p <= (usados.get(uid) ?? 0)) return false;
  usados.set(uid, p); // cada código vale una sola vez
  return true;
}

const largo = (v, max) => (typeof v === 'string' ? v : '').replace(/\r/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, max);
const entero = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const csv = (filas) => `\ufeff${filas.map((r) => r.map((v) => `"${String(v ?? '').replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`).join(';')).join('\r\n')}`;
const POR = 50, pagina = (req) => Math.max(0, entero(req.query.pag, 0, 1e6) ?? 0);
const busca = (q) => `%${str(q, 100).replace(/[\\%_]/g, '\\$&')}%`;
const dias = (n) => Array.from({ length: n }, (_, i) => hoy(Date.now() - (n - 1 - i) * DIA));
const tamano = (f) => { try { return fs.statSync(f).size; } catch { return 0; } };

export function montarAdmin(app, { auth, fail, confirmPass, borraEvento, borraCuenta, copiaEvento, baseUrl }) {
  // A quien no es administrador se le contesta como si esto no existiera.
  app.use('/api/admin', auth, (req, res, next) => { if (req.user.rol !== 'admin') fail(404, 'Esta página no existe'); res.set('Cache-Control', 'no-store'); next(); });
  const a = (metodo, ruta, fn) => app[metodo](`/api/admin${ruta}`, async (req, res) => { const r = await fn(req, res); if (!res.headersSent) res.json(r ?? { ok: true }); });
  const anota = (req, accion, detalle = '') => { run('INSERT INTO registro (created, quien, accion, detalle) VALUES (?,?,?,?)', Date.now(), quien(req), accion, String(detalle).slice(0, 300)); asegura(); };
  const quien = (req) => req.user.firma || req.user.email;
  // Con una clave de acceso basta con mandar lo que cambia; los formularios del panel mandan todo.
  const cuerpo = (req, viejo) => (req.clave ? { ...viejo, ...req.body } : req.body);
  const stripeOn = () => paymentsOn || fail(503, 'Los cobros con Stripe no están activados');
  const deStripe = async (fn) => { try { return await fn(); } catch (e) { if (e.stripe) fail(400, e.message); throw e; } };

  // ---------- resumen ----------
  a('get', '/resumen', (req) => {
    const n = [7, 30, 90, 365].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30, l = dias(n), desde = Date.now() - n * DIA, antes = desde - n * DIA;
    const cuenta = (t, d, h = Infinity) => get(`SELECT COUNT(*) n FROM ${t} WHERE created>=? AND created<?`, d, h === Infinity ? 9e15 : h).n;
    const dinero = (d, h) => get('SELECT COALESCE(SUM(importe-devuelto),0) n FROM pagos WHERE created>=? AND created<?', d, h).n;
    const porDia = (filas) => { const m = new Map(); for (const f of filas) { const d = hoy(f.t); m.set(d, (m.get(d) || 0) + f.v); } return l.map((d) => m.get(d) || 0); };
    const met = (k) => { const m = new Map(all('SELECT dia, n FROM metricas WHERE clave=? AND dia>=?', k, l[0]).map((x) => [x.dia, x.n])); return l.map((d) => m.get(d) || 0); };
    const vis = new Map(all("SELECT dia, SUM(personas) n FROM visitas WHERE ruta='*' AND dia>=? GROUP BY dia", l[0]).map((x) => [x.dia, x.n]));
    // Suscripciones de pago: las activadas a mano no cuentan como ingresos.
    const subs = all(`SELECT plan, COALESCE(neto, importe) importe, cada FROM subs WHERE status IN (${VIVAS}) AND id NOT LIKE 'manual_%'`);
    const nuevos = all('SELECT id, created t, 1 v FROM users WHERE created>=?', desde), u = (sql) => get(`SELECT COUNT(DISTINCT u.id) n FROM users u ${sql}`, desde).n;
    return {
      dias: l, ingresos: porDia(all('SELECT created t, importe-devuelto v FROM pagos WHERE created>=?', desde)), altas: porDia(nuevos), partidas: met('partidas'), jugadores: met('jugadores'), visitas: l.map((d) => vis.get(d) || 0),
      total: { ingresos: dinero(desde, 9e15), ingresosAntes: dinero(antes, desde), altas: nuevos.length, altasAntes: cuenta('users', antes, desde), eventos: cuenta('events', desde), cuentas: get('SELECT COUNT(*) n FROM users').n,
        mrr: Math.round(subs.reduce((s, x) => s + (x.importe ?? PLANS[x.plan]?.price ?? 0) / (x.cada === 'year' ? 12 : 1), 0)), subs: subs.length },
      embudo: [['Visitas', [...vis.values()].reduce((x, y) => x + y, 0)], ['Cuentas nuevas', nuevos.length], ['Han montado un evento', u('JOIN events e ON e.user_id=u.id WHERE u.created>=?')], ['Han pagado', u('JOIN pagos p ON p.user_id=u.id WHERE u.created>=?')]],
      vivas: enJuego(), pendiente: { mensajes: get("SELECT COUNT(*) n FROM mensajes WHERE status='nuevo'").n, opiniones: get("SELECT COUNT(*) n FROM opiniones WHERE status='pendiente'").n, avisos: get('SELECT COUNT(*) n FROM avisos WHERE visto=0').n },
      falta: [!BASE.startsWith('https://') && 'Falta la dirección pública con https (BASE_URL).', !paymentsOn && 'Los cobros no están activados: faltan las claves de Stripe.', !correoOn && 'No se pueden mandar correos: falta SMTP_URL o CORREO_DE.', !legalOk && 'Faltan tus datos en los textos legales (LEGAL_…).', !req.user.totp && 'Tu cuenta de administración no tiene el segundo paso activado.'].filter(Boolean),
    };
  });

  // ---------- clientes ----------
  const FILTRO = { todos: '1=1', pago: PAGO, suscritos: `EXISTS (SELECT 1 FROM subs s WHERE s.user_id=u.id AND s.status IN (${VIVAS}))`,
    impago: "EXISTS (SELECT 1 FROM subs s WHERE s.user_id=u.id AND s.status IN ('past_due','unpaid'))", sinevento: 'NOT EXISTS (SELECT 1 FROM events e WHERE e.user_id=u.id)', suspendidos: 'u.suspendido IS NOT NULL', equipo: "u.rol='admin'" };
  const COLS = `u.id, u.email, u.name, u.created, u.origen, u.suspendido, u.rol, (SELECT COUNT(*) FROM events WHERE user_id=u.id) eventos, (SELECT COALESCE(SUM(importe-devuelto),0) FROM pagos WHERE user_id=u.id) pagado, (SELECT group_concat(plan) FROM subs WHERE user_id=u.id AND status IN (${VIVAS})) planes`;
  const filtro = (req) => FILTRO[Object.hasOwn(FILTRO, String(req.query.filtro)) ? req.query.filtro : 'todos'];
  a('get', '/clientes', (req) => {
    const q = busca(req.query.q), w = `WHERE (u.email LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\') AND ${filtro(req)}`;
    return { total: get(`SELECT COUNT(*) n FROM users u ${w}`, q, q).n, por: POR, lista: all(`SELECT ${COLS} FROM users u ${w} ORDER BY u.created DESC LIMIT ${POR} OFFSET ?`, q, q, pagina(req) * POR) };
  });
  a('get', '/clientes.csv', (req, res) => {
    anota(req, 'Descarga de clientes', req.query.filtro || 'todos');
    res.type('text/csv').attachment('clientes.csv').send(csv([['Alta', 'Correo', 'Nombre', 'Eventos', 'Planes', 'Pagado (€)', 'Origen'], ...all(`SELECT ${COLS} FROM users u WHERE ${filtro(req)} ORDER BY u.created DESC`).map((u) => [hoy(u.created), u.email, u.name, u.eventos, u.planes, (u.pagado / 100).toFixed(2).replace('.', ','), u.origen])]));
  });
  const cliente = (req) => get('SELECT * FROM users WHERE id=?', String(req.params.id)) || fail(404, 'Esa cuenta ya no existe');
  const evento = (e) => ({ id: e.id, title: e.title, kind: e.kind, code: e.code, created: e.created, capacity: capacityOf(e), phase: JSON.parse(e.state).phase, players: get('SELECT COUNT(*) n FROM players WHERE event_id=?', e.id).n });
  a('get', '/clientes/:id', (req) => {
    const u = cliente(req);
    return { ...get(`SELECT ${COLS}, u.notas, u.stripe_customer FROM users u WHERE u.id=?`, u.id), boletin: get('SELECT status FROM contactos WHERE email=?', u.email)?.status || null,
      subs: all('SELECT id, plan, status, importe, cada, creada, updated FROM subs WHERE user_id=? ORDER BY updated DESC', u.id), pagos: all('SELECT * FROM pagos WHERE user_id=? ORDER BY created DESC LIMIT 100', u.id),
      lista: all('SELECT * FROM events WHERE user_id=? ORDER BY created DESC LIMIT 100', u.id).map(evento) };
  });
  a('patch', '/clientes/:id', (req) => {
    const u = cliente(req);
    if (req.body.notas !== undefined) run('UPDATE users SET notas=? WHERE id=?', largo(req.body.notas, 4000), u.id);
    if (req.body.suspendido !== undefined) {
      if (u.rol === 'admin') fail(400, 'No se puede suspender una cuenta de administración');
      const si = req.body.suspendido === true;
      run('UPDATE users SET suspendido=? WHERE id=?', si ? Date.now() : null, u.id);
      if (si) { run('DELETE FROM auth_sessions WHERE user_id=?', u.id); for (const e of all('SELECT id FROM events WHERE user_id=?', u.id)) { getRoom(e.id, false)?.command({ a: 'end' }); dropRoom(e.id); } }
      anota(req, si ? 'Cuenta suspendida' : 'Cuenta reactivada', u.email);
    }
  });
  a('post', '/clientes/:id/plan', (req) => {
    const u = cliente(req), k = String(req.body.plan), si = req.body.activo === true;
    if (!Object.hasOwn(PLANS, k) || PLANS[k].mode !== 'subscription') fail(400, 'Ese plan no existe');
    run('INSERT INTO subs (id, user_id, plan, status, updated, importe, creada) VALUES (?,?,?,?,?,0,?) ON CONFLICT (id) DO UPDATE SET status=excluded.status, updated=excluded.updated', `manual_${u.id}_${k}`, u.id, k, si ? 'active' : 'canceled', Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000));
    anota(req, si ? 'Plan regalado o cobrado aparte' : 'Plan manual retirado', `${PLANS[k].name}, ${u.email}`);
  });
  a('post', '/clientes/:id/clave', async (req) => {
    const u = cliente(req);
    if (!correoOn) fail(503, 'No se pueden mandar correos todavía');
    await correoClave(u.email, newReset(u.id)); anota(req, 'Enlace de contraseña enviado', u.email);
  });
  a('post', '/clientes/:id/borrar', async (req) => {
    await confirmPass(req);
    const u = cliente(req);
    if (u.rol === 'admin') fail(400, 'No se puede borrar una cuenta de administración desde aquí');
    await borraCuenta(u, true); anota(req, 'Cuenta borrada', u.id);
  });

  // ---------- eventos ----------
  a('get', '/eventos', (req) => {
    const q = busca(req.query.q), vivos = new Set(enJuego().map((x) => x.id)), solo = req.query.filtro === 'vivos', ids = [...vivos];
    const w = `WHERE (e.title LIKE ? ESCAPE '\\' OR e.code LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')${solo ? ` AND e.id IN (${ids.map(() => '?').join(',') || 'NULL'})` : ''}`, p = [q, q, q, ...(solo ? ids : [])];
    return { total: db1(`SELECT COUNT(*) n FROM events e JOIN users u ON u.id=e.user_id ${w}`, p).n, por: POR, lista: dbl(`SELECT e.*, u.email, u.id uid FROM events e JOIN users u ON u.id=e.user_id ${w} ORDER BY e.created DESC LIMIT ${POR} OFFSET ${pagina(req) * POR}`, p).map((e) => ({ ...evento(e), email: e.email, uid: e.uid, vivo: vivos.has(e.id) })) };
  });
  const db1 = (sql, p) => get(sql, ...p), dbl = (sql, p) => all(sql, ...p);
  const elEvento = (req) => get('SELECT * FROM events WHERE id=?', String(req.params.id)) || fail(404, 'Ese evento ya no existe');
  // Para atender una denuncia hace falta ver qué hay dentro. Queda apuntado quién lo ha mirado.
  a('get', '/eventos/:id', (req) => {
    const e = elEvento(req); anota(req, 'Contenido de un evento consultado', `${e.title} (${e.code})`);
    return { ...evento(e), mio: e.user_id === req.user.id, items: all('SELECT type, data FROM items WHERE event_id=? ORDER BY pos', e.id).map((i) => ({ type: i.type, ...JSON.parse(i.data) })), contribs: all('SELECT id, author, kind, status, media, data FROM contribs WHERE event_id=? ORDER BY created DESC LIMIT 200', e.id).map((c) => ({ ...c, ...JSON.parse(c.data), data: undefined })),
      nombres: all('SELECT name FROM players WHERE event_id=? ORDER BY joined DESC LIMIT 300', e.id).map((x) => x.name) };
  });
  a('post', '/eventos/:id/terminar', (req) => { const e = elEvento(req); if (['lobby', 'end'].includes(JSON.parse(e.state).phase)) fail(409, 'Este concurso no está en marcha'); getRoom(e.id).command({ a: 'end' }); anota(req, 'Evento terminado', `${e.title} (${e.code})`); });
  a('post', '/eventos/:id/aforo', (req) => {
    const e = elEvento(req), n = entero(req.body.aforo, 0, 2000) ?? fail(400, 'Pon una cifra entre 0 y 2000'), pagado = Math.max(0, ...all('SELECT DISTINCT plan FROM pagos WHERE event_id=? AND devuelto<importe', e.id).map((p) => PLANS[p.plan]?.capacity ?? 0));
    if (n < pagado) fail(409, `Este evento tiene pagado un plan de ${pagado} personas`);
    run('UPDATE events SET capacity=? WHERE id=?', n, e.id); anota(req, `Aforo cambiado a ${n}`, `${e.title} (${e.code})`);
  });
  // Un juego preparado para un cliente: se le deja una copia en su cuenta. Solo vale con los eventos propios, para no repartir los de otra persona.
  a('post', '/eventos/:id/entregar', (req) => {
    const e = elEvento(req), email = str(req.body.email, 200).toLowerCase();
    if (e.user_id !== req.user.id) fail(403, 'Solo puedes entregar eventos creados en tu cuenta');
    const u = get('SELECT id, email, suspendido FROM users WHERE email=?', email) || fail(404, 'No hay ninguna cuenta con ese correo. Pídele que se cree una, que es gratis.');
    if (u.id === e.user_id) fail(409, 'Ese evento ya está en tu cuenta');
    if (u.suspendido) fail(409, 'Esa cuenta está suspendida');
    const nuevo = copiaEvento(e, u.id, e.title); anota(req, 'Juego a medida entregado', `${e.title}, a ${u.email}`);
    if (correoOn) responde(u.email, { subject: `Tu juego está listo: ${e.title}`, body: `Ya tienes en tu cuenta el juego que hemos preparado para vosotros.\n\nMíralo con calma: puedes cambiar lo que quieras antes de jugar.\n\n**[Ver mi juego](/evento/${nuevo})**` });
    return { id: nuevo, avisado: correoOn };
  });
  a('post', '/eventos/:id/borrar', async (req) => { await confirmPass(req); const e = elEvento(req); await borraEvento(e); anota(req, 'Evento borrado', `${e.title} (${e.code})`); });

  // ---------- ventas, planes y cupones ----------
  a('get', '/ventas', (req) => ({
    paymentsOn, por: POR, total: get('SELECT COUNT(*) n FROM pagos').n, pagos: all(`SELECT p.*, u.email FROM pagos p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.created DESC LIMIT ${POR} OFFSET ?`, pagina(req) * POR),
    subs: all(`SELECT s.*, u.email FROM subs s JOIN users u ON u.id=s.user_id WHERE s.status IN (${VIVAS},'unpaid') ORDER BY s.creada DESC LIMIT 300`),
    planes: all('SELECT plan, COUNT(*) n, SUM(importe-devuelto) v FROM pagos GROUP BY plan'), nombres: Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, p.name])),
  }));
  a('get', '/ventas.csv', (req, res) => { anota(req, 'Descarga de ventas'); res.type('text/csv').attachment('ventas.csv').send(csv([['Fecha', 'Correo', 'Plan', 'Importe (€)', 'Devuelto (€)', 'Referencia'], ...all('SELECT p.*, u.email FROM pagos p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.created').map((p) => [hoy(p.created), p.email || 'cuenta borrada', PLANS[p.plan]?.name || p.plan, ...[p.importe, p.devuelto].map((x) => (x / 100).toFixed(2).replace('.', ',')), p.id])])); });
  a('post', '/subs/:id/cancelar', async (req) => {
    stripeOn(); await confirmPass(req);
    const s = get('SELECT s.*, u.email FROM subs s JOIN users u ON u.id=s.user_id WHERE s.id=?', String(req.params.id)) || fail(404, 'Esa suscripción no existe');
    if (s.id.startsWith('manual_')) fail(400, 'Esta se quita desde la ficha del cliente');
    await deStripe(() => cancelaSub(s.id, req.body.ya === true)); anota(req, req.body.ya === true ? 'Suscripción cancelada en el momento' : 'Suscripción cancelada a fin de periodo', s.email);
  });
  a('get', '/cupones', async () => { stripeOn(); return deStripe(cupones); });
  a('post', '/cupones', async (req) => {
    stripeOn();
    const b = req.body, code = str(b.code, 30).toUpperCase(), porciento = b.tipo === 'porciento' ? entero(b.valor, 1, 100) : null, importe = b.tipo === 'importe' ? entero(Number(b.valor) * 100, 50, 100000) : null, dura = ['once', 'repeating', 'forever'].includes(b.dura) ? b.dura : 'once';
    if (!/^[A-Z0-9]{3,30}$/.test(code)) fail(400, 'El código lleva entre 3 y 30 letras o números, sin espacios ni tildes');
    if (!porciento && !importe) fail(400, 'Revisa el descuento');
    const caduca = b.caduca ? Date.parse(`${str(b.caduca, 10)}T23:59:59`) : null;
    if (b.caduca && !(caduca > Date.now())) fail(400, 'La fecha de caducidad tiene que ser futura');
    await deStripe(() => creaCupon({ code, porciento, importe, dura, meses: entero(b.meses, 1, 36) ?? 3, max: entero(b.max, 1, 1e6), caduca })); anota(req, 'Cupón creado', code);
  });
  a('post', '/cupones/:id', async (req) => { stripeOn(); if (!/^promo_\w+$/.test(req.params.id)) fail(400, 'Ese cupón no existe'); await deStripe(() => activaCupon(req.params.id, req.body.activo === true)); anota(req, req.body.activo === true ? 'Cupón activado' : 'Cupón desactivado', req.body.code); });
  a('get', '/planes', () => PLANS);
  a('put', '/planes', (req) => {
    const c = {};
    for (const [k, p] of Object.entries(PLANS)) {
      const b = cuerpo({ clave: req.clave, body: req.body[k] || {} }, p), price = entero(Number(b.price), 100, 1e6), capacity = entero(b.capacity, 11, 2000), anual = p.mode === 'subscription' ? entero(Number(b.anual || 0), 0, 1e7) : 0;
      if (price === null || (anual && anual < 100)) fail(400, `${p.name}: el precio tiene que estar entre 1 y 10.000 €`);
      if (capacity === null) fail(400, `${p.name}: el aforo tiene que estar entre 11 y 2000 personas`);
      c[k] = { name: str(b.name, 40) || p.name, price, capacity, blurb: str(b.blurb, 160), anual: anual || 0, oculto: b.oculto === true };
    }
    if (Object.values(c).every((x) => x.oculto)) fail(400, 'Deja al menos un plan a la venta');
    fijaAforos(); guarda('planes', c); aplicaPlanes(); olvida(); anota(req, 'Planes y precios cambiados', Object.values(c).map((x) => `${x.name} ${x.price / 100} €`).join(', '));
  });

  // ---------- blog ----------
  a('get', '/articulos', () => all('SELECT id, slug, title, category, status, published, updated, cover, (SELECT COALESCE(SUM(personas),0) FROM visitas WHERE ruta=\'/blog/\' || slug) lecturas FROM articulos ORDER BY COALESCE(published, updated) DESC'));
  const elArticulo = (req) => get('SELECT * FROM articulos WHERE id=?', String(req.params.id)) || fail(404, 'Ese artículo ya no existe');
  a('get', '/articulos/:id', elArticulo);
  const imagenes = (x) => [x.cover, ...String(x.body).matchAll(/\/media\/[a-f0-9]{32}\.\w+/g)].map((m) => String(m).split('/').pop());
  a('post', '/articulos', (req) => {
    const viejo = req.body.id ? get('SELECT * FROM articulos WHERE id=?', String(req.body.id)) || fail(404, 'Ese artículo ya no existe') : null, b = cuerpo(req, viejo), title = str(b.title, 140) || fail(400, 'Ponle un título');
    if (viejo && b.updated !== viejo.updated) fail(409, 'Este artículo se ha cambiado en otra ventana. Copia lo que hayas escrito y recarga.');
    const slug = (str(b.slug, 80) || title).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || fail(400, 'Revisa la dirección');
    if (slug === 'rss' || get('SELECT 1 x FROM articulos WHERE slug=? AND id<>?', slug, viejo?.id ?? '')) fail(409, 'Ya hay otro artículo con esa dirección');
    const status = b.status === 'publicado' ? 'publicado' : 'borrador', cover = imagenOk(String(b.cover || '')) ? b.cover : '', fecha = b.published && Number(b.published) > 0 ? Number(b.published) : null, t = Date.now(), aid = viejo?.id ?? id(), updated = viejo ? Math.max(t, viejo.updated + 1) : t;
    const published = status === 'publicado' ? (fecha ?? (viejo?.published && viejo.published <= t ? viejo.published : t)) : b.published === undefined ? viejo?.published ?? null : fecha;
    const c = [slug, title, str(b.excerpt, 300), largo(b.body, 100000), str(b.category, 40), cover, str(b.cover_alt, 200), str(b.seo_title, 80), str(b.seo_desc, 200), status, published, updated];
    if (viejo) run('UPDATE articulos SET slug=?, title=?, excerpt=?, body=?, category=?, cover=?, cover_alt=?, seo_title=?, seo_desc=?, status=?, published=?, updated=? WHERE id=?', ...c, aid);
    else run('INSERT INTO articulos (slug, title, excerpt, body, category, cover, cover_alt, seo_title, seo_desc, status, published, updated, id, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', ...c, aid, t);
    if (viejo) releaseMedia(imagenes(viejo));
    olvida(); if (!viejo || viejo.status !== status) anota(req, status === 'publicado' ? 'Artículo publicado' : 'Borrador guardado', title);
    return { id: aid, slug, updated, published };
  });
  a('delete', '/articulos/:id', (req) => { const x = elArticulo(req); run('DELETE FROM articulos WHERE id=?', x.id); releaseMedia(imagenes(x)); olvida(); anota(req, 'Artículo borrado', x.title); });
  a('post', '/foto', (req) => { const f = saveImage(req.body.photo) || fail(400, 'No hemos podido leer esa imagen. Usa JPG, PNG o WebP.'); return { url: `/media/${f}` }; });
  app.get('/admin/previa/:id', auth, (req, res) => { if (req.user.rol !== 'admin') fail(404, 'Esta página no existe'); res.set('Cache-Control', 'no-store').type('html').send(previa(baseUrl(req), elArticulo(req))); });

  // ---------- textos de la web ----------
  a('get', '/web', () => web());
  a('put', '/web', (req) => {
    const b = cuerpo(req, web()), v = {};
    for (const k of TEXTOS) {
      if (k === 'dudas') v.dudas = (Array.isArray(b.dudas) ? b.dudas : []).map((d) => [str(d?.[0], 200), str(d?.[1], 1200)]).filter(([x, y]) => x && y).slice(0, 30);
      else if (k === 'altas' || k === 'medida') v[k] = b[k] !== false;
      else if (k === 'medidaDesde') v[k] = b[k] === undefined ? web()[k] : entero(b[k], 0, 99999) ?? fail(400, 'Pon el precio en euros, sin decimales');
      else v[k] = str(b[k], k === 'bajada' ? 400 : 200);
    }
    for (const k of ['instagram', 'tiktok', 'facebook', 'linkedin', 'whatsapp']) if (v[k] && !/^https:\/\/[^\s"'<>]+$/.test(v[k])) fail(400, `La dirección de ${k} tiene que empezar por https://`);
    if (v.avisoEnlace && !enlaceOk(v.avisoEnlace)) fail(400, 'El enlace del aviso tiene que empezar por https:// o por /');
    if (!v.titular || !v.boton) fail(400, 'El titular y el botón no pueden quedarse vacíos');
    guarda('web', v); olvida(); anota(req, 'Textos de la web cambiados', v.altas ? '' : 'Altas cerradas');
  });

  // ---------- marketing ----------
  a('get', '/marketing', () => ({
    correoOn, segmentos: Object.entries(SEGMENTOS).map(([k, [n]]) => ({ k, n, cuantos: cuantos(k) })), contactos: Object.fromEntries(all('SELECT status, COUNT(*) n FROM contactos GROUP BY status').map((x) => [x.status, x.n])),
    campanas: all("SELECT c.id, c.subject, c.segment, c.status, c.created, c.enviar, c.enviada, (SELECT COUNT(*) FROM envios WHERE campana=c.id) total, (SELECT COUNT(*) FROM envios WHERE campana=c.id AND status='enviado') enviados, (SELECT COUNT(*) FROM envios WHERE campana=c.id AND status='fallo') fallos, (SELECT COALESCE(SUM(personas),0) FROM visitas WHERE ruta='*' AND campana='c-' || substr(c.id, 1, 8)) visitas FROM campanas c ORDER BY c.created DESC LIMIT 100"),
    autos: Object.entries(AUTOS).map(([k, x]) => ({ k, nombre: x.nombre, cuando: x.cuando, ...auto(k), enviados: get("SELECT COUNT(*) n FROM envios WHERE tipo=? AND status='enviado'", k).n, visitas: get("SELECT COALESCE(SUM(personas),0) n FROM visitas WHERE ruta='*' AND campana=?", k).n })),
  }));
  a('get', '/contactos', (req) => { const q = busca(req.query.q); return { por: POR, total: get("SELECT COUNT(*) n FROM contactos WHERE email LIKE ? ESCAPE '\\'", q).n, lista: all(`SELECT * FROM contactos WHERE email LIKE ? ESCAPE '\\' ORDER BY created DESC LIMIT ${POR} OFFSET ?`, q, pagina(req) * POR) }; });
  a('get', '/contactos.csv', (req, res) => { anota(req, 'Descarga de contactos'); res.type('text/csv').attachment('contactos.csv').send(csv([['Correo', 'Estado', 'Origen', 'Alta', 'Confirmado'], ...all('SELECT * FROM contactos ORDER BY created').map((c) => [c.email, c.status, c.origen, hoy(c.created), c.confirmado ? hoy(c.confirmado) : ''])])); });
  a('delete', '/contactos/:id', (req) => { const c = get('SELECT * FROM contactos WHERE id=?', String(req.params.id)) || fail(404, 'Ese contacto ya no existe'); tx(() => { run('DELETE FROM envios WHERE email=?', c.email); run('DELETE FROM contactos WHERE id=?', c.id); }); anota(req, 'Contacto borrado'); });
  const campana = (req) => get('SELECT * FROM campanas WHERE id=?', String(req.params.id)) || fail(404, 'Esa campaña ya no existe');
  const conCorreo = () => correoOn || fail(503, 'No se pueden mandar correos: falta configurar SMTP_URL, CORREO_DE y BASE_URL');
  a('get', '/campanas/:id', campana);
  a('post', '/campanas', (req) => {
    const v = req.body.id ? get('SELECT * FROM campanas WHERE id=?', String(req.body.id)) || fail(404, 'Esa campaña ya no existe') : null, b = cuerpo(req, v), subject = str(b.subject, 150) || fail(400, 'Escribe el asunto'), body = largo(b.body, 50000).trim() || fail(400, 'Escribe el correo');
    if (!Object.hasOwn(SEGMENTOS, String(b.segment))) fail(400, 'Elige a quién va');
    if (v && v.status !== 'borrador') fail(409, 'Esta campaña ya se ha enviado o programado');
    const cid = v?.id ?? id();
    if (v) run('UPDATE campanas SET subject=?, body=?, segment=? WHERE id=?', subject, body, b.segment, cid);
    else run('INSERT INTO campanas (id, subject, body, segment, created) VALUES (?,?,?,?,?)', cid, subject, body, b.segment, Date.now());
    return { id: cid };
  });
  // La vista previa va en un marco con sus propios permisos: el correo lleva los estilos dentro y la web no los admite.
  const vistas = new Map();
  a('post', '/campanas/vista', (req) => { vistas.set(req.user.id, componer({ ...deCampana({ id: '00000000', subject: str(req.body.subject, 150), body: largo(req.body.body, 50000) }, req.user.name, req.user.email) }).html); });
  app.get('/admin/correo', auth, (req, res) => { if (req.user.rol !== 'admin') fail(404, 'Esta página no existe'); res.set({ 'Cache-Control': 'no-store', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https:; frame-ancestors 'self'; sandbox" }).type('html').send(vistas.get(req.user.id) || ''); });
  a('post', '/campanas/:id/prueba', async (req) => { conCorreo(); const c = campana(req); await enviar(req.user.email, { ...deCampana(c, req.user.name, req.user.email), utm: 'prueba' }).catch((e) => fail(502, `El servidor de correo no lo ha aceptado: ${e.message}`)); });
  a('post', '/campanas/:id/enviar', (req) => {
    conCorreo();
    const c = campana(req), n = cuantos(c.segment), cuando = req.body.cuando ? Number(req.body.cuando) : null;
    if (c.status !== 'borrador') fail(409, 'Esta campaña ya se ha enviado o programado');
    if (!n) fail(400, 'Ahora mismo no hay nadie en ese grupo que haya aceptado recibir correos');
    if (cuando !== null && !(cuando > Date.now())) fail(400, 'Elige una fecha futura');
    if (cuando) run("UPDATE campanas SET status='programada', enviar=? WHERE id=?", cuando, c.id); else lanza(c);
    anota(req, cuando ? 'Campaña programada' : `Campaña enviada a ${n} contactos`, c.subject); automaticos();
    return { n };
  });
  a('post', '/campanas/:id/parar', (req) => {
    const c = campana(req);
    if (c.status === 'programada') run("UPDATE campanas SET status='borrador', enviar=NULL WHERE id=?", c.id);
    else if (c.status === 'enviando') tx(() => { run("DELETE FROM envios WHERE campana=? AND status='espera'", c.id); run("UPDATE campanas SET status='parada', enviada=? WHERE id=?", Date.now(), c.id); });
    else fail(409, 'Esta campaña no se está enviando');
    anota(req, 'Campaña parada', c.subject);
  });
  a('delete', '/campanas/:id', (req) => { const c = campana(req); if (c.status === 'enviando') fail(409, 'Párala antes de borrarla'); run('DELETE FROM campanas WHERE id=?', c.id); anota(req, 'Campaña borrada', c.subject); });
  a('put', '/autos/:k', (req) => {
    const k = req.params.k; if (!Object.hasOwn(AUTOS, k)) fail(404, 'Ese correo no existe');
    const b = cuerpo(req, auto(k)), asunto = str(b.asunto, 150) || AUTOS[k].asunto, texto = largo(b.texto, 20000).trim() || AUTOS[k].texto;
    guarda('autos', { ...lee('autos'), [k]: { activo: b.activo === true, asunto, texto } }); anota(req, 'Correo automático cambiado', AUTOS[k].nombre);
  });

  // ---------- visitas ----------
  a('get', '/visitas', (req) => {
    const n = [7, 30, 90, 365].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30, d = dias(n)[0];
    return { origenes: all("SELECT origen, SUM(personas) n FROM visitas WHERE ruta='*' AND dia>=? GROUP BY origen ORDER BY n DESC LIMIT 20", d), paginas: all("SELECT ruta, SUM(personas) n, SUM(vistas) v FROM visitas WHERE ruta<>'*' AND dia>=? GROUP BY ruta ORDER BY n DESC LIMIT 30", d), campanas: all("SELECT campana, SUM(personas) n FROM visitas WHERE ruta='*' AND campana<>'' AND dia>=? GROUP BY campana ORDER BY n DESC LIMIT 20", d),
      altas: all("SELECT CASE WHEN origen='' THEN 'desconocido' ELSE origen END origen, COUNT(*) n, SUM(EXISTS (SELECT 1 FROM pagos p WHERE p.user_id=users.id)) pagan FROM users WHERE created>=? GROUP BY 1 ORDER BY n DESC LIMIT 20", Date.now() - n * DIA) };
  });

  // ---------- mensajes y opiniones ----------
  a('get', '/mensajes', (req) => { const st = ['nuevo', 'contestado', 'cerrado'].includes(req.query.filtro) ? req.query.filtro : null; return { correoOn, por: POR, total: get('SELECT COUNT(*) n FROM mensajes WHERE (? IS NULL OR status=?)', st, st).n, lista: all(`SELECT m.*, u.id uid FROM mensajes m LEFT JOIN users u ON u.email=m.email WHERE (? IS NULL OR m.status=?) ORDER BY m.created DESC LIMIT ${POR} OFFSET ?`, st, st, pagina(req) * POR).map((m) => ({ ...m, respuestas: JSON.parse(m.respuestas) })) }; });
  const elMensaje = (req) => get('SELECT * FROM mensajes WHERE id=?', String(req.params.id)) || fail(404, 'Ese mensaje ya no existe');
  a('post', '/mensajes/:id/responder', (req) => {
    conCorreo();
    const m = elMensaje(req), t = largo(req.body.texto, 10000).trim() || fail(400, 'Escribe la respuesta');
    responde(m.email, { subject: `Re: tu mensaje a Haz Piña`, body: t, cita: m.body });
    run("UPDATE mensajes SET status='contestado', respuestas=? WHERE id=?", JSON.stringify([...JSON.parse(m.respuestas), { t: Date.now(), quien: quien(req), texto: t }]), m.id); anota(req, 'Mensaje contestado', m.email);
  });
  a('patch', '/mensajes/:id', (req) => { if (!['nuevo', 'contestado', 'cerrado'].includes(req.body.status)) fail(400, 'Estado desconocido'); run('UPDATE mensajes SET status=? WHERE id=?', req.body.status, elMensaje(req).id); });
  a('delete', '/mensajes/:id', (req) => { const m = elMensaje(req); run('DELETE FROM mensajes WHERE id=?', m.id); anota(req, 'Mensaje borrado'); });
  a('get', '/opiniones', () => all('SELECT o.*, u.email FROM opiniones o JOIN users u ON u.id=o.user_id ORDER BY o.created DESC LIMIT 300'));
  // Se publica o no, pero el texto no se toca: es lo que ha escrito el cliente.
  a('patch', '/opiniones/:id', (req) => { if (!['pendiente', 'publicada', 'rechazada'].includes(req.body.status)) fail(400, 'Estado desconocido'); if (!run('UPDATE opiniones SET status=? WHERE id=?', req.body.status, String(req.params.id)).changes) fail(404, 'Esa opinión ya no existe'); olvida(); anota(req, `Opinión ${req.body.status}`); });

  // ---------- sistema ----------
  a('get', '/sistema', () => {
    const d = fs.statfsSync(DATA_DIR);
    return { version: process.env.VERSION || '', node: process.version, desde: Date.now() - process.uptime() * 1000, memoria: process.memoryUsage.rss(), base: tamano(path.join(DATA_DIR, 'ronda.db')), fotos: fs.readdirSync(MEDIA_DIR).length, libre: d.bavail * d.bsize, disco: d.blocks * d.bsize, correoOn, paymentsOn, vivas: enJuego(),
      copia: relee('copia') || null, actualizar: { auto: true, desde: 4, hasta: 8, ...lee('actualizar'), ya: undefined, forzar: undefined }, actualizacion: relee('actualizacion') || null, pedida: pedida(), cola: get("SELECT COUNT(*) n FROM envios WHERE status='espera'").n,
      avisos: all('SELECT * FROM avisos ORDER BY id DESC LIMIT 100'), registro: all('SELECT * FROM registro ORDER BY id DESC LIMIT 200') };
  });
  a('post', '/avisos/vistos', () => { run('UPDATE avisos SET visto=1 WHERE visto=0'); });
  a('put', '/actualizar', (req) => {
    const b = cuerpo(req, { auto: true, ...lee('actualizar'), ya: undefined, forzar: undefined }), ya = b.ya === true || b.forzar === true, desde = entero(b.desde, 0, 23) ?? 4, hasta = entero(b.hasta, 0, 24) ?? 8;
    guarda('actualizar', { ...lee('actualizar'), auto: b.auto === true, desde, hasta, ...(ya && { ya: Date.now(), forzar: b.forzar === true }) }); anota(req, ya ? (b.forzar === true ? 'Actualización forzada' : 'Actualización pedida') : 'Actualizaciones automáticas', b.auto === true ? `activadas, de ${desde} a ${hasta} h` : 'desactivadas');
  });
  a('post', '/2fa', (req) => { const c = nuevoTotp(); guarda(`2fa-${req.user.id}`, c); return { clave: c, url: `otpauth://totp/${encodeURIComponent('Haz Piña')}:${encodeURIComponent(req.user.email)}?secret=${c}&issuer=${encodeURIComponent('Haz Piña')}` }; });
  a('post', '/2fa/activar', async (req) => { await confirmPass(req); const c = lee(`2fa-${req.user.id}`); if (!c || !totpVale(req.user.id, c, req.body.codigo)) fail(400, 'Ese código no coincide. Prueba con el siguiente.'); run('UPDATE users SET totp=? WHERE id=?', c, req.user.id); run('DELETE FROM ajustes WHERE clave=?', `2fa-${req.user.id}`); anota(req, 'Segundo paso activado'); });
  a('post', '/2fa/quitar', async (req) => { await confirmPass(req); run('UPDATE users SET totp=NULL WHERE id=?', req.user.id); anota(req, 'Segundo paso quitado'); });
}
