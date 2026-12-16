// Fixed-timestep loop: update() at 60 Hz, render() once per animation frame.
import { DT } from '../config.js';

export class Loop {
  constructor(update, render) {
    this.update = update; this.render = render;
    this.running = false; this.acc = 0; this.last = 0; this.raf = 0;
    this.fps = 60; this._fpsAcc = 0; this._fpsN = 0;
    this.frameMs = 0; this.updateMs = 0; this.renderMs = 0;
    this._tick = this._tick.bind(this);
  }
  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now(); this.acc = 0;
    this.raf = requestAnimationFrame(this._tick);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  _tick(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._tick);
    let el = (now - this.last) / 1000;
    this.last = now;
    if (el > 0.25) el = 0.25; // tab was hidden / long hitch: don't spiral
    this.acc += el;
    const t0 = performance.now();
    let steps = 0;
    while (this.acc >= DT && steps < 5) {
      try { this.update(DT); } catch (e) { console.error('[loop] update failed', e); }
      this.acc -= DT; steps++;
    }
    if (steps === 5) this.acc = 0;
    const t1 = performance.now();
    try { this.render(el); } catch (e) { console.error('[loop] render failed', e); }
    const t2 = performance.now();
    this.updateMs = this.updateMs * 0.9 + (t1 - t0) * 0.1;
    this.renderMs = this.renderMs * 0.9 + (t2 - t1) * 0.1;
    this._fpsAcc += el; this._fpsN++;
    if (this._fpsAcc >= 1) { this.fps = Math.round(this._fpsN / this._fpsAcc); this._fpsAcc = 0; this._fpsN = 0; }
  }
}
