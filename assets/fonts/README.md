# Fonts

The build (`tools/build.mjs`) inlines these into `dist/index.html`.

- **Galmuri14, Galmuri11, Galmuri9** (`galmuri*-latin.woff2`): the small and body text. These are pixel fonts
  drawn on a whole-pixel grid, so they stay sharp on ordinary (1x) screens: Galmuri14 at 15px, Galmuri11 at 12px and
  Galmuri9 at 10px. Their latin cuts come from the `galmuri` npm package, version 2.40.3
  (github.com/quiple/galmuri), copyright 2019–2025 Lee Minseo, under the SIL Open Font License 1.1 (`OFL-Galmuri.md`).
  Each file keeps the font's own name table (copyright and licence). They were cut with fontTools:

  ```
  pyftsubset GalmuriNN.ttf --flavor=woff2 --name-IDs='*' --name-languages='*' \
    --unicodes="U+0020-007E,U+00A0-00FF,U+2010-2027,U+2030-203A,U+2190-2199,U+2208,U+2212,U+2605,U+2606,U+2665,U+2713" \
    --output-file=galmuriNN-latin.woff2
  ```

- **Pixelify Sans** (the logo and big titles) comes from the `@fontsource/pixelify-sans` package in `node_modules`,
  also under the SIL Open Font License 1.1.
