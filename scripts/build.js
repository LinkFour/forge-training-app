#!/usr/bin/env node
/*
 * Składa aplikację z src/ w jeden samodzielny plik HTML.
 *   node scripts/build.js            -> dist/index.html  (wersja przeglądarkowa / PWA-lite)
 *   node scripts/build.js --native   -> www/index.html   (wersja dla Capacitor / APK, z warstwą natywną)
 *   node scripts/build.js --pwa      -> site/            (aplikacja webowa do instalacji na iOS/Androidzie, GitHub Pages)
 * Czcionki (src/fonts/*.woff2) są wbudowane jako base64, więc aplikacja nie łączy się z internetem.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const src = (...p) => path.join(root, 'src', ...p);
const native = process.argv.includes('--native');
const pwa = process.argv.includes('--pwa');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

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
  for (const marker of ['/*FONTS*/', '/*ALIAS*/{}', '/*SYN*/{}', '/*MOTION*/', '/*UXCSS*/', '/*UXJS*/']) {
    if (!html.includes(marker)) throw new Error('Brak znacznika ' + marker + ' w src/index.html');
  }
  html = html.replace('/*FONTS*/', () => fontsCss());
  for (const [m, f] of [['/*MOTION*/', 'motion.css'], ['/*UXCSS*/', 'ux.css'], ['/*UXJS*/', 'ux.js']]) html = html.replace(m, () => fs.readFileSync(src(f), 'utf8').trim());
  html = html.replace('/*ALIAS*/{}', () => fs.readFileSync(src('alias.json'), 'utf8').trim());
  html = html.replace('/*SYN*/{}', () => fs.readFileSync(src('syn.json'), 'utf8').trim());
  html = html.replace("'/*RANKS*/'", () => JSON.stringify(['zelazo','braz','srebro','zloto','platyna','szmaragd','diament','mistrz','arcymistrz','legenda'].map((n) => 'data:image/webp;base64,' + fs.readFileSync(path.join(root, 'assets', 'ranks', n + '.webp')).toString('base64'))));
  html = html.replace("'/*RANKSM*/'", () => JSON.stringify(['zelazo','braz','srebro','zloto','platyna','szmaragd','diament','mistrz','arcymistrz','legenda'].map((n) => 'data:image/webp;base64,' + fs.readFileSync(path.join(root, 'assets', 'ranks', 'mini', n + '.webp')).toString('base64'))));
  html = html.replace("'/*UI*/'", () => { const d = path.join(root, 'assets', 'ui'); const o = {}; for (const f of fs.readdirSync(d).sort()) { const m = f.match(/^(.+)\.(webp|png)$/); if (m) o[m[1]] = `data:image/${m[2]};base64,` + fs.readFileSync(path.join(d, f)).toString('base64'); } return JSON.stringify(o); });
  html = html.replace("'/*LOGO*/'", () => JSON.stringify('data:image/png;base64,' + fs.readFileSync(path.join(root, 'assets', 'logo-mini.png')).toString('base64')));
  html = html.replace("'/*APPV*/dev'", () => JSON.stringify(pkg.version));
  if (native) {
    const layer = fs.readFileSync(src('native.js'), 'utf8').replace(/__VERSION__/g, pkg.version).replace(/__PUSH__/g, process.env.FORGE_PUSH === '1' ? '1' : '');
    html = html.replace(/<\/script>\s*<\/body>/, () => '</script>\n<script>' + layer + '</script>\n</body>');
  }
  if (pwa) return buildPwa(html);
  const out = path.join(root, native ? 'www' : 'dist', 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${path.relative(root, out)} gotowe (${Math.round(html.length / 1024)} KB)`);
}

function buildPwa(html) {
  const dir = path.join(root, 'site');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'icons'), { recursive: true });
  const head = [
    '<link rel="manifest" href="manifest.webmanifest">',
    '<link rel="apple-touch-icon" href="icons/icon-180.png">',
    '<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black">',
    '<meta name="apple-mobile-web-app-title" content="Forge">',
  ].join('\n');
  html = html.replace('</head>', () => head + '\n</head>');
  const reg = `<script>if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost')){addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))}try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}</script>`;
  html = html.replace(/<\/body>/, () => reg + '\n</body>');
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  for (const f of fs.readdirSync(path.join(root, 'assets', 'pwa'))) fs.copyFileSync(path.join(root, 'assets', 'pwa', f), path.join(dir, 'icons', f));
  const manifest = {
    name: 'Forge Trening', short_name: 'Forge', lang: 'pl', start_url: './', scope: './', display: 'standalone',
    background_color: '#12161f', theme_color: '#0d1017', orientation: 'portrait',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));
  // strona do usuwania konta bez aplikacji (wymóg Google Play)
  fs.writeFileSync(path.join(dir, 'usun-konto.html'), fs.readFileSync(src('usun-konto.html'), 'utf8').replace('/*FONTS*/', () => fontsCss()));
  fs.writeFileSync(path.join(dir, 'sw.js'), fs.readFileSync(src('sw.js'), 'utf8').replace('__VERSION__', pkg.version));
  // update.json: zmieniany ręcznie tylko przy wydaniach, o których aplikacja ma powiadomić (patrz docs/RELEASING.md)
  const upd = JSON.parse(fs.readFileSync(path.join(root, 'update.json'), 'utf8'));
  fs.writeFileSync(path.join(dir, 'update.json'), JSON.stringify(upd));
  console.log(`site/ gotowe (${Math.round(html.length / 1024)} KB, wersja ${pkg.version})`);
}

build();
