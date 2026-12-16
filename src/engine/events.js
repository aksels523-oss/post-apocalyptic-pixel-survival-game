// Tiny synchronous event emitter. game.events is the shared bus.
export class Emitter {
  constructor() { this.h = new Map(); }
  on(ev, fn) {
    let a = this.h.get(ev);
    if (!a) { a = []; this.h.set(ev, a); }
    a.push(fn);
    return () => this.off(ev, fn);
  }
  once(ev, fn) { const off = this.on(ev, (...a) => { off(); fn(...a); }); return off; }
  off(ev, fn) { const a = this.h.get(ev); if (!a) return; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
  emit(ev, ...args) {
    const a = this.h.get(ev);
    if (!a || !a.length) return;
    for (const fn of a.slice()) {
      try { fn(...args); } catch (e) { console.error('[events] handler for', ev, 'failed', e); }
    }
  }
}
