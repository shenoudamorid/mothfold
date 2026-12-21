import { Game } from './game.js';
import { pickLang, setLang, t } from './core/i18n.js';
import { loadMeta } from './core/storage.js';

async function start() {
  const began = performance.now();
  // Choose the language first, so even the loading screen speaks it.
  const lang = pickLang(loadMeta().settings.lang);
  setLang(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelector('#loading p').textContent = t('Laying out the night');
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('700 40px "Bellota"'),
        document.fonts.load('400 17px "Bellota Text"'),
        document.fonts.load('700 17px "Bellota Text"'),
        // Arabic letters come from fonts of their own; the sample text makes the browser fetch them.
        document.fonts.load('700 40px "Marhey"', 'ليل'),
        document.fonts.load('400 17px "Baloo Bhaijaan 2"', 'ليل'),
        document.fonts.load('700 17px "Baloo Bhaijaan 2"', 'ليل'),
      ]),
      new Promise((ok) => { setTimeout(ok, 2500); }),
    ]);
  } catch { /* the fallback font is fine */ }

  const game = new Game();
  if (new URLSearchParams(location.search).has('test')) window.mothfold = game;
  game.boot();

  const wait = Math.max(0, 1100 - (performance.now() - began));
  setTimeout(() => {
    const el = document.getElementById('loading');
    el.classList.add('gone');
    setTimeout(() => el.remove(), 400);
  }, wait);

  // Ask the browser not to clear the save when space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// The offline copy only makes sense when the game is the page itself, not a frame inside another.
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.self === window.top) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js').catch(() => { /* playing online still works */ });
  });
}

start();
