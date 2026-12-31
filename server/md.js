// Markdown mínimo y seguro para el blog y los correos: se escapa todo antes, así que nunca entra HTML de fuera.
import { esc } from './legal.js';

const des = (t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
export const enlaceOk = (u) => /^(https?:\/\/|mailto:|\/(?!\/)|#)/.test(u) && !/[\s"'<>\\*]/.test(u);
export const imagenOk = (u) => /^\/(media\/[a-f0-9]{32}\.(jpg|png|webp)|blog\/[\w-]+\.(jpg|png|webp))$/.test(u);
const linea = (t) => esc(t)
  .replace(/!\[([^[\]]*)\]\(([^)]*)\)/g, (d, alt, u) => (imagenOk(des(u)) ? `<img src="${u}" alt="${alt}" loading="lazy">` : ''))
  .replace(/\[([^\]]+)\]\(([^)]*)\)/g, (d, txt, u) => (enlaceOk(des(u)) ? `<a href="${u}"${/^http/.test(des(u)) ? ' rel="noopener"' : ''}>${txt}</a>` : txt))
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
const ancla = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export function md(src) {
  const out = [], l = String(src || '').replace(/\r/g, '').split('\n');
  for (let i = 0; i < l.length;) {
    const x = l[i];
    if (!x.trim()) { i++; continue; }
    const t = /^(#{2,3}) +(.+)$/.exec(x);
    if (t) { out.push(`<h${t[1].length} id="${ancla(t[2])}">${linea(t[2])}</h${t[1].length}>`); i++; continue; }
    const lista = /^\s*[-*] +/.test(x) ? ['ul', /^\s*[-*] +/] : /^\s*\d+[.)] +/.test(x) ? ['ol', /^\s*\d+[.)] +/] : null;
    if (lista) {
      const [tag, re] = lista, it = [], desde = tag === 'ol' ? parseInt(x, 10) : 1;
      for (; i < l.length; i++) {
        if (re.test(l[i])) it.push(l[i].replace(re, ''));
        else if (/^\s{2,}\S/.test(l[i])) it[it.length - 1] += ` ${l[i].trim()}`;
        else if (l[i].trim() || !re.test(l[i + 1] || '')) break;
      }
      out.push(`<${tag}${desde > 1 ? ` start="${desde}"` : ''}>${it.map((y) => `<li>${linea(y)}</li>`).join('')}</${tag}>`); continue;
    }
    if (/^> ?/.test(x)) { const c = []; while (i < l.length && /^> ?/.test(l[i])) c.push(l[i++].replace(/^> ?/, '')); out.push(`<blockquote><p>${linea(c.join(' '))}</p></blockquote>`); continue; }
    const p = [];
    do p.push(l[i++].trim()); while (i < l.length && l[i].trim() && !/^(#{2,3} |> ?|\s*[-*] +|\s*\d+[.)] +)/.test(l[i]));
    out.push(`<p>${linea(p.join(' '))}</p>`);
  }
  return out.join('\n');
}
export const llano = (src) => String(src || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\(([^)]*)\)/g, '$1 ($2)').replace(/\*\*?([^*]+)\*\*?/g, '$1').replace(/^#{2,3} +/gm, '');
export const indice = (src) => [...String(src || '').matchAll(/^## +(.+)$/gm)].map((m) => [ancla(m[1]), m[1].replace(/[*]/g, '')]);
export const minutos = (src) => Math.max(1, Math.round(String(src || '').split(/\s+/).length / 220));
