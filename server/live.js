import { createHash, randomInt } from 'node:crypto';
import { all, get, run, tx } from './db.js';
import { lectura } from '../public/js/locutor.js';
import { cleanConfig, cleanSound, issue, number, SCORED, str, BINGO_CELLS, BINGO_COLS, BINGO_ROWS } from './items.js';

export const LINE_POINTS = 500, BINGO_POINTS = 2000, BUZZ_POINTS = 1000;
const NEAR_POINTS = [1000, 700, 500, 300, 200];
// Cuenta atrás antes de cada prueba con tiempo, y pausas del modo automático.
const INTRO_MS = Number(process.env.INTRO_MS ?? 4000), AUTO_REVEAL = 8000, AUTO_RANK = 6000, AUTO_SLIDE = 12000;
const GRACE = 10000; // lo que se espera a un móvil que acaba de perder la conexión
export const freshState = () => ({ phase: 'lobby', itemId: null, overlay: null, deadline: null, seq: 0, played: [] });
const rooms = new Map();

export function getRoom(eventId, create = true) {
  let r = rooms.get(eventId);
  if (!r && create) {
    const ev = get('SELECT * FROM events WHERE id=?', eventId);
    if (!ev) return null;
    rooms.set(eventId, (r = new Room(ev)));
  }
  return r || null;
}
export function dropRoom(eventId) {
  const r = rooms.get(eventId);
  if (!r) return;
  r.destroy();
  for (const s of r.sockets) s.ws.close(4004, 'evento borrado');
}

// ---------- reglas (funciones puras) ----------
// Cartón estable por jugador y partida, sin tener que guardarlo.
export function bingoCard(playerId, itemId, songCount) {
  const idx = Array.from({ length: songCount }, (_, i) => i);
  const rank = idx.map((i) => createHash('sha256').update(`${playerId}:${itemId}:${i}`).digest('hex'));
  return idx.sort((a, b) => (rank[a] < rank[b] ? -1 : 1)).slice(0, BINGO_CELLS);
}
export function checkBingo(card, marks, played) {
  const ok = card.map((song, i) => marks.has(i) && played.has(song));
  let line = false;
  for (let r = 0; r < BINGO_ROWS; r++) line ||= ok.slice(r * BINGO_COLS, (r + 1) * BINGO_COLS).every(Boolean);
  return { line, full: ok.every(Boolean), wrong: card.some((song, i) => marks.has(i) && !played.has(song)) };
}
export const quizPoints = (remaining, total) => Math.round(500 + 500 * Math.min(1, Math.max(0, remaining / total)));
export const streakBonus = (streak) => Math.min(3, Math.max(0, streak - 1)) * 100;
// Puntos por cercanía. Los empatados cobran lo mismo y ocupan un solo escalón.
export function nearPoints(values, target) {
  const steps = [...new Set(values.map((v) => Math.abs(v - target)))].sort((a, b) => a - b);
  return values.map((v) => NEAR_POINTS[steps.indexOf(Math.abs(v - target))] ?? 0);
}
export const orderPoints = (value, perm) => Math.round(value.filter((v, i) => perm[v] === i).length / perm.length * 1000);
export function cloud(words) {
  const by = new Map();
  for (const w of words) { const k = w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); const e = by.get(k) || { w, n: 0 }; e.n++; by.set(k, e); }
  return [...by.values()].sort((a, b) => b.n - a.n).slice(0, 40);
}
function shuffled(n) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

class Room {
  constructor(ev) {
    this.id = ev.id;
    this.sockets = new Set();
    this.state = JSON.parse(ev.state);
    this.answers = new Map();
    this.prev = new Map();
    this.seen = new Map();
    this.players = new Map(all('SELECT * FROM players WHERE event_id=? ORDER BY joined', ev.id).map((p) => [p.id, { ...p, avatar: JSON.parse(p.avatar) }]));
    this.reload(ev);
    if (this.item) for (const a of all('SELECT * FROM answers WHERE item_id=?', this.item.id)) this.answers.set(a.player_id, { value: JSON.parse(a.value), points: a.points });
    // Tras un reinicio, los móviles vuelven escalonados: nadie cuenta como ausente todavía.
    if (this.state.phase === 'open') for (const pid of this.players.keys()) this.seen.set(pid, Date.now());
    this.arm();
  }

  reload(ev = get('SELECT * FROM events WHERE id=?', this.id)) {
    this.ev = { ...ev, config: cleanConfig(JSON.parse(ev.config), ev.kind) };
    this.items = all('SELECT * FROM items WHERE event_id=? ORDER BY pos', this.id).map((i) => ({ id: i.id, type: i.type, data: JSON.parse(i.data) }));
    this.playable = this.items.filter((i) => !issue(i));
    this.loadWall();
  }
  loadWall() {
    this.wall = all("SELECT author, data, media FROM contribs WHERE event_id=? AND status='approved' AND kind!='question' ORDER BY created", this.id)
      .map((c) => ({ author: c.author, text: JSON.parse(c.data).text || '', image: c.media }));
    this.push();
  }
  get item() { return this.state.itemId ? this.items.find((i) => i.id === this.state.itemId) : null; }
  get live() { return ['ready', 'open', 'reveal'].includes(this.state.phase); }

  save() { run('UPDATE events SET state=? WHERE id=?', JSON.stringify(this.state), this.id); }
  speaks() { return this.ev.config.sound.voice && [...this.sockets].some((s) => s.sound?.on && s.sound.voice); }
  // Único sitio donde se decide qué pasa solo, sin que nadie toque el mando.
  arm() {
    clearTimeout(this.timer);
    const s = this.state, auto = this.ev.config.auto, after = (ms, fn) => { this.timer = setTimeout(() => { if (!this.dead) fn(); }, Math.max(0, ms)); };
    if (s.phase === 'ready') after(s.deadline - Date.now(), () => this.openItem());
    else if (s.phase === 'open' && s.deadline) after(s.deadline - Date.now() + 250, () => this.reveal());
    else if (auto && s.phase === 'open' && this.item?.type === 'slide') after(Math.max(AUTO_SLIDE, this.speaks() ? 2500 + String(this.item.data.text || '').length * 72 : 0), () => this.advance());
    else if (auto && s.phase === 'reveal') {
      if (s.overlay || !SCORED.includes(this.item?.type)) after(s.overlay ? AUTO_RANK : this.item?.type === 'text' ? Math.max(AUTO_REVEAL, Math.ceil(this.answers.size / 14) * 7000) : AUTO_REVEAL, () => this.advance());
      else after(AUTO_REVEAL, () => { this.state.overlay = 'ranking'; this.save(); this.arm(); this.push(); });
    }
  }
  destroy() { clearTimeout(this.timer); clearTimeout(this.pushTimer); clearTimeout(this.early); this.dead = true; rooms.delete(this.id); }

  // ---------- participantes ----------
  addPlayer(p) { this.players.set(p.id, p); this.push(); }
  setTeam(pid, team) {
    const p = this.players.get(pid);
    if (!p || this.state.phase !== 'lobby' || !this.ev.config.teams.includes(team)) return;
    p.team = team; run('UPDATE players SET team=? WHERE id=?', team, pid); this.push();
  }
  // Quien entró antes de que hubiera equipos, o tenía uno que ya no existe, va al que menos gente tenga.
  assignTeams() {
    const { teams } = this.ev.config;
    if (!teams.length) return;
    const n = new Map(teams.map((t) => [t, 0]));
    for (const p of this.players.values()) if (n.has(p.team)) n.set(p.team, n.get(p.team) + 1);
    for (const p of this.players.values()) if (!n.has(p.team)) { const t = teams.reduce((a, b) => (n.get(b) < n.get(a) ? b : a)); n.set(t, n.get(t) + 1); this.setTeam(p.id, t); }
  }
  removePlayer(pid) {
    if (!this.players.delete(pid)) return;
    this.answers.delete(pid);
    this.seen.delete(pid);
    if (this.state.buzz) { this.state.buzz = this.state.buzz.filter((x) => x !== pid); this.save(); }
    run('DELETE FROM players WHERE id=?', pid);
    for (const s of this.sockets) if (s.playerId === pid) this.expel(s);
  }
  expel(s) { s.playerId = null; s.last = null; s.ws.send('{"t":"gone"}'); }
  connected() { return new Set([...this.sockets].map((s) => s.playerId).filter(Boolean)); }

  // ---------- control del anfitrión ----------
  command(m) {
    const s = this.state;
    // Un doble toque en "Siguiente" llega con la secuencia antigua y se ignora.
    if (['start', 'next', 'go', 'reveal', 'draw', 'song', 'right', 'wrong'].includes(m.a) && m.seq !== s.seq) return;
    const bingo = this.item?.type === 'bingo' && s.phase === 'open', buzzed = this.item?.type === 'pulsador' && s.phase === 'open' && s.buzz.length;
    switch (m.a) {
      case 'start': if (s.phase === 'lobby') this.advance(); break;
      case 'next': if (s.phase === 'reveal' || (s.phase === 'open' && !s.deadline)) this.advance(); break;
      case 'go': { const it = this.playable.find((i) => i.id === m.id); if (it && s.phase !== 'end') this.begin(it); break; }
      case 'reveal': if (s.phase === 'open') this.reveal(); break;
      case 'overlay':
        if (s.phase === 'ready' || (s.phase === 'open' && s.deadline)) break;
        s.overlay = ['ranking', 'wall'].includes(m.v) && s.overlay !== m.v ? m.v : null;
        this.save(); this.arm(); break;
      case 'auto': this.saveConfig({ auto: m.v === true }); this.arm(); break;
      case 'sound': this.saveConfig({ sound: cleanSound({ ...this.ev.config.sound, ...(m.v && typeof m.v === 'object' ? m.v : {}) }) }); break;
      case 'end': if (this.live) this.set({ phase: 'end' }); break;
      case 'reset': this.reset(); break;
      case 'kick': this.removePlayer(String(m.id)); break;
      case 'hide':
        if (['text', 'nube'].includes(this.item?.type)) { s.hidden = [...new Set([...(s.hidden || []), String(m.id)])]; this.save(); }
        break;
      case 'draw': if (bingo && s.drawn < s.order.length) { s.drawn++; s.shown = false; s.overlay = null; s.seq++; this.save(); } break;
      case 'song': if (bingo && s.drawn) { s.shown = true; s.overlay = null; s.seq++; this.save(); } break;
      case 'right': if (buzzed) { s.winner = s.buzz[0]; this.reveal(); } break;
      case 'wrong': if (buzzed) { s.out.push(s.buzz.shift()); s.seq++; this.save(); } break;
    }
    this.push();
  }
  saveConfig(patch) {
    run('UPDATE events SET config=? WHERE id=?', JSON.stringify({ ...JSON.parse(get('SELECT config FROM events WHERE id=?', this.id).config), ...patch }), this.id);
    Object.assign(this.ev.config, patch);
  }
  set(patch) {
    this.state = { ...freshState(), played: this.state.played || [], seq: this.state.seq + 1, ...patch };
    this.save(); this.arm(); this.push();
  }
  // La siguiente que no se haya jugado: tras saltar adelante y atrás no se repite ninguna.
  nextItem() {
    const played = this.state.played || [];
    return this.playable.slice(this.playable.findIndex((i) => i.id === this.state.itemId) + 1).find((i) => !played.includes(i.id));
  }
  advance() {
    const it = this.nextItem();
    if (it) this.begin(it);
    else if (this.state.phase !== 'lobby') this.set({ phase: 'end' });
  }
  begin(it) {
    // Al volver a una prueba ya jugada se parte de cero (los puntos ganados se conservan).
    run('DELETE FROM answers WHERE item_id=?', it.id);
    this.answers = new Map();
    if (this.state.phase === 'lobby') this.assignTeams();
    const patch = { itemId: it.id, played: [...new Set([...(this.state.played || []), it.id])] };
    if (it.type === 'orden') { do patch.perm = shuffled(it.data.options.length); while (patch.perm.every((v, i) => v === i)); }
    if (it.type === 'pulsador') Object.assign(patch, { buzz: [], out: [], winner: null });
    if (it.type === 'bingo') Object.assign(patch, { order: shuffled(it.data.songs.length), round: this.state.seq + 1, block: {}, drawn: 0, shown: false, line: null, bingo: null });
    if (it.type === 'slide' || !INTRO_MS) return this.set({ ...patch, phase: 'open', deadline: it.data.time ? Date.now() + it.data.time * 1000 : null });
    // Si hay presentador, la cuenta atrás espera a que termine de leer la pregunta.
    const lee = this.speaks();
    const intro = Math.max(INTRO_MS, lee ? lectura({ item: { ...it.data, type: it.type }, index: this.playable.indexOf(it) + 1, total: this.playable.length }) : 0);
    this.set({ ...patch, phase: 'ready', intro, deadline: Date.now() + intro });
  }
  openItem() {
    const { seq: _, ...rest } = this.state;
    this.set({ ...rest, phase: 'open', deadline: this.item.data.time ? Date.now() + this.item.data.time * 1000 : null });
  }
  reveal() {
    if (this.dead || this.state.phase !== 'open') return;
    const s = this.state, it = this.item, d = it.data, x = d.double ? 2 : 1;
    this.prev = new Map(this.ranking().map((p) => [p.id, p.place]));
    tx(() => {
      const pay = (pid, points) => {
        const a = this.answers.get(pid);
        if (a) { a.points = points; run('UPDATE answers SET points=? WHERE item_id=? AND player_id=?', points, it.id, pid); }
        if (points) this.award(pid, points);
      };
      if (it.type === 'quiz') for (const p of this.players.values()) {
        const base = this.answers.get(p.id)?.points || 0;
        p.streak = base ? p.streak + 1 : 0;
        run('UPDATE players SET streak=? WHERE id=?', p.streak, p.id);
        if (base) pay(p.id, (base + streakBonus(p.streak)) * x);
      }
      if (it.type === 'numero') { const ids = [...this.answers.keys()], pts = nearPoints(ids.map((i) => this.answers.get(i).value), d.answer); ids.forEach((pid, i) => pay(pid, pts[i] * x)); }
      if (it.type === 'orden') for (const [pid, a] of this.answers) pay(pid, orderPoints(a.value, s.perm) * x);
      if (it.type === 'pulsador' && s.winner) this.award(s.winner, BUZZ_POINTS * x);
      this.state = { ...s, phase: 'reveal', deadline: null, overlay: null, seq: s.seq + 1 };
      this.save();
    });
    this.arm(); this.push();
  }
  award(pid, points) {
    const p = this.players.get(pid);
    if (!p) return;
    p.score += points;
    run('UPDATE players SET score=? WHERE id=?', p.score, pid);
  }
  reset() {
    run('DELETE FROM players WHERE event_id=?', this.id);
    this.players.clear(); this.answers.clear(); this.prev.clear();
    for (const s of this.sockets) if (s.playerId) this.expel(s);
    this.set({ played: [] });
  }

  // ---------- acciones del jugador ----------
  answer(pid, m) {
    const it = this.item, s = this.state;
    if (!it || s.phase !== 'open' || m.item !== it.id || this.answers.has(pid) || !this.players.has(pid)) return;
    const left = s.deadline ? s.deadline - Date.now() : 0;
    if (left < -200) return;
    let value = m.value, points = 0;
    if (it.type === 'quiz' || it.type === 'poll') {
      if (!Number.isInteger(value) || value < 0 || value >= it.data.options.length) return;
      if (it.type === 'quiz' && value === it.data.correct) points = quizPoints(left, it.data.time * 1000);
    } else if (it.type === 'numero') {
      value = number(value);
      if (value === null) return 'Escribe solo la cifra, por ejemplo 1665';
    } else if (it.type === 'orden') {
      const n = s.perm.length;
      if (!Array.isArray(value) || value.length !== n || new Set(value).size !== n || !value.every((v) => Number.isInteger(v) && v >= 0 && v < n)) return;
    } else if (it.type === 'text' || it.type === 'nube') {
      value = str(value, it.type === 'nube' ? 24 : 90);
      if (!value) return;
    } else return;
    run('INSERT INTO answers (item_id, player_id, value, points) VALUES (?,?,?,?)', it.id, pid, JSON.stringify(value), points);
    this.answers.set(pid, { value, points });
    this.closeEarly();
    this.push();
  }
  // Si ya han contestado todos no hace falta agotar el tiempo. A quien acaba de perder la conexión se le espera un poco.
  closeEarly(sure) {
    clearTimeout(this.early);
    if (this.dead || this.state.phase !== 'open' || !this.state.deadline || !this.answers.size) return;
    const on = this.connected();
    if (!on.size || [...on].some((pid) => !this.answers.has(pid))) return;
    let wait = 0;
    for (const pid of this.players.keys()) if (!on.has(pid) && !this.answers.has(pid)) wait = Math.max(wait, (this.seen.get(pid) || 0) + GRACE - Date.now());
    if (sure && wait <= 0) return this.reveal();
    this.early = setTimeout(() => this.closeEarly(true), wait > 0 ? wait : 700);
  }
  buzz(pid) {
    const s = this.state;
    if (this.item?.type !== 'pulsador' || s.phase !== 'open' || !this.players.has(pid) || s.buzz.includes(pid) || s.out.includes(pid)) return;
    s.buzz.push(pid);
    if (s.buzz.length === 1) { s.seq++; this.tell('screen', { t: 'buzz' }); }
    this.save(); this.push();
  }
  soundState(sock, m) { sock.sound = { on: m.on === true, voice: m.voice === true }; this.push(); }
  react(sock, v) {
    const now = Date.now();
    if (!Number.isInteger(v) || v < 0 || v > 3 || now - (sock.reacted || 0) < 250 || (this.state.phase === 'open' && this.state.deadline)) return;
    sock.reacted = now;
    this.tell('screen', { t: 'react', v });
  }
  tell(role, msg) { const m = JSON.stringify(msg); for (const s of this.sockets) if (s.role === role) s.ws.send(m); }
  claim(pid, m) {
    const it = this.item, s = this.state;
    if (it?.type !== 'bingo' || s.phase !== 'open' || !this.players.has(pid)) return null;
    if (s.drawn < (s.block?.[pid] || 0)) return 'Has cantado en falso. Espera un par de canciones para volver a cantar';
    const marks = new Set((Array.isArray(m.marks) ? m.marks : []).slice(0, BINGO_CELLS));
    const r = checkBingo(bingoCard(pid, it.id, it.data.songs.length), marks, new Set(s.order.slice(0, s.drawn)));
    const name = this.players.get(pid).name;
    // Cantar en falso cuesta: si no, bastaría con marcarlo todo y pulsar en cada canción.
    if (r.wrong) { (s.block ??= {})[pid] = s.drawn + 3; this.save(); return 'Has marcado alguna canción que todavía no ha sonado'; }
    if (r.full) {
      s.bingo = name; this.reveal(); this.award(pid, BINGO_POINTS);
      return `¡Bingo! +${BINGO_POINTS} puntos`;
    }
    if (r.line && !s.line) {
      s.line = name; this.award(pid, LINE_POINTS); this.save(); this.push(); this.tell('screen', { t: 'line' });
      return `¡Línea! +${LINE_POINTS} puntos`;
    }
    return s.line ? 'Aún no tienes el cartón completo' : 'Aún no tienes ninguna fila completa';
  }

  // ---------- vistas ----------
  ranking() {
    const list = [...this.players.values()].sort((a, b) => b.score - a.score || a.joined - b.joined);
    let place = 0;
    return list.map((p, i) => {
      if (!i || p.score !== list[i - 1].score) place = i + 1;
      return { id: p.id, name: p.name, team: p.team, avatar: p.avatar, score: p.score, place, up: (this.prev.get(p.id) ?? place) - place };
    });
  }
  teamRanking() {
    const by = new Map(this.ev.config.teams.map((t) => [t, []]));
    // Si se cambian los equipos con el concurso terminado, el resultado conserva los que jugaron.
    for (const p of this.players.values()) if (p.team) { if (!by.has(p.team)) by.set(p.team, []); by.get(p.team).push(p.score); }
    // Media por persona: un equipo grande no gana solo por ser más.
    let place = 0;
    return [...by].filter(([, s]) => s.length).map(([name, s]) => ({ name, members: s.length, score: Math.round(s.reduce((a, b) => a + b, 0) / s.length) }))
      .sort((a, b) => b.score - a.score).map((t, i, l) => { if (!i || t.score !== l[i - 1].score) place = i + 1; return { ...t, place }; });
  }
  views() {
    const s = this.state, it = this.item, d = it?.data, open = s.phase === 'open', done = s.phase === 'reveal', c = this.ev.config;
    const shown = it?.type === 'orden' && s.perm ? s.perm.map((i) => d.options[i]) : d?.options;
    const item = it && { id: it.id, type: it.type, text: d.text, image: d.image, time: d.time, double: d.double, unveil: d.unveil, unit: d.unit,
      // Durante la cuenta atrás nadie recibe las opciones: ni quien mire el código de la página.
      options: s.phase === 'ready' ? undefined : shown };
    const base = { phase: s.phase, overlay: s.overlay, seq: s.seq, title: this.ev.title, kind: this.ev.kind, code: this.ev.code, look: c.look,
      index: it ? this.playable.indexOf(it) + 1 : 0, total: this.playable.length, deadline: s.deadline, intro: s.intro || INTRO_MS, item, teams: c.teams };
    if (it?.type === 'bingo') Object.assign(base, { round: s.round, drawn: s.drawn, songTotal: d.songs.length, line: s.line, bingo: s.bingo });
    const who = (pid) => { const p = this.players.get(pid); return p && { name: p.name, team: p.team, avatar: p.avatar }; };
    if (it?.type === 'pulsador') Object.assign(base, { buzz: s.buzz.slice(0, 5).map(who).filter(Boolean), winner: who(s.winner) || null });
    const rank = this.ranking(), result = {}, visible = [...this.answers].filter(([pid]) => !s.hidden?.includes(pid));
    if (it && done) {
      if (it.type === 'quiz') result.correct = d.correct;
      if (it.type === 'quiz' || it.type === 'poll') result.counts = d.options.map((_, i) => [...this.answers.values()].filter((a) => a.value === i).length);
      if (it.type === 'numero' || it.type === 'pulsador') result.answer = d.answer;
      if (it.type === 'numero') result.near = [...this.answers].map(([pid, a]) => ({ ...who(pid), value: a.value, points: a.points })).sort((a, b) => Math.abs(a.value - d.answer) - Math.abs(b.value - d.answer)).slice(0, 5);
      if (it.type === 'orden') { result.solution = d.options; result.perfect = [...this.answers.values()].filter((a) => a.value.every((v, i) => s.perm[v] === i)).length; }
    }
    const texts = it?.type === 'text' || it?.type === 'nube' ? visible.map(([pid, a]) => ({ id: pid, name: this.players.get(pid)?.name, text: a.value })) : undefined;
    const teams = c.teams.length ? this.teamRanking() : undefined;
    const songs = it?.type === 'bingo' ? s.order.slice(0, s.drawn).map((i) => d.songs[i]) : undefined;
    const showRank = s.phase === 'end' || s.overlay === 'ranking';
    const shared = { ...base, ...result, count: this.players.size, answered: this.answers.size };

    const screen = () => ({ ...shared, sound: c.sound,
      people: s.phase === 'lobby' ? [...this.players.values()].slice(-48).reverse().map((p) => ({ name: p.name, avatar: p.avatar })) : undefined,
      wall: s.phase === 'lobby' || s.overlay === 'wall' ? this.wall : undefined,
      texts: done && it.type === 'text' ? texts.map(({ name, text }) => ({ name, text })) : undefined,
      cloud: done && it.type === 'nube' ? cloud(texts.map((t) => t.text)) : undefined,
      // En pantalla, el último título solo se ve cuando el anfitrión lo destapa.
      songs: songs?.slice(0, open && !s.shown ? -1 : undefined), shown: s.shown,
      ranking: showRank ? rank.slice(0, 8).map(({ id: _, ...p }) => p) : undefined, teamRanking: showRank ? teams : undefined });
    const host = () => {
      const on = this.connected(), next = this.nextItem();
      const teles = [...this.sockets].filter((x) => x.role === 'screen');
      return { ...shared, auto: c.auto, sound: c.sound, tele: { n: teles.length, on: teles.some((x) => x.sound?.on), voice: teles.some((x) => x.sound?.voice) }, texts, songs, shown: s.shown, wallCount: this.wall.length,
        correct: it?.type === 'quiz' ? d.correct : undefined, answer: d?.answer, solution: it?.type === 'orden' ? d.options : undefined,
        next: next ? { type: next.type, text: next.data.text } : null, skipped: this.items.length - this.playable.length,
        list: this.playable.map((i) => ({ id: i.id, type: i.type, text: i.data.text })),
        players: rank.map((p) => ({ ...p, on: on.has(p.id), done: this.answers.has(p.id) })), teamRanking: teams };
    };
    const places = new Map(rank.map((p) => [p.id, p.place]));
    const player = (pid) => {
      const p = this.players.get(pid), a = this.answers.get(pid);
      return { ...base, ...result, near: undefined, contrib: this.ev.contrib_token,
        // Solo al enseñar resultados: si cambiara a media pregunta, el móvil se redibujaría y borraría lo escrito.
        count: done || s.phase === 'end' ? this.players.size : undefined,
        me: { name: p.name, team: p.team, avatar: p.avatar, score: p.score, place: done || s.phase === 'end' ? places.get(pid) : undefined, answer: a?.value, points: done ? a?.points : undefined,
          streak: p.streak, buzz: s.buzz ? s.buzz.indexOf(pid) : undefined, out: s.out?.includes(pid), won: s.winner ? s.winner === pid : undefined },
        card: it?.type === 'bingo' && s.phase !== 'ready' ? bingoCard(pid, it.id, d.songs.length).map((i) => d.songs[i]) : undefined,
        teamRanking: s.phase === 'end' ? teams : undefined };
    };
    return { screen, host, player };
  }
  push() {
    if (this.pushTimer || this.dead) return;
    // Agrupa ráfagas: 200 personas contestando a la vez no son 200 envíos por pantalla.
    this.pushTimer = setTimeout(() => { this.pushTimer = null; this.flush(); }, 60);
  }
  flush() {
    const v = this.views(), memo = {};
    for (const s of this.sockets) {
      if (s.role === 'player' && !s.playerId) continue;
      const body = s.role === 'player' ? JSON.stringify(v.player(s.playerId)) : (memo[s.role] ??= JSON.stringify(v[s.role]()));
      if (body === s.last) continue;
      s.last = body;
      s.ws.send(`{"t":"state","now":${Date.now()},"s":${body}}`);
    }
  }
  attach(sock) { this.sockets.add(sock); this.push(); }
  detach(sock) {
    this.sockets.delete(sock);
    if (sock.playerId) { this.seen.set(sock.playerId, Date.now()); this.closeEarly(); }
    if (this.sockets.size) this.push(); else this.destroy(); // el estado está en disco; se recarga al volver
  }
}
