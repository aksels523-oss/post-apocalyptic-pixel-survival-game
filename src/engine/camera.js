// Camera: integer pixel-art scaling. The world is rendered at "art pixel" resolution into a small
// buffer (vw x vh) that is blitted to the screen canvas scaled by `scale` device pixels per art pixel.
import { TILE } from '../config.js';
import { clamp } from '../util/math.js';

export class Camera {
  constructor() {
    this.x = 0; this.y = 0;          // view centre in world art-pixels
    this.scale = 4;                  // device px per art px (integer)
    this.cw = 1; this.ch = 1;        // screen canvas size in device px
    this.dpr = 1;
    this.vw = 1; this.vh = 1;        // view size in art px
    this.left = 0; this.top = 0;     // integer art-px origin of the view
    this.shakeT = 0; this.shakeA = 0; this.sx = 0; this.sy = 0;
    this.minScale = 1; this.maxScale = 8;
    this.userZoom = 0;               // steps relative to the default scale
    this._zoomAcc = 0;
  }
  // Recompute sizes after a resize. cssW/cssH: canvas CSS size.
  resize(cssW, cssH, dpr) {
    this.dpr = dpr;
    this.cw = Math.max(1, Math.round(cssW * dpr)); this.ch = Math.max(1, Math.round(cssH * dpr));
    // default: about 30 tiles across, at least ~17 tall
    const ideal = Math.min(this.cw / (30 * TILE), this.ch / (17 * TILE));
    const base = Math.max(1, Math.round(ideal));
    this.minScale = Math.max(1, Math.floor(Math.min(this.cw / (70 * TILE), this.ch / (40 * TILE))) || 1);
    this.maxScale = Math.max(this.minScale + 1, Math.ceil(Math.min(this.cw / (12 * TILE), this.ch / (7 * TILE))));
    this.baseScale = base;
    this.applyZoom();
  }
  applyZoom() {
    this.scale = clamp(this.baseScale + this.userZoom, this.minScale, this.maxScale);
    this.userZoom = this.scale - this.baseScale;
    this.vw = Math.ceil(this.cw / this.scale); this.vh = Math.ceil(this.ch / this.scale);
  }
  // Fractional zoom input (pinch); steps of 1 change the integer scale.
  zoomBy(steps) {
    this._zoomAcc += steps;
    let changed = false;
    while (this._zoomAcc >= 1) { this._zoomAcc -= 1; this.userZoom++; changed = true; }
    while (this._zoomAcc <= -1) { this._zoomAcc += 1; this.userZoom--; changed = true; }
    if (changed) this.applyZoom();
    return changed;
  }
  setUserZoom(z) { this.userZoom = z | 0; this.applyZoom(); }
  // Follow a world position (tile units) smoothly.
  follow(tx, ty, dt, snap = false) {
    const px = tx * TILE, py = ty * TILE - 6;
    if (snap) { this.x = px; this.y = py; return; }
    const k = 1 - Math.exp(-dt * 9);
    this.x += (px - this.x) * k; this.y += (py - this.y) * k;
    if (Math.abs(px - this.x) < 0.05) this.x = px;
    if (Math.abs(py - this.y) < 0.05) this.y = py;
  }
  shake(amount, time = 0.25) { this.shakeA = Math.max(this.shakeA, amount); this.shakeT = Math.max(this.shakeT, time); }
  update(dt, reduceMotion = false) {
    if (this.shakeT > 0 && !reduceMotion) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.max(0, this.shakeT) * 4;
      this.sx = Math.round((Math.random() * 2 - 1) * a); this.sy = Math.round((Math.random() * 2 - 1) * a);
      if (this.shakeT <= 0) { this.shakeA = 0; this.sx = 0; this.sy = 0; }
    } else { this.sx = 0; this.sy = 0; this.shakeT = 0; }
    this.left = Math.round(this.x - this.vw / 2) + this.sx;
    this.top = Math.round(this.y - this.vh / 2) + this.sy;
  }
  // CSS px (relative to canvas) -> world tile coordinates (float)
  screenToTile(mx, my) {
    const ax = (mx * this.dpr) / this.scale + this.left, ay = (my * this.dpr) / this.scale + this.top;
    return [ax / TILE, ay / TILE];
  }
  // world tile coords -> CSS px
  tileToScreen(tx, ty) {
    return [((tx * TILE - this.left) * this.scale) / this.dpr, ((ty * TILE - this.top) * this.scale) / this.dpr];
  }
  // visible tile range (inclusive), with margin in tiles
  tileBounds(margin = 1) {
    return [Math.floor(this.left / TILE) - margin, Math.floor(this.top / TILE) - margin,
      Math.floor((this.left + this.vw) / TILE) + margin, Math.floor((this.top + this.vh) / TILE) + margin];
  }
}
