// Se carga antes que nada y tiene que entenderlo cualquier navegador: solo sintaxis antigua.
(function () {
  var w = window, d = document, E = Element.prototype, app = w.PinaApp;
  if (!w.globalThis) w.globalThis = w;
  if (!('noModule' in d.createElement('script'))) {
    d.addEventListener('DOMContentLoaded', function () { d.body.innerHTML = '<p style="font:20px sans-serif;padding:30px">Este navegador es muy antiguo. Actualiza Chrome (o «Android System WebView» en Play Store) o el sistema de tu iPhone y vuelve a entrar.</p>'; });
    return;
  }
  // ---------- lo que falta en navegadores antiguos ----------
  function pon(o, k, f) { if (!o[k]) Object.defineProperty(o, k, { value: f, writable: true, configurable: true }); }
  function at(i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; }
  function cambia() { while (this.firstChild) this.removeChild(this.firstChild); this.append.apply(this, arguments); }
  pon(Array.prototype, 'at', at); pon(String.prototype, 'at', at);
  pon(E, 'replaceChildren', cambia); pon(DocumentFragment.prototype, 'replaceChildren', cambia);
  pon(Object, 'hasOwn', function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); });
  pon(Object, 'fromEntries', function (it) { var o = {}; Array.from(it).forEach(function (x) { o[x[0]] = x[1]; }); return o; });
  pon(Array.prototype, 'flat', function (n) { n = n === undefined ? 1 : n; return this.reduce(function (r, x) { return r.concat(Array.isArray(x) && n > 0 ? x.flat(n - 1) : [x]); }, []); });
  pon(Array.prototype, 'flatMap', function (f) { return this.map(f).flat(); });
  if (!w.structuredClone) w.structuredClone = function (o) { return JSON.parse(JSON.stringify(o)); };
  if (!w.AudioContext && w.webkitAudioContext) w.AudioContext = w.webkitAudioContext;
  if (!w.HTMLDialogElement) dialogos();
  var sinCq = !(w.CSS && CSS.supports('width', '1cqw')), sinAr = !(w.CSS && CSS.supports('aspect-ratio', '1'));
  if (sinCq || sinAr) medidas();
  if (!Promise.allSettled) d.documentElement.classList.add('letra-sistema'); // Chrome 75 y anteriores miden mal la letra variable
  // Chrome anterior al 84 e iOS anterior al 14.5 no separan las cajas flexibles: css/base.css lo suple con márgenes.
  d.addEventListener('DOMContentLoaded', function () {
    var c = d.createElement('div'); c.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    c.appendChild(d.createElement('i')); c.appendChild(d.createElement('i')); d.body.appendChild(c);
    if (c.scrollHeight !== 1) d.documentElement.classList.add('viejo');
    c.remove();
  });

  function dialogos() {
    var P = HTMLElement.prototype;
    pon(P, 'showModal', function () {
      var t = this, fondo = d.createElement('div');
      fondo.className = 'velo'; t.parentNode.insertBefore(fondo, t); t.velo = fondo;
      t.setAttribute('open', ''); t.classList.add('casero');
      t.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && b.type === 'submit' && b.form && b.form.getAttribute('method') === 'dialog') { e.preventDefault(); t.close(b.value); } });
      t.esc = function (e) { if (e.code === 'Escape') t.close(''); }; d.addEventListener('keydown', t.esc);
      var f = t.querySelector('button, input, select, textarea'); if (f) f.focus();
    });
    pon(P, 'close', function (v) {
      if (this.tagName !== 'DIALOG' || !this.hasAttribute('open')) return;
      this.returnValue = v === undefined ? this.returnValue || '' : v; this.removeAttribute('open');
      if (this.velo) this.velo.remove(); d.removeEventListener('keydown', this.esc);
      this.dispatchEvent(new Event('close'));
    });
  }
  // La pantalla grande se dibuja en proporción a su hueco; sin unidades cqw se le da la medida a mano.
  function medidas() {
    function una(m) {
      if (sinAr && !m.classList.contains('entera')) m.style.height = m.clientWidth * 9 / 16 + 'px';
      if (sinCq && m.clientWidth) { m.style.setProperty('--cqw', m.clientWidth / 100 + 'px'); m.style.setProperty('--cqh', m.clientHeight / 100 + 'px'); }
    }
    w.pinaMide = function (r) { r = r || d; if (r.classList && r.classList.contains('marco')) una(r); [].forEach.call(r.querySelectorAll('.marco'), una); };
    new MutationObserver(function () { w.pinaMide(); }).observe(d.documentElement, { childList: true, subtree: true });
    w.addEventListener('resize', function () { w.pinaMide(); }); w.addEventListener('load', function () { w.pinaMide(); });
  }

  // ---------- dentro de las aplicaciones de Android y iPhone ----------
  if (app && app.di) voz();
  if (app && app.imprime) w.print = function () { app.imprime(); };
  // Android no da voz a las webs dentro de una aplicación: se usa la del teléfono con la misma forma que la del navegador.
  function voz() {
    var cola = {}, n = 0, oyentes = [];
    w.SpeechSynthesisUtterance = function (t) { this.text = t; this.rate = 1; this.volume = 1; };
    w.pinaVoz = function (que, id) {
      if (que === 'lista') { oyentes.forEach(function (f) { f(); }); return; }
      var u = cola[id], f; delete cola[id];
      f = u && (que === 'fin' ? u.onend : u.onerror); if (f) f();
    };
    Object.defineProperty(w, 'speechSynthesis', { configurable: true, value: {
      getVoices: function () { return app.hayVoz() ? [{ lang: 'es-ES', name: 'Voz del aparato' }] : []; },
      speak: function (u) { cola[++n] = u; app.di(String(u.text), String(n), u.rate, u.volume); },
      cancel: function () { cola = {}; app.calla(); },
      addEventListener: function (t, f) { oyentes.push(f); }
    } });
  }
  // ---------- instalable y con aviso propio cuando no hay conexión ----------
  if ('serviceWorker' in navigator && w.isSecureContext && !/HazPinaApp\//.test(navigator.userAgent)) w.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  w.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); w.pinaInstala = e; d.dispatchEvent(new Event('pina-instalable')); });
})();
