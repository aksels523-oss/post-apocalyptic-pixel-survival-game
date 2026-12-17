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
