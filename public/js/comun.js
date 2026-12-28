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
  el.append(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
export const app = document.getElementById('app');
export const show = (...kids) => app.replaceChildren(...kids.flat(3).filter(Boolean));
export const lastPath = () => decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');
export const LETTERS = ['A', 'B', 'C', 'D'];
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const euros = (c) => `${(c / 100).toLocaleString('es-ES')} €`;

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
export const failPage = (msg, href = '/', label = 'Ir al inicio') => show(h('section', { class: 'mensaje' }, h('h1', {}, msg), h('a', { class: 'btn fuerte', href }, label)));

// Reduce la foto antes de subirla. De paso elimina los metadatos (ubicación incluida).
export async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('No hemos podido leer esa imagen. Usa JPG, PNG o WebP.'); });
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// ---------- tiempo real ----------
export let clock = 0; // diferencia entre el reloj del servidor y el de este aparato
export function connect(hello, { state, gone, toast: onToast }) {
  let ws, tries = 0, over = false, timer;
  const offline = h('div', { class: 'sinred', role: 'status', hidden: true }, 'Sin conexión. Reconectando…');
  document.body.append(offline);
  const open = () => {
    clearTimeout(timer);
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', ...hello }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'state') { tries = 0; offline.hidden = true; clock = m.now - Date.now(); state(m.s); }
      else if (m.t === 'gone') { over = true; ws.close(); offline.remove(); gone(); }
      else if (m.t === 'toast') (onToast || toast)(m.text);
    };
    ws.onclose = () => { if (over) return; offline.hidden = false; timer = setTimeout(open, Math.min(5000, 400 * 2 ** tries++) + Math.random() * 400); };
  };
  open();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !over && ws.readyState > 1) open(); });
  return (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); else toast('Sin conexión. Espera un momento.'); };
}
export function keepAwake() {
  const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
  ask(); document.addEventListener('visibilitychange', ask);
}

export function glass(deadline, total, size, onTick) {
  const fill = h('i'), num = h('b'), el = h('div', { class: 'vaso', role: 'timer', 'aria-label': 'Tiempo', vars: { '--a': size } }, fill, num);
  let last;
  const tick = () => {
    const left = Math.max(0, deadline - Date.now() - clock), s = Math.ceil(left / 1000);
    fill.style.transform = `translateY(${100 - Math.min(100, left / total / 10)}%)`;
    if (s !== last) { num.textContent = s; if (last !== undefined) onTick?.(s); last = s; }
    if (left > 0 && (el.isConnected || last === s)) requestAnimationFrame(() => { if (el.isConnected) tick(); });
  };
  tick();
  requestAnimationFrame(tick);
  return el;
}
const hue = (name) => [...name].reduce((a, c) => a + c.codePointAt(0), 0) % 4;
export const coaster = (name, size) => h('span', { class: `posavasos t${hue(name)}`, 'aria-hidden': 'true', vars: size ? { '--t': size } : {} }, [...name][0]?.toUpperCase() || '?');
