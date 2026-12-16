import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../src/data/lore.js';
import { BIOMES } from '../../src/data/biomes.js';

const {
  NOTES, NOTE, RADIO, SETTLER_NAMES, SETTLER_TRAITS, SETTLER_LINES, TRADER_NAME, TRADER_LINES,
  TIPS, DOG_NAMES, INTRO, ENDING, DEATH_LINES, SLEEP_LINES, PLACE_WORDS,
} = L;

const WHERE = ['any', 'ruin', 'terminal', 'camp', 'meadow', 'city', 'suburbs', 'forest_dead', 'wasteland', 'canyons', 'pines', 'tundra'];
const KINDS = ['lore', 'distress', 'weather', 'raid', 'trader', 'tip', 'music', 'station'];
const EFFECT_KEYS = ['work', 'farm', 'haul', 'cook', 'gather', 'combat', 'hunger', 'sleep', 'mood'];
const PLACEHOLDERS = { distress: ['{dir}'], weather: ['{weather}', '{when}'], trader: ['{days}'] };
// Keys the controls actually use (single-letter tokens in tips must be one of these).
const KEYS = new Set(['W', 'A', 'S', 'D', 'E', 'B', 'R', 'X', 'Z', 'G', 'T', 'J', 'M', 'N', 'I']);
// Pixelify Sans latin subset: ASCII, Latin-1 and common punctuation only (no music notes/emoji).
const EXTRA_CHARS = new Set(['—', '–', '…', '‘', '’', '“', '”', '•']);

const words = (s) => s.trim().split(/\s+/).length;
const isList = (a) => Array.isArray(a) && a.length > 0;

// Every string anywhere in the exports, with a path for error messages.
function* strings(v, path) {
  if (typeof v === 'string') yield [path, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* strings(v[i], `${path}[${i}]`);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yield* strings(x, `${path}.${k}`);
}
function* everything() { for (const [k, v] of Object.entries(L)) yield* strings(v, k); }

const unique = (list, what) => {
  const seen = new Set();
  for (const x of list) { assert.ok(!seen.has(x), `duplicate ${what}: ${x}`); seen.add(x); }
};

test('no undefined values, placeholders text or bad characters anywhere', () => {
  for (const [k, v] of Object.entries(L)) assert.notEqual(v, undefined, `export ${k} is undefined`);
  for (const [path, s] of everything()) {
    assert.ok(s.length > 0, `empty string at ${path}`);
    assert.equal(s, s.trim(), `leading/trailing space at ${path}`);
    assert.ok(!/ {2}/.test(s), `double space at ${path}`);
    assert.ok(!/\b(undefined|NaN|TODO|FIXME|TBD|XXX)\b|\[object|null\b/.test(s), `bad token at ${path}: ${s}`);
    for (const ch of s) {
      const c = ch.codePointAt(0);
      const ok = (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRA_CHARS.has(ch);
      assert.ok(ok, `character U+${c.toString(16).toUpperCase()} not in the game font at ${path}`);
    }
  }
});

test('notes: fields, ids, lengths, where, story order', () => {
  assert.ok(NOTES.length >= 30 && NOTES.length <= 40, `expected ~32 notes, got ${NOTES.length}`);
  unique(NOTES.map((n) => n.id), 'note id');
  unique(NOTES.map((n) => n.title), 'note title');
  for (const n of NOTES) {
    for (const f of ['id', 'title', 'text', 'where']) assert.equal(typeof n[f], 'string', `note ${n.id} .${f}`);
    assert.ok(Number.isInteger(n.order), `note ${n.id} order`);
    assert.ok(/^[a-z0-9_]+$/.test(n.id), `note id style: ${n.id}`);
    assert.ok(n.title.length <= 40, `note title too long: ${n.title}`);
    const w = words(n.text);
    assert.ok(w >= 40 && w <= 120, `note ${n.id} has ${w} words (40-120)`);
    assert.ok(WHERE.includes(n.where), `note ${n.id} bad where: ${n.where}`);
    assert.ok(!/[{}]/.test(n.text + n.title), `note ${n.id} has a placeholder`);
    assert.equal(NOTE[n.id], n, `NOTE lookup ${n.id}`);
  }
  const orders = NOTES.map((n) => n.order).sort((a, b) => a - b);
  assert.deepEqual(orders, NOTES.map((_, i) => i + 1), 'orders must be 1..N contiguous');
});

test('note biome keys exist in the biome registry, and every biome has a note', () => {
  const keys = new Set(BIOMES.map((b) => b.key));
  for (const w of WHERE.slice(4)) assert.ok(keys.has(w), `where '${w}' is not a biome`);
  for (const k of keys) assert.ok(NOTES.some((n) => n.where === k), `no note for biome ${k}`);
  for (const w of ['any', 'ruin', 'terminal', 'camp']) assert.ok(NOTES.some((n) => n.where === w), `no note for ${w}`);
  assert.ok(NOTES.slice(0, 3).some((n) => n.where === 'any'), 'the first notes should be findable anywhere');
});

test('the title pays off: Melimos runs through the story', () => {
  const mentions = NOTES.filter((n) => /Melimos/i.test(n.text));
  assert.ok(mentions.length >= 8, `only ${mentions.length} notes mention Melimos`);
  const last = [...NOTES].sort((a, b) => a.order - b.order).at(-1);
  assert.ok(/Melimos/i.test(last.text), 'the final note should explain Melimos');
  assert.ok(ENDING.some((s) => /MELIMOS/i.test(s)), 'the ending should name Melimos');
});

test('radio: ids, kinds, minDay, lengths, placeholders only where allowed', () => {
  assert.ok(RADIO.length >= 40 && RADIO.length <= 60, `expected ~45 broadcasts, got ${RADIO.length}`);
  unique(RADIO.map((r) => r.id), 'radio id');
  for (const k of KINDS) assert.ok(RADIO.filter((r) => r.kind === k).length >= 3, `need 3+ ${k} broadcasts`);
  for (const r of RADIO) {
    assert.ok(KINDS.includes(r.kind), `radio ${r.id} bad kind ${r.kind}`);
    assert.equal(typeof r.text, 'string');
    assert.ok(r.text.length <= 200, `radio ${r.id} too long (${r.text.length})`);
    for (const k of Object.keys(r)) assert.ok(['id', 'kind', 'text', 'minDay'].includes(k), `radio ${r.id} unknown field ${k}`);
    if ('minDay' in r) assert.ok(Number.isInteger(r.minDay) && r.minDay >= 0, `radio ${r.id} minDay`);
    const allowed = PLACEHOLDERS[r.kind] || [];
    const found = r.text.match(/\{[^}]*\}/g) || [];
    for (const p of found) assert.ok(allowed.includes(p), `radio ${r.id} (${r.kind}) uses ${p}`);
    assert.equal(r.text.replace(/\{(dir|weather|when|days)\}/g, '').search(/[{}]/), -1, `radio ${r.id} stray brace`);
    if (r.kind === 'weather' || r.kind === 'trader') for (const p of allowed) assert.ok(r.text.includes(p), `radio ${r.id} must use ${p}`);
    if (r.kind === 'distress' && r.text.includes('{dir}')) assert.ok(r.text.includes('the {dir}'), `radio ${r.id}: write "to the {dir}"`);
    assert.ok(!/^\{/.test(r.text), `radio ${r.id} starts with a placeholder`);
  }
});

test('settler names, dog names and trader name', () => {
  assert.ok(SETTLER_NAMES.length >= 70, `only ${SETTLER_NAMES.length} settler names`);
  assert.ok(DOG_NAMES.length >= 40, `only ${DOG_NAMES.length} dog names`);
  unique(SETTLER_NAMES, 'settler name');
  unique(DOG_NAMES, 'dog name');
  for (const n of [...SETTLER_NAMES, ...DOG_NAMES]) assert.ok(/^[A-Z][a-z]{1,11}$/.test(n), `odd name: ${n}`);
  assert.equal(typeof TRADER_NAME, 'string');
  assert.ok(TRADER_NAME.length > 0 && TRADER_NAME.length <= 24);
});

test('settler traits: allowed effect keys, sane values, a pro and a con each', () => {
  assert.ok(SETTLER_TRAITS.length >= 12 && SETTLER_TRAITS.length <= 18);
  unique(SETTLER_TRAITS.map((t) => t.key), 'trait key');
  unique(SETTLER_TRAITS.map((t) => t.name), 'trait name');
  for (const t of SETTLER_TRAITS) {
    for (const f of ['key', 'name', 'desc']) assert.equal(typeof t[f], 'string', `trait ${t.key} .${f}`);
    assert.ok(t.desc.length <= 60, `trait ${t.key} desc too long`);
    assert.ok(t.effect && typeof t.effect === 'object' && Object.keys(t.effect).length > 0, `trait ${t.key} effect`);
    let pro = 0, con = 0;
    for (const [k, v] of Object.entries(t.effect)) {
      assert.ok(EFFECT_KEYS.includes(k), `trait ${t.key} unknown effect key ${k}`);
      assert.ok(Number.isFinite(v), `trait ${t.key}.${k} not a number`);
      if (k === 'mood') {
        assert.ok(Number.isInteger(v) && v !== 0 && Math.abs(v) <= 2, `trait ${t.key} mood ${v}`);
        if (v > 0) pro++; else con++;
      } else {
        assert.ok(v >= 0.6 && v <= 1.5 && v !== 1, `trait ${t.key}.${k} multiplier ${v}`);
        const good = (k === 'hunger' || k === 'sleep') ? v < 1 : v > 1;
        if (good) pro++; else con++;
      }
    }
    assert.ok(pro > 0 && con > 0, `trait ${t.key} needs a pro and a con`);
  }
});

test('settler and trader barks', () => {
  for (const k of ['greet', 'join', 'idle', 'hungry', 'tired', 'happy', 'scared']) {
    assert.ok(isList(SETTLER_LINES[k]) && SETTLER_LINES[k].length >= 4, `SETTLER_LINES.${k}`);
    unique(SETTLER_LINES[k], `settler ${k} line`);
    for (const s of SETTLER_LINES[k]) assert.ok(s.length <= 60, `settler ${k} line too long: ${s}`);
  }
  for (const k of ['greet', 'buy', 'sell', 'bye', 'poor', 'rumor']) {
    assert.ok(isList(TRADER_LINES[k]) && TRADER_LINES[k].length >= 4, `TRADER_LINES.${k}`);
    unique(TRADER_LINES[k], `trader ${k} line`);
    for (const s of TRADER_LINES[k]) assert.ok(s.length <= 90, `trader ${k} line too long: ${s}`);
  }
  assert.ok(TRADER_LINES.rumor.length >= 8, 'want plenty of rumours');
});

test('tips are short, unique and only mention real controls', () => {
  assert.ok(TIPS.length >= 36 && TIPS.length <= 50, `expected ~40 tips, got ${TIPS.length}`);
  unique(TIPS, 'tip');
  for (const t of TIPS) {
    assert.ok(t.length <= 100, `tip too long: ${t}`);
    for (const m of t.matchAll(/\b([A-Z])\b/g)) assert.ok(KEYS.has(m[1]), `tip mentions unknown key ${m[1]}: ${t}`);
    assert.ok(!/\b(F\d+|Alt|Enter|Q|F|C|V|Y|K|L|H|P|O|U)\b key/.test(t), `tip mentions an unused key: ${t}`);
  }
  const all = TIPS.join(' ');
  for (const k of ['WASD', 'Shift', 'Space', 'Ctrl', 'Tab', 'Esc', '`']) assert.ok(all.includes(k), `tips never mention ${k}`);
});

test('story beats and flavour lists', () => {
  assert.ok(INTRO.length >= 4 && INTRO.length <= 6, 'INTRO 4-6 lines');
  assert.ok(ENDING.length >= 4 && ENDING.length <= 6, 'ENDING 4-6 lines');
  assert.equal(DEATH_LINES.length, 8);
  assert.equal(SLEEP_LINES.length, 8);
  for (const s of [...INTRO, ...ENDING, ...DEATH_LINES]) assert.ok(s.length <= 110, `line too long: ${s}`);
  for (const s of SLEEP_LINES) assert.ok(s.length <= 70, `dream too long: ${s}`);
  for (const list of [INTRO, ENDING, DEATH_LINES, SLEEP_LINES]) unique(list, 'line');
});

test('place words build tidy names', () => {
  for (const k of ['prefix', 'suffix', 'standalone']) {
    assert.ok(isList(PLACE_WORDS[k]) && PLACE_WORDS[k].length >= 20, `PLACE_WORDS.${k}`);
    unique(PLACE_WORDS[k], `place ${k}`);
  }
  for (const p of PLACE_WORDS.prefix) assert.ok(/^[A-Z][a-z]+$/.test(p), `prefix ${p}`);
  for (const s of PLACE_WORDS.suffix) assert.ok(/^[a-z]+$/.test(s), `suffix ${s}`);
  for (const s of PLACE_WORDS.standalone) assert.ok(/^[A-Z]/.test(s) && s.length <= 24, `standalone ${s}`);
  // No prefix+suffix pair should double a letter run of 3 (e.g. 'Bell' + 'land').
  for (const p of PLACE_WORDS.prefix) for (const s of PLACE_WORDS.suffix) assert.ok(!/(.)\1\1/i.test(p + s), `ugly name ${p + s}`);
});
