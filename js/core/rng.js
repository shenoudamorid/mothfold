// Small seeded random generator (mulberry32). The state is one integer, so it
// can be stored inside the save file and a run replays exactly after a reload.

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Advance the generator stored at holder.rs and return a float in [0, 1). */
export function roll(holder) {
  holder.rs = (holder.rs + 0x6d2b79f5) >>> 0;
  let t = holder.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rollInt = (h, n) => Math.floor(roll(h) * n);
export const rollRange = (h, a, b) => a + (b - a) * roll(h);
export const pick = (h, list) => list[rollInt(h, list.length)];

/** Stand-alone generator for visuals, which must never touch the run's own state. */
export function makeRng(seed) {
  const h = { rs: seed >>> 0 };
  const f = () => roll(h);
  f.range = (a, b) => rollRange(h, a, b);
  f.int = (n) => rollInt(h, n);
  f.pick = (list) => pick(h, list);
  return f;
}
