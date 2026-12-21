// The conductor: takes creases from the fingers, asks the rules what happens,
// lets the view and the sound play it back, and keeps the save up to date.

import { PAGE_W, PAGE_H, applyFold, capacity, chooseKeepsake, endRun, load, newRun, planFold, threadBonus } from './core/rules.js';
import { ACHIEVEMENTS, CLOTHS, KEEPSAKES, NIGHT_NOTES, OMENS, SPECIES, SPECIES_BY_ID } from './core/content.js';
import { bisector, creaseFromPoints } from './core/geometry.js';
import { count, local, pickLang, setLang, t } from './core/i18n.js';
import {
  addScore, bestScore, clearRun, dayKey, freshMeta, loadMeta, loadRun, saveMeta, saveRun,
} from './core/storage.js';
import { View } from './view/view.js';
import { Sound, buzz } from './audio.js';
import { CreaseInput } from './input.js';
import { Panels, mothCanvas } from './ui/panels.js';
import { icon } from './ui/icons.js';
import { Tutorial } from './tutorial.js';

const $ = (s) => document.querySelector(s);
const num = (n) => Math.round(n).toLocaleString('en');

export class Game {
  constructor() {
    this.meta = loadMeta();
    this.sound = new Sound();
    this.view = new View($('#stage'));
    this.view.sound = (n, a) => this.sound.play(n, a);
    this.view.onHome = () => { this.shownHome = Math.min(this.run ? this.run.goal : 0, (this.shownHome || 0) + 1); this.view.home = this.shownHome; this.sound.play('home'); this.moonText(); };
    this.panels = new Panels(this);
    this.run = null;
    this.undo = null;
    this.tutorial = null;
    this.mode = 'home';
    this.panelOpen = false;
    this.locked = false;
    this.last = 0;
    this.idle = 0;
    this.shownScore = 0;
    this.toasts = [];
    this.fresh = []; // moths first met in this run
    this.earned = []; // badges and cloths earned in this run
    this.input = new CreaseInput($('#stage'), {
      start: () => this.dragStart(),
      move: (...p) => this.dragMove(...p),
      end: (commit) => this.dragEnd(commit),
    });
    this.clothsOpen = this.openCloths();
    this.applySettings();
    this.localize();
    this.view.setCloth(this.meta.cloth);
    this.bind();
  }

  /** Put every fixed word on the page into the current language. */
  localize() {
    this.lang = pickLang(this.meta.settings.lang);
    setLang(this.lang);
    const html = document.documentElement;
    html.lang = this.lang;
    html.dir = this.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('Mothfold');
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
    document.querySelectorAll('[data-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.label)); });
  }

  setLanguage(id) {
    this.meta.settings.lang = id;
    this.localize();
    this.save();
    if (this.mode === 'home') { this.menu(); this.fitHome(); } else if (this.run) this.refresh();
  }

  bind() {
    $('#btnLang').onclick = () => { this.sound.play('tap'); this.setLanguage(this.lang === 'ar' ? 'en' : 'ar'); };
    $('#btnPause').onclick = () => { this.sound.play('tap'); this.pause(); };
    $('#btnUndo').onclick = () => this.unfold();
    $('#btnKeep').onclick = () => { if (!this.canAct()) return; this.sound.play('tap'); this.panels.keepsakes(() => this.panels.hide()); };
    $('#bubbleSkip').onclick = () => { this.sound.play('tap'); this.finishTutorial(); };

    const wake = () => { this.sound.unlock(); this.sound.startMusic(); };
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click']) window.addEventListener(ev, wake, { passive: true });
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      this.input.reset();
      this.sound.sleep(document.hidden);
      if (document.hidden) {
        this.save();
        if (this.mode === 'play' && !this.panelOpen && !this.tutorial && !this.locked) this.pause();
      } else { this.last = 0; this.kick(); }
    });
    window.addEventListener('pagehide', () => this.save());
    // Buttons are the only thing that should scroll or select inside a panel.
    document.addEventListener('touchmove', (e) => { if (!e.target.closest('.p-body, input')) e.preventDefault(); }, { passive: false });
  }

  /* ---------- the loop ---------- */

  kick() {
    if (this.raf) return;
    this.raf = requestAnimationFrame((now) => this.frame(now));
  }

  frame(now) {
    this.raf = 0;
    if (document.hidden) return; // stops completely in the background
    const idle = !this.view.lively && !this.input.active;
    // Nothing is moving but breathing sleepers: half the frame rate is plenty.
    if (idle && now - this.last < 31 && this.last) { this.kick(); return; }
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016;
    this.last = now;
    const frozen = this.panelOpen && this.panels.open === 'pause';
    if (!frozen) {
      this.view.update(dt);
      this.view.draw();
    }
    this.tick(dt);
    this.kick();
  }

  tick(dt) {
    if (this.mode !== 'play' || !this.run) return;
    const playing = !this.panelOpen && !this.rotated;
    if (playing) this.meta.stats.seconds += dt;
    if (!this.tutorial && this.shownScore !== this.run.score) {
      const d = this.run.score - this.shownScore;
      this.shownScore = Math.abs(d) < 1 ? this.run.score : this.shownScore + d * Math.min(1, dt * 9);
      $('#hudScore').textContent = num(this.shownScore);
    }
    if (this.run.mode === 'candle' && playing && this.run.phase === 'play' && !this.locked) {
      const before = Math.ceil(this.run.timeLeft);
      this.run.timeLeft = Math.max(0, this.run.timeLeft - dt);
      const left = Math.ceil(this.run.timeLeft);
      if (left !== before) { this.nightText(); if (left <= 10 && left > 0) this.sound.play('tick'); }
      if (this.run.timeLeft <= 0) this.burnOut();
    }
    // Stuck early on? A matching pair opens its eyes for a moment.
    if (playing && this.canAct() && !this.input.active && !this.tutorial && this.run.night <= 3) {
      this.idle += dt;
      if (this.idle > 14) { this.idle = 4; this.peek(); }
    } else this.idle = 0;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const px = (v) => { this.probe.style.height = `var(${v})`; return this.probe.getBoundingClientRect().height; };
    if (!this.probe) {
      this.probe = document.createElement('div');
      this.probe.style.cssText = 'position:absolute;visibility:hidden;width:0;pointer-events:none';
      document.body.append(this.probe);
    }
    const safe = { top: px('--top'), bottom: px('--bottom') };
    this.rotated = w > h && h < 480;
    $('#rotate').hidden = !this.rotated;
    if (this.rotated) { this.input.reset(); return; }
    this.view.resize(w, h, safe, { top: 86, bottom: this.tutorial ? 116 : 74 });
    // News goes between the moon and the cloth. On short screens it covers the score instead of the sleepers.
    const gap = this.view.oy - 70;
    $('#banner').style.top = this.panelOpen ? '' : `${gap > safe.top + 74 ? gap : safe.top + 6}px`;
    this.fitHome();
  }

  fitHome() {
    if (this.mode !== 'home' || $('#home').hidden) return;
    const a = $('#home header').getBoundingClientRect().bottom;
    const b = $('#homeMenu').getBoundingClientRect().top;
    this.view.homeTop = a + 12;
    this.view.homeRoom = Math.max(60, b - a - 26);
  }

  /* ---------- screens ---------- */

  boot() {
    this.resize();
    this.goHome(true);
    this.kick();
  }

  goHome(first) {
    if (this.tutorial) { this.tutorial.stop(); this.tutorial = null; $('.hud-foot').hidden = false; }
    this.save();
    this.panels.hide();
    this.mode = 'home';
    this.run = null;
    this.locked = false;
    this.input.reset();
    $('#app').classList.remove('morning');
    $('#hud').hidden = true;
    $('#bubble').hidden = true;
    $('#home').hidden = false;
    this.sound.intensity = 0;
    this.sound.danger = false;
    this.view.showHome(this.meta.lastMoth);
    this.menu();
    this.fitHome();
    if (!first) this.kick();
  }

  menu() {
    const saved = loadRun();
    const candle = this.meta.stats.bestNight >= 4;
    const today = bestScore(this.meta, 'daily', dayKey());
    const modeName = { daily: t('Tonight’s sky'), candle: t('Candlelight') };
    const where = saved && t(modeName[saved.st.mode] ? '{mode}, night {n}, {p} points' : 'Night {n}, {p} points', { mode: modeName[saved.st.mode], n: saved.st.night, p: num(saved.st.score) });
    $('#btnLang').textContent = this.lang === 'ar' ? 'English' : 'العربية';
    $('#btnLang').lang = this.lang === 'ar' ? 'en' : 'ar';
    const el = $('#homeMenu');
    el.innerHTML = `
      ${saved ? `<button class="patch" data-a="continue"><span>${t('Continue')}<small>${where}</small></span></button>` : ''}
      <button class="patch ${saved ? 'day' : ''}" data-a="new"><span>${t('New game')}</span></button>
      <div class="pair">
        <button class="patch day" data-a="daily"><span>${t('Tonight’s sky')}<small>${today ? t('Best {n}', { n: num(today) }) : t('New every day')}</small></span></button>
        <button class="patch day" data-a="candle" ${candle ? '' : 'disabled'}><span>${t('Candlelight')}<small>${candle ? t('Race the flame') : t('Reach night 4')}</small></span></button>
      </div>
      <nav class="shelf" aria-label="${t('Collections and settings')}">
        <button data-a="moths">${icon('moths')}${t('Moths')}</button>
        <button data-a="badges">${icon('badges')}${t('Badges')}</button>
        <button data-a="cloths">${icon('cloths')}${t('Cloths')}</button>
        <button data-a="records">${icon('records')}${t('Records')}</button>
        <button data-a="settings">${icon('settings')}${t('Settings')}</button>
      </nav>`;
    const back = () => { this.panels.hide(); this.menu(); };
    const act = {
      continue: () => this.resumeSaved(),
      new: () => this.ask(saved, () => this.begin('long')),
      daily: () => this.ask(saved, () => this.begin('daily')),
      candle: () => this.ask(saved, () => this.begin('candle')),
      moths: () => this.panels.cabinet(back),
      badges: () => this.panels.badges(back),
      cloths: () => this.panels.cloths(back),
      records: () => this.panels.records(back),
      settings: () => this.panels.settings(back),
    };
    el.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { this.sound.unlock(); this.sound.play('tap'); act[b.dataset.a](); }; });
  }

  ask(saved, go) {
    if (!saved) { go(); return; }
    this.panels.confirm(t('Start a new game?'), t('Your saved run, night {n} with {p} points, will be lost.', { n: saved.st.night, p: num(saved.st.score) }), t('Start new'), () => { this.panels.hide(); go(); }, () => { this.panels.hide(); });
  }

  begin(mode) {
    if (!this.meta.introDone) {
      this.panels.intro(() => { this.meta.introDone = true; this.save(); this.startTutorial(); });
      return;
    }
    const opts = { mode };
    if (mode === 'daily') opts.seed = `mothfold-${dayKey()}`; // the same sky for everyone, all day
    else opts.unlocked = KEEPSAKES.filter((k) => !k.needs || this.meta.badges[k.needs]).map((k) => k.id);
    const st = newRun(opts);
    st.day = dayKey();
    this.meta.stats.runs += 1;
    this.meta.stats.bestNight = Math.max(1, this.meta.stats.bestNight);
    this.fresh = [];
    this.earned = [];
    this.enter(st, null);
    this.save();
    this.saveGame();
  }

  resumeSaved() {
    const saved = loadRun();
    if (!saved) { this.menu(); return; }
    this.fresh = [];
    this.earned = [];
    this.enter(saved.st, saved.undo);
    if (saved.st.phase === 'morning') this.dawn(null, true);
  }

  enter(st, undo) {
    this.mode = 'play';
    this.run = st;
    this.undo = undo;
    this.locked = false;
    this.panels.hide();
    $('#home').hidden = true;
    $('#hud').hidden = false;
    $('#bubble').hidden = true;
    $('#app').classList.remove('morning');
    this.shownScore = st.score;
    this.view.showRun(st);
    this.sound.play('lift');
    this.refresh();
    $('#hudScore').textContent = num(st.score);
    this.resize();
  }

  restart() {
    const { mode } = this.run;
    clearRun();
    this.panels.hide();
    this.begin(mode === 'tutorial' ? 'long' : mode);
  }

  again() {
    const { mode } = this.run;
    this.panels.hide();
    this.begin(mode);
  }

  pause() {
    if (this.mode !== 'play' || this.panelOpen) return;
    if (this.tutorial) { this.goHome(); return; }
    if (this.locked) return;
    this.input.reset();
    this.saveGame();
    this.panels.pause();
  }

  resume() { this.panels.hide(); this.last = 0; }

  onPanel(open) {
    this.panelOpen = open;
    this.input.enabled = !open;
    $('#banner').classList.toggle('high', open);
    if (open) $('#banner').style.top = '';
    else if (this.view.W) this.resize();
    if (open) this.input.reset();
  }

  /* ---------- tutorial ---------- */

  startTutorial(again) {
    this.panels.hide();
    this.again_ = again;
    this.mode = 'play';
    this.undo = null;
    this.locked = false;
    $('#home').hidden = true;
    $('#hud').hidden = false;
    this.tutorial = new Tutorial(this);
    $('.hud-foot').hidden = true;
    this.shownScore = 0;
    $('#hudScore').textContent = '';
    this.resize();
    this.tutorial.start();
  }

  say(text) {
    $('#bubble').hidden = !text;
    $('#bubbleText').textContent = text || '';
  }

  finishTutorial() {
    if (!this.tutorial) return;
    this.tutorial.stop();
    this.tutorial = null;
    $('.hud-foot').hidden = false;
    this.say('');
    this.run = null;
    this.meta.tutorialDone = true;
    this.save();
    if (this.again_ && loadRun()) this.goHome();
    else this.begin('long');
  }

  /* ---------- folding ---------- */

  canAct() {
    return this.mode === 'play' && this.run && this.run.phase === 'play' && !this.locked && !this.view.busy
      && !this.panelOpen && !(this.tutorial && this.tutorial.waiting);
  }

  dragStart() {
    if (!this.canAct()) return;
    this.dragging = true;
    this.lastCrease = null;
    this.lastCount = 0;
    this.idle = 0;
    this.wakePeek(false);
    this.sound.play('grab');
  }

  dragMove(ax, ay, bx, by, long) {
    if (!this.dragging) { if (this.canAct() && this.input.active) this.dragStart(); else return; }
    if (!long) { this.view.setDrag(null); this.lastCrease = null; this.status(); return; }
    const a = this.view.toPage(ax, ay);
    const b = this.view.toPage(bx, by);
    const c = creaseFromPoints(a.x, a.y, b.x, b.y, PAGE_W, PAGE_H, this.lastCrease);
    this.lastCrease = c;
    if (!c) { this.view.setDrag(null); this.status(); return; }
    const plan = planFold(this.run, c);
    this.view.setDrag(c, plan);
    if (plan.moths.length > this.lastCount) { this.sound.play('align', plan.moths.length); buzz(6); }
    this.lastCount = plan.moths.length;
    this.status(plan);
  }

  dragEnd(commit) {
    const c = this.lastCrease;
    const was = this.dragging;
    this.dragging = false;
    this.lastCrease = null;
    this.view.setDrag(null);
    if (was && commit && c && this.canAct()) this.fold(c);
    else this.status();
  }

  fold(crease) {
    const before = JSON.stringify(this.run);
    const rep = applyFold(this.run, crease);
    if (!rep) {
      this.sound.play('nothing');
      this.status(null, t('That fold would change nothing'));
      return;
    }
    this.locked = true;
    if (!this.tutorial) {
      this.undo = rep.nightDone || rep.over ? null : before;
      this.credit(rep);
      if (rep.over) this.settleScore();
      else this.saveGame();
    }
    this.sound.play('lift');
    this.shownHome = this.view.home;
    this.view.fold(this.run, rep, {
      press: () => {
        this.sound.play('press');
        buzz(rep.n ? [12, 30, 10 + rep.n * 6] : 14);
      },
      open: () => {
        if (rep.n) {
          this.sound.play('moths', rep.n, rep.streak);
          rep.moths.filter((m) => m.perfect).slice(0, 3).forEach((m, i) => this.sound.play('perfect', i));
          if (rep.n >= 2) this.cheer(rep);
        }
        if (rep.shadows.length || rep.smothered.length) this.sound.play('miss');
        if (rep.hush.length) this.sound.play('hush');
      },
      settle: () => {
        this.refresh();
        if (rep.omen) { const o = OMENS[rep.omen.type]; const l = local('omens', { id: rep.omen.type, name: o.title, text: o.text }); this.toast({ title: l.name, text: l.text }); }
        if (rep.burst.length) this.toast({ title: t('It burst'), text: t('A restless sleeper left three shadows.') });
        if (rep.great && !rep.great.done) this.toast({ title: t('The Great Sleeper stirs'), text: rep.great.hp === 1 ? t('One more should do it.') : t('Two more. It has changed colour.') });
        if (rep.clearSky) { this.toast({ title: t('Clear sky'), text: t('200 points, and an extra moth for the moon.') }); this.sound.play('saved'); }
        if (rep.saved) { this.toast({ title: t('Saved it'), text: t('The sky has room again. That only works once a night.') }); this.sound.play('saved'); }
        if (rep.soaked) { this.toast({ title: t('The sky is full'), text: t('One last crease. Get it down to {n}.', { n: capacity(this.run) }) }); this.sound.play('soaked'); }
      },
      done: () => {
        this.locked = false;
        if (this.tutorial) { this.tutorial.after(rep); return; }
        if (rep.nightDone) this.dawn(rep);
        else if (rep.over) this.finish();
      },
    });
    this.status(null, '');
  }

  cheer(rep) {
    const words = { 2: t('Two at once'), 3: t('Three!'), 4: t('Four!'), 5: t('Five!'), 6: t('Half a dozen!') };
    const { view } = this;
    view.pop(words[rep.n] || t('{x}!', { x: count(rep.n, 'moth') }), view.W / 2, view.oy + PAGE_H * view.s * 0.5, '#ffe08a', 0.1, Math.min(46, 24 + rep.n * 5));
  }

  unfold() {
    if (!this.canAct() || !this.undo || this.run.undos < 1 || this.tutorial) return;
    const left = this.run.undos - 1;
    const time = this.run.timeLeft;
    this.run = JSON.parse(this.undo);
    this.run.undos = left;
    this.run.timeLeft = time;
    this.undo = null;
    this.view.st = this.run;
    this.view.home = this.run.home;
    this.view.remember();
    this.view.sync(this.run, { stagger: 0.02 });
    this.sound.play('undo');
    this.refresh();
    this.saveGame();
  }

  burnOut() {
    this.input.reset();
    endRun(this.run);
    this.locked = true;
    this.outOfTime = true;
    this.settleScore();
    this.view.setDrag(null);
    this.view.anim = { type: 'close', t: 0, dur: 1.3, done: () => { this.locked = false; this.finish(); } };
  }

  /** A pair opens its eyes for a moment, as a hint. */
  peek() {
    const { blots } = this.run;
    let best = null;
    for (let i = 0; i < blots.length; i++) for (let j = i + 1; j < blots.length; j++) {
      const [a, b] = [blots[i], blots[j]];
      if (a.k === 'd' || b.k === 'd' || (a.c !== b.c && a.k !== '*' && b.k !== '*')) continue;
      const c = bisector(a, b, PAGE_W, PAGE_H);
      if (!c) continue;
      const p = planFold(this.run, c);
      const v = p.moths.length * 2 - p.shadows - p.smothered;
      if (p.moths.length && (!best || v > best.v)) best = { v, ids: p.moths.flatMap((m) => [m.a.id, m.b.id]) };
    }
    if (best) this.wakePeek(true, new Set(best.ids));
  }

  wakePeek(on, ids) {
    clearTimeout(this.peekTimer);
    for (const e of this.view.ents.values()) e.awake = on && ids.has(e.id);
    if (on) this.peekTimer = setTimeout(() => this.wakePeek(false), 2600);
  }

  /* ---------- nights ---------- */

  dawn(rep, instant) {
    const show = () => {
      $('#app').classList.add('morning');
      this.panels.morning(rep, (id) => this.takeKeepsake(id));
    };
    this.sound.play('night');
    this.sound.danger = false;
    if (instant) { this.view.drop = 1; show(); return; }
    this.locked = true;
    $('#app').classList.add('morning');
    this.view.leave(() => { this.locked = false; show(); });
  }

  takeKeepsake(id) {
    if (!chooseKeepsake(this.run, id)) return;
    this.sound.play('keep');
    const { night } = this.run;
    const s = this.meta.stats;
    s.nights += 1;
    s.bestNight = Math.max(s.bestNight, night);
    this.undo = null;
    this.saveGame();
    this.award();
    const go = () => {
      this.panels.hide();
      $('#app').classList.remove('morning');
      this.view.showRun(this.run);
      this.sound.play('lift');
      this.refresh();
    };
    if (NIGHT_NOTES[night] && !this.meta.notes[night]) {
      this.meta.notes[night] = 1;
      this.save();
      this.panels.note(night, go);
    } else go();
  }

  settleScore() {
    const st = this.run;
    clearRun();
    this.undo = null;
    const before = bestScore(this.meta, st.mode, st.day);
    const best = addScore(this.meta, st.mode, { score: st.score, night: st.night, day: st.day }) && st.score > 0;
    if (st.mode === 'daily') this.meta.stats.dailies = Object.keys(this.meta.scores.daily).length;
    this.result = { best, bestScore: Math.max(before, st.score), before, fresh: this.fresh, earned: this.earned, time: !!this.outOfTime };
    this.outOfTime = false;
    this.award();
    this.save();
  }

  finish() {
    this.sound.danger = false;
    this.sound.intensity = 0;
    this.sound.play('over');
    this.toasts.length = 0; // the panel lists everything that was earned
    $('#banner').replaceChildren();
    this.panels.over(this.result);
  }

  /** One line at the end of a run: the nearest thing worth coming back for. */
  nudge({ best, bestScore: top }) {
    const found = Object.keys(this.meta.album).length;
    const { score } = this.run;
    if (!best && top - score < top * 0.25) return t('Only {n} more points would have beaten your best.', { n: num(top - score + 1) });
    const cloth = CLOTHS.find((c) => c.needs && !c.needs.test(this.meta));
    const moths = { velvet: 8, quilt: 20, gala: SPECIES.length };
    if (cloth && moths[cloth.id] && moths[cloth.id] - found <= 5) {
      const n = moths[cloth.id] - found;
      return t('Discover {x} more to unlock {cloth}.', { x: count(n, 'mothObj'), cloth: local('cloths', cloth).name });
    }
    const missing = SPECIES.filter((s) => !this.meta.album[s.id]);
    if (missing.length) {
      const { how } = local('species', missing[Math.floor(Math.random() * Math.min(5, missing.length))]);
      return t('One you have not met yet: {how}', { how: how.charAt(0).toLowerCase() + how.slice(1) });
    }
    return t('You have met every moth there is. The moon thanks you.');
  }

  /* ---------- progress ---------- */

  credit(rep) {
    const s = this.meta.stats;
    s.folds += 1;
    s.moths += rep.moths.length;
    s.perfects += rep.moths.filter((m) => m.perfect).length;
    s.shadowsCleared += rep.hush.length * 2 + rep.swept.length;
    s.bestFold = Math.max(s.bestFold, rep.n);
    s.bestStreak = Math.max(s.bestStreak, rep.streak);
    s.bestPin = Math.max(s.bestPin, rep.pinned);
    s.pawMoths += rep.moths.filter((m) => m.species === 'paw').length;
    if (rep.clearSky) s.clears += 1;
    if (rep.saved) s.saves += 1;
    const got = rep.moths.map((m) => m.species);
    if (rep.hush.length) got.push(...rep.hush.map(() => 'soot'));
    if (rep.clearSky) got.push('clear');
    for (const id of got) {
      if (!this.meta.album[id]) {
        this.fresh.push(id);
        this.toast({ title: local('species', SPECIES_BY_ID[id]).name, text: t('New moth'), moth: id }, 1100);
      }
      this.meta.album[id] = (this.meta.album[id] || 0) + 1;
      if (id !== 'soot') this.meta.lastMoth = id;
    }
    this.award();
    this.save();
  }

  openCloths() { return new Set(CLOTHS.filter((c) => !c.needs || c.needs.test(this.meta)).map((c) => c.id)); }

  award() {
    const hadCloth = this.clothsOpen;
    for (const a of ACHIEVEMENTS) {
      if (this.meta.badges[a.id] || !a.test(this.meta, this.run)) continue;
      this.meta.badges[a.id] = dayKey();
      const k = KEEPSAKES.find((x) => x.needs === a.id);
      this.earned.push(['badges', a.id]);
      const l = local('badges', a);
      this.toast({ title: l.name, text: k ? t('Badge earned. {x} can now turn up in the morning.', { x: local('keepsakes', k).name }) : t('Badge earned. {x}', { x: l.text }), badge: true }, 1500);
    }
    for (const c of CLOTHS) {
      if (hadCloth.has(c.id) || !c.needs.test(this.meta)) continue;
      hadCloth.add(c.id);
      this.earned.push(['cloths', c.id]);
      this.toast({ title: local('cloths', c).name, text: t('A new cloth. Find it under Cloths.'), badge: true }, 1800);
    }
  }

  /* ---------- words on screen ---------- */

  toast({ title, text, moth, badge }, delay = 0) {
    this.toasts.push({ title, text, moth, badge, at: performance.now() + delay });
    if (!this.toasting) this.nextToast();
  }

  nextToast() {
    if (!this.toasts.length) { this.toasting = false; return; }
    this.toasting = true;
    const news = this.toasts[0];
    const wait = news.at - performance.now();
    // Hold news while a panel is up, so it is not missed behind it.
    if (wait > 0 || this.panelOpen) { setTimeout(() => this.nextToast(), Math.max(120, wait)); return; }
    this.toasts.shift();
    const el = document.createElement('div');
    el.className = 'toast';
    if (news.moth) { el.classList.add('slim'); el.append(mothCanvas(news.moth, 40)); }
    const d = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = news.title;
    const s = document.createElement('span');
    s.textContent = news.text;
    d.append(b, s);
    el.append(d);
    $('#banner').append(el);
    if (news.badge || news.moth) this.sound.play('badge');
    const stay = this.toasts.length > 2 ? 1300 : 2300;
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); this.nextToast(); }, 240); }, stay);
  }

  refresh() {
    const st = this.run;
    if (!st) return;
    this.nightText();
    this.shownHome = this.view.flyers.length ? this.shownHome : st.home;
    this.view.home = Math.min(st.home, this.shownHome ?? st.home);
    this.moonText();
    const canUndo = !!this.undo && st.undos > 0;
    $('#btnUndo').disabled = !canUndo;
    $('#undoCount').textContent = st.undos;
    const kept = Object.values(st.keep).reduce((a, b) => a + b, 0);
    $('#keepCount').textContent = kept;
    $('#keepCount').hidden = !kept;
    const full = load(st) / capacity(st);
    this.sound.danger = full > 0.85 && st.phase === 'play';
    this.sound.intensity = Math.min(1, st.streak / 9 + st.night / 30);
    this.status();
  }

  nightText() {
    const st = this.run;
    const left = Math.ceil(st.timeLeft || 0);
    const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    $('#hudNight').textContent = this.tutorial ? t('Tutorial') : t(st.mode === 'candle' ? 'Night {n}, {time}' : 'Night {n}', { n: st.night, time });
  }

  moonText() {
    if (!this.run) return;
    $('#hudMoon').textContent = this.tutorial ? '' : t('{a} of {b}', { a: Math.min(this.view.home, this.run.goal), b: this.run.goal });
  }

  status(plan, text) {
    const st = this.run;
    if (!st) return;
    const main = $('#statusMain');
    const room = $('#statusRoom');
    const used = load(st);
    const cap = capacity(st);
    room.textContent = t('Sky {a} of {b}', { a: used, b: cap });
    room.parentElement.classList.toggle('tight', used / cap > 0.8);
    if (text !== undefined) { main.textContent = text; return; }
    if (plan) {
      const bad = plan.shadows + plan.smothered;
      if (st.eclipse > 0 || !this.meta.settings.marks) main.textContent = t('Lift to fold');
      else if (!plan.changes) main.textContent = t('Nothing to fold here');
      else {
        const bits = [];
        if (plan.moths.length) bits.push(count(plan.moths.length, 'moth'));
        if (plan.hush.length) bits.push(t('{x} gone', { x: count(plan.hush.length * 2, 'shadowObj') }));
        if (bad) bits.push(count(bad, 'newShadow'));
        main.textContent = bits.join(this.lang === 'ar' ? '، ' : ', ');
      }
      return;
    }
    if (st.soaked) main.textContent = t('One last crease');
    else if (st.streak >= 2) main.textContent = t('Thread of {n}, points ×{m}', { n: st.streak, m: threadBonus(st.streak).toFixed(1) });
    else main.textContent = st.folds < 3 && st.night === 1 ? t('Draw a crease to fold') : '';
  }

  /* ---------- saving and settings ---------- */

  save() {
    saveMeta(this.meta);
    if (this.mode === 'play' && this.run && !this.run.quiet && this.run.phase !== 'over') saveRun(this.run, this.undo);
  }

  saveGame() { if (this.run && !this.run.quiet && this.run.phase !== 'over') saveRun(this.run, this.undo); }

  applySettings() {
    const s = this.meta.settings;
    this.sound.setVolumes(s.music, s.sfx);
    this.view.marks = s.marks;
    this.view.fast = s.fast;
    this.view.reduced = s.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setCloth(id) {
    this.meta.cloth = id;
    this.view.setCloth(id);
    this.save();
  }

  replaceMeta(m) {
    this.meta = m;
    this.clothsOpen = this.openCloths();
    this.applySettings();
    this.localize();
    this.view.setCloth(m.cloth);
    saveMeta(m);
  }

  eraseAll() {
    clearRun();
    this.run = null;
    this.mode = 'home';
    this.replaceMeta(freshMeta());
    this.goHome();
  }
}
