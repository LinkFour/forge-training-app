/* Wspólne narzędzia testów w przeglądarce (Playwright + node:test). */
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
let built = false;
function buildWeb() {
  if (!built) { execFileSync('node', [path.join(root, 'scripts', 'build.js')], { stdio: 'ignore' }); built = true; }
  return 'file://' + path.join(root, 'dist', 'index.html');
}

async function launch() {
  return chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
}

/* Otwiera czystą aplikację (bez historii) i zbiera błędy z konsoli strony. */
async function openApp(browser, { mock, welcome = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (mock) await page.route('https://rkwvcngoovbiexqkknyd.supabase.co/**', mock);
  await page.goto(buildWeb());
  await page.waitForFunction(() => typeof build === 'function' && !document.getElementById('boot'));
  if (!welcome) await page.evaluate(() => { S.set.ob = 1; try { closeSheet(); } catch (e) {} });
  return { page, errors, ctx };
}

/* Wstawia treningi i masę ciała, przelicza rangi. */
async function seed(page, workouts, bw = 80) {
  await page.evaluate(({ workouts, bw }) => {
    S.user = workouts; S.body = [{ d: '2026-01-01', kg: bw }]; save(); build(); route();
  }, { workouts, bw });
}

/* Trening testowy: nazwy ćwiczeń jak z Hevy (pole h w bibliotece). */
async function workout(page, date, list) {
  return page.evaluate(({ date, list }) => ({
    d: date, t: '18:00', w: 'Test',
    e: list.map(([id, sets]) => ({ n: LIB[id].h, s: sets.map(([kg, r]) => [kg, r, 'n']) })),
  }), { date, list });
}

module.exports = { launch, openApp, seed, workout, root };
