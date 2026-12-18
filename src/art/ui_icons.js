// UI icons `ui:<name>` (16x16, anchor 0,0) for dark UI panels (#1d1620). Objects art agent.
// Icons are drawn on a 16x16 material grid (letters), then auto-bevelled (light top-left rim,
// shaded bottom-right rim) and outlined 1px in ink0, so the whole set shares one style.
import { px, C, ramp, mixc, outline } from './object_lib.js';

// lowercase = bevelled material [shade, base, light]; UPPERCASE = flat base colour of that material
const MAT = {
  r: ramp('red2', 'red3', 'red4'), n: ramp('red2', 'pnk2', 'pnk3'), o: ramp('rust2', 'rust3', 'rust4'),
  y: ramp('amb2', 'amb3', 'amb4'), g: ramp('grn3', 'grn4', 'grn5'), v: ramp('grn1', 'grn2', 'grn3'),
  c: ramp('tech2', 'tech3', 'tech4'), b: ramp('blu2', 'blu3', 'blu4'), w: ramp('stn3', 'snow2', 'snow4'),
  s: ramp('stn1', 'stn2', 'stn3'), e: ramp('stn2', 'stn3', 'stn4'), k: ramp('wood1', 'wood2', 'wood3'),
  p: ramp('pur2', 'pur3', 'pur4'), t: ramp('sand1', 'sand2', 'sand3'), m: ramp('con3', 'con4', mixc('sand4', 'snow4', 0.5)),
  i: ramp('snow1', 'snow3', 'snow4'), d: ramp('stn0', 'stn1', 'stn2'), u: ramp('dirt1', 'dirt2', 'dirt3'),
};
const FIXED = { 1: C.ink2, 2: C.snow4, 3: C.stn0, 4: C.amb4, 5: C.ink1 };
const OUT = C.ink0;

class IG {
  constructor() { this.g = Array.from({ length: 16 }, () => Array(16).fill('.')); }
  set(x, y, m) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < 16 && y < 16) this.g[y][x] = m; return this; }
  get(x, y) { return x >= 0 && y >= 0 && x < 16 && y < 16 ? this.g[y][x] : '.'; }
  rows(r, ox = 0, oy = 0) { r.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') this.set(x + ox, y + oy, row[x]); }); return this; }
  disc(cx, cy, r, m) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.set(x, y, m); return this; }
  ell(cx, cy, rx, ry, m) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.set(x, y, m); return this; }
  ring(cx, cy, r, w, m) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d <= r && d > r - w) this.set(x, y, m); } return this; }
  rect(x, y, w, h, m) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, m); return this; }
  line(x0, y0, x1, y1, m, w = 1) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) + 1;
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
      if (w <= 1) this.set(Math.round(x), Math.round(y), m);
      else for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (Math.hypot(i, j) <= (w - 1) * 0.75) this.set(Math.round(x + i), Math.round(y + j), m);
    }
    return this;
  }
  poly(pts, m) {
    for (let y = 0; y < 16; y++) {
      const xs = [], yy = y + 0.5;
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= yy && b[1] > yy) || (b[1] <= yy && a[1] > yy)) xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, m);
    }
    return this;
  }
  clear(x, y, w = 1, h = 1) { return this.rect(x, y, w, h, '.'); }
  rot() { const n = new IG(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) n.g[x][15 - y] = this.g[y][x]; return n; }   // 90° clockwise
  flipX() { const n = new IG(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) n.g[y][15 - x] = this.g[y][x]; return n; }
}
const ig = () => new IG();

function render(G) {
  const p = px(16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ch = G.g[y][x];
    if (ch === '.') continue;
    if (FIXED[ch]) { p.d[y * 16 + x] = FIXED[ch]; continue; }
    const lo = ch.toLowerCase(), m = MAT[lo];
    if (!m) continue;
    if (ch !== lo) { p.d[y * 16 + x] = m[1]; continue; }
    const same = (a, b) => G.get(a, b) === ch;
    const top = !same(x, y - 1), left = !same(x - 1, y), bottom = !same(x, y + 1), right = !same(x + 1, y);
    p.d[y * 16 + x] = bottom || (right && !top) ? m[0] : top || left ? m[2] : m[1];
  }
  outline(p, OUT);
  return p;
}

// ---------------------------------------------------------------- shared shapes
const HEART = ['................', '................', '..xxxx....xxxx..', '.xxxxxx..xxxxxx.', '.xxxxxxxxxxxxxx.', '.xxxxxxxxxxxxxx.', '.xxxxxxxxxxxxxx.', '.xxxxxxxxxxxxxx.', '..xxxxxxxxxxxx..', '...xxxxxxxxxx...', '....xxxxxxxx....', '.....xxxxxx.....', '......xxxx......', '.......xx.......'];
const sub = (rows, ch) => rows.map((r) => r.replace(/x/g, ch));
function thermo(fill, level) {
  const G = ig();
  G.rect(5, 1, 4, 10, 'w').rect(4, 9, 6, 5, 'w').rect(3, 10, 8, 3, 'w').set(4, 9, '.').set(9, 9, '.').set(3, 10, '.').set(10, 10, '.').set(3, 12, '.').set(10, 12, '.').set(4, 13, '.').set(9, 13, '.');
  G.set(5, 1, '.').set(8, 1, '.');
  G.rect(6, 2, 2, 9, '3');
  G.rect(6, level, 2, 11 - level, fill.toUpperCase()).rect(5, 10, 4, 3, fill).rect(4, 11, 6, 1, fill);
  for (const y of [3, 5, 7]) G.set(9, y, '1');
  return G;
}
function cloud(G, dy = 0, m = 'w') { G.disc(5, 8.5 + dy, 3, m).disc(8.5, 6.5 + dy, 4, m).disc(12, 8.5 + dy, 2.8, m).rect(4, 8 + dy, 9, 3.5, m); return G; }
function arrowUp(m = 'w') {
  return ig().rows(['................', '.......mm.......', '......mmmm......', '.....mmmmmm.....', '....mmmmmmmm....', '...mmmmmmmmmm...', '..mmmmmmmmmmmm..', '......mmmm......', '......mmmm......', '......mmmm......', '......mmmm......', '......mmmm......', '......mmmm......', '................'].map((r) => r.replace(/m/g, m)), 0, 1);
}
function gear(G, cx, cy, r, m, hole = '3') {
  G.disc(cx, cy, r - 1.2, m);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; G.disc(cx + Math.cos(a) * (r - 0.8), cy + Math.sin(a) * (r - 0.8), 1.3, m); }
  G.disc(cx, cy, r * 0.32, hole);
  return G;
}
function house(roof = 'r', wall = 't') {
  const G = ig();
  G.poly([[1, 8], [8, 1.5], [15, 8]], roof).rect(3, 8, 10, 6, wall).rect(7, 10, 3, 4, 'k').rect(4, 9, 2, 2, 'B').set(11, 3, 's').rect(11, 3, 2, 3, 's');
  return G;
}
function skull(G, ox = 0, oy = 0) {
  return G.rows(['....wwwwww....', '...wwwwwwww...', '..wwwwwwwwww..', '..wwwwwwwwww..', '..w11ww11www..', '..w11ww11www..', '..wwww1wwwww..', '...wwwwwwww...', '....w1w1w1....', '....wwwwww....'], ox + 1, oy + 2);
}
function badge(m, G) { const B = ig().disc(8, 8, 7, m); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (G.g[y][x] !== '.') B.g[y][x] = G.g[y][x]; return B; }

// ---------------------------------------------------------------- icon definitions
const DEF = {
  // stats
  health: () => ig().rows(sub(HEART, 'r')).rect(7, 4, 2, 7, 'W').rect(5, 6, 6, 2, 'W'),
  heart: () => ig().rows(sub(HEART, 'n')).set(3, 4, '2').set(2, 5, '2'),
  hunger: () => ig().rows(['................', '.........ooo....', '.......oooooo...', '......oooooooo..', '.....ooooooooo..', '.....ooooooooo..', '.....ooooooooo..', '......ooooooo...', '.....w.ooooo....', '....www.........', '...www..........', '..www...........', '.wwww...........', '.w.ww...........', '...w............']).set(8, 3, 'Y').set(9, 4, 'Y'),
  thirst: () => ig().rows(['.......b........', '.......b........', '......bbb.......', '......bbb.......', '.....bbbbb......', '....bbbbbbb.....', '....bbbbbbb.....', '...bbbbbbbbb....', '...bbbbbbbbb....', '...bbbbbbbbb....', '...bbbbbbbbb....', '....bbbbbbb.....', '.....bbbbb......'], 1, 1).set(5, 9, '2').set(5, 10, '2').set(6, 11, '2'),
  energy: () => ig().rect(1, 4, 12, 8, 's').rect(13, 6, 2, 4, 's').rect(2, 5, 10, 6, '3').rect(3, 6, 2, 4, 'g').rect(6, 6, 2, 4, 'g').rect(9, 6, 2, 4, 'g'),
  stamina: () => ig().poly([[9, 0.5], [13, 0.5], [9.5, 6], [13, 6], [5, 15.5], [7, 9], [3.5, 9]], 'y'),
  temp_cold: () => thermo('b', 8).line(12, 1, 12, 6, 'i').line(10, 2, 14, 5, 'i').line(10, 5, 14, 2, 'i'),
  temp_hot: () => thermo('r', 3).line(12, 2, 13, 3, 'o').line(13, 3, 12, 4, 'o').line(12, 4, 13, 5, 'o').line(14, 6, 15, 7, 'o').line(15, 7, 14, 8, 'o'),
  temp_ok: () => thermo('g', 6),
  armor: () => ig().rows(['..ssssssssssss..', '..sssssbbsssss..', '..sssssbbsssss..', '..sssssbbsssss..', '..bbbbbbbbbbbb..', '..bbbbbbbbbbbb..', '..sssssbbsssss..', '..sssssbbsssss..', '...ssssbbssss...', '....sssbbsss....', '.....ssbbss.....', '......sbbs......', '.......ss.......'], 0, 1),
  warmth: () => ig().rows(['.......ww.......', '......wwww......', '.......ww.......', '.....oooooo.....', '....oooooooo....', '...oOoOoOoOoo...', '...oooooooooo...', '..ooOoOoOoOooo..', '..oooooooooooo..', '..wwwwwwwwwwww..', '..wWwWwWwWwWww..', '..wwwwwwwwwwww..'], 0, 2),
  // weather
  sun: () => { const G = ig().disc(8, 8, 4.2, 'y'); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; G.line(8 + Math.cos(a) * 5.6 - 0.5, 8 + Math.sin(a) * 5.6 - 0.5, 8 + Math.cos(a) * 7 - 0.5, 8 + Math.sin(a) * 7 - 0.5, 'y'); } return G.set(6, 6, '4'); },
  moon: () => { const G = ig().disc(7.5, 8, 6.2, 'm'); G.disc(11, 5.5, 5.2, '.'); return G.set(12, 11, '2').set(13, 3, '2'); },
  cloud: () => cloud(ig(), 0.5),
  rain: () => { const G = cloud(ig(), -2.5, 'e'); for (const [x, y] of [[4, 12], [8, 12], [12, 12], [6, 14], [10, 14]]) G.line(x, y, x - 1, y + 1, 'b'); return G; },
  storm: () => cloud(ig(), -2.5, 's').poly([[8, 8], [11, 8], [9, 11], [11, 11], [6, 15.5], [7.5, 12], [5.5, 12]], 'y'),
  snow: () => { const G = ig(); G.line(8, 1, 8, 14, 'i', 2).line(2, 4.5, 14, 11.5, 'i', 2).line(2, 11.5, 14, 4.5, 'i', 2); for (const [x, y] of [[6, 1], [10, 1], [6, 15], [10, 15]]) G.set(x, y - (y > 8 ? 1 : 0), 'i'); return G.disc(8, 8, 1.5, 'C'); },
  dust: () => ig().rows(['................', '................', '..tttttttt......', '.........ttt....', '...........tt...', '.tttttttttt.t...', '............t...', '..ttttttttttt...', '................', '....tttttttttt..', '..............t.', '...tttttttt..tt.', '..........ttt...', '................'], 0, 1).set(2, 9, 'T').set(13, 2, 'T'),
  fog: () => ig().rect(2, 3, 10, 2, 'e').rect(4, 6, 11, 2, 'w').rect(1, 9, 11, 2, 'e').rect(5, 12, 9, 2, 'w'),
  // build categories
  cat_basics: () => ig().line(2, 13, 13, 10, 'k', 2).line(2, 10, 13, 13, 'k', 2).poly([[8, 1], [12, 6], [12, 9], [4, 9], [4, 6]], 'o').poly([[8, 4], [10, 7], [10, 9], [6, 9], [6, 7]], 'y').set(8, 7, '4'),
  cat_walls: () => { const G = ig().rect(1, 3, 14, 11, 'o'); for (const y of [5, 8, 11]) G.rect(1, y, 14, 1, '1'); for (const [x, y] of [[5, 3], [11, 3], [3, 6], [9, 6], [5, 9], [11, 9], [3, 12], [9, 12]]) G.rect(x, y, 1, 2, '1'); return G; },
  cat_floors: () => { const G = ig(); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x0 = 3 + i * 3 - j * 1, y0 = 4 + j * 2.5; G.poly([[x0, y0], [x0 + 3, y0], [x0 + 2, y0 + 2.5], [x0 - 1, y0 + 2.5]], (i + j) & 1 ? 'k' : 't'); } return G; },
  cat_furniture: () => ig().rect(4, 1, 2, 13, 'k').rect(4, 1, 8, 2, 'k').rect(4, 4, 8, 1, 'K').rect(4, 7, 9, 2, 'k').rect(11, 9, 2, 5, 'k').rect(5, 9, 1, 5, 'K'),
  cat_decor: () => ig().poly([[4, 9], [12, 9], [11, 15], [5, 15]], 'o').rect(3, 8, 10, 2, 'o').line(8, 8, 8, 3, 'v').disc(5.5, 5, 2.2, 'g').disc(10.5, 4.5, 2.2, 'g').disc(8, 2.5, 1.8, 'g').set(8, 1, 'n'),
  cat_farming: () => ig().ell(8, 13, 7, 2.6, 'u').line(8, 12, 8, 6, 'v').poly([[8, 7], [3, 4], [2, 6], [5, 8]], 'g').poly([[8, 6], [12, 2], [14, 4], [11, 7]], 'g'),
  cat_logistics: () => ig().rect(1, 10, 14, 4, 's').rect(1, 11, 14, 2, '3').set(3, 12, 'S').set(7, 12, 'S').set(11, 12, 'S').rect(4, 3, 8, 7, 'k').rect(4, 5, 8, 1, 'K').rect(7, 3, 2, 7, 'K'),
  cat_production: () => gear(ig(), 8, 8, 7, 'e'),
  cat_power: () => ig().disc(8, 8, 7, 'd').poly([[9, 1.5], [12, 1.5], [9, 7], [12, 7], [6, 14.5], [7, 9.5], [4.5, 9.5]], 'y'),
  cat_defense: () => ig().ell(7, 9, 5, 4, 's').rect(2, 9, 10, 4, 's').rect(10, 7, 5, 2, 'e').rect(3, 13, 2, 2, 'd').rect(9, 13, 2, 2, 'd').set(5, 8, 'R').set(6, 8, 'r'),
  cat_special: () => ig().poly([[8, 0.5], [13, 6], [8, 15.5], [3, 6]], 'c').poly([[8, 0.5], [8, 15.5], [3, 6]], 'C').set(6, 5, '2').set(13, 12, '2').set(2, 12, 'c'),
  // generic actions
  settings: () => gear(ig(), 8, 8, 7, 's'),
  map: () => ig().poly([[1, 3], [5, 1.5], [10, 3], [15, 1.5], [15, 13], [10, 14.5], [5, 13], [1, 14.5]], 't').line(5, 2, 5, 13, 'T').line(10, 3, 10, 14, 'T').set(3, 11, 'r').set(5, 9, 'r').set(7, 8, 'r').set(9, 9, 'r').line(11, 5, 13, 7, 'R').line(13, 5, 11, 7, 'R'),
  journal: () => ig().rect(2, 1, 11, 14, 'k').rect(12, 2, 2, 13, 'W').rect(3, 2, 1, 13, 'K').rect(5, 4, 6, 3, 't').rect(9, 0, 2, 5, 'r'),
  research: () => ig().rect(6, 1, 4, 5, 'w').poly([[6, 5], [10, 5], [14.5, 14], [1.5, 14]], 'w').poly([[4.6, 9], [11.4, 9], [13.4, 13], [2.6, 13]], 'c').set(7, 11, '2').set(9, 10, '2').rect(5, 1, 6, 1, 'e'),
  build: () => ig().line(3, 14, 10, 6, 'k', 2).poly([[6, 4], [10, 0.5], [15, 5.5], [13, 7], [10, 5], [8, 7]], 's'),
  craft: () => ig().line(3, 13, 12, 4, 'e', 2).disc(12.5, 3.5, 2.6, 'e').set(13, 2, '.').set(14, 3, '.').set(13, 3, '.').line(3, 3, 12, 12, 'o', 2).rect(2, 2, 3, 3, 's'),
  bag: () => ig().rect(3, 4, 10, 11, 'k').rect(4, 2, 8, 3, 'k').rect(6, 1, 4, 2, 'K').rect(5, 9, 6, 4, 'K').rect(5, 9, 6, 1, 'k').set(8, 11, 'y').rect(3, 6, 1, 7, 'K').rect(12, 6, 1, 7, 'K'),
  deconstruct: () => ig().line(4, 13, 11, 4, 'r', 2).line(11, 4, 12, 2, 'r', 2).line(12, 2, 14, 3, 'r', 2).line(4, 13, 2, 12, 'r', 2).set(13, 13, 'e').set(12, 12, 'e').set(14, 11, 'e'),
  rotate: () => { const G = ig().ring(8, 8.5, 6.5, 2.3, 'w'); G.rect(8, 7, 8, 4, '.').rect(9, 2, 7, 6, '.'); return G.poly([[9, 0.5], [14.5, 3], [9, 6.5]], 'w'); },
  paint: () => ig().line(2, 14, 7, 9, 'k', 2).rect(7, 6, 3, 3, 's').poly([[8, 6], [12, 1], [15, 4], [10, 9]], 'p').set(14, 5, 'P').set(14, 7, 'P'),
  pipette: () => ig().line(2, 14, 9, 7, 'w', 2).line(9, 7, 11, 5, 'e', 2).disc(12.5, 3.5, 2.4, 'r').set(3, 13, 'C').set(2, 14, 'c').set(4, 12, 'C'),
  close: () => ig().line(3, 3, 12, 12, 'w', 3).line(12, 3, 3, 12, 'w', 3),
  check: () => ig().line(2, 8, 6, 12, 'g', 3).line(6, 12, 13, 3, 'g', 3),
  cross: () => ig().line(3, 3, 12, 12, 'r', 3).line(12, 3, 3, 12, 'r', 3),
  lock: () => ig().ring(8, 6, 4.5, 2, 's').rect(3, 7, 10, 8, 'y').rect(7, 9, 2, 2, '1').rect(7.5, 11, 1, 2, '1').clear(3, 6, 10, 1).rect(3, 6, 2, 1, 's').rect(11, 6, 2, 1, 's'),
  star: () => ig().poly([[8, 0.5], [10, 5.5], [15.5, 5.8], [11.3, 9.3], [12.8, 15], [8, 11.8], [3.2, 15], [4.7, 9.3], [0.5, 5.8], [6, 5.5]], 'y').set(7, 4, '4'),
  arrow_up: () => arrowUp(),
  arrow_right: () => arrowUp().rot(),
  arrow_down: () => arrowUp().rot().rot(),
  arrow_left: () => arrowUp().rot().rot().rot(),
  plus: () => ig().rect(6, 2, 4, 12, 'w').rect(2, 6, 12, 4, 'w'),
  minus: () => ig().rect(2, 6, 12, 4, 'w'),
  sound_on: () => ig().rect(1, 5, 4, 6, 'w').poly([[4, 5], [9, 1], [9, 15], [4, 11]], 'w').ring(9, 8, 4.5, 1.2, 'e').ring(9, 8, 7, 1.2, 'e').rect(5, 0, 5, 16, '.').rect(4, 5, 5, 6, 'w').poly([[4, 5], [9, 1], [9, 15], [4, 11]], 'w').rect(1, 5, 4, 6, 'w'),
  sound_off: () => ig().rect(1, 5, 4, 6, 'w').poly([[4, 5], [9, 1], [9, 15], [4, 11]], 'w').line(10, 5, 14, 11, 'r', 2).line(14, 5, 10, 11, 'r', 2),
  pause: () => ig().rect(3, 2, 4, 12, 'w').rect(9, 2, 4, 12, 'w'),
  play: () => ig().poly([[3, 1.5], [14, 8], [3, 14.5]], 'w'),
  home: () => house(),
  flag: () => ig().rect(2, 1, 2, 14, 's').poly([[4, 1], [14, 3.5], [10, 5.5], [14, 8], [4, 9]], 'r').rect(1, 14, 4, 1, 's'),
  skull: () => skull(ig()),
  dog: () => ig().rows(['....kk.....kk...', '...kKk.....kKk..', '...kKkkkkkkkKk..', '...kkkkkkkkkkk..', '...kk1kkkk1kkk..', '...kkkkkkkkkkk..', '....kkktttkkk...', '....kkttttt.....', '.....kt111t.....', '......tttt......', '.......rr.......', '.......rr.......'], 0, 2),
  person: () => ig().disc(8, 5, 3.4, 't').rect(5, 2, 6, 2, 'K').rect(2, 10, 12, 5, 'b').disc(8, 11, 4.5, 'b').rect(2, 14, 12, 1, 'b').rect(7, 9, 2, 2, 't'),
  trade: () => ig().rect(2, 3, 9, 3, 'g').poly([[10, 0.5], [15, 4.5], [10, 8.5]], 'g').rect(5, 10, 9, 3, 'o').poly([[6, 7.5], [1, 11.5], [6, 15.5]], 'o'),
  radio: () => ig().line(4, 6, 2, 0, 's').rect(1, 6, 14, 9, 'k').rect(2, 7, 6, 7, 'K').rect(9, 8, 5, 3, '3').set(10, 9, 'y').set(11, 9, 'Y').disc(11.5, 12.5, 1.4, 'e').rows(['1.1.1', '.1.1.', '1.1.1', '.1.1.', '1.1.1'], 2, 8),
  power: () => { const G = ig().ring(8, 8.5, 6.5, 2.3, 'c'); G.rect(6, 0, 4, 8, '.'); return G.rect(7, 1, 2, 8, 'c'); },
  clock: () => ig().disc(8, 8, 7, 's').disc(8, 8, 5.6, 'w').rect(7, 4, 1, 5, '1').rect(8, 8, 3, 1, '1').set(8, 3, 'S').set(13, 8, 'S').set(8, 13, 'S').set(3, 8, 'S'),
  warning: () => ig().poly([[8, 0.5], [15.5, 14.5], [0.5, 14.5]], 'y').rect(7, 5, 2, 5, '1').rect(7, 11, 2, 2, '1'),
  info: () => ig().disc(8, 8, 7, 'b').rect(7, 3, 2, 2, 'W').rect(7, 6, 2, 7, 'W').rect(6, 6, 1, 1, 'W').rect(6, 12, 4, 1, 'W'),
  sleep: () => ig().rows(['iiiiiii', '....ii.', '...ii..', '..ii...', '.ii....', 'iiiiiii'], 1, 6).rows(['iiiii', '..ii.', '.ii..', 'iiiii'], 9, 1).set(13, 8, 'I').set(14, 9, 'I').set(13, 10, 'I'),
  eye: () => ig().ell(8, 8, 7.2, 4.3, 'w').disc(8, 8, 3.4, 'b').disc(8, 8, 1.6, '3').set(7, 6, '2'),
  hand: () => ig().rect(4, 7, 8, 7, 't').rect(4, 2, 2, 6, 't').rect(6, 1, 2, 7, 't').rect(8, 1, 2, 7, 't').rect(10, 3, 2, 5, 't').line(1, 7, 4, 10, 't', 2).rect(5, 14, 6, 1, 't'),
  target: () => ig().ring(8, 8, 7, 1.5, 'r').ring(8, 8, 4, 1.4, 'r').disc(8, 8, 1.3, 'r').rect(7, 0, 2, 3, 'w').rect(7, 13, 2, 3, 'w').rect(0, 7, 3, 2, 'w').rect(13, 7, 3, 2, 'w'),
  fire: () => ig().poly([[8, 0.5], [13, 6], [14, 11], [11, 15], [5, 15], [2, 11], [3, 6], [5, 8], [6, 3]], 'o').poly([[8, 5], [11, 10], [10, 14], [6, 14], [5, 10]], 'y').disc(8, 12, 1.5, '4'),
  leaf: () => ig().poly([[2, 14], [3, 6], [8, 2], [15, 1], [14, 8], [10, 13]], 'g').line(2, 14, 11, 5, 'V').line(6, 10, 5, 7, 'V').line(9, 7, 11, 9, 'V'),
  noise: () => ig().disc(3, 8, 2, 'o').ring(3, 8, 7, 1.4, 'y').ring(3, 8, 11.5, 1.4, 'y').rect(0, 0, 4, 16, '.').disc(3, 8, 2, 'o').line(13, 2, 15, 4, 'y').line(13, 14, 15, 12, 'y'),
  waypoint: () => ig().poly([[8, 0.5], [13.5, 6], [8, 11.5], [2.5, 6]], 'y').disc(8, 6, 1.6, '1').rect(7, 11, 2, 4, 's'),
  compass: () => ig().disc(8, 8, 7, 's').disc(8, 8, 5.6, 'm').poly([[8, 2], [10, 8], [6, 8]], 'r').poly([[6, 8], [10, 8], [8, 14]], 'e').set(8, 8, '1'),
  save: () => ig().rect(1, 1, 14, 14, 'b').rect(4, 1, 7, 5, 'e').rect(8, 2, 2, 3, '3').rect(3, 8, 10, 6, 'w').rect(4, 10, 8, 1, 'S').rect(4, 12, 6, 1, 'S').set(14, 1, '.'),
  trash: () => ig().rect(2, 3, 12, 2, 's').rect(6, 1, 4, 2, 's').poly([[3, 5], [13, 5], [12, 15], [4, 15]], 'e').rect(6, 7, 1, 6, 'S').rect(9, 7, 1, 6, 'S'),
  sort: () => ig().rect(1, 2, 8, 2, 'w').rect(1, 6, 6, 2, 'w').rect(1, 10, 4, 2, 'w').rect(11, 2, 2, 9, 'y').poly([[8.5, 10], [15.5, 10], [12, 14.5]], 'y'),
  filter: () => ig().poly([[1, 2], [15, 2], [9.5, 8.5], [9.5, 14.5], [6.5, 12.5], [6.5, 8.5]], 'w'),
  coin: () => ig().disc(8, 8, 7, 'y').ring(8, 8, 5.6, 1, 'Y').rows(['.ooo', 'o...', '.oo.', '...o', 'ooo.'], 6, 5),
  notes: () => ig().rect(2, 2, 10, 13, 'w').rect(4, 5, 6, 1, 'S').rect(4, 8, 6, 1, 'S').rect(4, 11, 4, 1, 'S').rect(2, 1, 10, 2, 'r').line(9, 13, 14, 4, 'y', 2).set(9, 13, '1').set(14, 4, 'n'),
  // map markers
  mk_home: () => badge('g', ig().poly([[3, 8], [8, 3], [13, 8]], 'W').rect(5, 8, 6, 5, 'W').rect(7, 10, 2, 3, 'v')),
  mk_camp: () => ig().poly([[8, 1], [15, 14], [1, 14]], 'o').poly([[8, 6], [11, 14], [5, 14]], '1').line(8, 1, 8, 0, 'k').rect(0, 14, 16, 1, 'k'),
  mk_raider: () => badge('r', skull(ig(), 0, 0)),
  mk_cache: () => ig().rect(2, 5, 12, 9, 'k').rect(2, 5, 12, 3, 'K').rect(7, 7, 2, 3, 'y').line(3, 9, 12, 13, '1').line(12, 9, 3, 13, '1'),
  mk_lore: () => ig().rect(3, 1, 10, 14, 'd').rect(4, 2, 8, 10, 'c').rect(5, 4, 6, 1, 'C').rect(5, 6, 4, 1, 'C').rect(5, 8, 5, 1, 'C').set(5, 3, '2').disc(8, 13.5, 0.9, 'e'),
  mk_town: () => badge('y', ig().poly([[7, 7.5], [11, 3], [15, 7.5]], 'R').rect(8, 7, 6, 6, 'T').rect(10, 8, 2, 2, 'b').poly([[1, 9.5], [4.5, 6], [8, 9.5]], 'O').rect(2, 9, 5, 4, 'W').rect(4, 10, 1, 3, 'k').rect(1, 13, 14, 1, 'k')),
  mk_trader: () => badge('y', ig().rows(['.oooo.', 'o.....', '.ooo..', '....o.', 'oooo..'], 5, 5).rect(7, 3, 2, 10, 'O')),
  mk_player: () => ig().poly([[8, 0.5], [15, 15], [8, 11], [1, 15]], 'w').poly([[8, 4], [12, 13], [8, 10.5]], 'b'),
  mk_pin: () => ig().disc(8, 6, 5.5, 'r').poly([[3.5, 8], [12.5, 8], [8, 15.5]], 'r').disc(8, 6, 2, 'W'),
  mk_ruin: () => ig().rect(2, 5, 5, 10, 's').rect(9, 2, 5, 13, 'e').clear(9, 2, 2, 2).clear(13, 2, 1, 4).clear(2, 5, 2, 1).rect(3, 7, 2, 2, '3').rect(10, 5, 2, 2, '3').rect(10, 9, 2, 2, '3').rect(1, 14, 14, 1, 'v'),
  mk_terminal: () => ig().rect(1, 2, 14, 10, 'd').rect(2, 3, 12, 8, 'c').rect(3, 4, 7, 1, 'C').rect(3, 6, 5, 1, 'C').rect(3, 8, 8, 1, 'C').rect(6, 12, 4, 2, 's').rect(4, 14, 8, 1, 's'),
};

export const UI_ICON_NAMES = Object.keys(DEF);
export function registerUiIcons(S) {
  for (const [name, fn] of Object.entries(DEF)) S.add('ui:' + name, render(fn()), 0, 0);
}
