// Plays many runs with bots of different skill and prints how far they get.
//   node tests/balance.mjs [runs]
import { bisector } from '../js/core/geometry.js';
import { PAGE_W, PAGE_H, applyFold, chooseKeepsake, newRun, planFold, load, capacity } from '../js/core/rules.js';
import { makeRng } from '../js/core/rng.js';

const runs = Number(process.argv[2] || 120);

// looks: how many possible pairs the player notices. slip: finger error in px.
const BOTS = {
  'first-timer': { looks: 3, slip: 9, seesShadows: 0.3 },
  casual: { looks: 7, slip: 6, seesShadows: 0.8 },
  good: { looks: 22, slip: 3.5, seesShadows: 1.1 },
  expert: { looks: 400, slip: 2, seesShadows: 1.3 },
};

function candidates(st, rng, looks) {
  const list = [];
  for (const a of st.blots) for (const b of st.blots) {
    if (a.id >= b.id) continue;
    const same = a.k === 'd' || b.k === 'd' ? a.k === b.k : a.k === '*' || b.k === '*' || a.c === b.c;
    if (same) list.push([a, b]);
  }
  for (let i = list.length - 1; i > 0; i--) { const j = rng.int(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list.slice(0, looks);
}

function play(bot, seed) {
  const st = newRun({ seed });
  const rng = makeRng(seed ^ 0x9e3779b9);
  const log = { folds: 0, moths: 0, multi: 0, saved: 0 };
  while (st.phase !== 'over' && st.night <= 40 && log.folds < 3000) {
    if (st.phase === 'morning') { chooseKeepsake(st, st.offer[rng.int(st.offer.length)]); continue; }
    const pressure = load(st) / capacity(st);
    let best = null;
    for (const [a, b] of candidates(st, rng, bot.looks)) {
      const c = bisector(a, b, PAGE_W, PAGE_H);
      if (!c) continue;
      const p = planFold(st, c);
      if (!p.changes) continue;
      const v = p.moths.length * p.moths.length * 1.0 + p.moths.length + p.hush.length * (0.5 + pressure * 1.6)
        - (p.shadows + p.smothered * 0.8) * bot.seesShadows * (0.5 + pressure);
      if (!best || v > best.v) best = { v, c };
    }
    let c = best && best.c;
    if (!c) c = { px: rng.range(80, 280), py: rng.range(100, 420), nx: 1, ny: 0 };
    const s = bot.slip * 0.5;
    const turn = rng.range(-1, 1) * bot.slip * 0.0035;
    const cs = Math.cos(turn), sn = Math.sin(turn);
    c = { px: c.px + rng.range(-s, s), py: c.py + rng.range(-s, s), nx: c.nx * cs - c.ny * sn, ny: c.nx * sn + c.ny * cs };
    const rep = applyFold(st, c);
    log.folds++;
    if (!rep) { if (log.folds > 2900) break; continue; }
    log.moths += rep.n;
    if (rep.n > 1) log.multi++;
    if (rep.saved) log.saved++;
  }
  return { night: st.night, score: st.score, ...log };
}

const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
console.log('player        night p10/p50/p90   score p50   folds p50   moths/fold   multi%   saved/run');
for (const [name, bot] of Object.entries(BOTS)) {
  const r = Array.from({ length: runs }, (_, i) => play(bot, 1000 + i * 7919));
  const sum = (k) => r.reduce((s, x) => s + x[k], 0);
  const nights = r.map((x) => x.night);
  console.log(
    name.padEnd(13), `${q(nights, 0.1)} / ${q(nights, 0.5)} / ${q(nights, 0.9)}`.padEnd(20),
    String(q(r.map((x) => x.score), 0.5)).padEnd(11), String(q(r.map((x) => x.folds), 0.5)).padEnd(11),
    (sum('moths') / sum('folds')).toFixed(2).padEnd(12), `${Math.round((100 * sum('multi')) / sum('folds'))}%`.padEnd(8), (sum('saved') / runs).toFixed(2),
  );
}
