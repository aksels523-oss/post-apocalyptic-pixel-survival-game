// A 32x32 chunk of world tiles. Layers are typed arrays indexed by i = ly*32 + lx.
import { CHUNK, CHUNK_AREA } from '../config.js';

export const LAYERS = [
  ['ground', Uint8Array], ['life', Uint8Array], ['block', Uint8Array], ['bhp', Uint16Array], ['bdata', Uint8Array],
  ['obj', Uint8Array], ['odata', Uint8Array], ['floor', Uint8Array], ['fpaint', Uint8Array],
  ['ore', Uint8Array], ['oreAmt', Uint16Array], ['biome', Uint8Array],
];

export class Chunk {
  constructor(cx, cy) {
    this.cx = cx; this.cy = cy;
    this.x0 = cx * CHUNK; this.y0 = cy * CHUNK;
    for (const [name, T] of LAYERS) this[name] = new T(CHUNK_AREA);
    this.sid = new Int32Array(CHUNK_AREA);   // structure ids (not saved: rebuilt from structures)
    this.modified = false;   // differs from generated state -> must be saved
    this.dirty = false;      // changed since last save
    this.gen = false;        // terrain generated
    this.activated = false;  // worldgen structures/entities spawned into the world
    this.rev = 0;            // bumps on any visual change (render cache key)
    this.grev = 0;           // bumps when the cached ground image must be redrawn
    this.lastTick = 0;       // world time of last random-tick catch-up
  }
  idx(lx, ly) { return ly * CHUNK + lx; }
}
