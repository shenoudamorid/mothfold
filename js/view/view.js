// Draws the game and plays back what the rules decided. It never changes the run.

import { PAGE_W, PAGE_H, TYPE, capacity, load, nextStep } from '../core/rules.js';
import { CLOTH_BY_ID, SPECIES } from '../core/content.js';
import { creaseSegment, reflect, sideOf } from '../core/geometry.js';
import { makeRng } from '../core/rng.js';
import {
  TAU, clamp, drawGlow, easeBack, easeIn, easeInOut, easeOut, hexA, lerp, makeCanvas, roundRect, sparkle,
} from './shapes.js';
import { drawShadow, drawSleeper, traceKind } from './sleepers.js';
import { drawMoth } from './moths.js';
import { CORNER, paintDay, paintMemory, paintNight, punch } from './cloth.js';
import { KINDS } from '../core/content.js';

const FONT = '"Baloo Bhaijaan 2", "Bellota Text", "Trebuchet MS", sans-serif';
const MAX_BITS = 170;

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.scene = 'home'; // home | play
    this.clothId = 'cotton';
    this.ents = new Map();
    this.flyers = [];
    this.bits = [];
    this.pops = [];
    this.fx = [];
    this.st = null;
    this.drag = null;
    this.anim = null;
    this.peel = 0;
    this.home = 0; // moths shown in the moon
    this.moonPulse = 0;
    this.shake = 0;
    this.dark = 0;
    this.drop = 0; // cloth slides away when the night ends
    this.marks = true;
    this.reduced = false;
    this.fast = false;
    this.heroMoth = 'wish';
    this.safe = { top: 0, bottom: 0 };
    this.sound = () => {};
    this.hint = null;
  }

  /* ---------- layout ---------- */

  resize(width, height, safe, hud) {
    this.W = width;
    this.H = height;
    this.safe = safe;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    const top = safe.top + hud.top;
    const bottom = safe.bottom + hud.bottom;
    const room = { w: Math.min(width - 20, 560), h: height - top - bottom };
    this.s = Math.max(0.3, Math.min(room.w / PAGE_W, room.h / PAGE_H));
    this.ox = (width - PAGE_W * this.s) / 2;
    this.oy = top + (room.h - PAGE_H * this.s) / 2;
    this.moon = { x: width / 2, y: safe.top + 34, r: 25 };
    this.repaint();
  }

  setCloth(id) {
    this.clothId = id;
    this.repaint();
  }

  get thread() { return (CLOTH_BY_ID[this.clothId] || CLOTH_BY_ID.cotton).thread; }

  repaint() {
    if (!this.W) return;
    const k = Math.min(2.4, this.s * this.dpr);
    this.texScale = k;
    this.nightBase = paintNight(k, this.clothId);
    this.day = paintDay(k, this.clothId);
    this.front = makeCanvas(this.nightBase.width, this.nightBase.height);
    const sh = makeCanvas(200, 270);
    const g = sh.getContext('2d');
    g.shadowColor = 'rgba(30,8,40,0.6)';
    g.shadowBlur = 16;
    g.shadowOffsetX = 400;
    g.shadowOffsetY = 6;
    g.fillStyle = '#000';
    g.fillRect(-380, 20, 160, 230);
    this.shadow = sh;
    this.remember();
  }

  /** Repaint the cloth with the creases and stars the run has collected. */
  remember() {
    const g = this.front.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'copy';
    g.drawImage(this.nightBase, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    if (this.st && this.scene === 'play') {
      g.setTransform(this.texScale, 0, 0, this.texScale, 0, 0);
      paintMemory(g, this.st, this.thread);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    if (this.st && this.scene === 'play' && this.st.holes.length) {
      punch(this.front, this.texScale, this.st.holes);
      if (this.dayHoles !== this.st.holes) {
        this.day = paintDay(this.texScale, this.clothId);
        punch(this.day, this.texScale, this.st.holes);
        this.dayHoles = this.st.holes;
      }
    } else if (this.dayHoles) {
      this.day = paintDay(this.texScale, this.clothId);
      this.dayHoles = null;
    }
  }

  toPage(x, y) { return { x: (x - this.ox) / this.s, y: (y - this.oy) / this.s }; }

  toScreen(x, y) { return { x: this.ox + x * this.s, y: this.oy + y * this.s }; }

  /* ---------- run changes ---------- */

  showHome(moth) {
    this.hint = null;
    this.scene = 'home';
    this.st = null;
    this.heroMoth = moth || 'wish';
    this.ents.clear();
    this.flyers.length = 0;
    this.fx.length = 0;
    this.pops.length = 0;
    this.anim = null;
    this.drag = null;
    this.dark = 0;
    this.drop = 0;
    this.remember();
  }

  /** Lay a night on the table. With `unfold`, the cloth opens out first. */
  showRun(st, { unfold = true } = {}) {
    this.scene = 'play';
    this.st = st;
    this.home = st.home;
    this.ents.clear();
    this.flyers.length = 0;
    this.pops.length = 0;
    this.fx.length = 0;
    this.drag = null;
    this.dark = 0;
    this.drop = 0;
    this.remember();
    const delay = unfold ? 0.5 : 0;
    this.sync(st, { delay, stagger: 0.045 });
    this.anim = unfold
      ? { type: 'lay', t: 0, dur: 0.62, crease: { px: 0, py: PAGE_H / 2, nx: 0, ny: 1 } }
      : null;
  }

  sync(st, { delay = 0, stagger = 0.05, skip = null } = {}) {
    const alive = new Set();
    let i = 0;
    for (const b of st.blots) {
      alive.add(b.id);
      let e = this.ents.get(b.id);
      if (skip && skip.has(b.id) && !e) continue;
      if (!e) {
        e = { id: b.id, x: b.x, y: b.y, born: this.time + delay + i * stagger, open: 0, dying: 0, morph: 1 };
        this.ents.set(b.id, e);
        i += 1;
      } else if (e.b.k !== b.k) e.morph = 0;
      e.b = { ...b };
      e.tx = b.x;
      e.ty = b.y;
      e.dying = 0;
    }
    for (const e of this.ents.values()) if (!alive.has(e.id) && !e.dying) e.dying = this.time + 0.0001;
  }

  setDrag(crease, plan) {
    this.drag = crease ? { crease, plan } : null;
  }

  get busy() { return !!this.anim; }

  /** Anything moving? If not, the main loop can slow down and save battery. */
  get lively() {
    return !!(this.anim || this.drag || this.flyers.length || this.bits.length || this.fx.length || this.pops.length);
  }

  /** Play one fold. Hooks: press, open, settle, done. */
  fold(st, rep, hooks) {
    this.st = st;
    this.anim = {
      type: 'fold', t: 0, rep, hooks, crease: rep.crease, stage: 0, from: this.peel,
      lift: 0.34, hold: 0.1, open: 0.3,
    };
    this.drag = null;
  }

  /* ---------- time ---------- */

  update(dt) {
    this.time += dt;
    const t = this.time;
    this.peel = lerp(this.peel, this.drag ? 0.42 : 0, 1 - Math.exp(-dt * 16));
    if (!this.drag && this.peel < 0.005) this.peel = 0;
    this.moonPulse = Math.max(0, this.moonPulse - dt * 2.4);
    this.shake = Math.max(0, this.shake - dt * 5);

    const lit = new Map();
    if (this.drag && this.drag.plan && this.marks) {
      for (const m of this.drag.plan.moths) {
        lit.set(m.a.id, m.b);
        lit.set(m.b.id, reflect(this.drag.crease, m.b.x, m.b.y));
      }
    }
    for (const e of this.ents.values()) {
      const q = 1 - Math.exp(-dt * 9);
      e.x = lerp(e.x, e.tx, q);
      e.y = lerp(e.y, e.ty, q);
      const to = lit.get(e.id);
      e.open = lerp(e.open, to || e.awake ? 1 : 0, 1 - Math.exp(-dt * 18));
      if (e.open < 0.01) e.open = 0;
      if (to) { const d = Math.hypot(to.x - e.x, to.y - e.y) || 1; e.look = { x: (to.x - e.x) / d, y: (to.y - e.y) / d }; }
      e.morph = Math.min(1, e.morph + dt * 3);
      if (e.dying && t - e.dying > 0.3) this.ents.delete(e.id);
    }

    if (this.anim) this.stepAnim(dt);
    this.stepFlyers(dt);
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += (b.g || 0) * dt; b.vx *= 0.985; }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < p.dur);
    for (const f of this.fx) { f.t += dt; if (f.at && !f.done && f.t >= f.at) { f.done = true; f.fire(); } }
    this.fx = this.fx.filter((f) => f.t < f.dur);
  }

  stepAnim(dt) {
    const a = this.anim;
    a.t += dt * (this.fast || this.reduced ? 1.7 : 1);
    if (a.type === 'lay') {
      if (a.t >= a.dur) this.anim = null;
      return;
    }
    if (a.type === 'leave') {
      this.drop = easeIn(clamp(a.t / a.dur, 0, 1));
      if (a.t >= a.dur) { this.anim = null; a.done(); }
      return;
    }
    if (a.type === 'close') {
      this.dark = easeInOut(clamp(a.t / a.dur, 0, 1));
      if (a.t >= a.dur) { this.anim = null; a.done(); }
      return;
    }
    if (a.type === 'wait') {
      if (a.t >= a.dur) { this.anim = null; a.done(); }
      return;
    }
    // fold
    const { rep, hooks } = a;
    if (a.stage === 0 && a.t >= a.lift) {
      a.stage = 1;
      this.press(rep);
      hooks.press(rep);
    }
    if (a.stage === 1 && a.t >= a.lift + a.hold) {
      a.stage = 2;
      this.release(rep);
      hooks.open(rep);
    }
    if (a.stage === 2 && a.t >= a.lift + a.hold + a.open) {
      a.stage = 3;
      this.settle(rep);
      hooks.settle(rep);
      if (rep.nightDone) this.anim = { type: 'wait', t: 0, dur: 1.5, done: () => hooks.done(rep) };
      else if (rep.over) this.anim = { type: 'close', t: 0, dur: 1.5, done: () => hooks.done(rep) };
      else if (rep.omen) this.anim = { type: 'wait', t: 0, dur: rep.omen.type === 'cat' ? 1.25 : 0.8, done: () => hooks.done(rep) };
      else { this.anim = null; hooks.done(rep); }
    }
  }

  /** The flap has landed: everything the fold touched changes under cover of the cloth. */
  press(rep) {
    this.shake = this.reduced ? 0 : 0.6 + rep.n * 0.35;
    const gone = new Set(rep.moths.flatMap((m) => m.from).concat(rep.hush.flatMap((h) => h.from), rep.swept));
    for (const id of gone) {
      const e = this.ents.get(id);
      if (e && !(e.b.k === TYPE.GREAT && !rep.great?.done)) this.ents.delete(id);
    }
    if (rep.great && !rep.great.done) {
      const e = this.ents.get(rep.great.id);
      if (e) { e.b.hp = rep.great.hp; e.b.c = rep.great.c; e.morph = 0; }
    }
    for (const id of rep.smothered) {
      const e = this.ents.get(id);
      if (e) { e.b = { id, k: TYPE.SHADOW, r: 16 }; e.morph = 0; }
    }
    for (const id of rep.shadows) {
      const b = this.st.blots.find((x) => x.id === id);
      if (b && !rep.burst.length) this.ents.set(id, { id, b: { ...b }, x: b.x, y: b.y, tx: b.x, ty: b.y, born: this.time - 0.2, open: 0, dying: 0, morph: 0 });
    }
  }

  /** The flap lifts again and the moths come out from under it. */
  release(rep) {
    this.remember();
    rep.moths.forEach((m, i) => {
      const p = this.toScreen(m.x, m.y);
      this.addMoth(m.species, p.x, p.y, i * 0.07, m.species === 'great' ? 52 : 25 + Math.min(12, rep.n * 2.5));
      this.pop(`+${m.points}`, p.x, p.y - 22, m.perfect ? '#ffe08a' : '#fff3e2', i * 0.07);
      if (m.perfect) this.ring(p.x, p.y, '#ffe08a');
      this.burst(p.x, p.y, KINDS[m.c]?.color || '#ffe9a6', 9);
    });
    for (const h of rep.hush) {
      const p = this.toScreen(h.x, h.y);
      this.burst(p.x, p.y, '#a59ddb', 10);
      this.pop('+4', p.x, p.y - 14, '#cfc8f5', 0);
    }
  }

  settle(rep) {
    const cat = rep.omen && rep.omen.type === 'cat' ? new Set(rep.omen.ids) : null;
    if (rep.over || rep.nightDone) return;
    this.sync(this.st, { delay: 0.05, stagger: 0.07, skip: cat });
    for (const b of rep.burst) {
      const p = this.toScreen(b.x, b.y);
      this.burst(p.x, p.y, '#6b5fb0', 16);
      this.sound('burst');
    }
    rep.arrived.forEach((id, i) => this.fx.push({ type: 'none', t: 0, at: 0.12 + i * 0.07, dur: 0.6, fire: () => this.sound('drop', i) }));
    if (rep.omen) this.playOmen(rep.omen);
  }

  playOmen(o) {
    this.sound(o.type);
    if (o.type === 'cat') {
      const st = this.st;
      this.fx.push({ type: 'cat', t: 0, dur: 1.25, at: 0.5, o, fire: () => { this.shake = this.reduced ? 0 : 1; this.sound('pat'); this.sync(st, { delay: 0.05, stagger: 0.03 }); } });
    } else if (o.type === 'owl') this.fx.push({ type: 'owl', t: 0, dur: 1.3, o });
    else if (o.type === 'wind') this.fx.push({ type: 'wind', t: 0, dur: 1.1, o });
    else if (o.type === 'wish') this.fx.push({ type: 'wish', t: 0, dur: 0.6, o });
  }

  leave(done) { this.anim = { type: 'leave', t: 0, dur: 0.55, done }; }

  /* ---------- small things ---------- */

  addMoth(species, x, y, delay, size) {
    const side = x < this.W / 2 ? -1 : 1;
    this.flyers.push({
      species, t: -delay, size, x0: x, y0: y,
      cx: clamp(x + side * (40 + Math.random() * 90), 10, this.W - 10), cy: Math.min(y, this.oy + 120) - 60 - Math.random() * 70,
      seed: Math.random() * 10, dur: 1.15 + Math.random() * 0.35,
    });
  }

  stepFlyers(dt) {
    for (const f of this.flyers) {
      f.t += dt;
      if (f.t >= 0.32 + f.dur && !f.home) {
        f.home = true;
        this.moonPulse = 1;
        if (this.onHome) this.onHome(f);
        this.burst(this.moon.x, this.moon.y, '#fff0c9', 6);
      }
    }
    this.flyers = this.flyers.filter((f) => !f.home);
  }

  burst(x, y, color, n) {
    if (this.reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.bits.length < MAX_BITS; i++) {
      const a = Math.random() * TAU;
      const v = 30 + Math.random() * 110;
      const life = 0.4 + Math.random() * 0.5;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, r: 1.2 + Math.random() * 2.4, color, g: 60 });
    }
  }

  ring(x, y, color) { this.fx.push({ type: 'ring', t: 0, dur: 0.5, x, y, color }); }

  pop(text, x, y, color, delay = 0, size = 17) { this.pops.push({ text, x, y, color, t: -delay, dur: 0.95, size }); }

  /* ---------- drawing ---------- */

  draw() {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    if (this.scene === 'home') { this.drawHome(ctx); return; }
    if (!this.st) return;

    if (this.shake > 0) {
      const q = this.shake * 2.2;
      ctx.translate(Math.sin(this.time * 71) * q, Math.cos(this.time * 83) * q);
    }
    ctx.save();
    if (this.drop > 0) {
      ctx.translate(0, -this.drop * this.H * 1.05);
      ctx.rotate(this.drop * -0.09);
    }
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.s, this.s);
    this.drawCloth(ctx);
    ctx.restore();

    this.drawMoon(ctx);
    this.drawFx(ctx);
    for (const b of this.bits) {
      ctx.globalAlpha = clamp(b.life / b.max, 0, 1);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of this.flyers) this.drawFlyer(ctx, f);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.pops) {
      if (p.t < 0) continue;
      const q = p.t / p.dur;
      ctx.globalAlpha = q < 0.6 ? 1 : 1 - (q - 0.6) / 0.4;
      ctx.font = `700 ${p.size}px ${FONT}`;
      ctx.direction = /[\u0600-\u06ff]/.test(p.text) ? 'rtl' : 'ltr'; // keeps the plus sign in front of numbers
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(20,10,44,0.8)';
      const y = p.y - 26 * easeOut(q);
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, y);
    }
    ctx.globalAlpha = 1;
  }

  halfPlane(ctx, c, side) {
    const nx = c.nx * side;
    const ny = c.ny * side;
    const L = 1400;
    ctx.beginPath();
    ctx.moveTo(c.px - ny * L, c.py + nx * L);
    ctx.lineTo(c.px + ny * L, c.py - nx * L);
    ctx.lineTo(c.px + ny * L + nx * L, c.py - nx * L + ny * L);
    ctx.lineTo(c.px - ny * L + nx * L, c.py + nx * L + ny * L);
    ctx.closePath();
  }

  foldAngle() {
    const a = this.anim;
    if (a && a.type === 'fold') {
      if (a.t < a.lift) return lerp(a.from, Math.PI, easeInOut(clamp(a.t / a.lift, 0, 1)));
      if (a.t < a.lift + a.hold) return Math.PI;
      return Math.PI * (1 - easeInOut(clamp((a.t - a.lift - a.hold) / a.open, 0, 1)));
    }
    if (a && a.type === 'lay') return Math.PI * (1 - easeInOut(clamp(a.t / a.dur, 0, 1)));
    return this.peel;
  }

  drawCloth(ctx) {
    const angle = this.foldAngle();
    const active = this.anim && this.anim.crease ? this.anim : this.drag;
    if (active) this.lastCrease = active.crease;
    const crease = active ? active.crease : angle > 0.01 ? this.lastCrease : null;

    if (!crease || angle < 0.005) {
      ctx.drawImage(this.shadow, -PAGE_W * 0.125, -PAGE_H * 0.087, PAGE_W * 1.25, PAGE_H * 1.174);
      this.drawSheet(ctx);
    } else {
      ctx.save();
      this.halfPlane(ctx, crease, -1);
      ctx.clip();
      ctx.drawImage(this.shadow, -PAGE_W * 0.125, -PAGE_H * 0.087, PAGE_W * 1.25, PAGE_H * 1.174);
      this.drawSheet(ctx, crease, -1);
      ctx.restore();
      this.drawFlap(ctx, crease, angle);
    }
    if (this.drag) this.drawMarks(ctx, this.drag);
    else if (this.hint && !this.anim) this.drawHint(ctx);
    if (this.dark > 0) {
      ctx.save();
      roundRect(ctx, 0, 0, PAGE_W, PAGE_H, CORNER);
      ctx.clip();
      const q = this.dark;
      const g = ctx.createRadialGradient(PAGE_W / 2, PAGE_H / 2, 420 * (1 - q), PAGE_W / 2, PAGE_H / 2, 420 * (1 - q) + 130);
      g.addColorStop(0, 'rgba(6,3,20,0)');
      g.addColorStop(1, 'rgba(6,3,20,0.96)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.restore();
    }
  }

  drawFlap(ctx, c, angle) {
    const k = Math.cos(angle);
    const lift = Math.sin(angle);
    const kk = Math.abs(k) < 0.015 ? 0.015 * Math.sign(k || 1) : k;
    const m = (q) => {
      const f = 1 - q;
      const dot = c.px * c.nx + c.py * c.ny;
      ctx.transform(1 - f * c.nx * c.nx, -f * c.nx * c.ny, -f * c.nx * c.ny, 1 - f * c.ny * c.ny, f * dot * c.nx, f * dot * c.ny);
    };
    if (k < 0.2) {
      // the flap's own shadow falling on the still half
      ctx.save();
      this.halfPlane(ctx, c, -1);
      ctx.clip();
      roundRect(ctx, 0, 0, PAGE_W, PAGE_H, CORNER);
      ctx.clip();
      const reach = 10 + 26 * lift;
      ctx.translate(-c.nx * reach, -c.ny * reach + 5);
      m(Math.min(kk, -0.1));
      this.halfPlane(ctx, c, 1);
      ctx.clip();
      roundRect(ctx, -4, -4, PAGE_W + 8, PAGE_H + 8, CORNER);
      ctx.fillStyle = `rgba(8,4,26,${0.34 * clamp((0.2 - k) * 2, 0, 1)})`;
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    m(kk);
    this.halfPlane(ctx, c, 1);
    ctx.clip();
    if (k > 0) {
      ctx.drawImage(this.shadow, -PAGE_W * 0.125, -PAGE_H * 0.087, PAGE_W * 1.25, PAGE_H * 1.174);
      this.drawSheet(ctx, c, 1);
    } else {
      ctx.drawImage(this.day, 0, 0, PAGE_W, PAGE_H);
      // sleepers show faintly through the lining
      ctx.globalAlpha = 0.16;
      for (const e of this.ents.values()) {
        if (e.born > this.time || sideOf(c, e.x, e.y) < -e.b.r) continue;
        ctx.fillStyle = '#2c1742';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.b.r * 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // light rolls over the cloth as it turns
    const g = ctx.createLinearGradient(c.px, c.py, c.px + c.nx * 220, c.py + c.ny * 220);
    if (k > 0) {
      g.addColorStop(0, `rgba(255,255,255,${0.2 * lift})`);
      g.addColorStop(1, `rgba(255,255,255,${0.05 * lift})`);
    } else {
      g.addColorStop(0, 'rgba(60,20,70,0.34)');
      g.addColorStop(0.1, `rgba(60,20,70,${0.05 + 0.2 * lift})`);
      g.addColorStop(1, `rgba(60,20,70,${0.2 * lift})`);
    }
    roundRect(ctx, 0, 0, PAGE_W, PAGE_H, CORNER);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  /** The front of the night with everything on it. Pass a crease and side to skip what is clipped away. */
  drawSheet(ctx, crease = null, side = 0) {
    const { st } = this;
    for (const h of st.holes) { // morning light behind every hole
      const g = ctx.createRadialGradient(h.x, h.y - h.r * 0.3, 2, h.x, h.y, h.r * 1.15);
      g.addColorStop(0, '#fff6dc');
      g.addColorStop(0.55, '#ffdca6');
      g.addColorStop(1, '#8fd0ef');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r * 1.1, 0, TAU); ctx.fill();
    }
    ctx.drawImage(this.front, 0, 0, PAGE_W, PAGE_H);
    this.drawHem(ctx);
    if (st.beam) this.drawBeam(ctx, st.beam);
    const calm = !this.anim;
    if (calm && st.phase === 'play' && !st.soaked) {
      for (const n of st.next) {
        if (crease && sideOf(crease, n.x, n.y) * side < -24) continue;
        const col = KINDS[n.c].color;
        const tw = 0.5 + 0.5 * Math.sin(this.time * 3 + n.x);
        ctx.strokeStyle = hexA(col, 0.42);
        ctx.lineWidth = 1.3;
        ctx.setLineDash([2.5, 4.5]);
        traceKind(ctx, n.c, n.x, n.y, 11, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        sparkle(ctx, n.x, n.y, 3.4 + tw * 2.2, col, 0.6 + 0.4 * tw);
      }
    }
    const list = [...this.ents.values()].sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (crease && sideOf(crease, e.x, e.y) * side < -e.b.r * 2) continue;
      this.drawEnt(ctx, e, calm);
    }
    if (st.eclipse > 0 && !(this.anim && this.anim.type === 'fold')) {
      ctx.fillStyle = 'rgba(6,3,20,0.34)';
      roundRect(ctx, 0, 0, PAGE_W, PAGE_H, CORNER);
      ctx.fill();
    }
    if (st.soaked) {
      const p = 0.5 + 0.5 * Math.sin(this.time * 5);
      const g = ctx.createRadialGradient(PAGE_W / 2, PAGE_H / 2, 150, PAGE_W / 2, PAGE_H / 2, 330);
      g.addColorStop(0, 'rgba(6,3,20,0)');
      g.addColorStop(1, `rgba(6,3,20,${0.55 + 0.2 * p})`);
      ctx.fillStyle = g;
      roundRect(ctx, 0, 0, PAGE_W, PAGE_H, CORNER);
      ctx.fill();
    }
  }

  /** The hem is the health bar: a stitch goes dark for every place taken. */
  drawHem(ctx) {
    const { st } = this;
    const full = clamp(load(st) / capacity(st), 0, 1);
    this.hemShown = this.hemShown === undefined ? full : lerp(this.hemShown, full, 0.12);
    const inset = 9;
    const w = PAGE_W - inset * 2;
    const h = PAGE_H - inset * 2;
    const r = CORNER - 5;
    const around = 2 * (w + h) - 8 * r + TAU * r;
    const step = around / 126;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([step * 0.52, step * 0.48]);
    roundRect(ctx, inset, inset, w, h, r);
    ctx.strokeStyle = 'rgba(150,140,210,0.22)';
    ctx.stroke();
    const left = Math.round((1 - this.hemShown) * 126) * step;
    if (left > 0) {
      const dash = [];
      for (let d = 0; d < left; d += step) dash.push(step * 0.52, step * 0.48);
      dash.push(0, around);
      ctx.setLineDash(dash);
      const danger = full > 0.8;
      ctx.strokeStyle = danger ? `rgba(255,120,96,${0.7 + 0.3 * Math.sin(this.time * 6)})` : hexA(this.thread, 0.95);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawEnt(ctx, e, calm) {
    const age = this.time - e.born;
    if (age < 0) return;
    let scale = age < 0.34 ? easeBack(clamp(age / 0.34, 0, 1)) : 1;
    let alpha = 1;
    if (e.dying) { const q = clamp((this.time - e.dying) / 0.3, 0, 1); scale *= 1 - q; alpha = 1 - q; }
    if (e.morph < 1) scale *= 0.7 + 0.3 * easeBack(e.morph);
    if (calm && e.b.k === TYPE.WALKER && !e.dying) {
      const p = nextStep({ ...e.b, x: e.tx, y: e.ty });
      ctx.strokeStyle = 'rgba(255,243,226,0.6)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.setLineDash([0.1, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, TAU);
      ctx.strokeStyle = 'rgba(255,243,226,0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    drawSleeper(ctx, e.b, e.x, e.y, { t: this.time, open: e.open, look: e.look, scale, alpha });
  }

  drawBeam(ctx, b) {
    ctx.save();
    roundRect(ctx, 3, 3, PAGE_W - 6, PAGE_H - 6, CORNER - 3);
    ctx.clip();
    const g = ctx.createLinearGradient(b.x - b.nx * b.w, b.y - b.ny * b.w, b.x + b.nx * b.w, b.y + b.ny * b.w);
    const a = 0.2 + 0.03 * Math.sin(this.time * 2);
    g.addColorStop(0, 'rgba(207,227,255,0)');
    g.addColorStop(0.12, `rgba(207,227,255,${a})`);
    g.addColorStop(0.88, `rgba(207,227,255,${a})`);
    g.addColorStop(1, 'rgba(207,227,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.restore();
  }

  drawMarks(ctx, drag) {
    const { crease, plan } = drag;
    const seg = creaseSegment(crease, PAGE_W, PAGE_H);
    if (!seg) return;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(12,6,34,0.7)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(seg.x1, seg.y1); ctx.lineTo(seg.x2, seg.y2); ctx.stroke();
    ctx.strokeStyle = this.thread;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -this.time * 18;
    ctx.beginPath(); ctx.moveTo(seg.x1, seg.y1); ctx.lineTo(seg.x2, seg.y2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    if (!plan) return;

    for (const b of plan.pinned) {
      ctx.strokeStyle = '#fff3e2';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 5, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ff7a5c';
      ctx.beginPath(); ctx.arc(b.x, b.y - b.r - 3, 5, 0, TAU); ctx.fill();
    }
    if (!this.marks || this.st.eclipse > 0) return;

    for (const m of plan.misses) {
      if (m.what === 'shadow') drawShadow(ctx, m.x, m.y, 16, this.time, m.a.id, 0.95, true);
      else if (m.what === 'smother') {
        ctx.strokeStyle = '#ff9a86';
        ctx.lineWidth = 3;
        const q = 8;
        ctx.beginPath();
        ctx.moveTo(m.on.x - q, m.on.y - q); ctx.lineTo(m.on.x + q, m.on.y + q);
        ctx.moveTo(m.on.x + q, m.on.y - q); ctx.lineTo(m.on.x - q, m.on.y + q);
        ctx.stroke();
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(m.on.x, m.on.y, m.on.r + 5, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      } else if (m.what === 'hole' || m.what === 'waxed') sparkle(ctx, m.x, m.y, 7, '#ffe9b8', 0.9);
    }
    const p = 0.5 + 0.5 * Math.sin(this.time * 9);
    for (const h of plan.moths) {
      const at = reflect(crease, h.a.x, h.a.y);
      ctx.globalAlpha = 0.5;
      drawSleeper(ctx, h.a, at.x, at.y, { t: this.time, open: 1, plain: true, glow: 0.4 });
      ctx.globalAlpha = 1;
      const r = Math.max(h.a.r, h.b.r) + 7 + p * 2.5;
      ctx.strokeStyle = h.perfect ? '#ffe08a' : 'rgba(255,255,255,0.92)';
      ctx.lineWidth = h.perfect ? 3.4 : 2;
      ctx.beginPath(); ctx.arc(h.x, h.y, r, 0, TAU); ctx.stroke();
      if (h.perfect) for (let i = 0; i < 4; i++) {
        const a = this.time * 1.5 + (i * TAU) / 4;
        sparkle(ctx, h.x + Math.cos(a) * (r + 5), h.y + Math.sin(a) * (r + 5), 4.5, '#ffe08a');
      }
    }
    for (const h of plan.hush) {
      ctx.strokeStyle = '#cfc8f5';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(h.x, h.y, 23 + p * 2, 0, TAU); ctx.stroke();
    }
  }

  /** A ghost finger that draws the suggested crease, for the tutorial. */
  drawHint(ctx) {
    const [x1, y1, x2, y2] = this.hint;
    const T = (this.time % 2.6) / 2.6;
    const q = easeInOut(clamp((T - 0.12) / 0.55, 0, 1));
    const alpha = T < 0.12 ? T / 0.12 : T > 0.84 ? (1 - T) / 0.16 : 1;
    const x = lerp(x1, x2, q);
    const y = lerp(y1, y2, q);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = this.thread;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.setLineDash([9, 7]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,243,226,0.28)';
    ctx.beginPath(); ctx.arc(x, y, 21, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,226,0.92)';
    ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawMoon(ctx) {
    const { x, y } = this.moon;
    const f = clamp(this.home / Math.max(1, this.st.goal), 0, 1);
    this.phase = this.phase === undefined ? f : lerp(this.phase, f, 0.1);
    const r = this.moon.r * (1 + this.moonPulse * 0.14);
    drawGlow(ctx, '#ffe9b8', x, y, r * (2 + this.phase * 1.3 + this.moonPulse * 0.7), 0.25 + 0.6 * this.phase + 0.2 * this.moonPulse);
    paintMoon(ctx, x, y, r, this.phase);
  }

  drawFlyer(ctx, f) {
    if (f.t < 0) return;
    const t = this.time;
    const beat = 0.35 + 0.65 * Math.abs(Math.sin(t * 13 + f.seed));
    if (f.t < 0.32) {
      const q = clamp(f.t / 0.32, 0, 1);
      drawGlow(ctx, '#fff0c9', f.x0, f.y0, f.size * 2.2 * q, 0.7);
      drawMoth(ctx, f.species, f.x0, f.y0 - 6 * q, f.size * easeBack(q), { flap: q, detail: f.size > 40 ? 110 : 64 });
      return;
    }
    const q = easeInOut(clamp((f.t - 0.32) / f.dur, 0, 1));
    const p = 1 - q;
    const wob = Math.sin(t * 7 + f.seed) * 10 * p;
    const x = p * p * f.x0 + 2 * p * q * f.cx + q * q * this.moon.x + wob;
    const y = p * p * (f.y0 - 6) + 2 * p * q * f.cy + q * q * this.moon.y + Math.cos(t * 9 + f.seed) * 5 * p;
    const size = f.size * (1 - 0.6 * q);
    drawGlow(ctx, '#fff0c9', x, y, size * 1.6, 0.35);
    drawMoth(ctx, f.species, x, y, size, { flap: beat, rot: Math.sin(t * 4 + f.seed) * 0.25, detail: f.size > 40 ? 110 : 64 });
    if (!this.reduced && this.bits.length < MAX_BITS && Math.random() < 0.3) {
      this.bits.push({ x, y, vx: 0, vy: 14, life: 0.5, max: 0.5, r: 1.2, color: '#fff0c9' });
    }
  }

  drawFx(ctx) {
    for (const f of this.fx) {
      const q = clamp(f.t / f.dur, 0, 1);
      if (f.type === 'ring') {
        ctx.strokeStyle = f.color;
        ctx.globalAlpha = 1 - q;
        ctx.lineWidth = 3 * (1 - q) + 0.5;
        ctx.beginPath(); ctx.arc(f.x, f.y, 14 + 44 * easeOut(q), 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (f.type === 'cat') this.drawPaw(ctx, f);
      else if (f.type === 'owl') this.drawOwl(ctx, f, q);
      else if (f.type === 'wind') {
        const c = this.toScreen(PAGE_W / 2, PAGE_H / 2);
        const rng = makeRng(9);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(f.o.dir);
        ctx.strokeStyle = '#e9ecff';
        ctx.lineCap = 'round';
        for (let i = 0; i < 16; i++) {
          const yy = rng.range(-260, 260) * this.s;
          const at = lerp(-420, 420, q * 1.2 + rng.range(-0.3, 0.1)) * this.s;
          ctx.globalAlpha = 0.42 * Math.sin(Math.PI * q);
          ctx.lineWidth = rng.range(1, 2.6);
          ctx.beginPath(); ctx.moveTo(at, yy); ctx.quadraticCurveTo(at + 50, yy - 9, at + 110, yy); ctx.stroke();
        }
        ctx.restore();
      } else if (f.type === 'wish') {
        const e = this.ents.get(f.o.ids[0]);
        if (e) {
          const p = this.toScreen(e.tx, e.ty);
          const x = p.x + (1 - q) * 190;
          const y = p.y - (1 - q) * 250;
          ctx.strokeStyle = 'rgba(255,233,166,0.8)';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 1 - q * 0.6;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 44 * (1 - q), y - 58 * (1 - q)); ctx.stroke();
          ctx.globalAlpha = 1;
          sparkle(ctx, x, y, 11, '#fff3c4');
        }
      }
    }
  }

  drawPaw(ctx, f) {
    const at = this.toScreen(f.o.x, f.o.y);
    const T = f.t;
    const down = T < 0.5 ? easeOut(T / 0.5) : T < 0.72 ? 1 : 1 - easeIn(clamp((T - 0.72) / 0.5, 0, 1));
    const x = at.x;
    const y = lerp(-120, at.y, down);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.o.tilt * 0.6);
    const s = this.s * (1.18 - 0.12 * down);
    ctx.scale(s, s);
    ctx.fillStyle = '#231534';
    ctx.strokeStyle = '#4a3166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-32, 0);
    ctx.lineTo(-27, -900);
    ctx.lineTo(27, -900);
    ctx.lineTo(32, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, 52, 44, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff9fb6';
    for (const [px, py, r] of [[0, 14, 16], [-34, -3, 9], [-15, -24, 10], [15, -24, 10], [34, -3, 9]]) {
      ctx.beginPath(); ctx.ellipse(px, py, r * 1.12, r, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawOwl(ctx, f, q) {
    const x = lerp(-90, this.W + 90, q);
    const y = this.oy + PAGE_H * this.s * (0.42 - 0.2 * Math.sin(q * Math.PI));
    const beat = Math.sin(f.t * 9) * 0.35;
    for (const s of f.o.taken) {
      const p = this.toScreen(s.x, s.y);
      const caught = q > clamp((p.x + 90) / (this.W + 180), 0, 1);
      const px = caught ? x : p.x;
      const py = caught ? y + 26 : p.y;
      drawShadow(ctx, px, py, 14 * (caught ? 1 - q * 0.5 : 1), this.time, s.id, caught ? 1 - q * 0.6 : 1);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.15, 1.15);
    ctx.fillStyle = '#e9dcc6';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.quadraticCurveTo(s * 40, -44 * (0.4 + beat), s * 84, -14 + beat * 60);
      ctx.quadraticCurveTo(s * 48, 12 + beat * 18, 0, 16);
      ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(0, 2, 17, 25, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff8ea';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 7, -10, 8.5, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#2c1742';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 7, -10, 4, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.moveTo(-3, -5); ctx.lineTo(3, -5); ctx.lineTo(0, 2); ctx.fill();
    ctx.restore();
  }

  /* ---------- the home picture ---------- */

  drawHome(ctx) {
    const t = this.time;
    const top = this.homeTop || this.safe.top + 118;
    const room = this.homeRoom || this.H * 0.44;
    const s = Math.min((this.W * 0.74) / PAGE_W, room / (PAGE_H * 1.1), 1.25);
    const breathe = this.reduced ? 0 : Math.sin(t * 0.8);
    const c = { px: 190, py: 262, nx: Math.cos(0.3), ny: Math.sin(0.3) };
    ctx.save();
    ctx.translate(this.W / 2 - PAGE_W * 0.53 * s, top + (room - PAGE_H * s * 0.98) * 0.72);
    ctx.rotate(-0.03);
    ctx.scale(s, s);

    ctx.save();
    this.halfPlane(ctx, c, -1);
    ctx.clip();
    ctx.drawImage(this.shadow, -PAGE_W * 0.125, -PAGE_H * 0.087, PAGE_W * 1.25, PAGE_H * 1.174);
    ctx.drawImage(this.front, 0, 0, PAGE_W, PAGE_H);
    ctx.setLineDash([7, 6]);
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = this.thread;
    roundRect(ctx, 9, 9, PAGE_W - 18, PAGE_H - 18, CORNER - 5);
    ctx.stroke();
    ctx.setLineDash([]);
    [[62, 70, 1], [176, 58, 0], [58, 474, 3], [122, 462, 2]].forEach(([x, y, k], i) => {
      drawSleeper(ctx, { id: i + 1, k: 's', c: k, r: 23 }, x, y, { t });
    });
    ctx.restore();

    this.drawFlap(ctx, c, Math.PI - 0.5 - 0.12 * breathe);

    const rot = Math.atan2(-c.ny, -c.nx) + Math.PI;
    drawGlow(ctx, '#fff0c9', c.px - 6, c.py, 170, 0.5);
    drawMoth(ctx, this.heroMoth, c.px, c.py - 4, 146, { flap: 0.9 + 0.1 * breathe, rot, detail: 220 });
    ctx.restore();

    if (!this.homeMoths) this.homeMoths = Array.from({ length: 4 }, (_, i) => ({ id: SPECIES[(i * 7 + 5) % 24].id, a: i * 1.6 }));
    if (!this.reduced) for (const m of this.homeMoths) {
      const x = this.W * (0.5 + 0.44 * Math.sin(t * 0.21 + m.a * 2.1));
      const y = top + room * (0.5 + 0.5 * Math.cos(t * 0.27 + m.a * 3.3));
      drawMoth(ctx, m.id, x, y, 13, { flap: 0.35 + 0.65 * Math.abs(Math.sin(t * 11 + m.a)), rot: Math.sin(t + m.a) * 0.6 });
    }
  }
}

/** f runs from 0 (new moon) to 1 (full moon). */
export function paintMoon(ctx, x, y, r, f) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(22,12,46,0.62)';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,205,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (f > 0.004) {
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    const k = Math.cos(Math.PI * f);
    ctx.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    ctx.closePath();
    ctx.fillStyle = '#fff1cf';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(214,176,120,0.42)';
    for (const [cx, cy, cr] of [[0.36, -0.36, 0.2], [0.5, 0.26, 0.15], [-0.18, 0.1, 0.24], [-0.44, -0.42, 0.13], [0.08, 0.6, 0.16]]) {
      ctx.beginPath(); ctx.arc(cx * r, cy * r, cr * r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}
