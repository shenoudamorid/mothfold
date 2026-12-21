// Shared drawing helpers.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeIn = (t) => t * t * t;
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Trace a smooth closed curve through points. */
export function smoothPath(ctx, pts) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
}

/** Trace a closed curve that passes through every point (Catmull-Rom). */
export function throughPath(ctx, pts, sx = 1, sy = 1, ox = 0, oy = 0) {
  const n = pts.length;
  const P = (i) => { const p = pts[(i + n) % n]; return [ox + p[0] * sx, oy + p[1] * sy]; };
  ctx.beginPath();
  ctx.moveTo(...P(0));
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1],
    );
  }
  ctx.closePath();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

const glowCache = new Map();
/** A soft round glow, drawn once per colour and reused as a sprite. */
export function glowSprite(color) {
  let c = glowCache.get(color);
  if (!c) {
    c = makeCanvas(96, 96);
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(48, 48, 4, 48, 48, 48);
    grad.addColorStop(0, hexA(color, 0.75));
    grad.addColorStop(0.35, hexA(color, 0.3));
    grad.addColorStop(1, hexA(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 96, 96);
    glowCache.set(color, c);
  }
  return c;
}

export function drawGlow(ctx, color, x, y, r, alpha = 1) {
  const old = ctx.globalAlpha;
  ctx.globalAlpha = old * alpha;
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = old;
}

/** A small four-pointed sparkle. */
export function sparkle(ctx, x, y, r, color, alpha = 1) {
  const old = ctx.globalAlpha;
  ctx.globalAlpha = old * alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const q = i % 2 ? r * 0.28 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = old;
}
