#!/usr/bin/env node
/*
 * Składa aplikację z src/ w jeden samodzielny plik HTML.
 *   node scripts/build.js            -> dist/index.html  (wersja przeglądarkowa / PWA-lite)
 *   node scripts/build.js --native   -> www/index.html   (wersja dla Capacitor / APK, z warstwą natywną)
 * Czcionki (src/fonts/*.woff2) są wbudowane jako base64, więc aplikacja nie łączy się z internetem.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const src = (...p) => path.join(root, 'src', ...p);
const native = process.argv.includes('--native');

const RANGE = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
};
const FAMILY = { 'barlow-condensed': 'Forge Display', barlow: 'Forge Text' };

function fontsCss() {
  const dir = src('fonts');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.woff2'))
    .sort()
    .map((f) => {
      const m = f.match(/^(barlow(?:-condensed)?)-(latin(?:-ext)?)-(\d+)-normal\.woff2$/);
      if (!m) throw new Error('Nieoczekiwana nazwa czcionki: ' + f);
      const b64 = fs.readFileSync(path.join(dir, f)).toString('base64');
      return `@font-face{font-family:'${FAMILY[m[1]]}';font-style:normal;font-weight:${m[3]};font-display:swap;src:url(data:font/woff2;base64,${b64}) format('woff2');unicode-range:${RANGE[m[2]]}}`;
    })
    .join('\n');
}

function build() {
  let html = fs.readFileSync(src('index.html'), 'utf8');
  for (const marker of ['/*FONTS*/', '/*ALIAS*/{}']) {
    if (!html.includes(marker)) throw new Error('Brak znacznika ' + marker + ' w src/index.html');
  }
  html = html.replace('/*FONTS*/', () => fontsCss());
  html = html.replace('/*ALIAS*/{}', () => fs.readFileSync(src('alias.json'), 'utf8').trim());
  if (native) {
    const layer = fs.readFileSync(src('native.js'), 'utf8');
    html = html.replace(/<\/script>\s*<\/body>/, () => '</script>\n<script>' + layer + '</script>\n</body>');
  }
  const out = path.join(root, native ? 'www' : 'dist', 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${path.relative(root, out)} gotowe (${Math.round(html.length / 1024)} KB)`);
}

build();
