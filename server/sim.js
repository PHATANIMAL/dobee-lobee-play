// Dobee Lobee: pure game simulation (no DOM / no Three.js) so the same code can run
// on an authoritative server later. Units are metres and seconds; y is up; the platform
// top is y = 0 and spans |x| <= w/2, |z| <= d/2.

// Sizes in metres (1 unit = 1 m). Large is ~two football fields end to end (220 x 98); Medium ~70%, Small ~45%.
// v4 "bigger arena": every side doubled from v3 (50x22 / 77x34 / 110x49). Walk/dash/shot range grew ~20-25% so
// crossing the field stays quick; launch pads and bot dashes close the rest of the distance.
export const MAPS = {
  small:  { id: 'small',  name: 'Small',  label: 'Football field',     w: 100, d: 44, walk: 11,   dash: 29, shotV: 33, shotLife: 1.2,  push: 1.4,  rScale: 1.4,  margin: 5,   pickups: 2, dropEvery: 10 },
  medium: { id: 'medium', name: 'Medium', label: 'Big field',          w: 154, d: 68, walk: 13,   dash: 33, shotV: 37, shotLife: 1.35, push: 1.6,  rScale: 1.6,  margin: 6.5, pickups: 3, dropEvery: 9 },
  large:  { id: 'large',  name: 'Large',  label: 'Two football fields', w: 220, d: 98, walk: 15,   dash: 37, shotV: 41, shotLife: 1.5,  push: 1.85, rScale: 1.85, margin: 8.5, pickups: 3, dropEvery: 8 },
};
// Combat: every Dobee has 100 HP and ONE life (no respawns). 0 HP or falling off = out (explodes into the black hole).
// Staff burst: a tap does CHARGE.tap damage; holding charges in discrete 1-second steps of +CHARGE.step (5 -> 24 -> 43 -> 62 -> 81 -> 100).
export const CHARGE = { tap: 5, step: 19, stepTime: 1, max: 100, slow: 0.5, tapCool: 0.16, chargedCool: 0.6 };
// Game feel (all tunable in one place). v4 "slower and floatier": ~17% slower movement and spells, lower gravity with a
// matching jump speed so jump height stays ~5.6 m (hang time 1.23 s -> ~1.47 s), capped fall speed, gentler knockback arcs.
// Walking accelerates/decelerates (accel/decel m/s^2), reverses faster (turn x), and keeps some air control (air x).
export const PACE = { move: 0.68, dash: 0.83, shot: 2.0, gravity: 17, jumpV: 14.2, maxFall: 16, kb: 1.0, kbLift: 0.8, padTime: 1.12,
  accel: 55, decel: 65, turn: 1.8, air: 0.45, airDrift: 0.15 };
// AoE: every spell explodes (direct hit, cover/ground impact, the aimed point, or end of flight). Radius grows with the
// charge: ~1 m for a 5-damage tap up to maxR at 100. Splash falls off linearly from full at the centre to `edge` (30%) at
// the rim; cover (hills, trucks, tower, rocks, Neo walls/pods/decks) blocks splash (line of sight from the blast centre).
// The direct-hit target takes full damage once (it is excluded from its own splash). Self-damage is off by default.
export const AOE = { minR: 1.0, maxR: 8.0, edge: 0.3, self: false, kb: 0.9, assist: 0.4, assistR: 6 };
export const aoeRadius = dmg => AOE.minR + (AOE.maxR - AOE.minR) * Math.max(0, Math.min(1, (dmg - CHARGE.tap) / (CHARGE.max - CHARGE.tap)));
// Sudden collapse: no timer is shown; after shrinkAt seconds the arena edge collapses to shrinkTo of its size over shrinkDur.
export const RULES = { dmgMul: 1.4, dogpile: 4, kbFresh: 0.6, kbSpent: 1.4, ledgeGuard: true, shrinkAt: 120, shrinkWarn: 8, shrinkDur: 10, shrinkTo: 0.5, hp: 100, waveDamage: 10, gravity: PACE.gravity, jumpV: PACE.jumpV, fallY: -14, respawnSafe: 1.4, lockTime: 2.0, lookCone: 18, assistCone: 40 };
// Spells. 'burst' is the staff burst (slider-tuned). 'wave' is a short-range shockwave that pushes everyone nearby outward.
// Only Season 2 (feature flag) lets a Dobee carry both and toggle with Switch Spell.
// Power-ups drop from the sky at intervals (glowing pickups). Only two: GIANT and TINY. Picking one replaces the other.
// dealt / taken multiply damage (and stack with global events such as 2x damage). Jump height is unchanged.
export const POWERUPS = {
  first: 9, every: 11, max: 2, fallTime: 1.6, life: 22, radius: 1.0,
  kinds: {
    giant: { name: 'GIANT', dur: 15, scale: 1.6, dealt: 2, taken: 2, weight: 1, color: '#ff7a3d' },
    tiny:  { name: 'TINY', dur: 15, scale: 0.6, dealt: 0.5, taken: 0.5, weight: 1, color: '#3fd6ff' },
  },
};
// v20: auto-fire ammo (server-authoritative). Starts at 50; each auto bolt uses 1; crates around the map give +25 and respawn.
export const AUTO = { start: 50, pack: 25, max: 99, first: 4, every: 14, maxOnMap: 2, fallTime: 1.2, life: 26, radius: 1.15, color: '#ffcf4a' };
export const pickupColor = k => k === 'ammo' ? AUTO.color : (POWERUPS.kinds[k]?.color || AUTO.color);
const sizeK = f => (f.size && f.size.t > 0 ? POWERUPS.kinds[f.size.kind] : null);
export const scaleOf = f => sizeK(f)?.scale ?? 1;
// Global events hit everyone at once (banner + countdown). EVENTS is the guaranteed schedule; EVENT_TYPES is the
// catalog so more can be scheduled later via newMatch(..., { events: [...] }). mods multiply damage / gravity / speed.
export const EVENT_TYPES = {
  double:  { name: '2× DAMAGE', dur: 20, mods: { damage: 2 } },
  lowgrav: { name: 'LOW GRAVITY', dur: 15, mods: { gravity: 0.45 } },
  frenzy:  { name: 'SPEED FRENZY', dur: 15, mods: { speed: 1.6 } },
};
export const EVENTS = [{ type: 'double', at: 60, warn: 5 }];
export const SPELLS = { burst: { id: 'burst', name: 'Staff burst' }, wave: { id: 'wave', name: 'Shockwave' } };

// Spell style slider 0..100 (50 = the CHARGE defaults). Left = quicker charge steps but a weaker tap;
// right = a harder tap but smaller charge steps. Full charge is always capped at CHARGE.max.
export function loadout(power, map = MAPS.small) {
  const s = Math.max(0, Math.min(100, power)) / 100;
  const tap = Math.max(1, Math.round(CHARGE.tap + (s - 0.5) * 4)), step = Math.max(1, Math.round(CHARGE.step + (0.5 - s) * 8));
  return {
    power: Math.round(s * 100), tap, step,
    steps: Math.ceil((CHARGE.max - tap) / step),   // seconds of holding to reach full
    wind: 0.02, cool: CHARGE.tapCool,                // ~1 frame windup: taps fire instantly
    push: 9 * map.push,                              // knockback at full charge = push * 2.6
    radius: 0.34 * map.rScale,
    range: map.shotV * map.shotLife,                 // PACE.shot slows the bolt but stretches its life, so range is unchanged
  };
}
// damage for a hold of `held` seconds (discrete steps)
export const chargeDamage = (kit, held) => Math.min(CHARGE.max, kit.tap + kit.step * Math.floor(held / CHARGE.stepTime + 1e-9));

const SPAWNS = [[-0.5, 0.45], [0.5, -0.45], [0.5, 0.45], [-0.5, -0.45]];

export function fighter(i, kit, map, name, isCpu) {
  const [sx, sz] = SPAWNS[i];
  const f = { i, id: 'p' + i, name, cpu: isCpu, kit, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, fx: 1, fz: 0,
    jumps: 0, dash: 0, dashWait: 0, wind: 0, cool: 0, ground: true, hitFlash: 0, safe: 0,
    hp: RULES.hp, size: null, charging: false, chargeT: 0, charge: 0, shotDmg: 0, autoAmmo: AUTO.start, autoShot: false, alive: true, lastHit: null, kos: 0, place: 0,
    spells: ['burst', 'wave'], active: 0, lock: null, lookId: null, lookT: 0 };
  spawn(f, map, sx, sz);
  return f;
}

function spawn(f, map, sx, sz) {
  f.x = sx * map.w * 0.5; f.z = sz * map.d * 0.5; f.y = 0; f.vx = f.vz = f.vy = 0;
  const l = Math.hypot(f.x, f.z) || 1; f.fx = -f.x / l; f.fz = -f.z / l;
  f.jumps = 0; f.dash = 0; f.wind = 0; f.cool = 0.6; f.ground = true; f.charging = false; f.chargeT = 0; f.safe = RULES.respawnSafe; f.lastHit = null; f.lookId = null; f.lookT = 0;
}

export const onPlatform = (map, x, z) => Math.abs(x) <= map.w / 2 && Math.abs(z) <= map.d / 2;
// current playable size (shrinks after RULES.shrinkAt)
export function arenaScale(t) { const k = Math.min(1, Math.max(0, (t - RULES.shrinkAt) / RULES.shrinkDur)); return 1 - (1 - RULES.shrinkTo) * k * k * (3 - 2 * k); }
const inArena = (m, x, z) => Math.abs(x) <= m.cur.w / 2 && Math.abs(z) <= m.cur.d / 2;

// ---------- arena layout: central hill, bunkers, arches (all collide), perimeter launch pads ----------
// Deterministic per map, so a server and every client build the same arena.
// Floating football field: a big centre hill with a lonely tower, one hill per quadrant (you spawn on it), and 3 parked
// food trucks per quadrant (ice cream + taco + one other) as solid, climbable cover. Launch pads ring the edge.
// Every hill is 2-4x a Dobee's 2.2 m height, so hills, trucks and the tower all block line of sight, lock-on and spells.
// trucksQ / rocksQ: cover per quadrant (always ice cream + taco first). Rocks are 1.6-2.8 m boulders (block LOS too).
const LAYOUT = {
  small:  { hillR: 12, hillH: 8.0, tower: [1.8, 10], qHillR: 7.5,  qHillH: 5.6, truck: [5.4, 2.2, 2.8], trucksQ: 5, rocksQ: 5, pads: 12 },
  medium: { hillR: 16, hillH: 8.4, tower: [2.2, 13], qHillR: 10,   qHillH: 6.2, truck: [6.6, 2.5, 3.1], trucksQ: 6, rocksQ: 7, pads: 14 },
  large:  { hillR: 21, hillH: 8.8, tower: [2.6, 16], qHillR: 13,   qHillH: 6.8, truck: [7.4, 2.7, 3.4], trucksQ: 7, rocksQ: 9, pads: 16 },
};
// Arena themes (selectable in the lobby; every theme comes in Small / Medium / Large):
//  field = floating football field (hills, tower, food trucks, rocks); neo = "Neo Skyway", a smooth futuristic level.
export const THEMES = { field: { id: 'field', name: 'Football Field' }, neo: { id: 'neo', name: 'Neo Skyway' }, candy: { id: 'candy', name: 'Candy Caldera' }, temple: { id: 'temple', name: 'Jade Temple' } };
export const TEAMS = { 0: { id: 0, name: 'Lime', color: '#b8fa49' }, 1: { id: 1, name: 'Purple', color: '#a35bff' } };
export const sameTeam = (a, b) => !!(a && b && a !== b && a.team != null && a.team === b.team);
export const foesOf = (m, f) => (m.f || []).filter(o => o !== f && o.alive && !sameTeam(f, o));
export function defaultTeams(n) { if (n <= 1) return [0]; if (n === 2) return [0, 1]; if (n === 3) return [0, 0, 1]; return [0, 0, 1, 1]; }
export function balanceTeams(picks, n = (picks && picks.length) || 4) {
  const teams = Array.from({ length: n }, (_, i) => (picks?.[i] === 0 || picks?.[i] === 1 ? picks[i] : null));
  if (!teams.some(v => v != null)) return defaultTeams(n);
  for (let i = 0; i < n; i++) if (teams[i] == null) { const c0 = teams.filter(t => t === 0).length, c1 = teams.filter(t => t === 1).length; teams[i] = c0 <= c1 ? 0 : 1; }
  return teams;
}
export const mapOf = (size = 'small', theme = 'field') => { const b = MAPS[size] || MAPS.small, t = THEMES[theme] ? theme : 'field';
  return t === 'field' ? b : { ...b, theme: t, label: THEMES[t].name }; };
export const TRUCK_OTHERS = ['pizza', 'burger', 'hotdog', 'donut', 'ramen', 'bbq'];
function rng(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); }
export function makeLayout(map) {
  if (map.theme === 'neo') return makeNeoLayout(map);
  if (map.theme === 'candy') return makeCandyLayout(map);
  if (map.theme === 'temple') return makeTempleLayout(map);
  const c = LAYOUT[map.id] || LAYOUT.small, r = rng(map.w * 7919 + map.d * 104729), hw = map.w / 2, hd = map.d / 2;
  const L = { hill: { x: 0, z: 0, r: c.hillR, h: c.hillH }, hills: [], tower: null, trucks: [], boxes: [], pads: [], arches: [] };
  L.hills.push(L.hill);
  for (const [sx, sz] of SPAWNS) L.hills.push({ x: sx * hw, z: sz * hd, r: c.qHillR, h: c.qHillH, quad: true });
  const [th, tH] = c.tower; L.tower = { kind: 'tower', x: 0, z: 0, hx: th, hz: th, y0: 0, y1: c.hillH + tH }; L.boxes.push(L.tower);
  const inset = map.margin * 0.55, per = 2 * (map.w + map.d) - 8 * inset;
  for (let i = 0; i < c.pads; i++) { let u = (i + 0.5) / c.pads * per, x, z; const W = map.w - 2 * inset, D = map.d - 2 * inset;
    if (u < W) { x = -W / 2 + u; z = D / 2; } else if ((u -= W) < D) { x = W / 2; z = D / 2 - u; } else if ((u -= D) < W) { x = W / 2 - u; z = -D / 2; } else { u -= W; x = -W / 2; z = -D / 2 + u; }
    L.pads.push({ x, z, r: Math.min(2.4, Math.max(1.2, map.w / 70)) }); }
  // trucks per quadrant: ice cream + taco + "others" (each quadrant's first other is unique across quadrants)
  const others = TRUCK_OTHERS.slice(); for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const [tl, tw, tH2] = c.truck, gap = 2.0; L.rocks = [];
  // spread: each item is placed in the emptiest of several random candidates (blue-noise-ish), so cover stays evenly dense
  const free = (x, z, hx, hz) => !(Math.abs(x) + hx > hw - 1.5 || Math.abs(z) + hz > hd - 1.5
      || L.pads.some(p => Math.abs(x - p.x) < hx + p.r + 1.8 && Math.abs(z - p.z) < hz + p.r + 1.8)           // keep the launch pads clear
      || L.hills.some(h => Math.hypot(Math.max(Math.abs(x - h.x) - hx, 0), Math.max(Math.abs(z - h.z) - hz, 0)) < h.r + 0.3)   // flat ground only
      || L.boxes.some(o => Math.abs(x - o.x) < hx + o.hx + gap && Math.abs(z - o.z) < hz + o.hz + gap));
  const place = (sx, sz, size) => { let best = null, bestD = -1;
    for (let tries = 0, found = 0; tries < 3000 && found < 8; tries++) { const [hx, hz, extra] = size();
      const x = Math.sign(sx) * (2 + r() * (hw - 3)), z = Math.sign(sz) * (1.5 + r() * (hd - 2.5));
      if (!free(x, z, hx, hz)) continue; found++;
      const d = Math.min(99, ...L.boxes.map(o => Math.hypot(x - o.x, z - o.z) - Math.hypot(o.hx, o.hz)));
      if (d > bestD) { bestD = d; best = { x, z, hx, hz, ...extra }; } }
    return best; };
  SPAWNS.forEach(([sx, sz], q) => {
    const kinds = ['icecream', 'taco', others[q]]; for (let j = 1; kinds.length < c.trucksQ; j++) kinds.push(others[(q + j) % others.length]);
    for (const kind of kinds) { const t = place(sx, sz, () => { const alongX = r() < 0.6; return [(alongX ? tl : tw) / 2, (alongX ? tw : tl) / 2, { alongX }]; });
      if (!t) continue; Object.assign(t, { kind: 'truck', truck: kind, quad: q, y0: 0, y1: tH2, face: r() < 0.5 ? 1 : -1 }); L.trucks.push(t); L.boxes.push(t); }
    for (let k = 0; k < c.rocksQ; k++) { const t = place(sx, sz, () => { const a = 0.8 + r() * 0.7, b = 0.8 + r() * 0.7; return [a, b, { h: 1.6 + r() * 1.2 }]; });
      if (!t) continue; Object.assign(t, { kind: 'rock', quad: q, y0: 0, y1: t.h }); L.rocks.push(t); L.boxes.push(t); }
  });
  return L;
}
// Terrain bumps (the ground is the max of all bumps, so overlapping shapes fuse into one seamless surface):
//  hill  {x,z,r,h}            cosine dome
//  mesa  {x,z,r,h,top}        flat top of radius `top`, smooth cosine shoulder out to r
//  ridge {x,z,x2,z2,r,h,h2,top}  rounded wall / causeway along a segment; height blends h -> h2 (a ramp between tiers)
export const bump = (H, x, z) => { let d, h = H.h;
  if (H.x2 !== undefined) { const ex = H.x2 - H.x, ez = H.z2 - H.z, L2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - H.x) * ex + (z - H.z) * ez) / L2));
    d = Math.hypot(x - H.x - ex * t, z - H.z - ez * t); if (H.h2 !== undefined) { const u = t * t * (3 - 2 * t); h = H.h + (H.h2 - H.h) * u; } }
  else d = Math.hypot(x - H.x, z - H.z);
  if (d >= H.r) return 0; const t0 = H.top || 0; if (d <= t0) return h;
  return h * 0.5 * (1 + Math.cos(Math.PI * (d - t0) / (H.r - t0))); };
// "Neo Skyway": one continuous sculpted level. Centre core mesa (tier 2) with a chrome spire, four spawn mesas (tier 1)
// joined to the core by curved causeway ramps, flowing curved walls between them, rounded pods as cover and floating
// decks (a third tier you can jump onto and walk under). Same pads / drops / shrink as the field.
export const NEO = {
  small:  { s: 1.0,  pods: 5, decks: 1, pads: 12 },
  medium: { s: 1.54, pods: 6, decks: 2, pads: 14 },
  large:  { s: 2.2,  pods: 8, decks: 2, pads: 16 },
};
function makeNeoLayout(map) {
  const c = NEO[map.id] || NEO.small, S = c.s, r = rng(map.w * 7919 + map.d * 104729 + 31337), hw = map.w / 2, hd = map.d / 2;
  const L = { theme: 'neo', hill: null, hills: [], tower: null, trucks: [], rocks: [], pods: [], decks: [], walls: [], ramps: [], boxes: [], pads: [], arches: [] };
  L.hill = { kind: 'mesa', x: 0, z: 0, r: 11 * S, top: 6 * S, h: 6.4 }; L.hills.push(L.hill);
  for (const [sx, sz] of SPAWNS) L.hills.push({ kind: 'mesa', x: sx * hw, z: sz * hd, r: 7.5 * S, top: 4 * S, h: 4.2, quad: true });
  // causeway ramps: spawn mesa -> core, bowed into an S so they read as flowing curves (two segments per ramp)
  for (const [sx, sz] of SPAWNS) { const ax = sx * hw * 0.82, az = sz * hd * 0.7, bx = sx * 5.2 * S, bz = sz * 3.6 * S, mx = (ax + bx) / 2 + sz * 3 * S * Math.sign(sx), mz = (az + bz) / 2 - Math.abs(sx) * 2.2 * S * Math.sign(sz);
    for (const [x, z, x2, z2, h, h2] of [[ax, az, mx, mz, 4.2, 5.3], [mx, mz, bx, bz, 5.3, 6.4]]) { const R = { kind: 'ridge', ramp: true, x, z, x2, z2, r: 3.6 * S, top: 1.8 * S, h, h2 }; L.ramps.push(R); L.hills.push(R); } }
  // curved walls: arcs around the core between the ramps (rounded crest 3.2 m: taller than a Dobee, blocks LOS)
  const arc = (cx, cz, R, a0, a1, n, h) => { for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n;
    const W = { kind: 'ridge', wall: true, x: cx + Math.cos(t0) * R * 2.2, z: cz + Math.sin(t0) * R, x2: cx + Math.cos(t1) * R * 2.2, z2: cz + Math.sin(t1) * R, r: 1.9 * S, top: 0, h }; L.walls.push(W); L.hills.push(W); } };
  for (const a of [0, Math.PI]) arc(0, 0, 9.5 * S, a - 0.55, a + 0.55, 3, 3.2);                       // east / west arcs
  for (const a of [Math.PI / 2, -Math.PI / 2]) arc(0, 0, 13.5 * S, a - 0.32, a + 0.32, 3, 3.0);       // north / south arcs
  for (const [sx, sz] of SPAWNS) arc(sx * hw * 0.6, 0, 3.2 * S, sz > 0 ? 0.6 : -2.55, sz > 0 ? 2.55 : -0.6, 3, 2.9);   // side crescents
  const [th, tH] = [1.6 * S, 15]; L.tower = { kind: 'spire', x: 0, z: 0, hx: th, hz: th, y0: 0, y1: L.hill.h + tH }; L.boxes.push(L.tower);
  const inset = map.margin * 0.55, per = 2 * (map.w + map.d) - 8 * inset;
  for (let i = 0; i < c.pads; i++) { let u = (i + 0.5) / c.pads * per, x, z; const W = map.w - 2 * inset, D = map.d - 2 * inset;
    if (u < W) { x = -W / 2 + u; z = D / 2; } else if ((u -= W) < D) { x = W / 2; z = D / 2 - u; } else if ((u -= D) < W) { x = W / 2 - u; z = -D / 2; } else { u -= W; x = -W / 2; z = -D / 2 + u; }
    L.pads.push({ x, z, r: Math.min(2.4, Math.max(1.2, map.w / 70)) }); }
  const flat = (x, z, hx, hz) => { for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) if (hillHeight(L, x + u * (hx + 0.4), z + v * (hz + 0.4)) > 0.02) return false; return true; };
  const free = (x, z, hx, hz, gap = 2.2) => !(Math.abs(x) + hx > hw - 1.5 || Math.abs(z) + hz > hd - 1.5 || !flat(x, z, hx, hz)
      || L.pads.some(p => Math.abs(x - p.x) < hx + p.r + 1.8 && Math.abs(z - p.z) < hz + p.r + 1.8)
      || L.boxes.some(o => Math.abs(x - o.x) < hx + o.hx + gap && Math.abs(z - o.z) < hz + o.hz + gap));
  const place = (sx, sz, size) => { let best = null, bestD = -1;
    for (let tries = 0, found = 0; tries < 3000 && found < 8; tries++) { const [hx, hz, extra] = size();
      const x = Math.sign(sx) * (2 + r() * (hw - 3)), z = Math.sign(sz) * (1.5 + r() * (hd - 2.5));
      if (!free(x, z, hx, hz)) continue; found++;
      const d = Math.min(99, ...L.boxes.map(o => Math.hypot(x - o.x, z - o.z) - Math.hypot(o.hx, o.hz)), ...L.hills.filter(h => h.x2 === undefined).map(h => Math.hypot(x - h.x, z - h.z) - h.r));
      if (d > bestD) { bestD = d; best = { x, z, hx, hz, ...extra }; } }
    return best; };
  SPAWNS.forEach(([sx, sz], q) => {
    for (let k = 0; k < c.pods; k++) { const t = place(sx, sz, () => { const big = r() < 0.4, a = (big ? 2.2 : 1.2) + r() * 0.8, b = 0.9 + r() * 0.5, along = r() < 0.5; return [along ? a : b, along ? b : a, { h: big ? 2.6 : 2.3 + r() * 0.4 }]; });
      if (!t) continue; Object.assign(t, { kind: 'pod', quad: q, y0: 0, y1: t.h }); L.pods.push(t); L.boxes.push(t); }
    for (let k = 0; k < c.decks; k++) { const t = place(sx, sz, () => { const a = (3 + r() * 1.5) * Math.min(1.4, S), b = (2 + r() * 0.8) * Math.min(1.3, S); return r() < 0.5 ? [a, b, {}] : [b, a, {}]; });
      if (!t) continue; Object.assign(t, { kind: 'deck', quad: q, y0: 3.0, y1: 3.6 }); L.decks.push(t); L.boxes.push(t); }
  });
  return L;
}

function makeCandyLayout(map) {
  const s = map.w / 100, L = { theme: 'candy', hill: null, hills: [], tower: null, trucks: [], rocks: [], pods: [], decks: [], walls: [], ramps: [], boxes: [], pads: [], arches: [] };
  const inB = (x, z, hx, hz) => Math.abs(x) + hx < map.w / 2 - 2 && Math.abs(z) + hz < map.d / 2 - 2;
  const taken = [];
  const free = (x, z, hx, hz) => inB(x, z, hx, hz) && taken.every(t => Math.abs(x - t.x) >= hx + t.hx + 1.2 || Math.abs(z - t.z) >= hz + t.hz + 1.2);
  const take = (x, z, hx, hz) => { taken.push({ x, z, hx, hz }); };
  L.hills.push({ x: 0, z: 0, r: 16 * s, h: 7.4, top: 3.4 * s, kind: 'mesa' });
  for (const [sx, sz] of SPAWNS) {
    const x = sx * map.w * 0.5, z = sz * map.d * 0.5;
    L.hills.push({ x, z, r: 7.2 * s, h: 3.5, top: 2.4 * s, kind: 'mesa' });
    L.hills.push({ x, z, x2: x * 0.42, z2: z * 0.42, r: 3.4 * s, h: 3.5, h2: 5.2, top: 1.4 * s, kind: 'ridge' });
  }
  const pops = [
    [18, 8, 0.7, 0.7, 0, 3.4, 'pop'], [-16, 11, 0.7, 0.7, 0, 3.4, 'pop'], [15, -12, 0.7, 0.7, 0, 3.2, 'pop'], [-18, -8, 0.7, 0.7, 0, 3.4, 'pop'],
    [28, 0, 2.2, 1.4, 0, 2.0, 'gummy'], [-28, 0, 2.2, 1.4, 0, 2.0, 'gummy'], [0, 16, 1.6, 2.0, 0, 1.8, 'gummy'], [0, -16, 1.6, 2.0, 0, 1.8, 'gummy'],
    [22, 16, 1.4, 1.0, 0, 1.6, 'gummy'], [-22, -16, 1.4, 1.0, 0, 1.6, 'gummy'], [10, 20, 0.8, 0.8, 0, 2.8, 'pop'], [-10, -20, 0.8, 0.8, 0, 2.8, 'pop']
  ];
  for (const [x, z, hx, hz, y0, y1, kind] of pops) {
    const X = x * s, Z = z * s, HX = hx * Math.min(s, 1.4), HZ = hz * Math.min(s, 1.4);
    if (Math.hypot(X, Z) < 8 * s || !free(X, Z, HX, HZ)) continue;
    L.boxes.push({ x: X, z: Z, hx: HX, hz: HZ, y0, y1: y1 * Math.min(1.15, 0.85 + 0.15 * s), kind }); take(X, Z, HX, HZ);
  }
  const decks = [[24, -8, 3.2, 2.2, 2.6, 3.05], [-24, 8, 3.2, 2.2, 2.6, 3.05]];
  if (s > 1.3) decks.push([20, 18, 2.8, 2.0, 2.4, 2.85], [-20, -18, 2.8, 2.0, 2.4, 2.85]);
  for (const [x, z, hx, hz, y0, y1] of decks) {
    const X = x * s, Z = z * s, HX = hx * s, HZ = hz * s;
    if (!free(X, Z, HX, HZ)) continue;
    L.decks.push({ x: X, z: Z, hx: HX, hz: HZ, y0, y1, kind: 'deck' });
    L.boxes.push({ x: X, z: Z, hx: HX, hz: HZ, y0, y1, kind: 'deck' }); take(X, Z, HX, HZ);
  }
  const padFree = (x, z) => inB(x, z, 1.6, 1.6) && !L.boxes.some(b => Math.abs(x - b.x) < b.hx + 2.2 && Math.abs(z - b.z) < b.hz + 2.2 && b.y0 < 1.2);
  const nPad = s < 1.3 ? 12 : s < 2 ? 14 : 16;
  for (let i = 0; i < nPad; i++) {
    const a = (i + 0.5) * Math.PI * 2 / nPad + 0.12, r = Math.min(map.w, map.d) * 0.42;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * (map.d / map.w);
    if (padFree(x, z) && Math.hypot(x, z) > 10 * s) L.pads.push({ x, z, r: 1.5 });
  }
  if (L.pads.length < 8) {
    for (const [x0, z0] of [[40, 12], [-40, 12], [40, -12], [-40, -12], [30, 16], [-30, -16], [12, 18], [-12, -18]]) {
      const x = x0 * s, z = z0 * s;
      if (padFree(x, z)) L.pads.push({ x, z, r: 1.5 });
    }
  }
  L.hill = { x: 0, z: 0, r: 5 * s, h: 2 };
  return L;
}
function makeTempleLayout(map) {
  const s = map.w / 100, L = { theme: 'temple', hill: null, hills: [], tower: null, trucks: [], rocks: [], pods: [], decks: [], walls: [], ramps: [], boxes: [], pads: [], arches: [] };
  const inB = (x, z, hx, hz) => Math.abs(x) + hx < map.w / 2 - 2 && Math.abs(z) + hz < map.d / 2 - 2;
  const taken = [];
  const free = (x, z, hx, hz) => inB(x, z, hx, hz) && taken.every(t => Math.abs(x - t.x) >= hx + t.hx + 1.2 || Math.abs(z - t.z) >= hz + t.hz + 1.2);
  const take = (x, z, hx, hz) => { taken.push({ x, z, hx, hz }); };
  L.hills.push({ x: 0, z: 0, r: 20 * s, h: 2.3, top: 14 * s, kind: 'mesa' });
  L.hills.push({ x: 0, z: 0, r: 13 * s, h: 4.5, top: 8.2 * s, kind: 'mesa' });
  L.hills.push({ x: 0, z: 0, r: 7.2 * s, h: 6.6, top: 3.6 * s, kind: 'mesa' });
  L.boxes.push({ x: 0, z: 0, hx: 2.2 * s, hz: 2.2 * s, y0: 6.6, y1: 9.2, kind: 'shrine' }); take(0, 0, 2.2 * s, 2.2 * s);
  for (const [sx, sz] of SPAWNS) {
    const x = sx * map.w * 0.5, z = sz * map.d * 0.5;
    L.hills.push({ x, z, r: 6.6 * s, h: 2.0, top: 3.2 * s, kind: 'mesa' });
    L.hills.push({ x, z, x2: x * 0.28, z2: z * 0.28, r: 2.8 * s, h: 2.0, h2: 2.3, top: 1.6 * s, kind: 'ridge' });
    L.hills.push({ x: x * 0.28, z: z * 0.28, x2: x * 0.12, z2: z * 0.12, r: 2.4 * s, h: 2.3, h2: 4.5, top: 1.4 * s, kind: 'ridge' });
  }
  const cols = [[14, 8], [14, -8], [-14, 8], [-14, -8], [22, 4], [22, -4], [-22, 4], [-22, -4], [8, 18], [-8, 18], [8, -18], [-8, -18]];
  for (const [x, z] of cols) {
    const X = x * s, Z = z * s, hx = 0.7 * Math.min(s, 1.3), hz = 0.7 * Math.min(s, 1.3);
    if (Math.hypot(X, Z) < 6 * s || !free(X, Z, hx, hz)) continue;
    L.boxes.push({ x: X, z: Z, hx, hz, y0: 0, y1: 4.2, kind: 'column' }); take(X, Z, hx, hz);
  }
  const walls = [[18, 0, 0.7, 5.5, 0, 2.2], [-18, 0, 0.7, 5.5, 0, 2.2], [0, 14, 5.5, 0.7, 0, 2.0], [0, -14, 5.5, 0.7, 0, 2.0]];
  for (const [x, z, hx, hz, y0, y1] of walls) {
    const X = x * s, Z = z * s, HX = hx * Math.min(s, 1.35), HZ = hz * Math.min(s, 1.35);
    if (Math.hypot(X, Z) < 8 * s || !free(X, Z, HX, HZ)) continue;
    L.boxes.push({ x: X, z: Z, hx: HX, hz: HZ, y0, y1, kind: 'wall' }); L.walls.push({ x: X, z: Z, hx: HX, hz: HZ, y0, y1, kind: 'wall' }); take(X, Z, HX, HZ);
  }
  const decks = [[26, 10, 3.0, 2.1, 2.5, 2.95], [-26, -10, 3.0, 2.1, 2.5, 2.95]];
  if (s > 1.3) decks.push([16, -20, 2.6, 2.0, 2.3, 2.75], [-16, 20, 2.6, 2.0, 2.3, 2.75]);
  for (const [x, z, hx, hz, y0, y1] of decks) {
    const X = x * s, Z = z * s, HX = hx * s, HZ = hz * s;
    if (!free(X, Z, HX, HZ)) continue;
    L.decks.push({ x: X, z: Z, hx: HX, hz: HZ, y0, y1, kind: 'deck' });
    L.boxes.push({ x: X, z: Z, hx: HX, hz: HZ, y0, y1, kind: 'deck' }); take(X, Z, HX, HZ);
  }
  const padFree = (x, z) => inB(x, z, 1.6, 1.6) && !L.boxes.some(b => Math.abs(x - b.x) < b.hx + 2.2 && Math.abs(z - b.z) < b.hz + 2.2 && b.y0 < 1.2);
  const padSpots = [[40, 12], [-40, 12], [40, -12], [-40, -12], [32, 16], [-32, 16], [32, -16], [-32, -16], [12, 18], [-12, 18], [12, -18], [-12, -18], [46, 6], [-46, 6], [46, -6], [-46, -6]];
  for (const [x0, z0] of padSpots) {
    const x = x0 * s, z = z0 * s;
    if (padFree(x, z) && Math.hypot(x, z) > 12 * s) L.pads.push({ x, z, r: 1.5 });
    if (L.pads.length >= (s < 1.3 ? 12 : s < 2 ? 14 : 16)) break;
  }
  L.hill = { x: 0, z: 0, r: 5 * s, h: 2 };
  return L;
}
export function hillHeight(L, x, z) { let g = 0; for (const H of (L.hills || [L.hill])) { const h = bump(H, x, z); if (h > g) g = h; } return g; }
export const inBox = (b, x, z, pad = 0) => Math.abs(x - b.x) <= b.hx + pad && Math.abs(z - b.z) <= b.hz + pad;
// Floor under (x, z) for something whose feet were at yPrev: platform + hill, or the top of a box you came down onto.
export function groundAt(m, x, z, yPrev = 99) {
  if (!inArena(m, x, z)) return -Infinity;
  let g = hillHeight(m.layout, x, z);
  for (const b of m.layout.boxes) if (inBox(b, x, z, 0.1) && yPrev >= b.y1 - 0.3 && b.y1 > g) g = b.y1;
  return g;
}
// Line of sight between two points (eye height), against the hill and every box.
export function lineOfSight(m, ax, ay, az, bx, by, bz) {
  const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(2, Math.ceil(d / 0.4));
  for (let i = 1; i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
    if (y < hillHeight(m.layout, x, z)) return false;
    for (const b of m.layout.boxes) if (y > b.y0 && y < b.y1 && inBox(b, x, z)) return false; }
  return true;
}
const losF = (m, a, b) => lineOfSight(m, a.x, a.y + 1.4 * scaleOf(a), a.z, b.x, b.y + 1.4 * scaleOf(b), b.z);

export function newMatch(map, kits, names, cpuFlags, features = {}) {
  const mode = features.mode === 'teams' ? 'teams' : 'ffa';
  const m = { seed: features.seed ?? ((Math.random() * 4294967296) >>> 0), rng: rng(1234 + map.w), pickups: [], nextDrop: POWERUPS.first, nextAmmo: AUTO.every, schedule: (features.events || EVENTS).map(e => ({ ...e, state: 'idle' })), mods: { damage: 1, gravity: 1, speed: 1 }, map, cur: { w: map.w, d: map.d, k: 1 }, clock: 0, layout: makeLayout(map), features: { switchSpell: !!features.switchSpell, mode }, mode, winnerTeam: null, t: 0, pause: 1.2, over: false, shots: [], events: [], elim: [], winner: null };
  m.f = kits.map((k, i) => fighter(i, k, map, names[i], cpuFlags[i]));
  if (mode === 'teams') { const teams = Array.isArray(features.teams) && features.teams.length ? features.teams : defaultTeams(m.f.length); m.f.forEach((f, i) => { f.team = teams[i] ?? 0; }); }
  else m.f.forEach(f => { f.team = null; });
  for (const f of m.f) { // everyone starts on their quadrant hill, nudged off any solid cover
    let x = f.x, z = f.z;
    const blocked = (x, z) => m.layout.boxes.some(b => inBox(b, x, z, 0.45) && b.y0 < hillHeight(m.layout, x, z) + 1.6);
    if (blocked(x, z)) { const ox = x, oz = z; for (let k = 1; k <= 16 && blocked(x, z); k++) { const a = k * 0.9, r = 0.8 * k; x = ox + Math.cos(a) * r; z = oz + Math.sin(a) * r; } f.x = x; f.z = z; }
    f.y = hillHeight(m.layout, f.x, f.z);
  }
  for (let i = 0; i < AUTO.maxOnMap; i++) { const p = dropPickup(m, 'ammo'); if (p) p.fall = 0; }
  m.nextAmmo = AUTO.every;
  return m;
}

// dir (optional, world XZ) steers a dodge: the client passes the move stick (camera-relative, 8-way) or, with the
// stick neutral, the camera's backward direction. Without dir (bots, old callers) the dodge goes where you face.
export function act(m, f, a, dir) {
  if (f.stun > 0 && ['jump', 'dash', 'charge', 'cast', 'deflect', 'autofire'].includes(a)) return;   // stunned by a big hit: tumble, no actions
  // 'cast' / 'release' take an optional world aim point { x, y, z } (tap / drag-aim raycast); 'dash' takes a direction
  if (m.over || m.pause > 0 || !f.alive) return;
  if (a === 'jump' && f.jumps < 3) { f.jumps++; f.vy = RULES.jumpV * Math.sqrt(m.mods.gravity); f.ground = false; m.events.push({ type: 'jump', id: f.id }); }
  if (a === 'dash' && f.dashWait <= 0) { cancelCharge(m, f, 'dodge');
    const dl = dir ? Math.hypot(dir.x, dir.z) : 0; if (dl > 0.05) { f.dx = dir.x / dl; f.dz = dir.z / dl; } else { f.dx = f.fx; f.dz = f.fz; }
    f.dash = 0.17; f.dashWait = 0.65; m.events.push({ type: 'dash', id: f.id }); }
  // hold-to-charge: 'charge' on press, 'release' on let go. 'cast' = an instant tap (press + release).
  if (a === 'charge' && f.cool <= 0 && f.wind <= 0 && !f.charging) {
    if (spellOf(m, f) === 'wave') { f.casting = 'wave'; f.wind = 0.22; m.events.push({ type: 'windup', id: f.id, spell: 'wave' }); }
    else { f.charging = true; f.chargeT = 0; f.charge = f.kit.tap; m.events.push({ type: 'chargestart', id: f.id, dmg: f.charge }); }
  }
  if ((a === 'release' || a === 'cast') && dir && dir.y !== undefined) f.aimPt = { x: dir.x, y: dir.y, z: dir.z };
  if (a === 'release' && f.charging) { f.charging = false; f.casting = 'burst'; f.shotDmg = f.charge; f.wind = f.kit.wind; m.events.push({ type: 'windup', id: f.id, spell: 'burst', dmg: f.charge }); }
  if (a === 'cast') { act(m, f, 'charge'); act(m, f, 'release', f.aimPt || undefined); }
  // v10 context spell (screen tap / bots): a rival or a reflectable bolt inside the burst radius -> 360-degree orb burst; otherwise a bolt.
  // An armed charge (>= one step) always fires as a charged bolt. Burst on cooldown -> bolt.
  if (a === 'spell') {
    if (f.charging && f.charge > f.kit.tap) { act(m, f, 'release', dir); return; }
    if (burstReady(m, f)) { if (f.charging) cancelCharge(m, f, 'burst'); act(m, f, 'deflect'); return; }
    if (f.charging) { act(m, f, 'release', dir); return; }
    act(m, f, 'cast', dir); return;
  }
  if (a === 'autofire') {
    if ((f.autoAmmo || 0) <= 0 || f.cool > 0 || f.wind > 0) return;
    if (f.charging) cancelCharge(m, f, 'auto');
    f.autoShot = true; act(m, f, 'cast', dir); return;
  }
  if (a === 'switch' && m.features.switchSpell && f.wind <= 0) { f.active = 1 - f.active; m.events.push({ type: 'switch', id: f.id, spell: spellOf(m, f) }); }
  if (a === 'deflect' && (f.deflectCool || 0) <= 0) { cancelCharge(m, f, 'deflect'); f.deflect = DEFLECT.active; f.deflectCool = DEFLECT.cool; m.events.push({ type: 'deflect', id: f.id, fx: f.fx, fz: f.fz }); melee(m, f); }
  if (a === 'lock') lockOn(m, f);
  if (a === 'unlock' && f.lock) { f.lock = null; f.lookT = 0; m.events.push({ type: 'unlock', id: f.id }); }
}
// is a tap worth a burst? (rival within reach, or an enemy bolt inside the catch radius) and the burst is off cooldown
export function burstReady(m, f, ignoreCool = false) {
  if (!f.alive || f.stun > 0 || (!ignoreCool && (f.deflectCool || 0) > 0)) return false;
  const sf = scaleOf(f);
  for (const t of m.f) { if (t === f || !t.alive || t.safe > 0 || sameTeam(f, t)) continue; const st = scaleOf(t);
    if (Math.hypot(t.x - f.x, t.z - f.z) <= DEFLECT.reach * sf + 0.4 * st && Math.abs(t.y - f.y) <= 2 * Math.max(sf, st)) return true; }
  for (const s of m.shots) if (s.owner !== f.id && Math.hypot(s.x - f.x, s.y - (f.y + 1.1 * sf), s.z - f.z) < DEFLECT.catchR * sf * 1.15) return true;
  return false;
}
// radial burst = attack + melee: every rival within reach (all around you) takes a hit + outward knockback
function melee(m, f) {
  const sf = scaleOf(f), k = f.kit;
  for (const t of m.f) { if (t === f || !t.alive || t.safe > 0 || sameTeam(f, t)) continue;
    const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz), st = scaleOf(t);
    if (d > DEFLECT.reach * sf + 0.4 * st || Math.abs(t.y - f.y) > 2 * Math.max(sf, st)) continue;
    const ux = d > 0.01 ? dx / d : f.fx, uz = d > 0.01 ? dz / d : f.fz;
    knock(m, t, ux, uz, k.push * kb(DEFLECT.kbDmg), DEFLECT.kbDmg, 1);
    damage(m, t, DEFLECT.dmg, f.id, t.x, t.y + 1.1 * st, t.z, k.push); m.events.push({ type: 'melee', id: f.id, tgt: t.id, x: t.x, y: t.y + 1.1 * st, z: t.z }); }
}
export function cancelCharge(m, f, why) { if (!f.charging) return; f.charging = false; f.chargeT = 0; f.charge = 0; m.events.push({ type: 'chargecancel', id: f.id, why }); }
export const spellOf = (m, f) => m.features.switchSpell ? f.spells[f.active] : 'burst';

// angle (deg) between f's facing and the direction to o
export function aimDir(f, ax = 0, az = 0) {
  const al = Math.hypot(+ax || 0, +az || 0);
  if (al > 0.01) return { x: ax / al, z: az / al };
  const fl = Math.hypot(f.fx || 0, f.fz || 0) || 1;
  return { x: (f.fx || 0) / fl, z: (f.fz || 0) / fl };
}
function angleTo(f, o, ax, az) {
  const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 1, dir = aimDir(f, ax, az);
  return Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / d))) * 180 / Math.PI;
}
// Lock-on button: lock the rival nearest your aim; pressing again cycles to the next one.
export function lockOn(m, f, ax, az) {
  const rivals = m.f.filter(o => o !== f && o.alive && !sameTeam(f, o) && losF(m, f, o)).sort((a, b) => angleTo(f, a, ax, az) - angleTo(f, b, ax, az));
  if (!rivals.length) { f.lock = null; m.events.push({ type: 'lockfail', id: f.id }); return; }
  const i = rivals.findIndex(o => o.id === f.lock);
  f.lock = rivals[(i + 1) % rivals.length].id; f.lookId = f.lock; f.lookT = RULES.lockTime;
  m.events.push({ type: 'lock', id: f.id, target: f.lock, how: 'button' });
}
// Auto lock-on: aiming at the same rival for RULES.lockTime seconds locks onto them.
// ax/az (camera / look-stick forward) feed the cone even when body facing is stale (dash, windup).
export function look(m, f, dt, ax = 0, az = 0) {
  const tgt = f.lock && m.f.find(o => o.id === f.lock);
  if (tgt) { f.losT = losF(m, f, tgt) ? 0 : (f.losT || 0) + dt; }
  if (tgt && (sameTeam(f, tgt) || !tgt.alive || Math.hypot(tgt.x - f.x, tgt.z - f.z) > f.kit.range * 1.8 || f.losT > 0.2)) { m.events.push({ type: 'unlock', id: f.id, reason: sameTeam(f, tgt) ? 'team' : f.losT > 0.2 ? 'los' : 'range' }); f.lock = null; f.losT = 0; f.lookT = 0; f.lookId = null; }
  let best = null, ba = RULES.lookCone;
  for (const o of m.f) { if (o === f || !o.alive || sameTeam(f, o)) continue; if (Math.hypot(o.x - f.x, o.z - f.z) > f.kit.range * 1.25) continue; const a = angleTo(f, o, ax, az); if (a < ba && losF(m, f, o)) { ba = a; best = o; } }
  if (!best) { f.lookId = f.lock; f.lookT = f.lock ? RULES.lockTime : 0; return; }
  if (best.id !== f.lookId) { f.lookId = best.id; f.lookT = best.id === f.lock ? RULES.lockTime : 0; }
  else if (f.lookT < RULES.lockTime) { f.lookT = Math.min(RULES.lockTime, f.lookT + dt);
    if (f.lookT >= RULES.lockTime && f.lock !== best.id) { f.lock = best.id; m.events.push({ type: 'lock', id: f.id, target: best.id, how: 'auto' }); } }
}

// Soft aim assist: snap facing to the nearest rival inside a 40 degree cone.
// Spells leave from the scepter's orb (right hand, raised and pointed forward while casting). The renderer reads the
// real gem socket on the model; this is the matching sim-side point so hits line up.
export const TIP = { fwd: 0.62, right: 0.34, up: 1.72 };
export function scepterTip(f) { const sc = scaleOf(f), rx = -f.fz, rz = f.fx;
  return { x: f.x + (f.fx * TIP.fwd + rx * TIP.right) * sc, y: f.y + TIP.up * sc, z: f.z + (f.fz * TIP.fwd + rz * TIP.right) * sc }; }
/* v12: the renderer writes the live gem socket to f.muzzle each frame (player and bots). Fall back to the kinematic tip in unit tests. */
export function muzzleOf(f) { const m = f.muzzle; return m && Number.isFinite(m.x) ? { x: m.x, y: m.y, z: m.z } : scepterTip(f); }
function muzzleBlocked(m, x, y, z, pad = 0.1) {
  if (y - pad < hillHeight(m.layout, x, z)) return true;
  return m.layout.boxes.some(b => inArena(m, b.x, b.z) && y > b.y0 && y < b.y1 + pad && inBox(b, x, z, pad));
}
/* If the gem is inside a hill or a prop, slide the sim spawn along the aim so the bolt doesn't explode on the muzzle. Visuals still start at the real tip (ox,oy,oz). */
function muzzleClear(m, tip, dir, max = 1.4) {
  if (!muzzleBlocked(m, tip.x, tip.y, tip.z)) return tip;
  for (let t = 0.08; t <= max; t += 0.08) {
    const x = tip.x + dir.x * t, y = tip.y + dir.y * t, z = tip.z + dir.z * t;
    if (!muzzleBlocked(m, x, y, z)) return { x, y, z };
  }
  if (!muzzleBlocked(m, tip.x, tip.y + 0.6, tip.z)) return { x: tip.x, y: tip.y + 0.6, z: tip.z };
  return tip;
}
// who the shot is aimed at (lock first, else the aim-assist pick): the burst arcs up/down toward them so high jumps aren't invincible
function aimTarget(m, f) {
  const lk = f.lock && m.f.find(o => o.id === f.lock && o.alive); if (lk) return lk;
  let best = null, bd = Infinity;
  for (const o of m.f) { if (o === f || !o.alive || sameTeam(f, o)) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
    if (d > f.kit.range * 1.1 || d < 0.01 || (dx * f.fx + dz * f.fz) / d < Math.cos(RULES.assistCone * Math.PI / 180)) continue; if (d < bd) { bd = d; best = o; } }
  return best;
}
function aimAssist(m, f) {
  const lk = f.lock && m.f.find(o => o.id === f.lock && o.alive);
  if (lk) { const dx = lk.x - f.x, dz = lk.z - f.z, d = Math.hypot(dx, dz) || 1; f.fx = dx / d; f.fz = dz / d; return; }
  let best = null, bd = Infinity;
  for (const o of m.f) {
    if (o === f || !o.alive || sameTeam(f, o)) continue;
    const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
    if (d > f.kit.range * 1.1 || d < 0.01) continue;
    if ((dx * f.fx + dz * f.fz) / d < Math.cos(RULES.assistCone * Math.PI / 180)) continue;
    if (d < bd) { bd = d; best = [dx / d, dz / d]; }
  }
  if (best) { f.fx = best[0]; f.fz = best[1]; }
}

export function move(m, f, ix, iz, dt, ax = 0, az = 0) {   // exported for online client-side prediction
  const map = m.map, il = Math.hypot(ix, iz), al = Math.hypot(ax, az);
  if (f.dash <= 0 && f.wind <= 0) {
    const lk = f.lock && m.f.find(o => o.id === f.lock && o.alive);
    if (al > 0.25) { f.fx = ax / al; f.fz = az / al; }                        // aim stick / mouse sets facing
    else if (lk) { const dx = lk.x - f.x, dz = lk.z - f.z, d = Math.hypot(dx, dz) || 1; f.fx = dx / d; f.fz = dz / d; }
    else if (il > 0.15) { f.fx = ix / il; f.fz = iz / il; }
  }
  const k = Math.min(il, 1);
  const walk = map.walk * PACE.move * (f.charging ? CHARGE.slow : 1) * m.mods.speed;
  // smooth walking: the walk velocity (wx, wz) chases the stick target with accel/decel; reversing is boosted; less in the air
  const ctl = f.stun > 0 ? 0 : 1;   // stunned: no walking until it wears off
  const tx = il > 0 ? ix / il * k * walk * ctl : 0, tz = il > 0 ? iz / il * k * walk * ctl : 0, tl = Math.hypot(tx, tz);
  if (f.wx === undefined) f.wx = f.wz = 0;
  let acc = tl > 0.01 ? PACE.accel : PACE.decel;
  if (tl > 0.01 && f.wx * tx + f.wz * tz < 0) acc *= PACE.turn;
  if (!f.ground) acc *= tl > 0.01 ? PACE.air : PACE.airDrift;
  { const dvx = tx - f.wx, dvz = tz - f.wz, dl = Math.hypot(dvx, dvz), st = acc * dt;
    if (dl <= st) { f.wx = tx; f.wz = tz; } else { f.wx += dvx / dl * st; f.wz += dvz / dl * st; } }
  const dsp = map.dash * PACE.dash * m.mods.speed;   // dodge stays snappy (walking is slower)
  const sx = f.dash > 0 ? (f.dx ?? f.fx) * dsp : f.wx;
  const sz = f.dash > 0 ? (f.dz ?? f.fz) * dsp : f.wz;
  const ox = f.x, oz = f.z;
  f.x += (sx + f.vx) * dt; f.z += (sz + f.vz) * dt;
  // ledge guard: your own walk/dodge can't carry you off the edge while grounded (knockback and jumping off still can)
  if (RULES.ledgeGuard && f.ground && (Math.hypot(f.vx, f.vz) < 2.5 || (f.kbU ?? 0) <= KB.guardU) && !inArena(m, f.x, f.z) && inArena(m, ox, oz)) {
    if (inArena(m, f.x, oz)) { f.z = oz; f.wz = 0; } else if (inArena(m, ox, f.z)) { f.x = ox; f.wx = 0; } else { f.x = ox; f.z = oz; f.wx = f.wz = 0; } }
  const drag = Math.exp(-(f.ground ? 2.6 : 1.3) * dt); f.vx *= drag; f.vz *= drag;
  // collide with bunkers, pillars and arch beams (circle vs box in XZ, only where the box spans the body height)
  f.bump = null;
  for (const b of m.layout.boxes) {
    if (!inArena(m, b.x, b.z)) continue;            // collapsed with the edge
    if (f.y >= b.y1 - 0.3 || f.y + 2.0 * scaleOf(f) <= b.y0) continue;
    const cx = Math.max(b.x - b.hx, Math.min(f.x, b.x + b.hx)), cz = Math.max(b.z - b.hz, Math.min(f.z, b.z + b.hz));
    let dx = f.x - cx, dz = f.z - cz, d = Math.hypot(dx, dz); const R = 0.45 * scaleOf(f);
    if (d >= R) continue;
    if (d < 1e-6) { const px = b.hx - Math.abs(f.x - b.x), pz = b.hz - Math.abs(f.z - b.z); if (px < pz) { dx = Math.sign(f.x - b.x) || 1; dz = 0; } else { dz = Math.sign(f.z - b.z) || 1; dx = 0; } d = 0; f.x = dx ? b.x + dx * (b.hx + R) : f.x; f.z = dz ? b.z + dz * (b.hz + R) : f.z; }
    else { const nx = dx / d, nz = dz / d; f.x = cx + nx * R; f.z = cz + nz * R; dx = nx; dz = nz; }
    const vn = f.vx * dx + f.vz * dz; if (vn < 0) { f.vx -= vn * dx * 1.3; f.vz -= vn * dz * 1.3; }
    const wn = f.wx * dx + f.wz * dz; if (wn < 0) { f.wx -= wn * dx; f.wz -= wn * dz; }   // slide along cover, no pushing into it
    f.bump = { x: dx, z: dz };
  }
  const old = f.y, wasGround = f.ground; f.vy -= RULES.gravity * m.mods.gravity * dt;
  if (!f.padFly && f.vy < -PACE.maxFall) f.vy = -PACE.maxFall;       // floaty: capped fall speed (pad flights keep their exact arc)
  f.y += f.vy * dt; f.ground = false;
  const g = groundAt(m, f.x, f.z, old);
  if (f.vy <= 0 && f.y <= g && old >= g - 0.6) { if (!wasGround && f.air > 0.25) m.events.push({ type: 'land', id: f.id }); f.y = g; f.vy = 0; f.jumps = 0; f.ground = true; f.padFly = false; }
  f.air = f.ground ? 0 : (f.air || 0) + dt;
  // launch pads around the perimeter throw you toward the middle of the field
  f.padCd = (f.padCd || 0) - dt;
  if (f.ground && f.padCd <= 0) for (const p of m.layout.pads) if (inArena(m, p.x, p.z) && Math.hypot(f.x - p.x, f.z - p.z) < p.r) {
    // fling toward the middle: land on the centre hill's slope (not the tower), flight time grows with distance but is capped
    const H = m.layout.hill, tx = H.x - f.x, tz = H.z - f.z, full = Math.hypot(tx, tz) || 1, D = Math.max(4, full - H.r * 0.55), T = Math.min(2.8, 1.1 + D / 80) * PACE.padTime, k = 1.3;
    const lx = f.x + tx / full * D, lz = f.z + tz / full * D, g = RULES.gravity * m.mods.gravity;
    const v = D * k / (1 - Math.exp(-k * T)); f.vx = tx / full * v; f.vz = tz / full * v;
    f.vy = (hillHeight(m.layout, lx, lz) + 0.5 * g * T * T) / T; f.ground = false; f.jumps = 1; f.padCd = 1.2; f.padFly = true; f.wx = f.wz = 0;
    m.events.push({ type: 'pad', id: f.id, x: p.x, z: p.z }); break;
  }
  if (f.charging) { const before = f.charge; f.chargeT += dt; f.charge = chargeDamage(f.kit, f.chargeT);
    if (f.charge > before) m.events.push({ type: 'chargestep', id: f.id, dmg: f.charge, full: f.charge >= CHARGE.max }); }
  if (f.size) { f.size.t -= dt; if (f.size.t <= 0) { m.events.push({ type: 'sizeend', id: f.id, kind: f.size.kind }); f.size = null; } }
  f.dash -= dt; f.dashWait -= dt; f.cool -= dt; f.hitFlash -= dt; f.safe -= dt; f.deflect = Math.max(0, (f.deflect || 0) - dt); f.deflectCool = (f.deflectCool || 0) - dt;
  if (f.stun > 0) { f.stun -= dt; if (f.stun <= 0) { f.stun = 0; f.tumble = 0; } }
}
// Knockback scales with the projectile's size (= charge): a tap nudges (stays grounded), a full charge launches you on a
// big arc with a brief stun + tumble. GIANT takes 2x knockback, TINY 0.5x (same multiplier as damage taken). Splash
// knockback falls off with distance like damage. HP scaling (kbHp) + the ledge guard keep small hits from ringing anyone out.
// Fast, direct shots: body hitbox radius (bigger = easier to hit) and swept movement so fast bolts can't tunnel
export const SHOT = { hitR: 0.8, sweep: 0.3, despawn: 300, killY: -60, ceil: 250 };   // despawn: safety only, far off-map
// DEFLECT (v9): a RADIAL ENERGY BURST, a 360-degree shockwave from the Dobee. While active it reflects EVERY bolt inside
// catchR back at its shooter, and on release it hits EVERY rival within reach (any direction): damage + outward knockback.
//   active 0.25 s, cooldown 1 s, reach 3 m, 7 raw dmg (x1.4 = 10) + knockback like a 45-charge
export const DEFLECT = { active: 0.25, cool: 1.0, reach: 3.0, cone: -2, dmg: 7, kbDmg: 45, catchR: 3.0, speedUp: 1.15 };
export const KB = { tap: 0.25, max: 4.0, curve: 1.6, stunMax: 0.5, stunFrom: 0.25, sizeTaken: true, guardU: 0.3, lift: 6.5 };   // guardU: hits up to 30% charge can't push a grounded Dobee off the edge
export const kb = dmg => { const u = Math.max(0, Math.min(1, dmg / CHARGE.max)); return KB.tap + (KB.max - KB.tap) * Math.pow(u, KB.curve); };
const kbTaken = t => KB.sizeTaken ? (sizeK(t)?.taken ?? 1) : 1;
// apply a knockback impulse of strength `push` (m/s before scaling) along (ux, uz), with `frac` = falloff (1 = direct)
function knock(m, t, ux, uz, push, dmg, frac) {
  const hk = kbHp(t.hp) * PACE.kb * kbTaken(t), L = kb(dmg) * frac, u = Math.max(0, Math.min(1, dmg / CHARGE.max)) * frac;
  t.vx += ux * push * hk; t.vz += uz * push * hk; t.kbU = u;
  if (L >= 0.5) { t.vy = Math.max(t.vy, (2.2 + KB.lift * L) * PACE.kbLift * Math.min(1.5, kbTaken(t))); t.ground = false; }
  if (u > KB.stunFrom) { t.stun = Math.max(t.stun || 0, KB.stunMax * u); t.tumble = u; m.events.push({ type: 'stun', id: t.id, t: t.stun, u }); }
}
// fairness: knockback grows as you lose HP (Smash-style). Full HP 0.6x, 50 HP 1.0x, 0 HP 1.4x, so fresh Dobees aren't rung out early.
export const kbHp = hp => RULES.kbFresh + (RULES.kbSpent - RULES.kbFresh) * (1 - Math.max(0, Math.min(RULES.hp, hp)) / RULES.hp);
function damage(m, t, dmg, by, x, y, z, power) {
  const src = m.f.find(o => o.id === by);
  if (src && sameTeam(src, t)) return;
  dmg = Math.round(dmg * RULES.dmgMul * m.mods.damage * (src ? sizeK(src)?.dealt ?? 1 : 1) * (sizeK(t)?.taken ?? 1));
  t.hp = Math.max(0, t.hp - dmg); t.hitFlash = 0.18; t.lastHit = by;
  cancelCharge(m, t, 'hit');
  m.events.push({ type: 'hit', id: t.id, by, x, y, z, power, dmg, hp: t.hp });
  if (t.hp <= 0) out(m, t, 'ko');
}
function out(m, f, how) {
  if (!f.alive) return;
  f.alive = false; f.charging = false; m.elim.push(f.id);
  const by = f.lastHit ? m.f.find(o => o.id === f.lastHit) : null; if (by) by.kos++;
  m.events.push({ type: 'eliminated', id: f.id, by: by ? by.id : null, how, x: f.x, y: f.y, z: f.z });
}

function wave(m, f) {
  const R = 3.2 * m.map.rScale, k = f.kit;
  for (const t of m.f) {
    if (t === f || !t.alive || t.safe > 0 || sameTeam(f, t)) continue;
    const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz);
    if (d > R + 0.55 || Math.abs(t.y - f.y) > 2) continue;
    const mult = 1.6 * (1 - 0.4 * d / R), ux = dx / (d || 1), uz = dz / (d || 1);
    const hk = kbHp(t.hp) * PACE.kb; t.vx += ux * k.push * mult * hk; t.vz += uz * k.push * mult * hk; t.vy = Math.max(t.vy, 3 * Math.sqrt(mult) * PACE.kbLift); t.ground = false;
    damage(m, t, RULES.waveDamage, f.id, t.x, t.y + 1.1, t.z, k.push * mult);
  }
  m.events.push({ type: 'wave', id: f.id, x: f.x, y: f.y, z: f.z, r: R });
}

// Blast at the shot's position. `direct` = id of the fighter the bolt hit (full damage already applied, no splash for them).
function explode(m, s, direct) {
  const R = aoeRadius(s.dmg), u = (R - AOE.minR) / (AOE.maxR - AOE.minR || 1), sp = Math.hypot(s.vx, s.vy || 0, s.vz) || 1;
  // blast origin: pulled back along the incoming path and up a little so it is never inside the cover it hit
  const cx = s.x - s.vx / sp * 0.45, cy = Math.max(s.y - (s.vy || 0) / sp * 0.45, hillHeight(m.layout, s.x, s.z) + 0.3), cz = s.z - s.vz / sp * 0.45;
  const hits = [];
  const ownerF = m.f.find(o => o.id === s.owner);
  for (const t of m.f) {
    if (!t.alive || t.id === direct || t.safe > 0 || (t.id === s.owner && !AOE.self) || sameTeam(ownerF, t)) continue;
    const sc = scaleOf(t), by = Math.max(t.y + 0.25 * sc, Math.min(t.y + 1.9 * sc, cy)), d = Math.max(0, Math.hypot(t.x - cx, by - cy, t.z - cz) - 0.5 * sc);   // nearest point of the body (feet..head)
    if (d > R) continue;
    if (!lineOfSight(m, cx, cy, cz, t.x, by, t.z)) continue;           // cover blocks splash
    const k = 1 - (1 - AOE.edge) * (d / R), ux = t.x - cx, uz = t.z - cz, ul = Math.hypot(ux, uz) || 1;
    knock(m, t, ux / ul, uz / ul, s.push * k * AOE.kb, s.dmg, k);
    damage(m, t, s.dmg * k, s.owner, t.x, by, t.z, s.push * k); hits.push(t.id);
  }
  m.events.push({ type: 'explode', id: s.owner, x: cx, y: cy, z: cz, r: R, c: u, dmg: s.dmg, direct, hits });
}
// pure falloff used by the explosion (exported for tests / UI): damage at distance d from a blast of `dmg`
export const splashAt = (dmg, d) => { const R = aoeRadius(dmg); return d > R ? 0 : dmg * (1 - (1 - AOE.edge) * (d / R)); };

// one movement sub-step of a bolt; returns false when it is gone (exploded)
function shotStep(m, s, dt) {
    const sp3 = Math.hypot(s.vx, s.vy || 0, s.vz);
    s.x += s.vx * dt; s.z += s.vz * dt; s.y += (s.vy || 0) * dt; s.life -= dt;
    // v10: no range / lifetime cutoff. Safety despawn ONLY far outside the map (never inside the playable area).
    if (Math.hypot(s.x, s.z) > SHOT.despawn || s.y < SHOT.killY || s.y > SHOT.ceil) return false;
    const pad = s.aimed ? 0.02 : Math.min(0.3, s.r * 0.5);   // big bolts collide by their core; aimed bolts fly all the way to the aimed point unless terrain / cover is really in the way
    const flown = Math.hypot(s.x - (s.ox ?? s.x), s.y - (s.oy ?? s.y), s.z - (s.oz ?? s.z));
    /* v12: ignore terrain for the first 0.85 m so a bolt can leave a scepter that's inside a hill, a prop, or close to the ground */
    if (flown > 0.85 && (s.y - pad < hillHeight(m.layout, s.x, s.z) || m.layout.boxes.some(b => inArena(m, b.x, b.z) && s.y > b.y0 && s.y < b.y1 + pad && inBox(b, s.x, s.z, pad)))) {
      m.events.push({ type: 'impact', id: s.owner, x: s.x, y: s.y, z: s.z }); explode(m, s, null); return false; }
    // a deflecting Dobee swats the bolt back at whoever fired it
    for (const t of m.f) { if (!t.alive || !(t.deflect > 0) || t.id === s.owner) continue; const sc = scaleOf(t);
      if (Math.hypot(s.x - t.x, s.y - (t.y + 1.1 * sc), s.z - t.z) < DEFLECT.catchR * sc) {
        const from = m.f.find(o => o.id === s.owner && o.alive), sp = Math.hypot(s.vx, s.vy || 0, s.vz) * DEFLECT.speedUp;
        let dx, dy, dz; if (from) { dx = from.x - s.x; dy = from.y + 1.1 * scaleOf(from) - s.y; dz = from.z - s.z; } else { dx = -s.vx; dy = -(s.vy || 0); dz = -s.vz; }
        const D = Math.hypot(dx, dy, dz) || 1; s.vx = dx / D * sp; s.vy = dy / D * sp; s.vz = dz / D * sp; s.aimed = true;
        m.events.push({ type: 'reflect', id: t.id, from: s.owner, x: s.x, y: s.y, z: s.z, dmg: s.dmg });
        s.owner = t.id; s.life = Math.max(m.map.shotLife / PACE.shot, D / (sp || 1) + 0.3); /* long enough to reach the shooter */ s.reflected = (s.reflected || 0) + 1; return true; } }
    const ownerF = m.f.find(o => o.id === s.owner);
    for (const t of m.f) {
      if (!t.alive || t.id === s.owner || t.safe > 0 || sameTeam(ownerF, t)) continue;
      const sc = scaleOf(t); if (Math.hypot(s.x - t.x, s.z - t.z) < s.r + SHOT.hitR * sc && Math.abs(s.y - (t.y + 1.1 * sc)) < s.r + 1.15 * sc) {
        const sp = Math.hypot(s.vx, s.vz) || 1;
        knock(m, t, s.vx / sp, s.vz / sp, s.push, s.dmg, 1);
        damage(m, t, s.dmg, s.owner, s.x, s.y, s.z, s.push);
        explode(m, s, t.id);
        return false;
      }
    }
    return true;
}
function fire(m, f) {
  if (f.casting === 'wave') { wave(m, f); return; }
  const k = f.kit, sv = m.map.shotV * PACE.shot;
  const dmg = f.shotDmg || k.tap, c = Math.min(1, dmg / CHARGE.max);
  let pt = f.aimPt; f.aimPt = null; let shot;
  if (pt) {
    // aimed shot (tap / drag-release): straight line from the orb to the point; mild assist toward the lock target nearby
    const lk = f.lock && m.f.find(o => o.id === f.lock && o.alive);
    if (lk) { const by = lk.y + 1.1 * scaleOf(lk); if (Math.hypot(pt.x - lk.x, pt.y - by, pt.z - lk.z) < AOE.assistR) pt = { x: pt.x + (lk.x - pt.x) * AOE.assist, y: pt.y + (by - pt.y) * AOE.assist, z: pt.z + (lk.z - pt.z) * AOE.assist }; }
    const hd = Math.hypot(pt.x - f.x, pt.z - f.z); if (hd > 0.3) { f.fx = (pt.x - f.x) / hd; f.fz = (pt.z - f.z) / hd; }
    const tip = muzzleOf(f), dx = pt.x - tip.x, dy = pt.y - tip.y, dz = pt.z - tip.z, D = Math.hypot(dx, dy, dz) || 1;
    const dir = { x: dx / D, y: dy / D, z: dz / D }, at = muzzleClear(m, tip, dir);
    shot = { x: at.x, y: at.y, z: at.z, ox: tip.x, oy: tip.y, oz: tip.z, vx: dir.x * sv, vy: dir.y * sv, vz: dir.z * sv, aimed: true };   /* v10: no stop point; v12: leaves the live scepter tip */
  } else {
    aimAssist(m, f);
    const tip = muzzleOf(f), tg = aimTarget(m, f);
    let vy = 0; if (tg) { const d = Math.hypot(tg.x - tip.x, tg.z - tip.z) || 1; vy = Math.max(-14, Math.min(14, (tg.y + 1.1 * scaleOf(tg) - tip.y) / (d / sv))); }
    const spd = Math.hypot(sv, vy) || 1, dir = { x: f.fx * sv / spd, y: vy / spd, z: f.fz * sv / spd }, at = muzzleClear(m, tip, dir);
    shot = { x: at.x, z: at.z, y: at.y, ox: tip.x, oy: tip.y, oz: tip.z, vy, vx: f.fx * sv, vz: f.fz * sv };
  }
  m.shots.push({ owner: f.id, ...shot, r: k.radius * (1 + 2.6 * c), push: k.push * kb(dmg), dmg, life: m.map.shotLife / PACE.shot });
  m.events.push({ type: 'burst', id: f.id, dmg });
  if (f.autoShot) { f.autoShot = false; if (dmg <= k.tap) { f.autoAmmo = Math.max(0, (f.autoAmmo || 0) - 1); m.events.push({ type: 'autoshot', id: f.id, ammo: f.autoAmmo }); } }
  f.shotDmg = 0; f.lastCool = dmg > k.tap ? CHARGE.chargedCool : CHARGE.tapCool;
}

// inputs[i] = { x, z } stick vector (-1..1) for each fighter; discrete actions go through act().
export function step(m, inputs, dt) {
  m.t += dt;
  if (m.over) return;
  if (m.pause > 0) { m.pause -= dt; return; }
  m.clock += dt;
  if (m.clock >= RULES.shrinkAt - RULES.shrinkWarn && !m.warned) { m.warned = true; m.events.push({ type: 'shrinkwarn', in: RULES.shrinkWarn }); }
  if (m.clock >= RULES.shrinkAt && !m.shrinking) { m.shrinking = true; m.events.push({ type: 'shrink' }); }
  runEvents(m); runPickups(m, dt);
  const ak = arenaScale(m.clock); m.cur.k = ak; m.cur.w = m.map.w * ak; m.cur.d = m.map.d * ak;
  for (const f of m.f) {
    if (!f.alive) continue;
    const inp = inputs[f.i] || { x: 0, z: 0 };
    move(m, f, inp.x, inp.z, dt, inp.ax, inp.az);
    if (!f.cpu) look(m, f, dt, inp.ax, inp.az);
    if (f.wind > 0) { f.wind -= dt; if (f.wind <= 0) { fire(m, f); f.cool = f.casting === 'wave' ? 0.85 : f.lastCool; } }
  }
  // bursts from different owners that meet cancel (a much bigger one survives)
  for (let i = 0; i < m.shots.length; i++) for (let j = i + 1; j < m.shots.length; j++) {
    const s = m.shots[i], o = m.shots[j];
    if (s.owner === o.owner || s.dead || o.dead) continue;
    if (Math.hypot(s.x - o.x, s.z - o.z) < s.r + o.r) {
      if (s.dmg >= o.dmg * 2) o.dead = true; else if (o.dmg >= s.dmg * 2) s.dead = true; else s.dead = o.dead = true;
      m.events.push({ type: 'clash', x: (s.x + o.x) / 2, y: s.y, z: (s.z + o.z) / 2 });
    }
  }
  m.shots = m.shots.filter(s => {
    if (s.dead) return false;
    const n = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy || 0, s.vz) * dt / SHOT.sweep));   // swept: fast bolts move in <=0.3 m steps
    for (let i = 0; i < n; i++) if (!shotStep(m, s, dt / n)) return false;
    return true;
  });
  for (const f of m.f) {
    if (!f.alive || f.y > RULES.fallY) continue;
    m.events.push({ type: 'ringout', id: f.id, by: f.lastHit });
    out(m, f, 'ringout');                                   // one life: falling off is out too
  }
  if (m.mode === 'teams') {
    const a0 = m.f.some(f => f.alive && f.team === 0), a1 = m.f.some(f => f.alive && f.team === 1);
    if (a0 && a1) return;
    m.over = true;
    let winT;
    if (a0 && !a1) winT = 0; else if (a1 && !a0) winT = 1;
    else {
      const last = m.f.find(f => f.id === m.elim[m.elim.length - 1]);
      const killer = last && m.f.find(o => o.id === last.lastHit);
      winT = killer && killer.team != null ? killer.team : (last?.team === 0 ? 1 : 0);
    }
    m.winnerTeam = winT;
    const winners = m.f.filter(f => f.team === winT), losers = m.f.filter(f => f.team !== winT);
    m.winner = (winners.find(f => f.alive) || winners[0])?.id;
    winners.forEach(f => { f.place = 1; });
    const lost = m.elim.filter(id => losers.some(f => f.id === id));
    [...lost].reverse().forEach((id, k) => { const f = m.f.find(x => x.id === id); if (f && !f.place) f.place = 3 + k; });
    losers.forEach(f => { if (!f.place) f.place = 4; });
    m.events.push({ type: 'over', winner: m.winner, winnerTeam: winT });
    return;
  }
  const alive = m.f.filter(f => f.alive);
  if (alive.length <= 1) {
    m.over = true;
    m.winner = alive[0] ? alive[0].id : m.elim[m.elim.length - 1];
    const order = [m.winner, ...m.elim.filter(id => id !== m.winner).reverse()];
    order.forEach((id, k) => { m.f.find(f => f.id === id).place = k + 1; });
    m.events.push({ type: 'over', winner: m.winner });
  }
}

function runEvents(m) {
  const mods = { damage: 1, gravity: 1, speed: 1 };
  for (const e of m.schedule) { const T = EVENT_TYPES[e.type]; if (!T) continue; const end = e.at + (e.dur ?? T.dur);
    if (e.state === 'idle' && m.clock >= e.at - (e.warn ?? 5)) { e.state = 'warned'; m.events.push({ type: 'eventwarn', event: e.type, name: T.name, in: e.at - m.clock }); }
    if (e.state === 'warned' && m.clock >= e.at) { e.state = 'live'; m.events.push({ type: 'eventstart', event: e.type, name: T.name, dur: end - e.at }); }
    if (e.state === 'live' && m.clock >= end) { e.state = 'done'; m.events.push({ type: 'eventend', event: e.type, name: T.name }); }
    if (e.state === 'live') for (const k in T.mods) mods[k] *= T.mods[k]; }
  m.mods = mods;
}
export function activeEvent(m) { const e = m.schedule.find(e => e.state === 'live' || e.state === 'warned'); if (!e) return null; const T = EVENT_TYPES[e.type];
  return { type: e.type, name: T.name, live: e.state === 'live', left: e.state === 'live' ? e.at + (e.dur ?? T.dur) - m.clock : e.at - m.clock }; }
function pickKind(m) { const ks = Object.entries(POWERUPS.kinds), tot = ks.reduce((a, [, k]) => a + k.weight, 0); let r = m.rng() * tot;
  for (const [id, k] of ks) { r -= k.weight; if (r <= 0) return id; } return ks[0][0]; }
// Drop spot: usually within reach of a random living fighter, never on cover, and spaced away from other pickups.
export function dropPickup(m, kind = pickKind(m), x, z) {
  const alive = (m.f || []).filter(f => f.alive), sep = m.cur.w * 0.18;
  for (let t = 0; x === undefined && t < 60; t++) { let px, pz; const near = alive.length && t < 40 && m.rng() < 0.75;
    if (near) { const a = alive[Math.floor(m.rng() * alive.length)], ang = m.rng() * Math.PI * 2, rr = 6 + m.rng() * m.cur.w * 0.15; px = a.x + Math.cos(ang) * rr; pz = a.z + Math.sin(ang) * rr; }
    else { px = (m.rng() - 0.5) * m.cur.w * 0.8; pz = (m.rng() - 0.5) * m.cur.d * 0.8; }
    if (Math.abs(px) > m.cur.w * 0.42 || Math.abs(pz) > m.cur.d * 0.42) continue;
    if (t < 50 && m.pickups.some(p => Math.hypot(p.x - px, p.z - pz) < sep)) continue;
    if (!m.layout.boxes.some(b => Math.abs(px - b.x) < b.hx + 1 && Math.abs(pz - b.z) < b.hz + 1)) { x = px; z = pz; } }
  if (x === undefined) return null;
  const ammo = kind === 'ammo', p = { id: 'u' + (m.puid = (m.puid || 0) + 1), kind, x, z, y: hillHeight(m.layout, x, z), fall: ammo ? AUTO.fallTime : POWERUPS.fallTime, life: ammo ? AUTO.life : POWERUPS.life };
  m.pickups.push(p); m.events.push({ type: 'drop', id: p.id, kind, x, z, y: p.y, fall: p.fall }); return p;
}
function applyPickup(m, f, p) {
  if (p.kind === 'ammo') {
    const add = AUTO.pack; f.autoAmmo = Math.min(AUTO.max, (f.autoAmmo || 0) + add);
    m.events.push({ type: 'pickup', id: f.id, pid: p.id, kind: 'ammo', name: `+${add} AUTO`, ammo: f.autoAmmo });
    return;
  }
  const K = POWERUPS.kinds[p.kind];
  f.size = { kind: p.kind, t: K.dur };                 // replaces GIANT/TINY you already had
  m.events.push({ type: 'pickup', id: f.id, pid: p.id, kind: p.kind, name: K.name });
}
function runPickups(m, dt) {
  m.nextDrop -= dt;
  const nPU = m.pickups.filter(p => p.kind !== 'ammo').length;
  if (m.nextDrop <= 0) { m.nextDrop = m.map.dropEvery ?? POWERUPS.every; if (nPU < (m.map.pickups ?? POWERUPS.max)) dropPickup(m); }
  m.nextAmmo = (m.nextAmmo ?? AUTO.every) - dt;
  if (m.nextAmmo <= 0) { m.nextAmmo = AUTO.every; if (m.pickups.filter(p => p.kind === 'ammo').length < AUTO.maxOnMap) dropPickup(m, 'ammo'); }
  m.pickups = m.pickups.filter(p => {
    if (p.fall > 0) { p.fall -= dt; return true; }
    p.life -= dt; if (p.life <= 0 || !inArena(m, p.x, p.z)) { m.events.push({ type: 'pickupgone', pid: p.id }); return false; }
    const rad = p.kind === 'ammo' ? AUTO.radius : POWERUPS.radius;
    const f = m.f.find(f => f.alive && Math.hypot(f.x - p.x, f.z - p.z) < rad && Math.abs(f.y - p.y) < 1.6);
    if (f) { applyPickup(m, f, p); return false; }
    return true;
  });
}

// CPU brain: hunt a target, keep burst range, avoid edges, dodge, recover.
// ---- v11 navmesh behaviours (pure helpers; m.nav.path(ax,az,bx,bz) -> [{x,y,z}] is supplied from outside) ----
export const NAVAI = { low: 32, coverH: 1.6, repath: 0.5, reach: 0.9, flank: 0.6, coverGap: 1.5 };
function navGoal(m, me, tgt, brain, pu, dist, ux, uz, want) {
  const hw = m.cur.w / 2 - m.map.margin, hd = m.cur.d / 2 - m.map.margin, clampG = g => ({ ...g, x: Math.max(-hw, Math.min(hw, g.x)), z: Math.max(-hd, Math.min(hd, g.z)) });
  if (pu) return clampG({ x: pu.p.x, z: pu.p.z, mode: 'pickup' });
  if (me.hp <= NAVAI.low && tgt.hp > me.hp) {         // retreat behind the nearest tall cover, on the far side from the threat
    let best = null, bd = 1e9;
    for (const b of m.layout.boxes) { if (b.y1 - b.y0 < NAVAI.coverH || b.y0 > 0.5 || !inArena(m, b.x, b.z) || b.kind === 'tower' || b.kind === 'spire') continue;
      const ax = b.x - tgt.x, az = b.z - tgt.z, al = Math.hypot(ax, az) || 1, r = Math.max(b.hx, b.hz) + NAVAI.coverGap;
      const sx = b.x + ax / al * r, sz = b.z + az / al * r, d = Math.hypot(sx - me.x, sz - me.z) + (Math.hypot(sx - tgt.x, sz - tgt.z) < 6 ? 99 : 0);
      if (d < bd) { bd = d; best = { x: sx, z: sz, cover: b }; } }
    if (best && bd < m.map.w * 0.5) { const g = clampG({ ...best, mode: 'cover' }); g.hold = Math.hypot(g.x - me.x, g.z - me.z) < 1.2; return g; }
    return clampG({ x: me.x - ux * 8, z: me.z - uz * 8, mode: 'retreat' });
  }
  if (dist > want) {                                  // approach on a flank: aim for a point beside the target, not straight at it
    const side = brain.strafe || 1, f = NAVAI.flank * want;
    return clampG({ x: tgt.x - ux * want * 0.7 - uz * side * f, z: tgt.z - uz * want * 0.7 + ux * side * f, mode: 'flank' });
  }
  if (!losF(m, me, tgt)) return clampG({ x: tgt.x, z: tgt.z, mode: 'chase' });   // in range but blocked: path round the cover
  return null;
}
function navSteer(m, me, brain, g, dt) {
  brain.pathT = (brain.pathT ?? 0) - dt; brain.mode = g.mode;
  if (!brain.path || brain.pathT <= 0 || Math.hypot(g.x - (brain.goal?.x ?? 1e9), g.z - (brain.goal?.z ?? 1e9)) > 2.5) {
    brain.path = m.nav.path(me.x, me.z, g.x, g.z) || null; brain.goal = { x: g.x, z: g.z }; brain.pathT = NAVAI.repath; brain.wp = 1; }
  const P = brain.path; if (!P || P.length < 2) return null;
  while (brain.wp < P.length - 1 && Math.hypot(P[brain.wp].x - me.x, P[brain.wp].z - me.z) < NAVAI.reach) brain.wp++;
  const q = P[brain.wp], dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz);
  if (brain.wp >= P.length - 1 && d < NAVAI.reach) return null;
  return { x: dx / (d || 1), z: dz / (d || 1) };
}
export function cpu(m, me, brain, dt) {
  const R = m.airng || (m.airng = rng(m.seed ?? 4242));   // AI randomness is seeded per match (replays, server determinism)
  const inp = { x: 0, z: 0 };
  if (m.pause > 0 || m.over || !me.alive) return inp;
  const map = m.map;
  brain.t = (brain.t ?? 0.4) - dt; brain.retarget = (brain.retarget ?? 0) - dt;
  const hw = m.cur.w / 2, hd = m.cur.d / 2;
  if (!inArena(m, me.x, me.z) || me.y < -0.1) {          // recovery
    const l = Math.hypot(me.x, me.z) || 1; inp.x = -me.x / l; inp.z = -me.z / l;
    if (me.vy < -1 && me.jumps < 3) act(m, me, 'jump');
    if (me.dashWait <= 0 && me.vx * inp.x + me.vz * inp.z > -map.walk) { me.fx = inp.x; me.fz = inp.z; act(m, me, 'dash'); }
    return inp;
  }
  const rivals = m.f.filter(o => o !== me && o.alive && !sameTeam(me, o));
  if (!rivals.length) return inp;
  let tgt = rivals.find(o => o.id === brain.target);
  if (!tgt || brain.retarget <= 0) {
    // no dogpiling: a rival already hunted by others counts as farther away (RULES.dogpile metres per hunter)
    const hunters = o => m.f.filter(x => x !== me && x.alive && x.tgt === o.id && (m.mode !== 'teams' || sameTeam(x, me))).length, cost = o => { const h = hunters(o); return Math.hypot(o.x - me.x, o.z - me.z) + RULES.dogpile * map.rScale * h * h; };   // quadratic: a 3rd hunter is strongly discouraged
    rivals.sort((a, b) => cost(a) - cost(b));
    tgt = R() < 0.75 ? rivals[0] : rivals[Math.floor(R() * rivals.length)];
    brain.target = tgt.id; me.tgt = tgt.id; brain.retarget = 2.5 + R() * 3;
  }
  const dx = tgt.x - me.x, dz = tgt.z - me.z, dist = Math.hypot(dx, dz) || 1;
  const ux = dx / dist, uz = dz / dist, want = me.kit.range * 0.55;
  let mx = 0, mz = 0;
  if (dist > want) { mx = ux; mz = uz; } else if (dist < want * 0.35) { mx = -ux; mz = -uz; }
  else { mx = -uz * brain.strafe; mz = ux * brain.strafe; if (R() < dt * 0.4) brain.strafe *= -1; }
  // edge avoidance
  const ex = Math.abs(me.x) > hw - map.margin ? -Math.sign(me.x) : 0, ez = Math.abs(me.z) > hd - map.margin ? -Math.sign(me.z) : 0;
  if (ex || ez) { mx = mx * 0.3 + ex; mz = mz * 0.3 + ez; }
  // grab a landed power-up when it is closer than the target
  const pu = m.pickups.filter(p => p.fall <= 0).map(p => ({ p, d: Math.hypot(p.x - me.x, p.z - me.z) }))
    .filter(o => o.d < Math.max(dist, map.w * 0.25)).sort((a, b) => a.d - b.d)[0];
  if (pu && !me.charging) { mx = (pu.p.x - me.x) / (pu.d || 1); mz = (pu.p.z - me.z) / (pu.d || 1); }
  // v11 navmesh brain (m.nav attached by the client / tests): path around hills, trucks and walls; flank, take cover when
  // low, grab power-ups. Without m.nav the old straight-line steering above is used (headless sims stay identical).
  if (m.nav && !me.charging) { const g = navGoal(m, me, tgt, brain, pu, dist, ux, uz, want); if (g) { const w = navSteer(m, me, brain, g, dt); if (w) { mx = w.x; mz = w.z; } else if (g.hold) { mx = mz = 0; } } }
  inp.x = mx; inp.z = mz;
  // big fields: dash to close a long gap (never toward the edge)
  if (!pu && me.ground && dist > me.kit.range * 1.4 && me.dashWait <= 0 && !me.charging && !(ex || ez) && R() < dt * 1.5) { me.fx = ux; me.fz = uz; act(m, me, 'dash'); }
  for (const s of m.shots) {
    if (s.owner === me.id) continue;
    if ((me.deflectCool || 0) <= 0 && !(s.seen || (s.seen = {}))[me.id]) { const rx = me.x - s.x, rz = me.z - s.z, rd = Math.hypot(rx, rz), sp = Math.hypot(s.vx, s.vz) || 1;
      if (rd < DEFLECT.catchR * scaleOf(me) * 1.1 && (rx * s.vx + rz * s.vz) / (rd * sp) > 0.85) { s.seen[me.id] = 1; if (R() < (brain.deflect ?? 0.3)) { act(m, me, 'spell'); break; } } }
    if (!me.ground) continue;
    const rx = me.x - s.x, rz = me.z - s.z, rd = Math.hypot(rx, rz), sp = Math.hypot(s.vx, s.vz);
    if (rd < sp * 0.35 && (rx * s.vx + rz * s.vz) / (rd * sp) > 0.9 && R() < brain.dodge) { act(m, me, 'jump'); break; }
  }
  if (me.cool <= 0 && !me.charging && burstReady(m, me) && R() < dt * (brain.melee ?? 1.2)) act(m, me, 'spell');   // close up: the spell becomes the orb burst (same rule as a screen tap)
  if (me.bump) { inp.x += -me.bump.z * brain.strafe * 1.2; inp.z += me.bump.x * brain.strafe * 1.2; }
  const clear = losF(m, me, tgt);
  if (m.features.switchSpell && me.wind <= 0) { const want = dist < 3.2 * map.rScale * 0.9 ? 1 : 0; if (me.active !== want) act(m, me, 'switch'); }
  if (me.charging) {
    me.fx = ux; me.fz = uz;
    if (me.chargeT >= brain.hold || (!clear && me.chargeT > 0.2) || dist > me.kit.range) { act(m, me, 'release', me.charge > me.kit.tap && clear ? { x: tgt.x, y: tgt.y + 0.15, z: tgt.z } : undefined); brain.t = brain.delay * (0.6 + R() * 0.8); }
    return inp;
  }
  if (clear && brain.t <= 0 && me.cool <= 0 && me.wind <= 0 && (spellOf(m, me) === 'wave' ? dist < 3.2 * map.rScale : dist < me.kit.range * 0.95) && Math.abs(tgt.y - me.y) < 2.5) {
    me.fx = ux; me.fz = uz; inp.x = ux * 0.01; inp.z = uz * 0.01;   // face target
    // sometimes hold a charged shot: more often when the target is far away, or when one step would finish them
    const finish = tgt.hp <= me.kit.tap + me.kit.step;
    if (spellOf(m, me) === 'burst' && R() < (brain.charge ?? 0.3) + (finish ? 0.3 : 0)) {
      const want = finish ? 1 : 1 + Math.floor(R() * me.kit.steps);
      brain.hold = want * CHARGE.stepTime + 0.02; act(m, me, 'charge');
    } else { act(m, me, 'spell'); brain.t = brain.delay * (0.6 + R() * 0.8); }
  }
  return inp;
}
