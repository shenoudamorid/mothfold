import test from 'node:test';
import assert from 'node:assert/strict';
import { bisector, creaseFromPoints, reflect, clipPolygon, polygonArea, rectPolygon } from '../js/core/geometry.js';
import { PAGE_W, PAGE_H, TYPE, applyFold, capacity, chooseKeepsake, load, newRun, planFold, nextStep, nightPlan } from '../js/core/rules.js';
import { SPECIES_BY_ID, KEEPSAKES, SPECIES, ACHIEVEMENTS } from '../js/core/content.js';
import { makeRng } from '../js/core/rng.js';

const blank = (blots, extra = {}) => {
  const st = newRun({ seed: 7 });
  st.blots = blots.map((b, i) => ({ id: 900 + i, k: 's', r: 20, ...b }));
  st.next = [];
  st.goal = 999;
  st.home = 0;
  return Object.assign(st, extra);
};
const vertical = { px: 180, py: 0, nx: 1, ny: 0 }; // right half folds left

test('a bisector lands one point exactly on the other', () => {
  const a = { x: 60, y: 90 }, b = { x: 250, y: 400 };
  const c = bisector(a, b, PAGE_W, PAGE_H);
  const p = reflect(c, a.x, a.y);
  assert.ok(Math.hypot(p.x - b.x, p.y - b.y) < 1e-6);
});

test('the flap is always the smaller side', () => {
  const rng = makeRng(3);
  for (let i = 0; i < 500; i++) {
    const c = creaseFromPoints(rng() * 360, rng() * 520, rng() * 360, rng() * 520, PAGE_W, PAGE_H);
    if (!c) continue;
    assert.ok(polygonArea(clipPolygon(rectPolygon(PAGE_W, PAGE_H), c)) <= PAGE_W * PAGE_H / 2 + 1e-6);
  }
});

test('matching sleepers wake, and a double fold scores more than two singles', () => {
  const one = blank([{ x: 260, y: 100, c: 0 }, { x: 100, y: 100, c: 0 }]);
  const r1 = applyFold(one, vertical);
  assert.equal(r1.n, 1);
  assert.ok(r1.moths[0].perfect);
  const two = blank([{ x: 260, y: 100, c: 0 }, { x: 100, y: 100, c: 0 }, { x: 300, y: 300, c: 1 }, { x: 60, y: 300, c: 1 }, { x: 20, y: 500, c: 2 }]);
  const r2 = applyFold(two, vertical);
  assert.equal(r2.n, 2);
  assert.ok(r2.gained > r1.moths[0].points * 2);
});

test('a miss on empty sky leaves a shadow; the sleeper stays', () => {
  const st = blank([{ x: 260, y: 100, c: 0 }, { x: 40, y: 400, c: 1 }]);
  const r = applyFold(st, vertical);
  assert.equal(r.shadows.length, 1);
  assert.ok(st.blots.some((b) => b.id === 900));
  const sh = st.blots.find((b) => b.k === TYPE.SHADOW);
  assert.ok(Math.hypot(sh.x - 100, sh.y - 100) < 1);
});

test('the wrong sleeper is smothered into a shadow', () => {
  const st = blank([{ x: 260, y: 100, c: 0 }, { x: 100, y: 100, c: 1 }]);
  applyFold(st, vertical);
  assert.equal(st.blots.find((b) => b.id === 901).k, TYPE.SHADOW);
});

test('a sleeper on the crease is pinned and does nothing', () => {
  const st = blank([{ x: 182, y: 100, c: 0 }, { x: 260, y: 300, c: 1 }, { x: 100, y: 300, c: 1 }]);
  const p = planFold(st, vertical);
  assert.equal(p.pinned.length, 1);
  assert.equal(p.shadows, 0);
});

test('shadows never spread, and two shadows cancel', () => {
  const st = blank([{ x: 260, y: 100, k: 'd', r: 16 }, { x: 100, y: 100, k: 'd', r: 16 }, { x: 300, y: 400, k: 'd', r: 16 }, { x: 40, y: 200, c: 0 }]);
  const r = applyFold(st, vertical);
  assert.equal(r.hush.length, 1);
  assert.equal(r.shadows.length, 0);
});

test('misses that leave the cloth or fall in a hole leave nothing', () => {
  const st = blank([{ x: 260, y: 100, c: 0 }], { holes: [{ x: 100, y: 100, r: 30 }] });
  assert.equal(planFold(st, vertical).misses[0].what, 'hole');
  const corner = { px: 340, py: 0, nx: 0.8, ny: 0.6 };
  const st2 = blank([{ x: 355, y: 30, c: 0 }]);
  const m = planFold(st2, corner).misses[0];
  assert.ok(['off', 'shadow'].includes(m ? m.what : 'off'));
});

test('a fold that changes nothing is refused and costs no turn', () => {
  const st = blank([{ x: 40, y: 100, c: 0 }]);
  const before = JSON.stringify(st);
  assert.equal(applyFold(st, vertical), null);
  assert.equal(JSON.stringify(st), before);
});

test('the preview always agrees with the fold', () => {
  const rng = makeRng(11);
  for (let i = 0; i < 400; i++) {
    const st = newRun({ seed: i });
    for (let j = 0; j < 6 && st.phase === 'play'; j++) {
      const c = creaseFromPoints(rng() * 360, rng() * 520, rng() * 360, rng() * 520, PAGE_W, PAGE_H);
      if (!c) continue;
      const plan = planFold(st, c);
      const rep = applyFold(st, c);
      if (!plan.changes) { assert.equal(rep, null); continue; }
      assert.equal(rep.n, plan.moths.length);
      assert.equal(rep.smothered.length, plan.smothered);
      assert.equal(rep.hush.length, plan.hush.length);
    }
  }
});

test('the Great Sleeper takes three hits, changing colour each time', () => {
  const st = blank([{ x: 100, y: 200, k: 'g', r: 36, c: 0, hp: 3 }, { x: 260, y: 200, c: 0 }], {});
  for (let i = 0; i < 3; i++) {
    const g = st.blots.find((b) => b.k === 'g');
    st.blots = [g, { id: 950 + i, k: 's', r: 20, c: g.c, x: 360 - g.x, y: g.y }];
    st.next = [];
    st.soaked = false;
    const was = g.c;
    const r = applyFold(st, vertical);
    assert.equal(r.great.hp, 2 - i);
    if (i < 2) assert.notEqual(g.c, was);
  }
  assert.ok(!st.blots.some((b) => b.k === 'g'));
});

test('restless sleepers burst into shadows at zero', () => {
  const st = blank([{ x: 60, y: 460, k: 'r', c: 2, t: 1 }, { x: 260, y: 100, c: 0 }, { x: 100, y: 100, c: 0 }]);
  const r = applyFold(st, vertical);
  assert.equal(r.burst.length, 1);
  assert.equal(st.blots.filter((b) => b.k === TYPE.SHADOW).length, 3);
});

test('an overfull sky grants one last crease, then ends the run', () => {
  const pile = Array.from({ length: 24 }, (_, i) => ({ x: 20 + (i % 4) * 36, y: 30 + Math.floor(i / 4) * 80, k: 'd', r: 16 }));
  const st = blank([...pile, { x: 260, y: 490, c: 0 }]);
  const r = applyFold(st, vertical);
  assert.ok(r.soaked && !r.over);
  st.blots.push({ id: 999, k: 's', r: 20, c: 1, x: 300, y: 505 });
  const r2 = applyFold(st, vertical);
  assert.ok(r2.over);
  assert.equal(st.phase, 'over');
});

test('nights end in a morning with three keepsakes, and the choice sticks', () => {
  const st = blank([{ x: 260, y: 100, c: 0 }, { x: 100, y: 100, c: 0 }]);
  st.goal = 1;
  const r = applyFold(st, vertical);
  assert.ok(r.nightDone);
  assert.equal(st.offer.length, 3);
  const pickId = st.offer[0];
  assert.ok(chooseKeepsake(st, pickId));
  assert.equal(st.keep[pickId], 1);
  assert.equal(st.night, 2);
  assert.equal(chooseKeepsake(st, pickId), false);
});

test('a run survives a save and reload byte for byte', () => {
  const a = newRun({ seed: 'daily-2026-12-21', mode: 'daily' });
  const b = JSON.parse(JSON.stringify(a));
  const rng = makeRng(5);
  for (let i = 0; i < 40; i++) {
    if (a.phase === 'morning') { chooseKeepsake(a, a.offer[0]); chooseKeepsake(b, b.offer[0]); continue; }
    const c = creaseFromPoints(rng() * 360, rng() * 520, rng() * 360, rng() * 520, PAGE_W, PAGE_H);
    if (!c) continue;
    applyFold(a, c); applyFold(b, c);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
  }
});

test('there is always a pair to find, however well you play', () => {
  for (let s = 0; s < 60; s++) {
    const st = newRun({ seed: s });
    for (let i = 0; i < 25 && st.phase !== 'over'; i++) {
      if (st.phase === 'morning') { chooseKeepsake(st, st.offer[0]); continue; }
      let top = null;
      for (const a of st.blots) for (const b of st.blots) {
        if (a.id >= b.id) continue;
        const c = bisector(a, b, PAGE_W, PAGE_H);
        const p = c && planFold(st, c);
        if (p && p.moths.length && (!top || p.moths.length > top.p.moths.length)) top = { p, c };
      }
      assert.ok(top, `seed ${s}, fold ${i}: nothing can be woken`);
      applyFold(st, top.c);
    }
  }
});

test('10,000 random folds never break the state', () => {
  const rng = makeRng(99);
  const seen = new Set();
  let folds = 0;
  for (let s = 0; folds < 10000; s++) {
    const st = newRun({ seed: s, unlocked: KEEPSAKES.map((k) => k.id) });
    st.night += s % 12;
    while (st.phase !== 'over' && folds < 10000) {
      folds++;
      if (st.phase === 'morning') { chooseKeepsake(st, rng.pick(st.offer)); continue; }
      let c;
      const a = rng.pick(st.blots);
      const twin = st.blots.find((b) => a && b !== a && b.k === a.k && b.c === a.c);
      if (a && twin && rng() < 0.8) c = bisector(a, twin, PAGE_W, PAGE_H);
      else c = creaseFromPoints(rng() * 360, rng() * 520, rng() * 360, rng() * 520, PAGE_W, PAGE_H);
      if (!c) continue;
      const r = applyFold(st, c);
      if (r) r.moths.forEach((m) => { assert.ok(SPECIES_BY_ID[m.species], m.species); seen.add(m.species); });
      const ids = new Set();
      for (const b of st.blots) {
        assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'position');
        assert.ok(b.x >= b.r && b.x <= PAGE_W - b.r && b.y >= b.r && b.y <= PAGE_H - b.r, 'inside the cloth');
        assert.ok(!ids.has(b.id), 'unique id');
        ids.add(b.id);
        if (b.k !== TYPE.SHADOW && b.k !== TYPE.WISH) assert.ok(b.c >= 0 && b.c < 6, 'colour');
        if (b.k === TYPE.WALKER) { const p = nextStep(b); assert.ok(Number.isFinite(p.x)); }
      }
      assert.ok(Number.isFinite(st.score));
      if (st.phase === 'play' && !st.soaked) assert.ok(load(st) <= capacity(st));
    }
  }
  assert.ok(seen.size >= 24, `only saw ${seen.size} species`);
});

test('content tables are consistent', () => {
  assert.equal(new Set(SPECIES.map((s) => s.name)).size, SPECIES.length);
  const ach = new Set(ACHIEVEMENTS.map((a) => a.id));
  for (const k of KEEPSAKES) if (k.needs) assert.ok(ach.has(k.needs), k.needs);
  assert.ok(nightPlan(12).arrivals > nightPlan(1).arrivals);
});
