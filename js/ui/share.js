// The picture at the end of a run: every moth you woke, as a constellation.

import { PAGE_W, PAGE_H } from '../core/rules.js';
import { skyName } from '../core/content.js';
import { count, isArabic, t } from '../core/i18n.js';
import { makeRng } from '../core/rng.js';
import { CORNER, constellation, hem, paintNight, starColor } from '../view/cloth.js';
import { drawGlow, makeCanvas, roundRect, sparkle } from '../view/shapes.js';
import { CLOTH_BY_ID } from '../core/content.js';

export const nameSky = (st) => skyName(makeRng((st.seed ^ (st.moths * 2654435761) ^ st.score) >>> 0));

/** Draw the sky into a region of a canvas. progress 0..1 joins the stars up one by one. */
export function paintSky(g, st, clothId, x, y, w, h, progress = 1) {
  const scale = Math.max(w / PAGE_W, h / PAGE_H);
  const base = paintNight(Math.min(3, scale), clothId);
  g.save();
  roundRect(g, x, y, w, h, CORNER * scale * 0.8);
  g.clip();
  g.drawImage(base, x + (w - PAGE_W * scale) / 2, y + (h - PAGE_H * scale) / 2, PAGE_W * scale, PAGE_H * scale);
  const pad = 0.1;
  const { stars, edges } = constellation(st.sky);
  // fit the figure to the frame
  const xs = stars.map((s) => s[0]);
  const ys = stars.map((s) => s[1]);
  const minX = Math.min(...xs, PAGE_W * 0.3);
  const maxX = Math.max(...xs, PAGE_W * 0.7);
  const minY = Math.min(...ys, PAGE_H * 0.35);
  const maxY = Math.max(...ys, PAGE_H * 0.65);
  const k = Math.min((w * (1 - pad * 2)) / (maxX - minX), (h * (1 - pad * 2.4)) / (maxY - minY));
  const X = (v) => x + w / 2 + (v - (minX + maxX) / 2) * k;
  const Y = (v) => y + h / 2 + (v - (minY + maxY) / 2) * k;
  const u = w / 340;
  for (const s of st.sky.slice(-160)) sparkle(g, X(s[0]), Y(s[1]), 2.6 * u, starColor(s[2]), 0.5);
  const shown = edges.slice(0, Math.ceil(edges.length * progress));
  g.strokeStyle = CLOTH_BY_ID[clothId]?.thread || '#ffcf70';
  g.lineWidth = 1.7 * u;
  g.lineCap = 'round';
  g.setLineDash([6 * u, 4.5 * u]);
  for (const [a, b] of shown) {
    g.beginPath();
    g.moveTo(X(stars[a][0]), Y(stars[a][1]));
    g.lineTo(X(stars[b][0]), Y(stars[b][1]));
    g.stroke();
  }
  g.setLineDash([]);
  stars.forEach((s) => {
    drawGlow(g, starColor(s[2]), X(s[0]), Y(s[1]), 17 * u, 0.8);
    sparkle(g, X(s[0]), Y(s[1]), Math.min(11, 6 + s[3] / 40) * u, starColor(s[2]));
  });
  g.restore();
}

export async function makePicture(st, clothId, name) {
  const W = 1080;
  const H = 1350;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  [['0', '#2c1d52'], ['0.3', '#59326a'], ['0.66', '#b0587a'], ['1', '#f2a07c']].forEach(([at, col]) => grad.addColorStop(Number(at), col));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  paintSky(g, st, clothId, 60, 60, W - 120, 980);
  g.save();
  g.translate(60, 60);
  g.scale((W - 120) / PAGE_W, 980 / PAGE_H);
  hem(g, CLOTH_BY_ID[clothId]?.thread || '#ffcf70', 9, 0.9);
  g.restore();
  g.fillStyle = '#fff3e2';
  const ar = isArabic();
  const edge = ar ? W - 68 : 68;
  g.direction = ar ? 'rtl' : 'ltr';
  g.textAlign = ar ? 'right' : 'left';
  g.font = '700 74px "Marhey", "Bellota", sans-serif';
  g.fillText(name, edge, 1142, W - 136);
  g.font = '400 42px "Baloo Bhaijaan 2", "Bellota Text", sans-serif';
  g.fillText(t('Night {n}, {x} woken, {p} points', { n: st.night, x: count(st.moths, 'moth'), p: st.score.toLocaleString('en') }), edge, 1212, W - 136);
  g.font = '700 42px "Marhey", "Bellota", sans-serif';
  g.fillText(t('Mothfold'), edge, 1290);
  return new Promise((ok) => { c.toBlob((b) => ok(b), 'image/png'); });
}

const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();

/**
 * Share sheet on iPhone, download elsewhere. Returns 'shared', 'saved' or 'closed'.
 * Returns 'show' where neither is allowed, such as inside another page's frame:
 * the caller then shows the picture itself, to press and hold.
 */
export async function sharePicture(blob) {
  if (!blob) throw new Error('no picture');
  if (framed) return 'show';
  const file = new File([blob], 'mothfold-sky.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'closed';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'mothfold-sky.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
