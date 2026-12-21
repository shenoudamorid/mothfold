// The interactive tutorial: five small tables, each teaching one rule by doing it.

import { newRun } from './core/rules.js';
import { t } from './core/i18n.js';

const S = (x, y, c, extra) => ({ k: 's', x, y, r: 20, c, ...extra });
const D = (x, y) => ({ k: 'd', x, y, r: 16 });

export const STEPS = [
  {
    blots: [S(92, 260, 0), S(268, 260, 0)],
    line: [180, 120, 180, 400],
    text: 'Two halves of one moth. Draw a line between them, from top to bottom, then lift your finger.',
    pass: (r) => r.n >= 1,
    good: 'It woke! Moths fly home and refill the moon.',
  },
  {
    blots: [S(86, 190, 1), S(234.4, 156.3, 1), S(112, 372, 2), S(289.7, 331.6, 2)],
    line: [130, 40, 230, 480],
    text: 'One crease can wake more than one. Find the line that works for both pairs. Rings show a match.',
    pass: (r) => r.n >= 2,
    good: 'Two at once is worth far more than one and one.',
    retry: 'That woke some of them. Try for both pairs in one fold.',
  },
  {
    blots: [S(116, 150, 0), S(284, 150, 0), S(290, 350, 1), S(60, 460, 2)],
    line: [200, 60, 200, 460],
    text: 'Fold these two together, and watch the blue one. Nothing is waiting for it on the other side.',
    pass: (r) => r.shadows.length >= 1,
    good: 'It left a shadow. Shadows fill the sky, and a full sky ends the night.',
  },
  {
    blots: [S(96, 170, 3), S(264, 170, 3), S(180, 380, 1)],
    line: [180, 60, 180, 460],
    text: 'Run the crease right through the blue one this time. That pins it, so it stays put.',
    pass: (r) => r.n >= 1 && r.pinned >= 1,
    good: 'Pinned, and no shadow. That trick will save you.',
    retry: 'Close. The crease has to pass through the blue one.',
  },
  {
    blots: [D(110, 130), D(250, 190), D(38, 298), D(178, 358), S(290, 450, 2)],
    line: [210, 90, 60, 440],
    text: 'Two shadows folded together disappear. One crease can clear all four.',
    pass: (r) => r.hush.length >= 1,
    good: 'All clear. You know everything you need.',
  },
];

export class Tutorial {
  constructor(game) {
    this.game = game;
    this.i = 0;
  }

  table() {
    const st = newRun({ seed: 11 });
    st.quiet = true;
    st.mode = 'tutorial';
    st.goal = STEPS.length + 1;
    st.home = this.i;
    st.night = 0;
    st.undos = 0;
    st.next = [];
    st.blots = STEPS[this.i].blots.map((b, i) => ({ ...b, id: 100 * (this.i + 1) + i }));
    return st;
  }

  start() {
    this.i = 0;
    this.lay();
  }

  lay(text) {
    const step = STEPS[this.i];
    const { game } = this;
    game.run = this.table();
    game.view.showRun(game.run, { unfold: !text });
    game.view.hint = step.line;
    game.say(t(text || step.text));
    game.refresh();
  }

  /** Called when a tutorial fold has finished playing. */
  after(rep) {
    const step = STEPS[this.i];
    const { game } = this;
    if (!step.pass(rep)) {
      this.later(900, () => this.lay(step.retry || step.text));
      return;
    }
    game.view.hint = null;
    game.say(t(step.good));
    this.i += 1;
    if (this.i >= STEPS.length) this.later(2300, () => game.finishTutorial());
    else this.later(2500, () => this.lay());
  }

  later(ms, fn) {
    clearTimeout(this.timer);
    this.waiting = true;
    this.timer = setTimeout(() => { this.waiting = false; if (this.game.tutorial === this) fn(); }, ms);
  }

  stop() { clearTimeout(this.timer); this.game.view.hint = null; }
}
