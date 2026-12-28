// Juega un concurso de verdad en el aparato que haya al otro lado de la depuración, y comprueba cada pantalla.
//   node test/moviles/partida.js <depuración> <web> <carpeta de capturas> [dirección de la web vista desde el aparato]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import WebSocket from 'ws';
import { espera, pagina } from './cdp.js';

const [cdp, web, dir, fuera = web] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const correo = `m${Date.now()}@ejemplo.es`, clave = 'contraseña1';
let cookie = '';
const api = async (method, u, body) => {
  const r = await fetch(web + u, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie;
  const d = await r.json(); if (!r.ok) throw new Error(`${u}: ${d.error}`); return d;
};
await api('POST', '/api/registro', { email: correo, name: 'Prueba', password: clave, terms: true });
const { id } = await api('POST', '/api/eventos', { kind: 'bar', title: 'Quiz de los martes', theme: 'pina' });
await api('PUT', `/api/eventos/${id}`, { title: 'Quiz de los martes', config: { teams: ['Barra', 'Mesa'], sound: { voice: true } }, items: [
  { type: 'quiz', text: '¿Cuántos corazones tiene un pulpo?', options: ['Uno', 'Dos', 'Tres', 'Ocho'], correct: 2, time: 60 },
  { type: 'numero', text: '¿Cuántos escalones tiene la Torre Eiffel?', answer: 1665, time: 60 },
  { type: 'orden', text: 'Del más antiguo al más nuevo', options: ['La rueda', 'La imprenta', 'El teléfono'], time: 60 },
  { type: 'pulsador', text: '¿Qué país tiene forma de bota?', answer: 'Italia' },
  { type: 'nube', text: 'Define este bar en una palabra', time: 60 },
  { type: 'bingo', text: 'Bingo musical', songs: Array.from({ length: 16 }, (_, i) => `Canción ${i + 1}`) }] });
const { code } = await api('GET', `/api/eventos/${id}`);
let s; const host = new WebSocket(`${web.replace('http', 'ws')}/ws`, { headers: { cookie } });
host.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') s = m.s; });
await new Promise((r) => host.on('open', r)); host.send(JSON.stringify({ t: 'hello', role: 'host', id }));
const cmd = (a, x) => host.send(JSON.stringify({ t: 'cmd', a, seq: s.seq, ...x }));
const hasta = async (f, que) => { for (let i = 0; i < 200; i++) { if (s && f()) return; await espera(100); } throw new Error(`El servidor no llega a: ${que}`); };

const p = await pagina(cdp), fallos = [];
let nFoto = 0;
const mira = async (nombre) => {
  await espera(500);
  const d = await p.desborda(); if (d > 1) fallos.push(`${nombre}: se sale ${d} px por la derecha`);
  fs.writeFileSync(path.join(dir, `${String(++nFoto).padStart(2, '0')}-${nombre}.png`), process.env.FOTO_ADB ? execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7, timeout: 20000 }) : await p.foto()); // el WebView de Android 9 no sabe hacerse fotos
};
const paso = async (nombre, fn) => { try { await fn(); console.log(`  bien  ${nombre}`); } catch (e) { fallos.push(`${nombre}: ${e.message}`); console.log(`  MAL   ${nombre}`); await mira(`fallo-${nombre}`).catch(() => {}); } };

console.log(await p.ev(() => navigator.userAgent));
await paso('inicio', async () => { await p.va(`${fuera}/app`); await p.hasta('.inicio .codigo'); await mira('inicio'); await p.escribe('.codigo', code); await p.toca('.inicio form button'); await p.hasta('.entrar'); });
await paso('entrar', async () => { await mira('entrar'); await p.escribe('[name=name]', 'Lucía'); await p.toca('.equipos input'); await p.toca('.disfraz button', 2); await p.toca('.entrar > button'); await p.hasta('.paso.lobby'); await hasta(() => s.players.length === 1, 'jugador'); await mira('espera'); });
await paso('pregunta', async () => { cmd('start'); await p.hasta('.respuestas button'); await mira('pregunta'); await p.toca('.respuestas button', 2); await p.hasta('.paso.reveal'); await hasta(() => s.players[0].score > 0, 'puntos'); await mira('acierto'); });
await paso('a-ojo', async () => { cmd('next'); await p.hasta('.libre input'); await p.escribe('.libre input', '1600'); await p.toca('.libre button.grande'); await p.hasta('.paso.reveal'); });
await paso('orden', async () => { cmd('next'); await p.hasta('.respuestas button'); await mira('orden'); for (let i = 0; i < 3; i++) await p.toca('.respuestas button', i); await p.toca('.respuestas button.grande'); await p.hasta('.paso.reveal'); });
await paso('pulsador', async () => { cmd('next'); await p.hasta('.gordo'); await mira('pulsador'); await p.toca('.gordo'); await hasta(() => s.buzz?.length, 'pulsador'); cmd('right'); await p.hasta('.paso.reveal'); });
await paso('nube', async () => { cmd('next'); await p.hasta('.libre input'); await p.escribe('.libre input', 'risas'); await p.toca('.libre button.grande'); await p.hasta('.paso.reveal'); });
await paso('bingo', async () => { cmd('next'); await p.hasta('.carton button'); cmd('draw'); await espera(400); await p.toca('.carton button', 0); await mira('bingo'); cmd('reveal'); await p.hasta('.paso.reveal'); });
await paso('pantalla-grande', async () => { await p.va(`${fuera}/pantalla/${code}`); await p.hasta('.tele'); cmd('next'); await p.hasta('.tele[data-fase=end]'); await espera(1500); await mira('final'); cmd('reset'); await p.hasta('.lobby .qr'); await mira('sala');
  const m = await p.ev(() => { const r = document.querySelector('.qr').getBoundingClientRect(); return [r.width, r.left, r.right, innerWidth, r.top, r.bottom, innerHeight]; });
  if (m[0] < m[3] * .08 || m[1] < 0 || m[2] > m[3] + 1 || m[4] < -1 || m[5] > m[6] + 1) throw new Error(`QR mal colocado ${m}`); });
await paso('voz', async () => { const v = await p.ev(async () => { const x = await import('/js/sonido.js'); const t = x.crearSonido(); await Promise.race([t.start(), new Promise((r) => setTimeout(r, 1500))]); return { api: Boolean(window.speechSynthesis), voz: t.hayVoz, dice: t.listo && t.di('Hola') }; }); console.log('        ', JSON.stringify(v)); if (process.env.EXIGE_VOZ && !v.api) throw new Error('la aplicación no ofrece voz'); });
await paso('organizar', async () => {
  await p.va(`${fuera}/entrar?volver=/panel`); await p.hasta('[name=password]'); await p.escribe('[name=email]', correo); await p.escribe('[name=password]', clave); await p.toca('form .btn.fuerte');
  await p.hasta('ul.eventos a'); await mira('panel');
  if (/HazPinaApp/.test(await p.ev(() => navigator.userAgent)) && /€|Suscribirme/.test(await p.ev(() => document.body.innerText))) throw new Error('Dentro de la aplicación se ven precios'); await p.va(`${fuera}/evento/${id}`); await p.hasta('.abrir'); await p.toca('.abrir'); await espera(400); await mira('editor');
  await p.va(`${fuera}/directo/${id}`); await p.hasta('.barra .btn'); await mira('mando');
});
await paso('avisos', async () => { await p.va(`${fuera}/evento/${id}`); await p.hasta('.abrir'); await p.ev(() => import('/js/comun.js').then((m) => { window.r = 'nada'; m.confirmar('¿Borrar?', 'De prueba').then((v) => { window.r = v; }); })); await p.hasta('dialog[open]'); await mira('aviso'); await p.toca('dialog button[value=si]'); await espera(300); const r = await p.ev(() => window.r); if (r !== true) throw new Error(`responde ${r}`); });
await paso('portada', async () => { await p.va(fuera); await p.hasta('#planes article, .inicio'); await mira('portada'); });
host.close(); p.cierra();
if (p.errores.length) fallos.push(...p.errores.map((e) => `error de JavaScript: ${e.slice(0, 300)}`));
console.log(fallos.length ? `\nFALLOS\n- ${fallos.join('\n- ')}` : '\nTodo bien');
process.exit(fallos.length ? 1 : 0);
