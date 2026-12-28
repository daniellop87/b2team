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
const host = new WebSocket(`${web.replace('http', 'ws')}/ws`, { headers: { cookie } });
let empezado = false;
host.on('open', () => host.send(JSON.stringify({ t: 'hello', role: 'host', id })));
host.on('message', (d) => { const m = JSON.parse(d); if (m.t !== 'state') return; s = m.s; if (!empezado && s.players.length) { empezado = true; setTimeout(() => host.send(JSON.stringify({ t: 'cmd', a: 'start', seq: s.seq })), 3000); } });
http.createServer((q, r) => r.end(q.url === '/codigo' ? code : String(s?.players[0]?.score || 0))).listen(3999, () => console.log(`Concurso ${code} listo`));
