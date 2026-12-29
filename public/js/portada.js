import { musicaDe, PRUEBAS, TIPOS } from './catalogo.js';
import { act, api, conFoco, euros, h, vestir } from './comun.js';
import { ajusta, marco } from './escena.js';
import { avatar, icono, logo } from './marca.js';
import { movil } from './movil.js';
import { resultado } from './locutor.js';
import { crearSonido } from './sonido.js';

const $ = (id) => document.getElementById(id);
$('logo').append(logo('/')); $('logo2').append(logo('/'));
const form = $('unirse'), fallo = $('fallo');
form.addEventListener('submit', async (e) => {
  e.preventDefault(); fallo.textContent = '';
  try { location.href = `/j/${(await api(`/api/sala/${encodeURIComponent(form.codigo.value.trim())}`)).code}`; } catch (err) { fallo.textContent = err.message; }
});

// ---------- demostración: la escena y el móvil de verdad, con una prueba de muestra ----------
const DEMO = {
  bar: { text: '¿Cuántos corazones tiene un pulpo?', options: ['Uno', 'Dos', 'Tres', 'Ocho'], correct: 2, counts: [4, 7, 15, 5], cuento: 'Para las noches flojas: quiz por mesas, pulsador y bingo musical.' },
  boda: { text: '¿Quién se durmió en su primera cita?', options: ['Marta', 'Luis', 'Los dos', 'El camarero'], correct: 1, counts: [6, 31, 9, 4], cuento: 'Para el banquete: la historia de la pareja contada por sus invitados.' },
  cumple: { text: '¿Qué quería ser Carmen de mayor?', options: ['Astronauta', 'Torera', 'Veterinaria', 'Rosalía'], correct: 0, counts: [12, 3, 8, 6], cuento: 'Para soplar velas: fotos de pequeño que se descubren poco a poco y retos sobre quien cumple.' },
  despedida: { text: '¿Quién va a perder el móvil esta noche?', options: ['Pablo', 'El padrino', 'El más formal', 'Quien lee esto'], cuenta: 'poll', counts: [9, 4, 3, 2], cuento: 'Para antes del sí: verdades, mentiras y votaciones comprometidas.' },
  empresa: { text: '¿Cuál es la mejor hora para una reunión?', options: ['A primera hora', 'Antes de comer', 'Después de comer', 'Que sea un correo'], cuenta: 'poll', counts: [5, 6, 1, 22], cuento: 'Para el equipo: rompehielos y retos, en la sala o por videollamada.' },
};
let tipo = 'bar', ultimo, alCambiar;
const tabs = $('eventos'), tele = $('tele'), tel = $('movil');
function demo(pick) {
  const d = DEMO[tipo], t = TIPOS[tipo], done = pick !== undefined, type = d.cuenta || 'quiz', look = { theme: t.theme };
  const counts = d.counts.map((n, i) => n + (i === pick)), n = d.counts.reduce((a, b) => a + b, 0), ok = type === 'quiz' && pick === d.correct;
  const s = { phase: done ? 'reveal' : 'open', kind: tipo, look, title: t.title, code: 'PNA23', host: location.host, index: 3, total: 9, count: n + 1, answered: n, frozen: 14, teams: [],
    item: { id: 'demo', type, text: d.text, options: d.options, time: 20 }, counts: done ? counts : undefined, correct: done && type === 'quiz' ? d.correct : undefined,
    me: { name: 'Tú', avatar: [1, 1, 1], score: ok ? 3820 : 2930, place: ok ? 2 : 6, answer: pick, points: done ? (ok ? 890 : 0) : undefined, streak: ok ? 3 : 0 } };
  ultimo = s; alCambiar?.();
  tele.replaceChildren(marco(s)); ajusta(tele);
  vestir(tel.parentNode, look);
  conFoco(tel, () => tel.replaceChildren(...movil(s, (m) => { if (m.t === 'answer') setTimeout(() => demo(m.value), 450); }).flat(4).filter((x) => x && !x.classList?.contains('reacciones')), ...(done ? [h('button', { class: 'btn', onclick: () => demo() }, 'Probar otra vez')] : [])), '.btn, .respuestas button');
  $('cuento').textContent = done ? d.cuento : `Contesta en el móvil y mira la pantalla. ${d.cuento}`;
  $('montar').href = `/entrar?nueva&tipo=${tipo}&volver=/panel`;
}
const pinta = () => conFoco(tabs, () => tabs.replaceChildren(...Object.entries(TIPOS).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === tipo), onclick: () => { tipo = k; pinta(); demo(); } }, t.short))));
pinta(); demo();

// Muestra de sonido: la misma música y la misma voz que tendrá la pantalla.
const sonido = crearSonido(), oir = $('oir');
let suena = false;
function sonar(habla) {
  if (!suena) return;
  sonido.musica(ultimo.phase === 'open' ? 'duda' : 'pausa', musicaDe(null, ultimo.look));
  if (habla) sonido.di(ultimo.phase === 'open' ? ultimo.item.text : resultado(ultimo));
}
alCambiar = () => sonar(true);
oir.addEventListener('click', async () => {
  suena = !suena; oir.setAttribute('aria-pressed', String(suena)); oir.textContent = suena ? 'Quitar el sonido' : 'Escuchar cómo suena';
  if (suena) { await sonido.start(); sonar(true); } else { sonido.calla(); sonido.musica(null, 'concurso'); }
});

$('juegos').append(...Object.entries(PRUEBAS).map(([k, p]) => h('li', {}, icono(k), h('div', {}, h('strong', {}, p.name), h('p', {}, p.desc)))));
$('cuadrilla').append(...[[0, 1, 1], [2, 0, 4], [4, 4, 0], [3, 2, 2], [1, 7, 6]].map((a) => avatar(a)));
act(async () => {
  const { plans, free, sofarra } = await api('/api/planes');
  if (sofarra) for (const a of document.querySelectorAll('[data-sofarra]')) { a.href = sofarra; a.closest('[hidden]')?.removeAttribute('hidden'); }
  $('gratis').textContent = `Pruébalo gratis con hasta ${free} personas. Los precios son finales, con impuestos incluidos.`;
  $('planes').replaceChildren(...Object.values(plans).map((p) => h('article', {}, h('h3', {}, p.name), h('p', { class: 'precio' }, euros(p.price), h('small', {}, p.per === 'mes' ? ' al mes' : ' por evento')), h('p', {}, p.blurb), h('p', {}, `Hasta ${p.capacity} personas.`))));
})();
