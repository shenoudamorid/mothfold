// Everything the player owns, kept on the device in localStorage.

const META = 'mothfold.meta';
const RUN = 'mothfold.run';

const freshStats = () => ({
  runs: 0, folds: 0, moths: 0, perfects: 0, shadowsCleared: 0, clears: 0, saves: 0, pawMoths: 0,
  nights: 0, bestNight: 0, bestFold: 0, bestStreak: 0, bestPin: 0, seconds: 0, dailies: 0,
});

export const freshMeta = () => ({
  v: 1,
  settings: { lang: '', music: 0.7, sfx: 0.9, marks: true, fast: false, calm: false },
  stats: freshStats(),
  album: {},
  badges: {},
  scores: { long: [], candle: [], daily: {} },
  cloth: 'cotton',
  story: 0,
  notes: {},
  introDone: false,
  tutorialDone: false,
  lastMoth: null,
});

const memory = {};
let store = null;
try {
  window.localStorage.setItem('mothfold.probe', '1');
  window.localStorage.removeItem('mothfold.probe');
  store = window.localStorage;
} catch { store = null; } // private mode or blocked: play on, without saving

function read(key) {
  try {
    const raw = store ? store.getItem(key) : memory[key];
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function write(key, value) {
  const raw = JSON.stringify(value);
  memory[key] = raw;
  try { if (store) store.setItem(key, raw); return !!store; } catch { return false; }
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Fill in anything missing, so saves from older versions keep working. */
function merge(base, saved) {
  if (!isObj(saved)) return base;
  const out = { ...base, ...saved };
  for (const k of Object.keys(base)) if (isObj(base[k])) out[k] = merge(base[k], saved[k]);
  return out;
}

export const canSave = () => !!store;
export const loadMeta = () => merge(freshMeta(), read(META));
export const saveMeta = (m) => write(META, m);

export function loadRun() {
  const r = read(RUN);
  return r && r.st && r.st.v === 1 && Array.isArray(r.st.blots) && r.st.phase !== 'over' ? r : null;
}
export const saveRun = (st, undo) => write(RUN, { st, undo: undo || null });
export function clearRun() {
  delete memory[RUN];
  try { if (store) store.removeItem(RUN); } catch { /* nothing to clear */ }
}

export function addScore(meta, mode, entry) {
  if (mode === 'daily') {
    const old = meta.scores.daily[entry.day];
    if (!old || entry.score > old.score) meta.scores.daily[entry.day] = entry;
    const days = Object.keys(meta.scores.daily).sort();
    while (days.length > 60) delete meta.scores.daily[days.shift()];
    return !old || entry.score > old.score;
  }
  const list = meta.scores[mode];
  const best = !list.length || entry.score > list[0].score;
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  list.length = Math.min(list.length, 5);
  return best;
}

export const bestScore = (meta, mode, day) => (mode === 'daily'
  ? meta.scores.daily[day]?.score || 0
  : meta.scores[mode][0]?.score || 0);

/** Moving progress between Safari and the Home Screen app: they do not share storage. */
export const exportCode = (meta) => btoa(unescape(encodeURIComponent(JSON.stringify(meta))));
export function importCode(code) {
  const m = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!isObj(m) || m.v !== 1 || !isObj(m.stats) || !isObj(m.album)) throw new Error('not a save');
  return merge(freshMeta(), m);
}

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
