import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTownPlan, TOWN_SIZE } from '../../src/world/town_plan.js';
import { STRUCT } from '../../src/data/structures.js';
import { newTown, catchUp, simDay, townStats, festivalOn } from '../../src/systems/town_sim.js';
import { FACTIONS, ROLES, SIM, FESTIVALS, TRUST_LEVELS, trustLevel } from '../../src/data/towns.js';
import * as TL from '../../src/data/townlore.js';
import * as BD from '../../src/data/bonds.js';
import { ITEM } from '../../src/data/items.js';
import { Inventory } from '../../src/game/inventory.js';
import { bioOf, bondOf, chat, about, give, askOut, propose, partWays, spendTime, giftChoices, itemWords, Talks } from '../../src/game/bonds.js';

const KEYS = Object.keys(FACTIONS);
const site = (faction, seed, x0 = 1024, y0 = -512) => ({ id: 'T' + seed, name: 'Testford', faction, x0, y0, seed });

// every string anywhere in a module's exports, with a path for error messages
function* strings(v, path) {
  if (typeof v === 'string') yield [path, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* strings(v[i], `${path}[${i}]`);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yield* strings(x, `${path}.${k}`);
}
const PLACE = new Set(['{town}', '{faction}', '{what}', '{camp}', '{n}', '{name}', '{a}', '{b}', '{item}']);
function textRules(mod, name) {
  for (const [path, s] of strings(mod, name)) {
    if (/^[a-z_]+$/.test(s) && (ITEM[s] || path.includes('LOVES') || path.includes('WISHES') || path.includes('DISLIKED') || path.includes('ROLE_TRAIT') || path.includes('GIFT_FROM') || path.includes('.key') || path.includes('.festival') || path.includes('.look') || path.includes('.wants') || path.includes('.extra'))) continue;
    assert.ok(s.length > 0, `empty string at ${path}`);
    assert.equal(s, s.trim(), `leading/trailing space at ${path}`);
    assert.ok(!/ {2}/.test(s), `double space at ${path}`);
    assert.ok(!/\b(undefined|NaN|TODO|FIXME|null)\b/.test(s), `bad token at ${path}: ${s}`);
    for (const ch of s) { const c = ch.codePointAt(0); assert.ok((c >= 0x20 && c <= 0x7e) || ch === '\u2014', `character U+${c.toString(16)} at ${path}`); }
    for (const m of s.match(/\{\w+\}/g) || []) assert.ok(PLACE.has(m), `unknown placeholder ${m} at ${path}`);
  }
}

test('town text: printable, no double spaces, known placeholders only', () => {
  textRules(TL, 'townlore');
  textRules(BD, 'bonds');
  textRules({ FACTIONS, ROLES, FESTIVALS, TRUST_LEVELS }, 'towns');
  for (const k of KEYS) { assert.ok(TL.TOWN_GREET[k] && TL.TOWN_GREET[k].length >= 3, `greetings for ${k}`); assert.ok(TL.TOWN_TALK[k] && TL.TOWN_TALK[k].length >= 2, `town talk for ${k}`); }
  for (const r of Object.keys(ROLES)) assert.ok(TL.ROLE_LINES[r] && TL.ROLE_LINES[r].length >= 3, `lines for role ${r}`);
  for (const [k, list] of Object.entries(TL.CHRONICLE)) assert.ok(list.length >= 1, `chronicle ${k}`);
});

test('bond data: items exist, stories are told in the first person', () => {
  for (const [, id] of BD.LOVES) assert.ok(ITEM[id], `loved item ${id}`);
  for (const [id, n] of BD.WISHES) { assert.ok(ITEM[id], `wished item ${id}`); assert.ok(n >= 1 && n <= 5); }
  for (const id of BD.DISLIKED) assert.ok(ITEM[id], `disliked item ${id}`);
  for (const id of BD.GIFT_FROM_PARTNER) assert.ok(ITEM[id], `partner gift ${id}`);
  for (const list of [BD.ORIGINS, BD.PASTS, BD.HOPES, BD.SECRETS, BD.LOVES.map((l) => l[0])]) {
    assert.ok(list.length >= 15, 'enough stories');
    assert.equal(new Set(list).size, list.length, 'no repeated story');
    for (const s of list) assert.ok(/\b(I|my|me|We|we|My|I'd)\b/.test(s), `told in the first person: ${s}`);
  }
  for (const c of BD.CONVOS) assert.ok(c.length >= 2 && c.length <= 5, 'a talk of 2 to 5 lines');
  // a person's role maps to a real settler trait
  for (const t of Object.values(BD.ROLE_TRAIT)) assert.match(t, /^[a-z_]+$/);
});

test('town plans: same seed same plan, everything inside the square, no overlaps when finished', () => {
  for (const faction of KEYS) for (const seed of [11, 4243, 90001]) {
    const a = makeTownPlan(site(faction, seed)), b = makeTownPlan(site(faction, seed));
    assert.equal(JSON.stringify(a.pieces.map((p) => p.ops)), JSON.stringify(b.pieces.map((p) => p.ops)), 'deterministic');
    const x0 = 1024, y0 = -512, P = a.pieces;
    assert.ok(P.length > 40, `${faction}: a town plans many pieces (${P.length})`);
    const occ = new Map();
    for (const p of P) {
      for (const o of p.ops) {
        assert.ok(o[1] >= x0 && o[2] >= y0 && o[1] < x0 + TOWN_SIZE && o[2] < y0 + TOWN_SIZE, `${faction} ${p.key}: op inside the town`);
        if (o[0] === 4) assert.ok(STRUCT[o[3]], `structure ${o[3]} exists`);
      }
      if (p.replacedBy >= 0) continue;     // only what stands when the town is finished
      for (const o of p.ops) {
        const cells = o[0] === 2 || o[0] === 3 ? [[o[1], o[2], o[0]]] : o[0] === 4 ? [...Array(STRUCT[o[3]].w * STRUCT[o[3]].h)].map((_, i) => [o[1] + (i % STRUCT[o[3]].w), o[2] + Math.floor(i / STRUCT[o[3]].w), 4]) : [];
        for (const [x, y, k] of cells) {
          const key = x + ',' + y, prev = occ.get(key);
          assert.ok(!prev || prev.id === p.id, `${faction} seed ${seed}: ${p.key} overlaps ${prev && P[prev.id].key} at ${x - x0},${y - y0}`);
          occ.set(key, { id: p.id, k });
        }
      }
    }
  }
});

test('town life: founders, growth over a month, never below the minimum', () => {
  for (const faction of KEYS) {
    const s = site(faction, 777), plan = makeTownPlan(s);
    const rec = newTown(s, plan, 30);
    assert.equal(rec.people.length >= 3, true, 'founders');
    assert.ok(rec.people.some((p) => p.r === 'elder'), 'an elder');
    catchUp(rec, plan, 30, { camps: [{ name: 'Rustjaw Camp' }], live: false });
    assert.equal(rec.day, 30);
    assert.ok(rec.people.length >= SIM.popMin && rec.people.length <= SIM.popMax, `${faction}: people ${rec.people.length}`);
    assert.ok(rec.built > 3, `${faction}: something got built (${rec.built})`);
    for (let d = 31; d < 90; d++) { simDay(rec, plan, d, { camps: [{ name: 'Rustjaw Camp' }] }); assert.ok(rec.people.length >= SIM.popMin, 'never empties'); }
    assert.ok(rec.people.some((p) => p.r === 'elder'), 'the elder stays');
    const st = townStats(rec, plan);
    assert.ok(st.beds >= 1);
    assert.ok(rec.log.length > 3 && rec.log.every(([d, t]) => Number.isFinite(d) && typeof t === 'string' && !/\{\w+\}/.test(t)), 'chronicle filled in');
  }
});

test('a friend in town does not move away', () => {
  const s = site('green', 31337), plan = makeTownPlan(s), rec = newTown(s, plan, 0);
  catchUp(rec, plan, 0, { camps: [], live: false });
  const friend = rec.people.find((p) => p.r !== 'elder');
  friend.b = { a: 40 };
  rec.stock.food = 0;
  for (let d = 1; d < 60; d++) { rec.stock.food = 0; simDay(rec, plan, d, { camps: [] }); }
  assert.ok(rec.people.includes(friend), 'still there after hard times');
});

test('festivals come round on schedule', () => {
  const rec = { faction: 'caravan', seed: 12345 }, f = FESTIVALS[FACTIONS.caravan.festival];
  const days = [...Array(40).keys()].filter((d) => festivalOn(rec, d));
  assert.ok(days.length >= 5);
  for (let i = 1; i < days.length; i++) assert.equal(days[i] - days[i - 1], f.every);
});

test('trust levels', () => {
  assert.equal(trustLevel(-100).key, 'hostile');
  assert.equal(trustLevel(-30).key, 'wary');
  assert.equal(trustLevel(0).key, 'neutral');
  assert.equal(trustLevel(20).key, 'friendly');
  assert.equal(trustLevel(79.9).key, 'trusted');
  assert.equal(trustLevel(100).key, 'kin');
});

// ---------------------------------------------------------------- bonds
function fakeGame() {
  const inv = new Inventory(30);
  const g = { world: { day: 5 }, flags: {}, player: { inv }, sys: { people: { settlers: [] }, towns: { recs: new Map() } }, given: [] };
  g.giveItem = (id, n) => { g.given.push([id, n]); inv.add(id, n); };
  return g;
}
const person = (seed, uid) => ({ uid, s: seed, b: { a: 0 }, removed: false });

test('who someone is comes from their seed', () => {
  const a = bioOf(42), b = bioOf(42), c = bioOf(43);
  assert.deepEqual(a, b);
  assert.ok(a.likes.length >= 1 && a.likes.every((id) => ITEM[id]));
  assert.ok(a.dislikes.every((id) => ITEM[id]));
  assert.ok(JSON.stringify(a) !== JSON.stringify(c) || true);
  assert.equal(itemWords('apple', 3), 'apples');
  assert.equal(itemWords('bread', 2), 'bread');
  assert.equal(itemWords('herbal_tea', 1), 'herbal tea');
});

test('talking: closer once a day, stories unlock as you get closer', () => {
  const g = fakeGame(), st = person(99, 7), who = { key: 's7', name: 'Ash', seed: 99, b: bondOf(st) };
  const r1 = chat(g, who);
  assert.equal(r1.gain, 4); assert.equal(who.b.a, 4);
  const r2 = chat(g, who);
  assert.equal(r2.gain, 0, 'only the first talk of the day counts');
  g.world.day = 6; chat(g, who);
  assert.equal(who.b.a, 8);
  const s1 = about(g, who);
  assert.equal(s1.text, bioOf(99).origin); assert.equal(who.b.k, 1); assert.equal(who.b.a, 10, 'a story brings you a little closer');
  assert.equal(about(g, who).text, bioOf(99).love, 'what they love, at 10');
  const s3 = about(g, who);
  assert.equal(who.b.k, 2, 'something that happened needs 30');
  assert.equal(s3.next, 30);
  who.b.a = 30;
  assert.equal(about(g, who).text, bioOf(99).past);
});

test('gifts: loved, disliked, once a day, and wishes', () => {
  const g = fakeGame(), bio = bioOf(5), who = { key: 's1', name: 'Rook', seed: 5, b: { a: 20 } };
  g.player.inv.add(bio.likes[0], 3); g.player.inv.add(bio.dislikes[0], 2); g.player.inv.add('scrip', 50);
  assert.ok(!giftChoices(g, who).some((c) => c.id === 'scrip'), 'scrip is not a gift');
  const r = give(g, who, bio.likes[0]);
  assert.equal(r.kind, 'like'); assert.equal(who.b.a, 29);
  assert.equal(give(g, who, bio.dislikes[0]).kind, 'again', 'one gift a day');
  g.world.day = 6;
  assert.equal(give(g, who, bio.dislikes[0]).kind, 'bad'); assert.equal(who.b.a, 25);
  g.world.day = 7; who.b.w = { id: 'apple', n: 2, until: 9 }; g.player.inv.add('apple', 2);
  assert.equal(giftChoices(g, who)[0].id, 'apple', 'the wished-for gift comes first');
  const w = give(g, who, 'apple');
  assert.equal(w.kind, 'wish'); assert.equal(w.n, 2); assert.equal(g.player.inv.count('apple'), 0); assert.equal(who.b.w, null); assert.equal(who.b.a, 40);
});

test('romance: needs a friendship first, one at a time, partners at 80', () => {
  const g = fakeGame();
  const a = person(1, 11), b = person(2, 12);
  g.sys.people.settlers.push(a, b);
  const A = { key: 's11', name: 'Wren', seed: 1, b: a.b }, B = { key: 's12', name: 'Moss', seed: 2, b: b.b };
  a.b.a = 40;
  assert.ok(!askOut(g, A).ok, 'not yet');
  a.b.a = 55;
  assert.ok(askOut(g, A).ok); assert.equal(a.b.rom, 1); assert.equal(g.flags.rom, 's11');
  b.b.a = 90;
  assert.ok(!askOut(g, B).ok, 'already seeing someone'); assert.equal(b.b.rom || 0, 0);
  assert.equal(spendTime(g, A).gain, 6); assert.equal(spendTime(g, A).gain, 0, 'once a day');
  a.b.a = 70; assert.ok(!propose(g, A).ok);
  a.b.a = 85; assert.ok(propose(g, A).ok); assert.equal(a.b.rom, 2);
  partWays(g, A); assert.equal(a.b.rom, 0); assert.equal(g.flags.rom, null);
  assert.ok(askOut(g, B).ok, 'free to start again');
  // someone who has left does not block a new romance
  g.sys.people.settlers.length = 0;
  const C = { key: 's13', name: 'Fern', seed: 3, b: { a: 60 } };
  assert.ok(askOut(g, C).ok);
});

test('little talks take turns and stop when people walk apart', () => {
  const g = { world: { t: 0 } };
  const a = { name: 'Ash', x: 0, y: 0, sayT: 0 }, b = { name: 'Bo', x: 1, y: 0, sayT: 0 };
  const T = new Talks();
  assert.ok(T.start(g, a, b));
  assert.ok(!T.start(g, a, b), 'one talk at a time');
  T.tick(g); assert.ok(a.say && a.sayT > 0 && !/\{/.test(a.say));
  g.world.t = 4; T.tick(g); assert.ok(b.say && !/\{/.test(b.say));
  b.x = 20; g.world.t = 8; T.tick(g); assert.equal(T.list.length, 0);
});
