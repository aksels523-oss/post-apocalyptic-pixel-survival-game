// Extra preview scenes owned by the structures art agent. Run: node tools/sheet.mjs --scene <name>
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
// all i: icons of the structures agent on the dark UI panel colour
const ICON_KEYS = () => S.keys().filter((k) => k.startsWith('i:') && !k.includes('|')).sort();
export default {
  sicons() {
    const keys = ICON_KEYS(), cols = 16, cw = 20, ch = 20;
    const g = canvas(cols * cw + 4, Math.ceil(keys.length / cols) * ch + 4);
    g.fillStyle = '#1d1620'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    keys.forEach((k, i) => { const x = (i % cols) * cw + 4, y = Math.floor(i / cols) * ch + 4; g.fillStyle = '#2a2030'; g.fillRect(x - 1, y - 1, 18, 18); S.draw(g, k, x, y, false, i % 5 === 4 ? 7 : 0); });
  },
  // terraformer frames side by side on grass: --frame ignored
  terra() {
    const g = canvas(5 * 84 + 4, 140);
    g.fillStyle = '#4f8f3f'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    for (let i = 0; i < 5; i++) S.draw(g, i < 4 ? `s:terraformer:0:${i * 2}` : 's:terraformer:0:off', 2 + i * 84, 4 + 48);
  },
};
