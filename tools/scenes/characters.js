// Extra preview scenes owned by the characters art agent. Run: node tools/sheet.mjs --scene <name>
// Import art modules as namespaces (import * as x from '../../src/art/x.js') so stubs never break the build.
// Helpers: canvas(w,h) label(g,text,x,y) gridMap(W,H,fill) blob(m,cx,cy,r,v,seed) drawGround drawBlockAt RI O
// eslint-disable-next-line no-unused-vars
import { O, RI, canvas, label, gridMap, blob, drawGround, drawBlockAt } from '../scene_util.js';
import { S } from '../../src/art/core.js';
import * as C from '../../src/art/characters.js';

const DIRS = ['down', 'up', 'left', 'right'];
const ANIMS = [['idle', 2], ['walk', 4], ['use', 3], ['hurt', 1], ['sit', 1]];

function bg(g, c = '#5c7a4a') { g.fillStyle = c; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }

export default {
  // One spec, every dir/anim/frame, large.
  charbig() {
    const sp = C.DEFAULT_SPEC;
    const cw = 20, rh = 30;
    const g = canvas(cw * 12 + 8, rh * 4 + 8);
    bg(g);
    DIRS.forEach((d, di) => {
      let fx = 0;
      for (const [a, n] of ANIMS) for (let f = 0; f < n; f++) {
        S.draw(g, C.characterSprite(sp, d, a, f), 4 + fx * cw + 8, 4 + di * rh + 24);
        fx++;
      }
    });
  },
};
