// Dual-grid ground drawing (see DESIGN.md 4.1) + block autotile keys (4.2).
// Shared by the engine renderer and the art preview tool.
import { GROUND_RENDER, WATER_RENDER } from '../data/ground.js';
import { BLOCK_BY_ID } from '../data/blocks.js';
import { hash2 } from '../util/rng.js';
import { TILE } from '../config.js';

const WATER_IDX = new Set(GROUND_RENDER.map((k, i) => (WATER_RENDER.has(k) ? i : -1)).filter((i) => i >= 0));
export const isWaterRender = (ri) => WATER_IDX.has(ri);

// typeAt(x,y) -> render index. Draws display cells covering world tiles [x0..x1]x[y0..y1].
// World tile (x,y) maps to pixel (ox + x*16, oy + y*16).
// opts.skipWater: leave water corners transparent (the engine draws animated water underneath
// with drawWater). Otherwise water is drawn inline (art preview).
export function drawGround(ctx, S, typeAt, x0, y0, x1, y1, ox, oy, opts = {}) {
  const skipWater = !!opts.skipWater, frame = opts.waterFrame || 0;
  const t = [0, 0, 0, 0];
  const uniq = [];
  for (let j = y0; j <= y1 + 1; j++) {
    for (let i = x0; i <= x1 + 1; i++) {
      t[0] = typeAt(i - 1, j - 1); t[1] = typeAt(i, j - 1); t[2] = typeAt(i - 1, j); t[3] = typeAt(i, j);
      uniq.length = 0;
      for (let k = 0; k < 4; k++) if (!uniq.includes(t[k])) uniq.push(t[k]);
      uniq.sort((a, b) => a - b);
      const dx = ox + i * TILE - 8, dy = oy + j * TILE - 8;
      if (!skipWater && WATER_IDX.has(uniq[0])) drawWaterCell(ctx, S, t, uniq, dx, dy, frame);
      const h = hash2(i, j, 0x51ed);
      for (let k = 0; k < uniq.length; k++) {
        const T = uniq[k];
        if (WATER_IDX.has(T)) continue;
        const mask = k === 0 ? 15 : (t[0] === T ? 1 : 0) | (t[1] === T ? 2 : 0) | (t[2] === T ? 4 : 0) | (t[3] === T ? 8 : 0);
        const pre = `g:${GROUND_RENDER[T]}:${mask}:`;
        const n = S.count(pre);
        S.draw(ctx, pre + (n > 1 ? h % n : 0), dx, dy);
      }
    }
  }
}

// Water part of one display cell: lowest water type full, higher water types by corner mask
// (`g:water_shallow:<mask>:<frame>`), then animated shore foam `g:shore:<landMask>:<frame>`
// where landMask has a bit for every non-water corner.
function drawWaterCell(ctx, S, t, uniq, dx, dy, frame) {
  let first = true, land = 0;
  for (let k = 0; k < uniq.length; k++) {
    const T = uniq[k];
    if (!WATER_IDX.has(T)) continue;
    const name = GROUND_RENDER[T];
    const mask = first ? 15 : (t[0] === T ? 1 : 0) | (t[1] === T ? 2 : 0) | (t[2] === T ? 4 : 0) | (t[3] === T ? 8 : 0);
    S.draw(ctx, `g:${name}:${mask}:${frame}`, dx, dy);
    first = false;
  }
  for (let k = 0; k < 4; k++) if (!WATER_IDX.has(t[k])) land |= 1 << k;
  if (land) S.draw(ctx, `g:shore:${land}:${frame}`, dx, dy);
}

// Animated water layer only (cells that have at least one water corner). The engine draws this
// under the ground cache, which was drawn with skipWater.
export function drawWater(ctx, S, typeAt, x0, y0, x1, y1, ox, oy, frame) {
  const t = [0, 0, 0, 0];
  const uniq = [];
  for (let j = y0; j <= y1 + 1; j++) {
    for (let i = x0; i <= x1 + 1; i++) {
      t[0] = typeAt(i - 1, j - 1); t[1] = typeAt(i, j - 1); t[2] = typeAt(i - 1, j); t[3] = typeAt(i, j);
      if (!WATER_IDX.has(t[0]) && !WATER_IDX.has(t[1]) && !WATER_IDX.has(t[2]) && !WATER_IDX.has(t[3])) continue;
      uniq.length = 0;
      for (let k = 0; k < 4; k++) if (!uniq.includes(t[k])) uniq.push(t[k]);
      uniq.sort((a, b) => a - b);
      drawWaterCell(ctx, S, t, uniq, ox + i * TILE - 8, oy + j * TILE - 8, frame);
    }
  }
}

// Do two blocks visually connect?
export function blocksConnect(a, b) {
  if (!a || !b) return false;
  if (a.group === b.group) return true;
  if (a.fence && b.group === 'wall') return true;
  return false;
}
// Sprite key for the block at (x,y). getBlock(x,y)->id, getData(x,y)->bdata.
export function blockSpriteKey(bid, x, y, getBlock, getData) {
  const d = BLOCK_BY_ID[bid];
  if (!d) return 'missing';
  const N = blocksConnect(d, BLOCK_BY_ID[getBlock(x, y - 1)]);
  const E = blocksConnect(d, BLOCK_BY_ID[getBlock(x + 1, y)]);
  const Sb = blocksConnect(d, BLOCK_BY_ID[getBlock(x, y + 1)]);
  const W = blocksConnect(d, BLOCK_BY_ID[getBlock(x - 1, y)]);
  if (d.door) {
    const orient = E || W ? 'h' : N || Sb ? 'v' : 'h';
    return `b:${d.key}:${orient}:${getData(x, y) & 128 ? 'open' : 'closed'}`;
  }
  const n = (N ? 1 : 0) | (E ? 2 : 0) | (Sb ? 4 : 0) | (W ? 8 : 0);
  return `b:${d.key}:${n}:`;
}
