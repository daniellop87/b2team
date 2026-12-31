import fs from 'node:fs';
import path from 'node:path';
import { all, MEDIA_DIR, id } from './db.js';

export const MEDIA_RE = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

const sniff = (b) => {
  if (b.length < 16) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
};

// Medidas escritas en la cabecera. Una imagen de pocos bytes puede ocupar gigas al abrirla y tumbar la pantalla del evento.
export function medidas(b, ext) {
  if (ext === 'png') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (ext === 'webp') {
    const t = b.toString('latin1', 12, 16);
    if (t === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (t === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) i += 2; else i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
const MIN_LIBRE = Number(process.env.DISCO_MINIMO ?? 5e8);
const MAX_LADO = 12000, MAX_PIXELES = 50e6;

export function saveImage(base64, max = 5e6) {
  const buf = Buffer.from(String(base64 || '').replace(/^data:[^,]*,/, ''), 'base64');
  const ext = sniff(buf);
  if (!ext || buf.length < 32 || buf.length > max) return null;
  const [w, h] = medidas(buf, ext) || [0, 0];
  if (!w || !h || w > MAX_LADO || h > MAX_LADO || w * h > MAX_PIXELES) return null;
  // Si el disco se llena, se paran todas las partidas: antes se deja de admitir fotos.
  const { bavail, bsize } = fs.statfsSync(MEDIA_DIR);
  if (bavail * bsize < MIN_LIBRE) { console.error('Queda poco disco: no se admiten más fotos'); return null; }
  const name = `${id(16)}.${ext}`;
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
  return name;
}

const MEDIOS = /[a-f0-9]{32}\.(?:jpg|png|webp)/g;
function enUso() {
  const used = new Set();
  for (const r of all('SELECT media t FROM contribs WHERE media IS NOT NULL UNION ALL SELECT data FROM items UNION ALL SELECT config FROM events UNION ALL SELECT cover FROM articulos UNION ALL SELECT body FROM articulos UNION ALL SELECT body FROM campanas')) for (const m of String(r.t || '').matchAll(MEDIOS)) used.add(m[0]);
  return used;
}
// Fotos que se subieron pero nunca se llegaron a guardar en ningún sitio. Se les da un margen por si el editor sigue abierto.
const MARGEN = 12 * 3600e3;
export function sweepMedia(now = Date.now()) {
  const viejas = fs.readdirSync(MEDIA_DIR).filter((f) => { try { return MEDIA_RE.test(f) && now - fs.statSync(path.join(MEDIA_DIR, f)).mtimeMs > MARGEN; } catch { return false; } });
  releaseMedia(viejas);
}

// Una foto puede estar en varias preguntas o en un evento duplicado: solo se borra si ya nadie la usa.
export function releaseMedia(names) {
  const lista = [...new Set(names)].filter((n) => n && MEDIA_RE.test(n));
  if (!lista.length) return;
  const used = enUso();
  for (const n of lista) if (!used.has(n)) fs.rmSync(path.join(MEDIA_DIR, n), { force: true });
}
