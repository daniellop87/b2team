// Adapta el JS y el CSS a navegadores antiguos (Chrome 69, iOS 13) al arrancar. Los ficheros de public/ se escriben en moderno.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { transformSync } from 'esbuild';

// Safari 13 falla en un caso raro de desestructuración que aquí no se usa; sin esto esbuild se negaría a convertir.
const OPC = { loader: 'js', format: 'esm', target: ['chrome69', 'safari13'], supported: { destructuring: true }, charset: 'utf8', logLevel: 'silent' };
export function js(src) {
  try { return transformSync(src, OPC).code; } catch (e) {
    if (!/Top-level await/.test(e.message) || /^export /m.test(src)) throw e;
    // El "await" suelto de un módulo no existe en los antiguos: lo que va tras los import se mete en una función.
    const l = src.split('\n'), corte = l.findLastIndex((x) => x.startsWith('import ')) + 1;
    return transformSync(`${l.slice(0, corte).join('\n')}\n(async () => {\n${l.slice(corte).join('\n')}\n})();\n`, OPC).code;
  }
}
const lados = (v) => { const [a, b = a, c = a, d = b] = v.trim().split(/\s+/); return `top: ${a}; right: ${b}; bottom: ${c}; left: ${d}`; };
export const css = (src) => src
  .replace(/([{;]\s*)inset:\s*([^;}]+)/g, (_, a, v) => a + lados(v))
  .replace(/([{;]\s*)appearance: (\w+)/g, (_, a, v) => `${a}-webkit-appearance: ${v === 'auto' ? 'slider-horizontal' : v}; appearance: ${v}`)
  // min(), max() y clamp() no existen antes de Chrome 79: delante va una copia con solo el primer valor.
  .replace(/([{;]\s*)((?!-)[a-z-]+:[^;{}]*?\b(?:min|max|clamp)\([^;{}]*)(?=[;}])/g, (d, a, v) => (/minmax\(/.test(v) ? d : `${a}${v.replace(/\b(?:min|max|clamp)\(([^,]+),(?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '$1')}; ${v}`))
  .replace(/([{;]\s*)((?:min-)?height):\s*([\d.]+)dvh/g, '$1$2: $3vh; $2: $3dvh')
  .replace(/(-?\d*\.?\d+)cq([wh])\b/g, 'calc($1 * var(--cq$2, 1cq$2))') // --cqw y --cqh los pone js/arranque.js donde no existan;


const huella = (b) => createHash('sha256').update(b).digest('hex').slice(0, 20);
// Todo se comprime una sola vez, al arrancar: con mala cobertura es lo que más se nota al entrar.
export function comprimido(body, type, cache = 'no-cache') {
  body = Buffer.from(body);
  const etag = huella(body), br = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }), gz = gzipSync(body);
  return (req, res) => {
    const enc = req.acceptsEncodings('br') || req.acceptsEncodings('gzip') || 'identity', tag = `"${etag}-${enc}"`;
    res.set({ ETag: tag, Vary: 'Accept-Encoding', 'Cache-Control': cache }).type(type);
    if (req.headers['if-none-match'] === tag) return res.status(304).end();
    if (enc !== 'identity') res.set('Content-Encoding', enc);
    res.end(req.method === 'HEAD' ? undefined : enc === 'br' ? br : enc === 'gzip' ? gz : body);
  };
}

// La versión va en la dirección de cada fichero: el móvil no vuelve a preguntar por él hasta que cambia.
const DE = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])\.\/([\w-]+\.js)\2/g;
const versiones = new Map();
function version(dir) {
  if (!versiones.has(dir)) {
    const h = createHash('sha256').update(fs.readFileSync(import.meta.filename));
    for (const sub of ['js', 'css']) for (const f of fs.readdirSync(path.join(dir, sub)).sort()) h.update(f).update(fs.readFileSync(path.join(dir, sub, f)));
    versiones.set(dir, h.digest('hex').slice(0, 10));
  }
  return versiones.get(dir);
}
// Todos los módulos que acabará pidiendo uno, para pedirlos de golpe y no en cadena.
function cadena(dir, f, ya = new Set()) {
  if (ya.has(f)) return ya;
  ya.add(f);
  for (const m of fs.readFileSync(path.join(dir, 'js', f), 'utf8').matchAll(/^(?:import|export)\b[^;]*?from '\.\/([\w-]+\.js)'/gm)) cadena(dir, m[1], ya);
  return ya;
}
const cadenas = new Map(), precarga = (dir, f) => { if (!cadenas.has(f)) cadenas.set(f, [...cadena(dir, f)].slice(1).map((x) => `<link rel="modulepreload" href="/js/${x}">\n`).join('')); return cadenas.get(f); };
export function vestida(dir, html) {
  const v = version(dir);
  return html.replace(/<script type="module" src="\/js\/([\w-]+\.js)"><\/script>/, (t, f) => precarga(dir, f) + t)
    .replace(/((?:src|href)="\/(?:js|css)\/[\w-]+\.(?:js|css))"/g, `$1?v=${v}"`);
}
export const pagina = (dir, file) => vestida(dir, fs.readFileSync(path.join(dir, file), 'utf8'));

export function adaptados(dir) {
  const m = new Map(), v = version(dir);
  for (const [sub, fn, type] of [['js', js, 'text/javascript'], ['css', css, 'text/css']])
    for (const f of fs.readdirSync(path.join(dir, sub))) {
      const body = fn(fs.readFileSync(path.join(dir, sub, f), 'utf8')).replace(sub === 'js' ? DE : /$^/, `$1$2./$3?v=${v}$2`);
      m.set(`/${sub}/${f}`, [comprimido(body, type), comprimido(body, type, 'public, max-age=31536000, immutable')]);
    }
  return (req, res, next) => {
    const x = (req.method === 'GET' || req.method === 'HEAD') && m.get(req.path);
    if (!x) return next();
    x[req.query.v === v ? 1 : 0](req, res);
  };
}
