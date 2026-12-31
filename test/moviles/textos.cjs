// Repasa que todos los textos se lean: ni cortados, ni montados, ni fuera de la pantalla, ni diminutos.
//   node test/moviles/textos.cjs <web> <carpeta> <tema,tema> [webkit]
const { chromium, webkit } = require('playwright'), fs = require('fs'), WebSocket = require('ws');
const [web, dir, temas, motor] = process.argv.slice(2);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(dir, { recursive: true });

function repaso(min) {
  const W = innerWidth, H = innerHeight, tele = document.querySelector('.tele'), fijo = tele && !document.querySelector('header'), malos = [], cajas = [];
  const paseo = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = paseo.nextNode());) {
    const t = n.data.trim(), e = n.parentElement;
    if (!t || e.closest('script, noscript, [aria-hidden=true], .marco:not(.entera), svg, option, datalist, textarea, .salta, .miel, .solo-lector, .completa') || e.closest('details:not([open])') && !e.closest('summary')) continue;
    const c = getComputedStyle(e); if (c.visibility === 'hidden' || +c.opacity === 0) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const rs = [...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1); if (!rs.length) continue;
    const dice = (que) => malos.push(`${que}: «${t.slice(0, 45)}» (${e.tagName.toLowerCase()}.${e.className || e.parentElement.className})`);
    if (parseFloat(c.fontSize) < min) dice(`pequeño ${parseFloat(c.fontSize).toFixed(1)}px`);
    let clip = null, desliza = false;
    for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/auto|scroll/.test(s.overflowX + s.overflowY)) desliza = true; if (!clip && /hidden|clip/.test(s.overflowX + s.overflowY)) clip = a; }
    const notas = e.closest('.notas'); if (notas && rs[0].left >= notas.getBoundingClientRect().right - 1) continue; // está en la página siguiente
    if (desliza) continue;
    for (const x of rs) {
      if (x.right > W + 1.5 || x.left < -1.5) { dice(`fuera por los lados ${Math.round(x.left)}..${Math.round(x.right)}`); break; }
      if (fijo && (x.bottom - x.height * .2 > H || x.top + x.height * .2 < 0)) { dice(`fuera por arriba o abajo ${Math.round(x.top)}..${Math.round(x.bottom)}`); break; }
      if (clip) { const k = clip.getBoundingClientRect(); if (x.right > k.right + 2 || x.left < k.left - 2 || x.bottom - x.height * .22 > k.bottom || x.top + x.height * .22 < k.top) { dice(`cortado por ${clip.className || clip.tagName}`); break; } }
      if (getComputedStyle(e).position !== 'fixed' && !e.closest('.aviso, .barra, [class*=react]')) cajas.push({ x, e, t });
    }
  }
  const visto = new Set();
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
    const a = cajas[i], b = cajas[j]; if (a.e === b.e || visto.has(a.t + b.t)) continue;
    const ox = Math.min(a.x.right, b.x.right) - Math.max(a.x.left, b.x.left), k = .2, oy = Math.min(a.x.bottom - a.x.height * k, b.x.bottom - b.x.height * k) - Math.max(a.x.top + a.x.height * k, b.x.top + b.x.height * k);
    if (ox > 3 && oy > 2) { visto.add(a.t + b.t); malos.push(`montado: «${a.t.slice(0, 30)}» con «${b.t.slice(0, 30)}»`); }
  }
  return malos;
}
const L = 'Extraordinariamente', items = [
  { type: 'quiz', text: '¿En qué año se inauguró el restaurante más antiguo del mundo que todavía sigue abierto en el centro de Madrid según el libro Guinness?', options: ['En mil setecientos veinticinco, en la calle de Cuchilleros', 'Mil ochocientos treinta y nueve', 'Internacionalización', 'En mil novecientos dieciocho, justo después de acabar la guerra mundial'], correct: 0, time: 60, double: true },
  { type: 'numero', text: '¿Cuántos escalones hay que subir para llegar al último piso de la Torre Eiffel?', answer: 1234567, unit: 'escalones', time: 60 },
  { type: 'orden', text: 'Ordena estos inventos del más antiguo al más moderno', options: ['La imprenta de tipos móviles de Gutenberg en Maguncia', 'El teléfono', 'La electroencefalografía', 'El primer satélite artificial de comunicaciones'], time: 60 },
  { type: 'pulsador', text: '¿Qué actor protagonizó la película más taquillera del año dos mil nueve?', answer: 'Sam Worthington, que hacía de Jake Sully en Avatar' },
  { type: 'poll', text: '¿Qué canción ponemos para abrir el baile esta noche?', options: ['Paquito el Chocolatero', 'La Macarena', 'Bohemian Rhapsody en versión completa', 'Ninguna'], time: 60 },
  { type: 'union', text: 'Sin hablar: ¿dónde nos esperamos si nos perdemos a la salida del concierto?', options: ['En la puerta principal, debajo del reloj grande', 'Restauranteextraordinario', 'En la barra', 'Donde lo dejamos la última vez que nos perdimos'], time: 60 },
  { type: 'nube', text: 'Define a los novios en una sola palabra', time: 60 },
  { type: 'text', text: '¿Qué consejo le darías a la pareja para los próximos cincuenta años?', time: 60 },
  { type: 'slide', text: 'Pausa de diez minutos. La barra sigue abierta y los canapés salen ahora mismo.' },
  { type: 'bingo', text: 'Bingo musical', songs: Array.from({ length: 16 }, (_, i) => ['Bohemian Rhapsody, de Queen', 'Caminando por la vida', 'Supercalifragilística', 'Sevilla tiene un color especial'][i % 4] + ' ' + (i + 1)) },
  { type: 'bingo', modo: 'numeros', text: 'Bingo' },
  { type: 'bingo', modo: 'palabras', text: 'Bingo de la oficina', songs: Array.from({ length: 16 }, (_, i) => ['¿Quién ha dejado la taza en el fregadero de la cocina?', 'Internacionalización', 'Para ayer', 'Lo hablamos con un café'][i % 4] + ' ' + (i + 1)) }];
const nombres = ['María del Carmen', 'Íñigo', 'Maximiliano José', 'Wenceslao Müller', 'Ana'];

(async () => {
  const b = await (motor === 'webkit' ? webkit : chromium).launch(), total = []; let vistas = 0;
  await Promise.all(temas.split(',').map(async (tema) => {
    let cookie = '';
    const api = async (method, u, body) => { const r = await fetch(web + u, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) }); cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie; const d = await r.json(); if (!r.ok) throw new Error(`${u} ${d.error}`); return d; };
    await api('POST', '/api/registro', { email: `t${tema}${Date.now()}@ejemplo.es`, name: 'Prueba', password: 'contraseña1', terms: true });
    const { id } = await api('POST', '/api/eventos', { kind: 'boda', title: 'La boda de Maximiliano y Esperanza', theme: tema });
    const v = await api('GET', `/api/eventos/${id}`);
    const cfg = { ...v.config, theme: tema, teams: ['Los del pueblo de la novia', 'Compañeros de trabajo', 'Primos'], welcome: 'Bienvenidos todos a la fiesta más esperada del año. ¡Que empiece el concurso!' };
    await api('PUT', `/api/eventos/${id}`, { title: 'La boda de Maximiliano y Esperanza', config: cfg, items });
    const { code } = await api('GET', `/api/eventos/${id}`);
    let s; const ho = new WebSocket(`${web.replace('http', 'ws')}/ws`, { headers: { cookie } });
    ho.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') s = m.s; });
    await new Promise((r) => ho.on('open', r)); ho.send(JSON.stringify({ t: 'hello', role: 'host', id }));
    const cmd = (a, x) => ho.send(JSON.stringify({ t: 'cmd', a, seq: s.seq, ...x }));
    const hasta = async (f) => { for (let i = 0; i < 150; i++) { if (s && f()) return; await espera(100); } throw new Error(`${tema}: atascado en ${s?.phase} ${s?.item?.type}`); };
    const pone = async (w, hh, u, min) => { const c = await b.newContext({ viewport: { width: w, height: hh }, reducedMotion: 'reduce' }); if (u.startsWith('/entrar') === false && /panel|evento|directo|cuenta|cartel/.test(u)) await c.addCookies([{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: web }]); const p = await c.newPage(), faltan = new Set(); p.on('request', (r) => faltan.add(r)); for (const e of ['requestfinished', 'requestfailed']) p.on(e, (r) => faltan.delete(r)); await p.goto(web + u).catch((e) => { throw new Error(`${e.message}\nSin respuesta: ${[...faltan].map((r) => r.url()).join(' ') || 'ninguna'}`); }); return { p, min, n: `${w}x${hh}` }; };
    const teles = await Promise.all([[1280, 720], [1920, 1080], [1024, 768]].map(([w, x]) => pone(w, x, `/pantalla/${code}`, x * .019)));
    const moviles = await Promise.all([[320, 568], [390, 844], [740, 360], [360, 740], [820, 1180]].map(([w, x]) => pone(w, x, `/j/${code}`, 12)));
    const mira = async (cual, lista) => { await espera(900); await Promise.all(lista.map(async (q) => { vistas++; const m = await q.p.evaluate(repaso, q.min).catch((e) => [e.message]); if (/1280|320x|740x360|1024/.test(q.n)) await q.p.screenshot({ path: `${dir}/${tema}-${cual}-${q.n}.png` }); for (const x of m) total.push(`${tema} ${cual} ${q.n} ${x}`); })); };
    await Promise.all(moviles.map((q) => q.p.waitForSelector('.entrar'))); await mira('entrada', moviles);
    for (const [i, q] of moviles.entries()) { await q.p.fill('[name=name]', nombres[i]); await q.p.locator('.equipos input').nth(i % 3).check({ force: true }); await q.p.locator('.entrar > button').click(); await q.p.waitForSelector('.paso.lobby'); }
    await hasta(() => s.players.length === 5); await mira('sala', [...teles, ...moviles]);
    cmd('start');
    for (const it of items) {
      await hasta(() => s.item?.type === it.type && (s.item.modo || 'musica') === (it.modo || 'musica') && s.phase === 'open');
      if (it.type === 'quiz') await mira('quiz', [...teles, ...moviles]);
      if (it.type === 'bingo') { cmd('draw'); await espera(200); cmd('song'); await espera(200); cmd('draw'); await espera(200); cmd('song'); }
      if (it.type !== 'quiz') await mira(it.type + (it.modo ? `-${it.modo}` : ''), [...teles, ...moviles]);
      await Promise.all(moviles.map(async ({ p }, i) => {
        if (['quiz', 'poll', 'union'].includes(it.type)) await p.locator('.respuestas button').nth(i % 4).click();
        if (it.type === 'numero') { await p.fill('.libre input', String(987654 + i)); await p.locator('.libre button.grande').click(); }
        if (it.type === 'nube' || it.type === 'text') { await p.locator('.libre input, .libre textarea').first().fill(it.type === 'nube' ? ['inseparables', 'divertidísimos', 'amor', 'extraordinarios', 'locos'][i] : 'Reíros mucho, viajad todo lo que podáis y no os vayáis nunca a dormir enfadados.'.slice(0, 40 + i * 10)); await p.locator('.libre button.grande').click(); }
        if (it.type === 'orden') { for (let k = 0; k < 4; k++) await p.locator('.respuestas button').nth(k).click(); await p.locator('.respuestas button.grande').click(); }
        if (it.type === 'pulsador') await p.locator('.gordo').click();
      }));
      if (it.type === 'pulsador') { await hasta(() => s.buzz.length === 5); await mira('pulsado', [...teles, ...moviles]); cmd('right'); }
      if (it.type === 'slide') { cmd('next'); continue; }
      if (it.type === 'bingo') cmd('reveal');
      await hasta(() => s.phase === 'reveal'); await mira(`${it.type}${it.modo ? `-${it.modo}` : ''}-fin`, [...teles, ...moviles]);
      if (it.type === 'orden') { cmd('overlay', { v: 'ranking' }); await mira('ranking', teles); }
      cmd('next');
    }
    await hasta(() => s.phase === 'end'); await espera(1200); await mira('final', [...teles, ...moviles]);
    // Una sala llena: sesenta respuestas largas, treinta palabras y la tabla entera.
    for (const q of teles) await q.p.evaluate(async () => { window.pon = async (x) => { const { marco, ajusta } = await import('/js/escena.js'); await document.fonts.ready; const m = marco({ phase: 'reveal', title: 'La boda de Maximiliano y Esperanza', code: 'ABC23', index: 3, total: 9, look: window.miLook, count: 60, players: [], ...x }); m.classList.add('entera'); m.style.cssText += ';position:fixed;inset:0;width:100vw;height:100vh;aspect-ratio:auto;border-radius:0'; const a = document.querySelector('#app'); a.replaceChildren(m); ajusta(a); }; });
    const frase = 'Reíros mucho, viajad todo lo que podáis y no os vayáis nunca a dormir enfadados el uno con el otro';
    for (const [n, x] of [['llena-text', { item: { type: 'text', text: '¿Qué consejo le darías a la pareja para los próximos cincuenta años?' }, texts: Array.from({ length: 60 }, (_, i) => ({ name: nombres[i % 5], text: frase.slice(0, 25 + i * 17 % 75) })) }], ['llena-nube', { item: { type: 'nube', text: 'Define a los novios en una sola palabra' }, cloud: Array.from({ length: 40 }, (_, i) => ({ w: ['inseparables', 'divertidísimos', 'amor', 'extraordinarios', 'locos'][i % 5] + i, n: 1 + i % 7 })) }], ['llena-bingo', { phase: 'open', item: { type: 'bingo', modo: 'palabras', text: 'Bingo' }, drawn: 9, line: 'Maximiliano José', songs: Array.from({ length: 9 }, (_, i) => ['¿Quién ha dejado la taza en el fregadero de la cocina?', 'Internacionalización', 'Esto no lo ha pedido nadie, pero hay que tenerlo para ayer'][i % 3] + ' ' + (i + 1)) }]]) {
      for (const q of teles) await q.p.evaluate(([a, look]) => { window.miLook = look; return window.pon(a); }, [x, { theme: tema }]);
      await mira(n, teles);
    }
    ho.close();
    if (tema === temas.split(',')[0]) for (const u of ['/', '/precios', '/contacto', '/blog', '/blog/noche-de-quiz-en-tu-bar', '/para/bodas', '/para/empresas', '/desarrolladores', '/conexiones', '/app', '/entrar', '/cuenta', '/panel', `/evento/${id}`, `/directo/${id}`, `/cartel/${id}`, '/legal/condiciones', '/legal/privacidad']) { const l = await Promise.all([[320, 568], [390, 844], [820, 1180], [1280, 720]].map(([w, x]) => pone(w, x, u, 12))); await mira(u.split('/')[1] || 'portada', l); await Promise.all(l.map((q) => q.p.context().close())); }
  }));
  await b.close();
  const agrupa = {}; for (const x of total) { const k = x.replace(/ \d+x\d+ /, ' '); (agrupa[k] ||= []).push(/ (\d+x\d+) /.exec(x)[1]); }
  console.log(`${vistas} pantallas repasadas, ${Object.keys(agrupa).length} avisos`); for (const [k, v] of Object.entries(agrupa)) console.log('-', k, '@', v.join(' '));
  process.exit(total.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
