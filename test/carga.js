// Sala llena con móviles de distinta velocidad. Uso: node test/carga.js [móviles]
// Enciende su propio servidor, juega una partida y mide cuánto tarda todo. No forma parte de npm test.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import WebSocket from 'ws';

const N = Number(process.argv[2] || 300), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pina-carga-'));
const raiz = path.resolve(import.meta.dirname, '..'), espera = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, [path.join(raiz, 'server/index.js')], { env: { ...process.env, PORT: '0', DATA_DIR: dir, INTRO_MS: '900' }, stdio: ['ignore', 'pipe', 'inherit'] });
const base = await new Promise((r) => srv.stdout.on('data', (d) => { const m = /localhost:(\d+)/.exec(d); if (m) r(`http://localhost:${m[1]}`); }));
const pide = async (u, body, cookie, method = body ? 'POST' : 'GET') => {
  const r = await fetch(base + u, { method, headers: { 'content-type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) }), j = await r.json();
  if (!r.ok) throw new Error(`${u}: ${j.error}`);
  return [j, r.headers.get('set-cookie')?.split(';')[0]];
};
const p = (l, q) => { const s = [...l].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0); };
const dice = (t, l) => console.log(`${t.padEnd(46)} mediana ${String(p(l, 0.5)).padStart(5)} ms · peor ${String(p(l, 1)).padStart(5)} ms`);
let fallos = 0;
const mal = (t) => { fallos++; console.log(`MAL  ${t}`); };

try {
  const [, cookie] = await pide('/api/registro', { email: 'carga@ejemplo.es', name: 'Carga', password: 'contrasena-larga', terms: true });
  const [{ id }] = await pide('/api/eventos', { kind: 'bar', title: 'Carga' }, cookie), [ev] = await pide(`/api/eventos/${id}`, null, cookie);
  await pide(`/api/eventos/${id}`, { title: 'Carga', rev: ev.rev, tab: 'x', config: { teams: [] }, items: [
    { type: 'quiz', text: '¿Dos y dos?', options: ['Tres', 'Cuatro', 'Cinco', 'Seis'], correct: 1, time: 20 }, { type: 'pulsador', text: '¿Quién?', answer: 'Yo' },
    { type: 'bingo', text: 'Bingo', songs: Array.from({ length: 60 }, (_, i) => `Canción ${i} – Grupo ${i}`) }] }, cookie, 'PUT');
  const db = new DatabaseSync(path.join(dir, 'ronda.db'));
  db.exec('PRAGMA busy_timeout=5000'); db.prepare('UPDATE events SET capacity=100000 WHERE id=?').run(id); db.close();

  // Cada móvil retrasa lo que recibe y lo que manda, como una red de verdad. "ida" es lo que tarda en un solo sentido.
  const movil = (hello, ida = 0) => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: hello.role === 'host' ? { cookie } : {}, autoPong: false });
    const x = { ws, ida, s: null, ve: new Set(), reloj: 0, mejor: Infinity, bytes: 0 };
    const abierto = (fn) => () => { if (ws.readyState === 1) fn(); };
    x.manda = (m) => { const t = JSON.stringify(m); setTimeout(abierto(() => ws.send(t)), ida); };
    ws.on('ping', (d) => setTimeout(abierto(() => ws.pong(d)), ida * 2));
    ws.on('message', (raw) => { x.bytes += raw.length; setTimeout(() => {
      const m = JSON.parse(raw);
      if (m.t === 'state') { if (m.s.phase === 'open' && x.s?.phase !== 'open') x.vista = Date.now(); x.s = m.s; for (const f of [...x.ve]) f(m.s); }
      if (m.t === 'p') { const r = Date.now() - m.c; if (r < x.mejor) { x.mejor = r; x.reloj = m.now + r / 2 - Date.now(); } }
    }, ida); });
    x.hasta = (ok, que) => new Promise((r, no) => {
      if (x.s && ok(x.s)) return r(Date.now());
      const f = (s) => { if (ok(s)) { clearTimeout(t); x.ve.delete(f); r(Date.now()); } }, t = setTimeout(() => no(new Error(`No llega: ${que}`)), 15000);
      x.ve.add(f);
    });
    x.lista = new Promise((r, no) => { ws.on('error', no); ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', ...hello })); for (let i = 0; i < 3; i++) setTimeout(() => x.manda({ t: 'p', c: Date.now() }), i * 150); r(); }); });
    return x;
  };

  let t0 = Date.now();
  const fichas = (await Promise.all(Array.from({ length: N }, (_, i) => pide(`/api/sala/${ev.code}/unirse`, { name: `J${i}`, avatar: [0, 0, 0] })))).map(([j]) => j.token);
  console.log(`${N} personas entran a la vez en ${Date.now() - t0} ms`);
  const red = (i) => [5, 15, 25, 40, 40, 60, 80, 120, 150, 250][i % 10];
  const mando = movil({ role: 'host', id }), tele = movil({ role: 'screen', code: ev.code }), js = fichas.map((token, i) => movil({ role: 'player', code: ev.code, token }, red(i)));
  const todos = (ok, que) => Promise.all(js.map((x) => x.hasta(ok, que)));
  await Promise.all([mando, tele, ...js].map((x) => x.lista));
  await mando.hasta((s) => s.phase === 'lobby', 'mando'); await todos((s) => s.phase === 'lobby', 'sala');
  await espera(5000); // tiempo para que el servidor mida la red de cada uno
  const orden = (a, extra) => mando.manda({ t: 'cmd', a, seq: mando.s.seq, ...extra });

  orden('start'); await todos((s) => s.phase === 'open', 'pregunta');
  await espera(300); t0 = Date.now(); // todos tardan lo mismo desde que ven la pregunta en su móvil
  const acuse = await Promise.all(js.map(async (x) => { await espera(x.vista + 1500 - Date.now()); const t0 = Date.now(); x.manda({ t: 'answer', item: x.s.item.id, value: 1, at: Date.now() + x.reloj, ms: Date.now() - x.vista }); return x.hasta((s) => s.me.answer !== undefined, 'acuse').then((f) => f - t0 - x.ida * 2); }));
  dice('Acuse de cada respuesta, sin contar la red', acuse);
  await tele.hasta((s) => s.phase === 'reveal', 'resultado'); console.log(`Resultados en pantalla ${Date.now() - t0} ms después de contestar todos a la vez`);
  await todos((s) => s.phase === 'reveal', 'resultado');
  const media = (l) => Math.round(l.reduce((a, x) => a + x.s.me.points, 0) / l.length), rapidos = media(js.filter((x) => x.ida <= 15)), lentos = media(js.filter((x) => x.ida >= 150));
  console.log(`Puntos por contestar a la vez: móviles rápidos ${rapidos}, lentos ${lentos}`);
  if (Math.abs(rapidos - lentos) > 5) mal('Los móviles lentos cobran distinto por contestar a la vez');

  // El pulsador: un móvil lento pulsa antes que uno rápido, y el mensaje del rápido llega primero.
  orden('next'); await todos((s) => s.item?.type === 'pulsador' && s.phase === 'open', 'pulsador');
  for (const [ida, ventaja] of [[120, 50], [150, 80], [250, 120]]) {
    const saca = (n) => { const x = js.find((j) => j.ida === n && !j.usado); x.usado = true; return x; }, lento = saca(ida), rapido = saca(5), nombre = lento.s.me.name;
    const pulsa = (x) => x.manda({ t: 'buzz', item: x.s.item.id, at: Date.now() + x.reloj });
    pulsa(lento); await espera(ventaja); pulsa(rapido);
    await mando.hasta((s) => s.buzz?.length === 2, 'los dos en la cola');
    if (mando.s.buzz[0].name === nombre) console.log(`bien  Red de ${ida * 2} ms, pulsa ${ventaja} ms antes: el turno es suyo`); else mal(`Red de ${ida * 2} ms, pulsó ${ventaja} ms antes y el turno se lo llevó el móvil rápido`);
    while (mando.s.buzz.length) { const n = mando.s.buzz.length; orden('wrong'); await mando.hasta((s) => s.buzz.length < n, 'siguiente de la cola'); }
  }

  orden('go', { id: mando.s.list[2].id }); await todos((s) => s.item?.type === 'bingo' && s.card, 'bingo');
  const sorteo = [];
  for (let i = 1; i <= 8; i++) { t0 = Date.now(); orden('draw'); sorteo.push(...await Promise.all(js.map((x) => x.hasta((s) => s.drawn >= i, 'canción').then((f) => f - t0 - x.ida)))); }
  dice('Bingo: canción nueva en todos, sin contar la red', sorteo);
  console.log(`Datos por móvil en toda la partida: ${Math.round(js.reduce((a, x) => a + x.bytes, 0) / N / 1024)} KB`);
} catch (e) { mal(e.stack); }
srv.kill(); fs.rmSync(dir, { recursive: true, force: true });
console.log(fallos ? `${fallos} FALLOS` : 'Todo bien'); process.exit(fallos ? 1 : 0);
