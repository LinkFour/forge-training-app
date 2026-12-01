/* Test dymny: czy aplikacja się składa, czy nie zostały znaczniki i czy w repo nie ma danych osobistych. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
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
}

// dane osobiste i sekrety nie mogą trafić do repozytorium
const banned = [/dawny PR/i, /(store|key)Password\s+"/];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  if (['node_modules', '.git', 'android', 'www', 'dist'].includes(e.name)) return [];
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
const files = walk(root);
check('brak plików keystore', !files.some((f) => /\.(keystore|jks|p12)$/i.test(f)));
const text = files.filter((f) => /\.(html|js|json|md|yml)$/.test(f) && !f.endsWith('smoke.js') && !f.endsWith('package-lock.json'));
const hit = text.filter((f) => banned.some((re) => re.test(fs.readFileSync(f, 'utf8'))));
check('brak śladów danych osobistych', hit.length === 0, hit.join(', '));

process.exit(failed ? 1 : 0);
