import fs from 'node:fs';
import path from 'node:path';
import { MEDIA_DIR, get, id } from './db.js';

export const MEDIA_RE = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

const sniff = (b) => {
  if (b.length < 16) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
};

export function saveImage(base64) {
  const buf = Buffer.from(String(base64 || '').replace(/^data:[^,]*,/, ''), 'base64');
  const ext = sniff(buf);
  if (!ext || buf.length > 5e6) return null;
  const name = `${id(16)}.${ext}`;
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
  return name;
}

// Una foto puede estar en varias preguntas o en un evento duplicado: solo se borra si ya nadie la usa.
export function releaseMedia(name) {
  if (!name || !MEDIA_RE.test(name)) return;
  if (get('SELECT 1 x FROM contribs WHERE media=?', name)) return;
  if (get('SELECT 1 x FROM items WHERE data LIKE ?', `%${name}%`)) return;
  if (get('SELECT 1 x FROM events WHERE config LIKE ?', `%${name}%`)) return;
  fs.rmSync(path.join(MEDIA_DIR, name), { force: true });
}
