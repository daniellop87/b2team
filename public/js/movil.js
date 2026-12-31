// Lo que ve cada participante. También lo usa la portada para la demostración.
import { bingoDe, number, PRUEBAS, REACCIONES } from './catalogo.js';
import { conFoco, h, LETTERS, num, rombo, toast } from './comun.js';
import { avatar, icono } from './marca.js';
import { extra, foto } from './escena.js';

const pts = (n) => (n === 1 ? '1 punto' : `${num(n)} puntos`);
const largo = (t) => (t.length > 90 ? 'largo' : '');
const titulo = (s) => [foto(s), extra(s.item), h('h1', { class: largo(s.item.text) }, s.item.text)];

// send(mensaje) envía al servidor; store guarda las casillas del bingo.
export function movil(s, send, store) {
  const m = s.me, body = { lobby, ready, open, reveal, end }[s.phase](s, send, store);
  const reac = s.phase !== 'ready' && !(s.phase === 'open' && s.deadline) && s.item?.type !== 'bingo' && !(s.phase === 'open' && s.item?.type === 'pulsador');
  return [h('header', { class: 'yo' }, avatar(m.avatar), h('div', {}, h('strong', {}, m.name), m.team && h('small', {}, m.team)), h('b', {}, pts(m.score))),
    h('section', { class: `paso ${s.phase}` }, body),
    reac && h('div', { class: 'reacciones', role: 'group', 'aria-label': 'Reacciones para la pantalla' }, REACCIONES.map((e, i) => h('button', { type: 'button', 'aria-label': `Mandar ${e}`, onclick: (ev) => { send({ t: 'react', v: i }); const b = ev.currentTarget; b.classList.remove('salta'); void b.offsetWidth; b.classList.add('salta'); } }, e)))];
}
const denuncia = () => h('p', { class: 'letrapequena' }, h('a', { href: '/legal/denunciar', target: '_blank' }, 'Denunciar un nombre o una foto'));
const lobby = (s, send) => (s.teams.length && !s.teams.includes(s.me.team) ? [h('h1', {}, 'Elige tu equipo'), h('p', {}, 'Ahora se juega por equipos.'), h('div', { class: 'eligeequipo' }, s.teams.map((t) => h('button', { type: 'button', class: 'btn', onclick: () => send({ t: 'team', team: t }) }, t)))] : [avatar(s.me.avatar, 'grande'), h('h1', {}, 'Ya estás dentro'), h('p', {}, 'Mira la pantalla: empezamos enseguida.'),
  (s.pide || ['boda', 'cumple', 'despedida'].includes(s.kind)) && h('a', { class: 'btn', href: `/aportar/${s.contrib}`, target: '_blank' }, s.pide ? 'Contestar a lo que te piden' : 'Mandar una foto o una anécdota'), s.code && denuncia()]);
const ready = (s) => [h('div', { class: 'ficha' }, icono(s.item.type)), h('p', { class: 'tipo' }, PRUEBAS[s.item.type].name), h('h1', { class: largo(s.item.text) }, s.item.text), h('p', {}, PRUEBAS[s.item.type].regla), extra(s.item), rombo({ deadline: s.deadline, total: s.intro / 1000 })];

const m0 = (s) => s.me.team;
function open(s, send, store) {
  const it = s.item, done = s.me.answer !== undefined, reloj = it.time && rombo({ deadline: s.deadline, total: it.time, frozen: s.frozen });
  const answer = (value) => send({ t: 'answer', item: it.id, value });
  const enviada = (texto) => [reloj, h('h1', {}, 'Respuesta enviada'), h('p', { class: 'cita' }, texto), h('p', {}, 'A esperar al resto.')];
  switch (it.type) {
    case 'slide': return titulo(s);
    case 'reto': { const r = s.reto, e = !r.together && r.equipos[r.turno], mio = e && e === m0(s); return [s.deadline && rombo({ deadline: s.deadline, total: it.time }), h('h1', { class: largo(it.text) }, it.text), r.rules && h('p', {}, r.rules), h('p', { class: 'cita', role: 'status' }, r.together ? 'Jugáis todos los equipos a la vez' : !e ? 'Jugáis todos juntos' : r.estado === 'fin' ? `${mio ? 'Lleváis' : `${e} lleva`} ${r.puntos[r.turno] === 1 ? '1 acierto' : `${r.puntos[r.turno]} aciertos`}` : mio ? '¡Os toca a vosotros!' : `Le toca a ${e}`)]; }
    case 'bingo': return carton(s, send, store);
    case 'pulsador': return pulsador(s, send);
    case 'orden': return done ? enviada(h('span', {}, s.me.answer.map((v, i) => h('span', { class: 'linea' }, `${i + 1}. ${it.options[v]}`)))) : [reloj, titulo(s), orden(it, answer)];
    case 'numero': case 'text': case 'nube': {
      if (done) return enviada(it.type === 'numero' ? `${typeof s.me.answer === 'number' ? num(s.me.answer) : s.me.answer} ${it.unit || ''}` : s.me.answer);
      const campo = it.type === 'text' ? h('textarea', { name: 'v', rows: 3, maxlength: 90, required: true, 'aria-label': 'Tu respuesta', placeholder: 'Escribe aquí' })
        : h('input', { name: 'v', required: true, autocomplete: 'off', maxlength: it.type === 'nube' ? 24 : 16, 'aria-label': 'Tu respuesta', placeholder: it.type === 'nube' ? 'Una palabra' : it.unit || 'Una cifra', inputmode: it.type === 'numero' ? 'decimal' : null, pattern: it.type === 'numero' ? '-?[0-9., ]+' : null, title: it.type === 'numero' ? 'Escribe solo números' : null });
      return [reloj, titulo(s), h('form', { class: 'libre', onsubmit: (e) => { e.preventDefault(); const v = campo.value.trim(); if (v && it.type === 'numero' && number(v) === null) return toast('Escribe solo la cifra, por ejemplo 1665'); if (v) answer(v); } }, it.type === 'numero' ? h('div', { class: 'consigno' }, h('button', { type: 'button', class: 'btn', 'aria-label': 'Cambiar de signo', onclick: () => { campo.value = campo.value.startsWith('-') ? campo.value.slice(1) : `-${campo.value}`; campo.focus(); } }, '+/−'), campo) : campo, h('button', { class: 'btn fuerte grande' }, 'Enviar'))];
    }
    default: return [reloj, titulo(s), h('div', { class: 'respuestas' }, it.options.map((o, i) => h('button', { type: 'button', class: `r${i} ${done ? (s.me.answer === i ? 'elegida' : 'apagada') : ''}`, disabled: done, onclick: (e) => {
      if (answer(i) === false) return;
      navigator.vibrate?.(30);
      e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => { b.disabled = true; b.classList.add(b === e.currentTarget ? 'elegida' : 'apagada'); });
    } }, h('b', {}, LETTERS[i]), h('span', {}, o)))), done && h('p', { role: 'status' }, 'Respuesta enviada. A esperar al resto.')];
  }
}
function orden(it, answer) {
  const pick = [], box = h('div', { class: 'respuestas' });
  const draw = () => conFoco(box, () => box.replaceChildren(...it.options.map((o, i) => { const n = pick.indexOf(i); return h('button', { type: 'button', class: `r${i % 4} ${n >= 0 ? 'elegida' : ''}`, 'aria-pressed': String(n >= 0), 'data-foco': `op-${i}`, onclick: () => { if (n >= 0) pick.splice(n); else pick.push(i); draw(); } }, h('b', {}, n >= 0 ? n + 1 : '·'), h('span', {}, o)); }),
    h('button', { type: 'button', class: 'btn fuerte grande', disabled: pick.length < it.options.length, onclick: () => answer(pick) }, pick.length < it.options.length ? `Te faltan ${it.options.length - pick.length}` : 'Enviar')));
  draw(); return box;
}
function pulsador(s, send) {
  const m = s.me, turno = m.buzz === 0, ya = m.buzz >= 0 || m.pulsado;
  // Cuenta al apoyar el dedo, sin esperar a levantarlo. El clic queda para el teclado y los lectores de pantalla.
  let dado = false;
  const pulsa = (e) => { if (dado || e.button > 0) return; dado = true; navigator.vibrate?.(60); e.currentTarget.disabled = true; if (send({ t: 'buzz' }) === false) dado = false; };
  const estado = m.out ? 'Esta vez no ha colado' : turno ? '¡Tu turno! Responde en voz alta' : m.buzz > 0 ? `Vas en el puesto ${m.buzz + 1} de la cola` : m.pulsado ? 'Pulsado. A ver quién ha sido el primero…' : s.buzz?.length ? `Responde ${s.buzz[0].name}. Pulsa por si falla` : 'Pulsa si te la sabes';
  return [titulo(s), h('button', { type: 'button', class: `gordo ${turno ? 'turno' : ''}`, disabled: m.out || ya, onpointerdown: pulsa, onclick: pulsa }, m.out ? 'Fuera' : ya ? 'Pulsado' : '¡Pulsa!'), h('p', { role: 'status' }, estado)];
}
function reveal(s) {
  const it = s.item, m = s.me, a = m.answer, puesto = h('p', { class: 'puesto' }, `Vas en el puesto ${m.place} de ${s.count}`);
  const gana = (no) => h('h1', { class: 'enorme' }, m.points > 0 ? `+${num(m.points)}` : a === undefined ? 'Sin respuesta' : no);
  switch (it.type) {
    case 'quiz': return [gana('Casi'), m.points > 0 && m.streak > 1 && h('p', { class: 'racha' }, `${m.streak} seguidas: racha de +${Math.min(3, m.streak - 1) * 100}`), !(m.points > 0) && h('p', {}, 'La buena era'), h('p', { class: `sol r${s.correct}` }, it.options[s.correct]), puesto];
    case 'numero': return [gana('Lejos'), h('p', { class: 'cita' }, `Era ${num(s.answer)} ${it.unit || ''}`), a !== undefined && h('p', {}, `Tú dijiste ${num(a)}`), puesto];
    case 'orden': return [gana('Ni una en su sitio'), h('ol', { class: 'cita' }, s.solution.map((o) => h('li', {}, o))), puesto];
    case 'pulsador': return [h('h1', {}, m.won ? '¡Bien dicho!' : s.winner ? `Punto para ${s.winner.name}` : 'Nadie lo ha sabido'), s.answer && h('p', { class: 'cita' }, s.answer), puesto];
    case 'reto': { const r = s.reto, n = (r.puntos[r.equipos.indexOf(m.team)] || 0) * r.valor; return [h('h1', { class: 'enorme' }, n ? `+${num(n)}` : m.team ? 'Esta vez no' : '¡Bien jugado!'), m.team && h('p', {}, n ? 'Para cada persona de tu equipo' : 'Tu equipo no ha puntuado'), puesto]; }
    case 'poll': { const n = s.counts.reduce((x, y) => x + y, 0) || 1; return [h('h1', { class: largo(it.text) }, it.text), h('ul', { class: 'barras' }, it.options.map((o, i) => h('li', {}, h('span', {}, o), h('b', {}, `${Math.round(s.counts[i] / n * 100)} %`), h('i', { class: `r${i}`, vars: { '--p': `${s.counts[i] / n * 100}%` } }))))]; }
    case 'union': { const u = (s.union || []).find((x) => x.name === (s.teams.length ? m.team : '')); return [gana('Cada uno a lo suyo'), a !== undefined && h('p', { class: `sol r${a}` }, it.options[a]), a !== undefined && u && h('p', {}, u.de < 2 ? 'Hacen falta dos personas del equipo para puntuar' : u.juntos === u.de ? '¡Habéis hecho piña! Todos lo mismo' : `${u.juntos} de ${u.de} habéis coincidido`), puesto]; }
    case 'bingo': return [h('h1', {}, s.bingo ? (m.won || s.bingo === m.name ? '¡Bingo! Es tuyo' : `Bingo de ${s.bingo}`) : 'Fin del bingo'), puesto];
    default: return [h('h1', {}, 'Mira la pantalla'), h('p', {}, 'Están saliendo las respuestas de todos.')];
  }
}
function carton(s, send, store) {
  const clave = `${s.item.id}-${s.round}`, marks = new Set(JSON.parse(store?.get(clave) || '[]'));
  const b = bingoDe(s.item);
  return [h('div', { class: 'bingocab' }, h('strong', {}, s.drawn ? `${b.uno} ${s.drawn} de ${s.songTotal}` : 'Este es tu cartón'), h('span', {}, s.line ? `Línea de ${s.line}. ¡A por el bingo!` : b.regla)),
    h('div', { class: `carton ${s.item.modo || ''}` }, s.card.map((song, i) => {
      const [name, artist] = song.split(' – ');
      return h('button', { type: 'button', 'aria-pressed': String(marks.has(i)), onclick: (e) => { if (!marks.delete(i)) marks.add(i); store?.set(clave, JSON.stringify([...marks])); e.currentTarget.setAttribute('aria-pressed', String(marks.has(i))); } }, h('strong', {}, name), artist && h('small', {}, artist));
    })),
    h('button', { type: 'button', class: 'btn fuerte grande', disabled: s.me.cantando, onclick: () => send({ t: 'claim', marks: [...marks] }) }, s.me.cantando ? 'Cantando…' : s.line ? '¡Bingo!' : '¡Línea o bingo!')];
}
const end = (s) => [avatar(s.me.avatar, 'grande'), h('h1', { class: 'enorme' }, `${s.me.place}.º`), h('p', {}, `de ${s.count}, con ${pts(s.me.score)}`),
  s.teamRanking && h('ol', { class: 'mini' }, s.teamRanking.map((t) => h('li', {}, h('span', {}, `${t.place}. ${t.name}`), h('b', {}, num(t.score)))))];
