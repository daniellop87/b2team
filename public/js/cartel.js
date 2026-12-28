import { MARCA, TEMAS } from './catalogo.js';
import { api, failPage, h, lastPath, show, vestir } from './comun.js';
import { decoracion, logo } from './marca.js';
try {
  const ev = await api(`/api/eventos/${lastPath()}`), look = ev.config.look;
  document.title = `Cartel · ${ev.title} · ${MARCA}`;
  const card = () => vestir(h('article', {}, decoracion(TEMAS[look.theme].deco), look.logo && h('img', { class: 'marca', src: `/media/${look.logo}`, alt: '' }), h('h2', { class: 'titular' }, ev.title), h('div', { class: 'hueco' }, h('img', { src: `/qr/jugar/${ev.code}`, alt: 'Código QR para jugar' })), h('p', { class: 'fuerte' }, 'Escanea y juega con tu móvil'), h('p', {}, `o entra en ${location.host} con el código`), h('p', { class: 'codigo' }, ev.code), logo(null)), look);
  const hoja = h('div', { class: 'hoja' });
  const pinta = (n) => { hoja.className = `hoja n${n}`; hoja.replaceChildren(...Array.from({ length: n }, card)); };
  const op = (n, l, c) => h('label', { class: 'casilla' }, h('input', { type: 'radio', name: 'n', checked: c, onchange: () => pinta(n) }), l);
  pinta(4);
  show(h('div', { class: 'noimprimir' }, h('button', { class: 'btn fuerte', onclick: () => print() }, 'Imprimir'), op(4, 'Cuatro por hoja, para las mesas', true), op(1, 'Uno grande, para la entrada'), h('p', { class: 'suave' }, 'Si salen sin color, activa «Gráficos de fondo» al imprimir.')), hoja);
} catch (e) { failPage(e.message, '/panel', 'Ver tus eventos'); }
