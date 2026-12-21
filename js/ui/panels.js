// Every panel in the game. Each function fills the one dialog element and wires it up.

import {
  ACHIEVEMENTS, CLOTHS, KEEPSAKES, KEEPSAKE_BY_ID, NIGHT_NOTES, SPECIES, STORY, TIPS,
} from '../core/content.js';
import { count, isArabic, local, localList, t } from '../core/i18n.js';
import { TYPE, capacity } from '../core/rules.js';
import { bestScore, exportCode, importCode, dayKey } from '../core/storage.js';
import { drawMoth } from '../view/moths.js';
import { drawSleeper } from '../view/sleepers.js';
import { punch, paintNight } from '../view/cloth.js';
import { paintMoon } from '../view/view.js';
import { clamp, drawGlow, easeInOut, easeOut, makeCanvas } from '../view/shapes.js';
import { makePicture, nameSky, paintSky, sharePicture } from './share.js';
import { icon } from './icons.js';

const $ = (s, el = document) => el.querySelector(s);
const num = (n) => Math.round(n).toLocaleString('en');
const niceDay = (d) => { const [y, m, n] = String(d).split('-').map(Number); return y ? `${n} ${t('Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec').split(',')[m - 1]}` : ''; };
/** Plus signs and numbers read left to right in both languages. */
const ltr = (s) => `<bdi dir="ltr">${s}</bdi>`;

export function mothCanvas(id, size, silhouette = false) {
  const d = Math.min(3, window.devicePixelRatio || 1);
  const c = makeCanvas(size * d, size * d);
  const g = c.getContext('2d');
  g.scale(d, d);
  drawMoth(g, id, size / 2, size * 0.47, size * 0.4, { silhouette, detail: size > 60 ? 120 : 64 });
  return c;
}

export class Panels {
  constructor(game) {
    this.game = game;
    this.el = $('#panel');
    this.veil = $('#veil');
    this.open = null;
    this.anim = 0;
  }

  show(name, { title, close, body, foot = '', clearVeil = false }) {
    cancelAnimationFrame(this.anim);
    const same = this.open === name;
    this.open = name;
    this.el.hidden = true;
    this.el.innerHTML = `${title ? `<div class="p-head"><h2 id="panelTitle">${title}</h2>${close ? `<button class="round" data-close aria-label="${t('Close')}">${icon('close')}</button>` : ''}</div>` : ''}
      <div class="p-body">${body}</div>${foot ? `<div class="p-foot">${foot}</div>` : ''}`;
    this.el.setAttribute('aria-label', title || name);
    if (!same) void this.el.offsetWidth; // restart the unfold animation
    this.el.hidden = false;
    this.veil.hidden = false;
    this.veil.classList.toggle('clear', clearVeil);
    if (close) $('[data-close]', this.el).onclick = () => { this.game.sound.play('tap'); close(); };
    this.game.onPanel(true);
    return this.el;
  }

  hide() {
    cancelAnimationFrame(this.anim);
    this.open = null;
    this.el.hidden = true;
    this.el.innerHTML = '';
    this.veil.hidden = true;
    this.game.onPanel(false);
  }

  on(sel, fn, quiet) {
    this.el.querySelectorAll(sel).forEach((b) => {
      b.onclick = () => { if (!quiet) this.game.sound.play('tap'); fn(b); };
    });
  }

  loop(canvas, w, h, draw) {
    const d = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * d;
    canvas.height = h * d;
    const g = canvas.getContext('2d');
    const t0 = performance.now();
    const tick = (now) => {
      if (!canvas.isConnected) return;
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h);
      draw(g, (now - t0) / 1000);
      this.anim = requestAnimationFrame(tick);
    };
    this.anim = requestAnimationFrame(tick);
  }

  /* ---------- the story opening ---------- */

  intro(done) {
    const pages = [
      { text: t('The moon has gone missing. The moths that carried its light were split in two by the dark, and fell asleep all over the night.'), draw: (g, s) => this.introMoon(g, s), next: t('Oh no') },
      { text: t('You have the night. It is a large piece of cloth, and it folds. Fold it so each half lands on its twin.'), draw: (g, s) => this.introFold(g, s), next: t('Show me how') },
    ];
    let i = 0;
    const page = () => {
      const p = pages[i];
      this.show(`intro${i}`, {
        body: `<canvas class="intro-art"></canvas><p class="lede" style="margin-top:16px">${p.text}</p>`,
        foot: `<button class="patch" data-next>${p.next}</button>`,
      });
      this.loop($('.intro-art', this.el), 368, 320, p.draw);
      this.on('[data-next]', () => { i += 1; if (i < pages.length) page(); else { this.hide(); done(); } });
    };
    page();
  }

  introSky(g) {
    if (!this.introCloth) this.introCloth = paintNight(1.2, 'cotton');
    g.drawImage(this.introCloth, 0, 60, 430, 380, 0, 0, 368, 320);
  }

  introMoon(g, t) {
    this.introSky(g);
    const f = 1 - easeInOut(clamp((t - 0.5) / 1.6, 0, 1));
    drawGlow(g, '#ffe9b8', 184, 92, 60 + 90 * f, 0.2 + 0.7 * f);
    paintMoon(g, 184, 92, 50, f);
    [[62, 236, 0], [128, 262, 1], [190, 226, 2], [250, 266, 1], [312, 232, 0]].forEach(([x, y, c], i) => {
      const q = easeOut(clamp((t - 1.5 - i * 0.16) / 0.8, 0, 1));
      drawSleeper(g, { id: i + 3, k: 's', c, r: 25 }, x, y - 170 * (1 - q), { t, alpha: q });
    });
  }

  introFold(g, t) {
    this.introSky(g);
    const T = t % 4.2;
    const q = easeInOut(clamp((T - 0.7) / 0.9, 0, 1));
    const woke = clamp((T - 1.65) / 0.4, 0, 1);
    const x = 270 - 172 * q;
    if (woke < 1) {
      drawSleeper(g, { id: 4, k: 's', c: 0, r: 34 }, 98, 170, { t, open: q > 0.8 ? 1 : 0, alpha: 1 - woke, look: { x: 1, y: 0 } });
      const kk = Math.cos(Math.PI * q);
      g.save();
      g.translate(x, 170);
      g.scale(Math.abs(kk) < 0.06 ? 0.06 : kk, 1);
      drawSleeper(g, { id: 9, k: 's', c: 0, r: 34 }, 0, 0, { t, open: q > 0.8 ? 1 : 0, alpha: 1 - woke });
      g.restore();
    }
    g.strokeStyle = '#ffcf70';
    g.lineWidth = 3;
    g.setLineDash([9, 8]);
    g.beginPath(); g.moveTo(184, 22); g.lineTo(184, 22 + 276 * clamp(T / 0.6, 0, 1)); g.stroke();
    g.setLineDash([]);
    if (woke > 0) {
      const up = easeInOut(clamp((T - 2.3) / 1.6, 0, 1));
      const y = 170 - 150 * up;
      drawGlow(g, '#fff0c9', 98 + 86 * up, y, 92 * woke, 0.7);
      drawMoth(g, 'ember-plain', 98 + 86 * up, y, 66 * woke * (1 - 0.4 * up), { flap: 0.4 + 0.6 * Math.abs(Math.sin(t * 9)), detail: 120 });
    }
  }

  /* ---------- during a run ---------- */

  pause() {
    const { game } = this;
    this.show('pause', {
      title: t('Paused'),
      body: `<p class="muted">${t('Night {n}. {p} points so far. Your run is saved after every fold.', { n: game.run.night, p: num(game.run.score) })}</p>
        <p class="nudge">${localList('tips', TIPS)[Math.floor(Math.random() * TIPS.length)]}</p>`,
      foot: `<button class="patch" data-go>${t('Resume')}</button>
        <div class="pair"><button class="patch day" data-again>${t('Restart')}</button><button class="patch day" data-set>${t('Settings')}</button></div>
        <div class="pair"><button class="patch day" data-how>${t('How to play')}</button><button class="patch day" data-home>${t('Main menu')}</button></div>`,
    });
    this.on('[data-go]', () => game.resume());
    this.on('[data-again]', () => this.confirm(t('Start this run again?'), t('Night {n} and your {p} points will be lost.', { n: game.run.night, p: num(game.run.score) }), t('Restart'), () => game.restart(), () => this.pause()));
    this.on('[data-set]', () => this.settings(() => this.pause()));
    this.on('[data-how]', () => this.how(() => this.pause()));
    this.on('[data-home]', () => game.goHome());
  }

  confirm(title, text, yes, onYes, onNo) {
    this.show('confirm', {
      title,
      body: `<p class="lede">${text}</p>`,
      foot: `<button class="patch warn" data-yes>${yes}</button><button class="patch day" data-no>${t('Keep playing')}</button>`,
    });
    this.on('[data-yes]', onYes);
    this.on('[data-no]', onNo);
  }

  how(back) {
    this.show('how', {
      title: t('How to play'),
      close: back,
      body: `<ol class="steps">
        <li>${t('Drag across the night to draw a crease. Lift your finger to fold.')}</li>
        <li>${t('A sleeper that lands on its twin wakes as a moth and lights the moon.')}</li>
        <li>${t('A sleeper that lands on empty sky leaves a shadow. One that lands on the wrong sleeper smothers it.')}</li>
        <li>${t('Run the crease through a sleeper to pin it. Pinned sleepers do nothing.')}</li>
        <li>${t('Fold two shadows together and both disappear.')}</li>
        <li>${t('Fill the moon before the sky fills up. The gold hem shows how much room is left.')}</li>
      </ol>
      <h3 class="sub">${t('Handy to know')}</h3>
      <ul class="steps">
        <li>${t('Slide back to where you started to cancel a crease.')}</li>
        <li>${t('Put down a second finger to hold both ends of the crease.')}</li>
        <li>${t('Sparks show where the next sleepers will land.')}</li>
      </ul>`,
      foot: `<button class="patch" data-tut>${t('Play the tutorial')}</button>`,
    });
    this.on('[data-tut]', () => {
      const go = () => this.game.startTutorial(true);
      if (this.game.run && !this.game.run.quiet) this.confirm(t('Leave this run?'), t('Your run stays saved. You can continue it from the main menu.'), t('Go to the tutorial'), go, () => this.how(back));
      else go();
    });
  }

  note(night, done) {
    const n = local('notes', { id: night, name: NIGHT_NOTES[night].title, text: NIGHT_NOTES[night].text });
    this.show('note', {
      title: n.name,
      body: `<canvas class="intro-art" style="margin-top:4px"></canvas><p class="lede" style="margin-top:14px">${n.text}</p>`,
      foot: `<button class="patch" data-go>${t('Begin night {n}', { n: night })}</button>`,
    });
    const holed = makeCanvas(360 * 1.2, 520 * 1.2);
    holed.getContext('2d').drawImage(paintNight(1.2, 'cotton'), 0, 0);
    if (night === 4) punch(holed, 1.2, [{ x: 95, y: 150, r: 40 }, { x: 215, y: 215, r: 30 }]);
    this.loop($('.intro-art', this.el), 368, 320, (g, t) => {
      g.fillStyle = '#ffd9a8';
      g.fillRect(0, 0, 368, 320);
      g.drawImage(holed, 0, 60, 430, 380, 0, 0, 368, 320);
      if (night === 2) {
        [[184, 196, 34], [110, 150, 24], [156, 104, 25], [212, 104, 25], [258, 150, 24]].forEach(([x, y, r], i) => drawSleeper(g, { id: i + 1, k: 's', c: 1, r }, x, y, { t, scale: easeOut(clamp(t * 2.5 - i * 0.2, 0, 1)) }));
      } else if (night === 3) {
        const q = (t % 2.4) / 2.4;
        const s = easeInOut(clamp(q * 2 - 0.4, 0, 1));
        const x = 118 + 130 * s;
        g.strokeStyle = 'rgba(255,243,226,.7)'; g.lineWidth = 4; g.lineCap = 'round'; g.setLineDash([0.1, 13]);
        g.beginPath(); g.moveTo(118, 180); g.lineTo(248, 160); g.stroke(); g.setLineDash([]);
        drawSleeper(g, { id: 2, k: TYPE.WALKER, c: 3, r: 44 }, x, 180 - 20 * s, { t });
      } else if (night === 5) drawSleeper(g, { id: 2, k: TYPE.GREAT, c: Math.floor(t / 1.6) % 4, r: 84, hp: 3 - (Math.floor(t / 1.6) % 3) }, 184, 186, { t });
      else if (night === 6) drawSleeper(g, { id: 2, k: TYPE.RESTLESS, c: 2, r: 56, t: 5 - (Math.floor(t * 0.9) % 5) }, 184, 180, { t });
    });
    this.on('[data-go]', done);
  }

  morning(rep, choose) {
    const { game } = this;
    const { run, meta } = game;
    const story = localList('story', STORY);
    const line = story[meta.story < story.length ? meta.story : (run.seed + run.night) % story.length];
    if (meta.story < STORY.length) { meta.story += 1; game.save(); }
    const cards = run.offer.map((id) => {
      if (id === 'dust') return `<button class="keep" data-keep="dust">${icon('dust')}<div><b>${t('Handful of stardust')}</b><span>${t('200 points. Your pockets are full of everything else.')}</span></div></button>`;
      const k = local('keepsakes', KEEPSAKE_BY_ID[id]);
      const n = run.keep[id] || 0;
      return `<button class="keep" data-keep="${id}">${icon(id)}<div><b>${k.name}</b><span>${k.text}</span></div>${n ? `<em>${t('have {n}', { n })}</em>` : ''}</button>`;
    }).join('');
    this.show('morning', {
      title: t('Morning {n}', { n: run.night }),
      clearVeil: true,
      body: `<p class="story">${line}</p>
        ${rep ? `<div class="tally"><span>${t('Moon refilled')}</span><b>${ltr(`+${run.night * 25}`)}</b></div><div class="tally"><span>${t('Room left in the sky, {n}', { n: rep.free })}</span><b>${ltr(`+${rep.free * 5}`)}</b></div>` : ''}
        <p class="choose">${t('Take one keepsake with you')}</p>${cards}`,
    });
    this.on('[data-keep]', (b) => choose(b.dataset.keep), true);
  }

  keepsakes(back) {
    const { run } = this.game;
    const have = Object.entries(run.keep);
    this.show('keeps', {
      title: t('Keepsakes'),
      close: back,
      body: (have.length
        ? have.map(([id, n]) => { const k = local('keepsakes', KEEPSAKE_BY_ID[id]); return `<div class="keep">${icon(id)}<div><b>${k.name}</b><span>${k.text}</span></div>${n > 1 ? `<em>${ltr(`×${n}`)}</em>` : ''}</div>`; }).join('')
        : `<p class="lede">${t('Your pockets are empty. Finish a night and you can choose a keepsake.')}</p>`)
        + `<p class="muted" style="margin-top:8px">${t('The sky holds {n} tonight.', { n: capacity(run) })}</p>`,
    });
  }

  over(info) {
    const { game } = this;
    const { run, meta } = game;
    const name = nameSky(run);
    const why = info.time ? t('The candle burned out.') : t('The sky filled up.');
    this.show('over', {
      title: name,
      body: `<canvas class="sky-pic" width="760" height="560" aria-label="${t('The constellation you made this run')}"></canvas>
        <div class="over-score"><b>${num(run.score)}</b><span>${info.best ? t('Your best yet') : t('Best {n}', { n: num(info.bestScore) })}<br>${t('Night {n}', { n: run.night })}</span></div>
        <p class="muted">${t('{why} You woke {x} and they are up there now.', { why, x: count(run.moths, 'mothObj') })}</p>
        <div class="tally" style="margin-top:8px"><span>${t('Best single fold')}</span><b>${count(run.bestFold, 'moth')}</b></div>
        <div class="tally"><span>${t('Longest thread')}</span><b>${count(run.bestStreak, 'fold')}</b></div>
        <div class="tally"><span>${t('Perfect landings')}</span><b>${num(run.perfects)}</b></div>
        ${info.fresh.length ? `<div class="tally"><span>${t('New moths')}</span><b>${info.fresh.length}</b></div>` : ''}
        ${info.earned.length ? `<div class="tally"><span>${t('Earned')}</span><b class="wrap">${info.earned.map(([table, id]) => local(table, (table === 'badges' ? ACHIEVEMENTS : CLOTHS).find((x) => x.id === id)).name).join(isArabic() ? '، ' : ', ')}</b></div>` : ''}
        <p class="nudge">${game.nudge(info)}</p>`,
      foot: `<button class="patch" data-again>${t('Play again')}</button>
        <div class="pair"><button class="patch day" data-pic>${t('Save picture')}</button><button class="patch day" data-home>${t('Main menu')}</button></div>`,
    });
    const c = $('.sky-pic', this.el);
    const g = c.getContext('2d');
    const t0 = performance.now();
    let last = -1;
    const tick = (now) => {
      if (!c.isConnected) return;
      const q = game.meta.settings.calm || info.seen ? 1 : clamp((now - t0 - 250) / 1300, 0, 1);
      const n = Math.floor(q * 15);
      if (n !== last) { last = n; g.clearRect(0, 0, 760, 560); paintSky(g, run, meta.cloth, 0, 0, 760, 560, q); if (n < 15) game.sound.play('star', n % 8); }
      if (q < 1) this.anim = requestAnimationFrame(tick);
    };
    this.anim = requestAnimationFrame(tick);
    this.on('[data-again]', () => game.again());
    this.on('[data-home]', () => game.goHome());
    // Paint the picture ahead of time: Safari only opens the share sheet straight after a tap.
    let picture = null;
    setTimeout(() => { if (c.isConnected) picture = makePicture(run, meta.cloth, name); }, 1700);
    this.on('[data-pic]', async (b) => {
      b.disabled = true;
      try {
        const blob = await (picture || makePicture(run, meta.cloth, name));
        const r = await sharePicture(blob);
        if (r === 'saved') b.textContent = t('Picture saved');
        if (r === 'show') this.picture(blob, () => this.over({ ...info, seen: true }));
      } catch { b.textContent = t('Could not save it'); }
      b.disabled = false;
    });
  }

  picture(blob, back) {
    const url = URL.createObjectURL(blob);
    this.show('picture', {
      title: t('Your sky'),
      close: () => { URL.revokeObjectURL(url); back(); },
      body: `<img class="keepsake-pic" alt="${t('Your constellation')}" src="${url}"><p class="muted" style="margin-top:10px">${t('Press and hold the picture to save it.')}</p>`,
    });
  }

  /* ---------- collections ---------- */

  cabinet(back) {
    const { meta } = this.game;
    const found = SPECIES.filter((s) => meta.album[s.id]).length;
    this.show('cabinet', {
      title: t('Moths'),
      close: back,
      body: `<div class="moth-card"></div><div class="cabinet"></div>
        <p class="muted" style="margin-top:12px">${t('{a} of {b} discovered.', { a: found, b: SPECIES.length })}</p>`,
    });
    const card = $('.moth-card', this.el);
    const grid = $('.cabinet', this.el);
    const pick = (s, btn) => {
      const n = meta.album[s.id] || 0;
      grid.querySelectorAll('.on').forEach((b) => b.classList.remove('on'));
      btn.classList.add('on');
      card.innerHTML = `<div><b>${n ? s.name : t('Not found yet')}</b><span class="muted">${s.how}${n ? ` ${t('Woken {x}.', { x: count(n, 'time') })}` : ''}</span></div>`;
      card.prepend(mothCanvas(s.id, 88, !n));
    };
    let first = null;
    SPECIES.map((s) => local('species', s)).forEach((s) => {
      const b = document.createElement('button');
      const n = meta.album[s.id];
      b.setAttribute('aria-label', n ? s.name : t('Undiscovered moth'));
      b.append(mothCanvas(s.id, 72, !n));
      b.onclick = () => { this.game.sound.play('tap'); pick(s, b); };
      grid.append(b);
      if (!first && (n ? s.id === meta.lastMoth : false)) first = [s, b];
    });
    pick(...(first || [local('species', SPECIES[0]), grid.firstChild]));
  }

  badges(back) {
    const { meta } = this.game;
    const got = ACHIEVEMENTS.filter((a) => meta.badges[a.id]).length;
    const reward = (a) => KEEPSAKES.find((k) => k.needs === a.id);
    this.show('badges', {
      title: t('Badges'),
      close: back,
      body: `<p class="muted" style="margin-bottom:10px">${t('{a} of {b} earned. Some add a new keepsake to the morning choices.', { a: got, b: ACHIEVEMENTS.length })}</p>${ACHIEVEMENTS.map((x) => local('badges', x)).map((a) => {
        const has = meta.badges[a.id];
        const r = reward(a);
        return `<div class="keep ${has ? '' : 'locked'}">${icon(has ? 'badges' : 'lock')}<div><b>${a.name}</b><span>${a.text}${r ? ` ${t(has ? 'Added {x}.' : 'Adds {x}.', { x: local('keepsakes', r).name })}` : ''}</span></div></div>`;
      }).join('')}`,
    });
  }

  cloths(back) {
    const { game } = this;
    const { meta } = game;
    this.show('cloths', {
      title: t('Cloths'),
      close: back,
      body: `<p class="muted" style="margin-bottom:10px">${t('Choose what your night is made of.')}</p>${CLOTHS.map((c) => {
        const ok = !c.needs || c.needs.test(meta);
        const on = meta.cloth === c.id;
        return `<button class="keep ${ok ? '' : 'locked'} ${on ? 'on' : ''}" data-cloth="${c.id}" ${ok ? '' : 'disabled'}>
          <div class="swatch" style="background:linear-gradient(135deg,${c.front[0]} 0 52%,${c.day[0]} 52%,${c.day[1]});box-shadow:inset 0 0 0 2px ${c.thread}"></div>
          <div><b>${local('cloths', c).name}</b><span>${ok ? (on ? t('In use') : t('Tap to use')) : local('cloths', { ...c, text: c.needs.text }).text}</span></div></button>`;
      }).join('')}`,
    });
    this.on('[data-cloth]', (b) => { game.setCloth(b.dataset.cloth); this.cloths(back); });
  }

  records(back) {
    const { meta } = this.game;
    const s = meta.stats;
    const table = (list) => (list.length
      ? list.map((r) => `<div class="tally"><span>${t('Night {n}, {day}', { n: r.night, day: niceDay(r.day) })}</span><b>${num(r.score)}</b></div>`).join('')
      : `<p class="muted">${t('No scores yet.')}</p>`);
    const h = Math.floor(s.seconds / 3600);
    const m = Math.floor((s.seconds % 3600) / 60);
    const today = bestScore(meta, 'daily', dayKey());
    this.show('records', {
      title: t('Records'),
      close: back,
      body: `<h3 class="sub" style="margin-top:0">${t('High scores')}</h3>${table(meta.scores.long)}
        <h3 class="sub">${t('Tonight’s sky')}</h3><div class="tally"><span>${t('Best today')}</span><b>${today ? num(today) : t('Not played')}</b></div>
        <div class="tally"><span>${t('Days played')}</span><b>${Object.keys(meta.scores.daily).length}</b></div>
        <h3 class="sub">${t('Candlelight')}</h3>${table(meta.scores.candle)}
        <h3 class="sub">${t('All time')}</h3>
        ${[
          ['Runs', num(s.runs)], ['Furthest night', num(s.bestNight)], ['Nights finished', num(s.nights)], ['Moths sent home', num(s.moths)],
          ['Folds made', num(s.folds)], ['Most moths in one fold', num(s.bestFold)], ['Longest thread', num(s.bestStreak)],
          ['Perfect landings', num(s.perfects)], ['Shadows folded away', num(s.shadowsCleared)], ['Time played', h ? t('{h} h {m} min', { h, m }) : t('{m} min', { m })],
        ].map(([a, b]) => `<div class="tally"><span>${t(a)}</span><b>${b}</b></div>`).join('')}`,
    });
  }

  /* ---------- settings ---------- */

  settings(back) {
    const { game } = this;
    const s = game.meta.settings;
    const sw = (key, label, hint) => `<div class="row"><div id="l-${key}">${t(label)}<small>${t(hint)}</small></div><button class="switch" role="switch" aria-labelledby="l-${key}" aria-checked="${s[key]}" data-switch="${key}"></button></div>`;
    this.show('settings', {
      title: t('Settings'),
      close: back,
      body: `<div class="row"><div>${t('Language')}</div><div class="langs">${[['en', 'English'], ['ar', 'العربية']].map(([id, name]) => `<button lang="${id}" data-lang="${id}" aria-pressed="${game.lang === id}">${name}</button>`).join('')}</div></div>
        <div class="row"><div id="l-music">${t('Music')}</div><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-vol="music" aria-labelledby="l-music"></div>
        <div class="row"><div id="l-sfx">${t('Sound effects')}</div><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-vol="sfx" aria-labelledby="l-sfx"></div>
        ${sw('marks', 'Landing marks', 'Show where each sleeper will land')}
        ${sw('fast', 'Quick folds', 'Shorter fold animation')}
        ${sw('calm', 'Less motion', 'No shaking, fewer sparks')}
        <div class="p-foot" style="padding:18px 0 4px">
          <button class="patch day" data-install>${t('Add to Home Screen')}</button>
          <button class="patch day" data-move>${t('Move my progress')}</button>
          <button class="patch day" data-how>${t('How to play')}</button>
          <button class="plain" data-reset style="color:var(--coral)">${t('Erase all progress')}</button>
        </div>`,
    });
    this.el.querySelectorAll('[data-vol]').forEach((r) => {
      r.oninput = () => { s[r.dataset.vol] = Number(r.value); game.applySettings(); };
      r.onchange = () => { game.save(); game.sound.play('drop', 3); };
    });
    this.on('[data-switch]', (b) => {
      const k = b.dataset.switch;
      s[k] = !s[k];
      b.setAttribute('aria-checked', s[k]);
      game.applySettings();
      game.save();
    });
    const again = () => this.settings(back);
    this.on('[data-lang]', (b) => { game.setLanguage(b.dataset.lang); again(); });
    this.on('[data-install]', () => this.install(again));
    this.on('[data-move]', () => this.move(again));
    this.on('[data-how]', () => this.how(again));
    this.on('[data-reset]', () => {
      this.confirm(t('Erase everything?'), t('Scores, moths, badges, cloths and any run in progress will be gone. This cannot be undone.'), t('Erase it all'), () => game.eraseAll(), again);
      $('[data-no]', this.el).textContent = t('Keep my progress');
    });
  }

  install(back) {
    this.show('install', {
      title: t('Add to Home Screen'),
      close: back,
      body: `<ol class="steps">
        <li>${t('Open this page in Safari.')}</li>
        <li>${t('Tap the Share button.')}</li>
        <li>${t('Choose “Add to Home Screen”, then “Add”.')}</li>
        <li>${t('Start Mothfold from its icon. It opens full screen and works without a connection.')}</li>
      </ol>
      <p class="nudge">${t('The icon keeps its own progress, separate from Safari. Use “Move my progress” to carry yours across.')}</p>`,
    });
  }

  move(back) {
    const { game } = this;
    this.show('move', {
      title: t('Move my progress'),
      close: back,
      body: `<p class="lede">${t('Copy your code here, then paste it into Mothfold on the other side.')}</p>
        <textarea dir="auto" aria-label="${t('Progress code')}" placeholder="${t('Paste a code here to load it')}"></textarea>
        <p class="muted" data-msg>${t('A run in progress does not move. Everything else does.')}</p>`,
      foot: `<div class="pair"><button class="patch day" data-copy>${t('Copy my code')}</button><button class="patch" data-load>${t('Load this code')}</button></div>`,
    });
    const box = $('textarea', this.el);
    const msg = $('[data-msg]', this.el);
    this.on('[data-copy]', async () => {
      const code = exportCode(game.meta);
      box.value = code;
      try { await navigator.clipboard.writeText(code); msg.textContent = t('Copied. Now paste it on the other side.'); } catch { box.focus(); box.select(); msg.textContent = t('Press and hold the code above to copy it.'); }
    });
    this.on('[data-load]', () => {
      try {
        const m = importCode(box.value);
        game.replaceMeta(m);
        msg.textContent = t('Loaded. Your moths have arrived.');
      } catch { msg.textContent = t('That code is not complete. Copy the whole code and try again.'); }
    });
  }
}

