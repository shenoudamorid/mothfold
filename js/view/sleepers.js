// The sleepers: small glowing halves of moths, each kind with its own outline.

import { KINDS } from '../core/content.js';
import { TYPE } from '../core/rules.js';
import { TAU, drawGlow, hexA, smoothPath } from './shapes.js';

const bump = (a, at, w) => {
  let d = a - at;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return Math.exp(-(d * d) / (2 * w * w));
};

/** Outline of a cluster of overlapping circles, seen from the middle. */
const puffs = (a, circles) => {
  const ux = Math.sin(a);
  const uy = -Math.cos(a);
  let best = 0.4;
  for (const [cx, cy, r] of circles) {
    const along = cx * ux + cy * uy;
    const off = r * r - (cx * cx + cy * cy - along * along);
    if (off > 0) best = Math.max(best, along + Math.sqrt(off));
  }
  return best;
};

// Angle 0 is straight up, growing clockwise. Radius 1 is the sleeper's nominal size.
const OUTLINE = {
  flame: (a) => 0.9 + 0.52 * bump(a, 0.12, 0.2) + 0.08 * bump(a, Math.PI, 0.8),
  cloud: (a) => puffs(a, [[0, -0.42, 0.66], [-0.62, 0.2, 0.52], [0.62, 0.2, 0.52], [0, 0.3, 0.5]]),
  star: (a) => 0.92 + 0.2 * Math.cos(5 * a),
  ears: (a) => 0.9 + 0.44 * bump(a, 0.62, 0.17) + 0.44 * bump(a, -0.62, 0.17),
  drop: (a) => 0.9 + 0.3 * Math.max(0, Math.cos(4 * a)) ** 2.2 - 0.08 * Math.max(0, -Math.cos(4 * a)),
  square: (a) => 0.98 - 0.15 * Math.cos(4 * a),
  wish: (a) => 0.72 + 0.5 * Math.max(0, Math.cos(4 * a)) ** 3,
};
const STEPS = 40;
const TABLE = {};
for (const [k, f] of Object.entries(OUTLINE)) {
  TABLE[k] = Array.from({ length: STEPS }, (_, i) => {
    const a = (i / STEPS) * TAU;
    return [Math.sin(a) * f(a), -Math.cos(a) * f(a)];
  });
}

function trace(ctx, shape, r, t, seed, wobble = 0.03) {
  const base = TABLE[shape];
  const pts = new Array(STEPS);
  for (let i = 0; i < STEPS; i++) {
    const w = 1 + wobble * Math.sin(t * 1.7 + seed + i * 0.79) + wobble * 0.6 * Math.sin(t * 1.1 - seed * 2 + i * 1.57);
    pts[i] = [base[i][0] * r * w, base[i][1] * r * w];
  }
  smoothPath(ctx, pts);
}

function face(ctx, r, open, look, ink, blink, snore) {
  const ex = r * 0.3;
  const ey = r * 0.1;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    if (open > 0.5) {
      const er = r * 0.2 * (0.6 + 0.4 * open);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(s * ex, ey - r * 0.05, er, er * (blink ? 0.15 : 1.15), 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1a1036';
      ctx.beginPath();
      ctx.arc(s * ex + look.x * er * 0.4, ey - r * 0.05 + look.y * er * 0.4, blink ? 0 : er * 0.58, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.3, r * 0.085);
      ctx.beginPath();
      ctx.arc(s * ex, ey - r * 0.08, r * 0.15, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.fillStyle = ink;
  ctx.beginPath();
  const m = open > 0.5 ? 0.08 : 0.045 + 0.03 * snore;
  ctx.ellipse(0, r * 0.38, r * m, r * m * 1.1, 0, 0, TAU);
  ctx.fill();
}

function nightcap(ctx, r, t, color) {
  const sway = Math.sin(t * 2) * 0.08;
  ctx.save();
  ctx.translate(-r * 0.08, -r * 0.62);
  ctx.rotate(-0.24 + sway);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, 0);
  ctx.quadraticCurveTo(-r * 0.2, -r * 1.05, r * 0.72, -r * 0.62);
  ctx.quadraticCurveTo(r * 0.3, -r * 0.5, r * 0.56, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fff3e2';
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.24;
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, 0);
  ctx.quadraticCurveTo(0, r * 0.14, r * 0.52, 0);
  ctx.stroke();
  ctx.fillStyle = '#fff3e2';
  ctx.beginPath();
  ctx.arc(r * 0.76, -r * 0.58, r * 0.17, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawShadow(ctx, x, y, r, t, seed, alpha = 1, ghost = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;
  const pts = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const q = r * (0.98 + 0.13 * Math.sin(i * 2.4 + seed) + 0.05 * Math.sin(t * 0.9 + i + seed));
    pts.push([Math.cos(a) * q, Math.sin(a) * q]);
  }
  smoothPath(ctx, pts);
  if (!ghost) {
    ctx.fillStyle = 'rgba(5,3,18,0.86)';
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(5,3,18,0.42)';
    ctx.fill();
  }
  ctx.setLineDash(ghost ? [4, 4] : [2, 5]);
  ctx.lineCap = 'round';
  ctx.lineWidth = ghost ? 1.8 : 1.5;
  ctx.strokeStyle = ghost ? 'rgba(214,205,255,0.95)' : 'rgba(172,162,226,0.7)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * o: { t, open 0..1, look {x,y}, alpha, scale, glow, plain }
 */
export function drawSleeper(ctx, b, x, y, o) {
  const t = o.t;
  const seed = b.id * 1.37;
  const alpha = o.alpha ?? 1;
  const scale = o.scale ?? 1;
  if (alpha <= 0.01 || scale <= 0.01) return;
  if (b.k === TYPE.SHADOW) { drawShadow(ctx, x, y, b.r * scale, t, seed, alpha); return; }

  const open = o.open || 0;
  const breath = 1 + 0.035 * Math.sin(t * 1.6 + seed);
  const r = b.r * 0.92 * scale * breath;
  const wish = b.k === TYPE.WISH;
  const kind = wish ? { color: '#fffdf4', deep: '#e0a12e', light: '#ffe9a6', shape: 'wish' } : KINDS[b.c];

  ctx.save();
  ctx.globalAlpha *= alpha;
  drawGlow(ctx, wish ? '#ffd76a' : kind.color, x, y, r * (1.9 + open * 0.7), (0.5 + open * 0.4) * (o.glow ?? 1));
  ctx.translate(x, y);
  if (b.k === TYPE.WALKER) ctx.rotate(Math.sin(t * 2.2 + seed) * 0.1);
  if (b.k === TYPE.RESTLESS) ctx.translate(Math.sin(t * 31 + seed) * (b.t <= 1 ? 1.6 : 0.5), 0);
  if (open > 0) ctx.translate(0, -Math.abs(Math.sin(t * 9)) * 2.2 * open);

  trace(ctx, kind.shape, r, t, seed, wish ? 0.02 : 0.03);
  ctx.fillStyle = kind.color;
  ctx.fill();
  ctx.lineWidth = Math.max(1.4, r * 0.09);
  ctx.strokeStyle = kind.deep;
  ctx.stroke();
  // a soft highlight, so the body reads as round
  ctx.fillStyle = hexA(kind.light, 0.55);
  ctx.beginPath();
  ctx.ellipse(-r * 0.26, -r * 0.4, r * 0.3, r * 0.17, -0.5, 0, TAU);
  ctx.fill();
  if (!o.plain) {
    const blink = open > 0.5 && Math.sin(t * 1.3 + seed) > 0.985;
    face(ctx, r, open, o.look || { x: 0, y: 0 }, kind.deep, blink, 0.5 + 0.5 * Math.sin(t * 1.6 + seed));
  }
  if (b.k === TYPE.WALKER) nightcap(ctx, r, t, kind.deep);

  if (b.k === TYPE.GREAT) {
    nightcap(ctx, r, t * 0.6, kind.deep);
    ctx.strokeStyle = kind.deep;
    ctx.lineWidth = r * 0.1;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.3);
      ctx.quadraticCurveTo(s * r * 0.24, r * 0.2, s * r * 0.44, r * 0.36);
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < b.hp ? '#fff3e2' : 'rgba(20,10,40,0.45)';
      ctx.beginPath();
      ctx.arc((i - 1) * r * 0.27, r * 0.68, r * 0.09, 0, TAU);
      ctx.fill();
    }
  }
  if (b.k === TYPE.RESTLESS || wish) {
    const low = b.t <= 1;
    ctx.fillStyle = low && !wish ? '#ff4d4d' : '#fff3e2';
    ctx.beginPath();
    ctx.arc(r * 0.82, -r * 0.78, 8.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = low && !wish ? '#fff' : '#2c1742';
    ctx.font = '700 12px "Bellota Text", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(b.t), r * 0.82, -r * 0.78 + 0.8);
  }
  ctx.restore();
}

/** A bare outline, used for arrival marks and ghosts. */
export function traceKind(ctx, c, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  trace(ctx, KINDS[c].shape, r, t, 0, 0);
  ctx.restore();
}
