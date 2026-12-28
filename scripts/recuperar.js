// Vuelve a una copia de seguridad, con la aplicación parada.   npm run recuperar -- /ruta/copias/haz-pina-...
// No borra nada: lo que había queda apartado en una carpeta "antes-..." dentro de los datos.
import fs from 'node:fs';
import path from 'node:path';

const datos = path.resolve(process.env.DATA_DIR || './data'), copia = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(copia, 'ronda.db')) || copia.endsWith('.parcial')) { console.error('Di qué copia: npm run recuperar -- /ruta/copias/haz-pina-FECHA'); process.exit(1); }
const antes = path.join(datos, `antes-${Date.now()}`);
fs.mkdirSync(antes, { recursive: true });
for (const f of ['ronda.db', 'ronda.db-wal', 'ronda.db-shm', 'media']) if (fs.existsSync(path.join(datos, f))) fs.renameSync(path.join(datos, f), path.join(antes, f));
fs.cpSync(copia, datos, { recursive: true });
console.log(`Recuperada ${copia}. Lo que había está en ${antes}`);
