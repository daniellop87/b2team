// Dibujos propios: logotipo, avatares, iconos y decoración de cada tema. Todo es texto fijo, sin datos de usuarios.
import { MARCA } from './catalogo.js';
const svg = (box, body, cls = '', extra = '') => {
  const t = document.createElement('template');
  t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" class="${cls}" ${extra} aria-hidden="true">${body}</svg>`;
  return t.content.firstChild;
};
const rombo = (x, y, w, h) => `M${x} ${y - h}L${x + w} ${y}L${x} ${y + h}L${x - w} ${y}Z`;
const CENTROS = [[22.5, 42], [41.5, 42], [13, 55.5], [32, 55.5], [51, 55.5], [22.5, 69], [41.5, 69]];

// Siete rombos que se juntan: la gente que hace piña.
export const simbolo = (cls = '') => svg('0 0 64 84', `<g class="hojas"><path d="M32 30C24 21 25 10 32 1C39 10 40 21 32 30Z"/><path d="M27 31C15 29 9 20 9 10C19 13 26 20 27 31Z"/><path d="M37 31C49 29 55 20 55 10C45 13 38 20 37 31Z"/></g><path class="gajos" d="${CENTROS.map(([x, y]) => rombo(x, y, 6.6, 9.4)).join('')}"/>`, `simbolo ${cls}`);
export function logo(href, cls = '') {
  const el = document.createElement(href ? 'a' : 'span');
  if (href) el.href = href;
  el.className = `logo ${cls}`;
  const t = document.createElement('span'); t.textContent = MARCA;
  el.append(simbolo(), t);
  return el;
}

// ---------- avatares ----------
export const PIEZAS = { color: 8, cara: 8, gorro: 8 };
const COLOR = ['#f6c90e', '#ff8a5c', '#f5a9c5', '#7ed0b4', '#8fb8ff', '#d3a4f0', '#ffffff', '#ff6b6b'];
const ojos = (y = 72) => `<circle cx="38" cy="${y}" r="4.500"/><circle cx="62" cy="${y}" r="4.500"/>`;
const linea = (d) => `<path d="${d}" fill="none" stroke="#1b2a24" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>`;
const CARA = [
  ojos() + linea('M39 86Q50 96 61 86'),
  ojos() + '<path d="M37 84H63Q61 101 50 101T37 84Z"/>',
  linea('M32 73Q38 66 44 73M56 73Q62 66 68 73') + linea('M39 86Q50 96 61 86'),
  '<circle cx="38" cy="72" r="4.500"/>' + linea('M56 72H68') + linea('M42 88Q52 94 60 85'),
  '<path d="M27 65H48V71Q46 80 37.500 80T27 71ZM52 65H73V71Q71 80 62.500 80T52 71Z"/>' + linea('M46 67H54') + linea('M41 91Q50 97 59 91'),
  ojos(71) + '<ellipse cx="50" cy="90" rx="6" ry="8"/>',
  linea('M33 68L43 73L33 78M67 68L57 73L67 78') + '<path d="M38 87H62Q60 102 50 102T38 87Z"/>',
  `<g fill="none" stroke="#1b2a24" stroke-width="4"><circle cx="37" cy="72" r="10"/><circle cx="63" cy="72" r="10"/><path d="M47 72H53"/></g><circle cx="37" cy="72" r="3.500"/><circle cx="63" cy="72" r="3.500"/>` + linea('M42 92H58'),
];
const GORRO = [
  '',
  '<path d="M50 2L70 46Q50 54 30 46Z" fill="#d81e6b"/><path d="M42 20L61 27L64 34L38 28ZM34 38L69 44L70 46Q66 48 62 49L32 43Z" fill="#ffe15a"/><circle cx="50" cy="4" r="5" fill="#fff"/>',
  '<path d="M27 48L23 20L38 32L50 14L62 32L77 20L73 48Q50 54 27 48Z" fill="#ffc93c" stroke="#a86d00" stroke-width="2.500" stroke-linejoin="round"/><circle cx="50" cy="40" r="4" fill="#cf3420"/>',
  '<path d="M15 74V66A35 35 0 0 1 85 66V74" fill="none" stroke="#1b2a24" stroke-width="6"/><rect x="7" y="66" width="14" height="24" rx="6" fill="#2458e6"/><rect x="79" y="66" width="14" height="24" rx="6" fill="#2458e6"/>',
  '<g fill="#fff"><circle cx="73" cy="38" r="8"/><circle cx="83" cy="47" r="8"/><circle cx="78" cy="58" r="8"/><circle cx="66" cy="57" r="8"/><circle cx="62" cy="46" r="8"/></g><circle cx="72.500" cy="49" r="6.500" fill="#f6a400"/>',
  '<path d="M21 54Q22 28 50 28T79 54Z" fill="#2458e6"/><path d="M72 48Q92 48 95 57Q80 60 66 55Z" fill="#173c9f"/>',
  '<path d="M50 44L26 32V58ZM50 44L74 32V58Z" fill="#d81e6b" stroke="#d81e6b" stroke-width="5" stroke-linejoin="round"/><circle cx="50" cy="45" r="7" fill="#8f0f44"/>',
  '<path d="M50 112L32 103V121ZM50 112L68 103V121Z" fill="#12263a" stroke="#12263a" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="112" r="5" fill="#3c5f80"/>',
];
export function avatar(a = [0, 0, 0], cls = '') {
  const [c, f, g] = [0, 1, 2].map((i) => (Number(a?.[i]) || 0) % 8);
  return svg('0 0 100 124', `<g fill="#2f8f5b"><path d="M50 42C39 30 41 14 50 3C59 14 61 30 50 42Z"/><path d="M45 44C28 42 20 30 19 17C33 20 44 30 45 44Z"/><path d="M55 44C72 42 80 30 81 17C67 20 56 30 55 44Z"/></g>
    <path d="M50 38C74 38 87 55 87 79S73 118 50 118 13 103 13 79 26 38 50 38Z" fill="${COLOR[c]}"/>
    <path d="${[[24, 66], [76, 66], [22, 92], [78, 92], [36, 108], [64, 108], [50, 54]].map(([x, y]) => rombo(x, y, 4, 5.500)).join('')}" fill="#1b2a24" opacity=".16"/><g fill="#1b2a24">${CARA[f]}</g>${GORRO[g]}`, `avatar ${cls}`);
}
export const azar = () => [0, 1, 2].map(() => Math.floor(Math.random() * 8));

// ---------- iconos de los juegos ----------
const I = {
  quiz: '<path d="M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .6-1.500 1.200-1.500 2.300M12 18v.01"/><circle cx="12" cy="12" r="10"/>',
  pulsador: '<path d="M3 20h18M5 20v-3h14v3M7 17a5 5 0 0 1 10 0M12 8V4M6 9L4 7M18 9l2-2"/>',
  numero: '<path d="M9 3L7 21M17 3l-2 18M4 8.500h17M3 15.500h17"/>',
  orden: '<path d="M10 6h11M10 12h11M10 18h11M3 5l2-1v5M3 15h3l-3 4h3"/>',
  nota: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  poll: '<path d="M5 21V11M12 21V4M19 21v-7"/>',
  bingo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  union: '<circle cx="12" cy="8.500" r="5.500"/><circle cx="8.200" cy="15" r="5.500"/><circle cx="15.800" cy="15" r="5.500"/>',
  nube: '<path d="M7 19a4.500 4.500 0 0 1-.5-9A6 6 0 0 1 18 9.500 4.800 4.800 0 0 1 17.500 19Z"/>',
  text: '<path d="M4 4h16v12H11l-5 4v-4H4ZM8 8.500h8M8 12h5"/>',
  reto: '<path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5H3v2a4 4 0 0 0 4 4M17 5h4v2a4 4 0 0 1-4 4M12 14v4M8 21h8M9 21c0-2 1-3 3-3s3 1 3 3"/>',
  slide: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M4 18l5-4 3 2 4-5 5 5"/>',
};
export const icono = (t, cls = '') => svg('0 0 24 24', I[t] || I.quiz, `icono ${cls}`, 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"');

// ---------- decoración de cada tema (1600 × 900) ----------
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const azarFijo = (i, k) => ((Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1 + 1) % 1; // siempre igual: no salta al redibujar
const rama = (x, y, giro, k = 1) => `<g transform="translate(${x} ${y}) rotate(${giro}) scale(${k})"><path d="M0 0C60 -60 90 -180 60 -330" class="tallo"/>${seq(7, (i) => {
  const t = (i + 1) / 8, px = 3 * (1 - t) ** 2 * t * 60 + 3 * (1 - t) * t * t * 90 + t ** 3 * 60, py = -(3 * (1 - t) ** 2 * t * 60 + 3 * (1 - t) * t * t * 180 + t ** 3 * 330), l = 74 - i * 5;
  return `<g transform="translate(${px} ${py})"><path transform="rotate(${-62 + i * 5})" d="M0 0Q${l * .5} ${-l * .32} ${l} 0Q${l * .5} ${l * .32} 0 0" class="r1"/><path transform="rotate(${-128 - i * 3})" d="M0 0Q${l * .5} ${-l * .32} ${l} 0Q${l * .5} ${l * .32} 0 0" class="r1 b"/></g>`;
})}<circle cx="60" cy="-336" r="13" class="r2"/><circle cx="36" cy="-318" r="9" class="r0"/></g>`;
const esquina = 'M0 90V26Q26 26 26 0H90M0 120V14M120 0H14';
const DECO = {
  pina: () => `<path class="f2" d="${seq(9, (r) => seq(9, (c) => { const x = 1120 + c * 116 + (r % 2) * 58, y = 40 + r * 82; return x - y * .55 > 760 ? '' + rombo(x, y, 46, 66) : ''; }))}"/>`,
  hojas: () => rama(1610, -30, 192, 1.15) + rama(1450, -60, 228, .85),
  marco: () => `<g class="trazo"><rect x="34" y="34" width="1532" height="832" /><g transform="translate(20 20)"><path d="${esquina}"/></g><g transform="translate(1580 20) scale(-1 1)"><path d="${esquina}"/></g><g transform="translate(20 880) scale(1 -1)"><path d="${esquina}"/></g><g transform="translate(1580 880) scale(-1 -1)"><path d="${esquina}"/></g></g>`,
  confeti: () => seq(70, (i) => { const x = azarFijo(i, 1) * 1600, y = azarFijo(i, 2) * 900, g = azarFijo(i, 3) * 180, s = 12 + azarFijo(i, 4) * 16; return i % 3 ? `<rect class="r${i % 4}" x="${x}" y="${y}" width="${s * 1.700}" height="${s * .7}" rx="3" transform="rotate(${g} ${x} ${y})"/>` : `<circle class="r${i % 4}" cx="${x}" cy="${y}" r="${s * .5}"/>`; }),
  focos: () => '<g class="luz"><path d="M260 -60L-240 960H420Z"/><path d="M800 -60L470 960H1130Z"/><path d="M1340 -60L1180 960H1840Z"/></g>',
  banderines: () => `<path class="cuerda" d="M-20 6Q390 140 800 20Q1210 140 1620 6"/>${seq(17, (i) => {
    const x = 20 + i * 97, izq = x < 800, t = izq ? (x + 20) / 820 : (x - 800) / 820, [a, b] = izq ? [6, 20] : [20, 6];
    const y = (1 - t) ** 2 * a + 2 * (1 - t) * t * 140 + t * t * b;
    return `<path class="r${i % 4}" d="M${x - 34} ${y}h68l-34 78z"/>`;
  })}`,
  bloques: () => seq(6, (i) => `<rect class="r${i % 4}" x="${1600 - (i + 1) * 74}" y="${900 - [260, 190, 230, 120, 70, 40][i]}" width="74" height="${[260, 190, 230, 120, 70, 40][i]}"/>`),
};
export const decoracion = (id) => svg('0 0 1600 900', (DECO[id] || DECO.pina)(), `deco deco-${id}`, 'preserveAspectRatio="xMidYMid slice"');
