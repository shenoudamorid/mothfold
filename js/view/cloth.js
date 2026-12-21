// The cloth itself: the front is night, the lining is daytime.

import { CLOTH_BY_ID } from '../core/content.js';
import { PAGE_W, PAGE_H } from '../core/rules.js';
import { makeRng } from '../core/rng.js';
import { TAU, hexA, makeCanvas, roundRect, sparkle } from './shapes.js';

export const CORNER = 16;

function clothBase(scale, paint) {
  const c = makeCanvas(PAGE_W * scale, PAGE_H * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  roundRect(g, 0, 0, PAGE_W, PAGE_H, CORNER);
  g.save();
  g.clip();
  paint(g);
  g.restore();
  return c;
}

export function hem(g, thread, inset = 9, alpha = 0.9) {
  roundRect(g, inset, inset, PAGE_W - inset * 2, PAGE_H - inset * 2, CORNER - 5);
  g.setLineDash([7, 6]);
  g.lineCap = 'round';
  g.lineWidth = 1.7;
  g.strokeStyle = hexA(thread, alpha);
  g.stroke();
  g.setLineDash([]);
}

export function paintNight(scale, clothId) {
  const cl = CLOTH_BY_ID[clothId] || CLOTH_BY_ID.cotton;
  return clothBase(scale, (g) => {
    const grad = g.createLinearGradient(0, 0, PAGE_W * 0.35, PAGE_H);
    grad.addColorStop(0, cl.front[0]);
    grad.addColorStop(1, cl.front[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, PAGE_W, PAGE_H);
    // weave
    g.strokeStyle = hexA(cl.weave, 0.28);
    g.lineWidth = 0.6;
    g.beginPath();
    for (let x = -PAGE_H; x < PAGE_W; x += 5) { g.moveTo(x, 0); g.lineTo(x + PAGE_H, PAGE_H); }
    g.stroke();
    g.strokeStyle = hexA(cl.weave, 0.16);
    g.beginPath();
    for (let x = 0; x < PAGE_W + PAGE_H; x += 5) { g.moveTo(x, 0); g.lineTo(x - PAGE_H, PAGE_H); }
    g.stroke();
    if (cl.quilt) {
      g.strokeStyle = hexA(cl.weave, 0.75);
      g.setLineDash([5, 5]);
      g.lineWidth = 1.1;
      g.beginPath();
      for (let x = -PAGE_H; x < PAGE_W + PAGE_H; x += 72) { g.moveTo(x, 0); g.lineTo(x + PAGE_H, PAGE_H); g.moveTo(x, 0); g.lineTo(x - PAGE_H, PAGE_H); }
      g.stroke();
      g.setLineDash([]);
    }
    const rng = makeRng(4242);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255,255,255,${rng.range(0.06, 0.26)})`;
      g.beginPath();
      g.arc(rng() * PAGE_W, rng() * PAGE_H, rng.range(0.4, 1.1), 0, TAU);
      g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,0.13)';
    g.fillRect(0, 0, PAGE_W, 5); g.fillRect(0, PAGE_H - 5, PAGE_W, 5);
    g.fillRect(0, 0, 5, PAGE_H); g.fillRect(PAGE_W - 5, 0, 5, PAGE_H);
  });
}

export function paintDay(scale, clothId) {
  const cl = CLOTH_BY_ID[clothId] || CLOTH_BY_ID.cotton;
  return clothBase(scale, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, PAGE_H);
    grad.addColorStop(0, cl.day[0]);
    grad.addColorStop(0.5, '#fdf4e4'); // through white, so blue and gold never mix to grey
    grad.addColorStop(1, cl.day[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, PAGE_W, PAGE_H);
    const rng = makeRng(77);
    for (let i = 0; i < 15; i++) {
      const x = rng() * PAGE_W;
      const y = rng() * PAGE_H;
      const s = rng.range(12, 24);
      g.fillStyle = `rgba(255,255,255,${rng.range(0.5, 0.85)})`;
      g.beginPath();
      g.arc(x - s, y, s * 0.55, 0, TAU);
      g.arc(x - s * 0.25, y - s * 0.4, s * 0.7, 0, TAU);
      g.arc(x + s * 0.65, y - s * 0.12, s * 0.6, 0, TAU);
      g.rect(x - s, y, s * 1.7, s * 0.48);
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 0.7;
    g.beginPath();
    for (let x = -PAGE_H; x < PAGE_W; x += 5) { g.moveTo(x, 0); g.lineTo(x + PAGE_H, PAGE_H); }
    g.stroke();
    hem(g, '#ffffff', 9, 0.8);
  });
}

/** Punch moth-holes right through a painted cloth. */
export function punch(canvas, scale, holes) {
  if (!holes.length) return;
  const g = canvas.getContext('2d');
  for (const h of holes) {
    const pts = holeOutline(h);
    g.save();
    g.scale(scale, scale);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.globalCompositeOperation = 'destination-out';
    g.fill();
    g.globalCompositeOperation = 'source-over';
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(10,6,30,0.55)';
    g.stroke();
    // loose threads
    const rng = makeRng(Math.round(h.x * 31 + h.y));
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(150,140,210,0.7)';
    for (let i = 0; i < 9; i++) {
      const p = pts[rng.int(pts.length)];
      g.beginPath();
      g.moveTo(p[0], p[1]);
      const dx = (h.x - p[0]) * 0.3;
      const dy = (h.y - p[1]) * 0.3;
      g.quadraticCurveTo(p[0] + dx + rng.range(-4, 4), p[1] + dy, p[0] + dx * 1.2, p[1] + dy * 1.2 + rng.range(-3, 5));
      g.stroke();
    }
    g.restore();
  }
}

export function holeOutline(h) {
  const rng = makeRng(Math.round(h.x * 7 + h.y * 13));
  return Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * TAU;
    const q = h.r * rng.range(0.9, 1.08);
    return [h.x + Math.cos(a) * q, h.y + Math.sin(a) * q];
  });
}

const STAR_COLORS = { ember: '#ff9b82', rain: '#8fd0ff', honey: '#ffe07a', fern: '#8ff0bf', dusk: '#d6b0ff', milk: '#ffffff' };
export const starColor = (kind) => STAR_COLORS[kind] || '#ffe9b8';

/** Creases and the stars left behind by moths. */
export function paintMemory(g, st, thread) {
  st.creases.forEach(([px, py, nx, ny], i) => {
    const age = st.creases.length - i;
    g.strokeStyle = hexA(thread, 0.2 / age + 0.03);
    g.lineWidth = 1;
    g.setLineDash([3, 6]);
    g.beginPath();
    g.moveTo(px - ny * 700, py + nx * 700);
    g.lineTo(px + ny * 700, py - nx * 700);
    g.stroke();
  });
  g.setLineDash([]);
  for (const [x, y, kind, pts] of st.sky) sparkle(g, x, y, Math.min(5, 2 + pts / 60), starColor(kind), 0.5);
}

/** Pick the brightest stars and join them with the shortest thread: a constellation. */
export function constellation(sky, limit = 16) {
  const best = [];
  for (const s of [...sky].sort((a, b) => b[3] - a[3])) {
    if (best.every((o) => Math.hypot(o[0] - s[0], o[1] - s[1]) > 34)) best.push(s);
    if (best.length >= limit) break;
  }
  const edges = [];
  if (best.length > 1) {
    const inTree = [0];
    const rest = best.map((_, i) => i).slice(1);
    while (rest.length) {
      let pick = null;
      for (const a of inTree) for (const b of rest) {
        const d = Math.hypot(best[a][0] - best[b][0], best[a][1] - best[b][1]);
        if (!pick || d < pick.d) pick = { a, b, d };
      }
      edges.push([pick.a, pick.b]);
      inTree.push(pick.b);
      rest.splice(rest.indexOf(pick.b), 1);
    }
  }
  return { stars: best, edges };
}
