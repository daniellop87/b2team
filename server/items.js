import { HEX, MAX_EQUIPOS, MAX_NOMBRE_EQUIPO, MUSICAS, number, PRUEBAS, TEMAS, TIPOS } from '../public/js/catalogo.js';
import { MEDIA_RE } from './media.js';

export { number };
export const BINGO_ROWS = 3, BINGO_COLS = 4, BINGO_CELLS = BINGO_ROWS * BINGO_COLS, MIN_SONGS = 16;
export const str = (v, max) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const int = (v, min, max, def) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, Math.round(+v))) : def);
const TIME = { quiz: [20, 120], poll: [20, 120], numero: [30, 180], orden: [40, 180], nube: [40, 300], text: [60, 300] };
const OPTIONS = { quiz: [2, 4], poll: [2, 4], orden: [3, 5] };
export const SCORED = ['quiz', 'numero', 'orden', 'pulsador', 'bingo'];

// Nunca rechaza: normaliza. Lo que tenga "issue" se puede guardar, pero no sale en directo.
export function cleanItem(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const type = Object.hasOwn(PRUEBAS, raw.type) ? raw.type : 'quiz';
  const d = { text: str(raw.text, 240), image: MEDIA_RE.test(raw.image || '') ? raw.image : null };
  if (raw.sample === true) d.sample = true;
  if (raw.double === true && SCORED.includes(type) && type !== 'bingo') d.double = true;
  if (TIME[type]) d.time = int(raw.time ?? TIME[type][0], 5, TIME[type][1], TIME[type][0]);
  if (OPTIONS[type]) {
    const [min, max] = OPTIONS[type];
    d.options = (Array.isArray(raw.options) ? raw.options : []).slice(0, max).map((o) => str(o, 80));
    while (d.options.length < min) d.options.push('');
  }
  if (type === 'quiz') {
    d.correct = int(raw.correct ?? -1, -1, d.options.length - 1, -1);
    if (raw.unveil === true && d.image) d.unveil = true;
  }
  if (type === 'numero') { d.answer = number(raw.answer); d.unit = str(raw.unit, 16); }
  if (type === 'pulsador') d.answer = str(raw.answer, 120);
  if (type === 'bingo') {
    const seen = new Set();
    d.songs = (Array.isArray(raw.songs) ? raw.songs : []).map((s) => str(s, 80))
      .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase())).slice(0, 90);
  }
  return { type, data: d };
}

export function issue({ type, data: d }) {
  if (type === 'bingo') return d.songs.length < MIN_SONGS ? `Hacen falta ${MIN_SONGS} canciones como mínimo` : null;
  if (type === 'slide') return !d.text && !d.image ? 'Añade una foto o un texto' : null;
  if (!d.text) return 'Escribe la pregunta';
  if (d.options?.some((o) => !o)) return 'Rellena todas las opciones o quita las que sobren';
  if (type === 'orden' && new Set(d.options.map((o) => o.toLowerCase())).size < d.options.length) return 'Hay dos opciones iguales';
  if (type === 'quiz' && d.correct < 0) return 'Marca la respuesta correcta';
  if (type === 'numero' && d.answer === null) return 'Escribe la cifra correcta';
  if (d.sample) return 'Es un ejemplo: cámbialo por algo vuestro';
  return null;
}

export function cleanLook(raw, kind) {
  raw = raw && typeof raw === 'object' ? raw : {};
  return {
    theme: Object.hasOwn(TEMAS, raw.theme) ? raw.theme : TIPOS[kind]?.theme || 'pina',
    accent: HEX.test(raw.accent || '') ? raw.accent.toLowerCase() : null,
    logo: MEDIA_RE.test(raw.logo || '') ? raw.logo : null,
    welcome: typeof raw.welcome === 'string' ? str(raw.welcome, 90) : TIPOS[kind]?.bienvenida || '',
  };
}
export const cleanSound = (raw) => ({
  music: raw?.music !== false, voice: raw?.voice !== false, volume: int(raw?.volume ?? 7, 0, 10, 7),
  style: Object.hasOwn(MUSICAS, raw?.style || '') ? raw.style : null, // null: la que toque por el estilo del evento
});
export const cleanConfig = (raw, kind) => ({
  teams: [...new Set((Array.isArray(raw?.teams) ? raw.teams : []).map((t) => str(t, MAX_NOMBRE_EQUIPO)).filter(Boolean))].slice(0, MAX_EQUIPOS),
  auto: raw?.auto === true,
  sound: cleanSound(raw?.sound),
  look: cleanLook(raw?.look, kind),
});
export const cleanAvatar = (a) => [0, 1, 2].map((i) => (Number.isInteger(a?.[i]) && a[i] >= 0 && a[i] < 12 ? a[i] : 0));
