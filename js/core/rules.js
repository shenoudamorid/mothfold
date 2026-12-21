// The whole game as pure logic. No drawing, no sound, no timers, no DOM.
// Everything in the run state is plain JSON, so a run can be saved, restored,
// undone and simulated.

import { clipPolygon, polygonArea, rectPolygon, reflect, sideOf } from './geometry.js';
import { roll, rollInt, rollRange, pick, hashSeed } from './rng.js';
import { KEEPSAKES } from './content.js';

export const PAGE_W = 360;
export const PAGE_H = 520;
export const R = 20;
export const PERFECT = 7;
const EDGE = 26;
const PAGE = rectPolygon(PAGE_W, PAGE_H);

export const TYPE = {
  SLEEPER: 's', SHADOW: 'd', WALKER: 'w', RESTLESS: 'r', GREAT: 'g', WISH: '*',
};

/* ---------- tuning ---------- */

export function nightPlan(night) {
  return {
    goal: Math.min(40, 6 + night * 2),
    colors: night <= 2 ? 3 : night <= 5 ? 4 : night <= 9 ? 5 : 6,
    start: Math.min(11, 7 + Math.floor(night / 2)),
    arrivals: Math.min(10, 1.65 + night * 0.31),
    walker: night >= 3 ? Math.min(0.26, 0.1 + night * 0.016) : 0,
    restless: night >= 6 ? Math.min(0.2, 0.06 + (night - 5) * 0.018) : 0,
    holes: night >= 4 ? Math.min(3, 1 + Math.floor((night - 4) / 4)) : 0,
    great: night % 5 === 0,
    omen: night >= 2 ? 0.26 : 0,
  };
}

const has = (st, id) => st.keep[id] || 0;
export const capacity = (st) => 20 + 3 * has(st, 'hem');
export const reachFactor = (st) => 0.64 * (1 + 0.2 * has(st, 'hands'));
export const undosPerNight = (st) => 1 + has(st, 'second');
export const threadBonus = (streak) => 1 + 0.2 * Math.min(10, Math.max(0, streak - 1));

const isColored = (b) => b.k !== TYPE.SHADOW && b.k !== TYPE.WISH;
const weight = (b) => (b.k === TYPE.WISH ? 0 : b.k === TYPE.GREAT ? 4 : 1);
export const load = (st) => st.blots.reduce((s, b) => s + weight(b), 0);

/* ---------- starting a run ---------- */

export function newRun({ mode = 'long', seed = (Math.random() * 2 ** 32) >>> 0, unlocked = null } = {}) {
  const st = {
    v: 1,
    mode,
    seed: typeof seed === 'string' ? hashSeed(seed) : seed >>> 0,
    rs: 0,
    nextId: 1,
    night: 0,
    goal: 0,
    home: 0,
    score: 0,
    streak: 0,
    folds: 0,
    blots: [],
    next: [],
    holes: [],
    keep: {},
    offer: null,
    undos: 1,
    soaked: false,
    rescued: false,
    over: false,
    phase: 'play', // play | morning | over
    omenGap: 0,
    eclipse: 0,
    beam: null,
    sky: [], // every moth woken leaves a star: [x, y, kind, points]
    creases: [], // the last few creases, for drawing
    moths: 0,
    perfects: 0,
    bestFold: 0,
    bestStreak: 0,
    shadowsCleared: 0,
    timeLeft: mode === 'candle' ? 90 : null,
    unlocked: unlocked || KEEPSAKES.filter((k) => !k.needs).map((k) => k.id),
  };
  st.rs = st.seed;
  startNight(st);
  return st;
}

export function startNight(st) {
  st.night += 1;
  const plan = nightPlan(st.night);
  st.goal = plan.goal;
  st.home = Math.min(plan.goal - 1, 2 * has(st, 'half'));
  st.blots = [];
  st.next = [];
  st.holes = [];
  st.creases = [];
  st.beam = null;
  st.eclipse = 0;
  st.soaked = false;
  st.rescued = false;
  st.offer = null;
  st.omenGap = 0;
  st.undos = undosPerNight(st);
  st.phase = 'play';

  if (plan.great) {
    addBlot(st, { k: TYPE.GREAT, x: PAGE_W / 2 + rollRange(st, -50, 50), y: PAGE_H * rollRange(st, 0.36, 0.6), r: 36, c: rollInt(st, plan.colors), hp: 3 });
  }
  for (let i = 0; i < plan.holes; i++) {
    const p = freeSpot(st, 34, 60);
    st.holes.push({ x: Math.round(p.x), y: Math.round(p.y), r: Math.round(rollRange(st, 26, 36)) });
  }
  // Deal the opening colours evenly, so every night starts with pairs to find.
  const first = rollInt(st, plan.colors);
  for (let i = 0; i < plan.start; i++) {
    const p = freeSpot(st, R);
    addBlot(st, { k: TYPE.SLEEPER, x: p.x, y: p.y, r: R, c: (first + i) % plan.colors });
  }
  if (st.night === 3) turnInto(st, TYPE.WALKER);
  if (st.night === 6) turnInto(st, TYPE.RESTLESS);
  forecast(st);
}

function turnInto(st, k) {
  const b = st.blots.find((x) => x.k === TYPE.SLEEPER);
  if (b) dress(st, b, k);
}

function dress(st, b, k) {
  b.k = k;
  if (k === TYPE.WALKER) b.dir = Math.round(rollRange(st, 0, 628)) / 100;
  if (k === TYPE.RESTLESS) b.t = 5;
}

function addBlot(st, b) {
  b.id = st.nextId++;
  b.x = clampX(b.x, b.r);
  b.y = clampY(b.y, b.r);
  st.blots.push(b);
  return b;
}

const clampX = (x, r) => Math.max(r + 5, Math.min(PAGE_W - r - 5, x));
const clampY = (y, r) => Math.max(r + 5, Math.min(PAGE_H - r - 5, y));

/** Find open cloth: sample a handful of points and keep the roomiest. */
function freeSpot(st, r, pad = 12, extra = []) {
  let best = null;
  let bestGap = -Infinity;
  for (let i = 0; i < 14; i++) {
    const x = rollRange(st, EDGE, PAGE_W - EDGE);
    const y = rollRange(st, EDGE, PAGE_H - EDGE);
    let gap = 90;
    for (const b of st.blots) gap = Math.min(gap, Math.hypot(b.x - x, b.y - y) - b.r - r);
    for (const b of st.next) gap = Math.min(gap, Math.hypot(b.x - x, b.y - y) - b.r - r);
    for (const h of st.holes) gap = Math.min(gap, Math.hypot(h.x - x, h.y - y) - h.r - r);
    for (const e of extra) gap = Math.min(gap, Math.hypot(e.x - x, e.y - y) - e.r - r);
    if (gap > bestGap) { bestGap = gap; best = { x, y }; }
    if (gap >= pad && i >= 2) break;
  }
  return best;
}

/** Decide who arrives after the next fold. Shown to the player in advance. */
function forecast(st, fewer = 0) {
  const plan = nightPlan(st.night);
  st.next = [];
  if (st.quiet) return; // the tutorial sets its own table
  const awake = st.blots.filter(isColored).length;
  let n = Math.floor(plan.arrivals + roll(st)) - fewer;
  n = Math.max(n, 6 - awake, 0);
  for (let i = 0; i < n; i++) {
    const p = freeSpot(st, R);
    const b = { k: TYPE.SLEEPER, x: p.x, y: p.y, r: R, c: rollInt(st, plan.colors) };
    const t = roll(st);
    if (t < plan.restless) dress(st, b, TYPE.RESTLESS);
    else if (t < plan.restless + plan.walker) dress(st, b, TYPE.WALKER);
    st.next.push(b);
  }
  // Never leave a sky with no pair in it.
  const count = {};
  for (const b of st.blots.concat(st.next)) if (isColored(b)) count[b.c] = (count[b.c] || 0) + 1;
  if (!Object.values(count).some((v) => v >= 2) && st.next.length) {
    const host = st.blots.find(isColored);
    st.next[0].c = host ? host.c : st.next[st.next.length - 1].c;
  }
}

/** After a great fold the sky can be nearly bare. Top it up so there is always a pair to find. */
function restock(st, rep) {
  if (st.quiet) return;
  const { colors } = nightPlan(st.night);
  const awake = () => st.blots.filter(isColored);
  const paired = () => awake().some((a) => awake().some((b) => a !== b && a.c === b.c));
  while (awake().length < 4 || !paired()) {
    const p = freeSpot(st, R);
    const twin = awake().length && !paired() ? pick(st, awake()).c : rollInt(st, colors);
    rep.arrived.push(addBlot(st, { k: TYPE.SLEEPER, x: p.x, y: p.y, r: R, c: twin }).id);
  }
}

/* ---------- the fold ---------- */

function pairs(a, b) {
  if (a.k === TYPE.SHADOW || b.k === TYPE.SHADOW) return a.k === b.k;
  if (a.k === TYPE.WISH || b.k === TYPE.WISH) return true;
  return a.c === b.c;
}

/**
 * Work out what a crease would do, without doing it. The same function feeds the
 * landing marks on screen and the fold itself, so the preview can never lie.
 */
export function planFold(st, crease) {
  const reach = reachFactor(st);
  const flap = [];
  const still = [];
  const pinned = [];
  for (const b of st.blots) {
    const d = sideOf(crease, b.x, b.y);
    if (Math.abs(d) < b.r * 0.5) pinned.push(b);
    else if (d > 0) flap.push({ b, p: reflect(crease, b.x, b.y) });
    else still.push(b);
  }

  const options = [];
  for (const f of flap) {
    for (const s of still) {
      if (!pairs(f.b, s)) continue;
      const dist = Math.hypot(f.p.x - s.x, f.p.y - s.y);
      if (dist <= reach * (f.b.r + s.r)) options.push({ f, s, dist });
    }
  }
  options.sort((a, b) => a.dist - b.dist || a.f.b.id - b.f.b.id);

  const used = new Map(); // blot id -> how many times it has been matched
  const room = (b) => (b.k === TYPE.GREAT ? b.hp : 1) - (used.get(b.id) || 0) > 0;
  const moths = [];
  const hush = [];
  for (const o of options) {
    if (!room(o.f.b) || !room(o.s)) continue;
    used.set(o.f.b.id, (used.get(o.f.b.id) || 0) + 1);
    used.set(o.s.id, (used.get(o.s.id) || 0) + 1);
    const hit = { a: o.f.b, b: o.s, x: o.s.x, y: o.s.y, perfect: o.dist <= PERFECT, dist: o.dist };
    (o.s.k === TYPE.SHADOW ? hush : moths).push(hit);
  }

  const misses = [];
  let wax = has(st, 'wax');
  const border = has(st, 'border') ? 52 : 0;
  for (const f of flap) {
    if (used.has(f.b.id)) continue;
    const { x, y } = f.p;
    const miss = { a: f.b, x, y, what: 'shadow', on: null };
    if (f.b.k === TYPE.SHADOW || f.b.k === TYPE.WISH || f.b.k === TYPE.GREAT) miss.what = 'nothing';
    else if (x < 4 || y < 4 || x > PAGE_W - 4 || y > PAGE_H - 4) miss.what = 'off';
    else if (st.holes.some((h) => Math.hypot(h.x - x, h.y - y) < h.r + 4)) miss.what = 'hole';
    else {
      const under = still.concat(pinned)
        .map((s) => ({ s, d: Math.hypot(s.x - x, s.y - y) }))
        .filter((o) => o.d < 0.72 * (f.b.r + o.s.r))
        .sort((p, q) => p.d - q.d)[0];
      if (under) {
        const s = under.s;
        if (used.has(s.id) || s.k === TYPE.SHADOW || s.k === TYPE.GREAT || s.k === TYPE.WISH) miss.what = 'nothing';
        else { miss.what = 'smother'; miss.on = s; }
      } else if (border && (x < border || y < border || x > PAGE_W - border || y > PAGE_H - border)) {
        miss.what = 'off';
      }
      if ((miss.what === 'shadow' || miss.what === 'smother') && wax > 0) { wax -= 1; miss.what = 'waxed'; miss.on = null; }
    }
    misses.push(miss);
  }

  const shadows = misses.filter((m) => m.what === 'shadow').length;
  const smothered = new Set(misses.filter((m) => m.what === 'smother').map((m) => m.on.id)).size;
  return {
    crease, flap, pinned, moths, hush, misses,
    shadows, smothered,
    changes: moths.length + hush.length + shadows + smothered > 0,
    area: polygonArea(clipPolygon(PAGE, crease)) / (PAGE_W * PAGE_H),
  };
}

function inBeam(st, x, y) {
  return !!st.beam && Math.abs((x - st.beam.x) * st.beam.nx + (y - st.beam.y) * st.beam.ny) < st.beam.w;
}

function speciesFor(st, hit, n, streak, lit) {
  const { a, b } = hit;
  if (a.k === TYPE.WISH || b.k === TYPE.WISH) return 'wish';
  if ([a, b].some((x) => x.k === TYPE.RESTLESS && x.t <= 1)) return 'nick';
  if (a.paw && b.paw === a.paw) return 'paw';
  if (a.k === TYPE.WALKER || b.k === TYPE.WALKER) return 'walker';
  if (lit) return 'beam';
  const kind = ['ember', 'rain', 'honey', 'fern', 'dusk', 'milk'][b.k === TYPE.GREAT ? a.c : b.c];
  if (n >= 3) return `${kind}-grand`;
  if (streak >= 5) return `${kind}-late`;
  return `${kind}-${hit.perfect ? 'fine' : 'plain'}`;
}

/**
 * Fold the night. Mutates `st` and returns a report that the screen plays back.
 * Returns null when the crease would change nothing: that never costs a turn.
 */
export function applyFold(st, crease) {
  if (st.phase !== 'play') return null;
  const plan = planFold(st, crease);
  if (!plan.changes) return null;

  const wasSoaked = st.soaked;
  const rep = {
    crease, moths: [], hush: [], shadows: [], smothered: [], gone: [],
    n: 0, gained: 0, streak: 0, pinned: plan.pinned.length,
    great: null, clearSky: false, nightDone: false,
    arrived: [], burst: [], omen: null, swept: [], saved: false, soaked: false, over: false,
  };
  st.folds += 1;
  st.eclipse = Math.max(0, st.eclipse - 1);

  const n = plan.moths.length;
  if (n > 0) st.streak += 1;
  else if (!plan.hush.length) st.streak = has(st, 'thimble') ? Math.floor(st.streak / 2) : 0;
  st.bestStreak = Math.max(st.bestStreak, st.streak);
  const mult = threadBonus(st.streak);
  const remove = new Set();

  const wake = (hit, species, points) => {
    const kind = species.split('-')[0];
    rep.moths.push({ x: hit.x, y: hit.y, species, points, perfect: hit.perfect, c: hit.b.c ?? hit.a.c, from: [hit.a.id, hit.b.id] });
    rep.gained += points;
    st.sky.push([Math.round(hit.x), Math.round(hit.y), kind, points]);
  };

  for (const hit of plan.moths) {
    const lit = inBeam(st, hit.x, hit.y);
    const species = speciesFor(st, hit, n, st.streak, lit);
    let pts = 10 * n;
    if (hit.perfect) { pts += has(st, 'star') ? 30 : 10; st.perfects += 1; }
    if (lit) pts *= 2;
    if (species === 'paw' && has(st, 'treats')) pts *= 2;
    wake(hit, species, Math.round(pts * mult));
    for (const b of [hit.a, hit.b]) {
      if (b.k !== TYPE.GREAT) remove.add(b.id);
      else {
        b.hp -= 1;
        rep.great = { id: b.id, hp: b.hp, x: b.x, y: b.y };
      }
    }
    if (hit.perfect && has(st, 'bone')) {
      const near = nearest(st.blots.filter((b) => b.k === TYPE.SHADOW && !remove.has(b.id)), hit.x, hit.y);
      if (near) { remove.add(near.id); rep.swept.push(near.id); st.shadowsCleared += 1; }
    }
  }
  st.home += n;

  for (const h of plan.hush) {
    remove.add(h.a.id);
    remove.add(h.b.id);
    st.shadowsCleared += 2;
    rep.hush.push({ x: h.x, y: h.y, from: [h.a.id, h.b.id] });
    rep.gained += 4;
    if (has(st, 'broom')) st.home += 1;
  }

  if (n >= 3 && has(st, 'flame')) {
    const spare = st.blots.filter((b) => b.k !== TYPE.SHADOW && b.k !== TYPE.GREAT && b.k !== TYPE.WISH && !remove.has(b.id));
    if (spare.length) {
      const b = pick(st, spare);
      remove.add(b.id);
      wake({ a: b, b, x: b.x, y: b.y, perfect: false }, `${['ember', 'rain', 'honey', 'fern', 'dusk', 'milk'][b.c]}-plain`, Math.round(10 * mult));
      st.home += 1;
    }
  }

  if (rep.great) {
    const g = st.blots.find((b) => b.id === rep.great.id);
    if (g.hp <= 0) {
      remove.add(g.id);
      rep.great.done = true;
      const pts = Math.round((150 + st.night * 10) * mult);
      wake({ a: g, b: g, x: g.x, y: g.y, perfect: false }, 'great', pts);
      st.home += 4;
      for (const b of st.blots) if (b.k === TYPE.SHADOW && !remove.has(b.id)) { remove.add(b.id); rep.swept.push(b.id); }
    } else {
      const colors = nightPlan(st.night).colors;
      g.c = (g.c + 1 + rollInt(st, colors - 1)) % colors;
      rep.great.c = g.c;
    }
  }

  // Misses. Work from the plan so the marks and the outcome agree.
  for (const m of plan.misses) {
    if (remove.has(m.a.id) && m.what === 'smother') continue;
    if (m.what === 'smother' && !remove.has(m.on.id)) {
      const t = st.blots.find((b) => b.id === m.on.id);
      if (t.k !== TYPE.SHADOW) { becomeShadow(t); rep.smothered.push(t.id); }
    }
  }
  st.blots = st.blots.filter((b) => !remove.has(b.id));
  rep.gone = [...remove];
  for (const m of plan.misses) {
    if (m.what === 'shadow') rep.shadows.push(addBlot(st, { k: TYPE.SHADOW, x: m.x, y: m.y, r: 16 }).id);
  }

  st.score += rep.gained;
  st.moths += rep.moths.length;
  rep.n = rep.moths.filter((m) => m.species !== 'great').length;
  rep.streak = st.streak;
  st.bestFold = Math.max(st.bestFold, rep.n);
  st.creases.push([crease.px, crease.py, crease.nx, crease.ny].map((v) => Math.round(v * 1000) / 1000));
  if (st.creases.length > 6) st.creases.shift();
  if (st.mode === 'candle') { st.timeLeft += rep.n * 2.5; }

  if (!st.quiet && !st.blots.some((b) => b.k !== TYPE.WISH) && rep.n > 0) {
    rep.clearSky = true;
    st.score += 200;
    rep.gained += 200;
    st.home += 1;
    st.sky.push([PAGE_W / 2, PAGE_H / 2, 'clear', 200]);
  }

  if (st.home >= st.goal) {
    finishNight(st, rep);
    return rep;
  }

  const recovering = wasSoaked && load(st) <= capacity(st);
  if (wasSoaked && !recovering) {
    endRun(st);
    rep.over = true;
    return rep;
  }

  walkAndTick(st, rep);
  if (recovering) {
    rep.saved = true;
    st.soaked = false;
    st.rescued = true;
  } else {
    for (const b of st.next) rep.arrived.push(addBlot(st, { ...b }).id);
    omen(st, rep);
    restock(st, rep);
  }
  relax(st);
  if (st.beam && !(rep.omen && rep.omen.type === 'beam') && --st.beam.t <= 0) st.beam = null;
  forecast(st, rep.n >= 2 && has(st, 'dew') ? 1 : 0);

  // The first overflow each night grants one last crease. The second ends the run.
  if (load(st) > capacity(st)) {
    if (st.rescued) { endRun(st); rep.over = true; } else { st.soaked = true; rep.soaked = true; }
  }
  return rep;
}

function becomeShadow(b) {
  b.k = TYPE.SHADOW;
  b.r = 16;
  delete b.c; delete b.dir; delete b.t; delete b.paw;
}

const nearest = (list, x, y) => list
  .map((b) => ({ b, d: Math.hypot(b.x - x, b.y - y) }))
  .sort((p, q) => p.d - q.d)[0]?.b;

function walkAndTick(st, rep) {
  for (const b of [...st.blots]) {
    if (b.k === TYPE.WALKER) {
      const p = nextStep(b);
      b.x = p.x; b.y = p.y; b.dir = p.dir;
    } else if (b.k === TYPE.RESTLESS && !rep.arrived.includes(b.id)) {
      b.t -= 1;
      if (b.t <= 0) {
        rep.burst.push({ id: b.id, x: b.x, y: b.y });
        const a0 = rollRange(st, 0, 6.28);
        becomeShadow(b);
        for (let i = 0; i < 2; i++) {
          rep.shadows.push(addBlot(st, { k: TYPE.SHADOW, x: b.x + Math.cos(a0 + i * 2.4) * 38, y: b.y + Math.sin(a0 + i * 2.4) * 38, r: 16 }).id);
        }
      }
    } else if (b.k === TYPE.WISH) {
      b.t -= 1;
      if (b.t <= 0) { st.blots = st.blots.filter((x) => x !== b); rep.gone.push(b.id); }
    }
  }
}

/** Where a sleepwalker will stand after the next fold. */
export function nextStep(b) {
  const step = 36;
  let { dir } = b;
  let x = b.x + Math.cos(dir) * step;
  let y = b.y + Math.sin(dir) * step;
  if (x < b.r + 5 || x > PAGE_W - b.r - 5) { dir = Math.PI - dir; x = clampX(x, b.r); }
  if (y < b.r + 5 || y > PAGE_H - b.r - 5) { dir = -dir; y = clampY(y, b.r); }
  return { x, y, dir };
}

/* ---------- omens: the surprises ---------- */

function omen(st, rep) {
  const plan = nightPlan(st.night);
  st.omenGap += 1;
  const promised = st.night === 2 && st.omenGap === 3 && !st.metCat;
  if (!promised && (st.omenGap < 4 || roll(st) >= plan.omen)) return;
  const shadows = st.blots.filter((b) => b.k === TYPE.SHADOW);
  const bag = [];
  const put = (t, w) => { for (let i = 0; i < w; i++) bag.push(t); };
  if (load(st) <= capacity(st) - 6) put('cat', has(st, 'treats') ? 7 : 3);
  put('wish', has(st, 'wishbone') ? 7 : 3);
  put('beam', 3);
  if (st.blots.length > 4) put('wind', 2);
  if (st.night >= 3) put('eclipse', 2);
  if (shadows.length >= 3) put('owl', 3);
  const type = promised ? 'cat' : pick(st, bag);
  st.omenGap = 0;
  rep.omen = { type };

  if (type === 'cat') {
    st.metCat = true;
    const c = rollInt(st, plan.colors);
    const at = freeSpot(st, 46, 10);
    const cx = Math.max(60, Math.min(PAGE_W - 60, at.x));
    const cy = Math.max(60, Math.min(PAGE_H - 60, at.y));
    const tilt = rollRange(st, -0.4, 0.4);
    const pad = [[0, 14, 17], [-35, -3, 13], [-15, -25, 13], [15, -25, 13], [35, -3, 13]];
    const paw = st.nextId;
    rep.omen.x = cx; rep.omen.y = cy; rep.omen.tilt = tilt; rep.omen.ids = [];
    for (const [dx, dy, r] of pad) {
      const b = addBlot(st, {
        k: TYPE.SLEEPER, r, c, paw,
        x: cx + dx * Math.cos(tilt) - dy * Math.sin(tilt),
        y: cy + dx * Math.sin(tilt) + dy * Math.cos(tilt),
      });
      rep.omen.ids.push(b.id);
    }
  } else if (type === 'wish') {
    const p = freeSpot(st, 16);
    const b = addBlot(st, { k: TYPE.WISH, x: p.x, y: p.y, r: 18, t: 4 + 3 * has(st, 'wishbone') });
    rep.omen.ids = [b.id];
  } else if (type === 'wind') {
    const dir = rollRange(st, 0, 6.28);
    rep.omen.dir = dir;
    for (const b of st.blots) {
      if (b.k === TYPE.GREAT) continue;
      b.x = clampX(b.x + Math.cos(dir) * 48, b.r);
      b.y = clampY(b.y + Math.sin(dir) * 48, b.r);
    }
  } else if (type === 'eclipse') {
    st.eclipse = 1;
  } else if (type === 'beam') {
    const a = rollRange(st, -0.5, 0.5);
    st.beam = { x: rollRange(st, 110, PAGE_W - 110), y: PAGE_H / 2, nx: Math.cos(a), ny: Math.sin(a), w: 52, t: 4 };
  } else if (type === 'owl') {
    rep.omen.taken = [];
    for (let i = 0; i < 3 && shadows.length; i++) {
      const s = shadows.splice(rollInt(st, shadows.length), 1)[0];
      rep.omen.taken.push({ id: s.id, x: s.x, y: s.y });
      st.blots = st.blots.filter((b) => b !== s);
      rep.gone.push(s.id);
    }
  }
}

/** Nudge overlapping sleepers apart so every one can be seen and matched. */
function relax(st) {
  const pawNow = st.blots.length ? Math.max(...st.blots.map((b) => b.paw || 0)) : 0;
  const mass = (b) => (b.k === TYPE.GREAT ? 0 : b.paw && b.paw === pawNow ? 0.15 : 1);
  for (let pass = 0; pass < 14; pass++) {
    let moved = false;
    for (let i = 0; i < st.blots.length; i++) {
      for (let j = i + 1; j < st.blots.length; j++) {
        const a = st.blots[i];
        const b = st.blots[j];
        const min = (a.r + b.r) * 0.98;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= min) continue;
        if (d < 0.01) { dx = 1; dy = 0.3; d = 1.04; }
        const ma = mass(a);
        const mb = mass(b);
        const total = ma + mb;
        if (!total) continue;
        const push = (min - d) / d / total;
        a.x = clampX(a.x - dx * push * ma, a.r);
        a.y = clampY(a.y - dy * push * ma, a.r);
        b.x = clampX(b.x + dx * push * mb, b.r);
        b.y = clampY(b.y + dy * push * mb, b.r);
        moved = true;
      }
    }
    if (!moved) break;
  }
  for (const b of st.blots) { b.x = Math.round(b.x * 100) / 100; b.y = Math.round(b.y * 100) / 100; }
}

/* ---------- nights ---------- */

function finishNight(st, rep) {
  const free = Math.max(0, capacity(st) - load(st));
  const bonus = st.night * 25 + free * 5;
  st.score += bonus;
  if (st.mode === 'candle') st.timeLeft += 15;
  st.phase = 'morning';
  st.soaked = false;
  st.offer = makeOffer(st);
  rep.nightDone = true;
  rep.bonus = bonus;
  rep.free = free;
  rep.noShadows = !st.blots.some((b) => b.k === TYPE.SHADOW);
}

function makeOffer(st) {
  const bag = KEEPSAKES.filter((k) => st.unlocked.includes(k.id) && has(st, k.id) < k.max).map((k) => k.id);
  const out = [];
  while (out.length < 3 && bag.length) out.push(bag.splice(rollInt(st, bag.length), 1)[0]);
  if (!out.length) out.push('dust');
  return out;
}

export function chooseKeepsake(st, id) {
  if (st.phase !== 'morning' || !st.offer.includes(id)) return false;
  if (id === 'dust') st.score += 200;
  else st.keep[id] = has(st, id) + 1;
  startNight(st);
  return true;
}

export function endRun(st) {
  st.phase = 'over';
  st.over = true;
}
