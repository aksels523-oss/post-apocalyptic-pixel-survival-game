// Keyboard + trackpad/mouse input. Game code reads actions, never raw DOM events.
// Trackpad-first: everything works with keys + click; no right-click or precise aiming needed.
export const DEFAULT_BINDINGS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  interact: ['KeyE'], attack: ['Space'], eat: ['KeyF'],
  inventory: ['Tab', 'KeyI'], build: ['KeyB'], craft: ['KeyC'], rotate: ['KeyR'], deconstruct: ['KeyX'],
  pipette: ['KeyZ'], plan: ['KeyP'], drop: ['KeyG'], research: ['KeyT'], journal: ['KeyJ'], map: ['KeyM'], colony: ['KeyK'],
  mute: ['KeyN'], dim: ['KeyL'], help: ['KeyH'], pause: ['Escape'], panic: ['Backquote'],
  prev: ['KeyQ'], zoomIn: ['Equal', 'NumpadAdd', 'BracketRight'], zoomOut: ['Minus', 'NumpadSubtract', 'BracketLeft'],
  hot1: ['Digit1'], hot2: ['Digit2'], hot3: ['Digit3'], hot4: ['Digit4'], hot5: ['Digit5'],
  hot6: ['Digit6'], hot7: ['Digit7'], hot8: ['Digit8'], hot9: ['Digit9'], hot10: ['Digit0'],
};
// Keys whose browser default (scrolling, focus change, quick-find) must be suppressed in game.
const SUPPRESS = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backquote', 'Quote', 'Slash', 'F1']);

const isTextTarget = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

export class Input {
  constructor() {
    this.bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
    this.codeToActions = new Map();
    this.rebuild();
    this.down = new Set();      // codes held
    this.pressed = new Set();   // codes pressed this frame (consumed by endFrame)
    this.released = new Set();
    this.globalHandlers = [];   // (code, event) => bool handled; run even while paused/typing
    // pointer (CSS px relative to the game canvas)
    this.mx = -1; this.my = -1; this.pointerIn = false; this.pointerType = 'mouse';
    this.mouseDown = false; this.clicked = false; this.rightClicked = false; this.mouseReleased = false;
    this.downAt = null; this.dragDist = 0;
    this.wheelSteps = 0; this._wheelAcc = 0; this._wheelT = 0;
    this.zoomDelta = 0;          // >0 zoom in, <0 zoom out (in 'steps', fractional)
    this.lastInputT = performance.now();
    this.enabled = true;
    this.el = null;
  }
  rebuild() {
    this.codeToActions.clear();
    for (const [a, codes] of Object.entries(this.bindings)) for (const c of codes) {
      if (!this.codeToActions.has(c)) this.codeToActions.set(c, []);
      this.codeToActions.get(c).push(a);
    }
  }
  setBinding(action, codes) { this.bindings[action] = codes.slice(); this.rebuild(); }
  keyLabel(action) {
    const c = (this.bindings[action] || [])[0] || '';
    return c.replace(/^Key/, '').replace(/^Digit/, '').replace('Backquote', '`').replace('Escape', 'Esc').replace('ShiftLeft', 'Shift').replace('Space', 'Space').replace('Arrow', '');
  }
  // Is an action held?
  held(a) { const cs = this.bindings[a]; if (!cs) return false; for (const c of cs) if (this.down.has(c)) return true; return false; }
  // Was an action pressed this frame?
  hit(a) { const cs = this.bindings[a]; if (!cs) return false; for (const c of cs) if (this.pressed.has(c)) return true; return false; }
  consume(a) { const cs = this.bindings[a]; if (cs) for (const c of cs) this.pressed.delete(c); }
  textFocused() { return isTextTarget(document.activeElement); }
  onGlobal(fn) { this.globalHandlers.push(fn); }

  attach(canvas) {
    this.el = canvas;
    const kd = (e) => {
      this.lastInputT = performance.now();
      for (const fn of this.globalHandlers) { try { if (fn(e.code, e)) { e.preventDefault(); return; } } catch (err) { console.error(err); } }
      if (isTextTarget(e.target)) return;
      if (SUPPRESS.has(e.code) || this.codeToActions.has(e.code)) {
        // keep browser shortcuts (Ctrl/Cmd+R, Ctrl+W...) working
        if (!(e.ctrlKey || e.metaKey)) e.preventDefault();
      }
      if (!this.enabled) return;
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    };
    const ku = (e) => { this.down.delete(e.code); this.released.add(e.code); };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', () => this.clearAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clearAll(); });

    const pos = (e) => { const r = canvas.getBoundingClientRect(); this.mx = e.clientX - r.left; this.my = e.clientY - r.top; };
    canvas.addEventListener('pointermove', (e) => {
      pos(e); this.pointerIn = true; this.pointerType = e.pointerType || 'mouse';
      if (this.downAt) this.dragDist = Math.max(this.dragDist, Math.hypot(this.mx - this.downAt[0], this.my - this.downAt[1]));
    });
    canvas.addEventListener('pointerenter', (e) => { pos(e); this.pointerIn = true; });
    canvas.addEventListener('pointerleave', () => { this.pointerIn = false; });
    canvas.addEventListener('pointerdown', (e) => {
      this.lastInputT = performance.now();
      pos(e); this.pointerIn = true;
      if (document.activeElement && isTextTarget(document.activeElement)) document.activeElement.blur();
      if (!this.enabled) return;
      if (e.button === 0) { this.mouseDown = true; this.clicked = true; this.downAt = [this.mx, this.my]; this.dragDist = 0; }
      else if (e.button === 2) this.rightClicked = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    const up = (e) => { if (e.button === 0 && this.mouseDown) { this.mouseDown = false; this.mouseReleased = true; this.downAt = null; } };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.lastInputT = performance.now();
      if (!this.enabled) return;
      if (e.ctrlKey) {
        // trackpad pinch (Chrome/Firefox/Edge send ctrl+wheel) or ctrl+mouse wheel
        this.zoomDelta += -e.deltaY / (e.deltaMode === 1 ? 3 : 60);
        return;
      }
      // two-finger scroll / mouse wheel cycles the hotbar; throttled so trackpad inertia
      // doesn't spin through every slot
      const now = performance.now();
      const d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      if (Math.sign(d) !== Math.sign(this._wheelAcc)) this._wheelAcc = 0;
      this._wheelAcc += d;
      if (Math.abs(this._wheelAcc) >= 45 && now - this._wheelT > 110) {
        this.wheelSteps += Math.sign(this._wheelAcc); this._wheelAcc = 0; this._wheelT = now;
      }
    }, { passive: false });
    // Safari trackpad pinch
    let gScale = 1;
    canvas.addEventListener('gesturestart', (e) => { e.preventDefault(); gScale = 1; });
    canvas.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      const s = e.scale || 1;
      this.zoomDelta += Math.log(s / gScale) * 3.2;
      gScale = s;
    });
    canvas.addEventListener('gestureend', (e) => e.preventDefault());
  }
  clearAll() { this.down.clear(); this.mouseDown = false; this.downAt = null; this.pressed.clear(); }
  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.clicked = false; this.rightClicked = false; this.mouseReleased = false;
    this.wheelSteps = 0; this.zoomDelta = 0;
  }
  idleSeconds() { return (performance.now() - this.lastInputT) / 1000; }
}
