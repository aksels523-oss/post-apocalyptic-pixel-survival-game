// Shared helpers for preview scenes (tools/sheet_entry.js and tools/scenes/*.js).
import { S } from '../src/art/core.js';
import { GROUND_RENDER } from '../src/data/ground.js';
import { blockSpriteKey } from '../src/render/dualgrid.js';
import { hash2 } from '../src/util/rng.js';
export { drawGround, blockSpriteKey } from '../src/render/dualgrid.js';
export const O = window.SHEET_OPTS || { scene: 'keys', prefix: '' };
export const RI = (k) => GROUND_RENDER.indexOf(k);
export function canvas(w, h) { const c = document.getElementById('c'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return g; }
export function label(g, text, x, y, color = '#fff') {
  g.font = '7px monospace'; g.textBaseline = 'top';
  g.fillStyle = 'rgba(0,0,0,0.75)'; const w = g.measureText(text).width; g.fillRect(x - 1, y - 1, w + 2, 9);
  g.fillStyle = color; g.fillText(text, x, y);
}
export function drawBlockAt(g, map, x, y, ox, oy) {
  const id = map.get(x, y); if (!id) return;
  const get = (a, b) => map.get(a, b);
  let key = blockSpriteKey(id, x, y, get, () => 0);
  if (key.endsWith(':')) { const n = S.count(key); key = key + (n > 1 ? hash2(x, y, 7) % n : 0); }
  S.draw(g, key, ox + x * 16, oy + y * 16, false, (x * 3 + y) % 16 === 0 ? 3 : 0);
}
export function gridMap(W, H, fill) { const a = new Uint8Array(W * H).fill(fill); return { W, H, a, get(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? fill : a[y * W + x]; }, set(x, y, v) { if (x >= 0 && y >= 0 && x < W && y < H) a[y * W + x] = v; } }; }
export function blob(m, cx, cy, r, v, seed = 1) { for (let y = cy - r - 1; y <= cy + r + 1; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) { const d = Math.hypot(x - cx, y - cy) + (hash2(x, y, seed) % 100) / 100 * 1.2 - 0.6; if (d <= r) m.set(x, y, v); } }

