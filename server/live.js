import { createHash, randomInt } from 'node:crypto';
import { all, get, run, tx } from './db.js';
import { issue, str, BINGO_CELLS, BINGO_COLS, BINGO_ROWS } from './items.js';

export const LINE_POINTS = 500, BINGO_POINTS = 2000;
export const freshState = () => ({ phase: 'lobby', itemId: null, overlay: null, deadline: null, seq: 0 });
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

class Room {
  constructor(ev) {
    this.id = ev.id;
    this.sockets = new Set();
    this.state = JSON.parse(ev.state);
    this.answers = new Map();
    this.players = new Map(all('SELECT * FROM players WHERE event_id=? ORDER BY joined', ev.id).map((p) => [p.id, { ...p }]));
    this.reload(ev);
    if (this.item) for (const a of all('SELECT * FROM answers WHERE item_id=?', this.item.id)) this.answers.set(a.player_id, { value: JSON.parse(a.value), points: a.points });
    this.arm();
  }

  reload(ev = get('SELECT * FROM events WHERE id=?', this.id)) {
    this.ev = { ...ev, config: JSON.parse(ev.config) };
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
  get live() { return this.state.phase === 'open' || this.state.phase === 'reveal'; }

  save() { run('UPDATE events SET state=? WHERE id=?', JSON.stringify(this.state), this.id); }
  arm() {
    clearTimeout(this.timer);
    if (this.state.phase === 'open' && this.state.deadline) this.timer = setTimeout(() => this.reveal(), Math.max(0, this.state.deadline - Date.now()) + 250);
  }
  destroy() { clearTimeout(this.timer); clearTimeout(this.pushTimer); this.dead = true; rooms.delete(this.id); }

  // ---------- participantes ----------
  addPlayer(p) { this.players.set(p.id, p); this.push(); }
  removePlayer(pid) {
    if (!this.players.delete(pid)) return;
    this.answers.delete(pid);
    run('DELETE FROM players WHERE id=?', pid);
    for (const s of this.sockets) if (s.playerId === pid) this.expel(s);
  }
  expel(s) { s.playerId = null; s.last = null; s.ws.send('{"t":"gone"}'); }
  connected() { return new Set([...this.sockets].map((s) => s.playerId).filter(Boolean)); }

  // ---------- control del anfitrión ----------
  command(m) {
    const s = this.state;
    // Un doble toque en "Siguiente" llega con la secuencia antigua y se ignora.
    if (['start', 'next', 'reveal', 'draw', 'song'].includes(m.a) && m.seq !== s.seq) return;
    const bingo = this.item?.type === 'bingo' && s.phase === 'open';
    switch (m.a) {
      case 'start': if (s.phase === 'lobby') this.advance(); break;
      case 'next': if (this.live) this.advance(); break;
      case 'reveal': if (s.phase === 'open') this.reveal(); break;
      case 'overlay':
        if (s.phase === 'open' && s.deadline) break;
        s.overlay = ['ranking', 'wall'].includes(m.v) && s.overlay !== m.v ? m.v : null;
        this.save(); break;
      case 'end': if (this.live) this.set({ phase: 'end' }); break;
      case 'reset': this.reset(); break;
      case 'kick': this.removePlayer(String(m.id)); break;
      case 'hide':
        if (this.item?.type === 'text') { s.hidden = [...new Set([...(s.hidden || []), String(m.id)])]; this.save(); }
        break;
      case 'draw': if (bingo && s.drawn < s.order.length) { s.drawn++; s.shown = false; s.seq++; this.save(); } break;
      case 'song': if (bingo && s.drawn) { s.shown = true; s.seq++; this.save(); } break;
    }
    this.push();
  }
  set(patch) {
    this.state = { ...freshState(), seq: this.state.seq + 1, ...patch };
    this.save(); this.arm();
  }
  advance() {
    const at = this.playable.findIndex((i) => i.id === this.state.itemId);
    const it = this.playable[at + 1];
    if (!it) { if (this.state.phase !== 'lobby') this.set({ phase: 'end' }); return; }
    this.answers = new Map();
    const patch = { phase: 'open', itemId: it.id };
    if (it.data.time) patch.deadline = Date.now() + it.data.time * 1000;
    if (it.type === 'bingo') {
      const order = it.data.songs.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = randomInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
      Object.assign(patch, { order, drawn: 0, shown: false, line: null, bingo: null });
    }
    this.set(patch);
  }
  reveal() {
    if (this.dead || this.state.phase !== 'open') return;
    tx(() => {
      if (this.item?.type === 'quiz') for (const [pid, a] of this.answers) if (a.points) this.award(pid, a.points);
      this.state = { ...this.state, phase: 'reveal', deadline: null, overlay: null, seq: this.state.seq + 1 };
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
    this.players.clear(); this.answers.clear();
    for (const s of this.sockets) if (s.playerId) this.expel(s);
    this.set({});
  }

  // ---------- acciones del jugador ----------
  answer(pid, m) {
    const it = this.item, s = this.state;
    if (!it || s.phase !== 'open' || m.item !== it.id || this.answers.has(pid) || !this.players.has(pid)) return;
    const left = s.deadline ? s.deadline - Date.now() : 0;
    if (left < -200) return;
    let value, points = 0;
    if (it.type === 'quiz' || it.type === 'poll') {
      value = m.value;
      if (!Number.isInteger(value) || value < 0 || value >= it.data.options.length) return;
      if (it.type === 'quiz' && value === it.data.correct) points = quizPoints(left, it.data.time * 1000);
    } else if (it.type === 'text') {
      value = str(m.value, 90);
      if (!value) return;
    } else return;
    run('INSERT INTO answers (item_id, player_id, value, points) VALUES (?,?,?,?)', it.id, pid, JSON.stringify(value), points);
    this.answers.set(pid, { value, points });
    if ([...this.connected()].every((c) => this.answers.has(c))) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.reveal(), 700);
    }
    this.push();
  }
  claim(pid, m) {
    const it = this.item, s = this.state;
    if (it?.type !== 'bingo' || s.phase !== 'open' || !this.players.has(pid)) return null;
    const marks = new Set((Array.isArray(m.marks) ? m.marks : []).slice(0, BINGO_CELLS));
    const r = checkBingo(bingoCard(pid, it.id, it.data.songs.length), marks, new Set(s.order.slice(0, s.drawn)));
    const name = this.players.get(pid).name;
    if (r.full) {
      s.bingo = name; this.award(pid, BINGO_POINTS); this.reveal();
      return `¡Bingo! +${BINGO_POINTS} puntos`;
    }
    if (r.line && !s.line) {
      s.line = name; this.award(pid, LINE_POINTS); this.save(); this.push();
      return `¡Línea! +${LINE_POINTS} puntos`;
    }
    if (r.wrong) return 'Has marcado alguna canción que todavía no ha sonado';
    return s.line ? 'Aún no tienes el cartón completo' : 'Aún no tienes ninguna fila completa';
  }

  // ---------- vistas ----------
  ranking() {
    const list = [...this.players.values()].sort((a, b) => b.score - a.score || a.joined - b.joined);
    let place = 0;
    return list.map((p, i) => { if (!i || p.score !== list[i - 1].score) place = i + 1; return { id: p.id, name: p.name, team: p.team, score: p.score, place }; });
  }
  teamRanking() {
    const by = new Map(this.ev.config.teams.map((t) => [t, []]));
    for (const p of this.players.values()) by.get(p.team)?.push(p.score);
    // Media por persona: un equipo grande no gana solo por ser más.
    return [...by].filter(([, s]) => s.length).map(([name, s]) => ({ name, members: s.length, score: Math.round(s.reduce((a, b) => a + b, 0) / s.length) }))
      .sort((a, b) => b.score - a.score).map((t, i) => ({ ...t, place: i + 1 }));
  }
  views() {
    const s = this.state, it = this.item, d = it?.data, open = s.phase === 'open';
    const item = it && { id: it.id, type: it.type, text: d.text, image: d.image, options: d.options, time: d.time };
    const base = { phase: s.phase, overlay: s.overlay, seq: s.seq, title: this.ev.title, kind: this.ev.kind, code: this.ev.code,
      index: it ? this.playable.indexOf(it) + 1 : 0, total: this.playable.length, deadline: s.deadline, item, teams: this.ev.config.teams };
    if (it?.type === 'bingo') Object.assign(base, { drawn: s.drawn, songTotal: d.songs.length, line: s.line, bingo: s.bingo });
    const rank = this.ranking(), result = {};
    if (it && s.phase === 'reveal') {
      if (it.type === 'quiz') result.correct = d.correct;
      if (d.options) result.counts = d.options.map((_, i) => [...this.answers.values()].filter((a) => a.value === i).length);
    }
    const texts = it?.type === 'text' ? [...this.answers].filter(([pid]) => !s.hidden?.includes(pid)).map(([pid, a]) => ({ id: pid, name: this.players.get(pid)?.name, text: a.value })) : undefined;
    const teams = this.ev.config.teams.length ? this.teamRanking() : undefined;
    const songs = it?.type === 'bingo' ? s.order.slice(0, s.drawn).map((i) => d.songs[i]) : undefined;
    const showRank = s.phase === 'end' || s.overlay === 'ranking';
    const shared = { ...base, ...result, count: this.players.size, answered: this.answers.size };

    const screen = () => ({ ...shared,
      names: s.phase === 'lobby' ? [...this.players.values()].slice(-60).map((p) => p.name) : undefined,
      wall: s.phase === 'lobby' || s.overlay === 'wall' ? this.wall : undefined,
      texts: open ? undefined : texts?.map(({ name, text }) => ({ name, text })),
      // En pantalla, el último título solo se ve cuando el anfitrión lo destapa.
      songs: songs?.slice(0, open && !s.shown ? -1 : undefined), shown: s.shown,
      ranking: showRank ? rank.slice(0, 8).map(({ id: _, ...p }) => p) : undefined, teamRanking: showRank ? teams : undefined });
    const host = () => {
      const on = this.connected(), next = this.playable[this.playable.indexOf(it) + 1];
      return { ...shared, correct: it?.type === 'quiz' ? d.correct : undefined, texts, songs, shown: s.shown, wallCount: this.wall.length,
        next: next ? { type: next.type, text: next.data.text } : null, skipped: this.items.length - this.playable.length,
        players: rank.map((p) => ({ ...p, on: on.has(p.id), done: this.answers.has(p.id) })), teamRanking: teams };
    };
    const places = new Map(rank.map((p) => [p.id, p.place]));
    const player = (pid) => {
      const p = this.players.get(pid), a = this.answers.get(pid);
      return { ...base, ...result, contrib: this.ev.contrib_token, count: s.phase === 'lobby' ? undefined : this.players.size,
        me: { name: p.name, team: p.team, score: p.score, place: places.get(pid), answer: a?.value, points: open ? undefined : a?.points },
        card: it?.type === 'bingo' ? bingoCard(pid, it.id, d.songs.length).map((i) => d.songs[i]) : undefined,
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
    if (this.sockets.size) this.push(); else this.destroy(); // el estado está en disco; se recarga al volver
  }
}
