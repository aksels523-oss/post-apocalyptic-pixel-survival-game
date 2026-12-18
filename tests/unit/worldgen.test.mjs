// Worldgen tests: determinism / order independence, registry validity, chunk-local structures,
// spawn rules, POI distance rules, ores near spawn, border continuity and the perf budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldgen } from '../../src/world/worldgen.js';
import { Chunk, LAYERS } from '../../src/world/chunk.js';
import { CHUNK } from '../../src/config.js';
import { G, GROUND_BY_ID } from '../../src/data/ground.js';
import { BLOCK_BY_ID } from '../../src/data/blocks.js';
import { O, OBJ_BY_ID } from '../../src/data/objects.js';
import { ORE, ORE_BY_ID } from '../../src/data/ores.js';
import { FLOOR_BY_ID } from '../../src/data/floors.js';
import { BIOMES, BIOME_IDS } from '../../src/data/biomes.js';
import { STRUCT, footprint } from '../../src/data/structures.js';
import { MOBS } from '../../src/data/mobs.js';

const SEED = 12345;
const POI_KINDS = new Set(['camp', 'raider', 'cache', 'lore', 'terminal', 'ruin', 'lake', 'town']);
const isWater = (g) => g === G.water_shallow || g === G.water_deep;

function gen(wg, cx, cy) {
  const c = new Chunk(cx, cy);
  const res = wg.generateChunk(c);
  return { c, res };
}

function sig(c, res) {
  let h = 2166136261;
  for (const [name] of LAYERS) {
    const a = c[name];
    for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 16777619); }
  }
  return (h >>> 0).toString(16) + '|' + JSON.stringify(res);
}

function region(cx0, cy0, w, h) {
  const out = [];
  for (let cy = cy0; cy < cy0 + h; cy++) for (let cx = cx0; cx < cx0 + w; cx++) out.push([cx, cy]);
  return out;
}

// Deterministic shuffle (no Math.random in tests either, so failures reproduce).
function shuffled(list, s) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

test('same seed gives identical chunks regardless of generation order or instance', () => {
  const coords = [...region(-3, -3, 6, 6), ...region(6, 0, 4, 4), [0, 15], [-20, -12], [3, 30]];
  const a = createWorldgen(SEED);
  const ref = new Map();
  for (const [cx, cy] of coords) { const { c, res } = gen(a, cx, cy); ref.set(cx + ',' + cy, sig(c, res)); }

  // Same instance, after many other chunks: regenerate a chunk.
  const again = gen(a, 1, -1);
  assert.equal(sig(again.c, again.res), ref.get('1,-1'), 'regenerating a chunk changed it');

  // Fresh instance, caches polluted by far-away chunks first, then a shuffled order.
  const b = createWorldgen(SEED);
  for (const [cx, cy] of [[90, 90], [-60, 25], [12, -40], [0, 0]]) gen(b, cx, cy);
  for (const [cx, cy] of shuffled(coords, 7)) {
    const { c, res } = gen(b, cx, cy);
    assert.equal(sig(c, res), ref.get(cx + ',' + cy), `chunk ${cx},${cy} differs with another order`);
  }

  // A string seed is stable too, and a different seed gives a different world.
  const s1 = createWorldgen('melimos'), s2 = createWorldgen('melimos'), s3 = createWorldgen('other');
  const x1 = gen(s1, 2, 2), x2 = gen(s2, 2, 2), x3 = gen(s3, 2, 2);
  assert.equal(sig(x1.c, x1.res), sig(x2.c, x2.res));
  assert.notEqual(sig(x1.c, x1.res), sig(x3.c, x3.res));
  assert.deepEqual(s1.findSpawn(), s2.findSpawn());
});

test('chunks only use registry ids, valid ranges and chunk-local structures', () => {
  const wg = createWorldgen(SEED);
  const coords = [];
  for (const cy of [-26, -11, 0, 2, 14, 25]) coords.push(...region(-3, cy, 6, 3), ...region(28, cy, 3, 3));
  coords.push(...region(6, 0, 4, 4)); // spawn-side city blocks
  const biomeIdx = new Set(Object.values(BIOME_IDS));
  const seenBiomes = new Set();
  let structures = 0, entities = 0;
  for (const [cx, cy] of coords) {
    const { c, res } = gen(wg, cx, cy);
    const x0 = cx * CHUNK, y0 = cy * CHUNK, where = `chunk ${cx},${cy}`;
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      const lx = i % CHUNK, ly = (i / CHUNK) | 0;
      assert.ok(GROUND_BY_ID[c.ground[i]], `${where}: bad ground ${c.ground[i]}`);
      assert.ok(c.life[i] <= 3, `${where}: life ${c.life[i]}`);
      if (c.block[i]) assert.ok(BLOCK_BY_ID[c.block[i]], `${where}: bad block ${c.block[i]}`);
      if (c.obj[i]) assert.ok(OBJ_BY_ID[c.obj[i]], `${where}: bad object ${c.obj[i]}`);
      if (c.floor[i]) assert.ok(FLOOR_BY_ID[c.floor[i]], `${where}: bad floor ${c.floor[i]}`);
      assert.equal(c.fpaint[i], 0);
      assert.ok(biomeIdx.has(c.biome[i]), `${where}: bad biome ${c.biome[i]}`);
      seenBiomes.add(c.biome[i]);
      if (c.ore[i]) {
        const def = ORE_BY_ID[c.ore[i]];
        assert.ok(def, `${where}: bad ore ${c.ore[i]}`);
        assert.ok(c.oreAmt[i] >= def.amount[0] && c.oreAmt[i] <= def.amount[1], `${where}: ${def.key} amount ${c.oreAmt[i]}`);
        if (def.key === 'oil') assert.equal(BIOMES[c.biome[i]].key, 'wasteland', `${where}: oil outside wasteland`);
      } else assert.equal(c.oreAmt[i], 0);
      if (isWater(c.ground[i])) {
        assert.equal(c.block[i], 0, `${where}: block on water at ${lx},${ly}`);
        assert.equal(c.obj[i], 0, `${where}: object on water at ${lx},${ly}`);
      }
      if (c.obj[i] === O.wreck_car_l) assert.ok(lx < CHUNK - 1 && c.obj[i + 1] === O.wreck_car_r, `${where}: car pair split at ${lx},${ly}`);
      if (c.obj[i] === O.wreck_car_r) assert.ok(lx > 0 && c.obj[i - 1] === O.wreck_car_l, `${where}: lone car half at ${lx},${ly}`);
    }
    const used = new Set();
    for (const s of res.structures) {
      structures++;
      const def = STRUCT[s.type];
      assert.ok(def, `${where}: unknown structure ${s.type}`);
      const [w, h] = footprint(def, s.rot || 0);
      const lx = s.x - x0, ly = s.y - y0;
      assert.ok(Number.isInteger(s.x) && Number.isInteger(s.y), `${where}: ${s.type} not on a tile`);
      assert.ok(lx >= 0 && ly >= 0 && lx + w <= CHUNK && ly + h <= CHUNK, `${where}: ${s.type} crosses the chunk border`);
      for (let yy = ly; yy < ly + h; yy++) for (let xx = lx; xx < lx + w; xx++) {
        const i = yy * CHUNK + xx;
        assert.ok(!used.has(i), `${where}: structures overlap at ${xx},${yy}`);
        used.add(i);
        assert.ok(!c.block[i] && !c.obj[i] && !isWater(c.ground[i]), `${where}: ${s.type} placed on an occupied tile`);
      }
    }
    for (const e of res.entities) {
      entities++;
      assert.ok(MOBS[e.type], `${where}: unknown mob ${e.type}`);
      const lx = e.x - x0, ly = e.y - y0;
      assert.ok(Number.isInteger(e.x) && Number.isInteger(e.y) && lx >= 0 && ly >= 0 && lx < CHUNK && ly < CHUNK, `${where}: ${e.type} outside its chunk`);
      const i = ly * CHUNK + lx;
      assert.ok(!c.block[i] && !isWater(c.ground[i]), `${where}: ${e.type} spawns inside a block or water`);
    }
    for (const p of res.pois) {
      assert.ok(POI_KINDS.has(p.kind), `${where}: bad POI kind ${p.kind}`);
      assert.ok(typeof p.name === 'string' && p.name.length > 2, `${where}: POI without a name`);
      const lx = p.x - x0, ly = p.y - y0;
      assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y) && lx >= 0 && ly >= 0 && lx < CHUNK && ly < CHUNK, `${where}: POI outside its chunk`);
    }
  }
  assert.ok(seenBiomes.size >= 6, `only ${seenBiomes.size} biomes in the sample`);
  assert.ok(structures > 0 && entities > 0, 'sample produced no structures or entities');
});

test('biomeAt matches the generated biome layer', () => {
  const wg = createWorldgen(SEED);
  let n = 0;
  for (const [cx, cy] of [[0, 0], [7, 2], [-4, -9], [1, -17], [3, 13], [-2, 26]]) {
    const { c } = gen(wg, cx, cy);
    for (let i = 0; i < CHUNK * CHUNK; i += 37) {
      const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + ((i / CHUNK) | 0);
      assert.equal(BIOMES[c.biome[i]].key, wg.biomeAt(x, y), `biome mismatch at ${x},${y}`);
      n++;
    }
  }
  assert.ok(n > 100);
  assert.ok(wg.baseTempAt(0, -900) < wg.baseTempAt(0, 0) && wg.baseTempAt(0, 0) < wg.baseTempAt(0, 700), 'north cold, south hot');
});

for (const seed of [SEED, 'melimos', 4242]) {
  test(`spawn and nearby rules hold (seed ${seed})`, () => {
    const wg = createWorldgen(seed);
    const sp = wg.findSpawn();
    assert.ok(Array.isArray(sp) && sp.length === 2 && Number.isInteger(sp[0]) && Number.isInteger(sp[1]), 'findSpawn -> [x, y]');
    const [sx, sy] = sp;
    assert.ok(['meadow', 'suburbs'].includes(wg.biomeAt(sx, sy)), `spawn biome ${wg.biomeAt(sx, sy)}`);

    const scx = Math.floor(sx / CHUNK), scy = Math.floor(sy / CHUNK), R = 8;
    const tile = new Map(); // packed chunk key -> chunk (for tile lookups)
    const pois = [], ents = [];
    const ore = {};
    let trees = 0, stones = 0;
    for (const [cx, cy] of region(scx - R, scy - R, 2 * R + 1, 2 * R + 1)) {
      const { c, res } = gen(wg, cx, cy);
      tile.set(cx + ',' + cy, c);
      pois.push(...res.pois); ents.push(...res.entities);
      for (let i = 0; i < CHUNK * CHUNK; i++) {
        const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + ((i / CHUNK) | 0);
        const d = dist(x, y, sx, sy);
        if (c.ore[i]) { const k = ORE_BY_ID[c.ore[i]].key; ore[k] = Math.min(ore[k] ?? 1e9, d); }
        if (d <= 16) {
          const ok = OBJ_BY_ID[c.obj[i]]?.key || '';
          if (ok.startsWith('tree_')) trees++;
          if (ok === 'rock_small' || (c.block[i] && BLOCK_BY_ID[c.block[i]].key.startsWith('rock')) || c.ore[i] === ORE.stone?.id) stones++;
        }
      }
    }
    const at = (x, y) => {
      const c = tile.get(Math.floor(x / CHUNK) + ',' + Math.floor(y / CHUNK));
      return c.idx(((x % CHUNK) + CHUNK) % CHUNK, ((y % CHUNK) + CHUNK) % CHUNK);
    };
    const sc = tile.get(scx + ',' + scy), si = at(sx, sy);
    assert.ok(!isWater(sc.ground[si]) && !sc.block[si] && !sc.obj[si], 'spawn tile is not walkable');
    assert.ok(trees >= 2, `only ${trees} trees near spawn`);
    assert.ok(stones >= 1, 'no stone near spawn');
    for (const k of ['iron', 'copper', 'coal', 'stone']) assert.ok((ore[k] ?? 1e9) <= 60, `${k} ore ${ore[k]} tiles from spawn`);

    const raiders = pois.filter((p) => p.kind === 'raider');
    for (const p of raiders) assert.ok(dist(p.x, p.y, sx, sy) >= 120, `raider camp ${p.name} only ${dist(p.x, p.y, sx, sy) | 0} from spawn`);
    for (const e of ents) {
      if (MOBS[e.type].team === 'raider') assert.ok(dist(e.x, e.y, sx, sy) >= 100, `${e.type} too close to spawn`);
      if (e.type === 'raider_gunner') assert.ok(dist(e.x, e.y, sx, sy) >= 300, 'gunner too close to spawn');
    }
    const camp = pois.filter((p) => p.kind === 'camp').map((p) => dist(p.x, p.y, sx, sy));
    assert.ok(camp.some((d) => d <= 100), `no survivor camp within 100 of spawn (${camp.map((d) => d | 0)})`);
    const settlers = ents.filter((e) => e.type === 'settler');
    assert.ok(settlers.length >= 1 && settlers.every((e) => e.data && e.data.recruitable), 'camp settlers recruitable');
  });
}

test('roads and water continue across chunk borders', () => {
  const wg = createWorldgen(SEED);
  const cx0 = -4, cy0 = -4, W = 17, H = 13, N = CHUNK;
  const ww = W * N, hh = H * N;
  const road = new Uint8Array(ww * hh), wet = new Uint8Array(ww * hh);
  for (const [cx, cy] of region(cx0, cy0, W, H)) {
    const { c } = gen(wg, cx, cy);
    for (let i = 0; i < N * N; i++) {
      const gx = (cx - cx0) * N + (i % N), gy = (cy - cy0) * N + ((i / N) | 0);
      road[gy * ww + gx] = c.ground[i] === G.asphalt ? 1 : 0;
      wet[gy * ww + gx] = isWater(c.ground[i]) || c.ground[i] === G.ice ? 1 : 0;
    }
  }
  // Mismatch rate across chunk borders vs. across interior seams at the same spacing.
  const rate = (m, off) => {
    let any = 0, diff = 0;
    for (let y = 0; y < hh; y++) for (let x = off; x + 1 < ww; x += N) {
      const a = m[y * ww + x], b = m[y * ww + x + 1];
      if (a | b) { any++; if (a !== b) diff++; }
    }
    for (let y = off; y + 1 < hh; y += N) for (let x = 0; x < ww; x++) {
      const a = m[y * ww + x], b = m[(y + 1) * ww + x];
      if (a | b) { any++; if (a !== b) diff++; }
    }
    return { any, r: diff / Math.max(1, any) };
  };
  for (const [name, m] of [['road', road], ['water', wet]]) {
    const border = rate(m, N - 1), inner = rate(m, N / 2 - 1);
    assert.ok(border.any > 40, `too little ${name} on chunk borders to test (${border.any})`);
    assert.ok(border.r <= inner.r * 1.6 + 0.05, `${name} breaks at chunk borders: ${border.r.toFixed(3)} vs ${inner.r.toFixed(3)} inside`);
  }
});

test('generateChunk stays within the 6 ms average budget', () => {
  const wg = createWorldgen(SEED);
  const coords = [...region(4, -2, 8, 8), ...region(-4, 18, 8, 8), ...region(-4, -24, 8, 8)];
  const t0 = performance.now();
  for (const [cx, cy] of coords) gen(wg, cx, cy);
  const avg = (performance.now() - t0) / coords.length;
  assert.ok(avg <= 6, `generateChunk avg ${avg.toFixed(2)} ms`);
});
