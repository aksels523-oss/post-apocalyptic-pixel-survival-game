// Ore deposit overlays ore:<oreKey>:<v> (v 0..2), 16x16, anchor (0,0), drawn over ground on
// deposit tiles. Each is a cluster of shaded lumps kept off the tile border (so neighbouring
// deposit tiles never cut a lump) with soft contact shadows; tiled together they read as a patch.
import { P, PA, buf, toPx, cset, cblend, rng } from './terrain_lib.js';

// Draws a rounded lump (ellipse) lit from the top-left. ramp = [outline, dark, mid, light, glint].
function lump(a, cx, cy, rx, ry, ramp, r, opts = {}) {
  const [ol, dk, md, lt, gl] = ramp.map(P);
  // contact shadow
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry) + 2; y++) for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 2; x++) {
    const dx = (x + 0.5 - cx - 0.8) / (rx + 0.6), dy = (y + 0.5 - cy - 1.2) / (ry + 0.4);
    if (dx * dx + dy * dy <= 1) cblend(a, 16, 16, x, y, PA('#140c18', 0.22));
  }
  const inside = (x, y) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; return dx * dx + dy * dy <= 1; };
  for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
    if (!inside(x, y)) { if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) cset(a, 16, 16, x, y, ol); continue; }
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    const lit = -(nx * 0.7 + ny * 0.9);
    let c = lit > 0.55 ? lt : lit > -0.25 ? md : dk;
    if (opts.facet && ((x + y * 2) % 5 === 0) && c === md) c = dk;
    cset(a, 16, 16, x, y, c);
  }
  if (gl) { const gx = Math.round(cx - rx * 0.45), gy = Math.round(cy - ry * 0.5); cset(a, 16, 16, gx, gy, gl); }
}
// Small speck/nugget pixels inside existing lump pixels.
function specks(a, r, n, cols, test) {
  const cs = cols.map(P);
  for (let k = 0, tries = 0; k < n && tries < 200; tries++) {
    const x = 2 + Math.floor(r() * 12), y = 2 + Math.floor(r() * 12);
    if (!test(a[y * 16 + x])) continue;
    a[y * 16 + x] = cs[k % cs.length]; k++;
  }
}
// Lump layouts per variant: [cx, cy, rx, ry]
const LAYOUT = [
  [[5, 5.5, 3, 2.5], [11, 8, 2.6, 2.2], [6, 11.5, 2.2, 1.8], [12, 3.5, 1.6, 1.3]],
  [[9, 5, 3.2, 2.6], [4.5, 10, 2.5, 2.1], [11.5, 11.5, 2.2, 1.8], [3.5, 3.5, 1.4, 1.2]],
  [[7.5, 8, 3.4, 2.8], [3.5, 4, 1.8, 1.5], [12.5, 4.5, 1.8, 1.6], [12, 12.5, 1.7, 1.4]],
];

export function registerOres(S) {
  const ink = 'ink1';
  const defs = {
    iron: (a, r, L) => {
      for (const [x, y, rx, ry] of L) lump(a, x, y, rx, ry, [ink, 'rust1', 'rust2', 'rust3', 'rust4'], r);
      specks(a, r, 4, ['stn2', 'rust0'], (c) => c === P('rust2'));
    },
    copper: (a, r, L) => {
      L.forEach(([x, y, rx, ry], k) => lump(a, x, y, rx, ry, k % 2 ? [ink, '#2a5e52', '#3f8f7a', '#5fc2a2', '#b6fff0'] : [ink, 'rust1', 'rust2', 'rust3', 'amb3'], r));
      specks(a, r, 5, ['#5fc2a2', 'rust4'], (c) => c === P('rust2') || c === P('#3f8f7a'));
    },
    coal: (a, r, L) => {
      for (const [x, y, rx, ry] of L) lump(a, x, y, rx, ry, ['ink0', 'ink0', 'ink1', 'stn0', 'stn4'], r, { facet: true });
      specks(a, r, 5, ['stn3', 'stn2'], (c) => c === P('ink1'));
    },
    stone: (a, r, L) => {
      for (const [x, y, rx, ry] of L) lump(a, x, y, rx + 0.3, ry - 0.2, ['con0', 'con1', 'con3', 'con4', null], r);
      specks(a, r, 3, ['con2'], (c) => c === P('con3'));
    },
    oil: (a, r, L, v) => {
      // glossy puddle with a rainbow sheen arc
      const [x0, y0] = [[8, 8], [7.5, 7], [8.5, 8.5]][v];
      const shape = (x, y) => { const dx = (x + 0.5 - x0) / 5.6, dy = (y + 0.5 - y0) / 4.2; const w = Math.sin(x * 1.3 + v) * 0.08 + Math.cos(y * 1.1 + v * 2) * 0.08; return dx * dx + dy * dy <= 1 + w; };
      for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
        if (shape(x, y)) a[y * 16 + x] = P(shape(x, y - 2) ? 'ink0' : 'ink1');
        else if (shape(x - 1, y - 1) || shape(x, y - 1)) a[y * 16 + x] = PA('#241a22', 0.45);
      }
      const arc = ['pur3', 'blu3', 'tech3', 'yel3', 'amb2'].map(P);
      for (let k = 0; k < 5; k++) {
        const ang = 3.6 + k * 0.28, rr = 3.2;
        const x = Math.round(x0 + Math.cos(ang) * rr * 1.25), y = Math.round(y0 + Math.sin(ang) * rr);
        if (shape(x, y)) a[y * 16 + x] = arc[k];
      }
      a[Math.round(y0 - 2) * 16 + Math.round(x0 + 2)] = P('#e8d8f0');
      // second droplet
      const dx = [3, 12, 3][v], dy = [12, 12, 4][v];
      for (const [px, py, c] of [[dx, dy, 'ink1'], [dx + 1, dy, 'ink0'], [dx, dy + 1, 'ink0'], [dx + 1, dy + 1, 'ink0'], [dx, dy - 1, null]]) if (c) a[py * 16 + px] = P(c);
      a[dy * 16 + dx] = P('pur2');
    },
    relic: (a, r, L, v) => {
      // half-buried old-tech shards with glowing cyan seams
      const sh = [[[3, 4, 6, 3], [9, 9, 5, 4]], [[2, 8, 5, 4], [8, 3, 6, 3]], [[4, 3, 4, 4], [9, 8, 5, 5]]][v];
      for (const [x0, y0, w, h] of sh) {
        for (let y = y0 - 1; y <= y0 + h + 1; y++) for (let x = x0 - 1; x <= x0 + w + 1; x++) cblend(a, 16, 16, x, y, PA('#48d8c8', 0.18));
        for (let y = y0 + 1; y <= y0 + h + 1; y++) for (let x = x0 + 1; x <= x0 + w; x++) cblend(a, 16, 16, x, y, PA('#140c18', 0.25));
        for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
          const edge = y === y0 || x === x0, edge2 = y === y0 + h - 1 || x === x0 + w - 1;
          a[y * 16 + x] = P(edge ? 'stn3' : edge2 ? 'stn0' : 'stn1');
        }
        // glowing seam + core
        const gy = y0 + Math.floor(h / 2);
        for (let x = x0 + 1; x < x0 + w - 1; x++) a[gy * 16 + x] = P(x === x0 + 1 ? 'tech4' : 'tech3');
        a[(gy - 1) * 16 + x0 + w - 2] = P('tech2');
        // dirt burying the lower part
        for (let x = x0; x < x0 + w; x++) if ((x + v) % 3) a[(y0 + h - 1) * 16 + x] = P('dirt1');
      }
    },
    sand: (a, r, L) => {
      for (const [x, y, rx, ry] of L) lump(a, x, y, rx + 0.4, ry - 0.3, ['sand1', 'sand2', 'sand3', 'sand4', null], r);
      specks(a, r, 3, ['sand2'], (c) => c === P('sand3'));
    },
  };
  for (const [key, fn] of Object.entries(defs)) {
    for (let v = 0; v < 3; v++) {
      const a = buf();
      fn(a, rng(4000 + v * 17 + key.length * 131), LAYOUT[v], v);
      S.add(`ore:${key}:${v}`, toPx(a));
    }
  }
}
