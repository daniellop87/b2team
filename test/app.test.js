import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'concurso-'));
Object.assign(process.env, { DATA_DIR: dir, PORT: '0', INTRO_MS: '0', BOLA_MS: '30', TRUST_PROXY: '0', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test' });
let base, cookie, server, live, db, items, cat, template;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const call = async (method, url, body, headers = {}) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', cookie: cookie || '', ...headers }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
};
const socket = async (hello) => {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie } });
  const c = { ws, s: null, toasts: [], gone: false, send: (m) => ws.send(JSON.stringify(m)), cmd: (a, x) => c.send({ t: 'cmd', a, seq: c.s.seq, ...x }) };
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') c.s = m.s; if (m.t === 'toast') c.toasts.push(m.text); if (m.t === 'gone') c.gone = true; });
  await new Promise((r) => ws.on('open', r));
  c.send({ t: 'hello', ...hello });
  return c;
};
const until = async (fn, what) => { for (let i = 0; i < 150; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(`no llegó: ${what}`); };
const newEvent = async (kind, items, teams = [], auto = false) => {
  const { id } = (await call('POST', '/api/eventos', { kind, title: 'Prueba', who: 'Ana' })).body;
  if (items) assert.equal((await call('PUT', `/api/eventos/${id}`, { title: 'Prueba', config: { teams, auto }, items })).status, 200);
  return (await call('GET', `/api/eventos/${id}`)).body;
};
const player = async (ev, name, team) => {
  const r = await call('POST', `/api/sala/${ev.code}/unirse`, { name, team });
  assert.equal(r.status, 200, r.body?.error);
  return Object.assign(await socket({ role: 'player', code: ev.code, token: r.body.token }), { token: r.body.token });
};
const quiz = { type: 'quiz', text: '¿2+2?', options: ['3', '4'], correct: 1, time: 20 };

before(async () => {
  ({ server } = await import('../server/index.js'));
  live = await import('../server/live.js');
  db = await import('../server/db.js');
  items = await import('../server/items.js');
  cat = await import('../public/js/catalogo.js');
  ({ template } = await import('../server/templates.js'));
  if (!server.listening) await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
  const r = await call('POST', '/api/registro', { email: 'a@ejemplo.es', name: 'Ana', password: 'contraseña1', terms: true });
  assert.equal(r.status, 200);
  cookie = r.headers.get('set-cookie').split(';')[0];
});
after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('quiz completo: el móvil no ve la solución, puntúa y sobrevive a que se descargue la sala', async () => {
  const ev = await newEvent('bar', [quiz, { type: 'quiz', text: 'incompleta' }, { type: 'poll', text: '¿A o B?', options: ['A', 'B'] }]);
  const host = await socket({ role: 'host', id: ev.id }), screen = await socket({ role: 'screen', code: ev.code });
  const a = await player(ev, 'Eva'), b = await player(ev, 'Leo');
  await until(() => host.s?.players.length === 2 && screen.s, 'jugadores');
  assert.equal(host.s.total, 2);
  assert.equal(host.s.skipped, 1);
  host.cmd('start');
  await until(() => a.s?.phase === 'open' && b.s?.phase === 'open' && screen.s.phase === 'open', 'pregunta');
  assert.ok(!('correct' in a.s) && !('correct' in screen.s));
  assert.equal(host.s.correct, 1);
  const item = a.s.item.id;
  a.send({ t: 'answer', item, value: 1 });
  await until(() => a.s.me.answer === 1, 'respuesta');
  assert.equal(a.s.me.points, undefined);
  assert.equal(a.s.me.score, 0);
  a.send({ t: 'answer', item, value: 0 }); // no se puede cambiar
  b.send({ t: 'answer', item, value: 0 });
  await until(() => a.s.phase === 'reveal' && b.s.phase === 'reveal', 'cierre al contestar todos');
  assert.ok(a.s.me.score > 900 && a.s.me.score <= 1000);
  assert.equal(b.s.me.score, 0);
  assert.deepEqual(a.s.counts, [1, 1]);
  assert.equal(b.s.me.place, 2);
  assert.equal((await call('PUT', `/api/eventos/${ev.id}`, { items: [] })).status, 409);

  const score = a.s.me.score;
  for (const c of [host, screen, a, b]) c.ws.close();
  await until(() => !live.getRoom(ev.id, false), 'sala descargada');
  const a2 = await socket({ role: 'player', code: ev.code, token: a.token }), h2 = await socket({ role: 'host', id: ev.id });
  await until(() => a2.s && h2.s, 'vuelta');
  assert.equal(a2.s.phase, 'reveal');
  assert.equal(a2.s.me.score, score);

  const seq = h2.s.seq;
  h2.cmd('next'); h2.send({ t: 'cmd', a: 'next', seq }); // doble toque
  await until(() => a2.s.item?.type === 'poll', 'votación');
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(a2.s.phase, 'open');
  h2.cmd('reset');
  await until(() => a2.gone, 'expulsión');
  a2.ws.close(); h2.ws.close();
});

test('aforo, nombres repetidos y equipos', async () => {
  const ev = await newEvent('empresa', [quiz], ['Rojo', 'Azul']);
  const join = (name, team, code = ev.code) => call('POST', `/api/sala/${code}/unirse`, { name, team });
  assert.equal((await join('X', 'Verde')).status, 400);
  for (let i = 0; i < 10; i++) {
    if (i === 2) assert.match((await join('p1', 'Rojo')).body.error, /cogido/);
    assert.equal((await join(`P${i}`, i % 2 ? 'Rojo' : 'Azul', ev.code.toLowerCase())).status, 200);
  }
  assert.match((await join('Once', 'Rojo')).body.error, /llena/);
});

test('bingo: solo valen casillas marcadas que hayan sonado', () => {
  const card = live.bingoCard('p', 'i', 30);
  assert.equal(new Set(card).size, 12);
  assert.deepEqual(card, live.bingoCard('p', 'i', 30));
  const row = new Set([0, 1, 2, 3]);
  assert.equal(live.checkBingo(card, row, new Set(card.slice(0, 4))).line, true);
  assert.equal(live.checkBingo(card, new Set([0, 1, 2]), new Set(card)).line, false);
  assert.deepEqual(live.checkBingo(card, row, new Set(card.slice(0, 3))), { line: false, full: false, wrong: true });
  assert.equal(live.checkBingo(card, new Set(card.keys()), new Set(card)).full, true);
});

test('bingo en directo: canta línea y luego bingo', async () => {
  const ev = await newEvent('bar', [{ type: 'bingo', text: 'B', songs: Array.from({ length: 16 }, (_, i) => `Tema ${i} – Alguien`) }]);
  const host = await socket({ role: 'host', id: ev.id }), screen = await socket({ role: 'screen', code: ev.code }), p = await player(ev, 'Eva');
  await until(() => host.s?.count === 1, 'jugador');
  host.cmd('start');
  await until(() => p.s?.card, 'cartón');
  p.send({ t: 'claim', marks: [0, 1, 2, 3] });
  await until(() => p.toasts.length === 1, 'rechazo');
  assert.match(p.toasts[0], /no ha sonado/);
  p.send({ t: 'claim', marks: [0] });
  await until(() => p.toasts.length === 2, 'penalización');
  assert.match(p.toasts[1], /en falso/);
  for (let i = 1; i <= 16; i++) { host.cmd('draw'); await until(() => host.s.drawn === i && screen.s.drawn === i, `canción ${i}`); }
  assert.equal(screen.s.songs.length, 15);
  assert.equal(host.s.songs.length, 16);
  p.send({ t: 'claim', marks: [0, 1, 2, 3] });
  await until(() => p.s.line === 'Eva', 'línea');
  p.send({ t: 'claim', marks: [...Array(12).keys()] });
  await until(() => p.s.phase === 'reveal', 'bingo');
  assert.equal(p.s.me.score, 2500);
  for (const c of [host, screen, p]) c.ws.close();
});

test('aportaciones: se moderan, y las fotos se borran con el último evento que las usa', async () => {
  const ev = await newEvent('boda'), url = `/api/aportar/${ev.contribToken}`;
  assert.equal((await call('POST', url, { kind: 'photo', author: 'Tía', photo: 'data:image/png;base64,PHNjcmlwdD4=' })).status, 400);
  assert.equal((await call('POST', url, { kind: 'photo', author: 'Tía', text: 'Hola', photo: PNG })).status, 200);
  const c = (await call('GET', `/api/eventos/${ev.id}`)).body.contribs[0], file = path.join(dir, 'media', c.image);
  const screen = await socket({ role: 'screen', code: ev.code });
  await until(() => screen.s, 'pantalla');
  assert.equal(screen.s.wall.length, 0);
  await call('PATCH', `/api/eventos/${ev.id}/aportaciones/${c.id}`, { status: 'approved' });
  await until(() => screen.s.wall.length === 1, 'muro');
  await call('PUT', `/api/eventos/${ev.id}`, { items: [{ type: 'slide', text: 'x', image: c.image }] });
  const copy = (await call('POST', `/api/eventos/${ev.id}/duplicar`, {})).body.id;
  await call('DELETE', `/api/eventos/${ev.id}`, {});
  assert.ok(fs.existsSync(file), 'la copia la sigue usando');
  await call('DELETE', `/api/eventos/${copy}`, {});
  assert.ok(!fs.existsSync(file));
});

test('reglas de puntos: cercanía, orden, racha, cifras y nube', () => {
  assert.deepEqual(live.nearPoints([100, 90, 110, 500], 100), [1000, 700, 700, 500]);
  assert.equal(live.orderPoints([2, 0, 1], [1, 2, 0]), 1000);
  assert.equal(live.orderPoints([0, 1, 2], [1, 2, 0]), 0);
  assert.deepEqual([0, 1, 2, 4, 9].map(live.streakBonus), [0, 0, 100, 300, 300]);
  assert.deepEqual(['1.234,5', '1234.5', '1.234', '1,665,000', '-3', 'hola', ''].map(items.number), [1234.5, 1234.5, 1234, 1665000, -3, null, null]);
  assert.deepEqual(live.cloud(['Risa', 'risa', 'Playa']).map((x) => x.n), [2, 1]);
});

test('a ojo, orden y pulsador en directo', async () => {
  const ev = await newEvent('bar', [
    { type: 'numero', text: '¿Metros?', answer: '1.000', unit: 'm', double: true },
    { type: 'orden', text: 'De menor a mayor', options: ['uno', 'dos', 'tres'] },
    { type: 'pulsador', text: '¿Capital?', answer: 'Lima' }]);
  const host = await socket({ role: 'host', id: ev.id }), screen = await socket({ role: 'screen', code: ev.code }), a = await player(ev, 'Eva'), b = await player(ev, 'Leo');
  await until(() => host.s?.count === 2 && screen.s, 'jugadores');
  host.cmd('start');
  await until(() => a.s?.item?.type === 'numero', 'a ojo');
  assert.ok(![a, screen].some((c) => 'answer' in c.s), 'nadie ve la cifra');
  a.send({ t: 'answer', item: a.s.item.id, value: '1.100' }); b.send({ t: 'answer', item: a.s.item.id, value: '3' });
  await until(() => a.s.phase === 'reveal' && b.s.phase === 'reveal', 'cierre');
  assert.deepEqual([a.s.me.score, b.s.me.score], [2000, 1400]);
  host.cmd('next');
  await until(() => a.s.item.type === 'orden' && a.s.phase === 'open' && b.s.item.type === 'orden', 'orden');
  assert.notDeepEqual(a.s.item.options, ['uno', 'dos', 'tres']);
  assert.ok(!('solution' in a.s));
  a.send({ t: 'answer', item: a.s.item.id, value: ['uno', 'dos', 'tres'].map((o) => a.s.item.options.indexOf(o)) });
  b.send({ t: 'answer', item: a.s.item.id, value: [0, 0, 1] }); // no es un orden válido
  await until(() => host.s.answered === 1, 'una sola respuesta');
  host.cmd('reveal');
  await until(() => a.s.phase === 'reveal', 'cierre orden');
  assert.equal(a.s.me.points, 1000);
  host.cmd('next');
  await until(() => a.s.item.type === 'pulsador' && b.s.item.type === 'pulsador' && host.s.item.type === 'pulsador', 'pulsador');
  assert.ok(!('answer' in a.s) && host.s.answer === 'Lima');
  a.send({ t: 'buzz' });
  await until(() => b.s.buzz.length === 1, 'primero');
  b.send({ t: 'buzz' });
  await until(() => host.s.buzz.length === 2, 'segundo');
  host.cmd('wrong');
  await until(() => host.s.buzz.length === 1 && a.s.me.out, 'fallo');
  a.send({ t: 'buzz' }); // ya no puede repetir
  host.cmd('right');
  await until(() => b.s.phase === 'reveal', 'acierto');
  assert.equal(b.s.me.score, 2400);
  assert.equal(b.s.me.won, true);
  assert.equal(host.s.buzz.length, 1);
  for (const c of [host, screen, a, b]) c.ws.close();
});

test('la red lenta no quita el turno ni los puntos, y mentir sobre la hora tiene tope', async () => {
  const ev = await newEvent('bar', [{ type: 'pulsador', text: '¿Capital?', answer: 'Lima' }, { ...quiz, time: 5 }]);
  const host = await socket({ role: 'host', id: ev.id }), a = await player(ev, 'Eva'), b = await player(ev, 'Leo'), c = await player(ev, 'Iris');
  await until(() => host.s?.count === 3 && c.s, 'jugadores');
  const red = (pid, ms) => { for (const s of live.getRoom(ev.id).sockets) if (s.playerId === pid) Object.defineProperty(s.ws, 'red', { value: [ms] }); };
  const ids = Object.fromEntries(host.s.players.map((p) => [p.name, p.id]));
  red(ids.Eva, 300); red(ids.Leo, 10); red(ids.Iris, 10);
  host.cmd('start');
  await until(() => [a, b, c].every((x) => x.s.phase === 'open'), 'pulsador');
  const item = a.s.item.id, t = Date.now();
  // Lo de Leo llega primero, pero Eva pulsó 100 ms antes con una red de 300. Iris miente: dice que pulsó hace un minuto.
  b.send({ t: 'buzz', item, at: t }); c.send({ t: 'buzz', item, at: t - 60000 });
  await new Promise((r) => setTimeout(r, 40));
  a.send({ t: 'buzz', item, at: t - 100 });
  await until(() => host.s.buzz.length === 3, 'los tres');
  assert.deepEqual(host.s.buzz.map((x) => x.name), ['Eva', 'Iris', 'Leo']);
  host.cmd('wrong');
  await until(() => host.s.buzz[0].name === 'Iris', 'pasa el turno');
  host.cmd('reveal');
  await until(() => host.s.phase === 'reveal', 'cierre');
  host.cmd('next');
  await until(() => [a, b, c].every((x) => x.s.item.type === 'quiz' && x.s.phase === 'open'), 'pregunta');
  const q = a.s.item.id;
  await new Promise((r) => setTimeout(r, 400));
  b.send({ t: 'answer', item: q, value: 1, ms: 400 }); a.send({ t: 'answer', item: q, value: 1, ms: 100 }); c.send({ t: 'answer', item: q, value: 1, ms: 0 });
  await until(() => a.s.phase === 'reveal', 'resultado');
  assert.ok(a.s.me.points > b.s.me.points + 20, 'los 300 ms de red de Eva no cuentan');
  assert.ok(c.s.me.points < b.s.me.points + 20, 'decir que se tardó cero no regala más que el margen de su red');
  for (const x of [host, a, b, c]) x.ws.close();
});

test('saltar de prueba no repite las jugadas, y un corte de wifi no cierra la pregunta', async () => {
  const ev = await newEvent('bar', [1, 2, 3].map((n) => ({ ...quiz, text: `P${n}` }))), host = await socket({ role: 'host', id: ev.id });
  const a = await player(ev, 'Eva'), b = await player(ev, 'Leo');
  await until(() => host.s?.count === 2, 'jugadores');
  const ids = host.s.list.map((i) => i.id);
  for (const i of [2, 1]) { host.cmd('go', { id: ids[i] }); await until(() => host.s.item?.id === ids[i], `salto a ${i}`); }
  assert.equal(host.s.next, null);
  await until(() => a.s.item?.id === ids[1], 'pregunta');
  b.ws.close();
  await until(() => host.s.players.some((p) => !p.on), 'corte');
  a.send({ t: 'answer', item: ids[1], value: 1 });
  await new Promise((r) => setTimeout(r, 1000));
  assert.equal(a.s.phase, 'open');
  const b2 = await socket({ role: 'player', code: ev.code, token: b.token });
  await until(() => b2.s?.phase === 'open', 'vuelta');
  b2.send({ t: 'answer', item: ids[1], value: 1 });
  await until(() => a.s.phase === 'reveal', 'cierre');
  host.cmd('next');
  await until(() => host.s.phase === 'end', 'final');
  for (const c of [host, a, b2]) c.ws.close();
});

test('equipos añadidos tarde: se elige en el móvil y a quien falte se le asigna', async () => {
  const ev = await newEvent('bar', [quiz]), url = `/api/eventos/${ev.id}`, host = await socket({ role: 'host', id: ev.id }), a = await player(ev, 'Eva'), b = await player(ev, 'Leo');
  await until(() => host.s?.count === 2 && a.s, 'jugadores');
  await call('PUT', url, { items: ev.items, config: { teams: ['Rojo', 'Azul'] } });
  await until(() => a.s.teams.length === 2, 'equipos');
  a.send({ t: 'team', team: 'Verde' }); a.send({ t: 'team', team: 'Rojo' });
  await until(() => a.s.me.team === 'Rojo', 'elegido');
  host.cmd('start');
  await until(() => b.s.me.team === 'Azul', 'asignado');
  for (const c of [host, a, b]) c.ws.close();
});

test('dos editores abiertos: el segundo no pisa al primero', async () => {
  const ev = await newEvent('bar'), url = `/api/eventos/${ev.id}`, body = { title: 'X', items: [], rev: ev.rev };
  assert.equal((await call('PUT', url, { ...body, tab: 'uno' })).status, 200);
  assert.equal((await call('PUT', url, { ...body, tab: 'uno' })).status, 200); // reintento de la misma pestaña
  assert.equal((await call('PUT', url, { ...body, tab: 'dos' })).status, 409);
});

test('modo automático: se cambia desde el mando y se guarda', async () => {
  const ev = await newEvent('bar', [quiz]), host = await socket({ role: 'host', id: ev.id });
  await until(() => host.s, 'mando');
  host.cmd('auto', { v: true });
  await until(() => host.s.auto, 'activado');
  assert.equal((await call('GET', `/api/eventos/${ev.id}`)).body.config.auto, true);
  host.ws.close();
});

test('diseño: se normaliza, llega a los móviles y conserva el logotipo', async () => {
  const ev = await newEvent('boda'), url = `/api/eventos/${ev.id}`;
  assert.equal(ev.config.look.theme, 'jardin');
  const { image } = (await call('POST', `${url}/foto`, { photo: PNG })).body;
  await call('PUT', url, { title: 'B', items: [], config: { look: { theme: 'gala', accent: '#ABCDEF', logo: image, welcome: 'Hola' } } });
  assert.deepEqual((await call('GET', `/api/sala/${ev.code}`)).body.look, { theme: 'gala', accent: '#abcdef', logo: image, welcome: 'Hola' });
  await call('PUT', url, { title: 'B', items: [], config: { look: { theme: 'constructor', accent: 'red;}', logo: '../../etc/passwd', welcome: 7 } } });
  const look = (await call('GET', url)).body.config.look;
  assert.deepEqual([look.theme, look.accent, look.logo], ['jardin', null, null]);
});

test('los temas se leen: contraste de texto y respuestas', () => {
  for (const [k, t] of Object.entries(cat.TEMAS)) {
    assert.ok(cat.contraste(t.fondo, t.texto) >= 4.5, `${k} fondo`);
    assert.ok(cat.contraste(t.fondo2, t.texto) >= 4.5, `${k} fondo2`);
    t.r.forEach(([bg, fg], i) => assert.ok(cat.contraste(bg, fg) >= 4.5, `${k} respuesta ${i}: ${cat.contraste(bg, fg).toFixed(2)}`));
    for (const accent of [null, '#777777', '#ffffff', '#000000', '#ff0000', t.fondo]) {
      const v = cat.variables({ theme: k, accent });
      assert.ok(cat.contraste(v['--acento'], v['--sobre-acento']) >= 4, `${k} botón ${accent}`);
      assert.ok(cat.contraste(v['--fondo'], v['--acento']) >= 1.6, `${k} se ve ${accent}`);
      assert.ok(cat.contraste(v['--fondo'], v['--acento-texto']) >= 3, `${k} acento ${accent}`);
    }
  }
});

test('fotos en un ZIP que se puede abrir', async () => {
  const ev = await newEvent('cumple');
  await call('POST', `/api/aportar/${ev.contribToken}`, { kind: 'photo', author: 'Tía Ñ', photo: PNG });
  const r = await fetch(`${base}/api/eventos/${ev.id}/fotos.zip`, { headers: { cookie } }), file = path.join(dir, 'f.zip');
  assert.equal(r.status, 200);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  const out = execFileSync('python3', ['-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),len(z.namelist()))', file]).toString().trim();
  assert.equal(out, 'None 1');
});

test('plantillas y biblioteca: todo lo que no es ejemplo se puede jugar', async () => {
  for (const kind of Object.keys(cat.TIPOS)) for (const raw of template(kind, 'Ana')) {
    const it = items.cleanItem(raw), why = items.issue(it);
    assert.ok(!why || raw.sample, `${kind}: ${raw.text}: ${why}`);
  }
  for (const p of (await call('GET', '/api/biblioteca')).body) for (const it of p.items) {
    const why = items.issue(items.cleanItem(it));
    assert.ok(!why || it.sample, `${p.name}: ${it.text}: ${why}`);
  }
});

test('un usuario no accede a eventos de otro, ni se acepta otro origen', async () => {
  const ev = await newEvent('bar'), mine = cookie;
  cookie = (await call('POST', '/api/registro', { email: 'b@ejemplo.es', name: 'B', password: 'contraseña2', terms: true })).headers.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', `/api/eventos/${ev.id}`)).status, 404);
  const h = await socket({ role: 'host', id: ev.id });
  await until(() => h.gone, 'rechazo');
  cookie = mine;
  assert.equal((await call('DELETE', `/api/eventos/${ev.id}`, {}, { origin: 'https://malo.example' })).status, 403);
});

test('Stripe: firma obligatoria, y el pago sube el aforo', async () => {
  const ev = await newEvent('bar'), uid = db.get("SELECT id FROM users WHERE email='a@ejemplo.es'").id;
  const hook = async (type, object, created, secret = 'whsec_test') => {
    const raw = JSON.stringify({ type, created, data: { object } }), t = Math.floor(Date.now() / 1000);
    const v1 = createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
    return (await fetch(`${base}/api/stripe`, { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${v1}` }, body: raw })).status;
  };
  const cap = async () => (await call('GET', `/api/eventos/${ev.id}`)).body.capacity;
  const paid = { id: 'cs_1', payment_status: 'paid', customer: 'cus_1', metadata: { user_id: uid, plan: 'fiesta', event_id: ev.id } };
  assert.equal(await hook('checkout.session.completed', paid, 1, 'otra'), 400);
  assert.equal(await cap(), 10);
  assert.equal(await hook('checkout.session.completed', paid, 1), 200);
  assert.equal(await cap(), 50);
  const sub = (status) => ({ id: 'sub_1', status, metadata: { user_id: uid, plan: 'local' } });
  await hook('customer.subscription.updated', sub('active'), 5);
  await hook('customer.subscription.created', sub('incomplete'), 4); // llega tarde
  assert.equal(await cap(), 150);
  await hook('customer.subscription.deleted', sub('canceled'), 9);
  assert.equal(await cap(), 50);
});

test('imágenes tramposas, cuerpos enormes y ficheros comprimidos', async () => {
  const { medidas, saveImage } = await import('../server/media.js');
  const png = Buffer.from(PNG.split(',')[1], 'base64');
  assert.deepEqual(medidas(png, 'png'), [1, 1]);
  assert.ok(saveImage(PNG));
  const bomba = Buffer.from(png); bomba.writeUInt32BE(60000, 16); bomba.writeUInt32BE(60000, 20);
  assert.equal(saveImage(bomba.toString('base64')), null);
  assert.equal(saveImage(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100, 0xff)]).toString('base64')), null);
  assert.equal((await call('POST', '/api/entrar', { email: 'x', password: 'x'.repeat(2e6) })).status, 413);
  assert.equal((await call('POST', '/api/aportar/no-existe', { photo: 'x'.repeat(2e6) })).status, 404);
  assert.equal((await call('POST', '/api/eventos/x/foto', { photo: 'x'.repeat(2e6) }, { cookie: '' })).status, 401);
  const html = await (await fetch(`${base}/j/ABCDE`)).text(), src = /src="(\/js\/jugar\.js\?v=\w+)"/.exec(html)[1];
  assert.match(html, /modulepreload" href="\/js\/comun\.js\?v=/);
  assert.equal((await fetch(base + src, { headers: { 'accept-encoding': 'gzip, deflate, br, zstd' } })).headers.get('content-encoding'), 'br');
  const r = await fetch(base + src, { headers: { 'accept-encoding': 'br' } }), v = src.split('?')[1];
  assert.equal(r.headers.get('content-encoding'), 'br');
  assert.match(r.headers.get('cache-control'), /immutable/);
  const js = await r.text();
  for (const m of js.matchAll(/from\s*"(\.[^"]+)"/g)) assert.ok(m[1].endsWith(`?${v}`), m[1]);
  assert.equal((await fetch(base + src, { headers: { 'accept-encoding': 'br', 'if-none-match': r.headers.get('etag') } })).status, 304);
});

test('nadie desde fuera puede llenar el estado, la memoria ni echar a la tele de la casa', async () => {
  const { claveIp } = await import('../server/auth.js');
  assert.deepEqual(['2001:db8:0:1::5', '2001:db8:0:1:ffff:a:b:c', '::ffff:10.0.0.1', '10.0.0.1', '::1'].map(claveIp), ['2001:db8:0:1', '2001:db8:0:1', '::ffff:10.0.0.1', '10.0.0.1', '0:0:0:0']);
  const ev = await newEvent('bar', [{ type: 'nube', text: '¿Una palabra?', time: 30 }]);
  const host = await socket({ role: 'host', id: ev.id }), a = await player(ev, 'Eva'), b = await player(ev, 'Leo');
  await until(() => host.s?.count === 2, 'jugadores');
  host.cmd('start');
  await until(() => a.s.phase === 'open' && b.s.phase === 'open', 'nube');
  a.send({ t: 'answer', item: a.s.item.id, vuelta: a.s.vuelta - 1, value: 'vieja' });
  a.send({ t: 'answer', item: a.s.item.id, vuelta: a.s.vuelta, value: 'risa' });
  await until(() => host.s.texts?.length === 1, 'respuesta');
  assert.equal(host.s.texts[0].text, 'risa');
  host.cmd('hide', { id: 'x'.repeat(3000) }); host.cmd('hide', { id: host.s.texts[0].id }); host.cmd('hide', { id: host.s.texts[0].id });
  await until(() => host.s.texts.length === 0, 'oculta');
  assert.equal(live.getRoom(ev.id).state.hidden.length, 1);
  // Treinta pantallas ajenas ocupan el cupo: la siguiente ajena no entra, la de quien organiza sí.
  const mia = cookie; cookie = '';
  const ajenas = await Promise.all(Array.from({ length: 30 }, () => socket({ role: 'screen', code: ev.code })));
  await until(() => ajenas.every((x) => x.s), 'pantallas');
  const otra = await socket({ role: 'screen', code: ev.code }); let cierre; otra.ws.on('close', (c) => { cierre = c; });
  await until(() => cierre === 4009, 'rechazo'); cookie = mia;
  const tele = await socket({ role: 'screen', code: ev.code });
  await until(() => tele.s, 'la tele de la casa');
  for (const x of [host, a, b, tele, ...ajenas]) x.ws.close();
});

test('el álbum tiene un tope por persona, y se limpia de una vez', async () => {
  const ev = await newEvent('boda'), manda = (galleta) => call('POST', `/api/aportar/${ev.contribToken}`, { kind: 'anecdote', author: 'X', text: 'Hola' }, { cookie: galleta });
  const r = await manda(''), galleta = r.headers.get('set-cookie').split(';')[0];
  for (let i = 0; i < 39; i++) assert.equal((await manda(galleta)).status, 200);
  assert.equal((await manda(galleta)).status, 429);
  assert.equal((await manda('')).status, 200);
  assert.equal((await call('POST', `/api/eventos/${ev.id}/enlace`, {}, { cookie: '' })).status, 401);
  assert.equal((await call('POST', `/api/eventos/${ev.id}/enlace`, {})).status, 200);
  const n = (await call('GET', `/api/eventos/${ev.id}`)).body;
  assert.equal(n.contribs.length, 0); assert.notEqual(n.contribToken, ev.contribToken);
  assert.equal((await manda('')).status, 404);
});

test('reto por equipos: turnos, tarjetas solo en el mando, puntos por equipo y un reinicio a medias', async () => {
  const ev = await newEvent('cumple', [{ type: 'reto', text: 'Mímica', rules: 'Sin hablar', script: 'Trae sillas', cards: ['Titanic', 'Rocky', 'Shrek'], points: 200, time: 60 }, { type: 'poll', text: '¿Sí?', options: ['a', 'b'] }], ['Azul', 'Rojo', 'Vacío']);
  const host = await socket({ role: 'host', id: ev.id }), tele = await socket({ role: 'screen', code: ev.code }), a = await player(ev, 'Ana', 'Azul'), b = await player(ev, 'Berto', 'Rojo');
  await until(() => host.s?.count === 2 && tele.s, 'dentro');
  host.cmd('start'); await until(() => host.s.reto?.estado === 'antes', 'reto');
  assert.deepEqual(host.s.reto.equipos, ['Azul', 'Rojo']); assert.equal(host.s.script, 'Trae sillas');
  host.cmd('next'); host.cmd('punto'); host.cmd('crono'); await until(() => host.s.reto.estado === 'corre', 'tiempo');
  assert.equal(host.s.phase, 'open'); assert.ok(host.s.deadline); assert.ok(host.s.tarjeta);
  await until(() => tele.s.reto.estado === 'corre' && a.s.reto.estado === 'corre', 'todos');
  assert.ok(!JSON.stringify([tele.s, a.s]).includes(host.s.tarjeta)); assert.ok(!JSON.stringify([tele.s, a.s]).includes('Trae sillas'));
  const antes = host.s.tarjeta; host.cmd('punto'); await until(() => host.s.reto.puntos[0] === 1, 'acierto'); assert.notEqual(host.s.tarjeta, antes);
  // El tiempo sigue corriendo en el servidor aunque la sala se descargue: al volver se acaba solo.
  live.getRoom(ev.id).state.deadline = Date.now() + 300; live.getRoom(ev.id).save(); live.getRoom(ev.id).destroy();
  await until(() => live.getRoom(ev.id).state.reto.estado === 'fin', 'fin del turno');
  const sala = live.getRoom(ev.id), manda = (x, o) => sala.command({ a: x, seq: sala.state.seq, ...o });
  manda('punto'); assert.equal(sala.state.reto.puntos[0], 1);
  manda('turno'); assert.equal(sala.state.reto.turno, 1); manda('marca', { id: 'Rojo', v: 1 }); manda('marca', { id: 'Rojo', v: 1 }); manda('marca', { id: 'Azul', v: -1 }); manda('marca', { id: 'Azul', v: -1 }); manda('marca', { id: 'Otro', v: 1 }); manda('marca', { id: 'Rojo', v: 50 });
  assert.deepEqual(sala.state.reto.puntos, [0, 2]);
  manda('reveal'); assert.equal(sala.state.phase, 'reveal'); assert.deepEqual(sala.ranking().map((p) => [p.name, p.score]), [['Berto', 400], ['Ana', 0]]);
  for (const x of [host, tele, a, b]) x.ws.close();
});

test('peticiones a los invitados: salen en el enlace, se contestan y guardan su pregunta', async () => {
  const ev = await newEvent('boda'), pone = (peticiones) => call('PUT', `/api/eventos/${ev.id}`, { title: ev.title, config: { ...ev.config, peticiones }, items: [] });
  await pone([{ tipo: 'foto', text: 'Una foto de pequeño' }, { id: 'abc', tipo: 'texto', text: '¿Cómo os conocisteis?' }, { id: 'abc', tipo: 'raro', text: '' }, ...Array(20).fill({ text: 'x' })]);
  const n = (await call('GET', `/api/eventos/${ev.id}`)).body.config.peticiones;
  assert.equal(n.length, 10); assert.equal(new Set(n.map((p) => p.id)).size, 10);
  const pub = (await call('GET', `/api/aportar/${ev.contribToken}`)).body.peticiones, manda = (b) => call('POST', `/api/aportar/${ev.contribToken}`, { author: 'Eva', ...b });
  assert.equal(pub.length, 9); assert.deepEqual(pub[1], { id: 'abc', tipo: 'texto', text: '¿Cómo os conocisteis?' });
  assert.equal((await manda({ peticion: 'abc' })).status, 400); assert.equal((await manda({ peticion: 'nada', text: 'x' })).status, 409); assert.equal((await manda({ peticion: pub[0].id, text: 'sin foto' })).status, 400);
  assert.equal((await manda({ peticion: 'abc', text: 'En el tren' })).status, 200); assert.equal((await manda({ peticion: pub[0].id, photo: PNG })).status, 200);
  const c = (await call('GET', `/api/eventos/${ev.id}`)).body.contribs;
  assert.deepEqual(c.map((x) => [x.kind, x.peticion.text, x.status]).sort(), [['anecdote', '¿Cómo os conocisteis?', 'pending'], ['photo', 'Una foto de pequeño', 'pending']]);
});

test('haz piña: puntúa el equipo que coincide, y nadie lo sabe antes de tiempo', async () => {
  const ev = await newEvent('empresa', [{ type: 'union', text: 'Un color', options: ['Rojo', 'Azul', 'Verde'], time: 20 }], ['Ventas', 'Soporte']);
  const host = await socket({ role: 'host', id: ev.id }), v = await Promise.all(['V1', 'V2', 'V3'].map((n) => player(ev, n, 'Ventas'))), s = await Promise.all(['S1', 'S2'].map((n) => player(ev, n, 'Soporte')));
  await until(() => host.s?.count === 5, 'jugadores'); host.cmd('start');
  await until(() => [...v, ...s].every((p) => p.s?.phase === 'open'), 'abierta');
  assert.ok(!('union' in v[0].s) && !('counts' in v[0].s));
  const item = v[0].s.item.id; [[v[0], 1], [v[1], 1], [v[2], 0], [s[0], 0], [s[1], 2]].forEach(([p, value]) => p.send({ t: 'answer', item, value }));
  await until(() => v[0].s.phase === 'reveal' && s[0].s.phase === 'reveal', 'resultado');
  assert.deepEqual(v[0].s.union, [{ name: 'Ventas', juntos: 2, de: 3, points: 500 }, { name: 'Soporte', juntos: 1, de: 2, points: 0 }]);
  assert.equal(v[2].s.me.score, 500, 'puntúa todo el equipo'); assert.equal(s[0].s.me.score, 0);
  for (const c of [host, ...v, ...s]) c.ws.close();
});

test('bingo de números: cartón por columnas, y las bolas salen solas hasta que se paran', async () => {
  const ev = await newEvent('bar', [{ type: 'bingo', modo: 'numeros', text: 'Bingo' }, { type: 'bingo', modo: 'palabras', text: 'Corto', songs: ['uno', 'dos'] }]);
  assert.match(ev.items[1].issue, /16 palabras/);
  const host = await socket({ role: 'host', id: ev.id }), screen = await socket({ role: 'screen', code: ev.code }), p = await player(ev, 'Eva');
  await until(() => host.s?.count === 1 && screen.s, 'jugador'); host.cmd('start'); await until(() => p.s?.card, 'cartón');
  const c = p.s.card.map(Number); assert.equal(new Set(c).size, 12); assert.ok(c.every((x) => x >= 1 && x <= 90));
  for (let i = 0; i < 4; i++) assert.ok(c[i] < c[i + 4] && c[i + 4] < c[i + 8] && (i === 3 || c[i + 8] < c[i + 1]), 'ordenado por columnas');
  host.cmd('draw'); await until(() => screen.s.drawn === 1, 'bola'); assert.equal(screen.s.songs.length, 1, 'el número se ve al salir');
  host.cmd('solas', { v: true }); await until(() => screen.s.drawn > 5, 'solas');
  host.cmd('solas', { v: false }); await until(() => host.s.solas === false, 'parada'); await new Promise((r) => setTimeout(r, 150));
  const n = host.s.drawn; await new Promise((r) => setTimeout(r, 200)); assert.equal(host.s.drawn, n);
  host.cmd('solas', { v: true }); await until(() => host.s.drawn > n, 'otra vez'); host.cmd('overlay', { v: 'ranking' }); await until(() => screen.s.overlay === 'ranking', 'clasificación');
  await new Promise((r) => setTimeout(r, 200)); assert.equal(screen.s.overlay, 'ranking', 'las bolas esperan mientras se ve la clasificación'); host.cmd('overlay', { v: 'ranking' });
  await until(() => host.s.drawn === 90, 'todas');
  p.send({ t: 'claim', marks: [...Array(12).keys()] }); await until(() => p.s.phase === 'reveal', 'bingo'); assert.equal(p.s.me.won, true);
  for (const x of [host, screen, p]) x.ws.close();
});

test('dos verdades y una mentira: la mentira queda guardada como la respuesta', async () => {
  const ev = await newEvent('empresa'); await call('PUT', `/api/eventos/${ev.id}`, { title: ev.title, config: { ...ev.config, peticiones: [{ tipo: 'mentira', text: 'Dos verdades y una mentira' }] }, items: [] });
  const url = `/api/aportar/${ev.contribToken}`, [p] = (await call('GET', url)).body.peticiones; assert.equal(p.tipo, 'mentira');
  assert.equal((await call('POST', url, { author: 'Eva', peticion: p.id, options: ['a', 'A', 'b'] })).status, 400);
  assert.equal((await call('POST', url, { author: 'Eva', peticion: p.id, options: ['a', 'b'] })).status, 400);
  assert.equal((await call('POST', url, { author: 'Eva', peticion: p.id, options: ['Falsa', 'Cierta', 'Otra'] })).status, 200);
  const [c] = (await call('GET', `/api/eventos/${ev.id}`)).body.contribs;
  assert.equal(c.kind, 'question'); assert.equal(c.text, '¿Cuál es la mentira de Eva?'); assert.deepEqual(c.options, ['Falsa', 'Cierta', 'Otra']); assert.equal(c.status, 'pending');
});

test('biblioteca: ningún texto se corta al añadirlo', async () => {
  const { PACKS } = await import('../server/templates.js');
  for (const p of PACKS) for (const i of p.items) { const { data } = items.cleanItem(i); for (const k of ['text', 'rules', 'script', 'cards', 'options']) if (i[k]) assert.deepEqual(data[k], i[k], `${p.id}: ${i.text}`); }
});

test('sin proxy declarado, inventarse la dirección no salta los límites', async () => {
  let ult; for (let i = 0; i < 60 && ult !== 429; i++) ult = (await call('POST', '/api/contacto', { name: 'A', email: 'a@b.es', body: 'Hola, una duda' }, { 'x-forwarded-for': `198.51.100.${i}`, 'cf-connecting-ip': `198.51.100.${i}` })).status;
  assert.equal(ult, 429);
});

test('los estilos de la web no tocan las pantallas de ejemplo que lleva dentro', () => {
  const css = fs.readFileSync('public/css/sitio.css', 'utf8').replace(/\/\*[^]*?\*\//g, ''), pinta = ['escena', 'marca'].map((f) => fs.readFileSync(`public/js/${f}.js`, 'utf8')).join('');
  const usa = new Set([...pinta.matchAll(/class: [`']([^`'$]*)/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean)); assert.ok(usa.has('fichas') && usa.has('texto'));
  const malos = [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',')).map((x) => x.trim()).filter((x) => {
    const uno = /^\.([\w-]+)/.exec(x)?.[1]; return usa.has(uno) || /^\.(punto|noche)\b[^>]* (h1|h2|h3|p|li|ul|strong|span)\b/.test(x) && !x.includes(':not(.visor)');
  });
  assert.deepEqual(malos, []);
});
