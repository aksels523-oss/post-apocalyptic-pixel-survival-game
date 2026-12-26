// Bonds: how well you know someone, and what that opens up. Shared by your own settlers (people.js)
// and townsfolk (towns.js). A bond is a small saved object on the person: { a: affinity 0..100,
// tk: day of the last talk, gd: day of the last gift, dd: day of the last date, k: how many of
// their stories you have heard, w: a wish { id, n, until }, wd: the day of the last wish,
// rom: 0, 1 dating, 2 partners }. Who they are (their story, what they like) comes from their seed.
//
// `who` is { key, name, seed, b }: key is 's<uid>' for a settler, 't<town>:<id>' for a townsperson.
import { RNG, hash2 } from '../util/rng.js';
import { ITEM } from '../data/items.js';
import {
  BOND_LEVELS, ROMANCE, BIO_STEPS, ORIGINS, LOVES, PASTS, HOPES, SECRETS, WISHES, DISLIKED, CHAT, WISH_LINES, LIKE_HINTS,
  TELL_MORE, TOLD_ALL, GIFT_LINES, ROMANCE_LINES, DATE_LINES, DATE_AGAIN, GIFT_FROM_PARTNER, CONVOS,
} from '../data/bonds.js';

const pick = (a) => a[Math.floor(Math.random() * a.length) % a.length];
const LIKE_POOL = [...new Set([...LOVES.map((l) => l[1]), 'honey', 'bread', 'herbal_tea', 'berry_pie', 'apple', 'flower_pot', 'wind_chime', 'lantern', 'straw_hat', 'cloth', 'canned_food', 'jerky'])].filter((id) => ITEM[id]);
const MASS = /bread|honey|tea|cloth|stew|rope|glass|cotton|jerky|soup|corn|fish|seeds|berries|food/i;

// an item's name inside a sentence: "herbal tea", "3 apples"
export function itemWords(id, n = 1) {
  const it = ITEM[id]; let s = it ? it.name : id;
  s = s.charAt(0).toLowerCase() + s.slice(1);
  if (n > 1 && !MASS.test(s)) s = /o$/.test(s) ? s + 'es' : /s$/.test(s) ? s : s + 's';
  return s;
}

// ---------------------------------------------------------------- who someone is
const BIOS = new Map();
export function bioOf(seed) {
  seed = (seed >>> 0) || 1;
  let bio = BIOS.get(seed);
  if (bio) return bio;
  const r = new RNG(hash2(seed, 0xb10, 7)), one = (a) => a[r.int(0, a.length - 1)];
  const love = one(LOVES);
  let like2 = one(LIKE_POOL);
  for (let k = 0; k < 6 && like2 === love[1]; k++) like2 = one(LIKE_POOL);
  bio = { origin: one(ORIGINS), love: love[0], past: one(PASTS), hope: one(HOPES), secret: one(SECRETS), likes: [love[1], like2].filter((id) => ITEM[id]), dislikes: [one(DISLIKED)] };
  BIOS.set(seed, bio);
  return bio;
}
export function bondOf(holder) {
  if (!holder.b || typeof holder.b !== 'object') holder.b = { a: 0 };
  const b = holder.b;
  if (!Number.isFinite(b.a)) b.a = 0;
  return b;
}
export function addAff(b, n) { b.a = Math.max(0, Math.min(100, Math.round((b.a + n) * 10) / 10)); }
export function bondLevel(b) { let l = BOND_LEVELS[0]; for (const t of BOND_LEVELS) if (b.a >= t.min) l = t; return l; }
export function bondLabel(b) { return bondLevel(b).name + (b.rom === 2 ? ' · partner' : b.rom === 1 ? ' · dating' : ''); }
// the stories you have heard so far: [{ label, text }]
export function storiesKnown(b, seed) {
  const bio = bioOf(seed);
  return BIO_STEPS.slice(0, b.k || 0).map((s) => ({ label: s.label, text: bio[s.key] }));
}
export function wishOf(b, day) { return b.w && b.w.until >= day && ITEM[b.w.id] ? b.w : null; }

// ---------------------------------------------------------------- talking
// small talk: a little closer each day you talk (the first talk of the day counts)
export function chat(g, who) {
  const b = who.b, day = g.world.day, bio = bioOf(who.seed), first = b.tk !== day;
  let gain = 0, gift = null;
  if (first) { b.tk = day; gain = 4; addAff(b, gain); }
  if (first && b.rom === 2 && Math.random() < 0.4) {
    const id = pick(GIFT_FROM_PARTNER.filter((i) => ITEM[i]));
    if (id) { g.giveItem(id, 1); gift = id; return { text: pick(ROMANCE_LINES.gift), gain, gift }; }
  }
  // once you are acquainted, now and then they wish for something
  if (first && b.a >= 10 && !wishOf(b, day) && (b.wd ?? -99) <= day - 3 && Math.random() < 0.45) {
    const opts = WISHES.filter(([id]) => ITEM[id]), [id, n] = opts[Math.floor(Math.random() * opts.length)];
    b.w = { id, n, until: day + 5 }; b.wd = day;
    return { text: pick(WISH_LINES).replace('{item}', itemWords(id, n)).replace('{n}', String(n)), gain };
  }
  const w = wishOf(b, day);
  if (w && Math.random() < 0.3) return { text: pick(WISH_LINES).replace('{item}', itemWords(w.id, w.n)).replace('{n}', String(w.n)), gain };
  if (b.a >= 10 && bio.likes.length && Math.random() < 0.22) return { text: pick(LIKE_HINTS).replace('{item}', itemWords(pick(bio.likes), 2)), gain };
  const pool = !first ? CHAT.again : b.rom === 2 ? CHAT.partner : b.rom === 1 ? CHAT.dating : CHAT[bondLevel(b).key] || CHAT.stranger;
  return { text: pick(pool), gain };
}
// "Tell me about yourself": the next story, if you are close enough to hear it
export function about(g, who) {
  const b = who.b, bio = bioOf(who.seed), k = b.k || 0;
  if (k < BIO_STEPS.length && b.a >= BIO_STEPS[k].at) {
    b.k = k + 1; addAff(b, 2);
    return { text: bio[BIO_STEPS[k].key], gain: 2, learned: BIO_STEPS[k].label };
  }
  const old = k ? bio[BIO_STEPS[Math.floor(Math.random() * k)].key] : '';
  if (k >= BIO_STEPS.length) return { text: Math.random() < 0.5 ? pick(TOLD_ALL) : old, gain: 0 };
  return { text: (old && Math.random() < 0.5 ? old + ' ' : '') + pick(TELL_MORE), gain: 0, next: BIO_STEPS[k].at };
}
// what you could give: everything in your bag but scrip, what they love and wish for first
export function giftChoices(g, who) {
  const b = who.b, bio = bioOf(who.seed), w = wishOf(b, g.world.day), known = (b.k || 0) >= 2;
  const out = [];
  for (const [id, n] of g.player.inv.totals()) {
    if (id === 'scrip' || !ITEM[id]) continue;
    const wish = !!(w && w.id === id), loved = known && bio.likes[0] === id;
    out.push({ id, n, wish, loved, enough: !wish || n >= w.n });
  }
  return out.sort((a, c) => (c.wish - a.wish) || (c.loved - a.loved) || ITEM[a.id].name.localeCompare(ITEM[c.id].name));
}
export function give(g, who, id) {
  const b = who.b, day = g.world.day, bio = bioOf(who.seed), p = g.player, it = ITEM[id];
  if (!it || id === 'scrip' || p.inv.count(id) < 1) return null;
  if (b.gd === day) return { text: pick(GIFT_LINES.again), gain: 0, kind: 'again' };
  const w = wishOf(b, day);
  let kind, gain, n = 1;
  if (w && w.id === id && p.inv.count(id) >= w.n) { kind = 'wish'; gain = 15; n = w.n; b.w = null; }
  else if (bio.likes.includes(id)) { kind = 'like'; gain = 9; }
  else if (bio.dislikes.includes(id) || !(it.value > 0)) { kind = 'bad'; gain = -4; }
  else { kind = 'ok'; gain = it.value >= 10 ? 5 : 3; }
  p.inv.remove(id, n); b.gd = day; addAff(b, gain);
  return { text: pick(GIFT_LINES[kind]), gain, kind, n };
}

// ---------------------------------------------------------------- romance (cozy, and up to you)
// one romance at a time: g.flags.rom holds the key of the person you are seeing
export function seeing(g) { return (g.flags && g.flags.rom) || null; }
export function bondExists(g, key) {
  if (!key) return false;
  if (key[0] === 's') {
    const ps = g.sys.people;
    if (ps && ps.settlers.some((s) => !s.removed && 's' + s.uid === key)) return true;
    for (const e of (g.world && g.world.entities) || []) if (e.kind === 'settler' && !e.removed && 's' + e.uid === key) return true;   // a traveller
    return false;
  }
  if (key[0] === 't') {
    const i = key.indexOf(':'), rec = g.sys.towns && g.sys.towns.recs.get(key.slice(1, i));
    return !!rec && rec.people.some((q) => String(q.id) === key.slice(i + 1));
  }
  return false;
}
export function canAskOut(g, who) { return !who.b.rom && who.b.a >= ROMANCE.askAt - 5; }
export function askOut(g, who) {
  const b = who.b, cur = seeing(g);
  if (cur && cur !== who.key && bondExists(g, cur)) return { text: pick(ROMANCE_LINES.taken), gain: 0 };
  if (b.a < ROMANCE.askAt) return { text: pick(ROMANCE_LINES.notYet), gain: 0 };
  b.rom = 1; g.flags.rom = who.key; addAff(b, 5);
  return { text: pick(ROMANCE_LINES.yes), gain: 5, ok: true };
}
export function spendTime(g, who) {
  const b = who.b, day = g.world.day;
  if (!b.rom) return null;
  if (b.dd === day) return { text: DATE_AGAIN, gain: 0, narr: true };
  b.dd = day; addAff(b, 6);
  return { text: pick(DATE_LINES), gain: 6, narr: true, hearts: true };
}
export function propose(g, who) {
  const b = who.b; if (b.rom !== 1) return null;
  if (b.a < ROMANCE.partnerAt) return { text: pick(ROMANCE_LINES.partnerNotYet), gain: 0 };
  b.rom = 2; addAff(b, 5);
  return { text: pick(ROMANCE_LINES.partnerYes), gain: 5, ok: true };
}
export function partWays(g, who) {
  const b = who.b; b.rom = 0;
  if (g.flags.rom === who.key) g.flags.rom = null;
  addAff(b, -20);
  return { text: pick(ROMANCE_LINES.apart), gain: -20 };
}

// ---------------------------------------------------------------- little talks between people
// A system keeps one Talks: start(a, b) has a and b take turns through one of CONVOS (as speech
// bubbles); it stops if either walks off or is busy.
export class Talks {
  constructor() { this.list = []; }
  busy(e) { return this.list.some((c) => c.a === e || c.b === e); }
  start(g, a, b) {
    if (!a || !b || a === b || this.busy(a) || this.busy(b) || this.list.length >= 4) return false;
    const lines = pick(CONVOS);
    this.list.push({ a, b, lines, i: 0, t: g.world.t });
    return true;
  }
  tick(g) {
    const w = g.world;
    this.list = this.list.filter((c) => {
      if (c.a.removed || c.b.removed || c.a.inBed || c.b.inBed || c.a.down > 0 || c.b.down > 0 || Math.hypot(c.a.x - c.b.x, c.a.y - c.b.y) > 6) return false;
      if (w.t < c.t) return true;
      if (c.i >= c.lines.length) return false;
      const sp = c.i % 2 ? c.b : c.a, other = sp === c.a ? c.b : c.a;
      sp.say = c.lines[c.i].replace(/\{a\}/g, c.a.name).replace(/\{b\}/g, c.b.name); sp.sayT = 3.6; sp.lastSay = w.t;
      // face each other while they talk
      const dx = other.x - sp.x, dy = other.y - sp.y;
      sp.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      c.i++; c.t = w.t + 3.4;
      return true;
    });
  }
}
