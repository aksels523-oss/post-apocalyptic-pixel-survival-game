// Audio verification: node tools/audiotest.mjs [--no-live] [--no-files] [--seeds 3]
// Renders every SFX / music mood / weather bed / loop through the real mixer in an OfflineAudioContext
// (Chromium via Playwright), prints a measurement table, writes WAVs + waveform/spectrogram PNGs to
// out/audio/, then exercises the live AudioContext path (mute, voice cap, rate limit, node leaks).
import { build } from 'esbuild';
import { chromium } from './pw.mjs';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(root, 'out', 'audio');
fs.mkdirSync(outDir, { recursive: true });
const seeds = Number(argv[argv.indexOf('--seeds') + 1]) || 3;
const js = path.join(outDir, `tmp-audiotest-${process.pid}.js`), html = js.replace(/\.js$/, '.html');
await build({ entryPoints: [path.join(root, 'tools/audiotest_entry.js')], bundle: true, format: 'iife', outfile: js, logLevel: 'error' });
fs.writeFileSync(html, `<!DOCTYPE html><html><body style="margin:0;background:#111"><script src="${path.basename(js)}"></script></body></html>`);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto('file://' + html);
await page.waitForFunction(() => window.__ready === true);
let fail = 0;
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);

// ---------------------------------------------------------------- SFX table
const sfx = await page.evaluate(async (seeds) => {
  const rows = [];
  for (const n of AT.SOUND_NAMES) {
    const ms = [];
    for (let s = 1; s <= seeds; s++) ms.push(AT.analyze(await AT.renderSfx(n, s)));
    const dry = AT.analyze(await AT.renderSfx(n, 1, true));
    const avg = (k) => ms.reduce((a, m) => a + m[k], 0) / ms.length;
    rows.push({ n, target: AT.SFX_LEVEL[n], peakDb: Math.max(...ms.map((m) => m.peakDb)), peakAvg: avg('peakDb'), peak: Math.max(...ms.map((m) => m.peak)), dryPeak: dry.peak, rmsDb: avg('rmsDb'), dur: dry.dur, centroid: avg('centroid'), hf6: avg('hf6'), hf10: dry.hf10, jump: dry.onsetJump, nan: ms.reduce((a, m) => a + m.nan, 0) + dry.nan });
  }
  return rows;
}, seeds);
console.log('\nSFX (through mixer, master=1; peak = max over seeds)');
console.log('name            target  peak  (avg)  dryPk   rms   dur s  centroid  >6k%  >10k%  jump  flags');
const trims = {};
for (const r of sfx) {
  const flags = [];
  if (r.nan) flags.push('NaN');
  if (r.peak < 1e-4) flags.push('SILENT');
  if (r.peak > 0.9 || r.dryPeak > 1) flags.push('CLIP');
  if (r.dur > 5 || r.dur < 0.02) flags.push('DUR');
  if (r.hf6 > 0.06) flags.push('BRIGHT');
  if (r.jump > 0.35) flags.push('ONSET');
  if (Math.abs(r.peakAvg - r.target) > 2) flags.push('LEVEL');
  if (flags.some((f) => f !== 'LEVEL')) fail++;
  trims[r.n] = Math.round((r.target - r.peakAvg) * 2) / 2;
  console.log(`${r.n.padEnd(15)} ${String(r.target).padStart(5)} ${f1(r.peakDb).padStart(6)} ${f1(r.peakAvg).padStart(6)} ${r.dryPeak.toFixed(2).padStart(6)} ${f1(r.rmsDb).padStart(6)} ${r.dur.toFixed(2).padStart(6)} ${String(Math.round(r.centroid)).padStart(8)} ${(r.hf6 * 100).toFixed(1).padStart(5)} ${(r.hf10 * 100).toFixed(2).padStart(6)} ${r.jump.toFixed(2).padStart(5)}  ${flags.join(' ')}`);
}
if (argv.includes('--trims')) console.log('\nsuggested SFX_TRIM delta (dB):', JSON.stringify(trims));

// ---------------------------------------------------------------- music / weather / loops
const beds = await page.evaluate(async () => {
  const out = [];
  for (const m of ['menu', 'day', 'night', 'danger', 'calm']) { const r = await AT.renderMood(m, 24); out.push({ k: 'music ' + m, ...AT.analyze(r.buf, 4), notes: r.notes, ms: r.ms }); }
  for (const [w, I, h] of [['clear', 0, 7], ['clear', 0, 13], ['clear', 0, 23], ['rain', 0.3, 13], ['rain', 1, 13], ['storm', 1, 13], ['snow', 0.7, 13], ['dust', 0.7, 13], ['fog', 0.7, 6]]) out.push({ k: `amb ${w} ${I} @${h}h`, ...AT.analyze(await AT.renderWeather(w, I, h, 20), 6) });
  for (const l of ['fire', 'machines', 'rover', 'rain_roof']) out.push({ k: 'loop ' + l, ...AT.analyze(await AT.renderLoop(l, 8), 1) });
  return out;
});
console.log('\nBeds (RMS after fade-in; targets: music ~-24 dBFS, ambience below music)');
console.log('bed                     rms dB  peak dB     DC      centroid  >6k%  notes');
for (const b of beds) {
  const flags = [];
  if (b.nan) flags.push('NaN');
  if (b.peak > 0.9) flags.push('CLIP');
  if (Math.abs(b.dc) > 0.002) flags.push('DC');
  if (b.peak < 1e-4) flags.push('SILENT');
  if (flags.length) fail++;
  console.log(`${b.k.padEnd(22)} ${f1(b.rmsDb).padStart(7)} ${f1(b.peakDb).padStart(8)} ${b.dc.toExponential(1).padStart(9)} ${String(Math.round(b.centroid)).padStart(9)} ${(b.hf6 * 100).toFixed(1).padStart(5)} ${b.notes ?? ''} ${flags.join(' ')}`);
}
const mixr = await page.evaluate(() => AT.renderMix(20));
console.log(`\nFull mix (day music + storm + fire + machines + 20 sfx): rendered ${mixr.sec}s in ${Math.round(mixr.ms)} ms = ${(mixr.ms / mixr.sec / 10).toFixed(1)}% of one core; rms ${f1(mixr.a.rmsDb)} dBFS, peak ${f1(mixr.a.peakDb)} dBFS`);

// ---------------------------------------------------------------- files
if (!argv.includes('--no-files')) {
  const files = await page.evaluate(async () => {
    const all = []; for (const n of AT.SOUND_NAMES) all.push(await AT.renderSfx(n, 1));
    const day = (await AT.renderMood('day', 30)).buf, night = (await AT.renderMood('night', 30)).buf, storm = await AT.renderWeather('storm', 1, 13, 15);
    const pick = ['ui_click', 'pickup', 'chop', 'gun', 'ghoul_growl', 'level_up', 'thunder', 'step_grass'];
    const dims = AT.plot(pick.map((n) => ({ label: n, buf: all[AT.SOUND_NAMES.indexOf(n)] })));
    AT.plot([{ label: 'music day 30s', buf: day }, { label: 'music night 30s', buf: night }, { label: 'storm 15s', buf: storm }]);
    return { sfx: AT.wav(all), day: AT.wav([day]), night: AT.wav([night]), storm: AT.wav([storm]), dims };
  });
  for (const [k, b64] of Object.entries(files)) if (k !== 'dims') fs.writeFileSync(path.join(outDir, `${k === 'sfx' ? 'sfx_all' : k}.wav`), Buffer.from(b64, 'base64'));
  const canv = page.locator('canvas');
  await page.setViewportSize({ width: 900, height: 2200 });
  await canv.nth(0).screenshot({ path: path.join(outDir, 'sfx_plots.png') });
  await canv.nth(1).screenshot({ path: path.join(outDir, 'beds_plots.png') });
  console.log('\nwrote out/audio/{sfx_all,day,night,storm}.wav, sfx_plots.png, beds_plots.png');
}

// ---------------------------------------------------------------- live path
if (!argv.includes('--no-live')) {
  const r = await page.evaluate(() => AT.live());
  console.log('\nLive path:', JSON.stringify(r, null, 1).replace(/\n\s*/g, ' '));
  const ok = r.errors.length === 0 && r.stateAfterInitMuted === 'suspended' && r.stateUnmuted === 'running' && r.stateMuted === 'suspended' &&
    r.nodesCreatedWhileMuted === 0 && r.voicesAfterBurst <= 12 && r.rateLimitedDelta === 1 && r.after <= r.baseline && r.resumedAfterExternalSuspend === 'running' && r.statsEnd.errors === 0;
  console.log(ok ? 'LIVE OK' : 'LIVE FAIL');
  if (!ok) fail++;
}
if (logs.length) console.log('\nbrowser log:\n' + logs.slice(0, 20).join('\n'));
await browser.close();
for (const f of [js, html]) fs.rmSync(f, { force: true });
console.log(fail ? `\n${fail} problem(s)` : '\nALL CHECKS PASSED');
process.exit(fail ? 1 : 0);
