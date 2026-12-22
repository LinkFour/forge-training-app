/* Test dymny: czy aplikacja się składa, czy nie zostały znaczniki i czy w repo nie ma danych osobistych. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
let failed = 0;
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ' ' + info}`);
  if (!ok) failed++;
};

for (const flag of [[], ['--native']]) {
  execFileSync('node', [path.join(root, 'scripts', 'build.js'), ...flag], { stdio: 'ignore' });
  const out = path.join(root, flag.length ? 'www' : 'dist', 'index.html');
  const html = fs.readFileSync(out, 'utf8');
  const label = flag.length ? 'native' : 'web';
  check(`${label}: brak znaczników`, !html.includes('/*FONTS*/') && !html.includes('/*ALIAS*/{}'));
  check(`${label}: brak znaczników konfliktu`, !/^(<{7}|>{7}) /m.test(html));
  check(`${label}: czcionki wbudowane`, html.includes("font-family:'Forge Display'") && html.includes("font-family:'Forge Text'"));
  check(`${label}: bez zewnętrznych zasobów`, !/(src|href)=["']https?:\/\//.test(html));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  let syntax = true;
  let info = '';
  scripts.forEach((code, i) => {
    try { new vm.Script(code, { filename: `script#${i}` }); } catch (e) { syntax = false; info = e.message; }
  });
  check(`${label}: składnia skryptów (${scripts.length})`, scripts.length > 0 && syntax, info);
  check(`${label}: warstwa natywna ${flag.length ? 'jest' : 'nie jest dołączona'}`, html.includes('warstwa natywna') === Boolean(flag.length));
  check(`${label}: numer wersji wstawiony`, html.includes(`const APPV=${JSON.stringify(pkg.version)}`));
  if (flag.length) check('native: sprawdzanie aktualizacji ma wersję', html.includes(`const V='${pkg.version}'`));
}

// wersja na iPhone'a (PWA): service worker i update.json
execFileSync('node', [path.join(root, 'scripts', 'build.js'), '--pwa'], { stdio: 'ignore' });
const site = path.join(root, 'site');
check('pwa: index, manifest i service worker', ['index.html', 'sw.js'].every((f) => fs.existsSync(path.join(site, f))));
check('pwa: service worker ma wersję', fs.readFileSync(path.join(site, 'sw.js'), 'utf8').includes(pkg.version));
let upd = null;
try { upd = JSON.parse(fs.readFileSync(path.join(site, 'update.json'), 'utf8')); } catch (e) {}
check('pwa: update.json poprawny', !!upd && /^\d+\.\d+\.\d+$/.test(upd.v) && Array.isArray(upd.notes) && (!upd.apk || upd.apk.startsWith('https://github.com/LinkFour/forge-training-app/releases/')));
check('update.json nie wskazuje wersji nowszej niż package.json', !!upd && upd.v.split('.').map(Number).reduce((a, x, i) => a || (x !== +pkg.version.split('.')[i] ? (x > +pkg.version.split('.')[i] ? 1 : -1) : 0), 0) <= 0);

// dane osobiste i sekrety nie mogą trafić do repozytorium
const banned = [/dawny PR/i, /(store|key)Password\s+"/, /sb_secret_[A-Za-z0-9]{8}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /"private_key"\s*:/, /gh[pousr]_[A-Za-z0-9]{30}/, /github_pat_[A-Za-z0-9_]{30}/, /AIza[A-Za-z0-9_-]{35}/, /AKIA[A-Z0-9]{16}/, /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}/];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  if (['node_modules', '.git', 'android', 'www', 'dist', 'site'].includes(e.name)) return [];
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
const files = walk(root);
check('brak plików keystore', !files.some((f) => /\.(keystore|jks|p12|pem)$|google-services\.json$|service-?account.*\.json$/i.test(f)));
const text = files.filter((f) => /\.(html|js|ts|json|md|yml|sql|sh|java|xml|py|toml|env)$/.test(f) && !f.endsWith('smoke.js') && !f.endsWith('package-lock.json'));
const hit = text.filter((f) => banned.some((re) => re.test(fs.readFileSync(f, 'utf8'))));
check('brak śladów danych osobistych', hit.length === 0, hit.join(', '));

process.exit(failed ? 1 : 0);
