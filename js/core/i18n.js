// Two languages. English text is the key; js/core/ar.js holds the Arabic for it.

import { AR } from './ar.js';

let lang = 'en';
export const setLang = (l) => { lang = l === 'ar' ? 'ar' : 'en'; };
export const isArabic = () => lang === 'ar';

/** The saved choice, or the phone's own language. */
export const pickLang = (saved) => saved || ((navigator.languages || [navigator.language || 'en']).slice(0, 1).some((l) => /^ar\b/i.test(l)) ? 'ar' : 'en');

/** t('Night {n}', { n: 3 }) */
export function t(text, vars) {
  const out = lang === 'ar' ? AR.ui[text] ?? text : text;
  return vars ? out.replace(/\{(\w+)\}/g, (_, k) => vars[k]) : out;
}

/** A named thing (moth, keepsake, badge...) in the current language. `table` is a key of AR.names. */
export function local(table, item) {
  const row = lang === 'ar' && AR.names[table][item.id];
  if (!row) return item;
  const [name, text] = row;
  return { ...item, name, ...(text ? { text, how: text } : {}) };
}
export const localList = (table, list) => (lang === 'ar' ? AR.lists[table] : list);

const num = (n) => Math.round(n).toLocaleString('en');
const EN = {
  moth: ['moth', 'moths'], fold: ['fold', 'folds'], time: ['time', 'times'], mothObj: ['moth', 'moths'],
  shadowObj: ['shadow', 'shadows'], newShadow: ['new shadow', 'new shadows'],
};

/** A number with its noun: English has two forms, Arabic has four. */
export function count(n, key) {
  if (lang !== 'ar') return `${num(n)} ${EN[key][n === 1 ? 0 : 1]}`;
  const [none, one, two, few, many] = AR.counts[key];
  if (n === 0) return none;
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return `${num(n)} ${r >= 3 && r <= 10 ? few : many}`;
}
