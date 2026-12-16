// Ore deposit patches on a jittered global grid (~1 per 100x100 tiles) + the guaranteed
// iron / copper / coal / stone deposits around spawn (from the plan). Richer toward the centre.
import { hash2 } from '../util/rng.js';
import { ORE, ORE_BY_ID } from '../data/ores.js';
import { Memo, K2, hf } from './gen_util.js';
import { BI } from './gen_fields.js';

const OS = 100;
const W = {
  [BI.meadow]: [['iron', 3], ['copper', 2], ['coal', 2], ['stone', 3]],
  [BI.city]: [['iron', 2], ['copper', 3], ['coal', 1], ['stone', 2], ['relic', 0.35]],
  [BI.suburbs]: [['iron', 2], ['copper', 2], ['coal', 2], ['stone', 2]],
  [BI.forest_dead]: [['coal', 4], ['iron', 2], ['stone', 2], ['copper', 1]],
  [BI.wasteland]: [['oil', 3], ['sand', 3], ['iron', 2], ['copper', 2], ['stone', 1], ['coal', 1]],
  [BI.canyons]: [['iron', 3], ['copper', 3], ['coal', 2], ['stone', 2], ['relic', 0.5]],
  [BI.pines]: [['coal', 3], ['iron', 3], ['stone', 3], ['copper', 1]],
  [BI.tundra]: [['iron', 2], ['coal', 2], ['stone', 2], ['relic', 1], ['copper', 1]],
};

export function makeOres(ctx) {
  const S = ctx.seed;
  const memo = new Memo(40000);
  const plan = ctx.plan.ores.map((p, n) => ({ x: p.x, y: p.y, r: p.r, ore: ORE[p.type], id: 'Q' + n }));
  function cell(i, j) {
    const k = K2(i, j);
    let d = memo.get(k);
    if (d !== undefined) return d;
    d = null;
    const h = hash2(i, j, S ^ 0x03e5);
    const x = i * OS + 14 + (h % (OS - 28)), y = j * OS + 14 + ((h >>> 11) % (OS - 28));
    if (x * x + y * y > 40 * 40 && hf(i, j, S ^ 0x03e6) < 0.8) {
      const list = W[ctx.fields.biomeIdAt(x, y)];
      let tot = 0;
      for (const e of list) tot += e[1];
      let q = hf(i, j, S ^ 0x03e7) * tot, key = list[0][0];
      for (const e of list) { q -= e[1]; if (q <= 0) { key = e[0]; break; } }
      const u = hf(i, j, S ^ 0x03e8);
      const r = key === 'oil' ? 2.5 + 2 * u : key === 'sand' ? 4.5 + 4 * u : key === 'relic' ? 2 + 1.5 * u : 3.5 + 3.5 * u;
      d = { x, y, r, ore: ORE[key], id: 'D' + i + '_' + j };
    }
    return memo.set(k, d);
  }
  const hit = (d, xa, ya, xb, yb) => d.x + d.r * 1.3 >= xa && d.x - d.r * 1.3 <= xb && d.y + d.r * 1.3 >= ya && d.y - d.r * 1.3 <= yb;
  function near(xa, ya, xb, yb, out = []) {
    out.length = 0;
    for (let j = Math.floor((ya - 12) / OS); j <= Math.floor((yb + 12) / OS); j++)
      for (let i = Math.floor((xa - 12) / OS); i <= Math.floor((xb + 12) / OS); i++) {
        const d = cell(i, j);
        if (d && hit(d, xa, ya, xb, yb)) out.push(d);
      }
    for (const d of plan) if (hit(d, xa, ya, xb, yb)) out.push(d);
    return out;
  }
  const res = { ore: 0, amt: 0 };
  // deposit at a tile (fd = per-tile detail noise, roughens the outline)
  function at(x, y, list, fd) {
    res.ore = 0; res.amt = 0;
    for (let n = 0; n < list.length; n++) {
      const d = list[n];
      const dx = x - d.x, dy = y - d.y, d2 = dx * dx + dy * dy, lim = d.r * 1.3;
      if (d2 > lim * lim) continue;
      const q = Math.sqrt(d2) / (d.r * (1 + 0.25 * fd));
      if (q >= 1) continue;
      const [mn, mx] = ORE_BY_ID[d.ore].amount;
      let a = Math.round((mn + (mx - mn) * Math.pow(1 - q, 1.2)) * (0.85 + 0.3 * hf(x, y, S ^ 0x03e9)));
      a = a < mn ? mn : a > mx ? mx : a;
      if (a > res.amt) { res.ore = d.ore; res.amt = a; }
    }
    return res;
  }
  return { near, at, plan };
}
