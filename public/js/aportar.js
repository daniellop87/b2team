import { MARCA } from './catalogo.js';
import { act, api, app, conFoco, failPage, h, lastPath, show, shrink, vestir } from './comun.js';
import { logo } from './marca.js';
const url = `/api/aportar/${lastPath()}`;
app.className = 'movil aportar';
let kind = 'photo', author = '';
try { author = localStorage.getItem('autor') || ''; } catch { /* navegación privada */ }
const cab = (ev) => h('div', { class: 'portadilla' }, ev.look.logo && h('img', { src: `/media/${ev.look.logo}`, alt: '' }), h('h1', {}, ev.title));

function draw(ev) {
  const preview = h('img', { alt: 'Tu foto', hidden: true, class: 'previa' });
  let photo = null;
  const opt = (i, ph) => h('input', { class: 'opt', maxlength: 80, placeholder: ph, 'aria-label': ph, required: i < 2 });
  const area = (label, ph, req) => h('label', { class: 'campo' }, label, h('textarea', { name: 'text', rows: 3, maxlength: 240, placeholder: ph, required: req }));
  const fields = {
    photo: () => [h('label', { class: 'btn' }, 'Elegir foto', h('input', { type: 'file', class: 'oculto', accept: 'image/jpeg,image/png,image/webp', onchange: act(async (e) => { if (e.target.files[0]) { photo = await shrink(e.target.files[0]); preview.src = photo; preview.hidden = false; } }) })), preview, area('Qué se ve (si quieres)', 'Verano de 2014, camping de Tarifa', false)],
    anecdote: () => [area('La anécdota', 'Aquella vez que…', true)],
    question: () => [area('La pregunta', '¿A qué hora llegó a su propia graduación?', true), h('div', { class: 'pila' }, opt(0, 'La respuesta buena'), opt(1, 'Una falsa'), opt(2, 'Otra falsa (opcional)'), opt(3, 'Otra más (opcional)'))],
  }[kind]();
  const f = h('form', { class: 'pila', onsubmit: act(async () => {
    if (kind === 'photo' && !photo) throw new Error('Elige una foto');
    author = f.author.value;
    await api(url, { kind, author, text: f.text.value, photo, options: [...f.querySelectorAll('.opt')].map((x) => x.value) });
    try { localStorage.setItem('autor', author); } catch { /* da igual */ }
    show(cab(ev), h('section', { class: 'pila centro' }, h('h2', {}, '¡Recibido, gracias!'), h('p', {}, 'Quien organiza lo revisará antes de que salga en pantalla.'), h('button', { class: 'btn fuerte grande', onclick: () => draw(ev) }, 'Mandar otra cosa')), logo(null, 'firma'));
  }) },
  h('div', { class: 'conmuta', role: 'group', 'aria-label': 'Qué quieres mandar' }, [['photo', 'Foto'], ['anecdote', 'Anécdota'], ['question', 'Pregunta']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(k === kind), onclick: () => { author = f.author.value; kind = k; conFoco(app, () => draw(ev)); } }, l))),
  fields, h('label', { class: 'campo' }, 'Tu nombre', h('input', { name: 'author', value: author, required: true, maxlength: 40, autocomplete: 'name' })),
  h('button', { class: 'btn fuerte grande' }, 'Enviar'), h('p', { class: 'letrapequena' }, 'Manda solo fotos que puedas compartir. ', h('a', { href: '/legal/privacidad', target: '_blank' }, 'Qué hacemos con lo que envías')));
  show(cab(ev), h('p', { class: 'centro' }, 'Manda una foto, una anécdota o una pregunta. Puede acabar en la pantalla grande.'), f, logo(null, 'firma'));
}
try { const ev = await api(url); document.title = `${ev.title} · ${MARCA}`; vestir(document.documentElement, ev.look); draw(ev); } catch (e) { failPage(e.message); }
