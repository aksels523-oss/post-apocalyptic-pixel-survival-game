// A* pathfinding on the tile grid inside a square window around the start.
// cost(x, y) -> extra cost >= 0 to enter the tile, or Infinity if impassable.
// Returns an array of tile coords [[x,y], ...] from the first step to the goal (excluding start),
// or null. opts: { radius=40, maxNodes=4000, near=0 (stop within this distance of the goal),
// diag=true, partial=false (when the goal can't be reached, or lies past the radius, return the
// path to the closest tile found instead of null) }.
const R_MAX = 64;
const SIZE = R_MAX * 2 + 1;
const N = SIZE * SIZE;
const g = new Float32Array(N), f = new Float32Array(N), from = new Int32Array(N), stamp = new Uint32Array(N), closed = new Uint32Array(N);
let curStamp = 1;
const heap = new Int32Array(N); let hn = 0;
function push(i) {
  let k = hn++; heap[k] = i;
  while (k > 0) { const p = (k - 1) >> 1; if (f[heap[p]] <= f[heap[k]]) break; const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; }
}
function pop() {
  const top = heap[0]; heap[0] = heap[--hn];
  let k = 0;
  for (;;) {
    const l = k * 2 + 1, r = l + 1; let m = k;
    if (l < hn && f[heap[l]] < f[heap[m]]) m = l;
    if (r < hn && f[heap[r]] < f[heap[m]]) m = r;
    if (m === k) break;
    const t = heap[m]; heap[m] = heap[k]; heap[k] = t; k = m;
  }
  return top;
}
const DX = [1, 0, -1, 0, 1, -1, -1, 1], DY = [0, 1, 0, -1, 1, 1, -1, -1];

export function findPath(sx, sy, tx, ty, cost, opts = {}) {
  sx = Math.floor(sx); sy = Math.floor(sy); tx = Math.floor(tx); ty = Math.floor(ty);
  const R = Math.min(R_MAX, opts.radius || 40), maxNodes = opts.maxNodes || 4000, near = opts.near || 0, diag = opts.diag !== false;
  if (Math.abs(tx - sx) > R || Math.abs(ty - sy) > R) {
    if (!opts.partial) return null;
    // a far goal: head for the edge of the search area on the way there (raiders spawn past it)
    const k = (R - 1) / Math.max(Math.abs(tx - sx), Math.abs(ty - sy));
    tx = sx + Math.round((tx - sx) * k); ty = sy + Math.round((ty - sy) * k);
  }
  if (sx === tx && sy === ty) return [];
  curStamp++; if (curStamp > 0xfffffff0) { stamp.fill(0); closed.fill(0); curStamp = 1; }
  const ox = sx - R_MAX, oy = sy - R_MAX;
  const idx = (x, y) => (y - oy) * SIZE + (x - ox);
  const h = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return (dx + dy) + (diag ? (1.4142 - 2) * Math.min(dx, dy) : 0); };
  hn = 0;
  const s = idx(sx, sy);
  stamp[s] = curStamp; g[s] = 0; f[s] = h(sx, sy); from[s] = -1; push(s);
  let expanded = 0, best = s, bestH = f[s];
  while (hn > 0) {
    const cur = pop();
    if (closed[cur] === curStamp) continue;
    closed[cur] = curStamp;
    const cx = (cur % SIZE) + ox, cy = Math.floor(cur / SIZE) + oy;
    const hc = h(cx, cy);
    if (hc < bestH) { bestH = hc; best = cur; }
    if ((cx === tx && cy === ty) || (near > 0 && Math.hypot(cx - tx, cy - ty) <= near)) return build(cur, ox, oy);
    if (++expanded > maxNodes) break;
    for (let d = 0; d < (diag ? 8 : 4); d++) {
      const nx = cx + DX[d], ny = cy + DY[d];
      if (Math.abs(nx - sx) > R || Math.abs(ny - sy) > R) continue;
      const ni = idx(nx, ny);
      if (closed[ni] === curStamp) continue;
      let c = cost(nx, ny);
      if (c === Infinity && !(nx === tx && ny === ty && opts.goalSolidOk)) continue;
      if (c === Infinity) c = 0;
      if (d >= 4) { // no corner cutting
        if (cost(cx + DX[d], cy) === Infinity || cost(cx, cy + DY[d]) === Infinity) continue;
      }
      const ng = g[cur] + (d >= 4 ? 1.4142 : 1) + c;
      if (stamp[ni] !== curStamp || ng < g[ni]) {
        stamp[ni] = curStamp; g[ni] = ng; f[ni] = ng + h(nx, ny); from[ni] = cur; push(ni);
      }
    }
  }
  if (opts.partial && best !== s) return build(best, ox, oy);
  return null;
}
function build(i, ox, oy) {
  const out = [];
  while (from[i] !== -1) { out.push([(i % SIZE) + ox, Math.floor(i / SIZE) + oy]); i = from[i]; }
  out.reverse();
  return out;
}

// Standard walking cost for an entity in the world.
// who.opensDoors (the player, settlers): a closed door is a way through, as they open it on arrival.
export function walkCost(world, who = null) {
  const doors = !!(who && who.opensDoors);
  return (x, y) => {
    if (!world.isLoaded(x, y)) return Infinity;
    if (world.isSolid(x, y, who)) return doors && world.isDoor(x, y) ? 0.4 : Infinity;
    const sp = world.speedAt(x, y);
    return sp > 0 ? (1 / sp - 1) * 0.8 + (world.isWater(x, y) ? 0.6 : 0) : Infinity;
  };
}
