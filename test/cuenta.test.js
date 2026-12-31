import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cuenta-')), datos = path.join(dir, 'datos');
let base, server, db, cookie, correos = [], smtp;
const call = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) });
  const set = r.headers.get('set-cookie')?.split(';')[0];
  return { status: r.status, body: await r.json().catch(() => null), set };
};
const until = async (fn, what) => { for (let i = 0; i < 150; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(`no llegó: ${what}`); };
const alta = async (email) => { cookie = ''; const r = await call('POST', '/api/registro', { email, name: 'Ana', password: 'contraseña1', terms: true }); assert.equal(r.status, 200); cookie = r.set; };

before(async () => {
  // Servidor de correo de mentira: acepta todo y guarda los mensajes.
  smtp = net.createServer((c) => {
    let data = false, buf = '';
    c.on('error', () => {}); c.write('220 prueba\r\n');
    c.on('data', (d) => {
      buf += d;
      for (;;) {
        const fin = data ? '\r\n.\r\n' : '\r\n', i = buf.indexOf(fin);
        if (i < 0) return;
        const m = buf.slice(0, i); buf = buf.slice(i + fin.length);
        if (data) { correos.push(m); data = false; c.write('250 ok\r\n'); } else if (m === 'DATA') { data = true; c.write('354 sigue\r\n'); } else if (m === 'QUIT') c.end('221 adios\r\n'); else c.write('250 ok\r\n');
      }
    });
  });
  await new Promise((r) => smtp.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { SOFARRA_URL: 'https://sofarra.ejemplo', DATA_DIR: datos, PORT: '0', INTRO_MS: '100', SMTP_URL: `smtp://127.0.0.1:${smtp.address().port}?ignoreTLS=true`, CORREO_DE: 'hola@ejemplo.es', BASE_URL: 'https://ejemplo.es', LEGAL_NOMBRE: 'Ana <b>' });
  ({ server } = await import('../server/index.js'));
  db = await import('../server/db.js');
  if (!server.listening) await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { smtp.close(); server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('no se crea una cuenta sin aceptar las condiciones', async () => {
  assert.equal((await call('POST', '/api/registro', { email: 'x@ejemplo.es', name: 'X', password: 'contraseña1' })).status, 400);
});

test('contraseña olvidada: enlace por correo, de un solo uso, y cierra las sesiones abiertas', async () => {
  await alta('olvido@ejemplo.es');
  const vieja = cookie;
  assert.deepEqual((await call('POST', '/api/olvido', { email: 'nadie@ejemplo.es' })).body, { ok: true });
  assert.deepEqual((await call('POST', '/api/olvido', { email: 'olvido@ejemplo.es' })).body, { ok: true });
  const deClave = () => correos.filter((c) => /#clave/.test(c.replace(/=\r\n/g, '')));
  await until(() => deClave().length, 'el correo');
  assert.equal(deClave().length, 1); assert.ok(!correos.some((c) => /nadie@/.test(c)), 'solo se escribe a quien tiene cuenta');
  const texto = deClave()[0].replace(/=\r\n/g, '').replace(/=3D/g, '=');
  const token = /https:\/\/ejemplo\.es\/entrar#clave=([a-f0-9]{64})/.exec(texto)?.[1];
  assert.ok(token, texto);
  assert.equal((await call('POST', '/api/clave', { token, password: 'corta' })).status, 400);
  assert.equal((await call('POST', '/api/clave', { token, password: 'otra-clave-2' })).status, 200, 'una contraseña corta no gasta el enlace');
  assert.equal((await call('POST', '/api/clave', { token, password: 'otra-clave-3' })).status, 400);
  cookie = vieja;
  assert.equal((await call('GET', '/api/yo')).status, 401);
  assert.equal((await call('POST', '/api/entrar', { email: 'olvido@ejemplo.es', password: 'contraseña1' })).status, 401);
  assert.equal((await call('POST', '/api/entrar', { email: 'olvido@ejemplo.es', password: 'otra-clave-2' })).status, 200);
});

test('cambiar la contraseña y borrar la cuenta piden la actual, y borrar lo borra todo', async () => {
  await alta('baja@ejemplo.es');
  assert.equal((await call('POST', '/api/cuenta/clave', { password: 'mala', nueva: 'nueva-clave-1' })).status, 403);
  const r = await call('POST', '/api/cuenta/clave', { password: 'contraseña1', nueva: 'nueva-clave-1' });
  assert.equal(r.status, 200); cookie = r.set;
  const { id } = (await call('POST', '/api/eventos', { kind: 'bar', title: 'Adiós' })).body, uid = db.get('SELECT id FROM users WHERE email=?', 'baja@ejemplo.es').id;
  db.run('INSERT INTO subs (id, user_id, plan, status, updated) VALUES (?,?,?,?,?)', 'sub_1', uid, 'local', 'active', 1);
  assert.equal((await call('POST', '/api/cuenta/borrar', { password: 'nueva-clave-1' })).status, 409, 'con una suscripción de Stripe viva no se borra');
  db.run("UPDATE subs SET status='canceled'");
  assert.equal((await call('POST', '/api/cuenta/borrar', { password: 'mala' })).status, 403);
  assert.equal((await call('POST', '/api/cuenta/borrar', { password: 'nueva-clave-1' })).status, 200);
  assert.equal(db.get('SELECT 1 x FROM events WHERE id=?', id), undefined);
  assert.equal(db.get('SELECT 1 x FROM users WHERE id=?', uid), undefined);
});

test('textos legales, portada y página de salud', async () => {
  for (const d of ['aviso', 'privacidad', 'cookies', 'condiciones', 'denunciar']) {
    const r = await fetch(`${base}/legal/${d}`), t = await r.text();
    assert.equal(r.status, 200); assert.doesNotMatch(t, /undefined|Ana <b>/);
  }
  assert.match(await (await fetch(`${base}/legal/aviso`)).text(), /Ana &#60;b&#62;/);
  assert.equal((await fetch(`${base}/legal/constructor`)).status, 404);
  const p = await (await fetch(base)).text();
  assert.match(p, /https:\/\/ejemplo\.es\/og\.png/); assert.doesNotMatch(p, /__BASE__/);
  assert.equal((await fetch(`${base}/salud`)).status, 200);
});

test('sonido: se maneja desde el mando y la cuenta atrás espera al presentador solo si puede hablar', async () => {
  await alta('voz@ejemplo.es');
  const { id } = (await call('POST', '/api/eventos', { kind: 'bar', title: 'Voz' })).body;
  const larga = '¿Cuál de estas ciudades españolas tiene un acueducto romano que sigue en pie en el centro?';
  const item = { type: 'quiz', text: larga, options: ['Segovia', 'Cuenca'], correct: 0, time: 20 };
  assert.equal((await call('PUT', `/api/eventos/${id}`, { title: 'Voz', config: { teams: [] }, items: [item, item, item] })).status, 200);
  const { code } = (await call('GET', `/api/eventos/${id}`)).body;
  const abre = async (hello) => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie } }), c = { ws, s: null, manda: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') c.s = m.s; });
    await new Promise((r) => ws.on('open', r)); c.manda({ t: 'hello', ...hello }); await until(() => c.s, 'estado'); return c;
  };
  const host = await abre({ role: 'host', id }), tele = await abre({ role: 'screen', code }), cmd = (a, x) => host.manda({ t: 'cmd', a, seq: host.s.seq, ...x });
  assert.deepEqual(host.s.tele, { n: 1, on: false, voice: false });
  cmd('start'); await until(() => tele.s.phase === 'ready' || tele.s.phase === 'open', 'primera'); assert.equal(tele.s.intro, 100, 'sin sonido no se espera');
  await until(() => host.s.phase === 'open', 'abierta');
  tele.manda({ t: 'sound', on: true, voice: true }); await until(() => host.s.tele.voice, 'voz');
  cmd('sound', { v: { volume: 99, music: false, voice: true, style: '__proto__' } });
  await until(() => tele.s.sound.music === false, 'música apagada');
  assert.deepEqual(tele.s.sound, { music: false, voice: true, volume: 10, style: null });
  assert.equal((await call('GET', `/api/eventos/${id}`)).body.config.sound.music, false, 'se guarda');
  cmd('reveal'); await until(() => host.s.phase === 'reveal', 'resultado');
  cmd('next'); await until(() => tele.s.phase === 'ready', 'segunda'); assert.ok(tele.s.intro > 5000 && tele.s.intro <= 17000, String(tele.s.intro));
  host.ws.close(); tele.ws.close();
});

test('el presentador dice frases completas en cualquier situación', async () => {
  const { anuncia, cabeza, despide, resultado } = await import('../public/js/locutor.js');
  const it = (type, x) => ({ type, text: '¿Qué?', options: ['A', 'B'], ...x });
  const casos = [anuncia({ item: it('quiz', { double: true }), index: 1, total: 3 }), anuncia({ item: it('bingo'), index: 3, total: 3 }),
    ...[0, 1, 2].map((n) => resultado({ item: it('quiz'), correct: 0, counts: [n, 0], count: 2 })), resultado({ item: it('numero'), answer: 5, near: [] }), resultado({ item: it('orden'), perfect: 0 }), resultado({ item: it('orden'), perfect: 2 }),
    resultado({ item: it('pulsador'), answer: 'Italia' }), resultado({ item: it('poll'), counts: [2, 2] }), resultado({ item: it('poll'), counts: [0, 0] }), resultado({ item: it('nube'), cloud: [] }), resultado({ item: it('bingo') }), resultado({ item: it('text') }),
    cabeza({ ranking: [] }), despide({ ranking: [] }), despide({ ranking: [{ place: 1, name: 'Eva', score: 1200 }] }), despide({ ranking: [{ place: 1, name: 'Eva', score: 3 }, { place: 1, name: 'Leo', score: 3 }] })];
  for (const c of casos) { assert.equal(typeof c, 'string'); assert.doesNotMatch(c, /undefined|null|NaN/); }
});

test('la copia de seguridad se puede abrir y solo conserva las últimas', () => {
  const copias = path.join(dir, 'copias'), env = { ...process.env, DATA_DIR: datos };
  for (const d of ['haz-pina-2020-01-01-00-00-00', 'haz-pina-2020-01-02-00-00-00', 'otra-cosa']) fs.mkdirSync(path.join(copias, d), { recursive: true });
  execFileSync(process.execPath, ['scripts/copia.js', copias, '2'], { env });
  const l = fs.readdirSync(copias).sort();
  assert.equal(l.length, 3); assert.ok(l.includes('otra-cosa') && l.includes('haz-pina-2020-01-02-00-00-00'));
  const n = execFileSync(process.execPath, ['-e', "import('./server/db.js').then((d) => console.log(d.get('SELECT COUNT(*) n FROM users').n))"], { env: { ...env, DATA_DIR: path.join(copias, l.find((x) => x.startsWith('haz-pina-202') && !x.includes('2020'))) } });
  assert.equal(Number(n), db.get('SELECT COUNT(*) n FROM users').n);
  const otros = path.join(dir, 'otros');
  fs.mkdirSync(otros); fs.writeFileSync(path.join(otros, 'ronda.db'), 'viejo');
  execFileSync(process.execPath, ['scripts/recuperar.js', path.join(copias, l[1])], { env: { ...env, DATA_DIR: otros } });
  assert.ok(fs.statSync(path.join(otros, 'ronda.db')).size > 1000);
  assert.equal(fs.readFileSync(path.join(otros, fs.readdirSync(otros).find((f) => f.startsWith('antes-')), 'ronda.db'), 'utf8'), 'viejo', 'lo anterior se aparta, no se borra');
});

test('aplicaciones: ni precios ni cobros dentro, inicio propio y enlaces verificados', async () => {
  const ua = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) HazPinaApp/1.0' }, pide = (u, o) => fetch(base + u, { redirect: 'manual', ...o, headers: { ...ua, ...o?.headers } });
  assert.equal((await (await fetch(`${base}/`)).text()).split('href="https://sofarra.ejemplo/').length, 3); assert.doesNotMatch(await (await pide('/contacto')).text(), /sofarra/i);
  const r = await pide('/'); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/app');
  const p = await (await pide('/api/planes')).json(); assert.deepEqual([p.plans, p.paymentsOn, p.enApp], [{}, false, true]);
  assert.ok(Object.keys((await call('GET', '/api/planes')).body.plans).length); assert.equal(p.sofarra, null); assert.equal((await call('GET', '/api/planes')).body.sofarra, 'https://sofarra.ejemplo/?de=hazpina&utm_source=hazpina&utm_medium=web');
  assert.doesNotMatch(await (await pide('/legal/condiciones')).text(), /\d €/); assert.match(await (await fetch(`${base}/legal/condiciones`)).text(), /\d €/);
  await alta('app@ejemplo.es');
  assert.equal((await pide('/api/pagar', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' })).status, 403);
  for (const u of ['/app', '/app.webmanifest', '/sw.js', '/sin-conexion.html', '/iconos/192.png', '/js/jsqr.js', '/.well-known/apple-app-site-association', '/.well-known/assetlinks.json']) assert.equal((await fetch(base + u)).status, 200, u);
});

test('todo el JavaScript y el CSS se sirve adaptado a navegadores antiguos', async () => {
  for (const f of fs.readdirSync(new URL('../public/js', import.meta.url))) {
    const r = await fetch(`${base}/js/${f}`), t = await r.text();
    assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /javascript/);
    assert.doesNotMatch(t, /\?\.[a-z(\[]|\?\?|\(\?<[=!]/i, f); // encadenado opcional, ?? y (?<=…): no existen antes de 2020-2023
    assert.equal((await fetch(`${base}/js/${f}`, { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
  }
  for (const f of fs.readdirSync(new URL('../public/css', import.meta.url))) {
    const t = await (await fetch(`${base}/css/${f}`)).text();
    assert.doesNotMatch(t, /:has\(|[{;]\s*inset:/, f); assert.doesNotMatch(t.replace(/var\(--cq[wh], 1cq[wh]\)/g, ''), /\dcq[wh]/, f);
  }
});
