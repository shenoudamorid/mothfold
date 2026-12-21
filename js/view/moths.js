// Procedural moths. Each species gets one half of its wings painted once into a
// sprite, and is drawn as that half plus its mirror image: folded, like the night.

import { KINDS, SPECIAL_COLORS, SPECIES_BY_ID } from '../core/content.js';
import { hashSeed, makeRng } from '../core/rng.js';
import { TAU, hexA, makeCanvas, throughPath } from './shapes.js';

const WINGS = {
  round: {
    fore: [[0.03, -0.16], [0.3, -0.52], [0.72, -0.68], [0.98, -0.48], [0.95, -0.14], [0.6, 0.06], [0.05, 0.08]],
    hind: [[0.04, 0], [0.5, 0.0], [0.76, 0.22], [0.7, 0.52], [0.4, 0.66], [0.1, 0.42]],
  },
  hawk: {
    fore: [[0.03, -0.2], [0.42, -0.5], [0.9, -0.82], [1.14, -0.88], [1.02, -0.56], [0.64, -0.16], [0.06, 0.05]],
    hind: [[0.04, -0.02], [0.44, -0.04], [0.66, 0.12], [0.56, 0.36], [0.28, 0.46], [0.06, 0.32]],
  },
  emperor: {
    fore: [[0.03, -0.18], [0.32, -0.62], [0.78, -0.88], [1.12, -0.8], [0.98, -0.5], [1.02, -0.18], [0.62, 0.04], [0.05, 0.08]],
    hind: [[0.04, 0], [0.56, -0.02], [0.9, 0.18], [0.88, 0.52], [0.64, 0.74], [0.3, 0.68], [0.08, 0.4]],
  },
  luna: {
    fore: [[0.03, -0.2], [0.36, -0.58], [0.8, -0.76], [1.06, -0.7], [0.9, -0.4], [0.64, -0.1], [0.05, 0.06]],
    hind: [[0.04, 0], [0.42, -0.02], [0.62, 0.18], [0.52, 0.48], [0.46, 0.82], [0.6, 1.14], [0.48, 1.24], [0.32, 1.04], [0.22, 0.68], [0.08, 0.4]],
  },
};

export function speciesColors(sp) {
  return typeof sp.kind === 'number' ? KINDS[sp.kind] : SPECIAL_COLORS[sp.kind];
}

const cache = new Map();

function halfWing(id, unit, silhouette) {
  const key = `${id}|${unit}|${silhouette ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key);
  const sp = SPECIES_BY_ID[id];
  const col = speciesColors(sp);
  const rng = makeRng(hashSeed(id));
  const w = unit * 1.3;
  const h = unit * 2.35;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const oy = unit * 0.98;
  const wing = WINGS[sp.wing];
  const jitter = (pts) => pts.map(([x, y], i) => (i === 0 || i === pts.length - 1 ? [x, y] : [x + rng.range(-0.03, 0.03), y + rng.range(-0.03, 0.03)]));
  const parts = [
    { pts: jitter(wing.hind), root: [0.06, 0.1], spot: sp.wing === 'luna' ? [0.36, 0.3] : [0.48, 0.32], hind: true },
    { pts: jitter(wing.fore), root: [0.05, -0.04], spot: sp.wing === 'hawk' ? [0.58, -0.44] : [0.64, -0.38], hind: false },
  ];
  const bands = 1 + rng.int(2);
  const spots = sp.wing === 'emperor' || rng() < 0.55;
  const dots = rng() < 0.6;
  const stripes = sp.wing === 'hawk' || rng() < 0.35;
  const flip = rng() < 0.4;

  for (const part of parts) {
    throughPath(g, part.pts, unit, unit, 0, oy);
    if (silhouette) {
      g.fillStyle = '#4b3a72';
      g.fill();
      continue;
    }
    g.save();
    g.clip();
    const rx = part.root[0] * unit;
    const ry = oy + part.root[1] * unit;
    const far = unit * (part.hind ? (sp.wing === 'luna' ? 1.25 : 0.95) : 1.25);
    const grad = g.createRadialGradient(rx, ry, unit * 0.05, rx, ry, far);
    const a = flip !== part.hind ? col.color : col.light;
    const b = flip !== part.hind ? col.light : col.color;
    grad.addColorStop(0, col.deep);
    grad.addColorStop(0.28, a);
    grad.addColorStop(0.68, b);
    grad.addColorStop(1, col.color);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // veins
    g.strokeStyle = hexA(col.deep, 0.32);
    g.lineWidth = Math.max(0.6, unit * 0.012);
    for (let i = 1; i < part.pts.length - 1; i++) {
      const p = part.pts[i];
      g.beginPath();
      g.moveTo(rx, ry);
      g.quadraticCurveTo(rx + (p[0] * unit - rx) * 0.5, ry + (oy + p[1] * unit - ry) * 0.62, p[0] * unit, oy + p[1] * unit);
      g.stroke();
    }
    // bands that follow the edge of the wing
    for (let k = 0; k < bands; k++) {
      const s = 0.8 - k * 0.2;
      throughPath(g, part.pts.map(([x, y]) => [part.root[0] + (x - part.root[0]) * s, part.root[1] + (y - part.root[1]) * s]), unit, unit, 0, oy);
      g.strokeStyle = hexA(k ? col.light : col.deep, k ? 0.85 : 0.7);
      g.lineWidth = unit * (k ? 0.025 : 0.05);
      g.stroke();
    }
    if (stripes) {
      g.strokeStyle = hexA(col.deep, 0.5);
      g.lineWidth = unit * 0.03;
      for (let k = 0; k < 4; k++) {
        const d = unit * (0.34 + k * 0.2);
        g.beginPath();
        g.arc(rx, ry, d, -1.5, 1.4);
        g.stroke();
      }
    }
    // scalloped margin
    if (dots) {
      g.fillStyle = col.light;
      const n = part.pts.length;
      for (let i = 1; i < n - 1; i++) {
        for (const f of [0.15, 0.65]) {
          const p = part.pts[i];
          const q = part.pts[Math.min(n - 1, i + 1)];
          const x = p[0] + (q[0] - p[0]) * f;
          const y = p[1] + (q[1] - p[1]) * f;
          g.beginPath();
          g.arc((part.root[0] + (x - part.root[0]) * 0.9) * unit, oy + (part.root[1] + (y - part.root[1]) * 0.9) * unit, unit * 0.024, 0, TAU);
          g.fill();
        }
      }
    }
    // the sleepers' eyes, grown up into eyespots
    if (spots || !part.hind) {
      const sx = part.spot[0] * unit;
      const sy = oy + part.spot[1] * unit;
      const q = unit * (spots ? 0.135 : 0.075);
      const ring = [[1, col.deep], [0.8, col.light], [0.58, '#1a1036']];
      for (const [m, f] of ring) { g.fillStyle = f; g.beginPath(); g.arc(sx, sy, q * m, 0, TAU); g.fill(); }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(sx - q * 0.18, sy - q * 0.2, q * 0.17, 0, TAU);
      g.fill();
    }
    g.restore();
    throughPath(g, part.pts, unit, unit, 0, oy);
    g.strokeStyle = col.deep;
    g.lineWidth = Math.max(1, unit * 0.03);
    g.stroke();
  }
  const out = { c, unit, oy, w, h };
  cache.set(key, out);
  return out;
}

/** flap: 1 = wings wide open, towards 0 = folded shut. size: forewing length in px. */
export function drawMoth(ctx, id, x, y, size, { flap = 1, rot = 0, alpha = 1, silhouette = false, detail = 64 } = {}) {
  if (alpha <= 0.01 || size < 0.5) return;
  const s = halfWing(id, detail, silhouette);
  const col = speciesColors(SPECIES_BY_ID[id]);
  const k = size / s.unit;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  for (const side of [1, -1]) {
    ctx.save();
    ctx.scale(side * Math.max(0.05, flap), 1);
    ctx.drawImage(s.c, 0, -s.oy * k, s.w * k, s.h * k);
    ctx.restore();
  }
  const body = silhouette ? '#4b3a72' : col.deep;
  const fur = silhouette ? '#4b3a72' : col.light;
  // antennae: curled, like the lettering
  ctx.strokeStyle = silhouette ? '#4b3a72' : col.light;
  ctx.lineWidth = Math.max(0.8, size * 0.03);
  ctx.lineCap = 'round';
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(d * size * 0.03, -size * 0.24);
    ctx.bezierCurveTo(d * size * 0.08, -size * 0.52, d * size * 0.34, -size * 0.62, d * size * 0.3, -size * 0.44);
    ctx.stroke();
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, size * 0.16, size * 0.075, size * 0.3, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.1, size * 0.115, size * 0.15, 0, 0, TAU);
  ctx.fill();
  if (!silhouette) {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, -size * 0.25, size * 0.07, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = hexA(col.light, 0.6);
    ctx.lineWidth = size * 0.022;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.06, size * (0.12 + i * 0.09));
      ctx.lineTo(size * 0.06, size * (0.12 + i * 0.09));
      ctx.stroke();
    }
  }
  ctx.restore();
}
