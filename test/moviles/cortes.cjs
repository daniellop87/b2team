// Cortes de wifi en un navegador de verdad. Uso: node test/moviles/cortes.cjs
// Entre el móvil y el servidor hay una "red" que se puede ralentizar o dejar muda sin que nadie cierre la conexión.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const net = require('node:net'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pina-cortes-')), espera = (ms) => new Promise((r) => setTimeout(r, ms));
let fallos = 0;
const mira = (ok, t) => { if (!ok) fallos++; console.log(`${ok ? 'bien' : 'MAL '}  ${t}`); };

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '../../server/index.js')], { env: { ...process.env, PORT: '0', DATA_DIR: dir, INTRO_MS: '1500' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const puerto = await new Promise((r) => srv.stdout.on('data', (d) => { const m = /localhost:(\d+)/.exec(d); if (m) r(+m[1]); }));
  const red = { ida: 0, muda: false }, base = `http://localhost:${puerto}`;
  const proxy = net.createServer((a) => {
    const b = net.connect(puerto);
    for (const [de, a2] of [[a, b], [b, a]]) {
      de.on('data', (d) => { if (!red.muda) setTimeout(() => { if (!red.muda && a2.writable) a2.write(d); }, red.ida); });
      de.on('error', () => {}); de.on('close', () => { if (!red.muda) setTimeout(() => a2.end(), red.ida); });
    }
  });
  await new Promise((r) => proxy.listen(0, r));
  const movil = `http://localhost:${proxy.address().port}`, nav = await chromium.launch();
  try {
    const org = await nav.newContext({ baseURL: base }), api = async (u, data, method = data ? 'POST' : 'GET') => (await org.request.fetch(u, { method, data })).json();
    await api('/api/registro', { email: 'a@ejemplo.es', name: 'Ana', password: 'contrasena-larga', terms: true });
    const { id } = await api('/api/eventos', { kind: 'bar', title: 'Cortes' }), ev = await api(`/api/eventos/${id}`);
    const quiz = { type: 'quiz', text: '¿Dos y dos?', options: ['Tres', 'Cuatro'], correct: 1, time: 40 };
    await api(`/api/eventos/${id}`, { title: 'Cortes', rev: ev.rev, tab: 'x', config: { teams: [] }, items: [quiz, { type: 'pulsador', text: '¿Quién?', answer: 'Yo' }, { type: 'numero', text: '¿Metros?', answer: '100', time: 40 }, { type: 'bingo', text: 'Bingo', songs: Array.from({ length: 20 }, (_, i) => `Canción ${i} – Grupo`) }] }, 'PUT');
    const mando = await org.newPage(); await mando.goto(`/directo/${id}`);
    const entra = async (url, nombre) => { const p = await (await nav.newContext({ viewport: { width: 390, height: 800 } })).newPage(); p.on('pageerror', (e) => mira(false, `Error en la página: ${e.message}`)); await p.goto(`${url}/j/${ev.code}`); await p.fill('[name=name]', nombre); await p.click('text=Entrar a jugar'); await p.waitForSelector('text=Ya estás dentro'); return p; };
    const vega = await entra(movil, 'Vega'), leo = await entra(base, 'Leo');
    const repetidos = await vega.evaluate(() => { const v = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.pathname.startsWith('/js/')).map((u) => u.pathname); return v.filter((x, i) => v.indexOf(x) !== i); });
    mira(!repetidos.length, `Ningún módulo se descarga dos veces ${repetidos}`);

    // 1. La red se queda muda justo antes de contestar: la respuesta llega sola al volver.
    await mando.click('.principal, .grande >> nth=0');
    await vega.waitForSelector('.respuestas button'); await leo.waitForSelector('.respuestas button');
    red.muda = true; await vega.click('.respuestas button >> nth=1');
    mira(await vega.locator('.respuestas .elegida').count() === 1, 'La respuesta se ve marcada al momento, aunque no haya red');
    await vega.waitForSelector('.sinred:not([hidden])', { timeout: 15000 });
    mira(true, `Se avisa de que no hay conexión: «${await vega.textContent('.sinred')}»`);
    red.muda = false;
    await vega.waitForSelector('.sinred', { state: 'hidden', timeout: 15000 });
    await leo.click('.respuestas button >> nth=0');
    await vega.waitForSelector('.paso.reveal', { timeout: 15000 });
    mira(/^\+\d/.test(await vega.textContent('.enorme')), `La respuesta dada durante el corte cuenta: ${await vega.textContent('.enorme')}`);

    // 2. Con 400 ms de red, el pulsador se abre a la vez que en el móvil rápido y manda quien pulsa antes.
    red.ida = 200; await espera(9000);
    const sig = mando.locator('button', { hasText: /^Siguiente/ }).first(); await sig.click();
    const abre = (p) => p.waitForSelector('.gordo', { timeout: 15000 }).then(() => Date.now()), [tv, tl] = await Promise.all([abre(vega), abre(leo)]);
    mira(Math.abs(tv - tl) < 120, `El pulsador se abre casi a la vez en los dos móviles (${Math.abs(tv - tl)} ms)`);
    await espera(600);
    await vega.evaluate(() => document.querySelector('.gordo').click()); await espera(60); await leo.evaluate(() => document.querySelector('.gordo').click());
    await vega.waitForSelector('.gordo.turno', { timeout: 5000 }).catch(() => {});
    mira(await vega.locator('.gordo.turno').count() === 1, `Vega pulsó antes con mala red y tiene el turno: «${(await vega.textContent('.paso [role=status]')).trim()}»`);
    mira(/puesto 2/.test(await leo.textContent('.paso [role=status]')), 'Leo, con buena red, va segundo');
    await mando.click('text=¡Correcto!'); await vega.waitForSelector('text=¡Bien dicho!');

    // El toque del pulsador no se pierde aunque la pantalla se actualice con el dedo encima.
    const marca = await leo.evaluate(() => new Promise((r) => { const app = document.getElementById('app'); let n = 0; const o = new MutationObserver(() => { n++; }); o.observe(app, { childList: true }); setTimeout(() => { o.disconnect(); r(n); }, 300); }));
    mira(marca === 0, 'El móvil no se redibuja sin motivo');

    // 3. Una cifra mal escrita no deja el móvil bloqueado.
    red.ida = 0; await sig.click(); await vega.waitForSelector('.libre input');
    await vega.fill('.libre input', '1,2,3.4.5'); await vega.click('.libre .grande'); await espera(700);
    mira(await vega.locator('.libre input').inputValue() === '1,2,3.4.5', 'Una cifra mal escrita se avisa y no se borra'); { await vega.fill('.libre input', '1.234,5'); await vega.click('.libre .grande'); }
    await vega.waitForSelector('text=Respuesta enviada'); await espera(400);
    mira(/1\.?234,5/.test(await vega.textContent('.cita')), `La cifra llega bien: ${await vega.textContent('.cita')}`);

    // 4. Cantar bingo justo cuando se corta la red: se envía solo al volver.
    await mando.click('text=Cerrar respuestas'); await sig.click(); await vega.waitForSelector('.carton button', { timeout: 15000 });
    await vega.click('.carton button >> nth=0'); red.muda = true;
    await vega.click('text=¡Línea o bingo!');
    mira(await vega.locator('text=Cantando…').count() === 1, 'Al cantar sin red se ve «Cantando…»');
    await vega.waitForSelector('.sinred:not([hidden])', { timeout: 15000 }); red.muda = false;
    await vega.waitForSelector('text=todavía no ha sonado', { timeout: 15000 });
    mira(await vega.locator('text=¡Línea o bingo!').count() === 1 && await vega.locator('.carton [aria-pressed=true]').count() === 1, 'El servidor contesta al volver, y el cartón sigue marcado');
  } catch (e) { mira(false, e.message.split('\n').slice(0, 4).join(' ')); }
  await nav.close(); proxy.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(fallos ? `${fallos} FALLOS` : 'Todo bien'); process.exit(fallos ? 1 : 0);
})();
