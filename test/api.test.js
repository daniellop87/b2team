import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-'));
let base, server, db, m, ops, smtp, modo = 'bien', correos = [], ip = 0;
const pide = async (metodo, url, body, { cookie = '', clave, form } = {}) => {
  const r = await fetch(base + url, { method: metodo, redirect: 'manual', headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json', cookie, 'x-forwarded-for': `10.9.${++ip >> 8}.${ip & 255}`, ...(clave && { authorization: `Bearer ${clave}` }) }, body: form ? new URLSearchParams(form) : body && JSON.stringify(body) });
  const text = await r.text(); let b = null; try { b = JSON.parse(text); } catch { /* no es JSON */ }
  return { status: r.status, body: b, text, h: r.headers, set: r.headers.get('set-cookie')?.split(';')[0] };
};
const alta = async (email) => { const r = await pide('POST', '/api/registro', { email, name: 'Ana', password: 'contraseña1', terms: true }); assert.equal(r.status, 200, r.text); return { cookie: r.set, email, id: db.get('SELECT id FROM users WHERE email=?', email).id }; };
const clave = async (u, ...permisos) => { const r = await pide('POST', '/api/claves', { nombre: 'Prueba', permisos, dias: 90, password: 'contraseña1' }, u); assert.equal(r.status, 200, r.text); return r.body.clave; };
const mcp = async (k, method, params, n = 1) => pide('POST', '/mcp', { jsonrpc: '2.0', ...(n && { id: n }), method, params }, { clave: k });
const usa = async (k, name, args) => { const r = await mcp(k, 'tools/call', { name, arguments: args }); if (r.body.error) return { error: r.body.error }; const { content, isError } = r.body.result; let j = content[0].text; try { j = JSON.parse(j); } catch { /* texto */ } return { mal: Boolean(isError), j }; };
const hasta = async (fn, que) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 25)); } assert.fail(`no llegó: ${que}`); };
let ana, jefa;

before(async () => {
  smtp = net.createServer((c) => {
    let datos = false, buf = '';
    c.on('error', () => {}); c.write('220 prueba\r\n');
    c.on('data', (d) => {
      buf += d;
      for (;;) {
        const fin = datos ? '\r\n.\r\n' : '\r\n', i = buf.indexOf(fin);
        if (i < 0) return;
        const x = buf.slice(0, i); buf = buf.slice(i + fin.length);
        if (datos) { correos.push(x.replace(/=\r\n/g, '')); datos = false; c.write('250 ok\r\n'); } else if (x === 'DATA') { datos = true; c.write('354 sigue\r\n'); } else if (x === 'QUIT') c.end('221 adios\r\n');
        else if (modo === 'cuota' && x.startsWith('MAIL')) c.write('550 daily quota exceeded\r\n'); else if (modo === 'nadie' && x.startsWith('RCPT')) c.write('550 no such user\r\n'); else c.write('250 ok\r\n');
      }
    });
  });
  await new Promise((r) => smtp.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { DATA_DIR: dir, PORT: '0', TRUST_PROXY: '1', CORREOS_POR_MINUTO: '600', SMTP_URL: `smtp://127.0.0.1:${smtp.address().port}?ignoreTLS=true`, CORREO_DE: 'hola@ejemplo.es', BASE_URL: 'https://ejemplo.es' });
  ({ server } = await import('../server/index.js'));
  db = await import('../server/db.js'); m = await import('../server/marketing.js'); ops = await import('../server/operaciones.js');
  if (!server.listening) await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
  ana = await alta('ana@ejemplo.es'); await alta('jefa@ejemplo.es');
  execFileSync(process.execPath, ['scripts/admin.js', 'jefe', 'jefa@ejemplo.es'], { stdio: 'pipe' });
  jefa = { cookie: (await pide('POST', '/api/entrar', { email: 'jefa@ejemplo.es', password: 'contraseña1' })).set, email: 'jefa@ejemplo.es', id: db.get("SELECT id FROM users WHERE email='jefa@ejemplo.es'").id };
});
after(() => { smtp.close(); server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('todas las rutas del panel tienen su operación, o están fuera a propósito', () => {
  const fuera = ['POST /admin/campanas/vista', 'POST /admin/avisos/vistos', 'POST /admin/2fa', 'POST /admin/2fa/activar', 'POST /admin/2fa/quitar'];
  const rutas = [...fs.readFileSync('server/admin.js', 'utf8').matchAll(/ a\('(\w+)', '([^']+)'/g)].map((x) => `${x[1].toUpperCase()} /admin${x[2]}`), tiene = ops.OPERACIONES.map((o) => `${o.metodo} ${o.ruta}`);
  assert.deepEqual(rutas.filter((r) => !tiene.includes(r)).sort(), fuera.sort());
  assert.deepEqual(tiene.filter((r) => r.includes('/admin/') && !rutas.includes(r)), []);
  // Lo que en el panel pide la contraseña, con una clave pide el permiso delicado.
  for (const l of fs.readFileSync('server/admin.js', 'utf8').split("\n  a('").filter((x) => x.includes('confirmPass(req)') && !x.includes('2fa'))) {
    const [, met, ruta] = /^(\w+)', '([^']+)'/.exec(l); assert.equal(ops.OPERACIONES.find((o) => o.metodo === met.toUpperCase() && o.ruta === `/admin${ruta}`).delicada, true, ruta);
  }
  assert.equal(new Set(ops.OPERACIONES.map((o) => o.nombre)).size, ops.OPERACIONES.length);
});

test('una clave hace lo que se le permite y nada más', async () => {
  assert.equal((await pide('POST', '/api/claves', { nombre: 'x', permisos: ['leer'], password: 'mala' }, ana)).status, 403);
  assert.equal((await pide('POST', '/api/claves', { nombre: 'x', permisos: ['admin', 'admin-leer'], password: 'contraseña1' }, ana)).status, 400, 'quien no administra no puede pedir permisos de administración');
  const lee = await clave(ana, 'leer', 'admin'), hace = await clave(ana, 'eventos');
  assert.ok(!db.all('SELECT * FROM claves').some((c) => JSON.stringify(c).includes(lee)), 'no se guarda la clave');
  assert.equal((await pide('GET', '/api/v1/yo', null, { clave: lee })).body.email, 'ana@ejemplo.es');
  assert.equal((await pide('POST', '/api/v1/eventos', { kind: 'bar', title: 'x' }, { clave: lee })).status, 403);
  assert.equal((await pide('GET', '/api/v1/admin/clientes', null, { clave: lee })).status, 403);
  const { id } = (await pide('POST', '/api/v1/eventos', { kind: 'bar', title: 'Martes' }, { clave: hace })).body;
  assert.equal((await pide('GET', `/api/v1/eventos/${id}`, null, { clave: lee })).body.title, 'Martes');
  assert.equal((await pide('DELETE', `/api/v1/eventos/${id}`, null, { clave: hace })).status, 403, 'borrar es delicado');
  // Ni con todos los permisos se gestiona la propia cuenta.
  const todo = await clave(ana, 'leer', 'eventos', 'delicado');
  for (const [met, u] of [['GET', '/api/claves'], ['POST', '/api/claves'], ['POST', '/api/cuenta/clave'], ['POST', '/api/cuenta/borrar'], ['POST', '/api/oauth/aceptar'], ['POST', '/api/salir'], ['GET', '/api/admin/sistema']]) assert.equal((await pide(met, u, met === 'GET' ? null : { password: 'contraseña1' }, { clave: todo })).status, 403, u);
  // La cookie no suma: si viene una clave, manda la clave.
  assert.equal((await pide('GET', '/api/yo', null, { cookie: ana.cookie, clave: 'hp_mala' })).status, 401);
  assert.equal((await pide('POST', '/api/eventos', { kind: 'bar', title: 'x' }, { cookie: ana.cookie, clave: lee })).status, 403);
  // Nadie toca lo de otro.
  const otro = await alta('otro@ejemplo.es'), suya = await clave(otro, 'eventos', 'delicado');
  for (const [met, u] of [['GET', ''], ['PUT', ''], ['DELETE', ''], ['GET', '/directo'], ['POST', '/mando']]) assert.equal((await pide(met, `/api/v1/eventos/${id}${u}`, met === 'GET' ? null : { accion: 'empezar' }, { clave: suya })).status, 404, `${met} ${u}`);
  assert.equal((await pide('DELETE', `/api/v1/eventos/${id}`, null, { clave: todo })).status, 200);
});

test('una clave deja de valer al quitarla, al caducar, al suspender la cuenta y al cambiar la contraseña', async () => {
  const u = await alta('caduca@ejemplo.es'), vale = async (k) => (await pide('GET', '/api/v1/yo', null, { clave: k })).status;
  const a = await clave(u, 'leer'), l = (await pide('GET', '/api/claves', null, u)).body.claves;
  assert.equal(l.length, 1); assert.equal(l[0].pista, a.slice(-4));
  assert.equal((await pide('DELETE', `/api/claves/${l[0].id}`, null, ana)).status, 404, 'la de otro no se quita');
  assert.equal(await vale(a), 200); await pide('DELETE', `/api/claves/${l[0].id}`, null, u); assert.equal(await vale(a), 401);
  const b = await clave(u, 'leer'); db.run('UPDATE claves SET caduca=? WHERE user_id=?', Date.now() - 1, u.id); assert.equal(await vale(b), 401);
  const c = await clave(u, 'leer'); await pide('PATCH', `/api/admin/clientes/${u.id}`, { suspendido: true }, jefa); assert.equal(await vale(c), 401);
  await pide('PATCH', `/api/admin/clientes/${u.id}`, { suspendido: false }, jefa); assert.equal(await vale(c), 200);
  const dentro = (await pide('POST', '/api/entrar', { email: u.email, password: 'contraseña1' })).set;
  assert.equal((await pide('POST', '/api/cuenta/clave', { password: 'contraseña1', nueva: 'contraseña2' }, { cookie: dentro })).status, 200); assert.equal(await vale(c), 401);
});

test('MCP: saludo, lista según los permisos y un concurso entero sin tocar la web', async () => {
  const sin = await pide('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.equal(sin.status, 401); assert.match(sin.h.get('www-authenticate'), /resource_metadata="https:\/\/ejemplo\.es\/\.well-known\/oauth-protected-resource\/mcp"/);
  const k = await clave(ana, 'eventos'), hola = await mcp(k, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } });
  assert.equal(hola.body.result.protocolVersion, '2025-06-18'); assert.ok(hola.body.result.capabilities.tools);
  assert.equal((await mcp(k, 'notifications/initialized', {}, 0)).status, 202);
  assert.equal((await mcp(k, 'nada')).body.error.code, -32601);
  assert.equal((await pide('GET', '/mcp', null, { clave: k })).status, 405);
  const l = (await mcp(k, 'tools/list')).body.result.tools.map((t) => t.name);
  assert.ok(l.includes('directo_mando') && l.includes('evento_ver')); assert.ok(!l.includes('evento_borrar') && !l.some((x) => x.startsWith('admin')));
  assert.equal((await usa(k, 'evento_borrar', { id: 'x' })).error.code, -32602, 'lo que no sale en la lista tampoco se puede llamar');

  const { id } = (await usa(k, 'evento_crear', { kind: 'bar', title: 'Quiz de prueba' })).j;
  assert.match((await usa(k, 'evento_editar', { id, items: [], raro: 1 })).j, /No se reconoce: raro/);
  assert.match((await usa(k, 'evento_ver', { id: '../yo' })).j, /no es válido/);
  await usa(k, 'evento_editar', { id, config: { teams: ['Barra'], look: { accent: '#112233' } }, items: [{ type: 'quiz', text: '¿Capital de Francia?', options: ['París', 'Lyon'], correct: 0 }, { type: 'pulsador', text: '¿Quién canta?', answer: 'Ella' }] });
  let e = (await usa(k, 'evento_ver', { id })).j;
  assert.deepEqual(e.items.map((i) => i.issue), [null, null]);
  await usa(k, 'evento_editar', { id, title: 'Quiz del jueves', config: { look: { welcome: 'Hola' } } });
  const antes = e; e = (await usa(k, 'evento_ver', { id })).j;
  assert.equal(e.items.length, 2, 'sin items se quedan las que había'); assert.equal(e.config.look.accent, '#112233'); assert.deepEqual(e.config.teams, ['Barra']);
  assert.ok((await usa(k, 'evento_editar', { id, title: 'Tarde', rev: antes.rev })).mal, 'avisa si ha cambiado desde que lo leyó');

  const manda = (accion, x) => usa(k, 'directo_mando', { id, accion, ...x });
  assert.ok((await manda('siguiente')).mal, 'todavía no ha empezado');
  assert.ok(['ready', 'open'].includes((await manda('empezar')).j.phase));
  assert.equal((await manda('ir_a', { objeto: e.items[1].id })).j.item.type, 'pulsador');
  assert.equal((await manda('terminar')).j.phase, 'end');
  assert.match((await manda('reiniciar')).j, /delicado/);
  assert.equal((await usa(k, 'directo_ver', { id })).j.phase, 'end');
  assert.match((await usa(k, 'evento_resultados', { id })).j, /Nombre/);
});

test('MCP de administración: solo cambia lo que se manda, y queda apuntado quién ha sido', async () => {
  const k = await clave(jefa, 'admin'), del = await clave(jefa, 'admin', 'delicado');
  const antes = (await usa(k, 'admin_planes')).j;
  assert.equal((await usa(k, 'admin_planes_cambiar', { fiesta: { price: 3100 } })).mal, false);
  const planes = (await usa(k, 'admin_planes')).j;
  assert.equal(planes.fiesta.price, 3100); assert.equal(planes.fiesta.capacity, antes.fiesta.capacity); assert.deepEqual(planes.local, antes.local);
  const web = (await usa(k, 'admin_web')).j; await usa(k, 'admin_web_cambiar', { aviso: 'Estrenamos agentes' });
  assert.deepEqual((await usa(k, 'admin_web')).j, { ...web, aviso: 'Estrenamos agentes' });
  const { id } = (await usa(k, 'admin_articulo_guardar', { title: 'Uno', body: 'Cuerpo', category: 'Bares', status: 'publicado' })).j;
  await usa(k, 'admin_articulo_guardar', { id, title: 'Dos' });
  const a = (await usa(k, 'admin_articulo_ver', { id })).j; assert.equal(a.title, 'Dos'); assert.equal(a.body, 'Cuerpo'); assert.equal(a.status, 'publicado');
  assert.ok((await usa(k, 'admin_articulo_borrar', { id })).error); assert.equal((await usa(del, 'admin_articulo_borrar', { id })).mal, false);
  assert.match((await usa(k, 'admin_cliente_cambiar', { id: ana.id, suspendido: true })).j, /delicado/);
  assert.equal((await usa(k, 'admin_cliente_cambiar', { id: ana.id, notas: 'Paga por transferencia' })).mal, false);
  assert.ok(db.get("SELECT 1 x FROM registro WHERE accion='Planes y precios cambiados' AND quien='jefa@ejemplo.es (Prueba)'"));
  // Al perder el papel de administración, la clave lo pierde también.
  db.run("UPDATE users SET rol='cliente' WHERE id=?", jefa.id); assert.ok((await usa(k, 'admin_planes')).error); assert.equal((await pide('GET', '/api/v1/admin/planes', null, { clave: del })).status, 403); db.run("UPDATE users SET rol='admin' WHERE id=?", jefa.id);
});

test('OAuth: un agente se conecta con permiso de la persona y se le puede echar', async () => {
  const meta = (await pide('GET', '/.well-known/oauth-authorization-server')).body; assert.deepEqual(meta.code_challenge_methods_supported, ['S256']);
  assert.equal((await pide('GET', '/.well-known/oauth-protected-resource/mcp')).body.resource, 'https://ejemplo.es/mcp');
  for (const u of ['http://malo.es/x', 'javascript:alert(1)', 'https://x.es/#a']) assert.equal((await pide('POST', '/oauth/registro', { redirect_uris: [u] })).status, 400, u);
  const vuelta = 'http://127.0.0.1:5000/cb', { client_id } = (await pide('POST', '/oauth/registro', { client_name: 'Agente', redirect_uris: [vuelta] })).body;
  const ver = randomBytes(32).toString('base64url'), q = { client_id, redirect_uri: 'http://127.0.0.1:6123/cb', response_type: 'code', code_challenge_method: 'S256', code_challenge: createHash('sha256').update(ver).digest('base64url'), state: 'abc', scope: 'leer eventos admin' };
  assert.equal((await pide('POST', '/api/oauth/peticion', q)).status, 401);
  assert.equal((await pide('POST', '/api/oauth/peticion', { ...q, redirect_uri: 'https://malo.es/cb' }, ana)).status, 400);
  assert.equal((await pide('POST', '/api/oauth/peticion', { ...q, code_challenge_method: 'plain' }, ana)).status, 400);
  const p = (await pide('POST', '/api/oauth/peticion', q, ana)).body; assert.equal(p.nombre, 'Agente'); assert.ok(!p.permisos.some((x) => x.k.startsWith('admin')));
  assert.equal((await pide('POST', '/api/oauth/aceptar', { ...q, permisos: ['leer'], password: 'mala' }, ana)).status, 403);
  const acepta = async () => new URL((await pide('POST', '/api/oauth/aceptar', { ...q, permisos: ['leer', 'admin'], password: 'contraseña1' }, ana)).body.url);
  const u = await acepta(); assert.equal(u.host, '127.0.0.1:6123'); assert.equal(u.searchParams.get('state'), 'abc');
  const canje = (x) => pide('POST', '/oauth/token', null, { form: { grant_type: 'authorization_code', client_id, redirect_uri: q.redirect_uri, code_verifier: ver, ...x } });
  const code = u.searchParams.get('code'), t = await canje({ code });
  assert.equal(t.body.scope, 'leer'); assert.equal((await canje({ code })).status, 400, 'el código vale una vez');
  assert.equal((await canje({ code: (await acepta()).searchParams.get('code'), code_verifier: 'otro' })).status, 400);
  assert.equal((await usa(t.body.access_token, 'mi_cuenta')).j.email, 'ana@ejemplo.es');
  const r = await pide('POST', '/oauth/token', null, { form: { grant_type: 'refresh_token', client_id, refresh_token: t.body.refresh_token } });
  assert.equal(r.status, 200); assert.equal((await mcp(t.body.access_token, 'ping')).status, 401, 'la anterior ya no vale'); assert.equal((await mcp(r.body.access_token, 'ping')).status, 200);
  assert.equal((await pide('POST', '/oauth/token', null, { form: { grant_type: 'refresh_token', client_id, refresh_token: t.body.refresh_token } })).status, 400);
  const c = (await pide('GET', '/api/claves', null, ana)).body.claves.find((x) => x.agente); assert.equal(c.nombre, 'Agente');
  await pide('DELETE', `/api/claves/${c.id}`, null, ana); assert.equal((await mcp(r.body.access_token, 'ping')).status, 401);
  assert.equal(new URL((await pide('POST', '/api/oauth/aceptar', { ...q, no: true }, ana)).body.url).searchParams.get('error'), 'access_denied');
});

test('la documentación sale de la misma lista', async () => {
  const d = (await pide('GET', '/openapi.json')).body; assert.equal(Object.values(d.paths).reduce((s, x) => s + Object.keys(x).length, 0), ops.OPERACIONES.length);
  const p = await pide('GET', '/desarrolladores'); assert.match(p.text, /https:\/\/ejemplo\.es\/mcp/); assert.ok(!p.text.includes('/admin/clientes'));
  for (const u of ['/conexiones', '/autorizar']) assert.equal((await pide('GET', u)).status, 200);
});

test('con un correo ajeno no se ve, no se cambia y no se borra nada de su dueño', async () => {
  const email = 'victima@ejemplo.es'; m.apunta(email, 'web'); m.confirma(email);
  await pide('POST', '/api/contacto', { tipo: 'denuncia', name: 'V', email, body: 'Hay una foto mía' });
  const x = await alta(email);
  assert.equal((await pide('GET', '/api/yo', null, x)).body.noticias, null);
  await pide('POST', '/api/cuenta/noticias', { si: false }, x); assert.equal(m.estadoContacto(email), 'activo');
  assert.equal((await pide('POST', '/api/cuenta/borrar', { password: 'contraseña1' }, x)).status, 200);
  assert.equal(m.estadoContacto(email), 'activo'); assert.ok(db.get('SELECT 1 x FROM mensajes WHERE email=?', email));
  // Quien sí ha confirmado su correo se lleva todo al irse.
  const y = await alta(email); m.confirma(email); await pide('POST', '/api/cuenta/borrar', { password: 'contraseña1' }, y);
  assert.equal(m.estadoContacto(email), null); assert.ok(!db.get('SELECT 1 x FROM mensajes WHERE email=?', email));
  // Crear y borrar la cuenta en bucle no llena el buzón de nadie.
  for (let i = 0; i < 6; i++) { const z = await alta('bucle@ejemplo.es'); await pide('POST', '/api/cuenta/noticias', { si: true }, z); await new Promise((r) => setTimeout(r, 130)); await pide('POST', '/api/cuenta/borrar', { password: 'contraseña1' }, z); }
  assert.ok(correos.filter((c) => c.includes('To: bucle@ejemplo.es')).length <= 3);
});

test('los códigos del segundo paso tienen un tope por cuenta, venga de donde venga', async () => {
  db.run('UPDATE users SET totp=? WHERE id=?', 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', jefa.id);
  const entra = (codigo) => pide('POST', '/api/entrar', { email: jefa.email, password: 'contraseña1', codigo });
  for (let i = 0; i < 10; i++) assert.equal((await entra('000000')).status, 401);
  assert.equal((await entra('000000')).status, 429); assert.ok(db.get("SELECT 1 x FROM avisos WHERE texto LIKE 'Diez códigos equivocados%'"));
  db.run('UPDATE users SET totp=NULL WHERE id=?', jefa.id);
});

test('si falla la cuenta de correo, la campaña espera; si falla un destinatario, sigue con los demás', async () => {
  await hasta(() => !db.get("SELECT 1 x FROM envios WHERE status IN ('espera','enviando')"), 'cola vacía');
  for (const e of ['c1@ejemplo.es', 'c2@ejemplo.es']) { m.apunta(e, 'web'); m.confirma(e); }
  db.run("DELETE FROM envios WHERE status='espera'"); await hasta(() => !db.get("SELECT 1 x FROM envios WHERE status='enviando'"), 'cola vacía');
  const lanza = async (subject) => { const { id } = (await pide('POST', '/api/admin/campanas', { subject, body: 'Hola', segment: 'sincuenta' }, jefa)).body; assert.equal((await pide('POST', `/api/admin/campanas/${id}/enviar`, {}, jefa)).status, 200); return id; };
  modo = 'nadie'; const a = await lanza('Uno'); await hasta(() => db.get('SELECT status FROM campanas WHERE id=?', a).status === 'enviada', 'fin de la campaña');
  assert.ok(db.all('SELECT status FROM envios WHERE campana=?', a).every((x) => x.status === 'fallo'));
  modo = 'cuota'; const b = await lanza('Dos'); await hasta(() => db.get("SELECT 1 x FROM avisos WHERE texto LIKE 'El servidor de correo no funciona%'"), 'aviso');
  assert.equal(db.get('SELECT status FROM campanas WHERE id=?', b).status, 'enviando'); assert.ok(db.all('SELECT status FROM envios WHERE campana=?', b).every((x) => x.status === 'espera'));
  modo = 'bien'; await pide('POST', `/api/admin/campanas/${b}/parar`, {}, jefa);
});

test('la cita de quien escribió va sin enlaces ni botones', async () => {
  const { componer } = await import('../server/correo.js'), c = componer({ subject: 'x', body: 'Hola', cita: '**[Paga aquí](https://malo.es)** <b>x</b>' });
  assert.ok(!c.html.includes('href="https://malo.es"')); assert.ok(!c.html.includes('<b>x</b>')); assert.match(c.text, /> \*\*\[Paga/);
  assert.match(componer({ subject: 'x', body: '![foto](/blog/a.jpg)', utm: 'c' }).html, /src="https:\/\/ejemplo\.es\/blog\/a\.jpg"/);
});

test('suspender corta la pantalla aunque el concurso no haya empezado', async () => {
  const { WebSocket } = await import('ws'), u = await alta('denunciado@ejemplo.es'), { id } = (await pide('POST', '/api/eventos', { kind: 'bar', title: 'Malo' }, u)).body, code = db.get('SELECT code FROM events WHERE id=?', id).code;
  const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`); await new Promise((r) => ws.once('open', r)); ws.send(JSON.stringify({ t: 'hello', role: 'screen', code })); await new Promise((r) => ws.once('message', r));
  assert.equal((await pide('POST', `/api/admin/eventos/${id}/terminar`, {}, jefa)).status, 409);
  const fin = new Promise((r) => ws.once('close', r)); await pide('PATCH', `/api/admin/clientes/${u.id}`, { suspendido: true }, jefa); assert.equal(await fin, 4004);
});

test('fechas del blog, aforo pagado y borrado con la suscripción ya cancelada', async () => {
  const guarda = async (x) => (await pide('POST', '/api/admin/articulos', { title: 'Marzo', body: 'x', ...x }, jefa)).body, luego = Date.now() + 9e8;
  let a = await guarda({ status: 'borrador', published: luego }); assert.equal(a.published, luego);
  a = await guarda({ id: a.id, updated: a.updated, status: 'publicado', published: luego }); assert.equal(a.published, luego);
  a = await guarda({ id: a.id, updated: a.updated, status: 'publicado', published: null }); assert.ok(a.published <= Date.now(), 'vacía es ahora');
  const u = await alta('paga@ejemplo.es'), { id } = (await pide('POST', '/api/eventos', { kind: 'boda', title: 'Boda' }, u)).body;
  db.run("INSERT INTO pagos (id, user_id, plan, event_id, importe, created) VALUES ('cs_1', ?, 'banquete', ?, 7900, ?)", u.id, id, Date.now());
  assert.equal((await pide('POST', `/api/admin/eventos/${id}/aforo`, { aforo: 20 }, jefa)).status, 409); assert.equal((await pide('POST', `/api/admin/eventos/${id}/aforo`, { aforo: 400 }, jefa)).status, 200);
  db.run("INSERT INTO subs (id, user_id, plan, status, updated) VALUES ('sub_1', ?, 'local', 'active', 1)", u.id);
  const { capacityOf, fijaAforos } = await import('../server/pay.js'), { PLANS } = await import('../server/plans.js'); fijaAforos();
  const bar = { kind: 'bar', user_id: u.id, capacity: 0 }, tenia = capacityOf(bar); PLANS.local.capacity = 60; assert.equal(capacityOf(bar), tenia, 'conserva el aforo que contrató'); PLANS.local.capacity = tenia;
  assert.equal((await pide('POST', '/api/cuenta/borrar', { password: 'contraseña1' }, u)).status, 409); db.run("UPDATE subs SET fin=1 WHERE id='sub_1'");
  assert.equal((await pide('POST', '/api/cuenta/borrar', { password: 'contraseña1' }, u)).status, 200);
});

test('un dato del tipo equivocado no se salta los permisos, y el portal de pagos es delicado', async () => {
  const u = await alta('tipos@ejemplo.es'), k = await clave(u, 'leer', 'eventos');
  const ev = (await pide('POST', '/api/v1/eventos', { kind: 'bar', title: 'T' }, { clave: k })).body.id;
  assert.equal((await pide('POST', `/api/v1/eventos/${ev}/mando`, { accion: 'reiniciar' }, { clave: k })).status, 403);
  assert.equal((await pide('POST', `/api/v1/eventos/${ev}/mando`, { accion: ['reiniciar'] }, { clave: k })).status, 400);
  assert.equal((await pide('POST', `/api/eventos/${ev}/mando`, { accion: ['reiniciar'] }, u)).status, 400);
  assert.ok((await usa(k, 'directo_mando', { id: ev, accion: ['reiniciar'] })).mal);
  assert.equal((await pide('POST', '/api/v1/facturacion', {}, { clave: k })).status, 403);
});

test('OAuth: cambiar la contraseña anula lo que estaba a medias, y una renovación robada corta la conexión', async () => {
  const u = await alta('robo@ejemplo.es'), ver = randomBytes(32).toString('base64url'), vuelta = 'https://agente.es/cb';
  const { client_id } = (await pide('POST', '/oauth/registro', { client_name: 'Agente', redirect_uris: [vuelta] })).body;
  const q = { client_id, redirect_uri: vuelta, response_type: 'code', code_challenge_method: 'S256', code_challenge: createHash('sha256').update(ver).digest('base64url'), scope: 'leer' };
  assert.deepEqual((await pide('POST', '/api/oauth/peticion', q, u)).body.permisos.filter((p) => p.pide).map((p) => p.k), ['leer']);
  const code = async (password) => new URL((await pide('POST', '/api/oauth/aceptar', { ...q, permisos: ['leer'], password }, u)).body.url).searchParams.get('code');
  const token = (x) => pide('POST', '/oauth/token', null, { form: { client_id, ...x } }), canjea = (c) => token({ grant_type: 'authorization_code', code: c, redirect_uri: vuelta, code_verifier: ver }), renueva = (t) => token({ grant_type: 'refresh_token', refresh_token: t });
  const viejo = await code('contraseña1');
  const r = await pide('POST', '/api/cuenta/clave', { password: 'contraseña1', nueva: 'contraseña2' }, u); assert.equal(r.status, 200, r.text); if (r.set) u.cookie = r.set;
  assert.equal((await canjea(viejo)).status, 400);
  const uno = (await canjea(await code('contraseña2'))).body, dos = (await renueva(uno.refresh_token)).body; assert.ok(dos.access_token);
  // Al momento puede ser el mismo programa repitiendo: no se corta. Más tarde, sí.
  assert.equal((await renueva(uno.refresh_token)).status, 400); assert.equal((await pide('GET', '/api/v1/yo', null, { clave: dos.access_token })).status, 200);
  db.run('UPDATE claves SET renovada=renovada-60000 WHERE user_id=?', u.id);
  assert.equal((await renueva(uno.refresh_token)).status, 400); assert.equal((await pide('GET', '/api/v1/yo', null, { clave: dos.access_token })).status, 401); assert.equal((await renueva(dos.refresh_token)).status, 400);
  // El programa se queda registrado aunque pasen días sin ninguna conexión.
  db.run('UPDATE oauth_clientes SET created=1 WHERE id=?', client_id); await pide('POST', '/oauth/registro', { redirect_uris: [vuelta] });
  assert.equal((await pide('POST', '/api/oauth/peticion', q, u)).status, 200);
});
