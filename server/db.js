import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'ronda.db'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=NORMAL;');
// En un disco lento, esperar a que cada respuesta quede grabada frenaría toda la sala. Si se va la luz pueden perderse los
// últimos segundos de juego, nunca la base de datos. Lo que no se puede perder (pagos y cuentas) llama a asegura().
export const asegura = () => db.exec('PRAGMA wal_checkpoint(PASSIVE)');

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// Cada entrada se aplica una sola vez y en orden. No edites las ya publicadas: añade otra.
const MIGRATIONS = [
  `CREATE TABLE users (
     id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT NOT NULL,
     stripe_customer TEXT, created INTEGER NOT NULL);
   CREATE TABLE auth_sessions (
     token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
   CREATE TABLE subs (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     plan TEXT NOT NULL, status TEXT NOT NULL, updated INTEGER NOT NULL);
   CREATE TABLE events (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     kind TEXT NOT NULL, title TEXT NOT NULL, code TEXT NOT NULL UNIQUE, contrib_token TEXT NOT NULL UNIQUE,
     config TEXT NOT NULL, state TEXT NOT NULL, capacity INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
   CREATE INDEX events_user ON events(user_id);
   CREATE TABLE items (
     id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
     pos INTEGER NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX items_event ON items(event_id, pos);
   CREATE TABLE contribs (
     id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
     author TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, media TEXT, status TEXT NOT NULL, created INTEGER NOT NULL);
   CREATE INDEX contribs_event ON contribs(event_id, created);
   CREATE TABLE players (
     id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
     token TEXT NOT NULL UNIQUE, name TEXT NOT NULL, team TEXT, score INTEGER NOT NULL DEFAULT 0, joined INTEGER NOT NULL);
   CREATE INDEX players_event ON players(event_id);
   CREATE TABLE answers (
     item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
     player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
     value TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (item_id, player_id));`,
  `ALTER TABLE players ADD COLUMN avatar TEXT NOT NULL DEFAULT '[0,0,0]';
   ALTER TABLE players ADD COLUMN streak INTEGER NOT NULL DEFAULT 0;
   UPDATE events SET kind='boda' WHERE kind='fiesta';`,
  "ALTER TABLE events ADD COLUMN rev TEXT NOT NULL DEFAULT ''",
  `ALTER TABLE users ADD COLUMN terms INTEGER;
   CREATE TABLE resets (
     token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
   CREATE TABLE checkouts (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     plan TEXT NOT NULL, event_id TEXT, created INTEGER NOT NULL);`,
  // Sin estos índices, borrar participantes o fotos recorre las tablas de todos los clientes y congela las partidas en marcha.
  'CREATE INDEX answers_player ON answers(player_id); CREATE INDEX contribs_media ON contribs(media);',
];
db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
for (let v = db.prepare('SELECT MAX(version) v FROM schema_version').get().v ?? 0; v < MIGRATIONS.length; v++) {
  tx(() => {
    db.exec(MIGRATIONS[v]);
    db.prepare('INSERT INTO schema_version VALUES (?)').run(v + 1);
  });
}

const cache = new Map();
const stmt = (sql) => {
  if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
  return cache.get(sql);
};
export const get = (sql, ...a) => stmt(sql).get(...a);
export const all = (sql, ...a) => stmt(sql).all(...a);
export const run = (sql, ...a) => stmt(sql).run(...a);

export const id = (bytes = 12) => randomBytes(bytes).toString('hex');
// Sin 0/O, 1/I/L, 5/S: fáciles de confundir al leerlas de lejos.
const ALPHABET = 'ABCDEFGHJKMNPQRTUVWXYZ2346789';
export const roomCode = () => {
  for (;;) {
    let c = '';
    while (c.length < 5) { const b = randomBytes(1)[0]; if (b < 232) c += ALPHABET[b % ALPHABET.length]; }
    if (!get('SELECT 1 x FROM events WHERE code=?', c)) return c;
  }
};
