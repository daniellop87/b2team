// La web pública. El texto llega ya escrito del servidor; aquí se pintan las pantallas de ejemplo y se mueven los formularios.
import { TIPOS } from './catalogo.js';
import { api, conFoco, euros, h, vestir } from './comun.js';
import { ajusta, marco } from './escena.js';
import { avatar, logo } from './marca.js';
import { movil } from './movil.js';
import { muestra, PREGUNTA } from './muestras.js';

const $ = (id) => document.getElementById(id), todos = (q) => [...document.querySelectorAll(q)];
for (const a of todos('[data-logo]')) a.replaceChildren(...logo('/').childNodes);
for (const c of todos('[data-cuadrilla]')) c.append(...[[0, 1, 1], [2, 0, 4], [4, 4, 0], [3, 2, 2], [1, 7, 6], [5, 3, 5], [6, 6, 3]].map((a) => avatar(a)));

const boton = document.querySelector('.hamburguesa');
boton?.addEventListener('click', () => { const si = boton.getAttribute('aria-expanded') !== 'true'; boton.setAttribute('aria-expanded', String(si)); document.body.classList.toggle('menu-abierto', si); });
addEventListener('click', (e) => { for (const d of todos('.desplega[open]')) if (!d.contains(e.target)) d.open = false; });
addEventListener('keydown', (e) => { if (e.code === 'Escape') for (const d of todos('.desplega[open]')) { d.open = false; d.querySelector('summary').focus(); } });

// ---------- pantallas de ejemplo: se pintan al acercarse a ellas ----------
const pinta = (el, s) => { el.replaceChildren(marco(s)); el.firstChild.setAttribute('inert', ''); ajusta(el); };
const alVer = (el, fn) => {
  if (!('IntersectionObserver' in window)) return fn();
  const o = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { o.disconnect(); fn(); } }, { rootMargin: '500px' });
  o.observe(el);
};
const letra = document.fonts?.ready || Promise.resolve();
for (const el of todos('[data-escena]')) alVer(el, () => { pinta(el, muestra(el.dataset.escena, el.dataset.tipo)); letra.then(() => ajusta(el)); });

// ---------- la demostración: se contesta en el móvil y se ve en la tele ----------
const zona = $('demo');
if (zona) {
  let tipo = zona.dataset.tipo;
  const tele = $('tele'), tel = $('movil'), tabs = $('tipos'), dicho = $('prueba');
  const demo = (pick) => {
    const d = PREGUNTA[tipo], hecho = pick !== undefined, base = muestra('pregunta', tipo), n = d.counts.reduce((a, b) => a + b, 0), bien = !d.poll && pick === d.correct;
    const s = { ...base, phase: hecho ? 'reveal' : 'open', teams: [], count: n + 1, answered: n, item: { ...base.item, id: 'demo' }, counts: hecho ? d.counts.map((x, i) => x + (i === pick)) : undefined, correct: hecho && !d.poll ? d.correct : undefined,
      me: { name: 'Tú', avatar: [1, 1, 1], score: bien ? 3820 : 2930, place: bien ? 2 : 6, answer: pick, points: hecho ? (bien ? 890 : 0) : undefined, streak: bien ? 3 : 0 } };
    pinta(tele, s); vestir(tel.parentNode, s.look);
    conFoco(tel, () => tel.replaceChildren(...movil(s, (m) => { if (m.t === 'answer') setTimeout(() => demo(m.value), 350); }).flat(4).filter((x) => x && !x.classList?.contains('reacciones')), ...(hecho ? [h('button', { type: 'button', class: 'btn', onclick: () => demo() }, 'Probar otra vez')] : [])), '.btn, .respuestas button');
    dicho.textContent = hecho ? (d.poll ? 'Así de rápido se ve lo que piensa la sala.' : bien ? '¡Bien! Así lo ve toda la sala.' : 'Casi. Así lo ve toda la sala.') : 'Pruébalo: contesta en el móvil';
    const m = $('montar'); if (m && tabs) m.href = `/entrar?nueva&tipo=${tipo}&volver=/panel`;
  };
  const pestanas = () => tabs && conFoco(tabs, () => tabs.replaceChildren(...Object.entries(TIPOS).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === tipo), onclick: () => { tipo = k; pestanas(); demo(); } }, t.short))));
  pestanas(); demo(); letra.then(() => ajusta(tele));
}

// ---------- elegir juego ----------
const juego = $('juego');
if (juego) {
  const TIPO = { nube: 'empresa', text: 'despedida', poll: 'cumple', orden: 'boda', slide: 'bar', numero: 'empresa', union: 'empresa' };
  const pon = (b) => { for (const x of todos('[data-juego]')) x.setAttribute('aria-pressed', String(x === b)); pinta(juego, muestra(b.dataset.juego, TIPO[b.dataset.juego] || 'bar')); juego.setAttribute('aria-label', `Ejemplo en pantalla: ${b.querySelector('strong').textContent}`); };
  for (const b of todos('[data-juego]')) b.addEventListener('click', () => pon(b));
  alVer(juego, () => { pon(document.querySelector('[data-juego][aria-pressed=true]')); letra.then(() => ajusta(juego)); });
}

// ---------- las cuentas ----------
const cuentas = $('calculadora');
if (cuentas) {
  const f = () => {
    const noches = Number(cuentas.noches.value), margen = Number(cuentas.margen.value), precio = Number(cuentas.dataset.precio), noche = precio / noches, n = Math.ceil(noche / margen);
    cuentas.vn.value = noches; cuentas.vm.value = `${(margen / 100).toFixed(2).replace('.', ',')} €`;
    cuentas.querySelector('.resulta').replaceChildren(h('strong', {}, `${n} ${n === 1 ? 'consumición' : 'consumiciones'} más por noche`), ` y está pagado. Cada noche te sale a ${euros(Math.round(noche))}.`);
  };
  cuentas.addEventListener('input', f); cuentas.addEventListener('submit', (e) => e.preventDefault()); f();
}

// ---------- blog por temas ----------
for (const b of todos('.filtro [data-tema]')) b.addEventListener('click', () => {
  for (const x of todos('.filtro [data-tema]')) x.setAttribute('aria-pressed', String(x === b));
  for (const x of todos('#fichas [data-tema]')) x.hidden = Boolean(b.dataset.tema) && x.dataset.tema !== b.dataset.tema;
});

// ---------- formularios ----------
const envia = (f, url, datos, bien) => f.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dicho = f.querySelector('.dicho'), b = f.querySelector('button');
  b.disabled = true; dicho.className = 'dicho'; dicho.textContent = 'Enviando…';
  try { await api(url, { ...Object.fromEntries(new FormData(f)), ...datos }); f.reset(); dicho.textContent = bien; } catch (err) { dicho.classList.add('error'); dicho.textContent = err.message; }
  b.disabled = false;
});
for (const f of todos('[data-boletin]')) envia(f, '/api/boletin', { de: f.dataset.boletin }, 'Mira tu correo y pulsa el botón para confirmarlo.');
const contacto = $('contacto');
if (contacto) {
  const t = new URLSearchParams(location.search).get('tipo');
  if (t && contacto.querySelector(`option[value="${CSS.escape(t)}"]`)) contacto.elements.tipo.value = t;
  envia(contacto, '/api/contacto', {}, 'Recibido. Te contestaremos por correo.');
}
const unirse = $('unirse');
unirse?.addEventListener('submit', async (e) => {
  e.preventDefault(); $('fallo').textContent = '';
  try { location.href = `/j/${(await api(`/api/sala/${encodeURIComponent(unirse.codigo.value.trim())}`)).code}`; } catch (err) { $('fallo').textContent = err.message; }
});
// Botones de las páginas de confirmar y darse de baja.
for (const f of todos('form[data-accion]')) f.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dicho = f.querySelector('.dicho');
  try { await api(f.dataset.accion, { token: f.dataset.token }); f.querySelector('button').hidden = true; dicho.textContent = f.dataset.bien; } catch (err) { dicho.textContent = err.message; }
});
