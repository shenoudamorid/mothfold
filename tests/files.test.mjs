// The offline copy only works if every file the game loads is on the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const sw = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
const listed = [...sw.match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));

test('every listed file exists', () => {
  for (const f of listed) if (f !== './') assert.ok(fs.existsSync(path.join(root, f)), f);
});
test('every script, style and font is listed', () => {
  for (const f of [...walk('js'), ...walk('css'), ...walk('fonts')]) if (!f.endsWith('.txt')) assert.ok(listed.includes(f), `${f} is missing from service-worker.js`);
});
test('manifest icons exist and all paths are relative', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  for (const i of m.icons) { assert.ok(fs.existsSync(path.join(root, i.src))); assert.ok(!i.src.startsWith('/')); }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const [, u] of html.matchAll(/(?:href|src)="([^"]+)"/g)) { assert.ok(!u.startsWith('/') && !u.startsWith('http'), u); assert.ok(fs.existsSync(path.join(root, u)), u); }
});
