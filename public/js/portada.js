import { act, api, euros, h, LETTERS } from './comun.js';
const form = document.getElementById('unirse'), fallo = document.getElementById('fallo');
form.addEventListener('submit', async (e) => {
  e.preventDefault(); fallo.textContent = '';
  try { location.href = `/j/${(await api(`/api/sala/${encodeURIComponent(form.codigo.value.trim())}`)).code}`; } catch (err) { fallo.textContent = err.message; }
});

const QS = [
  ['¿Cuántos corazones tiene un pulpo?', ['Uno', 'Dos', 'Tres', 'Ocho'], 2],
  ['¿Cuál es la capital de Australia?', ['Sídney', 'Canberra', 'Melbourne', 'Perth'], 1],
  ['¿Qué planeta está más cerca del Sol?', ['Venus', 'Mercurio', 'Marte', 'La Tierra'], 1],
];
const demo = document.getElementById('demo');
let n = 0;
function draw(pick) {
  const [q, opts, ok] = QS[n % QS.length], done = pick !== undefined;
  demo.replaceChildren(h('p', { class: 'cab' }, 'Prueba a contestar'), h('h2', {}, q),
    h('div', { class: 'ops' }, opts.map((o, i) => h('button', { class: `t${i} ${done ? (i === ok ? 'buena' : 'mala') : ''}`, disabled: done, onclick: () => draw(i) }, h('b', {}, done && i === ok ? '✓' : LETTERS[i]), o))),
    h('p', { class: 'res', role: 'status' }, done ? [pick === ok ? '¡Bien! ' : 'Esa no era. ', h('button', { class: 'enlace', onclick: () => { n++; draw(); } }, 'Otra pregunta')] : 'Así se ve en la pantalla grande.'));
}
draw();

act(async () => {
  const { plans, free } = await api('/api/planes');
  document.getElementById('gratis').textContent = `Pruébalo gratis con hasta ${free} personas. Paga solo cuando vayas en serio.`;
  document.getElementById('planes').replaceChildren(...Object.values(plans).map((p) => h('article', {}, h('h3', {}, p.name), h('p', { class: 'precio' }, euros(p.price), h('small', {}, p.per === 'mes' ? ' al mes' : ' por evento')), h('p', {}, p.blurb), h('p', {}, `Hasta ${p.capacity} personas.`))));
})();
