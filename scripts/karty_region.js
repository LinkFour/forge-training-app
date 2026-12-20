// Karty sportowe ze stron siłowni w lubuskim i dolnośląskim oraz stron klubów sieci. Prawdziwa przeglądarka (strony ładują się skryptami),
// jedna strona naraz, przerwa 2 s, z poszanowaniem robots.txt. Zapisuje: adres strony, znalezione karty, tytuł i krótki fragment.
const { chromium } = require('playwright');
const fs = require('fs');
const KARTY = { multisport: /multi\s?sport/i, medicover: /medicover\s?sport/i, fitprofit: /fit\s?profit|fitsport/i, pzu: /pzu\s?sport/i, beactive: /be\s?active/i, mylife: /my\s?life/i, oksystem: /ok\s?system/i };
const SIECI = ['https://funfit2.pl/', 'https://xtremefitness.pl/kluby', 'https://wellfitness.pl/kluby', 'https://fitnessacademy.com.pl/kluby', 'https://fabryka-formy.pl/kluby', 'https://justgym.pl/kluby', 'https://cityfit.pl/kluby', 'https://calypso.com.pl/kluby'];
const NIE = /(blog|regulamin|kariera|praca|polityka|cookies|kontakt|faq|cennik|promocj|news|aktualnosci|o-nas|franczyz|sklep|koszyk|login|konto|zajecia|grafik|trener|instagram|facebook|youtube|\.pdf|\.jpg|\.png)/i;
const robots = {};
async function allowed(page, u) {
  const o = new URL(u).origin;
  if (!(o in robots)) {
    try { const r = await page.request.get(o + '/robots.txt', { timeout: 10000 }); robots[o] = r.ok() ? await r.text() : ''; } catch (e) { robots[o] = ''; }
  }
  // proste sprawdzenie Disallow dla wszystkich robotów
  let on = false; const dis = [];
  for (const l of robots[o].split('\n')) {
    const m = l.match(/^\s*([^:#]+)\s*:\s*(.*)$/); if (!m) continue;
    const k = m[1].toLowerCase().trim(), v = m[2].trim();
    if (k === 'user-agent') on = v === '*' || /forge/i.test(v);
    else if (k === 'disallow' && on && v) dis.push(v);
  }
  const p = new URL(u).pathname; return !dis.some((d) => p.startsWith(d));
}
async function scan(page, u) {
  try { new URL(u); } catch (e) { return { url: u, blad: 'zly adres' }; }
  if (!(await allowed(page, u))) return { url: u, blad: 'robots' };
  try {
    await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2500);
    return await page.evaluate((K) => {
      const txt = document.body ? document.body.innerText.replace(/\s+/g, ' ') : '';
      const alts = [...document.images].map((i) => i.alt + ' ' + (i.currentSrc || i.src)).join(' ');
      const k = {};
      for (const [n, s] of Object.entries(K)) {
        const re = new RegExp(s, 'i'); const m = txt.match(re);
        if (m) k[n] = txt.slice(Math.max(0, m.index - 70), m.index + 70);
        else if (re.test(alts)) k[n] = '(grafika)';
      }
      return { url: location.href, tytul: document.title.slice(0, 120), karty: k, linki: [...document.querySelectorAll('a[href]')].map((a) => a.href) };
    }, Object.fromEntries(Object.entries(KARTY).map(([k, v]) => [k, v.source])));
  } catch (e) { return { url: u, blad: String(e).slice(0, 80) }; }
}
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 ForgeGymCheck/1.0' });
  const region = JSON.parse(fs.readFileSync('data/region-strony.json', 'utf8'));
  const out = []; const seen = new Set();
  const save = () => fs.writeFileSync('data/karty-region.json', JSON.stringify(out, null, 0));
  for (const [u, ids] of Object.entries(region)) {
    const r = await scan(page, u.split(/[;\s]/)[0]); delete r.linki; r.osm = ids; out.push(r); if (out.length % 20 === 0) save(); seen.add(u); await page.waitForTimeout(2000);
  }
  save(); console.log('region stron', out.length);
  for (const s of SIECI) {
    const r = await scan(page, s); await page.waitForTimeout(2000);
    if (!r.linki) { out.push({ url: s, blad: r.blad || 'brak' }); continue; }
    const host = new URL(r.url).host;
    const kl = [...new Set(r.linki.filter((l) => { try { const x = new URL(l); return x.host === host && x.pathname.length > 2 && !NIE.test(x.pathname) && !x.hash; } catch (e) { return false; } }).map((l) => l.split('?')[0]))].slice(0, 220);
    console.log('sieć', host, kl.length);
    for (const l of kl) {
      if (seen.has(l)) continue; seen.add(l);
      const q = await scan(page, l); delete q.linki; q.siec = host; out.push(q); await page.waitForTimeout(2000);
    }
    save();
  }
  save();
  const ok = out.filter((x) => x.karty && Object.keys(x.karty).length);
  console.log('razem', out.length, 'z kartami', ok.length);
  await b.close();
})();
