import { act, api, app, failPage, h, lastPath, show, shrink } from './comun.js';
const url = `/api/aportar/${lastPath()}`;
app.className = 'estrecho';
let kind = 'photo', author = '';
try { author = localStorage.getItem('autor') || ''; } catch { /* navegación privada */ }

function draw(ev) {
  const preview = h('img', { alt: 'Tu foto', hidden: true });
  let photo = null;
  const opt = (i, ph) => h('input', { class: 'opt', maxlength: 80, placeholder: ph, 'aria-label': ph, required: i < 2 });
  const area = (label, ph, req) => h('label', { class: 'campo' }, label, h('textarea', { name: 'text', rows: 3, maxlength: 240, placeholder: ph, required: req }));
  const fields = {
    photo: () => [h('label', { class: 'btn' }, 'Elegir foto', h('input', { type: 'file', class: 'oculto', accept: 'image/jpeg,image/png,image/webp', onchange: act(async (e) => { if (e.target.files[0]) { photo = await shrink(e.target.files[0]); preview.src = photo; preview.hidden = false; } }) })), preview, area('Qué se ve (si quieres)', 'Verano de 2014, camping de Tarifa', false)],
    anecdote: () => [area('La anécdota', 'Aquella vez que…', true)],
    question: () => [area('La pregunta', '¿A qué hora llegó a su propia graduación?', true), h('div', { class: 'pila corta' }, opt(0, 'La respuesta buena'), opt(1, 'Una falsa'), opt(2, 'Otra falsa (opcional)'), opt(3, 'Otra más (opcional)'))],
  }[kind]();
  const f = h('form', { class: 'tarjeta pila', onsubmit: act(async () => {
    if (kind === 'photo' && !photo) throw new Error('Elige una foto');
    author = f.author.value;
    await api(url, { kind, author, text: f.text.value, photo, options: [...f.querySelectorAll('.opt')].map((x) => x.value) });
    try { localStorage.setItem('autor', author); } catch { /* da igual */ }
    show(h('section', { class: 'tarjeta pila' }, h('h1', {}, '¡Recibido!'), h('p', {}, 'Quien organiza lo revisará antes de que salga en pantalla.'), h('button', { class: 'btn fuerte', onclick: () => draw(ev) }, 'Mandar otra cosa')));
  }) },
  h('div', { class: 'pestanas', role: 'group', 'aria-label': 'Qué quieres mandar' }, [['photo', 'Foto'], ['anecdote', 'Anécdota'], ['question', 'Pregunta']].map(([k, l]) => h('button', { type: 'button', 'aria-current': k === kind ? 'true' : null, onclick: () => { author = f.author.value; kind = k; draw(ev); } }, l))),
  fields, h('label', { class: 'campo' }, 'Tu nombre', h('input', { name: 'author', value: author, required: true, maxlength: 40, autocomplete: 'name' })),
  h('button', { class: 'btn fuerte' }, 'Enviar'));
  show(h('p', { class: 'marca' }, 'Ronda'), h('h1', {}, ev.title), h('p', {}, 'Manda una foto, una anécdota o una pregunta para el concurso.'), f);
}
try { draw(await api(url)); } catch (e) { failPage(e.message); }
