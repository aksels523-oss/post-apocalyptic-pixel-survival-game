// Extra preview scenes owned by the terrain art agent. Run: node tools/sheet.mjs --scene <name>
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
import { hash2 } from '../../src/util/rng.js';

// A test pattern of type A over type B: single tiles, diagonals, lines, L shapes, blobs, holes.
function pairMap(A, B, W = 24, H = 16) {
  const m = gridMap(W, H, B);
  const set = (x, y) => m.set(x, y, A);
  set(2, 2); set(5, 2); set(6, 3); set(9, 2); set(10, 2); set(11, 2); set(9, 3);
  for (let y = 5; y < 8; y++) for (let x = 2; x < 6; x++) set(x, y);
  for (let x = 8; x < 14; x++) set(x, 6);
  for (let y = 9; y < 14; y++) set(3, y);
  blob(m, 17, 5, 3.2, A, 7);
  for (let y = 9; y < 15; y++) for (let x = 7; x < 14; x++) set(x, y);
  m.set(10, 11, B); m.set(9, 12, B); m.set(10, 12, B);
  blob(m, 19, 12, 2.5, A, 3);
  return m;
}
export default {
  // --prefix grass,dirt,sand : big fields of each type side by side (shows mask-15 variants)
  tfield() {
    const types = (O.prefix || 'grass').split(',');
    const W = 12, H = 10;
    const g = canvas(W * 16 * types.length, H * 16);
    types.forEach((t, k) => {
      const m = gridMap(W, H, RI(t));
      drawGround(g, S, (x, y) => m.get(x, y), 0, 0, W - 1, H - 1, k * W * 16, 0, {});
      label(g, t, k * W * 16 + 2, 2);
    });
  },
  // --prefix grass,dirt : grass over dirt test pattern (and inverted below)
  tpair() {
    const [a, b] = (O.prefix || 'grass,dirt').split(',');
    const W = 24, H = 16;
    const m1 = pairMap(RI(a), RI(b), W, H), m2 = pairMap(RI(b), RI(a), W, H);
    const g = canvas(W * 16, H * 32);
    drawGround(g, S, (x, y) => m1.get(x, y), 0, 0, W - 1, H - 1, 0, 0, {});
    drawGround(g, S, (x, y) => m2.get(x, y), 0, 0, W - 1, H - 1, 0, H * 16, {});
    label(g, a + ' on ' + b, 2, 2); label(g, b + ' on ' + a, 2, H * 16 + 2);
  },
};
