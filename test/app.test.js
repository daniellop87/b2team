import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'concurso-'));
Object.assign(process.env, { DATA_DIR: dir, PORT: '0', INTRO_MS: '0', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test' });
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
