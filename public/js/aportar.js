import { MARCA } from './catalogo.js';
import { act, api, app, conFoco, failPage, h, lastPath, show, shrink, vestir } from './comun.js';
import { logo } from './marca.js';
const url = `/api/aportar/${lastPath()}`;
app.className = 'movil aportar';
const HECHAS = `pide-${lastPath()}`;
let kind = 'photo', author = '', hechas = [];
try { hechas = JSON.parse(localStorage.getItem(HECHAS)) || []; } catch { /* navegación privada */ }
try { author = localStorage.getItem('autor') || ''; } catch { /* navegación privada */ }
const cab = (ev) => h('div', { class: 'portadilla' }, ev.look.logo && h('img', { src: `/media/${ev.look.logo}`, alt: '' }), h('h1', {}, ev.title));

const recuerda = () => { try { localStorage.setItem('autor', author); localStorage.setItem(HECHAS, JSON.stringify(hechas)); } catch { /* da igual */ } };
const eligeFoto = (al) => {
  const preview = h('img', { alt: 'Tu foto', hidden: true, class: 'previa' });
  return [h('label', { class: 'btn' }, 'Elegir foto', h('input', { type: 'file', class: 'oculto', accept: 'image/jpeg,image/png,image/webp', onchange: act(async (e) => { if (e.target.files[0]) { preview.src = await shrink(e.target.files[0]); al(preview.src); preview.hidden = false; } }) })), preview];
};
const letrita = (t) => h('p', { class: 'letrapequena' }, t, h('a', { href: '/legal/privacidad', target: '_blank' }, 'Qué hacemos con lo que envías'));

// Lo que pide quien organiza: una cosa cada vez.
function pide(ev, i = 0, mandadas = 0) {
  const p = ev.faltan[i];
  if (!p) return mandadas ? gracias(ev) : draw(ev);
  let photo = null;
  const sigue = (n) => { pide(ev, i + 1, mandadas + n); scrollTo(0, 0); app.querySelector('h2')?.focus(); };
  const f = h('form', { class: 'pila', onsubmit: act(async () => {
    if (p.tipo === 'foto' && !photo) throw new Error('Elige una foto');
    if (f.author) author = f.author.value;
    await api(url, { peticion: p.id, author, text: f.text?.value, photo, options: p.tipo === 'mentira' ? [f.falsa.value, f.v1.value, f.v2.value] : undefined });
    hechas.push(p.id); recuerda(); sigue(1);
  }) },
  ev.faltan.length > 1 && h('p', { class: 'suave' }, `${i + 1} de ${ev.faltan.length}`), h('h2', { tabindex: -1 }, p.text),
  p.tipo === 'foto' ? eligeFoto((x) => { photo = x; }) : p.tipo === 'mentira' ? [['v1', 'Una verdad', 'He dormido en un aeropuerto'], ['v2', 'Otra verdad', 'Toco el acordeón'], ['falsa', 'La mentira', 'Nunca he visto el mar']].map(([name, l, placeholder]) => h('label', { class: 'campo' }, l, h('input', { name, placeholder, maxlength: 80, required: true, autocomplete: 'off' }))) : h('textarea', { name: 'text', rows: 3, maxlength: 240, required: true, 'aria-label': p.text, placeholder: 'Escribe aquí' }),
  !mandadas && h('label', { class: 'campo' }, 'Tu nombre', h('input', { name: 'author', value: author, required: true, maxlength: 40, autocomplete: 'name' })),
  h('button', { class: 'btn fuerte grande' }, 'Enviar'), h('button', { type: 'button', class: 'enlace', onclick: () => { if (f.author) author = f.author.value; sigue(0); } }, 'Esta me la salto'), letrita(p.tipo === 'foto' ? 'Manda solo fotos que puedas compartir. ' : ''));
  show(cab(ev), f, logo(null, 'firma'));
}
const gracias = (ev) => show(cab(ev), h('section', { class: 'pila centro' }, h('h2', { tabindex: -1 }, '¡Recibido, gracias!'), h('p', {}, 'Quien organiza lo revisará antes de que salga en pantalla.'), h('button', { class: 'btn fuerte grande', onclick: () => draw(ev) }, 'Mandar otra cosa')), logo(null, 'firma'));

function draw(ev) {
  let photo = null;
  const opt = (i, ph) => h('input', { class: 'opt', maxlength: 80, placeholder: ph, 'aria-label': ph, required: i < 2 });
  const area = (label, ph, req) => h('label', { class: 'campo' }, label, h('textarea', { name: 'text', rows: 3, maxlength: 240, placeholder: ph, required: req }));
  const fields = {
    photo: () => [eligeFoto((x) => { photo = x; }), area('Qué se ve (si quieres)', 'Verano de 2014, camping de Tarifa', false)],
    anecdote: () => [area('La anécdota', 'Aquella vez que…', true)],
    question: () => [area('La pregunta', '¿A qué hora llegó a su propia graduación?', true), h('div', { class: 'pila' }, opt(0, 'La respuesta buena'), opt(1, 'Una falsa'), opt(2, 'Otra falsa (opcional)'), opt(3, 'Otra más (opcional)'))],
  }[kind]();
  const f = h('form', { class: 'pila', onsubmit: act(async () => {
    if (kind === 'photo' && !photo) throw new Error('Elige una foto');
    author = f.author.value;
    await api(url, { kind, author, text: f.text.value, photo, options: [...f.querySelectorAll('.opt')].map((x) => x.value) });
    recuerda(); gracias(ev);
  }) },
  h('div', { class: 'conmuta', role: 'group', 'aria-label': 'Qué quieres mandar' }, [['photo', 'Foto'], ['anecdote', 'Anécdota'], ['question', 'Pregunta']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(k === kind), onclick: () => { author = f.author.value; kind = k; conFoco(app, () => draw(ev)); } }, l))),
  fields, h('label', { class: 'campo' }, 'Tu nombre', h('input', { name: 'author', value: author, required: true, maxlength: 40, autocomplete: 'name' })),
  h('button', { class: 'btn fuerte grande' }, 'Enviar'), letrita('Manda solo fotos que puedas compartir. '));
  show(cab(ev), h('p', { class: 'centro' }, 'Manda una foto, una anécdota o una pregunta. Puede acabar en la pantalla grande.'), f, logo(null, 'firma'));
}
try { const ev = await api(url); document.title = `${ev.title} · ${MARCA}`; vestir(document.documentElement, ev.look); ev.faltan = ev.peticiones.filter((p) => !hechas.includes(p.id)); pide(ev); } catch (e) { failPage(e.message); }
