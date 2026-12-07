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
// v25 air-charge rule: you get ONE charged shot per airtime. While charging or armed in the air you can still
// air-jump (if a jump remains) and dash / dodge — those do not cancel the charge. The slow-mo float only runs
// while that air charge is in use. The slot resets on landing, a gravity launcher, or a lift.
export const AIR = { cap: 2.8, grav: 0.08, drift: 0.22, damp: 10, shotHold: 0.38 };
// Stun / ragdoll: duration and fling scale with hit strength (and dmgMul, event damage, GIANT/TINY).
// A tap is a short flinch; a full charge is a long far ragdoll; smash is medium-high. After stun, a get-up, then
// jump/dodge immediately, plus STUN.immune seconds of stun-lock protection.
export const STUN = { min: 0.18, max: 1.55, cap: 1.8, exp: 0.55, immune: 0.5, getup: 0.2 };
// After you let go of a charge, the shot stays ARMED until a tap / a second RT press. Auto-fires after `time` seconds.
export const ARM = { time: 4 };
// v25: severe aim assist (replaces lock-on). Cone in degrees; bend 0..1 toward a visible rival at fire; curve is in-flight magnetism (deg/s).
export const ASSIST = { cone: 36, rangeK: 1.35, bend: 0.78, curve: 12, slow: 0.45, pull: 0.55 };
// v25 Smash melee: lunge then overhead AOE shockwave. dmg is the raw spell value (damage() then applies RULES.dmgMul, mods, GIANT/TINY).
export const SMASH = { dmg: 25, r: 3, lunge: 4.5, cd: 2.5, lungeT: 0.18, slamT: 0.22, airLunge: 2.2, airVy: -16, kb: 2.4, hold: 0.28 };
// Gravity launchers fling you straight up (Sahara). Distinct from perimeter pads (inward arc) and lifts (carry to a plane).
export const LAUNCH = { vy: 28, r: 1.85, cd: 1.45 };
// Gravity lifts: a column you step into that carries you between playable planes.
export const LIFT = { r: 1.55, speed: 11 };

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
    hp: RULES.hp, size: null, charging: false, armed: false, armedT: 0, chargeT: 0, charge: 0, shotDmg: 0, autoAmmo: AUTO.start, autoShot: false, alive: true, lastHit: null, kos: 0, place: 0,
    spells: ['burst', 'wave'], active: 0, lock: null, lookId: null, lookT: 0, smash: null, smashCd: 0, thrust: 0, airChargeUsed: false, stunImm: 0, getup: 0, stun: 0, tumble: 0 };
  spawn(f, map, sx, sz);
  return f;
}

function spawn(f, map, sx, sz) {
  f.x = sx * map.w * 0.5; f.z = sz * map.d * 0.5; f.y = 0; f.vx = f.vz = f.vy = 0;
  const l = Math.hypot(f.x, f.z) || 1; f.fx = -f.x / l; f.fz = -f.z / l;
  f.jumps = 0; f.dash = 0; f.wind = 0; f.cool = 0.6; f.ground = true; f.charging = false; f.armed = false; f.armedT = 0; f.chargeT = 0; f.safe = RULES.respawnSafe; f.lastHit = null; f.lookId = null; f.lookT = 0; f.lock = null; f.smash = null; f.smashCd = 0; f.thrust = 0; f.airChargeUsed = false; f.stunImm = 0; f.getup = 0; f.stun = 0; f.tumble = 0; f.airHang = null;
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
export const THEMES = { field: { id: 'field', name: 'Football Field' }, neo: { id: 'neo', name: 'Neo Skyway' }, candy: { id: 'candy', name: 'Candy Caldera' }, temple: { id: 'temple', name: 'Jade Temple' }, sahara: { id: 'sahara', name: 'Sahara Desert' } };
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
  if (map.theme === 'sahara') return makeSaharaLayout(map);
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

function blankLayout(theme) {
  return { theme, hill: null, hills: [], tower: null, trucks: [], rocks: [], pods: [], decks: [], walls: [], ramps: [], boxes: [], pads: [], arches: [], lifts: [], launchers: [], tunnels: [], spawns: null, pickSpots: [], caldera: null };
}
function padFreeOf(L) {
  return (x, z) => !L.boxes.some(b => Math.abs(x - b.x) < b.hx + 2 && Math.abs(z - b.z) < b.hz + 2) && !(L.lifts || []).some(v => Math.hypot(x - v.x, z - v.z) < (v.r || 1.6) + 2) && !(L.launchers || []).some(v => Math.hypot(x - v.x, z - v.z) < (v.r || 1.8) + 2);
}
function sprinklePads(L, s, minN, maxN, spots) {
  const padFree = padFreeOf(L);
  for (const [x0, z0] of spots) {
    const x = x0 * s, z = z0 * s;
    if (padFree(x, z) && Math.hypot(x, z) > 10 * s) L.pads.push({ x, z, r: 1.5 });
    if (L.pads.length >= (s < 1.3 ? minN : s < 2 ? minN + 2 : maxN)) break;
  }
}
function addTunnel(L, x0, z0, x1, z1, w, h) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const len = Math.max(2.4, alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0));
  const hx = alongX ? len / 2 : w / 2, hz = alongX ? w / 2 : len / 2, off = w / 2 + 0.42;
  if (alongX) {
    L.boxes.push({ kind: 'wall', x: cx, z: cz - off, hx, hz: 0.42, y0: 0, y1: h });
    L.boxes.push({ kind: 'wall', x: cx, z: cz + off, hx, hz: 0.42, y0: 0, y1: h });
  } else {
    L.boxes.push({ kind: 'wall', x: cx - off, z: cz, hx: 0.42, hz, y0: 0, y1: h });
    L.boxes.push({ kind: 'wall', x: cx + off, z: cz, hx: 0.42, hz, y0: 0, y1: h });
  }
  L.boxes.push({ kind: 'ceiling', x: cx, z: cz, hx: hx + 0.5, hz: hz + 0.5, y0: h - 0.35, y1: h + 0.15 });
  L.tunnels.push({ x: cx, z: cz, hx, hz, y0: 0, y1: h, alongX });
}
function addCourtyard(L, x, z, hx, hz, sx, sz, h, gateW) {
  const t = 0.55, half = (gateW || 4.4) / 2;
  // two outer walls (toward the map edge); the only exit is a tunnel-width gate on the inner X side
  L.boxes.push({ kind: 'wall', x: x + sx * hx, z, hx: t, hz: hz + t, y0: 0, y1: h });
  L.boxes.push({ kind: 'wall', x, z: z + sz * hz, hx: hx + t, hz: t, y0: 0, y1: h });
  const innerX = x - sx * hx;
  const z1a = z - hz, z1b = z - half;
  if (z1b - z1a > 0.8) L.boxes.push({ kind: 'wall', x: innerX, z: (z1a + z1b) / 2, hx: t, hz: (z1b - z1a) / 2, y0: 0, y1: h });
  const z2a = z + half, z2b = z + hz;
  if (z2b - z2a > 0.8) L.boxes.push({ kind: 'wall', x: innerX, z: (z2a + z2b) / 2, hx: t, hz: (z2b - z2a) / 2, y0: 0, y1: h });
  const innerZ = z - sz * hz;
  L.boxes.push({ kind: 'wall', x, z: innerZ, hx: hx + t, hz: t, y0: 0, y1: h });
}

// Candy Caldera — a diagonal chocolate river, an off-center NE volcano, a SW horseshoe berm,
// mid-height cookie island and a high frosting pair connected by a wafer. Not 4-corner + center.
function makeCandyLayout(map) {
  const s = map.w / 100, L = blankLayout('candy');
  L.hills.push({ kind: 'ridge', x: -18 * s, z: 8 * s, x2: 8 * s, z2: 16 * s, r: 5.4 * s, h: 2.3 });
  L.hills.push({ kind: 'ridge', x: 8 * s, z: -14 * s, x2: 30 * s, z2: -7 * s, r: 5 * s, h: 2.15 });
  L.hills.push({ kind: 'ridge', x: -36 * s, z: -14 * s, x2: 2 * s, z2: -16 * s, r: 6 * s, h: 2.55 });
  L.caldera = { x: 26 * s, z: 8 * s, r: 7.5 * s, y: 0.55 };
  L.hills.push({ kind: 'volcano', x: 26 * s, z: 8 * s, r: 9 * s, top: 3.2 * s, h: 4.2, volcano: true });
  L.hills.push({ kind: 'mesa', x: -28 * s, z: 4 * s, r: 7 * s, top: 3.5 * s, h: 2.7 });
  L.spawns = [
    { x: -32 * s, z: 6 * s },
    { x: 34 * s, z: -6 * s },
    { x: 22 * s, z: 14 * s },
    { x: -8 * s, z: -14 * s },
  ];
  const mid = { kind: 'island', plane: true, x: -10 * s, z: 10 * s, hx: 9 * s, hz: 6.4 * s, y0: 7.45, y1: 8.05 };
  L.boxes.push(mid); L.decks.push(mid);
  L.boxes.push({ kind: 'gummy', x: mid.x + 4.2 * s, z: mid.z - 0.6 * s, hx: 1.15, hz: 1.15, y0: mid.y1, y1: mid.y1 + 1.8 });
  L.boxes.push({ kind: 'pop', x: mid.x - 3.6 * s, z: mid.z + 2.2 * s, hx: 0.7, hz: 0.7, y0: mid.y1, y1: mid.y1 + 2.5 });
  L.lifts.push({ x: mid.x, z: mid.z, r: LIFT.r, y0: 0, y1: mid.y1 + 0.04 });
  L.pickSpots.push({ x: mid.x + 2.4, z: mid.z - 1.8, y: mid.y1 });
  const hi1 = { kind: 'island', plane: true, x: 0, z: -3 * s, hx: 8 * s, hz: 5.6 * s, y0: 15.35, y1: 16.05 };
  const hi2 = { kind: 'island', plane: true, x: 18 * s, z: -3 * s, hx: 7 * s, hz: 5.2 * s, y0: 15.35, y1: 16.05 };
  const bridge = { kind: 'deck', plane: true, x: (hi1.x + hi2.x) / 2, z: hi1.z, hx: (hi2.x - hi1.x) / 2 - 0.4, hz: 1.55, y0: 15.5, y1: 16.05 };
  L.boxes.push(hi1, hi2, bridge); L.decks.push(hi1, hi2, bridge);
  L.boxes.push({ kind: 'gummy', x: hi1.x - 3.2 * s, z: hi1.z + 1.6 * s, hx: 1.05, hz: 1.05, y0: hi1.y1, y1: hi1.y1 + 1.7 });
  L.boxes.push({ kind: 'pop', x: hi2.x + 2.4 * s, z: hi2.z - 1.2 * s, hx: 0.7, hz: 0.7, y0: hi2.y1, y1: hi2.y1 + 2.4 });
  L.boxes.push({ kind: 'gummy', x: hi2.x - 2 * s, z: hi2.z + 1.4 * s, hx: 1.0, hz: 1.0, y0: hi2.y1, y1: hi2.y1 + 1.6 });
  L.lifts.push({ x: hi1.x, z: hi1.z, r: LIFT.r, y0: 0, y1: hi1.y1 + 0.04 });
  L.pickSpots.push({ x: hi1.x + 2.2, z: hi1.z + 1.4, y: hi1.y1 }, { x: hi2.x - 1.5, z: hi2.z - 1.6, y: hi2.y1 });
  // ground cover — clusters along the river banks, not a 4-corner ring
  const groundCover = [[-16, 2, 'gummy', 1.2, 1.8], [4, -10, 'pop', 0.75, 2.4], [14, 6, 'gummy', 1.15, 1.7], [-22, -8, 'pop', 0.7, 2.3], [8, 14, 'gummy', 1.1, 1.65], [-4, 4, 'deck', 2.2, 0.7], [32, 2, 'pop', 0.7, 2.2], [-38, 10, 'gummy', 1.2, 1.8]];
  for (const [x, z, kind, r, h] of groundCover) {
    const y0 = 0, y1 = kind === 'deck' ? 0.75 : h;
    const b = { kind, x: x * s, z: z * s, hx: kind === 'deck' ? r : r, hz: kind === 'deck' ? r * 0.7 : r, y0, y1 };
    L.boxes.push(b);
    if (kind === 'deck') L.decks.push(b);
  }
  sprinklePads(L, s, 8, 16, [[40, 12], [-40, 12], [40, -12], [-40, -12], [32, 16], [-32, 16], [32, -16], [-32, -16], [12, 18], [-12, 18], [12, -18], [-12, -18], [46, 6], [-46, 6], [46, -6], [-46, -6], [20, -18], [-20, 18]]);
  L.hill = { x: 0, z: 0, r: 5 * s, h: 1.2 };
  return L;
}

// Jade Temple — processional N-S axis, ziggurat at the north, sunken east court, west hanging garden,
// and an upper sanctum way above the north approach. Not 4-corner + center.
function makeTempleLayout(map) {
  const s = map.w / 100, L = blankLayout('temple');
  L.hills.push({ kind: 'mesa', x: 0, z: 16 * s, r: 8 * s, top: 4 * s, h: 2.2 });
  L.hills.push({ kind: 'ziggurat', x: 0, z: -14 * s, r: 12 * s, top: 6 * s, h: 5.6, jade: true });
  L.hills.push({ kind: 'ridge', x: -28 * s, z: 8 * s, x2: -22 * s, z2: -6 * s, r: 5.2 * s, h: 3.1 });
  L.hills.push({ kind: 'mesa', x: 26 * s, z: 4 * s, r: 6.5 * s, top: 3.2 * s, h: 1.6 });
  L.spawns = [
    { x: -10 * s, z: 16 * s },
    { x: 10 * s, z: -16 * s },
    { x: 10 * s, z: 16 * s },
    { x: -10 * s, z: -16 * s },
  ];
  // colonnades along the plaza (offset from the axis so the approach stays open)
  for (const sx of [-1, 1]) for (const z of [-4, 2, 8, 13]) {
    L.boxes.push({ kind: 'column', x: sx * 9 * s, z: z * s, hx: 0.7, hz: 0.7, y0: 0, y1: 3.6 });
  }
  // low walls enclosing the east sunken court
  L.boxes.push({ kind: 'wall', x: 22 * s, z: 12 * s, hx: 8 * s, hz: 0.45, y0: 0, y1: 2.4 });
  L.boxes.push({ kind: 'wall', x: 30 * s, z: 4 * s, hx: 0.45, hz: 8 * s, y0: 0, y1: 2.4 });
  // west hanging garden (mid plane)
  const garden = { kind: 'deck', plane: true, x: -24 * s, z: 0, hx: 8.5 * s, hz: 6.2 * s, y0: 7.45, y1: 8.05 };
  L.boxes.push(garden); L.decks.push(garden);
  L.boxes.push({ kind: 'column', x: garden.x + 4 * s, z: garden.z + 2 * s, hx: 0.65, hz: 0.65, y0: garden.y1, y1: garden.y1 + 2.8 });
  L.boxes.push({ kind: 'column', x: garden.x - 3.4 * s, z: garden.z - 2.2 * s, hx: 0.65, hz: 0.65, y0: garden.y1, y1: garden.y1 + 2.8 });
  L.boxes.push({ kind: 'shrine', x: garden.x, z: garden.z + 3.2 * s, hx: 1.3, hz: 1.3, y0: garden.y1, y1: garden.y1 + 2.2 });
  L.lifts.push({ x: garden.x, z: garden.z, r: LIFT.r, y0: 0, y1: garden.y1 + 0.04 });
  L.pickSpots.push({ x: garden.x + 2.5, z: garden.z - 2, y: garden.y1 });
  // upper sanctum (high plane) over the north approach
  const sanctum = { kind: 'sanctum', plane: true, x: 0, z: -12 * s, hx: 12 * s, hz: 8 * s, y0: 15.35, y1: 16.1 };
  L.boxes.push(sanctum); L.decks.push(sanctum);
  L.boxes.push({ kind: 'shrine', x: 0, z: -16 * s, hx: 1.8, hz: 1.8, y0: sanctum.y1, y1: sanctum.y1 + 3.2 });
  L.boxes.push({ kind: 'column', x: -7 * s, z: -8 * s, hx: 0.7, hz: 0.7, y0: sanctum.y1, y1: sanctum.y1 + 3.0 });
  L.boxes.push({ kind: 'column', x: 7 * s, z: -8 * s, hx: 0.7, hz: 0.7, y0: sanctum.y1, y1: sanctum.y1 + 3.0 });
  L.boxes.push({ kind: 'column', x: -7 * s, z: -16 * s, hx: 0.7, hz: 0.7, y0: sanctum.y1, y1: sanctum.y1 + 3.0 });
  L.boxes.push({ kind: 'column', x: 7 * s, z: -16 * s, hx: 0.7, hz: 0.7, y0: sanctum.y1, y1: sanctum.y1 + 3.0 });
  L.boxes.push({ kind: 'wall', x: 0, z: -19.5 * s, hx: 10 * s, hz: 0.45, y0: sanctum.y1, y1: sanctum.y1 + 2.2 });
  L.lifts.push({ x: 0, z: -8 * s, r: LIFT.r, y0: 0, y1: sanctum.y1 + 0.04 });
  L.pickSpots.push({ x: -4 * s, z: -12 * s, y: sanctum.y1 }, { x: 5 * s, z: -10 * s, y: sanctum.y1 });
  sprinklePads(L, s, 8, 16, [[40, 12], [-40, 12], [40, -12], [-40, -12], [32, 16], [-32, 16], [32, -16], [-32, -16], [18, 18], [-18, 18], [18, -18], [-18, -18], [46, 6], [-46, 6], [46, -6], [-46, -6]]);
  L.hill = { x: 0, z: 0, r: 5 * s, h: 2 };
  return L;
}

// Sahara Desert — 4 walled corner compounds, L-shaped covered tunnels into a central arena,
// gravity launchers (center + one per corner), and sky-ruin planes reached by lifts.
function makeSaharaLayout(map) {
  const s = map.w / 100, hw = map.w / 2, hd = map.d / 2, L = blankLayout('sahara');
  L.hills.push({ kind: 'mesa', x: 0, z: 0, r: 11 * s, top: 6 * s, h: 1.5 });
  L.hills.push({ kind: 'mesa', x: -8 * s, z: 6 * s, r: 5 * s, top: 2.4 * s, h: 1.8 });
  L.hills.push({ kind: 'mesa', x: 10 * s, z: -5 * s, r: 4.6 * s, top: 2.2 * s, h: 1.6 });
  const qx = hw * 0.68, qz = hd * 0.62, chx = 8.6 * s, chz = 6.2 * s, wallH = 6.2, tunH = 3.05, tunW = 4.2;
  const quads = [
    { sx: -1, sz: 1, i: 0 },
    { sx: 1, sz: -1, i: 1 },
    { sx: 1, sz: 1, i: 2 },
    { sx: -1, sz: -1, i: 3 },
  ];
  L.spawns = [null, null, null, null];
  const openX = 14 * s, openZ = 9 * s;
  for (const q of quads) {
    const x = q.sx * qx, z = q.sz * qz;
    L.spawns[q.i] = { x, z };
    addCourtyard(L, x, z, chx, chz, q.sx, q.sz, wallH, tunW + 0.4);
    // L-shaped tunnel: inward in X to the arena's side, then in Z toward the open middle
    const gateX = x - q.sx * chx, gateZ = z;
    const midX = q.sx * openX, midZ = z;
    addTunnel(L, gateX, gateZ, midX, midZ, tunW, tunH);
    const midX2 = midX, midZ2 = q.sz * openZ;
    addTunnel(L, midX2, midZ, midX2, midZ2, tunW, tunH);
    // a corner launcher just inside the courtyard, toward the tunnel mouth
    L.launchers.push({ x: x - q.sx * (chx * 0.35), z: z - q.sz * (chz * 0.25), r: LAUNCH.r });
    // courtyard cover
    L.boxes.push({ kind: 'ruin', x: x + q.sx * 2.2 * s, z: z + q.sz * 2.0 * s, hx: 1.3, hz: 1.1, y0: 0, y1: 1.8 });
    L.boxes.push({ kind: 'pillar', x: x - q.sx * 3.4 * s, z: z + q.sz * 3.0 * s, hx: 0.6, hz: 0.6, y0: 0, y1: 2.6 });
  }
  L.launchers.push({ x: 0, z: 0, r: LAUNCH.r });
  // sky ruins (high planes) over the east and west of the central arena, leaving the middle open for the center launcher
  for (const sx of [-1, 1]) {
    const ruin = { kind: 'ruin', plane: true, x: sx * 16 * s, z: 0, hx: 8.5 * s, hz: 6.5 * s, y0: 15.35, y1: 16.05 };
    L.boxes.push(ruin); L.decks.push(ruin);
    L.boxes.push({ kind: 'wall', x: ruin.x, z: ruin.z + 5.4 * s, hx: 6 * s, hz: 0.45, y0: ruin.y1, y1: ruin.y1 + 2.0 });
    L.boxes.push({ kind: 'pillar', x: ruin.x - 4 * s, z: ruin.z - 2.4 * s, hx: 0.65, hz: 0.65, y0: ruin.y1, y1: ruin.y1 + 2.8 });
    L.boxes.push({ kind: 'pillar', x: ruin.x + 3.6 * s, z: ruin.z + 2.2 * s, hx: 0.65, hz: 0.65, y0: ruin.y1, y1: ruin.y1 + 2.8 });
    L.boxes.push({ kind: 'ruin', x: ruin.x + sx * 3.4 * s, z: ruin.z, hx: 1.4, hz: 1.2, y0: ruin.y1, y1: ruin.y1 + 1.7 });
    L.lifts.push({ x: ruin.x, z: ruin.z, r: LIFT.r, y0: 0, y1: ruin.y1 + 0.04 });
    L.pickSpots.push({ x: ruin.x - sx * 3, z: ruin.z + 2.2, y: ruin.y1 });
  }
  // a few midfield ruins as ground cover
  L.boxes.push({ kind: 'ruin', x: 0, z: 8 * s, hx: 1.6, hz: 1.2, y0: 0, y1: 1.9 });
  L.boxes.push({ kind: 'ruin', x: 0, z: -8 * s, hx: 1.6, hz: 1.2, y0: 0, y1: 1.9 });
  L.boxes.push({ kind: 'pillar', x: 6 * s, z: 3 * s, hx: 0.6, hz: 0.6, y0: 0, y1: 2.5 });
  L.boxes.push({ kind: 'pillar', x: -6 * s, z: -3 * s, hx: 0.6, hz: 0.6, y0: 0, y1: 2.5 });
  sprinklePads(L, s, 8, 14, [[40, 8], [-40, 8], [40, -8], [-40, -8], [28, 16], [-28, 16], [28, -16], [-28, -16], [12, 18], [-12, 18], [12, -18], [-12, -18], [46, 0], [-46, 0], [8, 0], [-8, 0], [0, 7], [0, -7], [6, 5], [-6, -5], [18, 4], [-18, 4], [18, -4], [-18, -4]]);
  const blocked = (x, z) => L.boxes.some(b => !isCeiling(b) && !b.plane && Math.abs(x - b.x) < b.hx + 1.1 && Math.abs(z - b.z) < b.hz + 1.1)
    || (L.lifts || []).some(v => Math.hypot(x - v.x, z - v.z) < (v.r || 1.6) + 1.2)
    || (L.launchers || []).some(v => Math.hypot(x - v.x, z - v.z) < (v.r || 1.8) + 1.2)
    || L.pads.some(p => Math.hypot(p.x - x, p.z - z) < 4);
  for (let x = -40 * s; x <= 40 * s && L.pads.length < 8; x += 6 * s) {
    for (let z = -16 * s; z <= 16 * s && L.pads.length < 8; z += 5 * s) {
      if (Math.hypot(x, z) < 8 * s) continue;
      if (Math.abs(x) > map.w * 0.46 || Math.abs(z) > map.d * 0.46) continue;
      if (!blocked(x, z)) L.pads.push({ x, z, r: 1.5 });
    }
  }
  L.hill = { x: 0, z: 0, r: 5 * s, h: 1.5 };
  return L;
}

export function hillHeight(L, x, z) { let g = 0; for (const H of (L.hills || [L.hill])) { const h = bump(H, x, z); if (h > g) g = h; } return g; }
export const inBox = (b, x, z, pad = 0) => Math.abs(x - b.x) <= b.hx + pad && Math.abs(z - b.z) <= b.hz + pad;
export const isPlane = b => !!(b && b.plane);
export const isCeiling = b => !!(b && b.kind === 'ceiling');
export function floorAt(L, x, z, yHint = 0) {
  let g = hillHeight(L, x, z), best = Math.abs(g - yHint);
  for (const b of L.boxes || []) {
    if (isCeiling(b) || !inBox(b, x, z, 0.15)) continue;
    const d = Math.abs(b.y1 - yHint);
    if (d < best || (d <= best + 0.05 && b.y1 > g)) { g = b.y1; best = d; }
  }
  return g;
}
export function findLift(m, f, pad = 0.2) {
  for (const v of m.layout.lifts || []) {
    if (!inArena(m, v.x, v.z)) continue;
    if (Math.hypot(f.x - v.x, f.z - v.z) > (v.r || LIFT.r) + pad) continue;
    if (f.y < v.y0 - 0.6 || f.y > v.y1 + 0.8) continue;
    return v;
  }
  return null;
}
// Floor under (x, z) for something whose feet were at yPrev: platform + hill, or the top of a box you came down onto.
export function groundAt(m, x, z, yPrev = 99) {
  if (!inArena(m, x, z)) return -Infinity;
  let g = hillHeight(m.layout, x, z);
  for (const b of m.layout.boxes) if (!isCeiling(b) && inBox(b, x, z, 0.1) && yPrev >= b.y1 - 0.3 && b.y1 > g) g = b.y1;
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
  if (m.layout.spawns) {
    for (const f of m.f) {
      const s = m.layout.spawns[f.i];
      if (s) { f.x = s.x; f.z = s.z; const l = Math.hypot(f.x, f.z) || 1; f.fx = -f.x / l; f.fz = -f.z / l; }
    }
  }
  for (const f of m.f) { // everyone starts on their quadrant hill, nudged off any solid cover
    let x = f.x, z = f.z;
    const blocked = (x, z) => m.layout.boxes.some(b => inBox(b, x, z, 0.45) && !isCeiling(b) && b.y0 < hillHeight(m.layout, x, z) + 1.6 && !b.plane);
    if (blocked(x, z)) { const ox = x, oz = z; for (let k = 1; k <= 16 && blocked(x, z); k++) { const a = k * 0.9, r = 0.8 * k; x = ox + Math.cos(a) * r; z = oz + Math.sin(a) * r; } f.x = x; f.z = z; }
    f.y = hillHeight(m.layout, f.x, f.z);
  }
  for (let i = 0; i < AUTO.maxOnMap; i++) { const p = dropPickup(m, 'ammo'); if (p) p.fall = 0; }
  m.nextAmmo = AUTO.every;
  return m;
}

// dir (optional, world XZ) steers a dodge: the client passes the move stick (camera-relative, 8-way) or, with the
// stick neutral, the camera's backward direction. Without dir (bots, old callers) the dodge goes where you face.


function resetAirCharge(f) { f.airChargeUsed = false; }
function startAirHang(m, f) {
  if (!f || f.ground || f.lift || f.airHang) return;
  f.airHang = { vx: f.vx, vy: f.vy, vz: f.vz, t: 0, hold: 0, padFly: !!f.padFly, jumped: false };
  f.airChargeUsed = true;
  m.events.push({ type: 'aircharge', id: f.id });
}

function startSmash(m, f) {
  if (!f.alive || (f.smashCd || 0) > 0 || f.smash) return;
  let dx = f.fx, dz = f.fz;
  const tgt = assistTarget(m, f, f.fx, f.fz);
  if (tgt) {
    const d = Math.hypot(tgt.x - f.x, tgt.z - f.z);
    if (d < SMASH.lunge + 4 && d > 0.2) { dx = (tgt.x - f.x) / d; dz = (tgt.z - f.z) / d; }
  }
  const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  const air = !f.ground;
  f.smash = { t: 0, phase: 'lunge', dx, dz, x0: f.x, z0: f.z, y0: f.y, dist: air ? SMASH.airLunge : SMASH.lunge, air, hit: false, slamT: 0, sx: 0, sz: 0 };
  f.smashCd = SMASH.cd; f.fx = dx; f.fz = dz; f.thrust = 0;
  if (air) { f.vy = Math.min(f.vy, SMASH.airVy); f.ground = false; }
  m.events.push({ type: 'smashstart', id: f.id, air: !!air, x: f.x, y: f.y, z: f.z });
}
function stepSmash(m, f, dt) {
  const s = f.smash; if (!s) return;
  s.t += dt; s.sx = 0; s.sz = 0;
  if (s.phase === 'lunge') {
    const u = Math.min(1, s.t / SMASH.lungeT), e = 1 - (1 - u) * (1 - u);
    const want = s.dist * e, gone = Math.hypot(f.x - s.x0, f.z - s.z0), left = Math.max(0, want - gone);
    const spd = left / Math.max(dt, 1e-4);
    s.sx = s.dx * spd; s.sz = s.dz * spd;
    if (s.air) f.vy = Math.min(f.vy, SMASH.airVy);
    if (s.t >= SMASH.lungeT) { s.phase = 'slam'; s.slamT = 0; }
  } else if (s.phase === 'slam') {
    s.slamT = (s.slamT || 0) + dt;
    if (s.air) f.vy = Math.min(f.vy, SMASH.airVy);
    const ready = s.air ? (f.ground || s.slamT >= 0.5) : s.slamT >= SMASH.slamT;
    if (ready && !s.hit) { s.hit = true; smashHit(m, f); }
    if (s.hit && s.slamT >= SMASH.slamT + 0.08) f.smash = null;
  }
}
function smashHit(m, f) {
  const r = SMASH.r * scaleOf(f), dmg = SMASH.dmg;
  m.events.push({ type: 'smash', id: f.id, x: f.x, y: f.y, z: f.z, r, dmg });
  for (const o of m.f) {
    if (o === f || !o.alive) continue;
    if (sameTeam(f, o)) continue;   // smash: no friendly fire or knockback
    const d = Math.hypot(o.x - f.x, o.z - f.z);
    if (d > r + 0.45 * scaleOf(o)) continue;
    if (Math.abs((o.y || 0) - (f.y || 0)) > 4.5) continue;
    const ux = d > 0.05 ? (o.x - f.x) / d : f.fx, uz = d > 0.05 ? (o.z - f.z) / d : f.fz;
    damage(m, o, dmg, f.id, o.x, o.y, o.z, 0.85);
    if (o.alive) knock(m, o, ux, uz, SMASH.kb, dmg, 1, f.id);
  }
}

export function act(m, f, a, dir) {
  if (f.stun > 0) return;   // stunned: no move, shoot, jump, dodge or smash until it wears off
  // 'cast' / 'release' take an optional world aim point { x, y, z } (tap / drag-aim raycast); 'dash' takes a direction
  if (m.over || m.pause > 0 || !f.alive) return;
  if (a === 'jump' && f.jumps < 3) { f.jumps++; f.vy = RULES.jumpV * Math.sqrt(m.mods.gravity); f.ground = false; m.events.push({ type: 'jump', id: f.id }); if (f.airHang) f.airHang.jumped = true; if ((f.charging || f.armed) && !f.lift) startAirHang(m, f); }
  if (a === 'dash' && f.dashWait <= 0) {
    const dl = dir ? Math.hypot(dir.x, dir.z) : 0; if (dl > 0.05) { f.dx = dir.x / dl; f.dz = dir.z / dl; } else { f.dx = f.fx; f.dz = f.fz; }
    f.dash = 0.17; f.dashWait = 0.65; m.events.push({ type: 'dash', id: f.id }); }
  // hold-to-charge: 'charge' on press, 'release' on let go. 'cast' = an instant tap (press + release).
  if ((a === 'release' || a === 'cast' || a === 'spell' || a === 'fire' || a === 'charge') && dir && dir.y !== undefined) f.aimPt = { x: dir.x, y: dir.y, z: dir.z };
  // second press / tap while a charge is ARMED (or still held) fires it
  if ((a === 'fire' || a === 'charge') && f.armed && f.wind <= 0) { fireCharged(m, f); return; }
  if (a === 'charge' && f.cool <= 0 && f.wind <= 0 && !f.charging && !f.armed) {
    if (spellOf(m, f) === 'wave') { f.casting = 'wave'; f.wind = 0.22; m.events.push({ type: 'windup', id: f.id, spell: 'wave' }); }
    else {
      if (!f.ground && !f.lift && f.airChargeUsed) return;   // one charged shot per airtime
      f.charging = true; f.chargeT = 0; f.charge = f.kit.tap; m.events.push({ type: 'chargestart', id: f.id, dmg: f.charge });
      if (!f.ground && !f.lift) { f.airChargeUsed = true; startAirHang(m, f); }
    }
  }
  // let go of the charge: it stays ARMED (glow + drawn-back scepter) until a tap, a second RT press, or the timeout
  if (a === 'release' && f.charging) armCharge(m, f);
  if (a === 'cast') {
    if (f.armed || f.charging) fireCharged(m, f);
    else { f.casting = 'burst'; f.shotDmg = f.kit.tap; f.wind = f.kit.wind; m.events.push({ type: 'windup', id: f.id, spell: 'burst', dmg: f.kit.tap }); }
  }
  // v10 context spell (screen tap / bots): a rival or a reflectable bolt inside the burst radius -> 360-degree orb burst; otherwise a bolt.
  // An armed / held charge always fires as a charged bolt. Burst on cooldown -> bolt.
  if (a === 'spell') {
    if (f.armed || (f.charging && f.charge > f.kit.tap)) { fireCharged(m, f); return; }
    if (burstReady(m, f)) { if (f.charging || f.armed) cancelCharge(m, f, 'burst'); act(m, f, 'deflect'); return; }
    if (f.charging) { fireCharged(m, f); return; }
    act(m, f, 'cast', dir); return;
  }
  if (a === 'autofire') {
    if ((f.autoAmmo || 0) <= 0 || f.cool > 0 || f.wind > 0) return;
    if (f.charging || f.armed) cancelCharge(m, f, 'auto');
    f.autoShot = true; act(m, f, 'cast', dir); return;
  }
  if (a === 'switch' && m.features.switchSpell && f.wind <= 0) { f.active = 1 - f.active; m.events.push({ type: 'switch', id: f.id, spell: spellOf(m, f) }); }
  if (a === 'deflect' && (f.deflectCool || 0) <= 0) { cancelCharge(m, f, 'deflect'); f.deflect = DEFLECT.active; f.deflectCool = DEFLECT.cool; m.events.push({ type: 'deflect', id: f.id, fx: f.fx, fz: f.fz }); melee(m, f); }
  if (a === 'lock' || a === 'unlock') { f.lock = null; }   // v25: lock-on removed; aim assist only
  if (a === 'smash') startSmash(m, f);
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
    knock(m, t, ux, uz, k.push * kb(DEFLECT.kbDmg), DEFLECT.kbDmg, 1, f.id);
    damage(m, t, DEFLECT.dmg, f.id, t.x, t.y + 1.1 * st, t.z, k.push); m.events.push({ type: 'melee', id: f.id, tgt: t.id, x: t.x, y: t.y + 1.1 * st, z: t.z }); }
}
export function armCharge(m, f) {
  if (!f.charging) return;
  f.charging = false; f.armed = true; f.armedT = ARM.time; f.shotDmg = f.charge;
  m.events.push({ type: 'chargearm', id: f.id, dmg: f.charge });
}
export function fireCharged(m, f) {
  if (!f.charging && !f.armed) return;
  const dmg = f.charge || f.shotDmg || f.kit.tap;
  if (!f.ground && !f.lift) f.airChargeUsed = true;
  f.charging = false; f.armed = false; f.armedT = 0; f.casting = 'burst'; f.shotDmg = dmg; f.wind = f.kit.wind;
  m.events.push({ type: 'windup', id: f.id, spell: 'burst', dmg });
  if (f.airHang) f.airHang.hold = AIR.shotHold;
}
export function cancelCharge(m, f, why) { if (!f.charging && !f.armed) return; f.charging = false; f.armed = false; f.armedT = 0; f.chargeT = 0; f.charge = 0; if (f.airHang) f.airHang = null; m.events.push({ type: 'chargecancel', id: f.id, why }); }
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
// v25: lock-on is gone. lockOn stays exported as a no-op so older tests/clients don't throw.
export function lockOn(m, f, ax, az) { if (f) f.lock = null; }
// Soft look: remember the best visible (LOS) non-teammate in the assist cone. Never locks, never tracks a LOCKED target.
export function look(m, f, dt, ax = 0, az = 0) {
  if (f.lock) f.lock = null;
  const tgt = assistTarget(m, f, ax, az);
  if (!tgt) { f.lookId = null; f.lookT = 0; return; }
  if (tgt.id !== f.lookId) { f.lookId = tgt.id; f.lookT = 0; }
  else f.lookT = (f.lookT || 0) + dt;
}
export function assistTarget(m, f, ax = 0, az = 0) {
  let best = null, ba = ASSIST.cone, bd = Infinity;
  const range = f.kit.range * (ASSIST.rangeK || 1.25);
  const dir = aimDir(f, ax, az);
  for (const o of m.f) {
    if (o === f || !o.alive || sameTeam(f, o)) continue;
    const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
    if (d > range || d < 0.01) continue;
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / d))) * 180 / Math.PI;
    if (a >= ASSIST.cone) continue;
    if (!losF(m, f, o)) continue;
    if (a < ba - 0.25 || (a <= ba + 0.25 && d < bd)) { ba = a; bd = d; best = o; }
  }
  return best;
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
  // prefer the LOS assist pick (skips teammates); fall back to the old nearest-in-cone check for bots / tests
  const soft = assistTarget(m, f, f.fx, f.fz); if (soft) return soft;
  let best = null, bd = Infinity;
  for (const o of m.f) { if (o === f || !o.alive || sameTeam(f, o)) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
    if (d > f.kit.range * 1.1 || d < 0.01 || (dx * f.fx + dz * f.fz) / d < Math.cos(RULES.assistCone * Math.PI / 180)) continue; if (d < bd) { bd = d; best = o; } }
  return best;
}
function aimAssist(m, f) {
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
  if (f.dash <= 0 && f.wind <= 0 && !f.smash && !(f.stun > 0)) {
    if (al > 0.25) { f.fx = ax / al; f.fz = az / al; }                        // aim stick / mouse sets facing
    else if (il > 0.15) { f.fx = ix / il; f.fz = iz / il; }
  }
  if (f.smash) stepSmash(m, f, dt);
  const k = Math.min(il, 1);
  const walk = map.walk * PACE.move * m.mods.speed;   // v25: full-speed run while charging or armed on the ground; air-charge slow-mo is the hang, not a walk multiplier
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
  const sx = f.smash ? (f.smash.sx || 0) : f.dash > 0 ? (f.dx ?? f.fx) * dsp : f.wx;
  const sz = f.smash ? (f.smash.sz || 0) : f.dash > 0 ? (f.dz ?? f.fz) * dsp : f.wz;
  const ox = f.x, oz = f.z;
  f.x += (sx + f.vx) * dt; f.z += (sz + f.vz) * dt;
  // ledge guard: your own walk/dodge can't carry you off the edge while grounded (knockback and jumping off still can)
  if (RULES.ledgeGuard && f.ground && (Math.hypot(f.vx, f.vz) < 2.5 || (f.kbU ?? 0) <= KB.guardU) && !inArena(m, f.x, f.z) && inArena(m, ox, oz)) {
    if (inArena(m, f.x, oz)) { f.z = oz; f.wz = 0; } else if (inArena(m, ox, f.z)) { f.x = ox; f.wx = 0; } else { f.x = ox; f.z = oz; f.wx = f.wz = 0; } }
  const drag = Math.exp(-(f.ground ? 2.6 : 1.3) * dt); f.vx *= drag; f.vz *= drag;
  // collide with bunkers, pillars and arch beams (circle vs box in XZ, only where the box spans the body height)
  f.bump = null;
  const inLiftCol = !!(f.lift || findLift(m, f));
  for (const b of m.layout.boxes) {
    if (!inArena(m, b.x, b.z)) continue;            // collapsed with the edge
    if (isCeiling(b)) continue;                     // ceilings are handled as a downward clamp below
    // riding a lift: pass through the destination plane instead of getting stuck on its underside
    if (inLiftCol && (isPlane(b) || b.kind === 'deck' || b.kind === 'island' || b.kind === 'sanctum')) continue;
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
  // gravity lifts: step into the column and it carries you to the other plane (both directions)
  f.liftCd = (f.liftCd || 0) - dt;
  if (f.liftExit && Math.hypot(f.x - f.liftExit.x, f.z - f.liftExit.z) > (f.liftExit.r || LIFT.r) + 0.4) f.liftExit = null;
  const ride = findLift(m, f);
  if (ride && !f.lift && f.liftCd <= 0 && !f.liftExit) {
    const mid = (ride.y0 + ride.y1) / 2;
    f.lift = { x: ride.x, z: ride.z, y0: ride.y0, y1: ride.y1, dir: f.y >= mid - 0.4 ? -1 : 1, r: ride.r || LIFT.r }; resetAirCharge(f);
    m.events.push({ type: 'lift', id: f.id, x: ride.x, z: ride.z, dir: f.lift.dir });
  } else if (!ride && f.lift) { f.liftExit = { x: f.lift.x, z: f.lift.z, r: f.lift.r }; f.lift = null; f.liftCd = 0.25; }
  if (f.lift) {
    const Lft = f.lift, kxz = Math.min(1, 8 * dt);
    f.x += (Lft.x - f.x) * kxz; f.z += (Lft.z - f.z) * kxz; f.wx *= 0.5; f.wz *= 0.5; f.vx *= 0.5; f.vz *= 0.5;
    f.vy = Lft.dir * LIFT.speed; f.padFly = false;
  }
  // air-charge float: only while the one air charge is in use. Jump and dash still work (dash skips the damp).
  if (!f.ground && !f.lift && (f.charging || f.armed) && !f.airHang) startAirHang(m, f);
  const hanging = !!(f.airHang && !f.lift && !f.ground && (f.charging || f.armed || (f.airHang.hold || 0) > 0) && f.dash <= 0);
  if (f.airHang) {
    f.airHang.t = (f.airHang.t || 0) + dt;
    if (f.airHang.hold > 0) f.airHang.hold -= dt;
  }
  if (hanging) {
    f.wx *= 0.85; f.wz *= 0.85;
    f.vx *= Math.exp(-AIR.damp * 0.45 * dt);
    f.vz *= Math.exp(-AIR.damp * 0.45 * dt);
    // light gravity so a mid-hang jump still rises; do not lerp back onto the pre-charge arc
    f.vy -= RULES.gravity * m.mods.gravity * AIR.grav * dt;
  }
  const old = f.y, wasGround = f.ground;
  if (f.lift || hanging) { /* vertical motion already set (lift / light hang gravity) */ }
  else { f.vy -= RULES.gravity * m.mods.gravity * dt; }
  if (!f.padFly && !hanging && !f.lift && f.vy < -PACE.maxFall) f.vy = -PACE.maxFall;       // floaty: capped fall speed (pad flights keep their exact arc)
  f.y += f.vy * dt; f.ground = false;
  // tunnel / plane ceilings: stop upward motion when the head hits a roof (lifts punch through their destination)
  if (!f.lift) {
    const head = f.y + 2.0 * scaleOf(f);
    for (const b of m.layout.boxes) {
      if (!isCeiling(b) && !(isPlane(b) && old + 2.0 * scaleOf(f) <= b.y0 + 0.05)) continue;
      if (!inBox(b, f.x, f.z, 0.15)) continue;
      if (head > b.y0 && f.y < b.y1 && old + 2.0 * scaleOf(f) <= b.y0 + 0.2) { f.y = b.y0 - 2.0 * scaleOf(f); if (f.vy > 0) f.vy = 0; }
    }
  }
  const g = groundAt(m, f.x, f.z, old);
  const arrivingLift = f.lift && f.lift.dir > 0 && f.y >= f.lift.y1 - 0.15;
  const leavingLift = f.lift && f.lift.dir < 0 && f.y <= f.lift.y0 + 0.2;
  if (f.lift && (arrivingLift || leavingLift)) {
    f.y = arrivingLift ? f.lift.y1 : Math.max(g, f.lift.y0); f.vy = 0; f.jumps = 0; f.ground = true; f.liftExit = { x: f.lift.x, z: f.lift.z, r: f.lift.r }; f.lift = null; f.padFly = false; f.liftCd = 0.25;
    if (arrivingLift && !wasGround) m.events.push({ type: 'land', id: f.id });
  } else if (!f.lift && f.vy <= 0 && f.y <= g && old >= g - 0.6) { if (!wasGround && f.air > 0.25) m.events.push({ type: 'land', id: f.id }); f.y = g; f.vy = 0; f.jumps = 0; f.ground = true; f.padFly = false; if (!wasGround) resetAirCharge(f); }
  f.air = f.ground ? 0 : (f.air || 0) + dt;
  if (f.airHang && (f.ground || (f.airHang.hold <= 0 && !f.charging && !f.armed))) {
    if (!f.charging && !f.armed && f.airHang.hold <= 0 && !f.ground) {
      f.vx = f.airHang.vx; f.vy = f.airHang.vy; f.vz = f.airHang.vz; f.padFly = !!f.airHang.padFly;
      m.events.push({ type: 'airresume', id: f.id });
    }
    if (f.ground || (!f.charging && !f.armed && f.airHang.hold <= 0)) f.airHang = null;
  }
  // launch pads around the perimeter throw you toward the middle of the field
  f.padCd = (f.padCd || 0) - dt;
  f.launchCd = (f.launchCd || 0) - dt;
  if (f.ground && !f.lift && f.launchCd <= 0) for (const p of (m.layout.launchers || [])) if (inArena(m, p.x, p.z) && Math.hypot(f.x - p.x, f.z - p.z) < (p.r || LAUNCH.r)) {
    f.vy = LAUNCH.vy; f.vx *= 0.25; f.vz *= 0.25; f.ground = false; f.jumps = 1; f.launchCd = LAUNCH.cd; f.padFly = true; f.wx = f.wz = 0; resetAirCharge(f);
    m.events.push({ type: 'launch', id: f.id, x: p.x, z: p.z }); break;
  }
  if (f.ground && f.padCd <= 0 && !f.lift && (f.launchCd || 0) < LAUNCH.cd - 0.05) for (const p of m.layout.pads) if (inArena(m, p.x, p.z) && Math.hypot(f.x - p.x, f.z - p.z) < p.r) {
    // fling toward the middle: land on the centre hill's slope (not the tower), flight time grows with distance but is capped
    const H = m.layout.hill || { x: 0, z: 0, r: 5 }, tx = H.x - f.x, tz = H.z - f.z, full = Math.hypot(tx, tz) || 1, D = Math.max(4, full - H.r * 0.55), T = Math.min(2.8, 1.1 + D / 80) * PACE.padTime, k = 1.3;
    const lx = f.x + tx / full * D, lz = f.z + tz / full * D, grav = RULES.gravity * m.mods.gravity;
    const v = D * k / (1 - Math.exp(-k * T)); f.vx = tx / full * v; f.vz = tz / full * v;
    f.vy = (hillHeight(m.layout, lx, lz) + 0.5 * grav * T * T) / T; f.ground = false; f.jumps = 1; f.padCd = 1.2; f.padFly = true; f.wx = f.wz = 0;
    m.events.push({ type: 'pad', id: f.id, x: p.x, z: p.z }); break;
  }
  if (f.charging) { const before = f.charge; f.chargeT += dt; f.charge = chargeDamage(f.kit, f.chargeT);
    if (f.charge > before) m.events.push({ type: 'chargestep', id: f.id, dmg: f.charge, full: f.charge >= CHARGE.max }); }
  if (f.armed) { f.armedT = (f.armedT || 0) - dt; if (f.armedT <= 0) fireCharged(m, f); }
  if (f.airHang && f.airHang.t >= AIR.cap && (f.charging || f.armed)) fireCharged(m, f);
  if (f.size) { f.size.t -= dt; if (f.size.t <= 0) { m.events.push({ type: 'sizeend', id: f.id, kind: f.size.kind }); f.size = null; } }
  f.dash -= dt; f.dashWait -= dt; f.cool -= dt; f.hitFlash -= dt; f.safe -= dt; f.deflect = Math.max(0, (f.deflect || 0) - dt); f.deflectCool = (f.deflectCool || 0) - dt;
  f.smashCd = (f.smashCd || 0) - dt; if (f.thrust) f.thrust = Math.max(0, f.thrust - dt);
  if (f.stunImm > 0) f.stunImm = Math.max(0, f.stunImm - dt);
  if (f.getup > 0) f.getup = Math.max(0, f.getup - dt);
  if (f.stun > 0) { f.stun -= dt; if (f.smash && !f.smash.hit) f.smash = null; if (f.stun <= 0) { f.stun = 0; f.tumble = 0; f.getup = STUN.getup; f.stunImm = STUN.immune; m.events.push({ type: 'stunend', id: f.id }); } }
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
export const KB = { tap: 0.25, max: 4.0, curve: 1.6, stunMax: 0.5, stunFrom: 0, sizeTaken: true, guardU: 0.3, lift: 6.5 };   // guardU: hits up to 30% charge can't push a grounded Dobee off the edge
export const kb = dmg => { const u = Math.max(0, Math.min(1, dmg / CHARGE.max)); return KB.tap + (KB.max - KB.tap) * Math.pow(u, KB.curve); };
const kbTaken = t => KB.sizeTaken ? (sizeK(t)?.taken ?? 1) : 1;
const hitAmp = (m, t, dmg, src) => {
  return Math.max(0, dmg * RULES.dmgMul * (m.mods?.damage ?? 1) * (src ? (sizeK(src)?.dealt ?? 1) : 1) * (sizeK(t)?.taken ?? 1));
};
export function stunTime(m, t, dmg, frac = 1, src = null) {
  src = src || (t.lastHit && m.f.find(o => o.id === t.lastHit)) || null;
  const dealt = hitAmp(m, t, dmg, src) * frac, lo = 5 * RULES.dmgMul, hi = CHARGE.max * RULES.dmgMul;
  const u = Math.max(0, Math.min(1, (dealt - lo) / Math.max(1e-6, hi - lo)));
  return Math.min(STUN.cap, (STUN.min + (STUN.max - STUN.min) * Math.pow(u, STUN.exp)));
}
// apply a knockback impulse of strength `push` (m/s before scaling) along (ux, uz), with `frac` = falloff (1 = direct)
function knock(m, t, ux, uz, push, dmg, frac, by) {
  const src = (by && m.f.find(o => o.id === by)) || (t.lastHit && m.f.find(o => o.id === t.lastHit)) || null;
  const amp = hitAmp(m, t, dmg, src) / Math.max(1e-6, dmg * RULES.dmgMul || 1);   // event damage + GIANT/TINY on top of raw dmg
  const hk = kbHp(t.hp) * PACE.kb * kbTaken(t) * Math.max(0.5, amp), L = kb(dmg) * frac * Math.max(0.5, amp);
  const u = Math.max(0, Math.min(1, dmg / CHARGE.max)) * frac;
  t.vx += ux * push * hk * (0.85 + 1.15 * u); t.vz += uz * push * hk * (0.85 + 1.15 * u); t.kbU = u;
  if (L >= 0.35 || u >= 0.12) { t.vy = Math.max(t.vy, (2.2 + KB.lift * L) * PACE.kbLift * Math.min(1.5, kbTaken(t))); t.ground = false; }
  const st = stunTime(m, t, dmg, frac);
  if (st > 0 && (t.stunImm || 0) <= 0) {
    t.stun = Math.max(t.stun || 0, st); t.tumble = Math.max(t.tumble || 0, Math.max(u, st / STUN.max));
    m.events.push({ type: 'stun', id: t.id, t: t.stun, u: t.tumble, ragdoll: true });
  }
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
  f.alive = false; f.charging = false; f.armed = false; f.armedT = 0; f.airHang = null; f.smash = null; f.thrust = 0; f.stun = 0; f.tumble = 0; f.getup = 0; m.elim.push(f.id);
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
    knock(m, t, ux / ul, uz / ul, s.push * k * AOE.kb, s.dmg, k, s.owner);
    damage(m, t, s.dmg * k, s.owner, t.x, by, t.z, s.push * k); hits.push(t.id);
  }
  m.events.push({ type: 'explode', id: s.owner, x: cx, y: cy, z: cz, r: R, c: u, dmg: s.dmg, direct, hits });
}
// pure falloff used by the explosion (exported for tests / UI): damage at distance d from a blast of `dmg`
export const splashAt = (dmg, d) => { const R = aoeRadius(dmg); return d > R ? 0 : dmg * (1 - (1 - AOE.edge) * (d / R)); };

// one movement sub-step of a bolt; returns false when it is gone (exploded)
function shotStep(m, s, dt) {
    if (s.assistId) {
      const tgt = m.f.find(o => o.id === s.assistId && o.alive);
      const src = m.f.find(o => o.id === s.owner);
      if (tgt && src && !sameTeam(src, tgt) && losF(m, src, tgt)) {
        const tx = tgt.x - s.x, ty = tgt.y + 1.1 * scaleOf(tgt) - s.y, tz = tgt.z - s.z, td = Math.hypot(tx, ty, tz) || 1;
        const sp = Math.hypot(s.vx, s.vy || 0, s.vz) || 1;
        const maxR = ASSIST.curve * Math.PI / 180 * dt, wantX = tx / td * sp, wantY = ty / td * sp, wantZ = tz / td * sp;
        const dx = wantX - s.vx, dy = wantY - (s.vy || 0), dz = wantZ - s.vz, dl = Math.hypot(dx, dy, dz);
        if (dl > 1e-6) { const k = Math.min(1, (maxR * sp) / dl); s.vx += dx * k; s.vy = (s.vy || 0) + dy * k; s.vz += dz * k;
          const nsp = Math.hypot(s.vx, s.vy, s.vz) || 1; s.vx *= sp / nsp; s.vy *= sp / nsp; s.vz *= sp / nsp; }
      }
    }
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
        knock(m, t, s.vx / sp, s.vz / sp, s.push, s.dmg, 1, s.owner);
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
  f.thrust = Math.max(f.thrust || 0, 0.3);   // hold the scepter out in front while the bolt leaves (~0.3 s, refreshed by auto-fire)
  const magnet = !f.cpu ? assistTarget(m, f, f.fx, f.fz) : null;
  if (pt) {
    // aimed shot (tap / drag-release): straight line from the orb to the point, then a strong bend toward the best visible rival
    if (magnet) {
      const by = magnet.y + 1.1 * scaleOf(magnet), kBend = ASSIST.bend;
      pt = { x: pt.x + (magnet.x - pt.x) * kBend, y: pt.y + (by - pt.y) * kBend, z: pt.z + (magnet.z - pt.z) * kBend };
    }
    const hd = Math.hypot(pt.x - f.x, pt.z - f.z); if (hd > 0.3) { f.fx = (pt.x - f.x) / hd; f.fz = (pt.z - f.z) / hd; }
    const tip = muzzleOf(f), dx = pt.x - tip.x, dy = pt.y - tip.y, dz = pt.z - tip.z, D = Math.hypot(dx, dy, dz) || 1;
    const dir = { x: dx / D, y: dy / D, z: dz / D }, at = muzzleClear(m, tip, dir);
    shot = { x: at.x, y: at.y, z: at.z, ox: tip.x, oy: tip.y, oz: tip.z, vx: dir.x * sv, vy: dir.y * sv, vz: dir.z * sv, aimed: true, assistId: magnet?.id || null };   /* v10: no stop point; v12: leaves the live scepter tip */
  } else {
    aimAssist(m, f);
    const tip = muzzleOf(f), tg = magnet || aimTarget(m, f);
    let vy = 0; if (tg) { const d = Math.hypot(tg.x - tip.x, tg.z - tip.z) || 1; vy = Math.max(-14, Math.min(14, (tg.y + 1.1 * scaleOf(tg) - tip.y) / (d / sv))); }
    let fx = f.fx, fz = f.fz;
    if (magnet && !f.cpu) {
      const d = Math.hypot(magnet.x - f.x, magnet.z - f.z) || 1, tx = (magnet.x - f.x) / d, tz = (magnet.z - f.z) / d, b = ASSIST.bend;
      fx = fx + (tx - fx) * b; fz = fz + (tz - fz) * b; const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L;
      f.fx = fx; f.fz = fz;
    }
    const spd = Math.hypot(sv, vy) || 1, dir = { x: fx * sv / spd, y: vy / spd, z: fz * sv / spd }, at = muzzleClear(m, tip, dir);
    shot = { x: at.x, z: at.z, y: at.y, ox: tip.x, oy: tip.y, oz: tip.z, vy: dir.y * spd, vx: dir.x * spd, vz: dir.z * spd, assistId: magnet?.id || tg?.id || null };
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
  const blocks = b => !isCeiling(b) && !b.plane && b.y0 < 2.5;
  const spots = m.layout.pickSpots || [];
  if (x === undefined && spots.length && m.rng() < 0.5) {
    const s = spots[Math.floor(m.rng() * spots.length)];
    if (Math.abs(s.x) <= m.cur.w * 0.42 && Math.abs(s.z) <= m.cur.d * 0.42 && !m.pickups.some(p => Math.hypot(p.x - s.x, p.z - s.z) < sep * 0.6)) { x = s.x; z = s.z; }
  }
  for (let t = 0; x === undefined && t < 60; t++) { let px, pz; const near = alive.length && t < 40 && m.rng() < 0.75;
    if (near) { const a = alive[Math.floor(m.rng() * alive.length)], ang = m.rng() * Math.PI * 2, rr = 6 + m.rng() * m.cur.w * 0.15; px = a.x + Math.cos(ang) * rr; pz = a.z + Math.sin(ang) * rr; }
    else { px = (m.rng() - 0.5) * m.cur.w * 0.8; pz = (m.rng() - 0.5) * m.cur.d * 0.8; }
    if (Math.abs(px) > m.cur.w * 0.42 || Math.abs(pz) > m.cur.d * 0.42) continue;
    if (t < 50 && m.pickups.some(p => Math.hypot(p.x - px, p.z - pz) < sep)) continue;
    if (!m.layout.boxes.some(b => blocks(b) && Math.abs(px - b.x) < b.hx + 1 && Math.abs(pz - b.z) < b.hz + 1)) { x = px; z = pz; } }
  if (x === undefined) return null;
  const ammo = kind === 'ammo', p = { id: 'u' + (m.puid = (m.puid || 0) + 1), kind, x, z, y: floorAt(m.layout, x, z, 99), fall: ammo ? AUTO.fallTime : POWERUPS.fallTime, life: ammo ? AUTO.life : POWERUPS.life };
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
    for (const b of m.layout.boxes) { if (b.y1 - b.y0 < NAVAI.coverH || b.y0 > 0.5 || isCeiling(b) || b.plane || !inArena(m, b.x, b.z) || b.kind === 'tower' || b.kind === 'spire') continue;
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
    brain.path = m.nav.path(me.x, me.z, g.x, g.z, me.y) || null; brain.goal = { x: g.x, z: g.z }; brain.pathT = NAVAI.repath; brain.wp = 1; }
  const P = brain.path; if (!P || P.length < 2) return null;
  const near = p => Math.hypot(p.x - me.x, p.z - me.z) < NAVAI.reach && Math.abs((p.y ?? me.y) - me.y) < 2.2;
  while (brain.wp < P.length - 1 && near(P[brain.wp])) brain.wp++;
  const q = P[brain.wp], dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz), dy = (q.y ?? me.y) - me.y;
  if (d < (LIFT.r + 0.5) && Math.abs(dy) > 2.2) {
    if (d > 0.25 && !me.lift) return { x: dx / d, z: dz / d };
    return d > 0.05 ? { x: dx / d * 0.35, z: dz / d * 0.35 } : { x: 0, z: 0 };
  }
  if (brain.wp >= P.length - 1 && d < NAVAI.reach && Math.abs(dy) < 2.2) return null;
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
  if ((me.smashCd || 0) <= 0 && !me.smash && !me.charging && !me.armed && me.wind <= 0 && dist < SMASH.lunge + 0.8 && R() < dt * 1.4) { act(m, me, 'smash'); return inp; }
  if (me.armed && me.wind <= 0) { act(m, me, 'fire', { x: tgt.x, y: tgt.y + 0.15, z: tgt.z }); brain.t = brain.delay * (0.6 + R() * 0.8); }
  if (me.cool <= 0 && !me.charging && !me.armed && burstReady(m, me) && R() < dt * (brain.melee ?? 1.2)) act(m, me, 'spell');   // close up: the spell becomes the orb burst (same rule as a screen tap)
  if (me.bump) { inp.x += -me.bump.z * brain.strafe * 1.2; inp.z += me.bump.x * brain.strafe * 1.2; }
  const clear = losF(m, me, tgt);
  if (m.features.switchSpell && me.wind <= 0) { const want = dist < 3.2 * map.rScale * 0.9 ? 1 : 0; if (me.active !== want) act(m, me, 'switch'); }
  if (me.charging) {
    me.fx = ux; me.fz = uz;
    if (me.chargeT >= brain.hold || (!clear && me.chargeT > 0.2) || dist > me.kit.range) { const aim = me.charge > me.kit.tap && clear ? { x: tgt.x, y: tgt.y + 0.15, z: tgt.z } : undefined; act(m, me, 'release', aim); act(m, me, 'fire', aim); brain.t = brain.delay * (0.6 + R() * 0.8); }
    return inp;
  }
  if (clear && brain.t <= 0 && me.cool <= 0 && me.wind <= 0 && (spellOf(m, me) === 'wave' ? dist < 3.2 * map.rScale : dist < me.kit.range * 0.95)) {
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
