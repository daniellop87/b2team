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
export const euros = (c) => `${(c / 100).toLocaleString('es-ES', { minimumFractionDigits: c % 100 ? 2 : 0 })} €`;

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
  if (r.status === 401 && !location.pathname.startsWith('/entrar')) { location.href = `/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`; return new Promise(() => {}); }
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
// Órdenes del mando que se pueden repetir al volver la conexión: llevan el número de paso y el servidor ignora las atrasadas.
const REPETIBLES = ['start', 'next', 'go', 'reveal', 'draw', 'song', 'right', 'wrong'];
const LATIDO = 4000;
export function connect(hello, { state, gone, other, alAbrir }) {
  let ws, tries = 0, over = false, timer, last, crudo, repite = false, adelanto, pregunta = 0, mudos = 0, abriendo = 0;
  let pend = null; // lo último enviado que el servidor aún no ha confirmado
  let muestras = [], visto = { k: '', t: 0 };
  const offline = h('div', { class: 'sinred', role: 'status', hidden: true });
  document.body.append(offline);
  const manda = (m) => ws.send(JSON.stringify(m));
  const abierta = () => ws?.readyState === 1;
  // ¿Sigue teniendo sentido lo que quedó sin confirmar?
  const vale = (s) => {
    if (pend.t === 'cmd') return s.seq === pend.seq && Date.now() - pend.hora < 10000;
    // La misma prueba puede volver a jugarse: lo pulsado en la vuelta anterior ya no vale.
    if (s.phase !== 'open' || s.item?.id !== pend.item || s.vuelta !== pend.vuelta) return false;
    return pend.t === 'claim' ? true : pend.t === 'answer' ? s.me.answer === undefined : !(s.me.buzz >= 0) && !s.me.out;
  };
  function pinta() {
    // El móvil enseña lo que se acaba de tocar sin esperar a que conteste el servidor.
    const s = pend?.t === 'answer' ? { ...crudo, me: { ...crudo.me, answer: pend.value } } : pend?.t === 'buzz' ? { ...crudo, me: { ...crudo.me, pulsado: true } } : pend?.t === 'claim' ? { ...crudo, me: { ...crudo.me, cantando: true } } : crudo;
    // Al reconectar llega lo mismo: si no ha cambiado no se redibuja, y no se pierde lo que se estaba escribiendo.
    // En el móvil, el número de paso y la hora de cierre del pulsador no se ven: redibujar por ellos se comería un toque.
    const t = JSON.stringify(hello.role === 'player' ? { ...s, seq: 0, intro: 0, deadline: s.item?.time || s.phase === 'ready' ? s.deadline : 0 } : s);
    if (t !== last) { last = t; state(s); }
    const k = s.phase === 'open' ? `${s.item?.id}|${s.deadline}` : '';
    if (k !== visto.k) visto = { k, t: performance.now() };
    // El pulsador se abre a su hora también con mala red, sin esperar al aviso.
    clearTimeout(adelanto);
    if (hello.role === 'player' && s.phase === 'ready' && s.item?.type === 'pulsador') adelanto = setTimeout(() => {
      if (crudo.phase !== 'ready') return;
      crudo = { ...crudo, phase: 'open', deadline: null }; repite = true; pinta();
    }, Math.max(0, s.deadline - Date.now() - clock));
  }
  function llega(e) {
    const m = JSON.parse(e.data);
    if (m.t === 'p') {
      pregunta = mudos = 0;
      // La diferencia de relojes sale de la muestra más rápida, que es la menos deformada por la red.
      const red = Date.now() - m.c;
      muestras = [...muestras, { red, dif: m.now + red / 2 - Date.now() }].slice(-10);
      clock = muestras.reduce((a, b) => (b.red < a.red ? b : a)).dif;
    } else if (m.t === 'state') {
      tries = 0; offline.hidden = true;
      if (!muestras.length) clock = m.now - Date.now();
      crudo = m.s;
      if (pend && !vale(crudo)) pend = null;
      if (pend && repite) manda(pend);
      if (crudo.phase !== 'ready') repite = false;
      pinta();
    } else if (m.t === 'gone') { over = true; clearTimeout(adelanto); ws.close(); offline.remove(); gone(); }
    else if (m.t === 'toast') { if (pend?.t === (m.de || 'answer')) { pend = null; pinta(); } if (m.text) toast(m.text); }
    else other?.(m);
  }
  const late = () => { if (!pregunta) pregunta = Date.now(); manda({ t: 'p', c: Date.now() }); };
  function cae(e) {
    if (over) return;
    if (e?.code === 4009) { over = true; offline.textContent = hello.role === 'screen' ? 'Hay demasiadas pantallas abiertas. Entra con tu cuenta en este aparato y recarga.' : 'Lo has abierto en otra ventana. Recarga para seguir en esta.'; offline.hidden = false; return; }
    clearTimeout(timer);
    offline.textContent = pend ? 'Sin conexión. Lo que has pulsado se enviará en cuanto vuelva.' : 'Sin conexión. Reconectando…';
    offline.hidden = false;
    timer = setTimeout(open, Math.min(5000, 400 * 2 ** tries++) + Math.random() * 400);
  }
  // Una conexión que no contesta puede tardar minutos en darse por cerrada: se suelta y se abre otra.
  function corta() { const w = ws; w.onopen = w.onmessage = w.onclose = null; w.close(); cae(); }
  function open() {
    clearTimeout(timer);
    abriendo = Date.now(); pregunta = mudos = 0; muestras = [];
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { repite = true; manda({ t: 'hello', ...hello }); alAbrir?.(manda); const w = ws; [50, 400, 900].forEach((ms) => setTimeout(() => { if (w === ws && abierta()) late(); }, ms)); };
    ws.onmessage = llega;
    ws.onclose = cae;
  }
  open();
  // Dos avisos seguidos sin respuesta. Contar segundos fallaría si es el propio móvil el que ha estado parado.
  setInterval(() => {
    if (over) return;
    if (abierta()) { if (pregunta && ++mudos >= 2) corta(); else late(); } else if (ws.readyState === 0 && Date.now() - abriendo > 10000) corta();
  }, LATIDO);
  const vuelve = () => {
    if (document.hidden || over) return;
    if (ws.readyState > 1) return open();
    // Tras tener el móvil bloqueado, la conexión puede parecer viva y no estarlo.
    if (abierta()) { const w = ws; pregunta = 0; late(); setTimeout(() => { if (w === ws && pregunta && abierta()) corta(); }, 2500); }
  };
  document.addEventListener('visibilitychange', vuelve);
  addEventListener('online', vuelve);
  return (m) => {
    const guarda = ['answer', 'buzz', 'claim'].includes(m.t) || (m.t === 'cmd' && REPETIBLES.includes(m.a));
    if (m.t === 'answer') m = { ...m, ms: Math.round(performance.now() - visto.t) };
    if (guarda && m.t !== 'cmd') m = { ...m, item: crudo.item.id, vuelta: crudo.vuelta };
    if (guarda) { m = { ...m, at: Math.round(Date.now() + clock) }; pend = { ...m, hora: Date.now() }; }
    const va = abierta();
    if (va) manda(m); else toast(guarda ? 'Sin conexión. Se enviará en cuanto vuelva.' : 'Sin conexión. Espera un momento.');
    if (guarda && m.t !== 'cmd') pinta();
    return va || guarda;
  };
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
