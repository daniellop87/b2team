// Adapta el JS y el CSS a navegadores antiguos (Chrome 69, iOS 13) al arrancar. Los ficheros de public/ se escriben en moderno.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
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

export function adaptados(dir) {
  const m = new Map();
  for (const [sub, fn, type] of [['js', js, 'text/javascript'], ['css', css, 'text/css']])
    for (const f of fs.readdirSync(path.join(dir, sub))) {
      const body = fn(fs.readFileSync(path.join(dir, sub, f), 'utf8'));
      m.set(`/${sub}/${f}`, { body, type, etag: `"${createHash('sha256').update(body).digest('hex').slice(0, 20)}"` });
    }
  return (req, res, next) => {
    const x = (req.method === 'GET' || req.method === 'HEAD') && m.get(req.path);
    if (!x) return next();
    res.set({ ETag: x.etag, 'Cache-Control': 'no-cache' }).type(x.type);
    if (req.headers['if-none-match'] === x.etag) return res.status(304).end();
    res.send(x.body);
  };
}
