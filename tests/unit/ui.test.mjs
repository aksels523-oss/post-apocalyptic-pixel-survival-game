import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Pixelify Sans maps its fi and fl ligatures to an "A": "first" showed as "Arst", "campfire" as "campAre".
test('ligatures stay off for every element', () => {
  const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
  const rule = css.match(/^\*\s*\{([^}]*)\}/m);
  assert.ok(rule, 'a universal * { } rule');
  assert.match(rule[1], /font-variant-ligatures:\s*none/);
});

// Galmuri is drawn on whole pixels for one size per cut (Galmuri11 12px, Galmuri14 15px, Galmuri9 10px): any
// other size blurs on 1x screens. Pixelify Sans is kept for the logo and the paused tag, at whole multiples of its
// 11-pixel grid. Its C is an O with a one-pixel notch, so small text in it read "Olick" for "Click".
test('text uses only the sizes its font is drawn for', () => {
  const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8')
    .replace(/#notes-page[^{]*\{[^}]*\}/g, '');   // the notes page uses the system font on purpose
  const ok = new Set(['10px', '12px', '15px', '33px', '44px', '66px']);
  const bad = [...css.matchAll(/font-size:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => !ok.has(v));
  assert.deepEqual(bad, []);
  const src = [...css.matchAll(/letter-spacing:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => !/^\d+px$/.test(v));
  assert.deepEqual(src, [], 'letter-spacing in whole pixels, or glyphs land between pixels');
});

test('no inline font sizes in the UI code', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('../../src/', import.meta.url).pathname;
  const hits = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js') && /fontSize\s*:|font-size\s*:/.test(readFileSync(p, 'utf8'))) hits.push(p); } };
  walk(root);
  assert.deepEqual(hits, [], 'set font sizes in style.css, where the test above checks them');
});
