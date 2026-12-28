import { act, api, app, coaster, connect, failPage, glass, h, keepAwake, lastPath, LETTERS, show, toast } from './comun.js';
const code = lastPath().toUpperCase(), KEY = `ronda-${code}`;
const mem = {};
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return mem[k]; } }, set: (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); } catch { /* navegación privada */ } }, del: (k) => { delete mem[k]; try { localStorage.removeItem(k); } catch { /* nada */ } } };
app.className = 'movil';
let send;

async function join(notice) {
  let room;
  try { room = await api(`/api/sala/${code}`); } catch (e) { return failPage(e.message, '/', 'Probar otro código'); }
  document.title = `${room.title} · Ronda`;
  const f = h('form', { class: 'entrar', onsubmit: act(async () => {
    const { token } = await api(`/api/sala/${code}/unirse`, { name: f.name.value, team: new FormData(f).get('team') });
    store.set(KEY, token); play(token);
  }) },
  h('h1', {}, room.title), notice && h('p', {}, notice),
  h('label', { class: 'campo' }, 'Tu nombre', h('input', { name: 'name', required: true, maxlength: 20, autocomplete: 'nickname', enterkeyhint: 'go' })),
  room.teams.length > 0 && h('fieldset', { class: 'equipos' }, h('legend', {}, 'Tu equipo'), room.teams.map((t) => h('label', {}, h('input', { type: 'radio', name: 'team', value: t, required: true }), h('span', {}, t)))),
  h('button', { class: 'btn fuerte grande' }, 'Entrar a jugar'));
  show(f);
}

function play(token) {
  show(h('p', { class: 'espera' }, 'Entrando…'));
  keepAwake();
  send = connect({ role: 'player', code, token }, { state: draw, gone: () => { store.del(KEY); join('La partida anterior ha terminado. Entra otra vez para jugar.'); }, toast });
}

const pts = (n) => `${n.toLocaleString('es-ES')} puntos`;
function head(s) {
  return h('header', { class: 'yo' }, coaster(s.me.name, '40px'), h('div', {}, h('strong', {}, s.me.name), s.me.team && h('small', {}, s.me.team)), h('b', {}, pts(s.me.score)));
}
function draw(s) {
  document.title = `${s.title} · Ronda`;
  const view = s.phase === 'lobby' ? lobby(s) : s.phase === 'end' ? end(s) : s.phase === 'reveal' ? reveal(s) : question(s);
  show(head(s), h('section', { class: `paso ${s.phase}` }, view));
}
const lobby = (s) => [coaster(s.me.name, '150px'), h('h1', {}, 'Ya estás dentro'), h('p', {}, 'Mira la pantalla: empezamos enseguida.'),
  s.kind === 'fiesta' && h('a', { class: 'btn', href: `/aportar/${s.contrib}`, target: '_blank' }, 'Mandar una foto o una anécdota')];

function title(it) { return [it.image && h('img', { class: 'imagen', src: `/media/${it.image}`, alt: '' }), h('h1', { class: it.text.length > 90 ? 'largo' : '' }, it.text)]; }
function question(s) {
  const it = s.item, done = s.me.answer !== undefined;
  const timer = s.deadline && glass(s.deadline, it.time, '52px');
  if (it.type === 'slide') return title(it);
  if (it.type === 'bingo') return bingo(s);
  if (it.type === 'text') return done ? [timer, h('h1', {}, 'Respuesta enviada'), h('p', { class: 'cita' }, s.me.answer)] : [timer, title(it), h('form', { class: 'libre', onsubmit: (e) => { e.preventDefault(); const v = e.target.v.value.trim(); if (v) send({ t: 'answer', item: it.id, value: v }); } },
    h('textarea', { name: 'v', rows: 3, maxlength: 90, required: true, 'aria-label': 'Tu respuesta', placeholder: 'Escribe aquí' }), h('button', { class: 'btn fuerte grande' }, 'Enviar'))];
  return [timer, title(it), h('div', { class: 'respuestas' }, it.options.map((o, i) => h('button', { class: `t${i} ${done ? (s.me.answer === i ? 'elegida' : 'apagada') : ''}`, disabled: done, onclick: (e) => {
    send({ t: 'answer', item: it.id, value: i }); navigator.vibrate?.(30);
    e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => { b.disabled = true; b.classList.add(b === e.currentTarget ? 'elegida' : 'apagada'); });
  } }, h('b', {}, LETTERS[i]), h('span', {}, o)))), done && h('p', { role: 'status' }, 'Respuesta enviada. A esperar al resto.')];
}
function reveal(s) {
  const it = s.item, a = s.me.answer;
  const rank = h('p', { class: 'puesto' }, `Vas en el puesto ${s.me.place} de ${s.count}`);
  if (it.type === 'quiz') {
    const ok = a === s.correct;
    return [h('h1', { class: 'enorme' }, ok ? `+${s.me.points}` : a === undefined ? 'Sin respuesta' : 'Casi'), !ok && h('p', {}, 'Era:'), h('p', { class: `solucion t${s.correct}` }, it.options[s.correct]), rank];
  }
  if (it.type === 'poll') { const n = s.counts.reduce((x, y) => x + y, 0) || 1; return [h('h1', {}, it.text), h('ul', { class: 'barras' }, it.options.map((o, i) => h('li', {}, h('span', {}, o), h('b', {}, `${Math.round(s.counts[i] / n * 100)} %`), h('i', { class: `t${i}`, vars: { '--p': `${s.counts[i] / n * 100}%` } }))))]; }
  if (it.type === 'bingo') return [h('h1', {}, s.bingo ? (s.bingo === s.me.name ? '¡Bingo! Es tuyo' : `Bingo de ${s.bingo}`) : 'Fin del bingo'), rank];
  return [h('h1', {}, 'Mira la pantalla'), h('p', {}, 'Están saliendo las respuestas de todos.')];
}
function bingo(s) {
  const k = `${KEY}-${s.item.id}-${store.get(KEY)?.slice(0, 8)}`, marks = new Set(JSON.parse(store.get(k) || '[]'));
  return [h('div', { class: 'bingocab' }, h('strong', {}, s.drawn ? `Canción ${s.drawn} de ${s.songTotal}` : 'Prepárate para escuchar'), h('small', {}, s.line ? `Línea de ${s.line}. ¡A por el bingo!` : 'Toca las canciones que reconozcas')),
    h('div', { class: 'carton' }, s.card.map((song, i) => {
      const [name, artist] = song.split(' – ');
      return h('button', { 'aria-pressed': String(marks.has(i)), onclick: (e) => { marks.has(i) ? marks.delete(i) : marks.add(i); store.set(k, JSON.stringify([...marks])); e.currentTarget.setAttribute('aria-pressed', String(marks.has(i))); } }, h('strong', {}, name), artist && h('small', {}, artist));
    })),
    h('button', { class: 'btn fuerte grande', onclick: () => send({ t: 'claim', marks: [...marks] }) }, s.line ? '¡Bingo!' : '¡Línea o bingo!')];
}
const end = (s) => [h('h1', { class: 'enorme' }, `${s.me.place}.º`), h('p', {}, `de ${s.count}, con ${pts(s.me.score)}`),
  s.teamRanking && h('ol', { class: 'mini' }, s.teamRanking.map((t) => h('li', {}, h('span', {}, `${t.place}. ${t.name}`), h('b', {}, t.score.toLocaleString('es-ES')))))];

const saved = store.get(KEY);
if (saved) play(saved); else join();
