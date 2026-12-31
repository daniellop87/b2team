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
  // Negocio: administración, ventas, blog, marketing y estadísticas.
  `ALTER TABLE users ADD COLUMN rol TEXT NOT NULL DEFAULT 'cliente';
   ALTER TABLE users ADD COLUMN suspendido INTEGER;
   ALTER TABLE users ADD COLUMN notas TEXT NOT NULL DEFAULT '';
   ALTER TABLE users ADD COLUMN origen TEXT NOT NULL DEFAULT '';
   ALTER TABLE users ADD COLUMN totp TEXT;
   ALTER TABLE events ADD COLUMN terminado INTEGER;
   ALTER TABLE subs ADD COLUMN importe INTEGER;
   ALTER TABLE subs ADD COLUMN cada TEXT;
   ALTER TABLE subs ADD COLUMN creada INTEGER;
   CREATE INDEX subs_user ON subs(user_id);
   CREATE INDEX events_created ON events(created);
   CREATE INDEX users_created ON users(created);
   CREATE TABLE ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
   CREATE TABLE pagos (
     id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, plan TEXT NOT NULL, event_id TEXT,
     importe INTEGER NOT NULL, devuelto INTEGER NOT NULL DEFAULT 0, intent TEXT, factura TEXT, created INTEGER NOT NULL);
   CREATE INDEX pagos_created ON pagos(created);
   CREATE INDEX pagos_user ON pagos(user_id);
   CREATE INDEX pagos_intent ON pagos(intent);
   CREATE TABLE articulos (
     id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
     category TEXT NOT NULL DEFAULT '', cover TEXT NOT NULL DEFAULT '', cover_alt TEXT NOT NULL DEFAULT '', seo_title TEXT NOT NULL DEFAULT '', seo_desc TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'borrador', published INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL);
   CREATE INDEX articulos_fecha ON articulos(status, published);
   CREATE TABLE contactos (
     id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, status TEXT NOT NULL, origen TEXT NOT NULL DEFAULT '',
     created INTEGER NOT NULL, confirmado INTEGER, baja INTEGER);
   CREATE TABLE campanas (
     id TEXT PRIMARY KEY, subject TEXT NOT NULL, body TEXT NOT NULL, segment TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'borrador',
     created INTEGER NOT NULL, enviar INTEGER, enviada INTEGER);
   CREATE TABLE envios (
     id TEXT PRIMARY KEY, clave TEXT NOT NULL, email TEXT NOT NULL, campana TEXT REFERENCES campanas(id) ON DELETE CASCADE,
     tipo TEXT NOT NULL, datos TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'espera', intentos INTEGER NOT NULL DEFAULT 0,
     cuando INTEGER NOT NULL, enviado INTEGER, error TEXT, UNIQUE (clave, email));
   CREATE INDEX envios_cola ON envios(status, cuando);
   CREATE INDEX envios_campana ON envios(campana, status);
   CREATE INDEX envios_email ON envios(email);
   CREATE TABLE mensajes (
     id TEXT PRIMARY KEY, tipo TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, asunto TEXT NOT NULL DEFAULT '', body TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'nuevo', respuestas TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL);
   CREATE INDEX mensajes_fecha ON mensajes(status, created);
   CREATE TABLE opiniones (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, firma TEXT NOT NULL,
     body TEXT NOT NULL, nota INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendiente', created INTEGER NOT NULL);
   CREATE TABLE visitas (
     dia TEXT NOT NULL, ruta TEXT NOT NULL, origen TEXT NOT NULL, campana TEXT NOT NULL,
     vistas INTEGER NOT NULL DEFAULT 0, personas INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (dia, ruta, origen, campana));
   CREATE TABLE metricas (dia TEXT NOT NULL, clave TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (dia, clave));
   CREATE TABLE registro (id INTEGER PRIMARY KEY, created INTEGER NOT NULL, quien TEXT NOT NULL, accion TEXT NOT NULL, detalle TEXT NOT NULL DEFAULT '');
   CREATE TABLE avisos (id INTEGER PRIMARY KEY, created INTEGER NOT NULL, texto TEXT NOT NULL, visto INTEGER NOT NULL DEFAULT 0);`,
  // Claves de acceso y agentes conectados. "verificado": quien lleva la cuenta ha abierto un enlace mandado a su correo.
  `ALTER TABLE users ADD COLUMN verificado INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE checkouts ADD COLUMN pendiente INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE subs ADD COLUMN aforo INTEGER;
   ALTER TABLE subs ADD COLUMN neto INTEGER;
   ALTER TABLE subs ADD COLUMN fin INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE claves (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, nombre TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, pista TEXT NOT NULL,
     permisos TEXT NOT NULL, cliente TEXT, created INTEGER NOT NULL, usada INTEGER, caduca INTEGER, refresco TEXT UNIQUE, caduca_refresco INTEGER);
   CREATE INDEX claves_user ON claves(user_id);
   CREATE TABLE oauth_clientes (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, vuelta TEXT NOT NULL, created INTEGER NOT NULL);`,
  // Para reconocer una llave de renovación ya gastada, y no olvidar los programas que alguien ha usado.
  `ALTER TABLE claves ADD COLUMN previo TEXT;
   ALTER TABLE claves ADD COLUMN renovada INTEGER;
   ALTER TABLE oauth_clientes ADD COLUMN usado INTEGER;
   CREATE INDEX claves_previo ON claves(previo);`,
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

// Lo que va por correo y no por cuenta. Si nadie ha confirmado que ese correo es suyo, los mensajes y el boletín pueden ser de otra persona y no se tocan.
export const borraDatos = (u, suyo = true) => tx(() => {
  if (suyo) {
    for (const t of ['envios', 'contactos', 'mensajes']) run(`DELETE FROM ${t} WHERE email=?`, u.email);
    run("UPDATE registro SET detalle=replace(detalle, ?, 'cuenta borrada') WHERE instr(detalle, ?)>0", u.email, u.email);
  } else {
    run("DELETE FROM envios WHERE email=? AND tipo NOT IN ('confirma','respuesta')", u.email);
    run("DELETE FROM contactos WHERE email=? AND status='pendiente' AND origen IN ('registro','cuenta')", u.email);
  }
  run('DELETE FROM users WHERE id=?', u.id);
});
