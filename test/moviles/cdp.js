// Mando mínimo de un navegador por el protocolo de depuración de Chrome. Sirve igual con un Chrome de 2018 que con la
// aplicación de Android, donde Playwright ya no llega.
import WebSocket from 'ws';

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export async function pagina(base, filtro = () => true, intentos = 60) {
  let sordas = 0;
  for (let i = 0; i < intentos; i++) {
    const l = await fetch(`${base}/json`).then((r) => r.json()).catch(() => []), t = l.find((x) => x.type === 'page' && filtro(x));
    // Un aparato recién encendido puede no contestar a la primera conexión: la página cambia de proceso mientras carga.
    if (t) try { return await abre(`${base.replace('http', 'ws')}/devtools/page/${t.id}`); } catch (e) { if (++sordas === 4) throw e; console.log(`${e.message}. Se conecta otra vez.`); }
    await espera(500);
  }
  throw new Error('No aparece ninguna página');
}
async function abre(url) {
  const ws = new WebSocket(url, { perMessageDeflate: false }), espero = new Map(), errores = [];
  let n = 0;
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.id) { const p = espero.get(m.id); espero.delete(m.id); if (m.error) p?.mal(new Error(m.error.message)); else p?.ok(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  });
  await new Promise((ok, mal) => { ws.on('open', ok); ws.on('error', mal); });
  const manda = (method, params = {}) => new Promise((ok, mal) => { espero.set(++n, { ok, mal }); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(() => mal(new Error(`${method}: sin respuesta`)), 15000).unref(); });
  try { await manda('Runtime.enable'); await manda('Page.enable'); } catch (e) { ws.terminate(); throw e; }
  const p = {
    errores, manda,
    async ev(fn, ...a) {
      const r = await manda('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    va: (u) => manda('Page.navigate', { url: u }),
    async hasta(sel, ms = 25000) {
      for (const fin = Date.now() + ms; Date.now() < fin; await espera(150)) if (await p.ev((s) => Boolean(document.querySelector(s)), sel).catch(() => false)) return;
      throw new Error(`No aparece ${sel}. En pantalla: ${await p.ev(() => `${location.href} ${document.body.innerText.slice(0, 300)}`).catch((e) => e.message)}. Errores: ${errores.join(' | ')}`);
    },
    toca: (sel, i = 0) => p.ev((s, k) => { const e = document.querySelectorAll(s)[k]; if (!e) throw new Error(`Falta ${s}`); e.click(); }, sel, i),
    escribe: (sel, v) => p.ev((s, x) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v),
    async foto() { return Buffer.from((await manda('Page.captureScreenshot', { format: 'png' })).data, 'base64'); },
    desborda: () => p.ev(() => document.documentElement.scrollWidth - innerWidth),
    cierra: () => ws.close(),
  };
  return p;
}
