#!/usr/bin/env node
/* Podglądy widżetów na liście widżetów Androida. Rysuje je ten sam kod, co prawdziwe widżety (wgDraw),
   z przykładowymi danymi. Uruchom po zmianie wyglądu widżetów: npm run build && node scripts/widget-previews.js */
const fs = require('fs');
const path = require('path');
const { launch, openApp } = require('../test/helpers.js');
(async () => {
  const b = await launch();
  const { page } = await openApp(b);
  const out = await page.evaluate(async () => {
    const d = { cur: 6, thisWk: 3, goal: 4, days: [1, 0, 1, 0, 1, 0, 0], today: -1, lab: 'Następny', name: 'Push A', btn: 'Start', go: 'prog',
      tier: { i: 2, n: 'Srebro', c: TIERS[2][1], f: 0.58 }, lvl: 12, lvf: 0.4, lvc: lvCol(12), rec: { n: 'Wyciskanie leżąc (sztanga)', v: '100 kg × 5' } };
    const r = {};
    for (const [k, w, h] of [['s', 160, 160], ['m', 330, 160], ['l', 330, 330]]) r[k] = (await wgDraw(k, w, h, 2, d)).toDataURL('image/png');
    return r;
  });
  const dir = path.join(__dirname, '..', 'native', 'android', 'res', 'drawable-nodpi');
  fs.mkdirSync(dir, { recursive: true });
  for (const k in out) fs.writeFileSync(path.join(dir, `fw_prev_${k}.png`), Buffer.from(out[k].split(',')[1], 'base64'));
  await b.close();
  console.log('Podglądy widżetów zapisane w', dir);
})();
