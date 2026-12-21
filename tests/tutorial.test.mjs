// Every guide line in the tutorial must solve its own step, drawn in either direction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS } from '../js/tutorial.js';
import { creaseFromPoints } from '../js/core/geometry.js';
import { PAGE_W, PAGE_H, applyFold, newRun } from '../js/core/rules.js';

STEPS.forEach((step, i) => {
  for (const flip of [false, true]) {
    test(`tutorial step ${i + 1} is solved by its guide line${flip ? ', drawn backwards' : ''}`, () => {
      const st = newRun({ seed: 1 });
      Object.assign(st, { quiet: true, next: [], goal: 99, home: 0, blots: step.blots.map((b, n) => ({ ...b, id: 100 + n })) });
      const [a, b, c, d] = step.line;
      const crease = flip ? creaseFromPoints(c, d, a, b, PAGE_W, PAGE_H) : creaseFromPoints(a, b, c, d, PAGE_W, PAGE_H);
      const rep = applyFold(st, crease);
      assert.ok(rep && step.pass(rep), JSON.stringify(rep && { n: rep.n, shadows: rep.shadows.length, hush: rep.hush.length, pinned: rep.pinned }));
      if (i === 4) assert.equal(rep.hush.length, 2);
    });
  }
});
