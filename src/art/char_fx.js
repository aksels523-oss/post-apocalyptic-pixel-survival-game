// Rover vehicle (v:rover:<dir>:<frame>, i:rover) and effects (fx:<name>:<frame>, anchor = centre).
// Registered eagerly by register(S) — small and cheap (a few ms).
import { px, PAL, shadowEllipse } from './core.js';

const PM = ['#ff00ff', '#ff55ff', '#ffaaff']; // PAINT masks: dark, mid, light
const ROVER_PAINT = ['#7a3a1c', '#b8612e', '#e0925a']; // default: sun-faded orange
const INK = PAL.ink1, TY0 = '#16121a', TY1 = '#2a2630', TY2 = '#46404e', HUB = PAL.stn3, HUB2 = PAL.stn2;
const CAGE = PAL.stn1, CAGE2 = PAL.stn2, CAGEHI = PAL.stn3;

function wheel(p, cx, cy, r, f, side = true) {
  p.disc(cx, cy, r, TY0);
  p.disc(cx, cy, r - 1, TY1);
  // tread notches rotate with the frame
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (f ? Math.PI / 8 : 0);
    p.set(Math.round(cx - 0.5 + Math.cos(a) * (r - 0.6)), Math.round(cy - 0.5 + Math.sin(a) * (r - 0.6)), TY2);
  }
  if (side) { p.disc(cx, cy, r - 2.4, HUB2); p.disc(cx - 0.4, cy - 0.4, r - 3.4, HUB); p.set(Math.floor(cx - 1), Math.floor(cy - 1), PAL.stn4); }
}
function roverSide(f) {
  const p = px(32, 24);
  shadowEllipse(p, 16, 21.5, 14, 2.4, 0.35);
  const b = f ? 1 : 0; // tiny suspension bounce
  // roll cage (behind the body)
  p.line(9, 12 - b, 11, 3 - b, CAGE).line(10, 12 - b, 12, 3 - b, CAGE2);
  p.line(11, 3 - b, 19, 3 - b, CAGE2).line(11, 2 - b, 19, 2 - b, CAGEHI);
  p.line(19, 2 - b, 22, 11 - b, CAGE).line(15, 3 - b, 15, 10 - b, CAGE);
  // seat
  p.rect(12, 7 - b, 3, 5, PAL.wood1).rect(12, 7 - b, 1, 5, PAL.wood2).rect(11, 10 - b, 6, 2, PAL.wood1);
  // body (paintable)
  p.poly([[3, 11 - b], [22, 11 - b], [29, 13 - b], [29, 17 - b], [3, 17 - b]], PM[1]);
  p.rect(3, 11 - b, 19, 1, PM[2]).line(22, 11 - b, 28, 13 - b, PM[2]);
  p.rect(3, 16 - b, 26, 1, PM[0]).rect(3, 12 - b, 1, 5, PM[2]);
  p.rect(17, 12 - b, 1, 4, PM[0]); // door seam
  p.rect(5, 13 - b, 9, 2, PM[0]).rect(5, 13 - b, 9, 1, '#00000000');
  // rust + rivets + details
  p.set(6, 15 - b, PAL.rust2).set(7, 15 - b, PAL.rust1).set(25, 15 - b, PAL.rust2).set(20, 13 - b, PAL.stn4).set(10, 13 - b, PAL.stn4);
  p.rect(19, 9 - b, 1, 3, CAGE).set(20, 8 - b, CAGE2).set(18, 8 - b, CAGE2); // steering
  p.rect(1, 12 - b, 3, 1, CAGE).set(0, 12 - b, PAL.ink2); // exhaust
  // headlight (cyan old-tech)
  p.rect(28, 12 - b, 2, 2, PAL.tech3).set(29, 12 - b, PAL.tech4).set(30, 13 - b, 'rgba(182,255,240,0.6)').set(31, 13 - b, 'rgba(182,255,240,0.3)');
  p.rect(4, 17 - b, 25, 1, PAL.stn0);
  wheel(p, 8, 18, 4.6, f); wheel(p, 24, 18, 4.6, f);
  p.rect(5, 13 - b, 6, 1, PM[0]); // fender line over rear wheel
  p.outline(INK);
  return p;
}
function roverFront(f, rear) {
  const p = px(32, 24);
  shadowEllipse(p, 16, 21.5, 14, 2.4, 0.35);
  const b = f ? 1 : 0;
  // wheels at the sides
  for (const x of [4, 27]) { p.rect(x - 3, 12, 6, 10, TY0); p.rect(x - 2, 12, 4, 9, TY1); for (let y = 13 + f; y < 21; y += 2) p.hline(x - 2, x + 1, y, TY2); }
  // cage
  p.rect(8, 2 - b, 1, 9, CAGE).rect(23, 2 - b, 1, 9, CAGE).hline(8, 23, 2 - b, CAGEHI).hline(8, 23, 3 - b, CAGE2);
  if (!rear) { p.rect(10, 5 - b, 12, 4, 'rgba(120,200,210,0.35)'); p.hline(10, 21, 5 - b, 'rgba(220,255,250,0.5)'); }
  else { p.disc(16, 8 - b, 3.6, TY0); p.disc(16, 8 - b, 2.6, TY1); p.disc(16, 8 - b, 1.2, HUB); }
  // seats behind windshield / deck
  p.rect(11, 8 - b, 4, 3, PAL.wood1).rect(17, 8 - b, 4, 3, PAL.wood1);
  // body
  p.rect(6, 11 - b, 20, 7, PM[1]).hline(6, 25, 11 - b, PM[2]).rect(6, 11 - b, 1, 7, PM[2]).rect(25, 11 - b, 1, 7, PM[0]).hline(6, 25, 17 - b, PM[0]);
  if (!rear) {
    p.rect(9, 14 - b, 3, 2, PAL.tech3).set(9, 14 - b, PAL.tech4).rect(20, 14 - b, 3, 2, PAL.tech3).set(20, 14 - b, PAL.tech4);
    for (let x = 13; x <= 18; x += 2) p.rect(x, 13 - b, 1, 3, PM[0]); // grille
  } else {
    p.rect(8, 14 - b, 2, 2, PAL.red3).rect(22, 14 - b, 2, 2, PAL.red3).rect(14, 13 - b, 4, 2, PAL.stn1).set(15, 15 - b, PAL.rust2);
  }
  p.hline(5, 26, 18 - b, PAL.stn2).hline(5, 26, 19 - b, PAL.stn1); // bumper
  p.set(7, 12 - b, PAL.rust2).set(24, 16 - b, PAL.rust1);
  p.outline(INK);
  return p;
}
function roverIcon() {
  const p = px(16, 16);
  p.line(5, 7, 6, 3, CAGE).line(6, 3, 10, 3, CAGEHI).line(10, 3, 11, 7, CAGE);
  p.poly([[1, 7], [11, 7], [15, 9], [15, 11], [1, 11]], PM[1]);
  p.hline(1, 11, 7, PM[2]).hline(1, 15, 11, PM[0]).set(14, 9, PAL.tech4).set(15, 9, PAL.tech3);
  for (const cx of [4, 12]) { p.disc(cx, 12, 2.6, TY0); p.disc(cx, 12, 1.6, TY1); p.set(cx - 1, 11, HUB); }
  p.outline(INK);
  return p;
}

// ---------------------------------------------------------------- effects
const W = '#ffffff', Y = PAL.amb4, O = PAL.amb2, R = PAL.amb1;
function star(p, cx, cy, r, c, c2) { p.line(cx - r, cy, cx + r, cy, c).line(cx, cy - r, cx, cy + r, c); if (c2) { p.set(cx - 1, cy - 1, c2).set(cx + 1, cy + 1, c2).set(cx + 1, cy - 1, c2).set(cx - 1, cy + 1, c2); } }
function puff(p, cx, cy, r, base, hi, a) {
  const c1 = `rgba(${base},${a})`, c2 = `rgba(${hi},${a})`;
  p.disc(cx, cy, r, c1); p.disc(cx - r * 0.3, cy - r * 0.3, r * 0.55, c2);
}
function makeFx() {
  const fx = {};
  const F = (name, frames, w, h, fn) => { fx[name] = []; for (let f = 0; f < frames; f++) { const p = px(w, h); fn(p, f); fx[name].push(p); } };
  F('hit', 3, 13, 13, (p, f) => {
    if (f === 0) { star(p, 6, 6, 2, W, Y); }
    else if (f === 1) { star(p, 6, 6, 5, Y, W); p.disc(6.5, 6.5, 2, W); p.set(2, 2, O).set(10, 10, O).set(10, 2, O).set(2, 10, O); }
    else { for (const [x, y] of [[1, 6], [11, 6], [6, 1], [6, 11], [2, 2], [10, 10], [10, 2], [2, 10]]) p.set(x, y, O); p.set(6, 6, 'rgba(255,241,168,0.5)'); }
  });
  F('slash', 3, 16, 16, (p, f) => {
    const a0 = -2.4 + f * 0.5, a1 = a0 + 1.4 + f * 0.6;
    for (let a = a0; a <= a1; a += 0.04) {
      const t = (a - a0) / (a1 - a0);
      const r = 6.5;
      const c = f === 2 ? `rgba(255,255,255,${0.5 * t})` : t > 0.6 ? W : t > 0.3 ? PAL.stn4 : 'rgba(195,202,211,0.6)';
      p.set(Math.round(8 + Math.cos(a) * r), Math.round(8 + Math.sin(a) * r), c);
      if (t > 0.4 && f < 2) p.set(Math.round(8 + Math.cos(a) * (r - 1)), Math.round(8 + Math.sin(a) * (r - 1)), 'rgba(255,255,255,0.55)');
    }
  });
  F('dust', 4, 14, 12, (p, f) => { const a = [0.75, 0.65, 0.45, 0.2][f], r = 2 + f; puff(p, 7 - f * 0.5, 7, r, '196,154,98', '230,208,160', a); puff(p, 7 + f, 8 - f * 0.3, r * 0.7, '160,114,70', '214,186,140', a * 0.9); });
  F('splash', 4, 14, 14, (p, f) => {
    const drops = [[-3, -1], [3, -1], [-1, -3], [1, -3], [-4, 1], [4, 1]];
    for (const [dx, dy] of drops) { const t = f + 1, x = 7 + dx * t * 0.7, y = 9 + dy * t * 0.8 + t * t * 0.35; p.set(Math.round(x), Math.round(y), f < 3 ? PAL.wat5 : 'rgba(168,221,224,0.5)'); }
    p.ellipse(7, 11, 2 + f, 1 + f * 0.3, `rgba(168,221,224,${0.6 - f * 0.12})`); p.ring(7, 11, 2.5 + f, 1.2 + f * 0.4, `rgba(255,255,255,${0.7 - f * 0.15})`);
  });
  F('smoke', 4, 14, 16, (p, f) => { const a = [0.7, 0.6, 0.42, 0.2][f]; puff(p, 7, 11 - f * 2, 2.5 + f * 0.8, '90,86,98', '150,146,156', a); puff(p, 8.5, 8 - f * 2, 1.5 + f * 0.6, '110,106,118', '170,166,176', a * 0.8); });
  F('spark', 3, 11, 11, (p, f) => { const r = 1 + f * 2; for (let i = 0; i < 6; i++) { const a = i * 1.047 + f * 0.3; p.set(Math.round(5 + Math.cos(a) * r), Math.round(5 + Math.sin(a) * r), f === 2 ? O : Y); } p.set(5, 5, f === 0 ? W : 'rgba(255,241,168,0.4)'); });
  F('muzzle', 2, 9, 9, (p, f) => { if (f === 0) { star(p, 4, 4, 4, Y, O); p.disc(4.5, 4.5, 1.6, W); } else { star(p, 4, 4, 2, O); p.set(4, 4, Y); } });
  F('zap', 3, 16, 16, (p, f) => {
    let x = 1, y = 8 + (f - 1) * 2;
    for (let i = 0; i < 7; i++) { const nx = x + 2, ny = 8 + ((i * 7 + f * 5) % 7) - 3; p.line(x, y, nx, ny, i & 1 ? PAL.tech3 : W); p.set(x, y - 1, 'rgba(72,216,200,0.45)'); x = nx; y = ny; }
    p.set(1, 8, PAL.tech4); p.set(15, y, PAL.tech4);
  });
  F('death', 4, 16, 16, (p, f) => {
    const a = [0.85, 0.7, 0.45, 0.2][f];
    for (const [dx, dy, r] of [[0, 0, 3], [-3, 1, 2.2], [3, 1, 2.2], [0, -2, 2.2]]) puff(p, 8 + dx * (1 + f * 0.5), 9 + dy * (1 + f * 0.4) - f, r + f * 0.6, '200,196,210', '246,244,250', a);
    if (f > 0) { p.set(2 + f, 3, W); p.set(13 - f, 4, PAL.amb4); p.set(8, 1 + f, W); }
  });
  F('build', 4, 16, 14, (p, f) => {
    puff(p, 5, 10, 2 + f * 0.6, '196,154,98', '230,208,160', 0.7 - f * 0.15); puff(p, 11, 10, 1.6 + f * 0.6, '196,154,98', '230,208,160', 0.6 - f * 0.12);
    const sx = [3, 12, 8, 6][f], sy = [3, 2, 1, 4][f];
    star(p, sx, sy, f === 1 || f === 2 ? 2 : 1, Y, f === 1 ? W : null);
  });
  F('heart', 1, 9, 8, (p) => { p.poly([[0.5, 2], [2, 0.5], [4.5, 2], [7, 0.5], [8.5, 2], [8.5, 3.5], [4.5, 7.5], [0.5, 3.5]], PAL.pnk2); p.set(2, 2, PAL.pnk3).set(3, 1, PAL.pnk3).set(2, 1, '#ffd8e8'); p.outline(INK); });
  F('alert', 1, 7, 12, (p) => { p.rect(1, 0, 5, 12, PAL.amb3); p.rect(3, 2, 1, 5, PAL.red2).rect(3, 8, 1, 2, PAL.red2); p.set(1, 0, 0); p.erase(1, 0).erase(5, 0).erase(1, 11).erase(5, 11); p.outline(INK); });
  F('question', 1, 8, 12, (p) => { p.rect(1, 0, 6, 12, PAL.snow3); p.erase(1, 0).erase(6, 0).erase(1, 11).erase(6, 11); p.hline(3, 4, 2, PAL.blu2).set(5, 3, PAL.blu2).set(5, 4, PAL.blu2).set(4, 5, PAL.blu2).set(3, 6, PAL.blu2).set(3, 7, PAL.blu2).set(3, 9, PAL.blu2).set(2, 3, PAL.blu2); p.outline(INK); });
  F('zzz', 3, 10, 12, (p, f) => {
    const z = (x, y, s, c) => { p.hline(x, x + s, y, c); for (let i = 1; i < s; i++) p.set(x + s - i, y + i, c); p.hline(x, x + s, y + s, c); };
    z(1, 8, 2, PAL.snow3); if (f >= 1) z(4, 4, 3, PAL.snow2); if (f >= 2) z(6, 0, 3, PAL.snow1);
  });
  F('sparkle', 4, 9, 9, (p, f) => { const r = [1, 3, 4, 2][f]; star(p, 4, 4, r, f === 3 ? PAL.amb3 : PAL.amb4, f >= 1 ? W : null); p.set(4, 4, W); });
  F('leaf', 2, 7, 7, (p, f) => { if (f === 0) { p.line(1, 5, 5, 1, PAL.grn3).line(2, 5, 5, 2, PAL.grn4).set(1, 5, PAL.grn1).set(3, 3, PAL.grn5); } else { p.hline(1, 5, 3, PAL.grn3).hline(2, 4, 2, PAL.grn4).hline(2, 4, 4, PAL.grn2).set(5, 3, PAL.grn1); } });
  F('ember', 2, 4, 4, (p, f) => { if (f === 0) { p.set(1, 1, PAL.amb4).set(2, 1, PAL.amb3).set(1, 2, PAL.amb2).set(2, 2, 'rgba(236,154,44,0.6)'); } else { p.set(1, 1, PAL.amb2).set(2, 2, 'rgba(181,97,27,0.6)'); } });
  F('bolt', 1, 9, 3, (p) => { p.hline(1, 7, 1, PAL.wood2).set(8, 1, PAL.stn4).set(7, 0, PAL.stn3).set(7, 2, PAL.stn3).set(0, 0, PAL.red3).set(0, 2, PAL.red3).set(1, 0, PAL.red2).set(1, 2, PAL.red2); });
  F('bullet', 1, 3, 1, (p) => { p.set(0, 0, PAL.amb2).set(1, 0, PAL.amb4).set(2, 0, W); });
  F('stone', 1, 3, 3, (p) => { p.set(1, 0, PAL.stn3).set(0, 1, PAL.stn3).set(1, 1, PAL.stn2).set(2, 1, PAL.stn1).set(1, 2, PAL.stn1).set(0, 0, 'rgba(36,26,34,0.4)'); });
  F('arrow', 1, 11, 3, (p) => { p.hline(2, 8, 1, PAL.wood3).set(9, 1, PAL.stn4).set(8, 0, PAL.stn3).set(8, 2, PAL.stn3).set(10, 1, PAL.stn3).set(0, 0, PAL.snow3).set(1, 0, PAL.snow2).set(0, 2, PAL.snow3).set(1, 2, PAL.snow2).set(1, 1, PAL.wood2); });
  return fx;
}

export function register(S) {
  const dirs = ['down', 'up', 'left', 'right'];
  for (let f = 0; f < 2; f++) {
    const side = roverSide(f);
    S.add(`v:rover:right:${f}`, side, 16, 20, { paint: ROVER_PAINT });
    S.add(`v:rover:left:${f}`, side.mirrorX(), 15, 20, { paint: ROVER_PAINT });
    S.add(`v:rover:down:${f}`, roverFront(f, false), 16, 20, { paint: ROVER_PAINT });
    S.add(`v:rover:up:${f}`, roverFront(f, true), 16, 20, { paint: ROVER_PAINT });
  }
  void dirs;
  S.add('i:rover', roverIcon(), 0, 0, { paint: ROVER_PAINT });
  const fx = makeFx();
  for (const [name, frames] of Object.entries(fx)) frames.forEach((p, f) => S.add(`fx:${name}:${f}`, p, Math.floor(p.w / 2), Math.floor(p.h / 2)));
}
