// Położenie i adres klubów Zdrofit, których nie ma w OpenStreetMap. Otwiera stronę klubu w przeglądarce (strona ładuje się skryptami),
// czyta współrzędne z mapy albo linku do nawigacji. Jedna strona naraz, przerwa 2 s.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const urls = fs.readFileSync('data/zdrofit-bez-osm.txt', 'utf8').trim().split('\n');
  const b = await chromium.launch();
  const page = await b.newPage({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 ForgeGymCheck/1.0' });
  const out = [];
  for (const u of urls) {
    try {
      await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(1500);
      const r = await page.evaluate(() => {
        const h = document.documentElement.outerHTML;
        const pick = (re) => { const m = h.match(re); return m ? [+m[1], +m[2]] : null; };
        const ll = pick(/"lat(?:itude)?"\s*:\s*"?(5[0-4]\.\d+)"?\s*,\s*"(?:lng|lon|longitude)"\s*:\s*"?(1[4-9]\.\d+|2[0-4]\.\d+)/)
          || pick(/data-lat(?:itude)?="(5[0-4]\.\d+)"[^>]*data-(?:lng|lon|longitude)="(1[4-9]\.\d+|2[0-4]\.\d+)"/)
          || pick(/[?&@](?:q=|ll=|destination=)?(5[0-4]\.\d{3,})\s*,\s*(1[4-9]\.\d{3,}|2[0-4]\.\d{3,})/);
        const adr = [...document.querySelectorAll('h2,h3,h4')].find((x) => /^Adres$/i.test(x.textContent.trim()));
        return { ll, adres: adr ? adr.parentElement.innerText.replace(/\s+/g, ' ').slice(0, 160) : null, tytul: document.title.slice(0, 120) };
      });
      out.push({ url: u, ...r });
    } catch (e) { out.push({ url: u, blad: String(e).slice(0, 80) }); }
    await page.waitForTimeout(2000);
  }
  fs.writeFileSync('data/zdrofit-polozenie.json', JSON.stringify(out, null, 1));
  console.log('klubów', out.length, 'z położeniem', out.filter((x) => x.ll).length, 'z adresem', out.filter((x) => x.adres).length);
  await b.close();
})();
