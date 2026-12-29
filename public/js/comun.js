import { TEMAS, variables } from './catalogo.js';
import { num, plural } from './texto.js';

export { num, plural };

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(4).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
export const app = document.getElementById('app');
export const show = (...kids) => app.replaceChildren(...kids.flat(4).filter(Boolean));
export const lastPath = () => decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');
export const LETTERS = ['A', 'B', 'C', 'D', 'E'];
// Redibuja sin que quien usa el teclado pierda el sitio: devuelve el foco al mismo control, aunque sea un nodo nuevo.
export function conFoco(root, draw, respaldo) {
  const a = document.activeElement;
  if (!root.contains(a) || a === root) return draw();
  const id = (e) => e.dataset.foco || `${e.tagName}|${e.type || ''}|${e.name || ''}|${e.getAttribute('aria-label') || (e.tagName === 'INPUT' ? e.value : e.textContent)}`;
  const iguales = (k) => [...root.querySelectorAll('button, input, select, textarea, a, summary')].filter((e) => id(e) === k);
  const k = id(a), n = iguales(k).indexOf(a);
  draw();
  if (document.activeElement !== document.body) return;
  let t = iguales(k)[n] || iguales(k)[0];
  if (t?.disabled) t = t.parentNode.querySelector('button:not(:disabled)');
  (t || (respaldo && root.querySelector(respaldo)))?.focus({ preventScroll: true });
}
export const euros = (c) => `${(c / 100).toLocaleString('es-ES')} €`;

// Viste un elemento con el tema del evento.
export function vestir(el, look) {
  for (const [k, v] of Object.entries(variables(look))) el.style.setProperty(k, v);
  el.dataset.letra = (TEMAS[look?.theme] || TEMAS.pina).letra;
  // La franja de la hora del móvil toma el color del evento.
  if (el === document.documentElement) document.querySelector('meta[name=theme-color]')?.setAttribute('content', el.style.getPropertyValue('--fondo').trim());
  return el;
}

export async function api(url, body, method = body ? 'POST' : 'GET') {
  let r;
  try { r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
  catch { throw new Error('No hay conexión. Comprueba el wifi o los datos.'); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !location.pathname.startsWith('/entrar')) { location.href = `/entrar?volver=${encodeURIComponent(location.pathname)}`; return new Promise(() => {}); }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Algo ha fallado. Prueba otra vez.'), { status: r.status });
  return data;
}
let toastTimer;
export function toast(text) {
  document.querySelector('.aviso')?.remove();
  document.body.append(h('div', { class: 'aviso', role: 'status' }, text));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => document.querySelector('.aviso')?.remove(), 4000);
}
// Envuelve una acción: bloquea el botón mientras dura y enseña el error si lo hay.
export const act = (fn) => async (e) => {
  e?.preventDefault?.();
  const b = e?.submitter || e?.currentTarget, isBtn = b?.tagName === 'BUTTON';
  if (isBtn) b.disabled = true;
  try { await fn(e); } catch (err) { toast(err.message); } finally { if (isBtn) b.disabled = false; }
};
// Pregunta antes de algo que no se puede deshacer. Devuelve true o false.
export function confirmar(title, text, ok = 'Sí, borrar') {
  return new Promise((done) => {
    const d = h('dialog', { class: 'dialogo', onclose: () => { d.remove(); done(d.returnValue === 'si'); } }, h('form', { method: 'dialog' }, h('h2', {}, title), text && h('p', {}, text),
      h('div', { class: 'fila' }, h('button', { class: 'btn', value: 'no' }, 'Cancelar'), h('button', { class: 'btn fuerte', value: 'si' }, ok))));
    document.body.append(d); d.showModal();
  });
}
export const failPage = (msg, href = '/', label = 'Ir al inicio') => show(h('section', { class: 'mensaje' }, h('h1', {}, msg), h('a', { class: 'btn fuerte', href }, label)));

const leeImagen = async (file) => {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* sin soporte, o formato que solo entiende <img> */ }
  const img = new Image(), url = URL.createObjectURL(file);
  try { await new Promise((ok, mal) => { img.onload = ok; img.onerror = mal; img.src = url; }); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
};
// Reduce la foto antes de subirla. De paso elimina los metadatos (ubicación incluida).
export async function shrink(file, { max = 1600, png = false } = {}) {
  const bmp = await leeImagen(file).catch(() => { throw new Error('No hemos podido leer esa imagen. Usa JPG, PNG o WebP.'); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const g = c.getContext('2d');
  if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85);
}

// ---------- tiempo real ----------
export let clock = 0; // diferencia entre el reloj del servidor y el de este aparato
export function connect(hello, { state, gone, other, alAbrir }) {
  let ws, tries = 0, over = false, timer, last, pending = false;
  const offline = h('div', { class: 'sinred', role: 'status', hidden: true }, 'Sin conexión. Reconectando…');
  document.body.append(offline);
  const open = () => {
    clearTimeout(timer);
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', ...hello })); alAbrir?.((m) => ws.send(JSON.stringify(m))); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'state') {
        tries = 0; offline.hidden = true; clock = m.now - Date.now();
        // Al reconectar llega lo mismo: si no ha cambiado no se redibuja, y no se pierde lo que se estaba escribiendo.
        const s = JSON.stringify(m.s);
        if (s !== last) { last = s; state(m.s); }
        if (m.s.phase !== 'open' || m.s.me?.answer !== undefined || m.s.me?.buzz >= 0) pending = false;
      } else if (m.t === 'gone') { over = true; ws.close(); offline.remove(); gone(); }
      else if (m.t === 'toast') toast(m.text);
      else other?.(m);
    };
    ws.onclose = () => {
      if (over) return;
      // Una respuesta enviada justo al cortarse puede no haber llegado: se redibuja con lo que diga el servidor.
      if (pending) { last = undefined; pending = false; }
      offline.hidden = false;
      timer = setTimeout(open, Math.min(5000, 400 * 2 ** tries++) + Math.random() * 400);
    };
  };
  open();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !over && ws.readyState > 1) open(); });
  return (m) => { if (ws.readyState === 1) { ws.send(JSON.stringify(m)); if (m.t === 'answer' || m.t === 'buzz') pending = true; return true; } toast('Sin conexión. Espera un momento.'); return false; };
}
export function keepAwake() {
  const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
  ask(); document.addEventListener('visibilitychange', ask);
}

// Rombo que se vacía: el tiempo de cada prueba. Con "frozen" se queda quieto (vistas previas).
export function rombo({ deadline, total, frozen, onTick }) {
  // La cifra va dos veces: una para el fondo y otra, recortada, para la parte llena. Así contrasta siempre.
  const fill = h('i'), n = h('b'), lleno = h('b', { class: 'lleno', 'aria-hidden': 'true' }), el = h('div', { class: 'rombo', role: 'timer', 'aria-label': 'Tiempo' }, h('span', {}, fill), n, lleno);
  const nivel = (vacio) => { fill.style.transform = `translateY(${vacio}%)`; lleno.style.clipPath = `inset(${vacio}% 0 0 0)`; };
  if (frozen !== undefined) { n.textContent = lleno.textContent = frozen; nivel(100 - frozen / total * 100); return el; }
  let last, started = false;
  const tick = () => {
    if (started && !el.isConnected) return;
    const left = Math.max(0, deadline - Date.now() - clock), s = Math.ceil(left / 1000);
    nivel(100 - Math.min(100, left / total / 10));
    if (s !== last) { n.textContent = lleno.textContent = s; el.classList.toggle('apura', s <= 5); if (last !== undefined) onTick?.(s); last = s; }
    if (left > 0) requestAnimationFrame(tick);
  };
  tick();
  requestAnimationFrame(() => { started = true; });
  return el;
}

// En las aplicaciones no hay pestañas: los textos legales se leen encima, sin perder lo que se estaba escribiendo.
if (/HazPinaApp\//.test(navigator.userAgent) && !location.pathname.startsWith('/legal/')) addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="/legal/"]');
  if (!a) return;
  e.preventDefault();
  act(async () => {
    const r = await fetch(a.getAttribute('href')), doc = new DOMParser().parseFromString(await r.text(), 'text/html'), texto = doc.querySelector('main');
    if (!r.ok || !texto) throw new Error('No se ha podido abrir. Comprueba la conexión.');
    texto.querySelectorAll('nav').forEach((x) => x.remove()); texto.firstElementChild.remove();
    document.querySelector('.lectura')?.close('');
    const d = h('dialog', { class: 'dialogo lectura' }, [...texto.childNodes], h('button', { type: 'button', class: 'btn fuerte', onclick: () => d.close('') }, 'Cerrar'));
    d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); d.scrollTop = 0;
  })();
});
