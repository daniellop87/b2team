// Si el servidor se queda congelado un rato (máquina saturada, copia del disco), al volver no echa a nadie.
// A quien de verdad ha dejado de contestar sí se le suelta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

test('una parada del servidor no corta la partida, y un móvil mudo se suelta', { skip: process.platform === 'win32' }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pina-parada-')), espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const srv = spawn(process.execPath, [path.join(import.meta.dirname, '../server/index.js')], { env: { ...process.env, PORT: '0', DATA_DIR: dir, LATIDO_MS: '200' }, stdio: ['ignore', 'pipe', 'ignore'] });
  t.after(() => { srv.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = await new Promise((r) => srv.stdout.on('data', (d) => { const m = /localhost:(\d+)/.exec(d); if (m) r(`http://localhost:${m[1]}`); }));
  const pide = (u, body, cookie = '') => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  const cookie = (await pide('/api/registro', { email: 'a@ejemplo.es', name: 'Ana', password: 'contrasena-larga', terms: true })).headers.get('set-cookie').split(';')[0];
  const { id } = await (await pide('/api/eventos', { kind: 'bar', title: 'Parada' }, cookie)).json();
  const abre = async (autoPong) => {
    const x = { ws: new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie }, autoPong }), cerrada: false };
    x.ws.on('close', () => { x.cerrada = true; });
    await new Promise((r) => x.ws.on('open', r)); x.ws.send(JSON.stringify({ t: 'hello', role: 'host', id }));
    return x;
  };
  const buenas = await Promise.all([1, 2, 3].map(() => abre(true)));
  await espera(500);
  srv.kill('SIGSTOP'); await espera(2500); srv.kill('SIGCONT'); await espera(800);
  assert.deepEqual(buenas.map((x) => x.cerrada), [false, false, false]);
  const muda = await abre(false);
  await espera(2000);
  assert.equal(muda.cerrada, true);
  assert.deepEqual(buenas.map((x) => x.cerrada), [false, false, false]);
  for (const x of buenas) x.ws.terminate();
});
