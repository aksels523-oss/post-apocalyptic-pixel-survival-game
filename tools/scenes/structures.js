// Extra preview scenes owned by the structures art agent. Run: node tools/sheet.mjs --scene <name>
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
export default {
  // terraformer frames side by side on grass: --frame ignored
  terra() {
    const g = canvas(5 * 84 + 4, 140);
    g.fillStyle = '#4f8f3f'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    for (let i = 0; i < 5; i++) S.draw(g, i < 4 ? `s:terraformer:0:${i * 2}` : 's:terraformer:0:off', 2 + i * 84, 4 + 48);
  },
};
