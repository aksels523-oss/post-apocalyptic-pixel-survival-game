// Weather: clear spells broken by rain, thunderstorms, snow (cold north), dust storms (hot south)
// and fog. One global weather state whose look adapts to the local climate (rain falls as snow in
// the north). Draws world-anchored particles, lightning, and feeds lighting, audio and temperature.
import { registerSystem } from '../game/game.js';
import { HOUR_SECONDS } from '../config.js';

const KINDS = {
  clear: { name: 'Clear', icon: '', temp: 0, dark: 0 },
  cloudy: { name: 'Overcast', icon: 'ui:cloud', temp: -1, dark: 0.12 },
  rain: { name: 'Rain', icon: 'ui:rain', temp: -3, dark: 0.32, wet: true },
  storm: { name: 'Thunderstorm', icon: 'ui:storm', temp: -5, dark: 0.55, wet: true, wind: 1 },
  snow: { name: 'Snowfall', icon: 'ui:snow', temp: -6, dark: 0.22 },
  dust: { name: 'Dust storm', icon: 'ui:dust', temp: 3, dark: 0.28, wind: 0.85 },
  fog: { name: 'Fog', icon: 'ui:fog', temp: -1, dark: 0.12 },
};
// climate -> [kind, weight, minHours, maxHours]
const TABLE = {
  temperate: [['clear', 6, 5, 14], ['cloudy', 2, 2, 6], ['rain', 3, 2, 6], ['storm', 1, 1, 3], ['fog', 1, 2, 4]],
  hot: [['clear', 8, 6, 16], ['dust', 2, 1, 4], ['cloudy', 1, 2, 4], ['rain', 0.5, 1, 2]],
  cold: [['clear', 4, 4, 12], ['cloudy', 2, 2, 6], ['snow', 4, 3, 8], ['storm', 1, 1, 3], ['fog', 1, 2, 4]],
};
const climateOf = (t) => (t < 5 ? 'cold' : t > 25 ? 'hot' : 'temperate');

class Weather {
  constructor() {
    this.name = 'weather';
    this.kind = 'clear'; this.left = HOUR_SECONDS * 4; this.intensity = 0; this.target = 0;
    this.climate = 'temperate'; this.flash = 0; this.nextBolt = 8; this.thunderAt = -1;
    this.parts = []; this.splashes = []; this.info = { kind: 'clear', name: 'Clear', icon: '', intensity: 0, dark: 0, temp: 0, wet: false, wind: 0.2 };
    this.fogT = 0;
  }
  start(game, data) {
    this.g = game;
    game.weatherInfo = () => this.info;
    if (data) { this.kind = KINDS[data.kind] ? data.kind : 'clear'; this.left = data.left || HOUR_SECONDS * 3; this.intensity = this.target = data.i ?? 1; }
    else { this.kind = 'clear'; this.left = HOUR_SECONDS * (5 + game.rng() * 5); this.intensity = 0; this.target = 0; }
    this._climate();
    this._refresh();
  }
  stop(game) { if (game.weatherInfo) game.weatherInfo = null; }
  save() { return { kind: this.kind, left: Math.round(this.left), i: Math.round(this.target * 100) / 100 }; }

  _climate() {
    const g = this.g, p = g.player, w = g.world;
    const t = p && w.gen && w.gen.baseTempAt ? w.gen.baseTempAt(Math.floor(p.x), Math.floor(p.y)) : 18;
    this.climate = climateOf(t);
  }
  // the global spell, shown the way this climate would show it
  localKind() {
    const k = this.kind, c = this.climate;
    if (c === 'cold' && k === 'rain') return 'snow';
    if (c !== 'cold' && k === 'snow') return 'rain';
    if (c !== 'hot' && k === 'dust') return 'cloudy';
    return k;
  }
  _pick() {
    const g = this.g, rows = TABLE[this.climate];
    let tot = 0; for (const r of rows) tot += r[1];
    let x = g.rng() * tot, row = rows[0];
    for (const r of rows) { x -= r[1]; if (x <= 0) { row = r; break; } }
    if (row[0] === this.kind && row[0] !== 'clear') row = rows[0];
    this.kind = row[0];
    this.left = HOUR_SECONDS * (row[2] + g.rng() * (row[3] - row[2]));
    this.target = this.kind === 'clear' ? 0 : 0.55 + g.rng() * 0.45;
    if (this.kind === 'storm') this.target = 1;
    this.g.events.emit('weather', this.kind);
  }
  setWeather(kind, hours = 3) { if (!KINDS[kind]) return; this.kind = kind; this.left = HOUR_SECONDS * hours; this.target = kind === 'clear' ? 0 : 1; }
  _refresh() {
    const lk = this.localKind(), K = KINDS[lk], i = this.intensity;
    const I = this.info;
    I.kind = i > 0.05 ? lk : 'clear'; I.name = K.name; I.icon = i > 0.2 ? K.icon : '';
    I.intensity = i; I.dark = (K.dark || 0) * i; I.temp = (K.temp || 0) * i; I.wet = !!K.wet && i > 0.25;
    I.wind = 0.2 + (K.wind || 0) * i;
  }

  update(game, dt) {
    if (!game.player) return;
    // weather runs on game time (fast while sleeping); visuals on real time
    this.left -= dt;
    if (this.left <= 0) {
      // fade out, then choose the next spell
      if (this.kind !== 'clear' && this.target > 0) { this.target = 0; this.left = HOUR_SECONDS * 0.6; }
      else this._pick();
    }
    if ((this._ct = (this._ct || 0) - dt) <= 0) { this._ct = 2; this._climate(); }
    const rate = dt / (game.timeScale > 1 ? 2 : 14);
    this.intensity += Math.max(-rate, Math.min(rate, this.target - this.intensity));
    // snap to zero only on the way out: one frame's step up is below this at 60 fps
    if (this.target === 0 && this.intensity < 0.002) this.intensity = 0;
    this._refresh();
    // lightning
    if (this.info.kind === 'storm' && this.intensity > 0.6 && game.timeScale === 1) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 7 + game.rng() * 16;
        this.flash = 1;
        this.thunderAt = 0.35 + game.rng() * 1.6;
        game.events.emit('lightning');
      }
    }
    if (this.thunderAt > 0) { this.thunderAt -= dt; if (this.thunderAt <= 0) game.sfx('thunder', { vol: 0.6 + game.rng() * 0.4 }); }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3.2);
  }

  // ---------------------------------------------------------------- drawing (art-pixel buffer)
  drawWeather(r) {
    const I = this.info, i = I.intensity;
    if (i <= 0.01 && this.flash <= 0) return;
    const c = r.ctx, W = r.buf.width, H = r.buf.height;
    const reduce = this.g.settings && this.g.settings.reduceMotion;
    const dt = Math.min(0.05, r.dtLast || 1 / 60);
    const kind = I.kind;
    const wrap = (v, m) => ((v % m) + m) % m;
    if (kind === 'rain' || kind === 'storm') {
      const n = Math.round((reduce ? 70 : 170) * i * (kind === 'storm' ? 1.4 : 1) * (W * H) / (480 * 270));
      this._ensure(n, () => ({ x: Math.random() * 4096, y: Math.random() * 4096, s: 0.8 + Math.random() * 0.5, l: 4 + Math.random() * 4 }));
      const wind = I.wind * 0.45;
      c.strokeStyle = kind === 'storm' ? 'rgba(186,206,232,0.55)' : 'rgba(176,200,226,0.5)';
      c.lineWidth = 1;
      c.beginPath();
      for (let k = 0; k < n; k++) {
        const p = this.parts[k];
        p.y += 320 * p.s * dt; p.x += 320 * p.s * dt * wind;
        const x = wrap(p.x + r.ox, W + 40) - 20, y = wrap(p.y + r.oy, H + 40) - 20;
        c.moveTo(Math.round(x) + 0.5, Math.round(y)); c.lineTo(Math.round(x + p.l * wind) + 0.5, Math.round(y + p.l));
      }
      c.stroke();
      // splashes
      if (!reduce && Math.random() < i * 0.9) this.splashes.push({ x: Math.random() * W - r.ox, y: Math.random() * H - r.oy, t: 0 });
      c.fillStyle = 'rgba(200,220,240,0.55)';
      for (let k = this.splashes.length - 1; k >= 0; k--) {
        const s = this.splashes[k]; s.t += dt;
        if (s.t > 0.18) { this.splashes.splice(k, 1); continue; }
        const x = Math.round(s.x + r.ox), y = Math.round(s.y + r.oy), w = s.t > 0.09 ? 3 : 1;
        c.fillRect(x - (w >> 1), y, w, 1);
      }
    } else if (kind === 'snow') {
      const n = Math.round((reduce ? 60 : 150) * i * (W * H) / (480 * 270));
      this._ensure(n, () => ({ x: Math.random() * 4096, y: Math.random() * 4096, s: 0.5 + Math.random() * 0.7, ph: Math.random() * 6.28, big: Math.random() < 0.25 }));
      c.fillStyle = 'rgba(244,248,255,0.85)';
      const t = r.t || 0;
      for (let k = 0; k < n; k++) {
        const p = this.parts[k];
        p.y += 28 * p.s * dt; p.x += (I.wind * 30 + Math.sin(t * 1.3 + p.ph) * 10) * dt;
        const x = Math.round(wrap(p.x + r.ox, W + 20) - 10), y = Math.round(wrap(p.y + r.oy, H + 20) - 10);
        c.fillRect(x, y, p.big ? 2 : 1, p.big ? 2 : 1);
      }
    } else if (kind === 'dust') {
      c.fillStyle = `rgba(196,140,80,${0.18 * i})`; c.fillRect(0, 0, W, H);
      const n = Math.round((reduce ? 30 : 80) * i * (W * H) / (480 * 270));
      this._ensure(n, () => ({ x: Math.random() * 4096, y: Math.random() * 4096, s: 0.6 + Math.random(), l: 3 + Math.random() * 8 }));
      c.fillStyle = 'rgba(226,182,120,0.55)';
      for (let k = 0; k < n; k++) {
        const p = this.parts[k];
        p.x += 160 * p.s * dt; p.y += Math.sin((p.x + k) * 0.02) * 8 * dt;
        const x = Math.round(wrap(p.x + r.ox, W + 30) - 15), y = Math.round(wrap(p.y + r.oy, H + 10) - 5);
        c.fillRect(x, y, Math.round(p.l), 1);
      }
    } else if (kind === 'fog' || kind === 'cloudy') {
      if (kind === 'fog') this._drawFog(r, c, W, H, i);
    }
    if (this.flash > 0) { c.fillStyle = `rgba(235,240,255,${(this.flash * 0.55).toFixed(3)})`; c.fillRect(0, 0, W, H); }
  }
  _ensure(n, make) { while (this.parts.length < n) this.parts.push(make()); if (this.parts.length > n * 2 + 50) this.parts.length = n; this._lastKindN = n; }
  _drawFog(r, c, W, H, i) {
    if (!this.fogImg) {
      const cv = document.createElement('canvas'); cv.width = 96; cv.height = 96;
      const g = cv.getContext('2d');
      for (let k = 0; k < 14; k++) {
        const x = Math.random() * 96, y = Math.random() * 96, rad = 14 + Math.random() * 22;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(220,226,236,0.55)'); gr.addColorStop(1, 'rgba(220,226,236,0)');
        g.fillStyle = gr;
        for (const dx of [-96, 0, 96]) for (const dy of [-96, 0, 96]) { g.save(); g.translate(dx, dy); g.fillRect(x - rad, y - rad, rad * 2, rad * 2); g.restore(); }
      }
      this.fogImg = cv;
    }
    this.fogT += (r.dtLast || 1 / 60) * 6;
    c.save();
    c.globalAlpha = 0.55 * i;
    c.imageSmoothingEnabled = true;
    const s = 3, tw = 96 * s;
    const ox = (((r.ox * 0.6 + this.fogT) % tw) + tw) % tw - tw, oy = (((r.oy * 0.6) % tw) + tw) % tw - tw;
    for (let y = oy; y < H; y += tw) for (let x = ox; x < W; x += tw) c.drawImage(this.fogImg, x, y, tw, tw);
    c.restore();
    c.fillStyle = `rgba(200,206,216,${0.12 * i})`; c.fillRect(0, 0, W, H);
  }
}

registerSystem(() => new Weather(), 10);
