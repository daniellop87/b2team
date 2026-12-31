import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-'));
let base, server, db, m, smtp, jefe = '', correos = [];
const call = async (method, url, body, cookie = jefe, ip) => {
  const r = await fetch(base + url, { method, redirect: 'manual', headers: { 'content-type': 'application/json', cookie, ...(ip && { 'x-forwarded-for': ip }) }, body: body && JSON.stringify(body) }), t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch { /* no es JSON */ }
  return { status: r.status, body: j, text: t, set: r.headers.get('set-cookie')?.split(';')[0], loc: r.headers.get('location') };
};
const until = async (fn, what) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 25)); } assert.fail(`no llegó: ${what}`); };
let n = 0;
const alta = async (email, x = {}) => { const r = await call('POST', '/api/registro', { email, name: 'Ana', password: 'contraseña1', terms: true, ...x }, '', `10.0.${++n}.1`); assert.equal(r.status, 200, r.text); return { cookie: r.set, id: db.get('SELECT id FROM users WHERE email=?', email).id, email }; };
const llano = (c) => c.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const para = (email, re) => correos.map(llano).filter((c) => c.includes(`To: ${email}`) && re.test(c));
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

before(async () => {
  smtp = net.createServer((c) => {
    let data = false, buf = '';
    c.on('error', () => {}); c.write('220 prueba\r\n');
    c.on('data', (d) => {
      buf += d;
      for (;;) {
        const fin = data ? '\r\n.\r\n' : '\r\n', i = buf.indexOf(fin);
        if (i < 0) return;
        const x = buf.slice(0, i); buf = buf.slice(i + fin.length);
        if (data) { correos.push(x); data = false; c.write('250 ok\r\n'); } else if (x === 'DATA') { data = true; c.write('354 sigue\r\n'); } else if (x === 'QUIT') c.end('221 adios\r\n'); else c.write('250 ok\r\n');
      }
    });
  });
  await new Promise((r) => smtp.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { DATA_DIR: dir, PORT: '0', TRUST_PROXY: '1', CORREOS_POR_MINUTO: '600', SMTP_URL: `smtp://127.0.0.1:${smtp.address().port}?ignoreTLS=true`, CORREO_DE: 'hola@ejemplo.es', BASE_URL: 'https://ejemplo.es' });
  ({ server } = await import('../server/index.js'));
  db = await import('../server/db.js'); m = await import('../server/marketing.js');
  if (!server.listening) await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
  await alta('jefa@ejemplo.es');
  execFileSync(process.execPath, ['scripts/admin.js', 'jefe', 'jefa@ejemplo.es'], { stdio: 'pipe' });
  jefe = (await call('POST', '/api/entrar', { email: 'jefa@ejemplo.es', password: 'contraseña1' })).set;
});
after(() => { smtp.close(); server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('el panel no existe para quien no es administrador, ni por la web ni por la API', async () => {
  const c = await alta('curioso@ejemplo.es', { rol: 'admin' });
  const rutas = [...fs.readFileSync('server/admin.js', 'utf8').matchAll(/ a\('(\w+)', '([^']+)'/g)].map((x) => [x[1].toUpperCase(), x[2].replace(/:\w+/g, 'x')]);
  assert.ok(rutas.length > 40);
  for (const [met, r] of rutas) {
    assert.equal((await call(met, `/api/admin${r}`, met === 'GET' ? undefined : {}, c.cookie)).status, 404, `${met} ${r}`);
    assert.equal((await call(met, `/api/admin${r}`, met === 'GET' ? undefined : {}, '')).status, 401, `${met} ${r}`);
  }
  for (const u of ['/admin', '/admin/previa/x', '/admin/correo']) assert.equal((await call('GET', u, undefined, c.cookie)).status, 404, u);
  assert.equal((await call('GET', '/admin')).status, 200);
  const externo = await fetch(`${base}/api/admin/planes`, { method: 'PUT', headers: { origin: 'https://malo.es', cookie: jefe, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(externo.status, 403);
});

test('todas las pantallas del panel responden', async () => {
  for (const u of ['resumen', 'clientes', 'eventos', 'ventas', 'planes', 'articulos', 'web', 'marketing', 'contactos', 'visitas', 'mensajes', 'opiniones', 'sistema', 'clientes.csv', 'ventas.csv', 'contactos.csv', 'clientes?q=%25_%5C&filtro=pago', 'eventos?q=x&filtro=vivos', 'resumen?dias=365'])
    assert.equal((await call('GET', `/api/admin/${u}`)).status, 200, u);
});

test('suspender echa a la persona y apaga sus eventos; reactivar lo devuelve', async () => {
  const c = await alta('molesto@ejemplo.es'), ev = (await call('POST', '/api/eventos', { kind: 'bar', title: 'X' }, c.cookie)).body.id, code = db.get('SELECT code FROM events WHERE id=?', ev).code;
  assert.equal((await call('PATCH', `/api/admin/clientes/${c.id}`, { suspendido: true })).status, 200);
  assert.equal((await call('GET', '/api/yo', undefined, c.cookie)).status, 401);
  assert.equal((await call('POST', '/api/entrar', { email: c.email, password: 'contraseña1' }, '')).status, 403);
  assert.equal((await call('POST', '/api/unirse', { code, name: 'Pepe' }, '')).status, 404);
  await call('PATCH', `/api/admin/clientes/${c.id}`, { suspendido: false });
  assert.equal((await call('POST', '/api/entrar', { email: c.email, password: 'contraseña1' }, '')).status, 200);
  const yo = db.get("SELECT id FROM users WHERE rol='admin'").id;
  assert.equal((await call('PATCH', `/api/admin/clientes/${yo}`, { suspendido: true })).status, 400);
  assert.equal((await call('POST', `/api/admin/clientes/${c.id}/borrar`, { password: 'mala' })).status, 403);
  assert.equal((await call('POST', `/api/admin/clientes/${c.id}/borrar`, { password: 'contraseña1' })).status, 200);
  assert.equal(db.get('SELECT 1 x FROM events WHERE id=?', ev), undefined);
});

test('los precios se cambian desde el panel, y un plan oculto no se ve ni se vende', async () => {
  const p = (await call('GET', '/api/admin/planes')).body, igual = structuredClone(p);
  p.local.price = 4550; p.local.anual = 45000; p.empresa.oculto = true;
  assert.equal((await call('PUT', '/api/admin/planes', p)).status, 200);
  const t = (await call('GET', '/precios', undefined, '')).text;
  assert.match(t, /45,50/); assert.doesNotMatch(t, /plan=empresa/);
  assert.equal((await call('GET', '/api/planes', undefined, '')).body.plans.empresa, undefined);
  assert.equal((await call('PUT', '/api/admin/planes', { ...p, fiesta: { ...p.fiesta, price: 0 } })).status, 400);
  await call('PUT', '/api/admin/planes', igual);
});

test('boletín: solo recibe quien confirma, y la baja vale siempre', async () => {
  const email = 'lectora@ejemplo.es';
  assert.equal((await call('POST', '/api/boletin', { email, de: 'pie' }, '', '10.1.1.1')).status, 200);
  await until(() => para(email, /Confirma tu correo/).length, 'confirmación');
  assert.equal(m.cuantos('todos'), 0);
  const url = /https:\/\/ejemplo\.es\/boletin\/([\w.-]+)/.exec(para(email, /Confirma/)[0])[1];
  assert.equal((await call('GET', `/boletin/${url}`, undefined, '')).status, 200); assert.equal(m.cuantos('todos'), 0, 'abrir el enlace no confirma: lo abren también los antivirus');
  assert.equal((await call('POST', '/api/boletin/confirmar', { token: `${url.split('.')[0]}.${'0'.repeat(32)}` }, '')).status, 400);
  assert.equal((await call('POST', '/api/boletin/confirmar', { token: url }, '')).status, 200); assert.equal(m.cuantos('todos'), 1);
  assert.equal((await call('POST', '/api/boletin/baja', { token: url }, '')).status, 400, 'cada enlace vale para lo suyo');

  const c = (await call('POST', '/api/admin/campanas', { subject: 'Novedades', body: 'Hola, {nombre}:\n\n**[Ver](/precios)**\n\n<script>alert(1)</script>', segment: 'todos' })).body.id;
  assert.equal((await call('POST', `/api/admin/campanas/${c}/enviar`, {})).body.n, 1);
  assert.equal((await call('POST', `/api/admin/campanas/${c}/enviar`, {})).status, 409, 'no se manda dos veces');
  await until(() => para(email, /Subject: Novedades/).length, 'campaña');
  const correo = para(email, /Subject: Novedades/)[0];
  assert.match(correo, /List-Unsubscribe-Post/); assert.match(correo, /utm_campaign/); assert.doesNotMatch(correo, /\{nombre\}/); assert.doesNotMatch(correo.slice(correo.indexOf('text/html')), /<script>/);
  assert.equal(para('jefa@ejemplo.es', /Subject: Novedades/).length, 0, 'a quien no lo ha pedido no se le manda');
  const baja = /https:\/\/ejemplo\.es(\/baja\/[\w.-]+)/.exec(correo)[1];
  const r = await fetch(base + baja, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://mail.example' } });
  assert.equal(r.status, 200); assert.equal(m.cuantos('todos'), 0); assert.equal(m.estadoContacto(email), 'baja');
});

test('correos automáticos: con permiso, una sola vez y sin colar enlaces en el nombre', async () => {
  const c = await alta('nueva@ejemplo.es', { name: 'Eva [pulsa](https://malo.es)', noticias: true });
  await until(() => para(c.email, /Tu cuenta/).length, 'bienvenida');
  assert.ok(!para(c.email, /Tu cuenta/)[0].includes('https://malo.es'));
  assert.equal(m.estadoContacto(c.email), 'pendiente', 'marcar la casilla no basta');
  db.run('UPDATE users SET created=? WHERE id=?', Date.now() - 3 * 864e5, c.id);
  const cola = () => db.get("SELECT COUNT(*) n FROM envios WHERE email=? AND tipo='sinevento'", c.email).n;
  m.automaticos(); assert.equal(cola(), 0);
  assert.ok(m.confirma(c.email)); m.automaticos(); m.automaticos(); assert.equal(cola(), 1);
});

test('blog: borrador, programado, publicado, y nada de HTML propio', async () => {
  const f = (await call('POST', '/api/admin/foto', { photo: png })).body.url; assert.match(f, /^\/media\/[a-f0-9]{32}\.png$/);
  const body = `## Uno\n\n<img src=x onerror=alert(1)> [malo](javascript:alert(1))\n\n![foto](${f})`;
  const a = (await call('POST', '/api/admin/articulos', { title: 'Ñoquis y Quiz', body, cover: f, status: 'borrador' })).body;
  assert.equal(a.slug, 'noquis-y-quiz');
  const ve = async () => (await call('GET', `/blog/${a.slug}`, undefined, '')).status;
  assert.equal(await ve(), 404); assert.equal((await call('GET', `/admin/previa/${a.id}`)).status, 200);
  let u = a.updated;
  const guarda = async (x) => { const r = await call('POST', '/api/admin/articulos', { id: a.id, updated: u, title: 'Ñoquis y Quiz', slug: a.slug, body, cover: f, ...x }); if (r.status === 200) u = r.body.updated; return r.status; };
  assert.equal(await guarda({ status: 'publicado', published: Date.now() + 864e5 }), 200); assert.equal(await ve(), 404, 'programado');
  assert.equal(await guarda({ status: 'publicado', published: Date.now() - 1000 }), 200); assert.equal(await ve(), 200);
  const t = (await call('GET', `/blog/${a.slug}`, undefined, '')).text; assert.doesNotMatch(t, /<img src=x|href="javascript/);
  for (const x of ['/sitemap.xml', '/blog/rss.xml', '/blog']) assert.match((await call('GET', x, undefined, '')).text, /noquis-y-quiz/, x);
  u -= 5; assert.equal(await guarda({ status: 'borrador' }), 409, 'no pisa lo que ha cambiado otra ventana');
  assert.equal((await call('DELETE', `/api/admin/articulos/${a.id}`)).status, 200); assert.equal(await ve(), 404);
});

test('web pública: cada página tiene su título, y los textos del panel salen escapados', async () => {
  const w = (await call('GET', '/api/admin/web')).body, titulos = new Set();
  for (const u of ['/', '/precios', '/contacto', '/blog', '/para/bares', '/para/bodas', '/para/cumpleanos', '/para/despedidas', '/para/empresas']) {
    const r = await call('GET', u, undefined, ''); assert.equal(r.status, 200, u); assert.doesNotMatch(r.text, /undefined|\[object/, u); assert.equal(r.text.match(/<h1/g).length, 1, u); titulos.add(/<title>(.*?)</.exec(r.text)[1]);
  }
  assert.equal(titulos.size, 9);
  assert.equal((await call('GET', '/para/constructor', undefined, '')).status, 404);
  assert.equal((await call('PUT', '/api/admin/web', { ...w, titular: '<script>x</script>', aviso: 'Oferta', altas: false })).status, 200);
  const t = (await call('GET', '/', undefined, '')).text; assert.doesNotMatch(t, /<script>x/); assert.match(t, /Oferta/);
  assert.equal((await call('POST', '/api/registro', { email: 'z@ejemplo.es', name: 'Z', password: 'contraseña1', terms: true }, '', '10.9.9.9')).status, 403);
  assert.equal((await call('PUT', '/api/admin/web', { ...w, instagram: 'javascript:alert(1)' })).status, 400);
  await call('PUT', '/api/admin/web', w);
});

test('contacto y opiniones: llegan al panel, y solo opina quien ha terminado un evento', async () => {
  assert.equal((await call('POST', '/api/contacto', { name: 'Leo', email: 'leo@ejemplo.es', tipo: 'ayuda', body: 'No me sale el QR' }, '', '10.2.2.2')).status, 200);
  await call('POST', '/api/contacto', { name: 'Robot', email: 'r@ejemplo.es', body: 'compra', web: 'x' }, '', '10.2.2.3');
  const l = (await call('GET', '/api/admin/mensajes?filtro=nuevo')).body.lista; assert.equal(l.length, 1);
  assert.equal((await call('POST', `/api/admin/mensajes/${l[0].id}/responder`, { texto: 'Recarga la web.' })).status, 200);
  await until(() => para('leo@ejemplo.es', /Recarga/).length, 'respuesta');
  const c = await alta('contenta@ejemplo.es'), o = { nota: 5, body: 'Se rio hasta el camarero', firma: 'Bar Pepe' };
  assert.equal((await call('POST', '/api/opinion', o, c.cookie)).status, 409);
  const ev = (await call('POST', '/api/eventos', { kind: 'bar', title: 'Y' }, c.cookie)).body.id; db.run('UPDATE events SET terminado=1 WHERE id=?', ev);
  assert.equal((await call('POST', '/api/opinion', o, c.cookie)).status, 200);
  assert.doesNotMatch((await call('GET', '/', undefined, '')).text, /hasta el camarero/, 'sin revisar no sale');
  const { id } = (await call('GET', '/api/admin/opiniones')).body[0]; await call('PATCH', `/api/admin/opiniones/${id}`, { status: 'publicada' });
  assert.match((await call('GET', '/', undefined, '')).text, /Se rio hasta el camarero/);
});

test('segundo paso: hace falta el código, y cada código vale una vez', async () => {
  const { clave } = (await call('POST', '/api/admin/2fa', {})).body, B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const codigo = (d = 0) => {
    const k = Buffer.from([...clave].map((c) => B.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g).map((b) => parseInt(b, 2))), x = Buffer.alloc(8);
    x.writeUInt32BE(Math.floor(Date.now() / 30e3) + d, 4);
    const h = createHmac('sha1', k).update(x).digest(), o = h[19] & 15;
    return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
  };
  assert.equal((await call('POST', '/api/admin/2fa/activar', { codigo: codigo(), password: 'contraseña1' })).status, 200);
  const entra = (x) => call('POST', '/api/entrar', { email: 'jefa@ejemplo.es', password: 'contraseña1', ...x }, '');
  const sin = await entra(); assert.equal(sin.body.pide, 'codigo'); assert.equal(sin.set, undefined);
  assert.equal((await entra({ codigo: 'abcdef' })).status, 401);
  const c = codigo(1), bien = await entra({ codigo: c }); assert.equal(bien.status, 200); assert.ok(bien.set);
  assert.equal((await entra({ codigo: c })).status, 401);
});

test('el permiso para actualizar sale del panel, y desde fuera no se ve', async () => {
  assert.equal((await call('GET', '/ocupado', undefined, '', '1.2.3.4')).status, 404);
  assert.equal((await call('GET', '/ocupado', undefined, '')).body.salas, 0);
  const puerto = process.env.PORT; process.env.PORT = '1'; // sin aplicación escuchando no hay nadie jugando
  const di = (...a) => execFileSync(process.execPath, ['--no-warnings', 'scripts/actualizacion.js', ...a], { input: 'Un cambio\n' }).toString().trim();
  await call('PUT', '/api/admin/actualizar', { auto: false, desde: 0, hasta: 24 });
  assert.match(di('permiso'), /desactivadas/);
  await call('PUT', '/api/admin/actualizar', { auto: false, desde: 0, hasta: 24, ya: true }); assert.equal(di('permiso'), 'si');
  di('mirado', 'nueva'); assert.deepEqual((await call('GET', '/api/admin/sistema')).body.actualizacion.cambios, ['Un cambio']);
  process.env.PORT = puerto;
  // Con gente jugando solo entra la forzada, y se gasta una vez atendida: no corta una partida horas después.
  const pide = (x) => call('PUT', '/api/admin/actualizar', { auto: true, desde: 0, hasta: 24, ...x }), estado = async () => (await call('GET', '/api/admin/sistema')).body.pedida;
  const { createServer } = await import('node:http'), juegan = createServer((_q, r) => r.end('{"salas":2}')); await new Promise((r) => juegan.listen(0, r));
  const { execFile } = await import('node:child_process'), permiso = () => new Promise((ok) => execFile(process.execPath, ['--no-warnings', 'scripts/actualizacion.js', 'permiso'], { env: { ...process.env, PORT: String(juegan.address().port) } }, (_e, t) => ok(t.trim())));
  try {
    await pide({ ya: true }); assert.match(await permiso(), /jugando/); assert.equal((await estado()).forzar, false);
    await pide({ forzar: true }); assert.equal(await permiso(), 'si'); assert.equal((await estado()).forzar, true);
    await pide({}); assert.equal(await permiso(), 'si', 'guardar el horario no la quita');
    di('mirado', 'igual'); assert.equal(await estado(), null); assert.match(await permiso(), /jugando/);
    await pide({ forzar: true }); di('error', 'GitHub no contesta'); assert.equal(await estado(), null, 'si falla, hay que volver a pedirla');
    const visto = (await call('GET', '/api/admin/sistema')).body.actualizar; assert.equal(visto.forzar, undefined);
    await call('PUT', '/api/admin/actualizar', { ...visto, ya: true }); assert.match(await permiso(), /jugando/, 'la normal no hereda lo de forzar');
  } finally { juegan.close(); }
});

test('preparación a medida: se pide en la web, llega a mensajes y se entrega solo lo propio', async () => {
  const pag = await call('GET', '/a-medida', undefined, ''); assert.equal(pag.status, 200); assert.match(pag.text, /Desde 295 € \+ IVA/); assert.match(pag.text, /consultar/);
  for (const u of ['/', '/precios', '/para/empresas', '/sitemap.xml']) assert.match((await call('GET', u, undefined, '')).text, /\/a-medida/, u);
  assert.deepEqual((await call('GET', '/api/planes', undefined, '')).body.medida, { desde: 295 });
  assert.equal((await call('POST', '/api/contacto', { tipo: 'medida', name: 'Luz', email: 'luz@empresa.es', empresa: 'Faros S.\nL.', gente: 'De 25 a 100', body: 'Queremos celebrar los 20 años' }, '', '10.8.0.1')).status, 200);
  const msj = db.get("SELECT * FROM mensajes WHERE email='luz@empresa.es'"); assert.equal(msj.tipo, 'medida'); assert.match(msj.body, /^Empresa: Faros S\. ?L\.\nCuánta gente: De 25 a 100\n\nQueremos/);
  const c = await alta('luz@empresa.es'), mio = (await call('POST', '/api/eventos', { kind: 'empresa', title: 'Aniversario' })).body.id, suyo = (await call('POST', '/api/eventos', { kind: 'bar', title: 'Privado' }, c.cookie)).body.id;
  const da = (id, email) => call('POST', `/api/admin/eventos/${id}/entregar`, { email });
  assert.equal((await da(mio, 'nadie@empresa.es')).status, 404); assert.equal((await da(suyo, 'jefa@ejemplo.es')).status, 403); assert.equal((await da(mio, 'jefa@ejemplo.es')).status, 409);
  const r = await da(mio, 'Luz@empresa.es'); assert.equal(r.status, 200, r.text);
  const copia = (await call('GET', `/api/eventos/${r.body.id}`, undefined, c.cookie)).body, orig = (await call('GET', `/api/eventos/${mio}`)).body;
  assert.equal(copia.title, 'Aniversario'); assert.equal(copia.items.length, orig.items.length); assert.notEqual(copia.code, orig.code);
  await until(() => para('luz@empresa.es', /juego est/).length, 'aviso');
  const web = (await call('GET', '/api/admin/web')).body;
  assert.equal((await call('PUT', '/api/admin/web', { ...web, medidaDesde: 'mucho' })).status, 400);
  assert.equal((await call('PUT', '/api/admin/web', { ...web, medida: false })).status, 200);
  assert.equal((await call('GET', '/a-medida', undefined, '')).status, 404);
  for (const u of ['/', '/precios', '/para/empresas', '/sitemap.xml', '/contacto']) assert.doesNotMatch((await call('GET', u, undefined, '')).text, /\/a-medida/, u);
  await call('PUT', '/api/admin/web', { ...web, medidaDesde: 0 }); assert.doesNotMatch((await call('GET', '/a-medida', undefined, '')).text, /Desde 0/); await call('PUT', '/api/admin/web', web);
});

test('túnel de Cloudflare: cada visitante cuenta por separado, aunque se invente la otra cabecera', async () => {
  process.env.TRUST_PROXY = 'cloudflare';
  try {
    const manda = async (ip, xff) => (await fetch(`${base}/api/contacto`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, 'x-forwarded-for': xff }, body: JSON.stringify({ name: 'A', email: 'a@b.es', body: 'Hola, una duda' }) })).status;
    let ult; for (let i = 0; i < 60 && ult !== 429; i++) ult = await manda('203.0.113.5', `198.51.100.${i}`);
    assert.equal(ult, 429); assert.equal(await manda('203.0.113.6', '198.51.100.1'), 200);
  } finally { process.env.TRUST_PROXY = '1'; }
});
