import { MEDIA_RE } from './media.js';

export const BINGO_ROWS = 3, BINGO_COLS = 4, BINGO_CELLS = BINGO_ROWS * BINGO_COLS, MIN_SONGS = 16;
const TYPES = ['quiz', 'poll', 'text', 'slide', 'bingo'];
export const str = (v, max) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const int = (v, min, max, def) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, Math.round(+v))) : def);

// Nunca rechaza: normaliza. Lo que tenga "issue" se puede guardar, pero no sale en directo.
export function cleanItem(raw) {
  const type = TYPES.includes(raw?.type) ? raw.type : 'quiz';
  const d = { text: str(raw?.text, 240), image: MEDIA_RE.test(raw?.image || '') ? raw.image : null };
  if (raw?.sample === true) d.sample = true;
  if (type === 'quiz' || type === 'poll') {
    d.options = (Array.isArray(raw?.options) ? raw.options : []).slice(0, 4).map((o) => str(o, 80));
    while (d.options.length < 2) d.options.push('');
    d.time = int(raw?.time, 5, 120, 20);
    if (type === 'quiz') d.correct = int(raw?.correct ?? -1, -1, d.options.length - 1, -1);
  }
  if (type === 'text') d.time = int(raw?.time, 5, 300, 60);
  if (type === 'bingo') {
    const seen = new Set();
    d.songs = (Array.isArray(raw?.songs) ? raw.songs : []).map((s) => str(s, 80))
      .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase())).slice(0, 90);
  }
  return { type, data: d };
}

export function issue({ type, data: d }) {
  if (type === 'bingo') return d.songs.length < MIN_SONGS ? `Hacen falta ${MIN_SONGS} canciones como mínimo` : null;
  if (type === 'slide') return !d.text && !d.image ? 'Añade una foto o un texto' : null;
  if (!d.text) return 'Escribe la pregunta';
  if (d.options?.some((o) => !o)) return 'Rellena todas las opciones o quita las que sobren';
  if (type === 'quiz' && d.correct < 0) return 'Marca la respuesta correcta';
  if (d.sample) return 'Es un ejemplo: cámbialo por algo vuestro';
  return null;
}
