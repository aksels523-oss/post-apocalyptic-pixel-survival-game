// World renderer. Draws at art-pixel resolution into a small buffer, then scales it up to the
// screen canvas by an integer factor. Order: animated water -> cached ground (per chunk) ->
// flat structures (belts, rugs, traps) -> y-sorted blocks/objects/structures/entities ->
// lighting (multiply lightmap + additive glow) -> weather -> overlays -> blit.
import { TILE, CHUNK, CHUNK_SHIFT, CHUNK_MASK } from '../config.js';
import { S, makeCanvas } from '../art/core.js';
import { drawGround, drawWater, blockSpriteKey } from './dualgrid.js';
import { GROUND_BY_ID, RENDER_INDEX, groundRenderType } from '../data/ground.js';
import { FLOOR_BY_ID } from '../data/floors.js';
import { ORE_BY_ID } from '../data/ores.js';
import { BLOCK_BY_ID } from '../data/blocks.js';
import { OBJ_BY_ID } from '../data/objects.js';
import { BIOME_IDS } from '../data/biomes.js';
import { ckey } from '../world/world.js';
import { hash2 } from '../util/rng.js';

const CPX = CHUNK * TILE; // chunk size in art px
const MAX_CACHES = 56;

// render-type index for (ground id, life)
const RT = new Int16Array(256 * 4);
for (let g = 0; g < 256; g++) for (let l = 0; l < 4; l++) RT[g * 4 + l] = GROUND_BY_ID[g] ? RENDER_INDEX[groundRenderType(g, l)] : RENDER_INDEX.dirt;
const RT_DIRT = RENDER_INDEX.dirt;

const FROZEN = new Set([BIOME_IDS.pines, BIOME_IDS.tundra]);
const DRY = new Set([BIOME_IDS.wasteland, BIOME_IDS.canyons]);
const AUTUMN = new Set([BIOME_IDS.forest_dead]);
const RED = new Set([BIOME_IDS.canyons]);

// Sprite key for the object at a tile.
export function objectSpriteKey(od, x, y, odata, biome, groundId) {
  const k = od.key;
  if (od.crop) return `o:${k}:${Math.min(4, odata & 7)}`;
  if (k === 'sapling') return `o:sapling:${odata & 3}`;
  if (k === 'flowers') return `o:flowers:${odata & 3}`;
  if (odata & 128) {
    if (od.harvest && S.has(`o:${k}:picked`)) return `o:${k}:picked`;
    if (od.interact === 'loot' && S.has(`o:${k}:opened`)) return `o:${k}:opened`;
    if (S.has(`o:${k}:off`)) return `o:${k}:off`;
  }
  const v = od.variants;
  if (v) {
    const snowy = FROZEN.has(biome) || groundId === 6;
    if (snowy && v.includes('snow')) return `o:${k}:snow`;
    if (v.includes('dry') && DRY.has(biome) && (hash2(x, y, 7) & 3) !== 0) return `o:${k}:dry`;
    if (v.includes('autumn') && AUTUMN.has(biome) && (hash2(x, y, 9) & 1)) return `o:${k}:autumn`;
    if (v.includes('red') && RED.has(biome)) return `o:${k}:red`;
  }
  const pre = `o:${k}:`;
  const n = S.count(pre);
  return pre + (n > 1 ? hash2(x, y, 0x0b1) % n : 0);
}

function lightSprite(cache, color, rad) {
  const r = Math.max(2, Math.round(rad));
  const key = color + '|' + r;
  let c = cache.get(key);
  if (c) return c;
  c = makeCanvas(r * 2, r * 2);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, color);
  gr.addColorStop(0.35, color + 'b0');
  gr.addColorStop(0.7, color + '40');
  gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
  cache.set(key, c);
  return c;
}

const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// Ambient light colour by hour: warm days, moody blue nights.
const KEYS = [
  [0, [44, 52, 98]], [4.5, [48, 56, 104]], [5.5, [120, 98, 132]], [6.5, [255, 196, 170]], [8, [255, 246, 236]],
  [16.5, [255, 250, 240]], [18.3, [255, 214, 170]], [19.6, [196, 130, 136]], [20.8, [84, 80, 130]], [21.6, [48, 56, 104]], [24, [44, 52, 98]],
];
export function ambientAt(hour) {
  for (let i = 1; i < KEYS.length; i++) {
    if (hour <= KEYS[i][0]) { const [h0, c0] = KEYS[i - 1], [h1, c1] = KEYS[i]; return lerp3(c0, c1, (hour - h0) / (h1 - h0)); }
  }
  return KEYS[0][1];
}

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.sctx = canvas.getContext('2d', { alpha: false });
    this.game = game;
    this.buf = makeCanvas(16, 16); this.ctx = this.buf.getContext('2d');
    this.light = makeCanvas(8, 8); this.lctx = this.light.getContext('2d');
    this.gcache = new Map();     // ckey -> { c, grev, used }
    this.bkeys = new Map();      // ckey -> { sig, keys }
    this.lightCache = new Map();
    this.recs = [];              // sortable records (pooled)
    this.nrec = 0;
    this.lights = [];
    this.t = 0;
    this.ox = 0; this.oy = 0;
    this.shakeTiles = new Map();
    this.stats = { chunks: 0, rebuilt: 0, sprites: 0, lights: 0 };
    this.nightAmbient = 1;       // >1 brightens nights (cozy)
    this.ambient = [255, 255, 255];
    this.darkness = 0;           // 0 day .. 1 deep night
  }

  resize() {
    const cam = this.game.camera;
    if (this.canvas.width !== cam.cw || this.canvas.height !== cam.ch) { this.canvas.width = cam.cw; this.canvas.height = cam.ch; }
    if (this.buf.width !== cam.vw || this.buf.height !== cam.vh) {
      this.buf.width = cam.vw; this.buf.height = cam.vh;
      this.light.width = Math.ceil(cam.vw / 2); this.light.height = Math.ceil(cam.vh / 2);
    }
  }

  shakeTile(x, y) { this.shakeTiles.set(x + ',' + y, this.t + 0.18); }
  _tileShake(x, y) {
    if (!this.shakeTiles.size) return 0;
    const k = x + ',' + y, e = this.shakeTiles.get(k);
    if (e === undefined) return 0;
    if (e < this.t) { this.shakeTiles.delete(k); return 0; }
    return Math.sin(this.t * 90) > 0 ? 1 : -1;
  }

  // Draw a sprite with its anchor at world art-px (wx, wy).
  spr(key, wx, wy, flip = false, paint = 0) { S.draw(this.ctx, key, wx + this.ox, wy + this.oy, flip, paint); }
  // Add a light for this frame (tile units).
  addLight(x, y, r, color, k = 1) { this.lights.push(x, y, r, color, k); }
  // Push a custom y-sorted draw: fn(renderer)
  pushSorted(sortY, fn) { const r = this._rec(); r.k = sortY; r.t = 5; r.a = fn; }

  _rec() {
    let r = this.recs[this.nrec];
    if (!r) { r = { k: 0, t: 0, a: null, b: 0, c: 0, d: null, e: 0, x: 0 }; this.recs[this.nrec] = r; }
    this.nrec++;
    return r;
  }

  // ------------------------------------------------------------------ ground cache
  _ground(c, budget) {
    const k = ckey(c.cx, c.cy);
    let e = this.gcache.get(k);
    if (e && e.grev === c.grev) { e.used = this.frameNo; return e.c; }
    if (budget.n <= 0) { if (e) { e.used = this.frameNo; return e.c; } return null; }
    budget.n--;
    if (!e) {
      if (this.gcache.size >= MAX_CACHES) this._evict();
      e = { c: makeCanvas(CPX, CPX), grev: -1, used: 0 };
      this.gcache.set(k, e);
    }
    this._buildGround(c, e.c);
    e.grev = c.grev; e.used = this.frameNo;
    this.stats.rebuilt++;
    return e.c;
  }
  _evict() {
    let worst = null, wk = null;
    for (const [k, e] of this.gcache) if (!worst || e.used < worst.used) { worst = e; wk = k; }
    if (wk !== null) this.gcache.delete(wk);
  }
  _buildGround(c, canvas) {
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, CPX, CPX);
    const w = this.game.world;
    const typeAt = (x, y) => {
      let ch = c;
      const cx = x >> CHUNK_SHIFT, cy = y >> CHUNK_SHIFT;
      if (cx !== c.cx || cy !== c.cy) {
        ch = w.peekChunk(cx, cy);
        if (!ch) { ch = c; x = Math.min(Math.max(x, c.x0), c.x0 + CHUNK - 1); y = Math.min(Math.max(y, c.y0), c.y0 + CHUNK - 1); }
      }
      const i = ((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK);
      return RT[ch.ground[i] * 4 + ch.life[i]];
    };
    drawGround(g, S, typeAt, c.x0, c.y0, c.x0 + CHUNK - 1, c.y0 + CHUNK - 1, -c.x0 * TILE, -c.y0 * TILE, { skipWater: true });
    // ores
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      const o = c.ore[i]; if (!o) continue;
      const od = ORE_BY_ID[o]; if (!od) continue;
      const lx = i & CHUNK_MASK, ly = i >> CHUNK_SHIFT;
      const pre = `ore:${od.key}:`, n = S.count(pre);
      // variant, mirror and a 1 px nudge per tile so a deposit does not read as a grid
      const hv = hash2(c.x0 + lx, c.y0 + ly, 0x0e) >>> 0, fl = (hv >>> 5) & 1;
      const jx = ((hv >>> 8) % 3) - 1, jy = ((hv >>> 12) % 3) - 1;
      S.draw(g, pre + (n > 1 ? hv % n : 0), lx * TILE + jx + (fl ? TILE : 0), ly * TILE + jy, !!fl);
    }
    // floors (4-neighbour connection with the same floor type)
    const fl = (x, y) => {
      const cx = x >> CHUNK_SHIFT, cy = y >> CHUNK_SHIFT;
      const ch = cx === c.cx && cy === c.cy ? c : w.peekChunk(cx, cy);
      return ch ? ch.floor[((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK)] : 0;
    };
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      const f = c.floor[i]; if (!f) continue;
      const fd = FLOOR_BY_ID[f]; if (!fd) continue;
      const lx = i & CHUNK_MASK, ly = i >> CHUNK_SHIFT, x = c.x0 + lx, y = c.y0 + ly;
      const n = (fl(x, y - 1) === f ? 1 : 0) | (fl(x + 1, y) === f ? 2 : 0) | (fl(x, y + 1) === f ? 4 : 0) | (fl(x - 1, y) === f ? 8 : 0);
      S.draw(g, `f:${fd.key}:${n}`, lx * TILE, ly * TILE, false, c.fpaint[i]);
    }
  }

  // block sprite keys for a chunk, recomputed when it or an orthogonal neighbour changes
  _blockKeys(c) {
    const w = this.game.world, k = ckey(c.cx, c.cy);
    const nN = w.peekChunk(c.cx, c.cy - 1), nS = w.peekChunk(c.cx, c.cy + 1), nE = w.peekChunk(c.cx + 1, c.cy), nW = w.peekChunk(c.cx - 1, c.cy);
    const s0 = c.rev, s1 = nN ? nN.rev : -1, s2 = nS ? nS.rev : -1, s3 = nE ? nE.rev : -1, s4 = nW ? nW.rev : -1;
    let e = this.bkeys.get(k);
    if (e && e.s0 === s0 && e.s1 === s1 && e.s2 === s2 && e.s3 === s3 && e.s4 === s4) return e.keys;
    if (!e) { e = { keys: new Array(CHUNK * CHUNK) }; this.bkeys.set(k, e); if (this.bkeys.size > 160) { const first = this.bkeys.keys().next().value; this.bkeys.delete(first); } }
    e.s0 = s0; e.s1 = s1; e.s2 = s2; e.s3 = s3; e.s4 = s4;
    const blk = (x, y) => {
      const cx = x >> CHUNK_SHIFT, cy = y >> CHUNK_SHIFT;
      const ch = cx === c.cx && cy === c.cy ? c : w.peekChunk(cx, cy);
      return ch ? ch.block[((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK)] : 0;
    };
    const dat = (x, y) => c.bdata[((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK)];
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      const b = c.block[i];
      if (!b) { e.keys[i] = null; continue; }
      const x = c.x0 + (i & CHUNK_MASK), y = c.y0 + (i >> CHUNK_SHIFT);
      let key = blockSpriteKey(b, x, y, blk, dat);
      if (key.endsWith(':')) { const n = S.count(key); key += n > 1 ? hash2(x, y, 0xb1) % n : 0; }
      e.keys[i] = key;
    }
    return e.keys;
  }

  // ------------------------------------------------------------------ frame
  render(dt) {
    const game = this.game, w = game.world, cam = game.camera;
    this.t += dt; this.dtLast = dt;
    this.frameNo = (this.frameNo || 0) + 1;
    this.resize();
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    const vw = cam.vw, vh = cam.vh;
    this.ox = -cam.left; this.oy = -cam.top;
    const ox = this.ox, oy = this.oy;
    this.stats.rebuilt = 0;
    this.lights.length = 0;
    this.nrec = 0;

    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = '#17121c'; ctx.fillRect(0, 0, vw, vh);
    if (!w) { this._blit(); return; }

    const tx0 = Math.floor(cam.left / TILE), ty0 = Math.floor(cam.top / TILE);
    const tx1 = Math.floor((cam.left + vw - 1) / TILE), ty1 = Math.floor((cam.top + vh - 1) / TILE);

    // 1) animated water (only where water is)
    const wf = Math.floor(this.t * 3.2) & 3;
    const wTypeAt = (x, y) => {
      const ch = w.peekChunk(x >> CHUNK_SHIFT, y >> CHUNK_SHIFT);
      if (!ch) return RT_DIRT;
      const i = ((y & CHUNK_MASK) << CHUNK_SHIFT) | (x & CHUNK_MASK);
      return RT[ch.ground[i] * 4 + ch.life[i]];
    };
    drawWater(ctx, S, wTypeAt, tx0, ty0, tx1, ty1, ox, oy, wf);

    // 2) ground caches
    const budget = { n: this.frameNo < 3 ? 99 : 3 };
    const cx0 = tx0 >> CHUNK_SHIFT, cy0 = ty0 >> CHUNK_SHIFT, cx1 = tx1 >> CHUNK_SHIFT, cy1 = ty1 >> CHUNK_SHIFT;
    let nch = 0;
    // nearest chunks first so the player's surroundings rebuild before the edges
    const pcx = game.player ? Math.floor(game.player.x) >> CHUNK_SHIFT : cx0, pcy = game.player ? Math.floor(game.player.y) >> CHUNK_SHIFT : cy0;
    const order = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) order.push([cx, cy, Math.abs(cx - pcx) + Math.abs(cy - pcy)]);
    order.sort((a, b) => a[2] - b[2]);
    for (const [cx, cy] of order) {
      const c = w.peekChunk(cx, cy);
      if (!c) continue;
      const img = this._ground(c, budget);
      if (img) { ctx.drawImage(img, c.x0 * TILE + ox, c.y0 * TILE + oy); nch++; }
      else { ctx.fillStyle = '#3a2e2a'; ctx.fillRect(c.x0 * TILE + ox, c.y0 * TILE + oy, CPX, CPX); }
    }
    this.stats.chunks = nch;

    // 3) structures: flat ones now, the rest sorted
    const structs = w.structsIn(tx0 - 5, ty0 - 4, tx1 + 1, ty1 + 4);
    for (const s of structs) {
      const d = s.def;
      if (d.flat || d.kind === 'belt' || d.art.top === 0) this._drawStruct(s);
      else {
        const r = this._rec();
        r.k = d.solid ? s.y + s.h : s.y + Math.min(0.45, s.h * 0.3); r.x = s.x; r.t = 3; r.a = s;
      }
    }
    game.hook('drawFlat', this);

    // 4) tiles: blocks + objects (+ object lights)
    const mx0 = tx0 - 2, mx1 = tx1 + 2, my0 = ty0 - 1, my1 = ty1 + 4;
    for (let cy = my0 >> CHUNK_SHIFT; cy <= my1 >> CHUNK_SHIFT; cy++) {
      for (let cx = mx0 >> CHUNK_SHIFT; cx <= mx1 >> CHUNK_SHIFT; cx++) {
        const c = w.peekChunk(cx, cy); if (!c) continue;
        const bk = this._blockKeys(c);
        const lx0 = Math.max(mx0, c.x0) - c.x0, lx1 = Math.min(mx1, c.x0 + CHUNK - 1) - c.x0;
        const ly0 = Math.max(my0, c.y0) - c.y0, ly1 = Math.min(my1, c.y0 + CHUNK - 1) - c.y0;
        for (let ly = ly0; ly <= ly1; ly++) {
          for (let lx = lx0; lx <= lx1; lx++) {
            const i = (ly << CHUNK_SHIFT) | lx;
            const b = c.block[i];
            if (b) { const r = this._rec(); r.k = c.y0 + ly + 1; r.x = c.x0 + lx; r.t = 1; r.a = bk[i]; r.b = c.x0 + lx; r.c = c.y0 + ly; r.d = c; r.e = i; }
            const o = c.obj[i];
            if (o) {
              const od = OBJ_BY_ID[o];
              if (od) {
                const x = c.x0 + lx, y = c.y0 + ly;
                const r = this._rec(); r.k = od.solid || od.tall ? y + 0.98 : y + 0.55; r.x = x; r.t = 2; r.a = od; r.b = x; r.c = y; r.d = c; r.e = i;
                if (od.light && !(c.odata[i] & 128)) this.addLight(x + 0.5, y + 0.5, od.light.r, od.light.color, 0.8);
              }
            }
          }
        }
      }
    }

    // 5) entities
    const ents = w.entities;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (e.removed || e.hidden) continue;
      if (e.x < tx0 - 3 || e.x > tx1 + 3 || e.y < ty0 - 2 || e.y > ty1 + 4) continue;
      const r = this._rec(); r.k = e.sortY(); r.x = e.x; r.t = 4; r.a = e;
      if (e.light) this.addLight(e.x, e.y - 0.5, e.light.r, e.light.color, e.light.k || 1);
    }
    game.hook('collectSorted', this);

    // 6) y-sorted draw
    const recs = this.recs, n = this.nrec;
    const arr = this._sortArr || (this._sortArr = []);
    arr.length = n;
    for (let i = 0; i < n; i++) arr[i] = recs[i];
    arr.sort((p, q) => p.k - q.k || p.x - q.x);
    let sprites = 0;
    for (let i = 0; i < n; i++) {
      const r = arr[i];
      switch (r.t) {
        case 1: this._drawBlock(r); break;
        case 2: this._drawObj(r); break;
        case 3: this._drawStruct(r.a); break;
        case 4: r.a.draw(this); break;
        case 5: r.a(this); break;
      }
      sprites++;
    }
    this.stats.sprites = sprites;
    // ghost of the player when hidden behind tall things
    if (game.player && !game.player.dead) { ctx.globalAlpha = 0.28; game.player.draw(this, true); ctx.globalAlpha = 1; }
    game.hook('drawWorldTop', this);

    // 7) lighting
    for (const s of structs) this._structLight(s);
    game.hook('collectLights', this);
    this._lighting();

    // 8) weather & screen effects, 9) overlays
    game.hook('drawWeather', this);
    game.hook('drawOverlay', this);
    this._blit();
  }

  _drawBlock(r) {
    const c = r.d, i = r.e, x = r.b, y = r.c;
    const key = r.a;
    const sh = this._tileShake(x, y);
    const bd = c.bdata[i];
    S.draw(this.ctx, key, x * TILE + this.ox + sh, y * TILE + this.oy, false, bd & 31);
    const dmg = c.bhp[i];
    if (dmg) {
      const d = BLOCK_BY_ID[c.block[i]];
      if (d) { const lvl = Math.min(3, Math.floor((dmg / d.hp) * 4)); S.draw(this.ctx, 'crack:' + lvl, x * TILE + this.ox + sh, y * TILE + this.oy); }
    }
  }
  _drawObj(r) {
    const od = r.a, x = r.b, y = r.c, c = r.d, i = r.e;
    const key = objectSpriteKey(od, x, y, c.odata[i], c.biome[i], c.ground[i]);
    const sh = this._tileShake(x, y);
    S.draw(this.ctx, key, x * TILE + 8 + this.ox + sh, y * TILE + 16 + this.oy);
  }
  _drawStruct(s) {
    const d = s.def;
    const frames = d.art.frames || 1;
    let f = 0;
    if (s.frameOverride !== undefined && s.frameOverride !== null) f = s.frameOverride;
    else if (frames > 1 && (s.working || s.alwaysAnim)) f = Math.floor(this.t * (d.kind === 'belt' ? (d.speed > 2 ? 30 : 15) : 6) + (d.kind === 'belt' ? 0 : s.id * 0.37)) % frames;
    const sh = s.flash > 0 ? (Math.sin(this.t * 80) > 0 ? 1 : -1) : 0;
    const key = d.kind === 'belt' ? `s:${s.key}:${s.rot}:${s.shape || 's'}:${f}` : `s:${s.key}:${s.rot}:${f}`;
    S.draw(this.ctx, key, s.x * TILE + this.ox + sh, s.y * TILE + this.oy, false, s.paint || 0);
    if (s.drawExtra) s.drawExtra(this);
  }
  _structLight(s) {
    const L = s.def.light; if (!L) return;
    if (L.power && !s.powered) return;
    if (L.working && !s.working) return;
    if (s.def.kind === 'campfire' && !s.working) return;
    let k = 1;
    if (s.def.kind === 'campfire' || s.key === 'oil_lamp' || s.key === 'garden_lantern') k = 0.92 + Math.sin(this.t * 11 + s.id) * 0.05 + Math.sin(this.t * 23.7 + s.id * 3) * 0.03;
    if (L.power) k *= 0.5 + 0.5 * (s.power === undefined ? 1 : s.power);
    this.addLight(s.x + s.w / 2, s.y + s.h / 2, L.r, L.color, k);
  }

  _lighting() {
    const g = this.game;
    const hour = g.world.hour;
    let amb = ambientAt(hour);
    const wx = g.weatherInfo ? g.weatherInfo() : null;
    if (wx && wx.dark) { const k = 1 - wx.dark * 0.45; amb = [amb[0] * k, amb[1] * k, amb[2] * (k * 0.9 + 0.1)]; }
    if (g.underground) amb = [40, 40, 56];
    // cozy brightens nights a little
    const nb = this.nightAmbient;
    if (nb !== 1) amb = amb.map((v) => Math.min(255, v + (255 - v) * (nb - 1) * 0.35));
    this.ambient = amb;
    const lum = (amb[0] + amb[1] + amb[2]) / 765;
    this.darkness = Math.max(0, Math.min(1, (0.93 - lum) / 0.7));
    const L = this.lights;
    this.stats.lights = L.length / 5;
    if (lum > 0.985) return; // full daylight: nothing to do
    const lc = this.lctx, lw = this.light.width, lh = this.light.height;
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = `rgb(${amb[0] | 0},${amb[1] | 0},${amb[2] | 0})`;
    lc.fillRect(0, 0, lw, lh);
    lc.globalCompositeOperation = 'lighter';
    const vis = this.darkness;
    for (let i = 0; i < L.length; i += 5) {
      const x = (L[i] * TILE + this.ox) / 2, y = (L[i + 1] * TILE + this.oy) / 2, r = (L[i + 2] * TILE) / 2;
      if (x + r < 0 || y + r < 0 || x - r > lw || y - r > lh) continue;
      lc.globalAlpha = Math.min(1, L[i + 4] * (0.35 + 0.65 * vis));
      lc.drawImage(lightSprite(this.lightCache, L[i + 3], r), x - r, y - r);
    }
    lc.globalAlpha = 1;
    const ctx = this.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.light, 0, 0, lw * 2, lh * 2);
    // warm additive glow around lights at night
    if (vis > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < L.length; i += 5) {
        const x = L[i] * TILE + this.ox, y = L[i + 1] * TILE + this.oy, r = L[i + 2] * TILE * 0.55;
        if (x + r < 0 || y + r < 0 || x - r > this.buf.width || y - r > this.buf.height) continue;
        ctx.globalAlpha = 0.16 * vis * Math.min(1, L[i + 4]);
        ctx.drawImage(lightSprite(this.lightCache, L[i + 3], r), x - r, y - r);
      }
    }
    ctx.restore();
  }

  _blit() {
    const s = this.sctx, cam = this.game.camera;
    s.imageSmoothingEnabled = false;
    s.drawImage(this.buf, 0, 0, cam.vw, cam.vh, 0, 0, cam.vw * cam.scale, cam.vh * cam.scale);
  }

  // Drop all caches (e.g. after loading a world or registering new art).
  invalidate() { this.gcache.clear(); this.bkeys.clear(); }
}
