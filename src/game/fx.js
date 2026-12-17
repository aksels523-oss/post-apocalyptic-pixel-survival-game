// Small world effects: particles, hit sparks, smoke, floating numbers/words in a crisp 3x5 pixel
// font (drawn into the art-pixel buffer, so it stays sharp at any zoom).
import { makeCanvas } from '../art/core.js';
import { TILE } from '../config.js';

const GLYPHS = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', '+': '000010111010000', '-': '000000111000000', '!': '010010010000010', '?': '110001010000010',
  '.': '000000000000010', ':': '000010000010000', '/': '001001010100100', '%': '101001010100101', "'": '010010000000000',
  ' ': '000000000000000', ',': '000000000010100', '<': '001010100010001', '>': '100010001010100', '*': '000101010101000',
  '♥': '000101111111010', 'z': '000111001010111',
};
const OUTLINE = '#241a22';
const textCache = new Map();
// Pre-rendered pixel text (with 1px outline). Returns a canvas.
export function pixelText(str, color = '#ffffff') {
  const key = str + '|' + color;
  let c = textCache.get(key);
  if (c) return c;
  const s = String(str).toUpperCase();
  const w = s.length * 4 + 1, h = 7;
  c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const plot = (col, ox, oy) => {
    g.fillStyle = col;
    for (let i = 0; i < s.length; i++) {
      const gl = GLYPHS[s[i]] || GLYPHS['?'];
      for (let k = 0; k < 15; k++) if (gl[k] === '1') g.fillRect(1 + i * 4 + (k % 3) + ox, 1 + Math.floor(k / 3) + oy, 1, 1);
    }
  };
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1]]) plot(OUTLINE, dx, dy);
  plot(color, 0, 0);
  if (textCache.size > 400) textCache.clear();
  textCache.set(key, c);
  return c;
}

export class Fx {
  constructor(game) {
    this.game = game;
    this.parts = [];   // {x,y,z,vx,vy,vz,life,max,color,size,grav,fade}
    this.texts = [];   // {x,y,z,vz,life,max,img}
  }
  clear() { this.parts.length = 0; this.texts.length = 0; }
  _add(p) { if (this.parts.length < 600) this.parts.push(p); }
  // Generic burst of debris (tile coords)
  burst(x, y, color = '#a08060', n = 8, opts = {}) {
    const rng = this.game.rng;
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, sp = (opts.speed || 2.2) * (0.4 + rng() * 0.8);
      this._add({ x, y, z: opts.z ?? 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: 20 + rng() * 30, life: 0, max: 0.45 + rng() * 0.4,
        color: Array.isArray(color) ? color[(rng() * color.length) | 0] : color, size: rng() < 0.3 ? 2 : 1, grav: 120, fade: false });
    }
  }
  hitSpark(x, y, color = '#fff2c8') {
    const rng = this.game.rng;
    for (let i = 0; i < 4; i++) {
      const a = rng() * Math.PI * 2;
      this._add({ x, y, z: 6, vx: Math.cos(a) * 3, vy: Math.sin(a) * 2, vz: 10 + rng() * 20, life: 0, max: 0.18 + rng() * 0.12, color, size: 1, grav: 60, fade: false });
    }
  }
  // Rising smoke/steam puff
  puff(x, y, color = 'rgba(200,196,190,0.55)', n = 1, z = 10) {
    const rng = this.game.rng;
    for (let i = 0; i < n; i++) this._add({ x: x + (rng() - 0.5) * 0.3, y, z, vx: (rng() - 0.5) * 0.3, vy: 0, vz: 7 + rng() * 5, life: 0, max: 1.2 + rng() * 0.8, color, size: 2, grav: -2, fade: true });
  }
  // Water splash / dust ring
  splash(x, y, color = '#9fd3e6') { this.burst(x, y, color, 6, { speed: 1.5, z: 1 }); }
  number(x, y, value, color = '#ffe9a8') { this.text(x, y, String(value), color); }
  text(x, y, str, color = '#ffffff', life = 1.1) {
    if (this.texts.length > 60) this.texts.shift();
    // stack texts that start at the same spot
    let z = 0;
    for (const t of this.texts) if (Math.abs(t.x - x) < 0.6 && Math.abs(t.y - y) < 0.6 && t.life < 0.25) z += 6;
    this.texts.push({ x: x + (this.game.rng() - 0.5) * 0.3, y, z, vz: 14, life: 0, max: life, img: pixelText(str, color) });
  }
  update(dt) {
    const P = this.parts;
    let w = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vz -= p.grav * dt; p.z += p.vz * dt;
      if (p.z < 0 && p.grav > 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
      P[w++] = p;
    }
    P.length = w;
    const T = this.texts;
    w = 0;
    for (let i = 0; i < T.length; i++) {
      const t = T[i]; t.life += dt;
      if (t.life >= t.max) continue;
      t.z += t.vz * dt; t.vz *= Math.exp(-dt * 3);
      T[w++] = t;
    }
    T.length = w;
  }
  draw(r) {
    const ctx = r.ctx, ox = r.ox, oy = r.oy;
    for (const p of this.parts) {
      const a = p.fade ? 1 - p.life / p.max : p.life > p.max * 0.7 ? 1 - (p.life - p.max * 0.7) / (p.max * 0.3) : 1;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x * TILE + ox), Math.round(p.y * TILE + oy - p.z), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  // Texts are drawn after lighting so they stay readable at night.
  drawTexts(r) {
    const ctx = r.ctx;
    for (const t of this.texts) {
      const a = t.life > t.max * 0.65 ? 1 - (t.life - t.max * 0.65) / (t.max * 0.35) : 1;
      ctx.globalAlpha = Math.max(0, a);
      ctx.drawImage(t.img, Math.round(t.x * TILE + r.ox - t.img.width / 2), Math.round(t.y * TILE + r.oy - t.z - 4));
    }
    ctx.globalAlpha = 1;
  }
}
