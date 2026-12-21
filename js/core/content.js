// All the words, names and unlock tables live here, away from the logic. Arabic is in ar.js.

import { AR } from './ar.js';
import { isArabic } from './i18n.js';

/** The six kinds of sleeper. `shape` drives the silhouette, so colour is never the only cue. */
export const KINDS = [
  { id: 'ember', name: 'Ember', color: '#ff7a5c', deep: '#a52a2f', light: '#ffd0b8', shape: 'flame' },
  { id: 'rain', name: 'Rain', color: '#58b9ff', deep: '#1c5fae', light: '#d3efff', shape: 'cloud' },
  { id: 'honey', name: 'Honey', color: '#ffd24a', deep: '#a86a00', light: '#fff3bd', shape: 'star' },
  { id: 'fern', name: 'Fern', color: '#5fdc9f', deep: '#11785a', light: '#d5ffe4', shape: 'ears' },
  { id: 'dusk', name: 'Dusk', color: '#c48bff', deep: '#6231a8', light: '#efdcff', shape: 'drop' },
  { id: 'milk', name: 'Milk', color: '#f3efff', deep: '#7f79a8', light: '#ffffff', shape: 'square' },
];

/** wing: which of the wing families the moth is drawn with. */
export const SPECIES = [
  { id: 'ember-plain', kind: 0, name: 'Cinder Tippet', wing: 'round', how: 'Wake two Ember sleepers.' },
  { id: 'ember-fine', kind: 0, name: 'Struck Match', wing: 'hawk', how: 'Wake Ember with a perfect landing.' },
  { id: 'ember-grand', kind: 0, name: 'Hearthback', wing: 'emperor', how: 'Wake Ember in a fold of three or more moths.' },
  { id: 'ember-late', kind: 0, name: 'Fever Lantern', wing: 'luna', how: 'Wake Ember on a thread of five folds or more.' },
  { id: 'rain-plain', kind: 1, name: 'Puddle Skipper', wing: 'round', how: 'Wake two Rain sleepers.' },
  { id: 'rain-fine', kind: 1, name: 'Plumb Line', wing: 'hawk', how: 'Wake Rain with a perfect landing.' },
  { id: 'rain-grand', kind: 1, name: 'Gutter Choir', wing: 'emperor', how: 'Wake Rain in a fold of three or more moths.' },
  { id: 'rain-late', kind: 1, name: 'Monsoon Bride', wing: 'luna', how: 'Wake Rain on a thread of five folds or more.' },
  { id: 'honey-plain', kind: 2, name: 'Buttered Crumb', wing: 'round', how: 'Wake two Honey sleepers.' },
  { id: 'honey-fine', kind: 2, name: 'Halfpenny Sun', wing: 'hawk', how: 'Wake Honey with a perfect landing.' },
  { id: 'honey-grand', kind: 2, name: 'Wax Cathedral', wing: 'emperor', how: 'Wake Honey in a fold of three or more moths.' },
  { id: 'honey-late', kind: 2, name: 'Last Lamp', wing: 'luna', how: 'Wake Honey on a thread of five folds or more.' },
  { id: 'fern-plain', kind: 3, name: 'Common Nettlewing', wing: 'round', how: 'Wake two Fern sleepers.' },
  { id: 'fern-fine', kind: 3, name: 'Dewpoint', wing: 'hawk', how: 'Wake Fern with a perfect landing.' },
  { id: 'fern-grand', kind: 3, name: 'Orchard Ghost', wing: 'emperor', how: 'Wake Fern in a fold of three or more moths.' },
  { id: 'fern-late', kind: 3, name: 'Mossmother', wing: 'luna', how: 'Wake Fern on a thread of five folds or more.' },
  { id: 'dusk-plain', kind: 4, name: 'Violet Hem', wing: 'round', how: 'Wake two Dusk sleepers.' },
  { id: 'dusk-fine', kind: 4, name: 'Quarter to Six', wing: 'hawk', how: 'Wake Dusk with a perfect landing.' },
  { id: 'dusk-grand', kind: 4, name: 'Velvet Usher', wing: 'emperor', how: 'Wake Dusk in a fold of three or more moths.' },
  { id: 'dusk-late', kind: 4, name: 'Long Goodbye', wing: 'luna', how: 'Wake Dusk on a thread of five folds or more.' },
  { id: 'milk-plain', kind: 5, name: 'Saucer Moth', wing: 'round', how: 'Wake two Milk sleepers.' },
  { id: 'milk-fine', kind: 5, name: 'Eggshell', wing: 'hawk', how: 'Wake Milk with a perfect landing.' },
  { id: 'milk-grand', kind: 5, name: 'Winter Laundry', wing: 'emperor', how: 'Wake Milk in a fold of three or more moths.' },
  { id: 'milk-late', kind: 5, name: 'Bone China', wing: 'luna', how: 'Wake Milk on a thread of five folds or more.' },
  { id: 'soot', kind: 'soot', name: 'Soot Sister', wing: 'round', how: 'Fold two shadows together.' },
  { id: 'wish', kind: 'wish', name: 'Granted', wing: 'luna', how: 'Wake a sleeper with a wishlight.' },
  { id: 'paw', kind: 'paw', name: 'Tuck’s Toebean', wing: 'round', how: 'Wake two sleepers from the same paw print.' },
  { id: 'walker', kind: 'walker', name: 'Hallway Rambler', wing: 'hawk', how: 'Wake a sleepwalker.' },
  { id: 'nick', kind: 'nick', name: 'Nick of Time', wing: 'emperor', how: 'Wake a restless sleeper on its last breath.' },
  { id: 'beam', kind: 'beam', name: 'Silver Commuter', wing: 'hawk', how: 'Wake a moth inside a moonbeam.' },
  { id: 'clear', kind: 'clear', name: 'Nothing-at-All', wing: 'luna', how: 'Empty the whole sky.' },
  { id: 'great', kind: 'great', name: 'The Great Eiderdown', wing: 'emperor', how: 'Wake the Great Sleeper.' },
];
export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const SPECIAL_COLORS = {
  soot: { color: '#8f8ab8', deep: '#2b2750', light: '#d8d4f2' },
  wish: { color: '#ffe9a6', deep: '#c98a1c', light: '#ffffff' },
  paw: { color: '#ff9fb6', deep: '#8c2f55', light: '#ffe3ea' },
  walker: { color: '#7fe0d9', deep: '#1c6a78', light: '#e0fffb' },
  nick: { color: '#ff8b3d', deep: '#7a1f4a', light: '#ffe0a8' },
  beam: { color: '#cfe3ff', deep: '#5a74b8', light: '#ffffff' },
  clear: { color: '#a9b7ff', deep: '#3b3f94', light: '#f4f0ff' },
  great: { color: '#ffb27a', deep: '#8a2d66', light: '#fff0c9' },
};

/** Keepsakes: one is chosen each morning and lasts for the rest of the run. */
export const KEEPSAKES = [
  { id: 'hem', name: 'Extra Hem', max: 3, text: 'The sky holds 3 more.' },
  { id: 'hands', name: 'Soft Hands', max: 2, text: 'Sleepers wake from a wider miss.' },
  { id: 'wax', name: 'Beeswax Thread', max: 2, text: 'The first miss in every fold leaves no shadow.' },
  { id: 'border', name: 'Wide Border', max: 1, text: 'Misses near the edge of the cloth leave nothing.' },
  { id: 'half', name: 'Half Moon', max: 2, text: 'Every night starts with 2 moths already home.' },
  { id: 'dew', name: 'Morning Dew', max: 1, text: 'Wake 2 or more in a fold and one fewer sleeper arrives.' },
  { id: 'second', name: 'Second Thought', max: 2, text: 'One more unfold every night.' },
  { id: 'star', name: 'Stargazer', max: 1, text: 'Perfect landings score three times as much.' },
  { id: 'bone', name: 'Bone Folder', max: 1, text: 'A perfect landing also wipes away the nearest shadow.', needs: 'pinsharp' },
  { id: 'thimble', name: 'Silver Thimble', max: 1, text: 'An empty fold only halves your thread.', needs: 'thread10' },
  { id: 'flame', name: 'Twin Flame', max: 1, text: 'Wake 3 or more in a fold and one extra sleeper wakes too.', needs: 'four' },
  { id: 'treats', name: 'Cat Treats', max: 1, text: 'Tuck visits more often. His moths score double.', needs: 'catperson' },
  { id: 'wishbone', name: 'Wishbone', max: 1, text: 'Wishlights fall more often and last longer.', needs: 'night5' },
  { id: 'broom', name: 'Good Broom', max: 1, text: 'Shadows folded together also light the moon.', needs: 'sweeper' },
];
export const KEEPSAKE_BY_ID = Object.fromEntries(KEEPSAKES.map((k) => [k.id, k]));

/** test(meta, run) runs after every fold and every night. */
export const ACHIEVEMENTS = [
  { id: 'first', name: 'First light', text: 'Wake your first moth.', test: (m) => m.stats.moths >= 1 },
  { id: 'two', name: 'Two at once', text: 'Wake 2 moths in one fold.', test: (m) => m.stats.bestFold >= 2 },
  { id: 'four', name: 'Four-poster', text: 'Wake 4 moths in one fold.', test: (m) => m.stats.bestFold >= 4 },
  { id: 'six', name: 'Half a dozen', text: 'Wake 6 moths in one fold.', test: (m) => m.stats.bestFold >= 6 },
  { id: 'pinsharp', name: 'Pin-sharp', text: 'Land 8 perfects in one run.', test: (m, r) => !!r && r.perfects >= 8 },
  { id: 'thread10', name: 'Unbroken thread', text: 'Wake a moth 10 folds in a row.', test: (m) => m.stats.bestStreak >= 10 },
  { id: 'pinned', name: 'Hold still', text: 'Pin 3 sleepers under one crease.', test: (m) => m.stats.bestPin >= 3 },
  { id: 'clearsky', name: 'Clear sky', text: 'Empty the whole sky.', test: (m) => m.stats.clears >= 1 },
  { id: 'lastgasp', name: 'One last crease', text: 'Save a sky that was already full.', test: (m) => m.stats.saves >= 1 },
  { id: 'catperson', name: 'Cat person', text: 'Wake 4 of Tuck’s paw-print sleepers.', test: (m) => m.stats.pawMoths >= 2 },
  { id: 'sweeper', name: 'Sweeper', text: 'Fold away 40 shadows.', test: (m) => m.stats.shadowsCleared >= 40 },
  { id: 'night5', name: 'Up past midnight', text: 'Reach night 5.', test: (m) => m.stats.bestNight >= 5 },
  { id: 'great', name: 'Good morning, sir', text: 'Wake the Great Sleeper.', test: (m) => (m.album.great || 0) >= 1 },
  { id: 'night8', name: 'Small hours', text: 'Reach night 8.', test: (m) => m.stats.bestNight >= 8 },
  { id: 'night12', name: 'Insomniac', text: 'Reach night 12.', test: (m) => m.stats.bestNight >= 12 },
  { id: 'half', name: 'Half the cabinet', text: 'Discover 16 kinds of moth.', test: (m) => Object.keys(m.album).length >= 16 },
  { id: 'all', name: 'The whole cabinet', text: 'Discover all 32 kinds of moth.', test: (m) => Object.keys(m.album).length >= SPECIES.length },
  { id: 'fivehundred', name: 'Moonkeeper', text: 'Send 500 moths home.', test: (m) => m.stats.moths >= 500 },
];

/** Cloths are cosmetic: the front of the night, its daytime lining and its thread. */
export const CLOTHS = [
  { id: 'cotton', name: 'Navy cotton', front: ['#1b2256', '#141842'], weave: '#2b3478', thread: '#ffcf70', day: ['#7cc8ee', '#ffdca6'], needs: null },
  { id: 'velvet', name: 'Plum velvet', front: ['#43174d', '#2a0f38'], weave: '#5f2a6b', thread: '#ffb3c7', day: ['#ffc7b0', '#fff0c4'], needs: { text: 'Discover 8 moths', test: (m) => Object.keys(m.album).length >= 8 } },
  { id: 'aurora', name: 'Aurora silk', front: ['#0c4149', '#10243f'], weave: '#1a6464', thread: '#b6ffd8', day: ['#c9f5dc', '#fff6d0'], needs: { text: 'Reach night 5', test: (m) => m.stats.bestNight >= 5 } },
  { id: 'storm', name: 'Storm wool', front: ['#33405a', '#222a3e'], weave: '#4a5a79', thread: '#ffe27a', day: ['#b9c9dc', '#f5efe0'], needs: { text: 'Wake moths 10 folds in a row', test: (m) => m.stats.bestStreak >= 10 } },
  { id: 'quilt', name: 'Midnight quilt', front: ['#2a1f63', '#1a1546'], weave: '#4634a0', thread: '#7fe3ff', day: ['#ffd3e2', '#d5e8ff'], quilt: true, needs: { text: 'Discover 20 moths', test: (m) => Object.keys(m.album).length >= 20 } },
  { id: 'gala', name: 'Gala night', front: ['#1d1622', '#100b18'], weave: '#5a4524', thread: '#ffd873', day: ['#ffe39a', '#fff8dc'], quilt: true, needs: { text: 'Discover all 32 moths', test: (m) => Object.keys(m.album).length >= SPECIES.length } },
];
export const CLOTH_BY_ID = Object.fromEntries(CLOTHS.map((c) => [c.id, c]));

/** One line is revealed each morning, across all runs. */
export const STORY = [
  'Nobody noticed the moon was gone until the moths started bumping into things.',
  'Someone had folded it away, the neighbours said. Someone tidy.',
  'The night was left out on the line, unhemmed, with everything still asleep in it.',
  'Moths are made in two halves, you see. The dark had come between them.',
  'You only meant to straighten one corner.',
  'The first moth flew straight up, as if it had an appointment.',
  'Tuck the cat says he had nothing to do with it. There is moonlight on his whiskers.',
  'The baker has started opening at the right hour again. He thinks it was his own idea.',
  'A shadow is only a place where something landed and nobody was home.',
  'A letter came. “Please return the night when you have finished with it.” No signature.',
  'The Great Sleeper turned over once, and three towns dreamed about the sea.',
  'You can hear a good crease now, a moment before you make it.',
  'An owl has offered you a job. You have said you will think about it.',
  'The moon, what there is of it, has begun to hum.',
  'Tuck has confessed. He was cold, and it was round, and it was right there.',
  'He gave it back. It is slightly chewed.',
  'The night is hemmed now, all the way round. You check the stitches anyway.',
  'You always leave one corner loose, for whoever comes next.',
];

/** Shown once, on the first night each thing appears. */
export const NIGHT_NOTES = {
  2: { title: 'Things wander in', text: 'From tonight the sky has a mind of its own. Watch for paw prints, wishlights and weather.' },
  3: { title: 'Sleepwalkers', text: 'They take a step after every fold. The dotted trail shows where they are headed.' },
  4: { title: 'Moth-holes', text: 'Daylight shows through. A sleeper that lands on a hole leaves no shadow.' },
  5: { title: 'The Great Sleeper', text: 'Land three matching sleepers on it to wake it. It changes colour each time.' },
  6: { title: 'Restless sleepers', text: 'They count down with every fold. Wake them before zero or they burst into shadows.' },
};

export const OMENS = {
  cat: { title: 'Tuck was here', text: 'Five sleepers, one paw print.' },
  wish: { title: 'A wishlight', text: 'It wakes any sleeper. It fades soon.' },
  wind: { title: 'A draught', text: 'Everything slides with the wind.' },
  eclipse: { title: 'Lights out', text: 'No landing marks for your next fold.' },
  beam: { title: 'A moonbeam', text: 'Moths woken in the light score double.' },
  owl: { title: 'The owl', text: 'It carried some shadows away.' },
};

const SKY_A = ['Crooked', 'Patient', 'Borrowed', 'Lesser', 'Sleepless', 'Upside-down', 'Second', 'Polite', 'Runaway', 'Unfinished', 'Quiet', 'Left-handed', 'Forgetful', 'Tall', 'Hungry', 'Paper', 'Reluctant', 'Northern', 'Unpaid', 'Barefoot'];
const SKY_B = ['Kettle', 'Heron', 'Umbrella', 'Teaspoon', 'Ladder', 'Violin', 'Goose', 'Postman', 'Chimney', 'Bicycle', 'Whale', 'Armchair', 'Lighthouse', 'Mitten', 'Fishmonger', 'Trombone', 'Staircase', 'Hedgehog', 'Aunt', 'Teapot'];
/** The same run gives the same figure in either language. */
export function skyName(rng) {
  const a = rng.int(SKY_A.length);
  const b = rng.int(SKY_B.length);
  if (!isArabic()) return `The ${SKY_A[a]} ${SKY_B[b]}`;
  const [noun, feminine] = AR.lists.skyB[b];
  return `${noun} ${AR.lists.skyA[a][feminine]}`;
}
export { SKY_A, SKY_B };

export const TIPS = [
  'Every pair has exactly one perfect crease. Two pairs sometimes share it.',
  'Run the crease through a sleeper to pin it in place.',
  'Small flaps carry fewer sleepers, so they spill fewer shadows.',
  'Shadows never spread. Fold two together and both are gone.',
  'A miss that lands off the cloth leaves nothing behind.',
  'The sparks show where the next sleepers will arrive.',
  'Use two fingers to hold both ends of the crease.',
  'A longer thread multiplies every moth you wake.',
];
