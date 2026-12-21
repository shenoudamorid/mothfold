// Every word a player can see must exist in Arabic, with the same blanks to fill in.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AR } from '../js/core/ar.js';
import { count, isArabic, local, localList, setLang, t } from '../js/core/i18n.js';
import * as C from '../js/core/content.js';
import { STEPS } from '../js/tutorial.js';
import { makeRng } from '../js/core/rng.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const code = ['js/game.js', 'js/main.js', 'js/ui/panels.js', 'js/ui/share.js'].map(read).join('\n');
const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

test('every string passed to t() has Arabic', () => {
  const used = new Set();
  for (const [call] of code.matchAll(/\bt\((?:'[^']*'|[^()'`]*\? '[^']*' : '[^']*')/g)) for (const [, s] of call.matchAll(/'([^']*)'/g)) used.add(s);
  for (const [, s] of read('index.html').matchAll(/data-(?:t|label)="([^"]+)"/g)) used.add(s);
  for (const [, a, b] of code.matchAll(/sw\('\w+', '([^']+)', '([^']+)'\)/g)) { used.add(a); used.add(b); }
  for (const s of STEPS) for (const k of ['text', 'good', 'retry']) if (s[k]) used.add(s[k]);
  for (const [, s] of code.slice(code.indexOf("['Runs'")).split('].map')[0].matchAll(/\['([A-Z][^']+)'/g)) used.add(s);
  assert.ok(used.size > 120, `only found ${used.size}`);
  for (const s of used) {
    if (!/[A-Za-z]{2}/.test(s) && s !== '{x}!') continue;
    assert.ok(AR.ui[s], `no Arabic for: ${s}`);
    assert.equal(blanks(AR.ui[s]), blanks(s), `blanks differ: ${s}`);
  }
});

test('every named thing has Arabic', () => {
  for (const [table, list] of [['species', C.SPECIES], ['keepsakes', C.KEEPSAKES], ['badges', C.ACHIEVEMENTS], ['cloths', C.CLOTHS]]) {
    for (const x of list) assert.ok(AR.names[table][x.id]?.[0] && (table === 'cloths' && !x.needs ? true : AR.names[table][x.id][1]), `${table} ${x.id}`);
    assert.equal(Object.keys(AR.names[table]).length, list.length);
    assert.equal(new Set(Object.values(AR.names[table]).map((r) => r[0])).size, list.length, `duplicate names in ${table}`);
  }
  for (const n of Object.keys(C.NIGHT_NOTES)) assert.ok(AR.names.notes[n]);
  for (const o of Object.keys(C.OMENS)) assert.ok(AR.names.omens[o]);
  assert.equal(AR.lists.story.length, C.STORY.length);
  assert.equal(AR.lists.tips.length, C.TIPS.length);
  assert.equal(AR.lists.skyA.length, C.SKY_A.length);
  assert.equal(AR.lists.skyB.length, C.SKY_B.length);
});

test('no English is left inside the Arabic text', () => {
  const walk = (v) => (typeof v === 'string' ? [v] : typeof v === 'object' ? Object.values(v).flatMap(walk) : []);
  for (const s of walk(AR)) assert.ok(!/[A-Za-z]{2,}/.test(s.replace(/\{\w+\}/g, '')), s);
});

test('Arabic counts use the right form', () => {
  setLang('ar');
  assert.ok(isArabic());
  assert.deepEqual([0, 1, 2, 3, 10, 11, 25, 100, 103].map((n) => count(n, 'moth')), ['لا فراشات', 'فراشة واحدة', 'فراشتان', '3 فراشات', '10 فراشات', '11 فراشة', '25 فراشة', '100 فراشة', '103 فراشات']);
  assert.equal(t('Night {n}', { n: 3 }), 'الليلة 3');
  assert.equal(local('species', C.SPECIES[0]).name, 'وشاح الرماد');
  assert.equal(localList('tips', C.TIPS), AR.lists.tips);
  assert.ok(!/[A-Za-z]|undefined/.test(C.skyName(makeRng(5))));
  setLang('en');
  assert.equal(count(1, 'moth'), '1 moth');
  assert.equal(t('Night {n}', { n: 3 }), 'Night 3');
});
