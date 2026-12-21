// Fingers to creases. One finger draws the line; a second finger holds the other end.

const CANCEL = 26;

export class CreaseInput {
  /** on: { start, move(ax, ay, bx, by, live), end(commit) }. Points are in screen pixels. */
  constructor(canvas, on) {
    this.canvas = canvas;
    this.on = on;
    this.fingers = new Map();
    this.a = null;
    this.b = null;
    this.enabled = true;
    const o = { passive: false };
    canvas.addEventListener('pointerdown', (e) => this.down(e), o);
    canvas.addEventListener('pointermove', (e) => this.moved(e), o);
    canvas.addEventListener('pointerup', (e) => this.up(e), o);
    canvas.addEventListener('pointercancel', (e) => this.cancel(e), o);
    // Safari: stop the page from scrolling, zooming or selecting under the game.
    canvas.addEventListener('touchstart', (e) => e.preventDefault(), o);
    canvas.addEventListener('touchmove', (e) => e.preventDefault(), o);
    for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, (e) => e.preventDefault(), o);
    document.addEventListener('dblclick', (e) => e.preventDefault(), o);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get active() { return this.fingers.size > 0 && !!this.a; }

  down(e) {
    e.preventDefault();
    if (!this.enabled || this.fingers.size >= 2) return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.fingers.size === 1) {
      this.a = { x: e.clientX, y: e.clientY };
      this.b = { ...this.a };
      this.trail = [];
      this.two = false;
      this.on.start();
    } else {
      this.two = true;
      this.fromFingers();
    }
  }

  moved(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f || !this.a) return;
    e.preventDefault();
    f.x = e.clientX;
    f.y = e.clientY;
    if (this.two) this.fromFingers();
    else {
      this.b = { x: f.x, y: f.y };
      this.trail.push({ x: f.x, y: f.y, t: e.timeStamp });
      if (this.trail.length > 24) this.trail.shift();
      this.emit();
    }
  }

  fromFingers() {
    const [p, q] = [...this.fingers.values()];
    if (!q) return;
    this.a = { ...p };
    this.b = { ...q };
    this.emit();
  }

  emit() { this.on.move(this.a.x, this.a.y, this.b.x, this.b.y, this.long); }

  get long() { return Math.hypot(this.a.x - this.b.x, this.a.y - this.b.y) > CANCEL; }

  up(e) {
    if (!this.fingers.has(e.pointerId)) return;
    e.preventDefault();
    if (!this.a) { this.fingers.delete(e.pointerId); return; }
    if (!this.two) {
      // A fingertip rolls as it lifts. If it barely moved, use where it rested a moment ago.
      const rest = this.trail.filter((p) => e.timeStamp - p.t > 45).pop();
      if (rest && Math.hypot(rest.x - this.b.x, rest.y - this.b.y) < 9) this.b = { x: rest.x, y: rest.y };
    }
    const commit = this.long;
    this.emit();
    this.fingers.clear();
    this.a = null;
    this.on.end(commit);
  }

  cancel(e) {
    if (!this.fingers.has(e.pointerId)) return;
    this.reset();
  }

  reset() {
    const was = this.active;
    this.fingers.clear();
    this.a = null;
    if (was) this.on.end(false);
  }
}
