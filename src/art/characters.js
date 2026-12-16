// Characters & creatures art (owner: characters agent).
// TODO (characters art) — keep updated:
//  [x] player/settler/trader API: DEFAULT_SPEC CHAR_STYLES randomSpec settlerSpec TRADER_SPEC
//      characterSprite handOffset GEAR_LOOK applyGear (lazy + cached)
//  [x] mobSprite: ghoul (3 variants), raider / raider_archer / raider_gunner (human composer)
//  [x] mobSprite: ghoul_brute, boar, buck, hare, crow (walk = hops, + fly), wolf (char_beasts.js)
//  [x] dogSprite (char_dog.js): idle 2 walk 4 sit 1 attack 3 sleep 1, key d:<fur>:<collar>:<dir>:<anim>:<frame>
//  [x] rover v:rover:<dir>:<frame> + i:rover, fx:<name>:<frame> (char_fx.js, registered in register())
//  [x] preview scenes in tools/scenes/characters.js: charbig beasts npcs dogs rover fx gear styles
//  [ ] polish (optional): dog front view, brute up view, styles review
//
// Directions: names 'down' | 'up' | 'left' | 'right' (numbers 0=E/right 1=S/down 2=W/left 3=N/up also accepted).
// All frames are composed lazily on first request and cached; later calls are Map lookups.
import { S as CORE_S } from './core.js';
import { G, FIXED } from './char_core.js';
import { HW, HH, composeHuman, humanLUT, handInfo } from './char_human.js';
import { PAINTS } from './palette.js';
import { hashStr } from '../util/rng.js';
import * as BEASTS from './char_beasts.js';
import * as DOGS from './char_dog.js';
import * as FX from './char_fx.js';

let SR = CORE_S; // sprite registry (set by register)
const DIRN = { down: 0, up: 1, left: 2, right: 3 };
const NUMDIR = ['right', 'down', 'left', 'up']; // 0=E 1=S 2=W 3=N
const dirName = (d) => (typeof d === 'number' ? NUMDIR[((d % 4) + 4) % 4] : DIRN[d] !== undefined ? d : 'down');
const viewOf = (d) => (d === 'left' || d === 'right' ? 'side' : d);

// ---------------------------------------------------------------- styles
const L = (pairs) => pairs.map(([key, name]) => ({ key, name }));
export const CHAR_STYLES = {
  hair: L([['bald', 'Bald'], ['buzz', 'Buzz cut'], ['short', 'Short'], ['messy', 'Messy'], ['bob', 'Bob'], ['long', 'Long'], ['ponytail', 'Ponytail'], ['bun', 'Top knot'], ['braid', 'Braid'], ['mohawk', 'Mohawk'], ['curly', 'Curly']]),
  top: L([['tee', 'T-shirt'], ['tank', 'Tank top'], ['jacket', 'Jacket'], ['hoodie', 'Hoodie'], ['poncho', 'Poncho'], ['vest', 'Vest & shirt'], ['coat', 'Long coat'], ['sweater', 'Knit sweater']]),
  bottom: L([['pants', 'Trousers'], ['cargo', 'Cargo pants'], ['shorts', 'Shorts'], ['skirt', 'Skirt'], ['longskirt', 'Long skirt']]),
  hat: L([['none', 'None'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['wide', 'Wide-brim hat'], ['straw', 'Straw hat'], ['bandana', 'Bandana'], ['goggles', 'Goggles'], ['hood', 'Hood'], ['headband', 'Headband'], ['flower', 'Flower crown']]),
  face: L([['none', 'None'], ['scarf', 'Scarf'], ['mask', 'Cloth mask'], ['gasmask', 'Gas mask'], ['glasses', 'Glasses'], ['shades', 'Shades'], ['eyepatch', 'Eyepatch']]),
  back: L([['none', 'None'], ['satchel', 'Satchel'], ['backpack', 'Backpack'], ['bigpack', 'Expedition pack'], ['quiver', 'Quiver'], ['bedroll', 'Bedroll']]),
  feet: L([['shoes', 'Shoes'], ['boots', 'Boots'], ['snowboots', 'Snow boots'], ['wraps', 'Foot wraps']]),
  beard: L([['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['full', 'Full beard']]),
};
// Styles that exist only through gear / NPCs (valid in specs, not offered in the creator).
const EXTRA_STYLES = {
  hat: ['furhat', 'scraphelm', 'steelhelm', 'visor'],
  top: ['tunic', 'furcoat', 'scrap', 'steel', 'relic', 'rags', 'jumpsuit'],
  bottom: ['ragpants'], face: ['skull'], back: ['traderpack'], feet: ['barefoot'], hair: ['stringy'],
  light: ['none', 'torch', 'lantern', 'headlamp'],
};
const VALID = {};
for (const k of Object.keys(CHAR_STYLES)) VALID[k] = new Set([...CHAR_STYLES[k].map((s) => s.key), ...(EXTRA_STYLES[k] || [])]);
VALID.light = new Set(EXTRA_STYLES.light);

export const DEFAULT_SPEC = Object.freeze({
  skin: 1, hair: 'short', hairColor: 2, eyes: 1,
  top: 'jacket', topColor: 6, bottom: 'cargo', bottomColor: 12,
  hat: 'goggles', hatColor: 11, face: 'scarf', faceColor: 1, back: 'backpack', backColor: 11,
  feet: 'boots', beard: 'none', light: 'none',
});

// Equipped apparel -> look override. color: PAINTS idx for <slot>Color, or null = keep the spec's colour.
// Extra slots beyond the brief: 'feet' (spec.feet) and 'light' (spec.light: torch/lantern/headlamp).
export const GEAR_LOOK = {
  straw_hat: { slot: 'hat', style: 'straw', color: 1 },
  fur_hat: { slot: 'hat', style: 'furhat', color: 11 },
  scrap_helmet: { slot: 'hat', style: 'scraphelm', color: null },
  steel_helmet: { slot: 'hat', style: 'steelhelm', color: null },
  goggles: { slot: 'hat', style: 'goggles', color: null },
  relic_visor: { slot: 'hat', style: 'visor', color: null },
  fiber_tunic: { slot: 'top', style: 'tunic', color: 12 },
  leather_jacket: { slot: 'top', style: 'jacket', color: 11 },
  fur_coat: { slot: 'top', style: 'furcoat', color: 11 },
  scrap_armor: { slot: 'top', style: 'scrap', color: null },
  steel_armor: { slot: 'top', style: 'steel', color: null },
  relic_suit: { slot: 'top', style: 'relic', color: null },
  leather_boots: { slot: 'feet', style: 'boots', color: null },
  snow_boots: { slot: 'feet', style: 'snowboots', color: null },
  satchel: { slot: 'back', style: 'satchel', color: null },
  backpack: { slot: 'back', style: 'backpack', color: null },
  big_pack: { slot: 'back', style: 'bigpack', color: null },
  torch: { slot: 'light', style: 'torch', color: null },
  lantern: { slot: 'light', style: 'lantern', color: null },
  headlamp: { slot: 'light', style: 'headlamp', color: null },
};

const FIELDS = ['skin', 'hair', 'hairColor', 'eyes', 'top', 'topColor', 'bottom', 'bottomColor', 'hat', 'hatColor', 'face', 'faceColor', 'back', 'backColor', 'feet', 'beard', 'light'];
const STYLE_FIELDS = { hair: 1, top: 1, bottom: 1, hat: 1, face: 1, back: 1, feet: 1, beard: 1, light: 1 };
function normalize(spec) {
  const o = {};
  for (const f of FIELDS) {
    let v = spec && spec[f] !== undefined ? spec[f] : DEFAULT_SPEC[f];
    if (STYLE_FIELDS[f]) { if (!VALID[f].has(v)) v = DEFAULT_SPEC[f]; }
    else v = Math.max(0, v | 0);
    o[f] = v;
  }
  o.skin = Math.min(o.skin, 5); o.hairColor = Math.min(o.hairColor, 9); o.eyes = Math.min(o.eyes, 4);
  for (const f of ['topColor', 'bottomColor', 'hatColor', 'faceColor', 'backColor']) o[f] = Math.min(o[f], PAINTS.length - 1);
  return o;
}

// Apply equipped gear ids (array or {slot: id}) on top of a spec. Cached per (spec object, gear list).
const gearCache = new WeakMap();
export function applyGear(spec, gear) {
  const ids = Array.isArray(gear) ? gear : gear ? Object.values(gear) : [];
  const sig = ids.filter(Boolean).join(',');
  let m = gearCache.get(spec);
  if (!m) { m = new Map(); gearCache.set(spec, m); }
  let out = m.get(sig);
  if (out) return out;
  out = { ...spec };
  for (const id of ids) {
    const g = GEAR_LOOK[id];
    if (!g) continue;
    out[g.slot] = g.style;
    if (g.color != null) out[g.slot + 'Color'] = g.color;
  }
  m.set(sig, out);
  return out;
}

// ---------------------------------------------------------------- random specs
const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
const keys = (k) => CHAR_STYLES[k].map((s) => s.key);
const paint = (rnd) => 1 + Math.floor(rnd() * 15) % 15;
export function randomSpec(rnd) {
  const r = typeof rnd === 'function' ? rnd : Math.random; // caller should pass a seeded rng
  const hc = r() < 0.8 ? Math.floor(r() * 6) : 6 + Math.floor(r() * 4);
  return {
    skin: Math.floor(r() * 6), hair: pick(r, keys('hair')), hairColor: hc, eyes: Math.floor(r() * 5),
    top: pick(r, keys('top')), topColor: paint(r), bottom: pick(r, keys('bottom')), bottomColor: paint(r),
    hat: r() < 0.35 ? 'none' : pick(r, keys('hat')), hatColor: paint(r),
    face: r() < 0.55 ? 'none' : pick(r, keys('face')), faceColor: paint(r),
    back: r() < 0.3 ? 'none' : pick(r, keys('back')), backColor: paint(r),
    feet: pick(r, keys('feet')), beard: r() < 0.75 ? 'none' : pick(r, keys('beard')), light: 'none',
  };
}
const EARTHY = [2, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15];
export function settlerSpec(rnd) {
  const s = randomSpec(rnd);
  const r = typeof rnd === 'function' ? rnd : Math.random;
  s.topColor = pick(r, EARTHY); s.bottomColor = pick(r, [11, 12, 14, 15, 5, 8]);
  s.hatColor = pick(r, EARTHY); s.backColor = pick(r, [11, 12, 5, 14]);
  if (s.hairColor > 5 && r() < 0.7) s.hairColor = Math.floor(r() * 6);
  if (s.face === 'gasmask' || s.face === 'eyepatch') s.face = 'none';
  return s;
}
export const TRADER_SPEC = Object.freeze({
  skin: 2, hair: 'long', hairColor: 5, eyes: 3, top: 'coat', topColor: 9, bottom: 'pants', bottomColor: 11,
  hat: 'wide', hatColor: 12, face: 'none', faceColor: 1, back: 'traderpack', backColor: 11,
  feet: 'boots', beard: 'full', light: 'lantern',
});

// ---------------------------------------------------------------- character sprites
const ANIMS = { idle: [0, 2], walk: [1, 4], use: [2, 3], hurt: [3, 1], sit: [4, 1], shoot: [5, 3], dead: [6, 1] };
const specCache = new WeakMap();   // spec object -> entry (validated by field snapshot)
const sigCache = new Map();        // signature -> entry
const usedHash = new Map();        // hash -> signature (collision guard)
function entryFor(spec) {
  let e = spec && typeof spec === 'object' ? specCache.get(spec) : null;
  if (e) {
    let same = true;
    for (let i = 0; i < FIELDS.length; i++) if (e.raw[i] !== spec[FIELDS[i]]) { same = false; break; }
    if (same) return e;
  }
  const n = normalize(spec || DEFAULT_SPEC);
  const sig = FIELDS.map((f) => n[f]).join('|');
  let ent = sigCache.get(sig);
  if (!ent) {
    let h = hashStr(sig).toString(36);
    while (usedHash.has(h) && usedHash.get(h) !== sig) h += 'x';
    usedHash.set(h, sig);
    ent = { spec: n, hash: h, keys: new Array(4 * 8 * 4), lut: null, raw: null };
    sigCache.set(sig, ent);
  }
  if (spec && typeof spec === 'object') {
    const e2 = Object.create(ent);
    e2.raw = FIELDS.map((f) => spec[f]);
    // share key/lut storage with the canonical entry
    specCache.set(spec, e2);
    return e2;
  }
  return ent;
}

function addFrame(key, ib, lut, flip, w = HW, h = HH, ax = 8, ay = 23) {
  const src = flip ? ib.mirrored() : ib;
  SR.add(key, src.toPx(lut), flip ? w - 1 - ax : ax, ay);
}

// Returns the sprite key for one frame (registered lazily as c:<hash>:<dir>:<anim>:<frame>).
export function characterSprite(spec, dir, anim, frame = 0) {
  const e = entryFor(spec);
  const d = dirName(dir);
  const a = ANIMS[anim] || ANIMS.idle;
  const f = ((frame | 0) % a[1] + a[1]) % a[1];
  const slot = (DIRN[d] * 8 + a[0]) * 4 + f;
  let k = e.keys[slot];
  if (k) return k;
  const an = ANIMS[anim] ? anim : 'idle';
  k = `c:${e.hash}:${d}:${an}:${f}`;
  if (!SR.has(k)) {
    const base = Object.getPrototypeOf(e) && e.raw ? Object.getPrototypeOf(e) : e;
    if (!base.lut) base.lut = humanLUT(base.spec);
    const ib = composeHuman(base.spec, viewOf(d), an, f);
    addFrame(k, ib, base.lut, d === 'left');
  }
  e.keys[slot] = k;
  return k;
}

// Where the engine draws the held item: offset from the anchor in sprite px, rotation (radians,
// clockwise, relative to the icon's natural up-right pose), behind = draw before the body,
// flip = mirror the icon (facing left).
const handCache = new Map();
export function handOffset(dir, anim, frame = 0) {
  const d = dirName(dir);
  const a = ANIMS[anim] || ANIMS.idle;
  const f = ((frame | 0) % a[1] + a[1]) % a[1];
  const ck = d + anim + f;
  let r = handCache.get(ck);
  if (r) return r;
  const h = handInfo(viewOf(d), ANIMS[anim] ? anim : 'idle', f);
  r = d === 'left' ? { x: -h.x, y: h.y, behind: h.behind, angle: -h.angle, flip: true } : { x: h.x, y: h.y, behind: h.behind, angle: h.angle, flip: false };
  handCache.set(ck, r);
  return r;
}

// ---------------------------------------------------------------- mobs
const GHOUL_SKIN = (() => { const r = FIXED[G.GHOUL].slice(); r[5] = r[1]; return r; })();
const HUMAN_MOBS = {
  ghoul: [
    { body: 'ghoul', skinRamp: GHOUL_SKIN, eyeGlow: ['#d8ff6a', '#f8ffd0'], hair: 'bald', top: 'rags', topColor: 14, bottom: 'ragpants', bottomColor: 11, feet: 'barefoot' },
    { body: 'ghoul', skinRamp: GHOUL_SKIN, eyeGlow: ['#7cf0e0', '#e0fff8'], hair: 'stringy', hairColor: 0, top: 'jumpsuit', topColor: 15, bottom: 'pants', bottomColor: 15, feet: 'barefoot' },
    { body: 'ghoul', skinRamp: GHOUL_SKIN, eyeGlow: ['#ffd25a', '#fff4c0'], hair: 'stringy', hairColor: 5, top: 'rags', topColor: 12, bottom: 'ragpants', bottomColor: 14, feet: 'barefoot' },
  ],
  raider: [
    { skin: 2, hair: 'mohawk', hairColor: 3, top: 'scrap', topColor: 15, bottom: 'cargo', bottomColor: 14, face: 'skull', feet: 'boots', x: { weapon: 'machete', armband: true, spikes: true, ragTail: true } },
    { skin: 4, hair: 'short', hairColor: 0, top: 'jacket', topColor: 11, bottom: 'pants', bottomColor: 15, hat: 'bandana', hatColor: 1, face: 'mask', faceColor: 15, feet: 'boots', x: { weapon: 'club', armband: true, pad: true } },
    { skin: 0, hair: 'long', hairColor: 1, top: 'vest', topColor: 1, bottom: 'cargo', bottomColor: 11, face: 'shades', hat: 'none', feet: 'boots', x: { weapon: 'machete', ragTail: true, pad: true } },
  ],
  raider_archer: [
    { skin: 1, hair: 'short', hairColor: 1, top: 'tunic', topColor: 11, bottom: 'pants', bottomColor: 15, hat: 'hood', hatColor: 1, face: 'mask', faceColor: 15, back: 'quiver', backColor: 11, feet: 'boots', x: { weapon: 'crossbow', ranged: true } },
    { skin: 3, hair: 'messy', hairColor: 2, top: 'jacket', topColor: 15, bottom: 'cargo', bottomColor: 11, hat: 'bandana', hatColor: 1, face: 'scarf', faceColor: 1, back: 'quiver', backColor: 15, feet: 'boots', x: { weapon: 'crossbow', ranged: true, armband: true } },
  ],
  raider_gunner: [
    { skin: 2, hair: 'buzz', hairColor: 0, top: 'steel', topColor: 1, bottom: 'cargo', bottomColor: 15, hat: 'scraphelm', face: 'gasmask', faceColor: 1, feet: 'boots', x: { weapon: 'rifle', ranged: true, armband: true } },
    { skin: 5, hair: 'bald', top: 'scrap', topColor: 1, bottom: 'cargo', bottomColor: 14, hat: 'steelhelm', face: 'skull', feet: 'snowboots', beard: 'full', hairColor: 0, x: { weapon: 'rifle', ranged: true, ragTail: true, spikes: true } },
  ],
};
const HUMAN_ANIMS = { idle: 2, walk: 4, attack: 3, hurt: 1, dead: 1 };
export const MOB_ART = {
  ghoul: { w: 16, h: 24, ax: 8, ay: 23, variants: 3, anims: { ...HUMAN_ANIMS } },
  ghoul_brute: { w: 22, h: 28, ax: 11, ay: 27, variants: 2, anims: { ...HUMAN_ANIMS } },
  raider: { w: 16, h: 24, ax: 8, ay: 23, variants: 3, anims: { ...HUMAN_ANIMS } },
  raider_archer: { w: 16, h: 24, ax: 8, ay: 23, variants: 2, anims: { ...HUMAN_ANIMS } },
  raider_gunner: { w: 16, h: 24, ax: 8, ay: 23, variants: 2, anims: { ...HUMAN_ANIMS } },
  boar: { w: 20, h: 16, ax: 10, ay: 15, variants: 1, anims: { idle: 2, walk: 4, attack: 3, hurt: 1, dead: 1 } },
  buck: { w: 24, h: 24, ax: 12, ay: 23, variants: 1, anims: { idle: 2, walk: 4, attack: 3, hurt: 1, dead: 1 } },
  hare: { w: 12, h: 10, ax: 6, ay: 9, variants: 1, anims: { idle: 2, walk: 4, attack: 3, hurt: 1, dead: 1 } },
  crow: { w: 12, h: 12, ax: 6, ay: 11, variants: 1, anims: { idle: 2, walk: 4, fly: 2, attack: 3, hurt: 1, dead: 1 } },
  wolf: { w: 22, h: 16, ax: 11, ay: 15, variants: 1, anims: { idle: 2, walk: 4, attack: 3, hurt: 1, dead: 1 } },
};
const mobKeys = new Map();
const mobLuts = new Map();
let beasts = BEASTS; // creature drawer: draw(mob, dir, anim, frame, variant) -> {px, ax, ay}
export function _setBeasts(b) { beasts = b; }

export function mobSprite(mob, dir, anim, frame = 0, variant = 0) {
  const art = MOB_ART[mob];
  const d = dirName(dir);
  const ck = `${mob}|${d}|${anim}|${frame}|${variant}`;
  let k = mobKeys.get(ck);
  if (k) return k;
  if (!art) { mobKeys.set(ck, 'missing:' + mob); return 'missing:' + mob; }
  const an = art.anims[anim] ? anim : 'idle';
  const n = art.anims[an];
  const f = ((frame | 0) % n + n) % n;
  const v = ((variant | 0) % art.variants + art.variants) % art.variants;
  k = `m:${mob}:${d}:${an}:${f}:${v}`;
  if (!SR.has(k)) {
    const hv = HUMAN_MOBS[mob];
    if (hv) {
      const sp = hv[v];
      const lk = mob + v;
      let lut = mobLuts.get(lk);
      if (!lut) { lut = humanLUT({ ...DEFAULT_SPEC, hat: 'none', face: 'none', back: 'none', beard: 'none', ...sp }); mobLuts.set(lk, lut); }
      const spec = { ...normalize({ ...DEFAULT_SPEC, hat: 'none', face: 'none', back: 'none', beard: 'none', ...sp }), ...sp };
      const x = { ...(sp.x || {}) };
      let pose = an;
      if (an === 'attack' && x.ranged) { pose = 'shoot'; x.flash = f === 1; }
      const ib = composeHuman(spec, viewOf(d), pose, f, x);
      addFrame(k, ib, lut, d === 'left');
    } else if (beasts) {
      const r = beasts.draw(mob, d, an, f, v);
      SR.add(k, r.px, r.ax, r.ay);
    } else {
      // placeholder until the creature module lands: a hunched grey silhouette
      const ib = composeHuman(normalize({ hair: 'bald', top: 'rags', bottom: 'ragpants' }), viewOf(d), 'idle', 0);
      addFrame(k, ib, humanLUT(DEFAULT_SPEC), d === 'left');
    }
  }
  mobKeys.set(ck, k);
  return k;
}

// ---------------------------------------------------------------- dogs (placeholder until char_dog.js)
let dogs = DOGS;
export function _setDogs(d) { dogs = d; }
const dogKeys = new Map();
export const DOG_ANIMS = { idle: 2, walk: 4, sit: 1, attack: 3, sleep: 1 };
export function dogSprite(fur, collarPaint, dir, anim, frame = 0) {
  const d = dirName(dir);
  const ck = `${fur}|${collarPaint}|${d}|${anim}|${frame}`;
  let k = dogKeys.get(ck);
  if (k) return k;
  const an = DOG_ANIMS[anim] ? anim : 'idle';
  const n = DOG_ANIMS[an];
  const f = ((frame | 0) % n + n) % n;
  k = `d:${fur | 0}:${collarPaint | 0}:${d}:${an}:${f}`;
  if (!SR.has(k) && dogs) { const r = dogs.draw(fur | 0, collarPaint | 0, d, an, f); SR.add(k, r.px, r.ax, r.ay); }
  dogKeys.set(ck, k);
  return k;
}

// ---------------------------------------------------------------- register
let fxModule = FX;
export function _setFx(m) { fxModule = m; }
export function register(S) {
  SR = S || CORE_S;
  if (fxModule) fxModule.register(SR);
}
