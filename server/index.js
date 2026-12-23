// Dobee Lobee online server: Colyseus rooms running the pure-JS sim (sim.js) authoritatively.
// Private friend rooms with a 4-letter code (the Colyseus roomId). Up to 4 humans. Bots default OFF (a 2-human room is a 1v1); the host can turn them on to fill empty seats.
// Clients send inputs only; the server steps the sim at 60 Hz and sends per-client snapshots at 20 Hz.
import http from 'node:http';
import { Server, Room, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { newMatch, mapOf, loadout, step, act, cpu, MAPS, THEMES, defaultTeams } from './sim.js';

const PORT = +(process.env.PORT || 2567);
const POST_MATCH_MS = +(process.env.POST_MATCH_MS || 8000);
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://phatanimal.github.io,http://localhost,http://127.0.0.1').split(',').map(s => s.trim()).filter(Boolean);
const originOk = o => !o || ORIGINS.some(a => o === a || o.startsWith(a + ':') || o.startsWith(a + '/'));
const TICK = 1 / 60, SNAP_EVERY = 3, MAX_HUMANS = 4;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no I/O/0/1
const codes = new Set();
const newCode = () => { for (let n = 0; n < 200; n++) { let c = ''; for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.random() * CODE_CHARS.length | 0]; if (!codes.has(c)) { codes.add(c); return c; } } return null; };
const clean = (s, n = 14) => String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, n) || 'Dobee';
const num = (v, lo, hi, d = 0) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const BOT_NAMES = ['Zib', 'Moxa', 'Kade', 'Pim'];
const FALLBACK_LOOK = m => ({ mask: m, helmet: 'gloss', jump: 'normal', skin: 'standard', staff: 'twisted', staffColor: '#7b3fa6' });
const MASKS = ['#b8fa49', '#ff4d5e', '#5fd3ff', '#ffd34d', '#c38bff', '#ff8bd1', '#ff9a3c', '#ffffff'];
const sanitizeLook = l => { if (!l || typeof l !== 'object') return null; const o = {}; for (const k of ['mask', 'helmet', 'jump', 'skin', 'staff', 'staffColor', 'universe']) if (typeof l[k] === 'string') o[k] = l[k].slice(0, 40); return o.mask ? o : null; };
// round floats so snapshots stay small
const R = v => typeof v === 'number' ? (Number.isInteger(v) ? v : Math.round(v * 1000) / 1000) : v;
const FSKIP = new Set(['kit', 'name', 'cpu', 'spells', 'muzzle']);
const packF = f => { const o = {}; for (const k in f) { if (FSKIP.has(k)) continue; const v = f[k]; o[k] = v && typeof v === 'object' ? JSON.parse(JSON.stringify(v, (_, x) => R(x))) : R(v); } o.lock = f.lock || null; o.lookId = f.lookId || null; o.lookT = R(f.lookT || 0); o.losT = R(f.losT || 0); o.team = f.team ?? null; return o; };
const packShot = s => { const o = {}; for (const k in s) o[k] = R(s[k]); return o; };

const BAD = /\b(fuck|shit|asshole|bitch|cunt|nigger|nigga|faggot|retard|whore|slut|cock|dick|piss|bastard)[a-z]*\b/gi;
const stripHtml = s => String(s || '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '');
const cleanChat = s => stripHtml(s).replace(/\s+/g, ' ').trim().slice(0, 140).replace(BAD, m => '*'.repeat(Math.min(8, m.length)));


class DobeeRoom extends Room {
  maxClients = MAX_HUMANS;
  onAuth(client, options, ctx) {
    const h = ctx?.headers; const origin = h && (typeof h.get === 'function' ? h.get('origin') : h.origin);
    if (!originOk(origin)) throw new Error('origin not allowed');
    return true;
  }
  onCreate(options) {
    const code = newCode(); if (!code) throw new Error('no free room code'); this.roomId = code; this.code = code;
    this.autoDispose = true; this.phase = 'lobby'; this.players = new Map();   // sessionId -> { name, look, power, slot, host, ready }
    this.size = MAPS[options.size] ? options.size : 'small'; this.arena = THEMES[options.arena] ? options.arena : 'field'; this.bots = false; this.mode = options.mode === 'teams' ? 'teams' : 'ffa';
    this.chat = []; this.chatN = 0;
    this.matchGen = 0; this.overSent = false; this.endAt = 0; this.rematch = new Set(); this.autoStartTimer = null;
    this.botLooks = Array.isArray(options.botLooks) ? options.botLooks.map(sanitizeLook).filter(Boolean).slice(0, 4) : [];
    this.setMetadata({ code, phase: 'lobby' });
    this.onMessage('in', (c, msg) => this.onInput(c, msg));
    this.onMessage('start', c => { const p = this.players.get(c.sessionId); if (p?.host && (this.phase === 'lobby' || (this.phase === 'match' && this.match?.over))) this.startMatch(); });
    this.onMessage('rematch', c => this.onRematch(c));
    this.onMessage('toLobby', c => this.onToLobby(c));
    this.onMessage('settings', (c, msg) => { const p = this.players.get(c.sessionId); if (!p?.host || this.phase !== 'lobby') return; if (MAPS[msg?.size]) this.size = msg.size; if (THEMES[msg?.arena]) this.arena = msg.arena; if (typeof msg?.bots === 'boolean') this.bots = msg.bots; if (msg?.mode === 'teams' || msg?.mode === 'ffa') this.mode = msg.mode; this.sendLobby(); });
    this.onMessage('look', (c, msg) => { const p = this.players.get(c.sessionId); if (!p || this.phase !== 'lobby') return; const l = sanitizeLook(msg?.look); if (l) p.look = l; if (msg?.name) p.name = clean(msg.name); this.sendLobby(); });
    this.onMessage('ping', (c, msg) => c.send('pong', { t: msg?.t }));
    this.onMessage('chat', (c, msg) => this.onChat(c, msg));
    this.setSimulationInterval(dt => this.tick(dt / 1000), TICK * 1000);
    console.log(`[room ${code}] created ${this.size}/${this.arena}`);
  }
  onJoin(client, options) {
    const used = new Set([...this.players.values()].map(p => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const host = this.players.size === 0;
    this.players.set(client.sessionId, { name: clean(options.name), look: sanitizeLook(options.look) || FALLBACK_LOOK(MASKS[slot]), power: num(options.power, 0, 100, 50), slot, host, inputs: { x: 0, z: 0, ax: 0, az: 0 }, acts: [], seq: 0 });
    console.log(`[room ${this.code}] join ${client.sessionId} slot ${slot} (${this.players.size} humans)`);
    this.sendLobby();
    if (this.rematch.size) this.sendRematch();
    if (this.players.size >= MAX_HUMANS && this.phase === 'lobby' && !this.autoStartTimer) {
      // Short delay so the 4th client finishes registering room.onMessage handlers before 'start' arrives.
      this.autoStartTimer = this.clock.setTimeout(() => {
        this.autoStartTimer = null;
        if (this.phase === 'lobby' && this.players.size >= MAX_HUMANS) this.startMatch();
      }, 150);
    }
  }
  async onLeave(client, consented) {
    const p = this.players.get(client.sessionId); if (!p) return;
    if (!consented && this.phase === 'match' && this.match && !this.match.over) {
      try {
        p.away = true; await this.allowReconnection(client, 20); p.away = false;
        console.log(`[room ${this.code}] ${client.sessionId} reconnected`);
        if (this.phase === 'match' && this.match) client.send('start', this.startMsg(client.sessionId));
        else client.send('lobby', this.lobbyMsg());
        return;
      } catch {}
    }
    this.players.delete(client.sessionId);
    const hadRematch = this.rematch.delete(client.sessionId);
    if (this.match && this.phase === 'match') { const i = p.mi ?? p.slot; const f = this.match.f[i]; if (f) { f.cpu = true; this.brains[i] = this.brains[i] || { delay: 0.95, dodge: 0.4, charge: 0.3, strafe: 1 }; } }
    if (p.host) { const next = [...this.players.values()].sort((a, b) => a.slot - b.slot)[0]; if (next) next.host = true; }
    console.log(`[room ${this.code}] leave ${client.sessionId} (${this.players.size} humans)`);
    this.sendLobby();
    if (hadRematch || this.rematch.size) { this.sendRematch(); this.maybeStartRematch(); }
  }
  onDispose() {
    if (this.autoStartTimer) { try { this.autoStartTimer.clear(); } catch {} this.autoStartTimer = null; }
    codes.delete(this.code); console.log(`[room ${this.code}] disposed`);
  }

  lobbyMsg() {
    return { code: this.code, phase: this.phase, size: this.size, arena: this.arena, bots: !!this.bots, mode: this.mode || 'ffa', chat: this.chat,
      players: [...this.players.entries()].map(([sid, p]) => ({ sid, name: p.name, slot: p.slot, host: p.host, mask: p.look.mask })).sort((a, b) => a.slot - b.slot) };
  }
  sendLobby() { this.setMetadata({ code: this.code, phase: this.phase }); this.broadcast('lobby', this.lobbyMsg()); }

  rematchMsg() {
    return { ready: [...this.rematch], count: this.rematch.size, total: this.players.size, canStart: this.bots || this.players.size >= 2 };
  }
  sendRematch() { this.broadcast('rematch', this.rematchMsg()); }

  onRematch(client) {
    if (!this.players.has(client.sessionId)) return;
    const canVote = this.phase === 'lobby' || (this.phase === 'match' && this.match?.over);
    if (!canVote) return;
    this.rematch.add(client.sessionId);
    if (this.endAt) this.endAt = Math.max(this.endAt, Date.now() + POST_MATCH_MS);
    this.sendRematch();
    this.maybeStartRematch();
  }
  maybeStartRematch() {
    if (!this.players.size) return;
    if (!this.bots && this.players.size < 2) return;
    const canStart = this.phase === 'lobby' || (this.phase === 'match' && this.match?.over);
    if (!canStart) return;
    for (const sid of this.players.keys()) if (!this.rematch.has(sid)) return;
    this.startMatch();
  }
  onToLobby(client) {
    if (!this.players.has(client.sessionId)) return;
    if (this.phase === 'match' && this.match?.over) this.returnToLobby(false);
    else if (this.rematch.delete(client.sessionId)) this.sendRematch();
  }
  returnToLobby(keepRematch = false) {
    this.endAt = 0; this.overSent = false; this.phase = 'lobby'; this.match = null;
    if (!keepRematch && this.rematch.size) { this.rematch.clear(); this.sendRematch(); }
    if (this.players.size < MAX_HUMANS) this.unlock();
    this.sendLobby();
  }

  startMatch() {
    const canStart = this.phase === 'lobby' || (this.phase === 'match' && this.match?.over);
    if (!canStart || !this.players.size) return;
    const list = [...this.players.values()].sort((a, b) => a.slot - b.slot);
    if (!this.bots && list.length < 2) return;   // 1v1+ needs at least two humans when bots are off
    if (this.autoStartTimer) { try { this.autoStartTimer.clear(); } catch {} this.autoStartTimer = null; }
    const map = mapOf(this.size, this.arena);
    const taken = new Set(), pool = [...this.botLooks.map(l => l.mask), ...MASKS];
    const paint = (look, i) => { look = { ...look }; if (taken.has(look.mask)) look.mask = pool.find(m => !taken.has(m)) || look.mask; taken.add(look.mask); return look; };
    const seats = this.bots
      ? [0, 1, 2, 3].map(i => { const h = list.find(p => p.slot === i); const look = paint(h ? h.look : (this.botLooks[i] || FALLBACK_LOOK(MASKS[i])), i);
          return { slot: i, human: !!h, name: h ? h.name : BOT_NAMES[i], look, power: h ? h.power : 20 + Math.random() * 65 }; })
      : list.map((h, i) => ({ slot: i, human: true, name: h.name, look: paint(h.look, i), power: h.power }));
    if (this.bots) list.forEach(p => { p.mi = p.slot; });
    else list.forEach((p, i) => { p.mi = i; });
    const kits = seats.map(s => loadout(s.power, map));
    const mode = this.mode === 'teams' ? 'teams' : 'ffa';
    const teams = mode === 'teams' ? defaultTeams(seats.length) : undefined;
    this.match = newMatch(map, kits, seats.map(s => s.name), seats.map(s => !s.human), { mode, teams });
    this.brains = this.match.f.map(() => ({ delay: 0.95 * (0.85 + Math.random() * 0.3), dodge: 0.4, charge: 0.3, strafe: Math.random() < 0.5 ? 1 : -1 }));
    this.seats = seats; this.matchGen++; this.matchId = `${this.code}-${this.matchGen}-${Date.now().toString(36)}`;
    this.frame = 0; this.evBuf = []; this.shotN = 0; this.endAt = 0; this.overSent = false; this.rematch.clear();
    for (const p of this.players.values()) { p.inputs = { x: 0, z: 0, ax: 0, az: 0 }; p.acts = []; p.seq = 0; }
    this.phase = 'match'; this.lock(); this.sendLobby();
    for (const c of this.clients) c.send('start', this.startMsg(c.sessionId));
    console.log(`[room ${this.code}] match ${this.matchId} (gen ${this.matchGen}) start: ${seats.map(s => (s.human ? 'H:' : 'B:') + s.name).join(', ')}`);
  }
  startMsg(sid) {
    const p = this.players.get(sid);
    return {
      matchId: this.matchId, gen: this.matchGen, size: this.size, arena: this.arena, mode: this.match?.mode || this.mode || 'ffa',
      teams: (this.match?.f || []).map(f => f.team),
      spawns: (this.match?.f || []).map(f => ({ x: R(f.x), y: R(f.y), z: R(f.z), fx: R(f.fx), fz: R(f.fz) })),
      you: p ? (p.mi ?? p.slot) : -1,
      seats: this.seats.map(s => ({ ...s, human: s.human, team: this.match?.f[s.slot]?.team ?? null })),
      seed: this.match.seed,
    };
  }

  onChat(client, msg) {
    const p = this.players.get(client.sessionId); if (!p) return;
    const now = Date.now(); if (p.lastChat && now - p.lastChat < 1000) return;
    const text = cleanChat(msg?.text); if (!text) return;
    p.lastChat = now;
    const line = { id: ++this.chatN, name: p.name, slot: p.mi ?? p.slot, text, t: now };
    this.chat.push(line); if (this.chat.length > 80) this.chat.shift();
    this.broadcast('chat', line);
  }
  onInput(client, msg) {
    const p = this.players.get(client.sessionId); if (!p || !msg || this.phase !== 'match' || !this.match || this.match.over) return;
    // Drop stale in-flight inputs from an earlier match so they can never poison p.seq or actions for the new match.
    if ((msg.gen | 0) !== this.matchGen) return;
    const seq = msg.seq | 0; if (seq <= p.seq) return;
    p.seq = seq; p.inputs = { x: num(msg.x, -1, 1), z: num(msg.z, -1, 1), ax: num(msg.ax, -1, 1), az: num(msg.az, -1, 1) };
    if (Array.isArray(msg.acts)) for (const a of msg.acts.slice(0, 8)) if (a && typeof a.a === 'string') p.acts.push(a);
    if (p.acts.length > 24) p.acts.splice(0, p.acts.length - 24);   // rate limit
  }
  tick(dt) {
    const m = this.match; if (this.phase !== 'match' || !m) return;
    if (m.over) {
      if (!this.overSent) { this.overSent = true; this.snapshot(); }
      if (!this.endAt) { this.endAt = Date.now() + POST_MATCH_MS; console.log(`[room ${this.code}] match over, winner ${m.winner}`); }
      if (this.endAt && Date.now() > this.endAt) this.returnToLobby(true);
      return;
    }
    dt = Math.min(Math.max(dt, 0), 0.05);
    const bySlot = new Map([...this.players.values()].map(p => [p.slot, p]));
    // queued discrete actions (jump / dash / charge / release / spell / deflect / lock) for human seats
    for (const p of bySlot.values()) { const f = m.f[p.mi ?? p.slot]; if (!f || f.cpu) continue;
      while (p.acts.length) { const a = p.acts.shift(); if (!['jump', 'dash', 'charge', 'release', 'cast', 'spell', 'fire', 'deflect', 'smash', 'autofire'].includes(a.a)) continue;
        if (a.mz && Number.isFinite(+a.mz.x) && Math.hypot(a.mz.x - f.x, a.mz.y - (f.y + 1.4), a.mz.z - f.z) < 3) f.muzzle = { x: +a.mz.x, y: +a.mz.y, z: +a.mz.z }; else f.muzzle = null;
        const arg = a.arg && Number.isFinite(+a.arg.x) ? { x: +a.arg.x, y: a.arg.y === undefined ? undefined : +a.arg.y, z: +a.arg.z } : undefined;
        act(m, f, a.a, arg); } }
    const h = dt / 2;   // same 2 substeps per frame as the offline client
    for (let k = 0; k < 2; k++) {
      step(m, m.f.map((f, i) => { const p = [...bySlot.values()].find(q => (q.mi ?? q.slot) === i); return !f.cpu && p ? (p.away ? { x: 0, z: 0, ax: p.inputs.ax || 0, az: p.inputs.az || 0 } : p.inputs) : cpu(m, f, this.brains[i], h); }), h);
      for (const f of m.f) f.muzzle = null;
    }
    for (const sh of m.shots) if (sh.sid === undefined) sh.sid = ++this.shotN;
    if (m.events.length) { this.evBuf.push(...m.events.map(e => { const o = {}; for (const k in e) o[k] = R(e[k]); return o; })); m.events.length = 0; }
    if (++this.frame % SNAP_EVERY === 0 || m.over) {
      if (m.over) this.overSent = true;
      this.snapshot();
    }
    if (m.over && !this.endAt) { this.endAt = Date.now() + POST_MATCH_MS; console.log(`[room ${this.code}] match over, winner ${m.winner}`); }
  }
  snapshot() {
    const m = this.match, ev = this.evBuf; this.evBuf = [];
    const base = { gen: this.matchGen, t: R(m.t), clock: R(m.clock), pause: R(m.pause), cur: m.cur, mods: m.mods, over: m.over, winner: m.winner, winnerTeam: m.winnerTeam ?? null, mode: m.mode || 'ffa', elim: m.elim, warned: !!m.warned, shrinking: !!m.shrinking,
      schedule: m.schedule, pickups: m.pickups.map(packShot), shots: m.shots.map(packShot), f: m.f.map(packF), ev };
    for (const c of this.clients) { const p = this.players.get(c.sessionId); c.send('s', { ...base, ack: p ? p.seq : 0, st: Date.now() }); }
  }
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  const cors = { 'Access-Control-Allow-Origin': originOk(origin) && origin ? origin : ORIGINS[0], 'Vary': 'Origin', 'Cache-Control': 'no-store' };
  if (req.url === '/healthz' || req.url === '/' || req.url.startsWith('/healthz?')) {
    res.writeHead(200, { 'Content-Type': 'application/json', ...cors }); res.end(JSON.stringify({ ok: true, game: 'dobee-lobee', rooms: codes.size, up: Math.round(process.uptime()) })); return;
  }
  res.writeHead(404, cors); res.end('not found');
});
matchMaker.controller.getCorsHeaders = req => { const o = req.headers?.origin; return { 'Access-Control-Allow-Origin': originOk(o) && o ? o : ORIGINS[0], 'Vary': 'Origin' }; };
const game = new Server({ transport: new WebSocketTransport({ server, pingInterval: 5000, pingMaxRetries: 4 }) });
game.define('dobee', DobeeRoom);
game.listen(PORT, '0.0.0.0').then(() => console.log(`Dobee Lobee server on :${PORT} (origins: ${ORIGINS.join(' ')})`));
