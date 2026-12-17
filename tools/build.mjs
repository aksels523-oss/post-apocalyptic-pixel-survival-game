// Builds dist/index.html: one self-contained file (JS, CSS and the pixel fonts inlined) that works
// offline and as a claude.ai artifact.
//   node tools/build.mjs            minified build
//   node tools/build.mjs --dev      readable build with inline source maps
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const t0 = Date.now();

const res = await build({
  entryPoints: [join(root, 'src/main.js')],
  bundle: true, format: 'esm', target: ['es2020', 'chrome100', 'firefox100', 'safari15'],
  minify: !dev, sourcemap: dev ? 'inline' : false, write: false, legalComments: 'none',
  define: { 'globalThis.MELIMOS_DEV': dev ? 'true' : 'false' },
  logLevel: 'warning',
});
let js = res.outputFiles[0].text;
// a literal </script inside the bundle would end the inline script early
js = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const css = readFileSync(join(root, 'src/ui/style.css'), 'utf8');
const fontDir = join(root, 'node_modules/@fontsource/pixelify-sans/files');
const face = (family, file, weight = 400) =>
  `@font-face{font-family:'${family}';font-style:normal;font-display:swap;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(file).toString('base64')}) format('woff2');}`;
const fonts = [
  // Pixelify Sans: the logo and big titles
  ...[400, 700].map((w) => face('Pixelify Sans', join(fontDir, `pixelify-sans-latin-${w}-normal.woff2`), w)),
  // Galmuri: body and small text, sharp on 1x screens (see assets/fonts/README.md)
  ...[14, 11, 9].map((n) => face(`Galmuri${n}`, join(root, `assets/fonts/galmuri${n}-latin.woff2`))),
].join('\n');

let html = readFileSync(join(root, 'src/index.html'), 'utf8');
// function replacers: the bundle may contain "$&"-style sequences
html = html.replace('/*@FONTS@*/', () => fonts).replace('/*@CSS@*/', () => css).replace('/*@JS@*/', () => js);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KiB (js ${(js.length / 1024).toFixed(0)} KiB) in ${Date.now() - t0} ms${dev ? ' [dev]' : ''}`);
