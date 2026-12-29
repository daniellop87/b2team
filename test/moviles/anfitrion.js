// Prepara un concurso y lo lleva solo: empieza cuando entra alguien. Para la prueba del iPhone, que no puede mandar en el servidor.
import http from 'node:http';
import WebSocket from 'ws';
const web = process.argv[2] || 'http://localhost:3000';
let cookie = '', s;
const api = async (method, u, body) => { const r = await fetch(web + u, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) }); cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie; const d = await r.json(); if (!r.ok) throw new Error(d.error); return d; };
await api('POST', '/api/registro', { email: `i${Date.now()}@ejemplo.es`, name: 'Prueba', password: 'contraseña1', terms: true });
const { id } = await api('POST', '/api/eventos', { kind: 'bar', title: 'Quiz de los martes', theme: 'pina' });
await api('PUT', `/api/eventos/${id}`, { title: 'Quiz de los martes', config: {}, items: [{ type: 'quiz', text: '¿Cuántos corazones tiene un pulpo?', options: ['Uno', 'Dos', 'Tres', 'Ocho'], correct: 2, time: 60 }] });
const { code } = await api('GET', `/api/eventos/${id}`);
let empezado = false, host;
const dice = (t) => console.log(`${new Date().toISOString().slice(11, 23)} ${t}`);
// Igual que el mando de verdad: si se corta, vuelve a entrar.
(function entra() {
  host = new WebSocket(`${web.replace('http', 'ws')}/ws`, { headers: { cookie } });
  host.on('open', () => { dice('mando conectado'); host.send(JSON.stringify({ t: 'hello', role: 'host', id })); });
  host.on('error', (e) => dice(`error del mando: ${e.message}`));
  host.on('close', (c) => { dice(`MANDO CORTADO (${c})`); setTimeout(entra, 500); });
  host.on('message', (d) => {
    const m = JSON.parse(d); if (m.t !== 'state') return;
    if (m.s.phase !== s?.phase || m.s.players.length !== s?.players.length) dice(`${m.s.phase}, jugadores: ${m.s.players.map((p) => `${p.name} ${p.on ? 'conectado' : 'sin conexión'}`).join(', ') || 'nadie'}`);
    s = m.s;
    if (!empezado && s.players.length) { empezado = true; setTimeout(function empieza() { if (s.phase !== 'lobby') return; if (host.readyState === 1) host.send(JSON.stringify({ t: 'cmd', a: 'start', seq: s.seq })); setTimeout(empieza, 1000); }, 3000); }
  });
}());
http.createServer((q, r) => r.end(q.url === '/codigo' ? code : String(s?.players[0]?.score || 0))).listen(3999, () => console.log(`Concurso ${code} listo`));
