// A crease is { px, py, nx, ny }: a point on the line and the unit normal that
// points towards the flap (the part of the cloth that folds over).

export const sideOf = (c, x, y) => (x - c.px) * c.nx + (y - c.py) * c.ny;

export function reflect(c, x, y) {
  const d = sideOf(c, x, y);
  return { x: x - 2 * d * c.nx, y: y - 2 * d * c.ny };
}

/** Keep the part of a convex polygon where sideOf >= 0. */
export function clipPolygon(poly, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = sideOf(c, a.x, a.y);
    const db = sideOf(c, b.x, b.y);
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

export function polygonArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export const rectPolygon = (w, h) => [
  { x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h },
];

export const flipCrease = (c) => ({ px: c.px, py: c.py, nx: -c.nx, ny: -c.ny });

/**
 * Build a crease from two points. The smaller part of the page becomes the flap.
 * `previous` adds hysteresis, so the flap does not flicker between sides while a
 * finger hovers near the middle of the page.
 */
export function creaseFromPoints(ax, ay, bx, by, w, h, previous) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  let c = { px: ax, py: ay, nx: -dy / len, ny: dx / len };
  const page = rectPolygon(w, h);
  const area = polygonArea(clipPolygon(page, c));
  const total = w * h;
  if (area < 1 || area > total - 1) return null;
  if (previous) {
    if (previous.nx * c.nx + previous.ny * c.ny < 0) c = flipCrease(c);
    const flapArea = polygonArea(clipPolygon(page, c));
    if (flapArea > total * 0.54) c = flipCrease(c);
    return c;
  }
  return area > total / 2 ? flipCrease(c) : c;
}

/** The one crease that lands point a exactly on point b. */
export function bisector(a, b, w, h) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return creaseFromPoints(mx, my, mx - dy, my + dx, w, h);
}

/** Where the crease line meets the page edges, for drawing. */
export function creaseSegment(c, w, h) {
  const ux = -c.ny;
  const uy = c.nx;
  let t0 = -Infinity;
  let t1 = Infinity;
  const slab = (p, u, max) => {
    if (Math.abs(u) < 1e-9) return;
    const a = (0 - p) / u;
    const b = (max - p) / u;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  };
  slab(c.px, ux, w);
  slab(c.py, uy, h);
  if (t0 >= t1) return null;
  return {
    x1: c.px + ux * t0, y1: c.py + uy * t0,
    x2: c.px + ux * t1, y2: c.py + uy * t1,
  };
}
