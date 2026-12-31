// Copia de seguridad en caliente: base de datos y fotos.   npm run copia -- /ruta/copias [cuántas conservar]
import fs from 'node:fs';
import path from 'node:path';
import { db, MEDIA_DIR } from '../server/db.js';
import { guarda } from '../server/ajustes.js';

const [dir, keep = '14'] = process.argv.slice(2);
if (!dir) { console.error('Di en qué carpeta: npm run copia -- /ruta/copias'); process.exit(1); }
const raiz = path.resolve(dir), fin = path.join(raiz, `haz-pina-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`), tmp = `${fin}.parcial`;
const nuestras = (re) => fs.readdirSync(raiz).filter((f) => re.test(f)).sort();
const quita = (f) => fs.rmSync(path.join(raiz, f), { recursive: true, force: true });
fs.mkdirSync(raiz, { recursive: true });
nuestras(/^haz-pina-\d{4}(-\d{2}){5}\.parcial$/).forEach(quita); // restos de una copia que no terminó
try {
  fs.mkdirSync(path.join(tmp, 'media'), { recursive: true });
  db.prepare('VACUUM INTO ?').run(path.join(tmp, 'ronda.db'));
  for (const f of fs.readdirSync(MEDIA_DIR)) {
    try { fs.copyFileSync(path.join(MEDIA_DIR, f), path.join(tmp, 'media', f)); } catch (e) { if (e.code !== 'ENOENT') throw e; } // la han borrado mientras copiábamos
  }
  fs.renameSync(tmp, fin); // solo tiene su nombre definitivo si está completa
} catch (e) {
  quita(path.basename(tmp));
  console.error(`NO se ha hecho la copia: ${e.message}`); process.exit(1);
}
const n = Number(keep);
if (n > 0) nuestras(/^haz-pina-\d{4}(-\d{2}){5}$/).slice(0, -n).forEach(quita);
guarda('copia', Date.now());
console.log(`Copia hecha en ${fin}`);
