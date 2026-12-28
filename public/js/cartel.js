import { api, failPage, h, lastPath, show } from './comun.js';
try {
  const ev = await api(`/api/eventos/${lastPath()}`);
  const card = () => h('article', {}, h('h2', {}, ev.title), h('img', { src: `/qr/jugar/${ev.code}`, alt: 'Código QR para jugar' }), h('p', {}, 'Escanea y juega con tu móvil'), h('p', { class: 'suave' }, `o entra en ${location.host} con el código`), h('p', { class: 'codigo' }, ev.code));
  show(h('div', { class: 'noimprimir' }, h('button', { class: 'btn fuerte', onclick: () => print() }, 'Imprimir'), h('p', {}, 'Cuatro por hoja, para recortar y repartir por las mesas.')), h('div', { class: 'hoja' }, card(), card(), card(), card()));
} catch (e) { failPage(e.message, '/panel', 'Ver tus eventos'); }
