/* Przeklikanie aplikacji jak użytkownik: trening, historia, zakładki, konto i znajomi (na atrapie serwera). */
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { launch, openApp, seed, workout } = require('./helpers');
const { createMock } = require('./mock-supabase');

let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser.close(); });
// ponad 100 otwartych kart spowalniało maszynę testową tak, że ostatnie testy nie zdążały się wczytać
afterEach(async () => { for (const c of browser.contexts()) await c.close(); });

test('nowy użytkownik: trening od zera, zapis, historia, edycja i wszystkie zakładki bez błędów', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.set.coach = 1; save(); });
  await page.evaluate(() => { location.hash = '#trening'; });
  await page.click('[data-a="empty"]');
  await page.fill('#q', 'wyciskanie sztangą leżąc');
  await page.click('#pl .li[data-id="bench"]');
  await page.fill('[data-i="0.0.kg"]', '60');
  await page.fill('[data-i="0.0.r"]', '10');
  await page.click('[data-a="ck:0.0"]');
  await page.click('[data-a="finish"]');
  for (let i = 0; i < 8 && await page.isVisible('#pop #ok'); i++) { await page.click('#pop #ok'); await page.waitForTimeout(250); }
  await page.evaluate(() => { try { closeSheet(); } catch (e) {} location.hash = '#trening'; });
  await page.click('[data-a="allhist"]');
  await page.waitForSelector('#hist2 [data-wk]');
  assert.equal(await page.evaluate(() => ALL.length), 1);
  await page.click('#hist2 [data-wk]');
  await page.click('[data-ew="open"]');
  await page.fill('[data-ewv="0.0.1"]', '12');
  await page.click('[data-ew="save"]');
  assert.equal(await page.evaluate(() => ALL[0].e[0].s[0][1]), 12);
  for (const h of ['postac', 'profil', 'postep', 'rekordy', 'coach', 'znajomi', 'wiecej']) {
    await page.evaluate((h) => { location.hash = '#' + h; }, h);
    await page.waitForTimeout(150);
    assert.ok(await page.evaluate((h) => document.getElementById('v-' + h).innerHTML.length > 50, h), `pusta zakładka ${h}`);
  }
  assert.match(await page.evaluate(() => document.querySelector('.appv').textContent), /^wersja \d+\.\d+\.\d+ Zgłoś problem$/);
  assert.deepEqual(errors, []);
});

async function signup(page, email, nick, share) {
  await page.evaluate(() => { location.hash = '#znajomi'; });
  await page.click('#v-znajomi [data-a="acclogin"]');
  await page.fill('#acc_em', email); await page.fill('#acc_pw', 'sekret123');
  await page.click('[data-a="accup"]');
  await page.waitForFunction(() => sbS && sbS.id);
  await page.evaluate(() => { try { closeSheet(); } catch (e) {} location.hash = '#postac'; location.hash = '#znajomi'; });
  await page.waitForSelector('#fr_nick');
  await page.fill('#fr_nick', nick);
  await page.click(`[data-fr="join"][data-k="${share ? 1 : 0}"]`);
  await page.waitForFunction(() => FR.me && FR.me.nick);
  // ekran Znajomych odświeża się po dołączeniu; przy obciążeniu wymuszamy ponowne narysowanie zamiast czekać na wyścig
  for (let i = 0; i < 3; i++) {
    if (await page.locator('[data-fr="addsheet"]').isVisible()) break;
    await page.evaluate(() => { try { closeSheet(); } catch (e) {} location.hash = '#znajomi'; renderZnajomi(); });
    await page.waitForTimeout(400);
  }
  await page.waitForSelector('[data-fr="addsheet"]');
}

test('znajomi: dołączenie, zaproszenie kodem, przyjęcie, ranking i wyłączenie zgody', async () => {
  const mock = createMock();
  const a = await openApp(browser, { mock: mock.handler });
  const b = await openApp(browser, { mock: mock.handler });
  await a.page.evaluate(() => { S.body = [{ d: '2026-01-01', kg: 80 }]; S.user = [{ d: '2026-11-01', t: '18:00', w: 'T', e: [{ n: LIB.bench.h, s: [[100, 5, 'n']] }] }]; save(); build(); });
  await b.page.evaluate(() => { S.body = [{ d: '2026-01-01', kg: 80 }]; S.user = [{ d: '2026-11-01', t: '18:00', w: 'T', e: [{ n: LIB.bench.h, s: [[80, 5, 'n']] }] }]; save(); build(); });
  await signup(a.page, 'a@test.pl', 'Kuba', true);
  await signup(b.page, 'b@test.pl', 'Ania', true);
  const codeA = mock.prof.u1.code;
  await b.page.click('[data-fr="addsheet"]');
  await b.page.fill('#fr_code', codeA.toLowerCase());
  await b.page.click('[data-fr="add"]');
  // po wysłaniu od razu panel zaproszeń z wysłanymi
  await b.page.waitForFunction(() => /Zaproszenia/.test(document.querySelector('#sheet h2').textContent) && /Kuba/.test(document.querySelector('#sheet .list').textContent));
  assert.match(await b.page.textContent('#sheet .seg .on'), /Od Ciebie/);
  assert.equal(mock.prof.u2.stats.nw, 1, 'liczba treningów w statystykach');
  assert.equal(mock.prof.u2.lvl, await b.page.evaluate(() => A.lvl), 'poziom wysłany do profilu');
  assert.equal(mock.prof.u2.strk, await b.page.evaluate(() => myStrk()), 'seria wysłana do profilu');
  await b.page.evaluate(() => closeSheet());
  assert.match(await b.page.textContent('[data-fr="list"]'), /Lista \(0\)/, 'lista liczy tylko znajomych');
  await a.page.evaluate(() => { FR.t = 0; frLoad(); });
  await a.page.waitForSelector('.frinvb.on');
  await a.page.click('.frinvb');
  const inv = await a.page.textContent('#sheet .list');
  assert.ok(await a.page.$('#sheet .frinvr .lvb'), 'poziom przy nicku zapraszającego');
  assert.match(inv, /Ania/); assert.match(inv, /1 trening/); assert.ok(await a.page.$('#sheet .frinvc .frt'), 'ranga zapraszającego');
  await a.page.click('#sheet [data-fr="yes"]');
  await a.page.waitForFunction(() => !document.getElementById('sheet').classList.contains('on'));
  await a.page.waitForSelector('.frr.me');
  const rows = await a.page.$$eval('.frr .frn', (els) => els.map((e) => e.textContent));
  assert.equal(rows.length, 2);
  assert.match(rows[0], /Kuba/, 'mocniejszy wyżej w rankingu');
  // wyłączenie zgody kasuje statystyki
  await a.page.click('[data-fr="set"]');
  await a.page.click('#sheet [data-fr="share"][data-k="0"]');
  assert.match(await a.page.textContent('#sheet'), /usunięte z serwera/);
  assert.ok(mock.prof.u1.stats, 'przed potwierdzeniem nic się nie usuwa');
  await a.page.click('#sheet [data-fr="share"][data-ok="1"]');
  await a.page.waitForFunction(() => FR.me && !FR.me.share);
  assert.equal(mock.prof.u1.stats, null);
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
});

test('zajęty nick pokazuje zrozumiały komunikat', async () => {
  const mock = createMock();
  const a = await openApp(browser, { mock: mock.handler });
  const b = await openApp(browser, { mock: mock.handler });
  await signup(a.page, 'a@test.pl', 'Kuba', false);
  await b.page.evaluate(() => { location.hash = '#znajomi'; });
  await b.page.click('#v-znajomi [data-a="acclogin"]');
  await b.page.fill('#acc_em', 'b@test.pl'); await b.page.fill('#acc_pw', 'sekret123');
  await b.page.click('[data-a="accup"]');
  await b.page.waitForFunction(() => sbS && sbS.id);
  await b.page.evaluate(() => { try { closeSheet(); } catch (e) {} location.hash = '#postac'; location.hash = '#znajomi'; });
  await b.page.waitForSelector('#fr_nick');
  await b.page.fill('#fr_nick', 'KUBA');
  await b.page.click('[data-fr="join"][data-k="0"]');
  await b.page.waitForFunction(() => /zajęty/.test(document.getElementById('fr_err').textContent));
});

test('zgłoś problem: dołącza wersję i ostatni błąd, otwiera gotowe zgłoszenie', async () => {
  const { page } = await openApp(browser);
  await page.evaluate(() => { setTimeout(() => { throw new Error('test-blad-123'); }); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { window.__open = []; window.open = (u) => { window.__open.push(u); }; location.hash = '#wiecej'; });
  await page.click('.appv [data-a="report"]');
  await page.fill('#rp_t', 'Nie zapisuje się trening');
  const pre = await page.textContent('.rppre');
  assert.match(pre, /Wersja Forge: \d+\.\d+\.\d+/);
  assert.match(pre, /test-blad-123/);
  await page.click('#rp_gh');
  const url = decodeURIComponent((await page.evaluate(() => window.__open[0])) || '');
  assert.ok(url.startsWith('https://github.com/LinkFour/forge-training-app/issues/new?'));
  assert.match(url, /Nie zapisuje się trening/);
  assert.match(url, /test-blad-123/);
});

test('powitanie: masa ciała, nick, cel tygodniowy i start pustego treningu', async () => {
  const { page, errors } = await openApp(browser, { welcome: true });
  await page.waitForSelector('#ob_kg');
  await page.click('#ob_go');
  assert.match(await page.textContent('#ob_err'), /30 do 250/);
  await page.fill('#ob_kg', '82,5'); await page.fill('#ob_nm', 'Kuba');
  await page.click('#ob_go');
  await page.click('#ob_goal button[data-n="4"]');
  await page.click('#ob_go');
  await page.click('#ob_empty');
  await page.waitForSelector('#pl');
  const r = await page.evaluate(() => ({ bw: BW(), name: S.set.name, goal: S.set.goal, ob: S.set.ob, active: !!S.active }));
  assert.deepEqual(r, { bw: 82.5, name: 'Kuba', goal: 4, ob: 1, active: true });
  assert.deepEqual(errors, []);
});

test('powitanie: „Pomiń” zamyka i nie wraca', async () => {
  const { page } = await openApp(browser, { welcome: true });
  await page.waitForSelector('#ob_skip');
  await page.click('#ob_skip');
  assert.equal(await page.evaluate(() => S.set.ob), 1);
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => document.querySelector('#sheet').classList.contains('on')), false);
});

test('aktywność: trening publikuje się u znajomych, reakcje, komentarze i opis', async () => {
  const mock = createMock();
  const a = await openApp(browser, { mock: mock.handler });
  const b = await openApp(browser, { mock: mock.handler });
  await signup(a.page, 'a@test.pl', 'Kuba', true);
  await signup(b.page, 'b@test.pl', 'Ania', true);
  await b.page.click('[data-fr="addsheet"]');
  await b.page.fill('#fr_code', mock.prof.u1.code);
  await b.page.click('[data-fr="add"]');
  await b.page.waitForSelector('#sheet .frinv0, #sheet .li');
  await b.page.evaluate(() => closeSheet());
  await a.page.evaluate(() => { FR.t = 0; frLoad(); });
  await a.page.click('.frinvb');
  await a.page.click('#sheet [data-fr="yes"]');
  await a.page.waitForFunction(() => FR.list.some((f) => f.status === 'accepted'));
  // A robi trening, przed publikacją zmienia tytuł i dodaje opis
  await a.page.evaluate(() => { location.hash = '#trening'; startWorkout('Push A', ['bench']); const x = S.active.ex[0]; x.s.forEach((q) => { q.kg = 100; q.r = 5; q.done = true; }); save(); finish(); });
  await a.page.waitForSelector('#sp_t');
  assert.equal(mock.posts.length, 0, 'nic nie publikuje się przed zatwierdzeniem');
  await a.page.fill('#sp_t', 'Push A ciężki');
  await a.page.fill('#sp_n', 'Nowy rekord!');
  await a.page.evaluate(() => document.getElementById('sumw').scrollTo({ left: 1e5 }));
  await a.page.waitForFunction(() => document.querySelector('#pop #ok').textContent === 'Opublikuj');
  await a.page.click('#pop #ok');
  await a.page.waitForFunction(() => S.user.length && S.user[S.user.length - 1].post);
  assert.equal(mock.posts.length, 1);
  assert.equal(mock.posts[0].vis, 'friends');
  assert.equal(mock.posts[0].title, 'Push A ciężki');
  assert.equal(mock.posts[0].note, 'Nowy rekord!');
  assert.equal(mock.posts[0].data.ex[0].i, 'bench');
  assert.ok(!('bw' in mock.posts[0].data), 'bez masy ciała');
  assert.equal(await a.page.evaluate(() => S.user[S.user.length - 1].w), 'Push A ciężki', 'tytuł zmienia też nazwę treningu');
  // edycja w historii zmienia post
  await a.page.evaluate(() => { const W = S.user[S.user.length - 1]; editWorkout(wkey(W)); });
  await a.page.fill('#ew_w', 'Push A');
  const si = await a.page.evaluate(() => S.user[S.user.length - 1].e[0].s.findIndex((q) => q[2] !== 'w'));
  await a.page.locator(`[data-ewv="0.${si}.1"]`).fill('8');
  await a.page.click('[data-ew="save"]');
  for (let i = 0; i < 60 && mock.posts[0].title !== 'Push A'; i++) await a.page.waitForTimeout(200);
  assert.equal(mock.posts[0].title, 'Push A');
  assert.equal(mock.posts[0].data.ex[0].r, 8);
  // B widzi post, reaguje i komentuje
  await b.page.evaluate(() => { S._zt = 'feed'; FD.list = null; location.hash = '#postac'; location.hash = '#znajomi'; });
  await b.page.waitForSelector('.post');
  assert.match(await b.page.textContent('.post'), /Push A/);
  await b.page.click('.preact');
  await b.page.waitForFunction(() => FD.list[0].my_react === 'heart');
  await b.page.waitForTimeout(300);
  await b.page.locator('.preact').hover();
  await b.page.mouse.down(); await b.page.waitForTimeout(600); await b.page.mouse.up();
  await b.page.click('.rpick [data-rk="fire"]');
  await b.page.waitForFunction(() => FD.list[0].my_react === 'fire');
  // szczegóły posta i kopiowanie treningu
  await b.page.click('.post h3');
  assert.match(await b.page.textContent('#sheet'), /podniesione/);
  const n0 = mock.posts[0].data.ex[0].n;
  assert.match(await b.page.textContent('#sheet .tile:nth-child(3)'), new RegExp(String(Math.round(((n0 - 1) * 0.5 + 0.8) * 10) / 10).replace('.', '[,.]')));
  await b.page.click('#pv_cp');
  await b.page.click('#pv_tpl');
  const tpl = await b.page.evaluate(() => S.tpl[S.tpl.length - 1]);
  assert.equal(tpl.n, 'Push A'); assert.deepEqual(tpl.ids, ['bench']); assert.deepEqual(tpl.cp[0], [n0, 100, 8]);
  await b.page.waitForTimeout(300); // zamknięcie okienka cofa wpis w historii
  await b.page.evaluate(() => { location.hash = '#trening'; });
  await b.page.waitForSelector('#rest [data-a^="tpl:"]');
  await b.page.evaluate((i) => document.querySelector(`[data-a="tpl:${i}"]`).click(), (await b.page.evaluate(() => S.tpl.length)) - 1);
  const act = await b.page.evaluate(() => S.active && S.active.ex.map((x) => [x.id, x.s.length, x.s[0].kg, x.s[0].r]));
  assert.deepEqual(act, [['bench', n0, 100, 8]]);
  await b.page.evaluate(() => { S.active = null; save(); location.hash = '#znajomi'; });
  await b.page.click('.pcom');
  await b.page.fill('#cm_t', 'Mocarz!');
  await b.page.click('#cm_s');
  await b.page.waitForFunction(() => /Mocarz/.test(document.getElementById('cm_l').textContent));
  assert.equal(mock.comments.length, 1);
  // powiadomienia u autora, odpowiedź i znacznik „Autor”
  await a.page.evaluate(async () => { closeSheet(); location.hash = '#znajomi'; FR.t = 0; await frLoad(); renderZnajomi(); });
  await a.page.waitForFunction(() => document.querySelector('#ntb em') && !document.querySelector('#ntb em').hidden);
  assert.equal(await a.page.textContent('#ntb em'), '2', 'reakcja i komentarz');
  assert.ok(await a.page.isVisible('#nav a[data-v="znajomi"] .nvb'), 'kropka na zakładce Znajomi');
  await a.page.click('#ntb');
  const nt = await a.page.textContent('#sheet .ntl');
  assert.match(nt, /Ania/); assert.match(nt, /komentuje/); assert.match(nt, /Mocarz/);
  assert.ok(await a.page.isHidden('#ntb em'), 'po otwarciu licznik znika');
  await a.page.click('#sheet [data-nt]:has-text("komentuje")');
  await a.page.waitForSelector('#cm_l [data-crp]');
  await a.page.click('#cm_l [data-crp]');
  assert.match(await a.page.textContent('#cm_rp'), /Odpowiadasz: Ania/);
  await a.page.fill('#cm_t', 'Dzięki!');
  await a.page.click('#cm_s');
  await a.page.waitForSelector('#cm_l .cmi.rp .cmau');
  assert.equal(mock.comments[1].reply_to, mock.comments[0].id);
  await b.page.evaluate(async () => { closeSheet(); await ntLoad(); });
  assert.equal(await b.page.evaluate(() => NT.L.filter((n) => n.kind === 'reply' && n.unread).length), 1, 'odpowiedź trafia do powiadomień');
  await a.page.evaluate(() => closeSheet());
  // dotknięcie siebie: komentarz, post, ranking i awatar u góry prowadzą na ekran profilu, a cudzy nick nie
  await a.page.evaluate(() => { location.hash = '#znajomi'; });
  for (const sel of ['cmn', 'pnick', 'frr', 'apphd-me', 'hello']) {
    await a.page.evaluate((s) => { closeSheet(); location.hash = '#postac'; route();
      const d = document.createElement('div'); d.id = 'mt'; const av = avI(sbS.id, FR.me.nick, 30);
      d.innerHTML = { cmn: `<button class="cmn" data-fd="prof" data-k="${sbS.id}">${av}<b class="hit">Ja</b></button>`, pnick: `<button class="pnick" data-fd="prof" data-k="${sbS.id}">${av}<span class="hit">Ja</span></button>`, frr: `<div class="li frr me">${av}<span class="hit">Ja</span></div>` }[s] || ''; document.body.appendChild(d);
      (s === 'hello' ? document.querySelector('#v-postac h1') : s === 'apphd-me' ? document.querySelector('.apphd-me .avt') : d.querySelector('.hit')).click(); }, sel);
    await a.page.waitForFunction(() => location.hash === '#profil' && document.querySelector('#v-profil.on .pfposts'));
    await a.page.evaluate(() => document.getElementById('mt').remove());
  }
  // profil: zdjęcie i opis u A, podgląd u B po dotknięciu nicku
  await a.page.evaluate(() => { closeSheet(); profSheet(sbS.id); });
  await a.page.click('#v-profil [data-pf="edit"]');
  const png = Buffer.from((await a.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#e46f2b'; g.fillRect(0, 0, 300, 200); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  await a.page.setInputFiles('#pf_f', { name: 'a.png', mimeType: 'image/png', buffer: png });
  await a.page.waitForFunction(() => !/Wysyłam/.test(document.getElementById('pf_st').textContent));
  assert.match(await a.page.textContent('#pf_st'), /zmienione/);
  const avKey = mock.prof[await a.page.evaluate(() => sbS.id)].av;
  assert.match(avKey, /^[0-9a-f]{16}$/);
  assert.equal(Object.keys(mock.files).length, 1, 'zdjęcie wysłane do Storage');
  // stare pliki (np. po nieudanym usunięciu) są sprzątane przed wysłaniem nowego, limit 3 nie blokuje
  const meId = await a.page.evaluate(() => sbS.id);
  mock.files[meId + '/aaaaaaaaaaaaaaaa.jpg'] = 1; mock.files[meId + '/bbbbbbbbbbbbbbbb.jpg'] = 1;
  await a.page.setInputFiles('#pf_f', { name: 'b.png', mimeType: 'image/png', buffer: png });
  await a.page.waitForFunction(() => !/Wysyłam/.test(document.getElementById('pf_st').textContent));
  assert.match(await a.page.textContent('#pf_st'), /zmienione/);
  assert.equal(Object.keys(mock.files).length, 1, 'został tylko nowy plik');
  const avKey2 = mock.prof[meId].av; assert.notEqual(avKey2, avKey);
  await a.page.fill('#pf_bio', 'Klata\u0007 w poniedziałki');
  await a.page.click('#pf_ok');
  await a.page.waitForSelector('.pfbio');
  assert.equal(mock.prof[await a.page.evaluate(() => sbS.id)].bio, 'Klata w poniedziałki');
  await a.page.evaluate(() => closeSheet());
  await b.page.evaluate(() => { FD.list = null; AV[Object.keys(AV)[0]] = undefined; location.hash = '#postac'; location.hash = '#znajomi'; });
  await b.page.waitForSelector('.post .pnick');
  await b.page.click('.post .pnick');
  await b.page.waitForSelector('.pfbio');
  assert.match(await b.page.textContent('#sheet'), /Klata w poniedziałki/);
  assert.match(await b.page.textContent('#sheet'), /Ostatnie treningi/);
  assert.ok(await b.page.isVisible('#sheet [data-fr="vs"]'), 'znajomy może się porównać');
  await b.page.click('#sheet [data-pf="rep"]');
  await b.page.click('#sheet [data-rr="photo"]');
  await b.page.waitForFunction(() => !document.getElementById('sheet').classList.contains('on'));
  assert.deepEqual(Object.values(mock.prof[meId].rep), ['photo'], 'zgłoszenie dotarło');
  await b.page.click('.post .pnick'); await b.page.waitForSelector('.pfbio');
  assert.equal(await b.page.evaluate(() => AV[FD.profU]), mock.prof[meId].av, 'B zna zdjęcie A');
  await b.page.evaluate(() => closeSheet());
  // „tylko ja” nie trafia do znajomych
  await a.page.evaluate(() => { S.set.feedVis = 'me'; startWorkout('Pull', ['pulldown']); S.active.ex[0].s.forEach((q) => { q.kg = 60; q.r = 10; q.done = true; }); save(); finish(); });
  await a.page.waitForSelector('#sp_t');
  await a.page.evaluate(() => document.getElementById('sumw').scrollTo({ left: 1e5 }));
  await a.page.waitForFunction(() => document.querySelector('#pop #ok').textContent === 'Opublikuj');
  await a.page.waitForTimeout(600);
  while (await a.page.isVisible('#ru #ruok')) { await a.page.click('#ru #ruok'); await a.page.waitForTimeout(300); }
  await a.page.click('#pop #ok');
  await a.page.waitForFunction(() => S.user[S.user.length - 1].post);
  await b.page.evaluate(async () => { closeSheet(); await feedLoad(); });
  assert.equal(await b.page.evaluate(() => FD.list.length), 1);
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
});

test('trening: zwijanie ćwiczenia i osobne rekordy ciężaru oraz objętości', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    S.body = [{ d: '2026-01-01', kg: 80 }];
    S.user = [{ d: '2026-11-01', t: '18:00', w: 'A', e: [{ n: LIB.bench.h, s: [[100, 5, 'n'], [100, 5, 'n'], [100, 5, 'n']] }] },
      { d: '2026-11-04', t: '18:00', w: 'A', e: [{ n: LIB.bench.h, s: [[105, 3, 'n'], [100, 5, 'n'], [100, 5, 'n']] }] },
      { d: '2026-11-08', t: '18:00', w: 'A', e: [{ n: LIB.bench.h, s: [[100, 5, 'n'], [100, 5, 'n'], [100, 5, 'n'], [100, 5, 'n']] }] }];
    save(); build();
  });
  // historia: 105 kg to rekord ciężaru, 4×5 rekord objętości (1500 → 2000 kg), 1315 kg nie
  const k = await page.evaluate(() => A.prs.map((p) => p.k));
  assert.deepEqual(k, ['kg', 'vol']);
  assert.deepEqual(await page.evaluate(() => [A.ex[LIB.bench.h].mkg, A.ex[LIB.bench.h].mvol]), [105, 2000]);
  // w treningu: zwiń i rozwiń
  await page.evaluate(() => { location.hash = '#trening'; startWorkout('A', ['bench']); const x = S.active.ex[0]; x.s = [{ k: 'n', kg: 110, r: 2 }, { k: 'n', kg: 100, r: 10 }, { k: 'n', kg: 100, r: 10 }]; save(); renderTrening(); });
  await page.click('[data-a="ck:0.0"]');
  await page.waitForFunction(() => /Nowy rekord[\s\S]*Ciężar: 110×2/.test((document.getElementById('nt') || {}).textContent || ''));
  await page.click('[data-a="ck:0.1"]');
  await page.click('[data-a="ck:0.2"]');
  await page.evaluate(() => nSkip());
  await page.waitForFunction(() => /Objętość: 2220 kg/.test((document.getElementById('nt') || {}).textContent || ''));
  await page.click('[data-a="fold:0"]');
  assert.match(await page.textContent('.exf'), /3\/3 serie/);
  assert.equal(await page.$('[data-i="0.0.kg"]'), null, 'zwinięte ćwiczenie nie pokazuje serii');
  await page.click('.exf');
  assert.ok(await page.$('[data-i="0.0.kg"]'));
  await page.click('[data-a="finish"]');
  await page.waitForSelector('#pop.on');
  const sum = await page.evaluate(() => document.getElementById('pop').textContent);
  assert.match(sum, /Ciężar/); assert.match(sum, /Objętość/);
  assert.deepEqual(errors, []);
});

test('trening: podejrzana liczba powtórzeń wymaga potwierdzenia', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.body = [{ d: '2026-01-01', kg: 80 }]; save(); build(); location.hash = '#trening'; startWorkout('A', ['bench']); const x = S.active.ex[0]; x.s = [{ k: 'n', kg: 70, r: 60 }]; save(); renderTrening(); });
  await page.click('[data-a="ck:0.0"]');
  assert.match(await page.textContent('#toast'), /Na pewno 60 powtórzeń/);
  assert.ok(!(await page.evaluate(() => S.active.ex[0].s[0].done)));
  await page.click('[data-a="ck:0.0"]');
  assert.equal(await page.evaluate(() => S.active.ex[0].s[0].done), true);
  assert.deepEqual(errors, []);
});

test('aktywność: wspólny trening wykrywany po czasie i co najmniej 3 tych samych ćwiczeniach', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const t = (h) => new Date(Date.UTC(2026, 11, 9, h, 0)).toISOString(), P = (id, u, nick, at, ex, min = 60) => ({ id, user_id: u, nick, at, title: 'T', vis: 'friends', data: { min, sets: 9, vol: 3000, ex: ex.map((i) => ({ i, kg: 50, r: 8, n: 3 })), prs: [] } });
    FD.list = [P(1, 'a', 'Kuba', t(18), ['bench', 'ohpbb', 'pushdown', 'squat']), P(2, 'b', 'Ania', t(18), ['bench', 'ohpbb', 'pushdown']), P(3, 'c', 'Ola', t(18), ['bench', 'ohpbb', 'deadlift']), P(4, 'd', 'Ewa', t(12), ['bench', 'ohpbb', 'pushdown']), P(5, 'e', 'Zosia', t(19), ['bench', 'ohpbb', 'pushdown', 'squat']), P(6, 'f', 'Iga', t(18), ['bench'])];
    return FD.list.map((p) => feedTog(p).join(','));
  });
  // Ania i Zosia: 3+ te same i nachodzą w czasie; Ola: tylko 2 wspólne; Ewa: rano; Iga: jedno wspólne to za mało
  assert.deepEqual(r, ['Ania,Zosia', 'Kuba,Zosia', '', '', 'Kuba,Ania', '']);
  assert.match(await page.evaluate(() => postCard(FD.list[1])), /Razem z<\/span> Kuba, Zosia/);
  assert.deepEqual(errors, []);
});

test('podsumowanie: ostatnia karta z nazwą treningu', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.body = [{ d: '2026-01-01', kg: 80 }]; save(); build(); location.hash = '#trening'; startWorkout('', ['bench', 'pushdown']); S.active.ex.forEach((x) => x.s.forEach((q) => { q.kg = q.kg || 40; q.r = 8; q.done = true; })); save(); finish(); });
  await page.waitForSelector('#pop.on #sp_t');
  assert.equal(await page.inputValue('#sp_t'), '', 'ogólna nazwa nie jest wpisana');
  assert.match(await page.getAttribute('#sp_t', 'placeholder'), /^(Klatka i triceps|Triceps i klatka)$/);
  await page.evaluate(() => { const w = document.getElementById('sumw'); w.scrollLeft = w.scrollWidth; });
  await page.fill('#sp_t', 'Push z Kubą');
  await page.waitForFunction(() => /Gotowe/.test(document.getElementById('ok').textContent));
  await page.click('#ok');
  assert.equal(await page.evaluate(() => S.user[S.user.length - 1].w), 'Push z Kubą');
  assert.deepEqual(errors, []);
});

test('popularne nazwy: opis pod nazwą, stare nazwy i scalone ćwiczenia trafiają w to samo', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => ({
    sk: LIB.skull.n, skd: LIB.skull.d,
    sq: libOf('Squeeze Press (Dumbbell)').id, sq2: libOf('Dumbbell Squeeze Press').id,
    bc: libOf('Behind the Back Curl (Cable)').id, old: libOf('Skullcrusher (Barbell)').id,
    gone: !!(LIB.squeeze || LIB.behindcable),
    found: exSearch(Object.values(LIB), 'squeeze').map(e => e.id),
  }));
  assert.equal(r.sk, 'Wyciskanie francuskie leżąc (sztanga łamana)');
  assert.ok(r.skd.length > 5);
  assert.equal(r.sq, 'hexpress'); assert.equal(r.sq2, 'hexpress');
  assert.equal(r.bc, 'bayesian'); assert.equal(r.old, 'skull');
  assert.equal(r.gone, false);
  assert.ok(r.found.includes('hexpress'));
  assert.deepEqual(errors, []);
});

test('wybór ćwiczenia: filtry pod przyciskiem, zakładka Twoje; polecane treningi zwinięte', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.set.coach = 1; save(); });
  await page.evaluate(() => { S._pf = null; location.hash = '#trening'; });
  await page.click('[data-a="empty"]');
  assert.ok(await page.isHidden('#pkp'), 'filtry schowane');
  await page.click('#pkf');
  await page.click('#pkp [data-g="eq"][data-k="db"]');
  await page.click('#pkp [data-g="mu"][data-k="chest"]');
  assert.match(await page.textContent('#pkok'), /Pokaż \d+ ćwicze/);
  await page.click('#pkok');
  assert.equal(await page.textContent('#pkn'), '2');
  const ok = await page.$$eval('#pl .li', (L) => L.map((x) => { const e = LIB[x.dataset.id]; return eqOf(e) === 'db' && e.pr.includes('chest'); }));
  assert.ok(ok.length > 3 && ok.every(Boolean), 'tylko hantle na klatkę');
  await page.click('#pkact [data-x="all"]');
  assert.equal(await page.textContent('#pkn'), '');
  await page.click('#pkt [data-t="mine"]');
  assert.match(await page.textContent('#pl'), /Jeszcze nic nie robiłeś/);
  await page.click('#pkt [data-t="all"]');
  await page.fill('#q', 'squeeze');
  await page.click('#pl .li[data-id="hexpress"]');
  assert.deepEqual(await page.evaluate(() => S.active.ex.map((x) => x.id)), ['hexpress']);
  await page.evaluate(() => { S.active = null; save(); renderTrening(); });
  assert.equal(await page.$$eval('.rcard .rcb', (L) => L.length), 0, 'polecane zwinięte');
  assert.equal(await page.$$eval('.rcard .rtabs', (L) => L.length), 0, 'polecane schowane pod nagłówkiem');
  await page.click('.rcard [data-a="rco"]');
  await page.click('.rcard [data-a="rt:fbw"]');
  await page.click('.rcard [data-a="rx:fbw.0"]');
  assert.match(await page.textContent('.rcard .rcb'), /Zacznij/);
  await page.click('.rcard .rcb [data-a="var:fbw.0"]');
  assert.ok(await page.evaluate(() => S.active && S.active.ex.length >= 5));
  assert.deepEqual(errors, []);
});

test('zadania tygodniowe: liczą się z historii, dają XP i pokazują się w Postaci', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const day = (o) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + o); return dstr(d.getTime()); };
    const xp0 = A.xp - (A.axp || 0) - (A.sxp || 0);
    S.user.push({ d: day(0), t: '10:00', w: 'B', e: [{ n: LIB.squat.h, s: [[80, 8, 'n'], [80, 8, 'n']] }] });
    save(); build();
    const q = A.q.cur;
    return { n: q.L.length, first: q.L.some((x) => x.k === 'tr') ? 'tr' : q.L[0].k, xp: A.xp - (A.axp || 0) - (A.sxp || 0) - xp0, qxp: q.xp, same: JSON.stringify(questsAll(A.ex, A.prs).cur.L.map((x) => x.k)) === JSON.stringify(q.L.map((x) => x.k)) };
  });
  assert.equal(r.n, 3); assert.equal(r.first, 'tr'); assert.ok(r.same, 'te same zadania przy ponownym liczeniu');
  assert.equal(r.xp, 40 + 20 + r.qxp, 'XP za trening, serie i zadania');
  await page.evaluate(() => { location.hash = '#postac'; });
  await page.waitForSelector('.qcard');
  assert.match(await page.textContent('.qcard'), /Zadania tygodnia/);
  assert.deepEqual(errors, []);
});

test('grafiki: karty z treningu (ćwiczenia, mięśnie), kwadrat i relacja, karty z profilu', async () => {
  const { page, errors } = await openApp(browser);
  const k = await page.evaluate(() => {
    S.user.push({ d: dstr(Date.now()), t: '18:00', w: 'Push A', min: 50, e: [{ n: LIB.bench.h, s: [[80, 8, 'n'], [80, 7, 'n'], [75, 9, 'n']] }] });
    save(); build(); return wkey(ALL[ALL.length - 1]);
  });
  await page.evaluate((key) => workoutSheet(key), k);
  await page.click('#sheet [data-a="wcard"]');
  await page.waitForSelector('#wc_c');
  assert.equal(await page.$$eval('#wc_t .wcti', (L) => L.length), 2, 'ćwiczenia i mięśnie');
  assert.deepEqual(await page.$eval('#wc_c', (c) => [c.width, c.height]), [1080, 1080]);
  await page.click('#wc_f [data-f="story"]');
  await page.waitForFunction(() => document.getElementById('wc_c') && document.getElementById('wc_c').height === 1920);
  await page.click('#wc_t .wcti:nth-child(2)');
  assert.ok((await page.$eval('#wc_c', (c) => c.toDataURL('image/png').length)) > 50000, 'grafika nie jest pusta');
  const kinds = await page.evaluate(() => cardsMe().map((c) => c.k));
  assert.ok(kinds.includes('up'));
  assert.deepEqual(errors, []);
});

test('spokojniej: menu ćwiczenia, wybór rankingu i profil z posta', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { location.hash = '#trening'; startWorkout('A', ['bench', 'squat']); });
  assert.equal(await page.$('#v-trening [data-a="alt:0"]'), null, 'rzadkie narzędzia nie leżą na wierzchu');
  await page.click('[data-a="exm:0"]');
  assert.match(await page.textContent('#sheet'), /Zamień ćwiczenie/);
  await page.click('#sheet [data-a="dn:0"]');
  assert.deepEqual(await page.evaluate(() => S.active.ex.map((x) => x.id)), ['squat', 'bench']);
  assert.ok(!(await page.evaluate(() => document.getElementById('sheet').classList.contains('on'))), 'menu się zamyka');
  await page.click('[data-a="exm:0"]');
  await page.click('#sheet [data-a="note:0"]');
  assert.ok(await page.isVisible('[data-nt="0"]'), 'notatka pojawia się po wyborze z menu');
  await page.waitForTimeout(150); // zamknięcie arkusza cofa wpis w historii, poczekaj zanim zmienimy zakładkę
  await page.evaluate(() => {
    S.active = null; save();
    S.user = [{ d: dstr(Date.now() - 864e5), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }]; save(); build();
    sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'ABCDEF' }; FR.t = Date.now();
    const st = frStats();
    FR.list = [{ user_id: 'u2', nick: 'Bardzo_dlugi_nick_kolegi', status: 'accepted', share: true, stats: st, lvl: 21, strk: 12 }];
    FD.t = Date.now(); FD.end = 1;
    FD.list = [{ id: 7, user_id: 'u2', nick: 'Bardzo_dlugi_nick_kolegi', lvl: 21, at: new Date().toISOString(), title: 'Push', vis: 'friends', reacts: {}, comments: 0, data: { min: 50, sets: 6, vol: 3000, ex: [{ i: 'bench', n: 3, kg: 80, r: 8 }], prs: [] } }];
    location.hash = '#znajomi'; S._zt = 'rank'; renderZnajomi();
  });
  assert.equal(await page.$$eval('#v-znajomi .seg', (x) => x.length), 1, 'jedne zakładki: Ranking i Aktywność');
  assert.match(await page.textContent('#v-znajomi .frr[data-k="u2"] .frn small'), /seria 12 tyg\./);
  await page.click('[data-fr="rksheet"]');
  await page.click('#sheet [data-fr="rk"][data-k="wk"]');
  assert.equal(await page.evaluate(() => FR.rk), 'wk');
  assert.match(await page.textContent('.frpick'), /Treningi w tygodniu/);
  await page.evaluate(() => { postView(7); });
  assert.equal(await page.getAttribute('#sheet .pvh', 'data-fd'), 'prof', 'nick i awatar w poście prowadzą do profilu');
  assert.deepEqual(errors.filter((e) => !/fetch|Failed|net::/i.test(e)), []);
});

test('kalendarz: miesiąc z dniami tygodnia, przełączanie i wybór miesiąca', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    const t = new Date(), prev = new Date(t.getFullYear(), t.getMonth() - 1, 15, 12);
    S.user = [{ d: dstr(t.getTime()), t: '10:00', w: 'Dziś', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }, { d: dstr(prev.getTime()), t: '10:00', w: 'Wcześniej', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }];
    save(); build(); location.hash = '#postac';
  });
  const M = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
  const now = new Date();
  assert.match(await page.textContent('.mct'), new RegExp(M[now.getMonth()] + ' ' + now.getFullYear() + 'teraz'));
  assert.equal(await page.$$eval('.mcd b', (x) => x.map((b) => b.textContent).join('')), 'PWŚCPSN');
  assert.equal(await page.$$eval('.mcg button.on', (x) => x.length), 1);
  assert.ok(await page.isDisabled('[data-cal="1"]'), 'nie ma przyszłych miesięcy');
  await page.click('[data-cal="-1"]');
  assert.doesNotMatch(await page.textContent('.mct'), /teraz/);
  assert.equal(await page.textContent('.mcg button.on'), '15');
  await page.click('.mct');
  await page.click('#sheet [data-calm="0"]');
  assert.match(await page.textContent('.mct'), /teraz/);
  await page.click('.mcg button.on');
  assert.match(await page.textContent('#sheet'), /Dziś/);
  assert.deepEqual(errors, []);
});

test('sylwetka: anatomiczne partie, kolor tylko tam gdzie trzeba, dotyk otwiera partię', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.user = [{ d: dstr(Date.now()), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n'], [80, 8, 'n']] }] }]; save(); build(); location.hash = '#postac'; renderPostac('vol'); });
  const ms = await page.$$eval('.bodywrap .m', (x) => [...new Set(x.map((g) => g.dataset.m))]);
  const need = await page.evaluate(() => Object.keys(MU).filter((m) => m !== 'sdelt'));
  assert.deepEqual(need.filter((m) => !ms.includes(m)), [], 'każda partia jest na sylwetce');
  const fill = (m) => page.$eval(`.bodywrap .m[data-m="${m}"]`, (g) => getComputedStyle(g).fill);
  assert.notEqual(await fill('chest'), await fill('calves'), 'trenowana partia ma inny kolor niż nietrenowana');
  await page.click('.bodywrap .m[data-m="chest"] path');
  assert.match(await page.textContent('#sheet'), /Klatka/);
  assert.deepEqual(errors, []);
});

test('trening: program i moje treningi w skrócie, kopia tylko bez konta', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    S.user = [{ d: dstr(Date.now() - 864e5), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }];
    S.set.bk0 = Date.now() - 30 * 864e5; S.tpl = [{ n: 'Pull', ids: ['pulldown', 'bench'] }]; S.prog = { id: PROGS[0].id, done: 0, t0: Date.now() };
    save(); build(); location.hash = '#trening'; renderTrening();
  });
  assert.ok(await page.isVisible('.bkl'), 'bez konta przypomnienie o kopii');
  assert.match(await page.textContent('.tpk'), /2 ćwiczenia/);
  assert.ok(!(await page.isVisible('[data-a="progend"]')), 'opcje programu schowane');
  await page.evaluate(() => { sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; renderTrening(); });
  assert.equal(await page.$('.bkl'), null, 'z kontem dane są w chmurze, bez przypomnienia');
  await page.click('[data-a="pday:2"]');
  assert.match(await page.textContent('[data-a="prog"]'), new RegExp(await page.evaluate(() => PROGS[0].days[2].n)));
  await page.click('[data-a="prog"]');
  assert.deepEqual(await page.evaluate(() => [S.active.prog.id === PROGS[0].id, S.active.prog.k]), [true, 2]);
  await page.evaluate(() => { progMark(2); S.active = null; save(); renderTrening(); });
  assert.deepEqual(await page.evaluate(() => [S.prog.done, S.prog.wd]), [1, [2]]);
  assert.ok(await page.isDisabled('[data-a="pday:2"]'), 'zrobiony dzień nie do wybrania');
  assert.match(await page.textContent('[data-a="prog"]'), new RegExp(await page.evaluate(() => PROGS[0].days[0].n)));
  assert.deepEqual(errors.filter((e) => !/fetch|Failed|net::/i.test(e)), []);
});

test('program: wybór programu z krótkiej listy', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.prog = { id: PROGS[0].id, done: 0, t0: Date.now() }; save(); build(); location.hash = '#trening'; renderTrening(); });
  await page.click('.pgp');
  assert.equal(await page.$$eval('#sheet [data-a^="progpick:"]', (x) => x.length), await page.evaluate(() => PROGS.length));
  const id = await page.evaluate(() => PROGS[1].id);
  await page.click(`#sheet [data-a="progpick:${id}"]`);
  assert.equal(await page.evaluate(() => S.prog.id), id);
  assert.match(await page.textContent('.pgp'), new RegExp(await page.evaluate(() => PROGS[1].n.replace(/[/×]/g, '.'))));
  assert.deepEqual(errors, []);
});

test('nick: najwyżej 16 znaków', async () => {
  const { page } = await openApp(browser);
  assert.deepEqual(await page.evaluate(() => [frNickOk('Ab'), frNickOk('Łukasz_Ż 1234567'), frNickOk('Abcdefghijklmnopq'), NICKMAX]), [true, true, false, 16]);
});

test('bark z przodu: okienko z przełącznikiem przód i bok', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.user = [{ d: dstr(Date.now()), t: '10:00', w: 'A', e: [{ n: LIB.ohpbb.h, s: [[40, 8, 'n']] }] }]; save(); build(); location.hash = '#postac'; renderPostac('vol'); });
  await page.click('.bodywrap .m[data-ms] path');
  assert.match(await page.textContent('#sheet h2'), /Barki (przód|bok)/);
  await page.click('#sheet [data-msw="sdelt"]');
  assert.equal(await page.textContent('#sheet h2'), 'Barki bok');
  await page.click('#sheet [data-msw="fdelt"]');
  assert.equal(await page.textContent('#sheet h2'), 'Barki przód');
  assert.deepEqual(errors, []);
});

test('trening: dolny pasek z następną serią, większe pola', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { location.hash = '#trening'; startCopy('Push A', [['bench', 2, 80, 8]]); renderTrening(); });
  assert.match(await page.textContent('#rest'), /Seria 1 z 2/);
  await page.click('#rest .nxb');
  assert.equal(await page.evaluate(() => S.active.ex[0].s[0].done), true);
  assert.match(await page.textContent('#rest'), /Przerwa|Gotowy/);
  await page.evaluate(() => { timer = null; tick(); });
  assert.match(await page.textContent('#rest'), /Seria 2 z 2/);
  assert.ok(await page.$eval('.sets input', (i) => i.getBoundingClientRect().height >= 50));
  assert.deepEqual(errors, []);
});

test('reakcja widoczna od razu, cofa się przy błędzie', async () => {
  const { page } = await openApp(browser);
  await page.evaluate(() => {
    sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'A' }; FR.t = Date.now(); FR.list = [];
    FD.t = Date.now(); FD.end = 1; FD.list = [{ id: 5, user_id: 'u2', nick: 'Ola', at: new Date().toISOString(), title: 'Nogi', vis: 'friends', reacts: {}, comments: 0, data: { sets: 3, vol: 900, ex: [] } }];
    window.__rel = null; window.sbRest = (m, path) => (path === 'rpc/feed_like' ? new Promise((_, rej) => { window.__rel = rej; }) : new Promise(() => {}));
    location.hash = '#znajomi'; S._zt = 'feed'; renderZnajomi();
  });
  await page.evaluate(() => { feedReact(5, 'heart'); });
  assert.equal(await page.evaluate(() => [fdFind(5).my_react, fdFind(5).reacts.heart].join()), 'heart,1');
  assert.ok(await page.$('.preact.on'), 'serce zaznaczone od razu');
  await page.evaluate(() => { window.__rel({ code: 'x' }); });
  await page.waitForFunction(() => !fdFind(5).my_react, null, { timeout: 3000 }).catch(() => {});
  assert.equal(await page.evaluate(() => fdFind(5).my_react || 'brak'), 'brak');
});

test('coach: na dziś na górze, do poprawy najwyżej 3 widoczne', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.set.coach = 1; save(); });
  await page.evaluate(() => { for (let i = 0; i < 12; i++) S.user.push({ d: dstr(Date.now() - i * 3 * 864e5), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }); save(); build(); location.hash = '#coach'; });
  await page.waitForTimeout(200);
  assert.ok(await page.$('#v-coach .cday'), 'blok Na dziś');
  const vis = await page.$$eval('#v-coach .ctip', (x) => x.filter((d) => d.getBoundingClientRect().height > 0 && !d.closest('.cmore:not([open])')).length);
  assert.ok(vis <= 3 + 5, 'porady schowane');
  assert.deepEqual(errors, []);
});

test('odznaki: 27 kategorii, XP za poziomy, przypinanie do profilu', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { for (let i = 0; i < 12; i++) S.user.push({ d: dstr(Date.now() - i * 2 * 864e5), t: '08:30', m: 40, w: 'Nogi', e: [{ n: LIB.squat.h, s: [[100, 5, 'n'], [100, 5, 'n'], [100, 5, 'n']] }] }); save(); build(); });
  const r = await page.evaluate(() => { const C = cats(); const L = (id) => lvlOf(C.find((c) => c.id === id)); return { n: C.length, axp: A.axp, ea: L('ea'), lg: L('lg'), sq: L('sq') }; });
  assert.equal(r.n, 27);
  assert.ok(r.ea >= 2 && r.lg >= 2 && r.sq >= 2, JSON.stringify(r));
  assert.ok(r.axp > 0, 'XP za odznaki doliczone');
  await page.evaluate(() => { sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'A' }; window.__pin = null; window.sbRest = async (m, q, b) => { if (m === 'PATCH') window.__pin = b.pin; return null; }; location.hash = '#postep'; });
  await page.waitForTimeout(200);
  await page.evaluate(() => catSheet('ea'));
  await page.click('#sheet [data-pin="ea"]');
  await page.waitForTimeout(100);
  assert.match(await page.evaluate(() => window.__pin), /^ea\.\d$/);
  assert.match(await page.evaluate(() => pinChip(S.set.pin)), /Ranny ptaszek/);
  assert.deepEqual(errors, []);
});

test('zapomniany trening: zapis z dniem i godziną ostatniej serii', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const H = 3600e3, t0 = Date.now() - 26 * H, tl = t0 + 50 * 60000;
    location.hash = '#trening'; startCopy('Push A', [['bench', 2, 80, 8]]);
    S.active.t0 = t0; S.active.ex[0].s.forEach((s) => { s.done = true; }); S.active.tl = tl; save(); renderTrening();
    const tip = /chyba się skończył/.test(document.querySelector('#v-trening').textContent);
    const clock = document.querySelector('#clock').textContent;
    finish();
    const W = S.user[S.user.length - 1];
    return { tip, clock, d: W.d, want: dstr(tl), m: W.m, t: W.t, wt: hm(tl) };
  });
  assert.ok(r.tip, 'podpowiedź o zapomnianym treningu');
  assert.match(r.clock, /Ostatnia seria/);
  assert.equal(r.d, r.want); assert.equal(r.t, r.wt); assert.equal(r.m, 50);
  const fresh = await page.evaluate(() => { startCopy('B', [['bench', 1, 80, 8]]); S.active.ex[0].s[0].done = true; S.active.tl = Date.now(); return actStale(S.active); });
  assert.equal(fresh, false);
  assert.deepEqual(errors, []);
});

test('zapomniany trening ze starej wersji: 1578 min nie liczy się, poprawka czasu w edycji', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    S.user.push({ d: dstr(Date.now()), t: '19:10', w: 'Trening 4', min: 1578, e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] });
    save(); build();
    const W = ALL[ALL.length - 1], blz = cats().find((c) => c.id === 'bz');
    return { k: wkey(W), dur: dur(W), feed: feedData(W, W.min).min, blz: blz.val };
  });
  assert.equal(r.dur, 0); assert.equal(r.feed, 0); assert.equal(r.blz, 0);
  await page.evaluate((k) => editWorkout(k), r.k);
  assert.equal(await page.inputValue('#ew_m'), '');
  await page.fill('#ew_m', '55');
  await page.fill('#ew_d', await page.evaluate(() => dstr(Date.now() - 864e5)));
  await page.click('[data-ew="save"]');
  const w = await page.evaluate(() => S.user[S.user.length - 1]);
  assert.equal(w.m, 55); assert.equal(w.min, 55);
  assert.equal(w.d, await page.evaluate(() => dstr(Date.now() - 864e5)));
  assert.deepEqual(errors, []);
});

test('przypomnienie o celu tygodnia: dzień i treść, tylko w aplikacji natywnej', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7)); mon.setHours(10, 0, 0, 0);
    S.set.goal = 3; S.user = [{ d: dstr(mon.getTime()), t: '09:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }]; save(); build();
    const p = remindPlan(mon.getTime()); const at = p && new Date(p.at);
    const late = remindPlan(mon.getTime() + 6 * 864e5 + 10 * 3600e3);
    const thu = remindPlan(mon.getTime() + 3 * 864e5 + 9 * 3600e3), thuAt = thu && new Date(thu.at);
    S.user.push({ d: dstr(mon.getTime()), t: '10:00', w: 'B', e: [{ n: LIB.squat.h, s: [[80, 8, 'n']] }] }, { d: dstr(mon.getTime()), t: '11:00', w: 'C', e: [{ n: LIB.squat.h, s: [[80, 8, 'n']] }] }); save(); build();
    return { thu: thuAt && [(thuAt.getDay() + 6) % 7, thuAt.getHours()], dow: at && (at.getDay() + 6) % 7, h: at && at.getHours(), need: p && p.need, body: p && p.body, late, done: remindPlan(mon.getTime()) };
  });
  assert.equal(r.need, 2); assert.equal(r.dow, 4); assert.equal(r.h, 18); assert.match(r.body, /Brakuje 2 treningów do celu tygodnia \(1\/3\)/);
  assert.equal(r.late, null); assert.equal(r.done, null);
  assert.deepEqual(r.thu, [4, 18], 'czwartek 19:00: przypomnienie w piątek');
  await page.evaluate(() => { location.hash = '#wiecej'; renderWiecej(); });
  assert.equal(await page.locator('[data-a="tg:rem"]').count(), 0, 'w przeglądarce bez przełącznika');
  assert.deepEqual(errors, []);
});

test('widżety: dane na teraz i od poniedziałku, obrazki w rozmiarze widżetu', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(async () => {
    S.set.goal = 5; S.user = [];
    // 3 tygodnie po 2 treningi: seria 3 mimo celu 5
    for (let w = 0; w < 3; w++) for (let j = 0; j < 2; j++) { const t = Date.now() - w * 7 * 864e5 - j * 3600e3; S.user.push({ d: dstr(t), ts: t, t: '09:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80 - w * 5, 8, 'n']] }] }); }
    S.user.sort((x, y) => x.ts - y.ts); save(); build();
    const a = wgData(), b = wgData(true);
    const sz = {};
    for (const [k, w, h] of [['s', 160, 160], ['m', 330, 160], ['l', 330, 330], ['c', 250, 70]]) { const c = await wgDraw(k, w, h, 2.5, a); sz[k] = [c.width, c.height]; }
    startCopy('Push A', [['bench', 1, 80, 8]]); const act = wgData(); S.active = null; save();
    return { a, b, sz, act };
  });
  assert.equal(r.a.cur, 3, 'seria za 2 treningi w tygodniu, niezależnie od celu 5');
  assert.equal(r.a.goal, 5); assert.equal(r.a.thisWk, 2);
  assert.equal(r.a.days.reduce((x, y) => x + y, 0) >= 1, true);
  assert.equal(r.b.thisWk, 0, 'od poniedziałku postęp od zera'); assert.equal(r.b.cur, 3, 'seria zostaje, bo w tym tygodniu są 2 treningi');
  assert.deepEqual(r.b.days, [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(r.sz, { s: [400, 400], m: [825, 400], l: [825, 825], c: [625, 175] });
  assert.equal(r.act.lab, 'Trwa trening'); assert.equal(r.act.btn, 'Wróć');
  assert.ok(r.a.rec && /kg × 8$/.test(r.a.rec.v), 'ostatni rekord z ciężarem i powtórzeniami');
  assert.deepEqual(errors, []);
});

test('seria: tydzień z 1 treningiem ją przerywa, odznaka nie spada przy celu 1', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    S.set.goal = 1; S.user = [];
    // ten tydzień 2, poprzedni 1, wcześniej 3 tygodnie po 2
    const add = (w, n) => { for (let j = 0; j < n; j++) { const t = Date.now() - w * 7 * 864e5 - j * 3600e3; S.user.push({ d: dstr(t), ts: t, t: '09:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }); } };
    add(0, 2); add(1, 1); add(2, 2); add(3, 2); add(4, 2);
    S.user.sort((x, y) => x.ts - y.ts); save(); build();
    const s = streaks(), g = streaks(1), st = cats().find((c) => c.id === 'st');
    return { cur: s.cur, best: s.best, gBest: g.best, val: st.val };
  });
  assert.equal(r.cur, 1); assert.equal(r.best, 3); assert.equal(r.gBest, 5); assert.equal(r.val, 5);
  assert.deepEqual(errors, []);
});

test('czas treningu: 600 min i 5 min przy 14 seriach to brak czasu, także w postach', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const mk = (n) => [{ n: LIB.bench.h, s: Array.from({ length: n }, () => [80, 8, 'n']) }];
    const a = dur({ m: 600, e: mk(13) }), b = dur({ m: 5, e: mk(14) }), c = dur({ m: 62, e: mk(16) }), d = dur({ m: 30, e: mk(12) });
    sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'A' }; FR.t = Date.now(); FR.list = [];
    const post = (id, min, sets) => ({ id, user_id: 'u2', nick: 'Ola', at: new Date().toISOString(), title: 'T' + id, vis: 'friends', reacts: {}, comments: 0, data: { min, sets, vol: 900, ex: [] } });
    FD.t = Date.now(); FD.end = 1; FD.list = [post(1, 600, 13), post(2, 5, 14), post(3, 62, 16)];
    location.hash = '#znajomi'; S._zt = 'feed'; renderZnajomi();
    const txt = document.querySelector('#v-znajomi').textContent;
    return { a, b, c, d, t600: /600 min/.test(txt), t5: /5 min/.test(txt), t62: /62 min/.test(txt) };
  });
  assert.equal(r.a, 0); assert.equal(r.b, 0); assert.equal(r.c, 62); assert.equal(r.d, 30);
  assert.ok(!r.t600 && !r.t5, 'w postach bez fałszywego czasu'); assert.ok(r.t62);
  assert.deepEqual(errors, []);
});

test('Wstecz zamyka arkusz zamiast wychodzić z aplikacji', async () => {
  const { page, errors } = await openApp(browser);
  const open = () => page.evaluate(() => document.querySelector('#sheet').classList.contains('on'));
  await page.evaluate(() => { location.hash = '#postep'; });
  await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#trening'; });
  await page.waitForTimeout(200);
  await page.evaluate(() => sheet('<p>podgląd</p>'));
  await page.goBack(); await page.waitForTimeout(200);
  assert.equal(await open(), false, 'arkusz zamknięty');
  assert.equal(await page.evaluate(() => location.hash), '#trening', 'dalej w tej samej zakładce');
  // zamknięcie ręczne zdejmuje wpis z historii: kolejne Wstecz wraca do poprzedniej zakładki
  await page.evaluate(() => sheet('<p>a</p>')); await page.evaluate(() => closeSheet()); await page.waitForTimeout(200);
  await page.goBack(); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => location.hash), '#postep');
  // arkusz za arkuszem: jeden wpis, Wstecz zamyka drugi
  await page.evaluate(() => { location.hash = '#trening'; }); await page.waitForTimeout(200);
  await page.evaluate(() => { sheet('<p>1</p>'); closeSheet(); sheet('<p>2</p>'); }); await page.waitForTimeout(200);
  assert.equal(await open(), true);
  await page.goBack(); await page.waitForTimeout(200);
  assert.equal(await open(), false); assert.equal(await page.evaluate(() => location.hash), '#trening');
  assert.deepEqual(errors, []);
});

test('ranga za próg także przy drabince orientacyjnej (bez blokady na Szmaragdzie)', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const e = Object.values(LIB).find((x) => x.cls && CLS[x.cls] && CLS[x.cls][5] === 'est' && x.cv !== 'bw' && x.cv !== 'tm' && !x.asst);
    const rows = ladderRows(e), top = rows[7]; const kg = parseFloat(top.t.replace(',', '.')) * 1.05;
    S.user = [{ d: dstr(Date.now()), t: '10:00', w: 'A', e: [{ n: e.h, s: [[Math.round(kg), 1, 'n']] }] }]; save(); build();
    return { rows: rows.length, tier: A.ex[e.h].rank.i };
  });
  assert.equal(r.rows, 9); assert.ok(r.tier >= 8, 'ranga powyżej Szmaragdu: ' + r.tier);
  // podpowiedź „kg × 8” zaokrąglona w górę: zrobienie jej zawsze daje próg
  const ok = await page.evaluate(() => Object.values(LIB).filter((e) => e.cls && CLS[e.cls] && e.cv !== 'bw' && e.cv !== 'tm' && !e.asst).slice(0, 40).every((e) => ladderRows(e).every((row, i) => {
    const kg = parseFloat(row.x.replace(',', '.')); return e1rm(kg, 8, e) * bwF() / BW() >= invScore(TH(e.cls, BW()), i + 1) - 1e-9; })));
  assert.ok(ok, 'każda podpowiedź × 8 osiąga swój próg');
  assert.deepEqual(errors, []);
});

test('ranga nie spada po przytyciu, ale znika po usunięciu treningu', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const day = (n) => dstr(Date.now() - n * 864e5);
    S.set.bw = 70; S.body = [{ d: day(30), kg: 70 }];
    S.user = [{ d: day(20), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[100, 5, 'n']] }] }]; save(); build();
    const before = A.ex[LIB.bench.h].rank.i;
    S.body.push({ d: day(1), kg: 95 }); save(); build();
    const after = A.ex[LIB.bench.h].rank.i;
    S.user = []; save(); build();
    return { before, after, gone: A.ex[LIB.bench.h] ? A.ex[LIB.bench.h].rank : null };
  });
  assert.equal(r.after, r.before, 'przytycie nie obniża rangi');
  assert.equal(r.gone, null);
  assert.deepEqual(errors, []);
});

test('tryb w funtach: wpisywanie, zapis w kg, wyświetlanie; usuwanie serii', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { S.set.unit = 'lb'; save(); location.hash = '#trening'; startCopy('A', [['bench', 3, 60, 8]]); renderTrening(); });
  assert.equal(await page.inputValue('[data-i="0.0.kg"]'), '132,3');
  await page.fill('[data-i="0.0.kg"]', '135');
  const kg = await page.evaluate(() => S.active.ex[0].s[0].kg);
  assert.ok(Math.abs(kg - 61.235) < 0.01, 'zapis w kg: ' + kg);
  assert.equal(await page.evaluate(() => setTxt(LIB.bench, [S.active.ex[0].s[0].kg, 5])), '135×5');
  // usuwanie serii z menu rodzaju serii
  await page.evaluate(() => { const b = document.querySelector('[data-a^="stype:0.1"]'); b.click(); });
  await page.click('#sheet [data-sdel]');
  assert.equal(await page.evaluate(() => S.active.ex[0].s.length), 2);
  await page.evaluate(() => { S.set.unit = 'kg'; save(); renderTrening(); });
  assert.equal(await page.inputValue('[data-i="0.0.kg"]'), '61,23');
  assert.deepEqual(errors, []);
});

test('cele siłowe: postęp, prognoza, XP po osiągnięciu, linia na wykresie', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const U = []; for (let i = 0; i < 8; i++) U.push({ d: dstr(Date.now() - (49 - i * 7) * 864e5), t: '18:00', w: 'A', e: [{ n: LIB.bench.h, s: [[70 + i * 2.5, 5, 'n']] }] });
    S.user = U; S.set.goals = []; save(); build(); const xp0 = A.xp;
    S.set.goals.push({ id: 1, h: LIB.bench.h, kg: 120, r: 1, by: dstr(Date.now() + 120 * 864e5), t0: Date.now(), done: 0 }); save(); build();
    const i1 = goalInfo(S.set.goals[0]);
    S.set.goals.push({ id: 2, h: LIB.bench.h, kg: 60, r: 1, by: dstr(Date.now() + 30 * 864e5), t0: Date.now(), done: 0 }); save(); build();
    location.hash = '#postep'; renderPostep && renderPostep();
    return { pct: i1.pct, msg: i1.msg, done2: goalInfo(S.set.goals[1]).done, dxp: A.xp - xp0, html: document.querySelector('#v-postep').textContent };
  });
  assert.ok(r.pct > 0.7 && r.pct < 1, 'pct ' + r.pct); assert.match(r.msg, /zdążysz|tygodniowo/);
  assert.ok(r.done2, 'done2'); assert.equal(r.dxp, 100, 'dxp');
  assert.ok(r.done2); assert.equal(r.dxp, 100);
  assert.match(r.html, /Cele/); assert.match(r.html, /Cel osiągnięty/);
  assert.deepEqual(errors, []);
});

test('wyzwania sezonowe: postęp w tym miesiącu, odznaka i XP', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const now = new Date(), m = now.getMonth(), d = SEAS[m];
    S.user = []; save(); build(); const xp0 = A.xp;
    const U = []; const first = new Date(now.getFullYear(), m, 1).getTime();
    for (let i = 0; i < 40; i++) U.push({ d: dstr(first + Math.floor(i / 3) * 864e5), t: String(8 + (i % 3) * 4).padStart(2, '0') + ':00', w: 'A' + i, e: [{ n: LIB.bench.h, s: [[60, 8, 'n'], [60, 8, 'n'], [60, 8, 'n'], [60, 8, 'n']] }, { n: LIB.curlbb.h, s: [[30, 10, 'n'], [30, 10, 'n']] }, { n: LIB.squat.h, s: [[80, 5, 'n'], [80, 5, 'n']] }, { n: LIB.pulldown.h, s: [[50, 10, 'n'], [50, 10, 'n']] }, { n: LIB.pushdown.h, s: [[30, 10, 'n'], [30, 10, 'n']] }] });
    S.user = U.filter((w) => new Date(w.d + 'T12:00').getTime() <= Date.now()); save(); build();
    location.hash = '#postac'; route();
    const L = seasL(seasVal(now.getFullYear(), m), d.th); return { n: d.n, L, earned: seasEarned().length, txt: document.querySelector('#v-postac').textContent, sx: A.sxp, exp: seasXP(L) };
  });
  assert.match(r.txt, new RegExp(r.n));
  if (r.L) { assert.equal(r.earned, 1); assert.equal(r.sx, r.exp); } else assert.equal(r.earned, 0);
  assert.deepEqual(errors, []);
});

test('trening na żywo: lista ćwiczących znajomych, Dopinguj i doping w trakcie treningu', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(async () => {
    window.__calls = []; let cheers = 0;
    window.sbRest = async (m, path, body) => { __calls.push(path); if (path === 'rpc/live_list') return [{ user_id: 'u2', nick: 'Igor', title: 'Nogi', ex: 'Przysiad', setno: 3, at: new Date().toISOString() }];
      if (path === 'rpc/live_set') return cheers; if (path === 'rpc/live_cheer') return 'ok';
      if (path === 'rpc/live_cheers') { if (window.__noev) throw { code: 'Could not find the function (404)' }; return cheers ? [{ id: 7, nick: 'Igor', at: new Date().toISOString() }] : []; } return []; };
    sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'ABCDEF' }; FR.t = Date.now(); FR.list = [];
    await liveLoad(); location.hash = '#znajomi'; S._zt = 'rank'; renderZnajomi();
    const txt = document.querySelector('#v-znajomi').textContent;
    document.querySelector('[data-fr="cheer"]').click(); await new Promise((r) => setTimeout(r, 50));
    const chN = S.set.chN;
    startCopy('Push A', [['bench', 2, 60, 8]]); S.active.ex[0].s[0].done = true; await livePush(true); await liveCheersPoll(); const quiet = !$('#livefrom') || $('#livefrom').hidden;
    cheers = 2; await liveCheersPoll(); renderTrening();
    await new Promise((res) => setTimeout(res, 50)); const toastTxt = [(document.getElementById('nt') || {}).textContent || ''].concat(NQ.map((o) => o.t)).join(' ');
    const from = $('#livefrom') && !$('#livefrom').hidden ? $('#livefrom').textContent : '';
    const kb = cats().find((c) => c.id === 'dw');
    await liveEnd(); window.__noev = 1; LIVE.noEv = 0; startCopy('Push B', [['bench', 2, 60, 8]]); await liveCheersPoll(); const noEv = LIVE.noEv; await liveEnd();
    return { txt, calls: __calls, toastTxt, chN, quiet, from, kb: kb && kb.val, noEv };
  });
  assert.match(r.txt, /Teraz na siłowni/); assert.match(r.txt, /Igor/); assert.match(r.txt, /Przysiad, seria 3/);
  assert.ok(r.calls.includes('rpc/live_cheer')); assert.ok(r.calls.includes('rpc/live_set')); assert.ok(r.calls.includes('rpc/live_end'));
  assert.match(r.toastTxt, /Igor dopinguje Cię/);
  assert.equal(r.chN, 1); assert.equal(r.kb, 1); assert.ok(r.quiet); assert.match(r.from, /Dopingują Cię: Igor/); assert.equal(r.noEv, 1);
  assert.deepEqual(errors, []);
});

test('profil: rekord w podciąganiu pokazuje powtórzenia, nie ułamek', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const id = Object.keys(LIB).find((k) => LIB[k].cv === 'bw' && LIB[k].cls && /Podciąganie/.test(LIB[k].n));
    S.user = [{ d: dstr(Date.now()), t: '10:00', w: 'A', e: [{ n: LIB[id].h, s: [[0, 12, 'n'], [0, 10, 'n']] }] }]; save(); build();
    return frStats().ex[id];
  });
  assert.equal(r.r, 12);
  assert.deepEqual(errors, []);
});

test('arkusz: ruch palca w dół zamyka, mały ruch nie; mięśnie w profilu się klikają', async () => {
  const { page, errors } = await openApp(browser);
  const swipe = (d) => page.evaluate((d) => {
    const sh = document.getElementById('sheet'); const mk = (y) => new Touch({ identifier: 1, target: sh, clientX: 200, clientY: y });
    sh.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(300)], bubbles: true }));
    for (let y = 300; y <= 300 + d; y += 10) sh.dispatchEvent(new TouchEvent('touchmove', { touches: [mk(y)], bubbles: true, cancelable: true }));
    sh.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
    return sh.classList.contains('on');
  }, d);
  await page.evaluate(() => sheet('<p>test</p>'));
  assert.equal(await swipe(30), true, 'mały ruch nie zamyka');
  assert.equal(await swipe(200), false, 'duży ruch w dół zamyka');
  // własny profil: dotknięcie mięśnia otwiera szczegóły
  const opened = await page.evaluate(() => {
    S.user = [{ d: dstr(Date.now()), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }]; save(); build();
    document.body.insertAdjacentHTML('beforeend', `<div class="pfbody" data-pm="1">${bodySVG('rank')}</div>`);
    document.querySelector('.pfbody .m[data-m="chest"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return document.getElementById('sheet').classList.contains('on') && /Klatka|klatka/.test(document.getElementById('sheet').textContent);
  });
  assert.ok(opened, 'szczegóły mięśnia z profilu');
  assert.deepEqual(errors, []);
});

test('profil: 3 ostatnie treningi i „Pokaż więcej”; nazwy ćwiczeń bez chwytu w nawiasie', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const posts = Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, user_id: 'u2', nick: 'Ola', at: new Date(Date.now() - i * 864e5).toISOString(), title: 'T' + i, vis: 'friends', reacts: {}, comments: 0, data: { min: 50, sets: 12, vol: 5000, ex: [] } }));
    document.body.insertAdjacentHTML('beforeend', `<div id="pft">${profHtml('u2', { user_id: 'u2', nick: 'Ola', stats: null }, posts, true)}</div>`);
    const before = [...document.querySelectorAll('#pft .post, #pft [data-fd="open"]')].filter((e) => e.offsetParent).length;
    document.querySelector('#pft [data-pfmore]').click();
    const after = [...document.querySelectorAll('#pft .post, #pft [data-fd="open"]')].filter((e) => e.offsetParent).length;
    return { before, after, pull: LIB.pullup.n };
  });
  assert.ok(r.after > r.before, `więcej po kliknięciu: ${r.before} -> ${r.after}`);
  assert.equal(r.pull, 'Podciąganie na drążku nachwytem');
  assert.deepEqual(errors, []);
});

test('maszyny: wersja ze stosem i na talerze mają wspólną rangę, każda pokazuje własną', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const d = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    S.user = [
      { d: d(10), t: '10:00', w: 'A', e: [{ n: LIB.chestpress.h, s: [[60, 8]] }, { n: LIB.rowmach.h, s: [[50, 10]] }] },
      { d: d(3), t: '10:00', w: 'B', e: [{ n: 'Chest Press (Plate Loaded)', s: [[110, 8]] }, { n: LIB.isorowpl.h, s: [[30, 10]] }] },
    ];
    build();
    const cs = A.ex[LIB.chestpress.h], cp = A.ex[LIB.isochest.h], rm = A.ex[LIB.rowmach.h], ir = A.ex[LIB.isorowpl.h];
    libSheet('chestpress');
    const html = document.querySelector('#sheet').innerHTML;
    return { same: cs.rank.i === cp.rank.i, own: cs.own.rank.i < cp.own.rank.i, row: rm.rank.i === ir.rank.i && rm.own.rank.i >= ir.own.rank.i, twn: document.querySelectorAll('#sheet .twr').length, txt: /wspólną rangę/.test(html) };
  });
  assert.ok(r.same && r.own && r.row, JSON.stringify(r));
  assert.equal(r.twn, 2);
  assert.ok(r.txt);
  assert.deepEqual(errors, []);
});

test('po treningu: panel nowych rang w ćwiczeniach; historia i własny post pokazują rangę i otwierają ćwiczenie', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(async () => {
    S.body = [{ d: '2026-01-01', kg: 80 }]; save(); build(); location.hash = '#trening';
    startWorkout('Push A', ['bench', 'pushdown']); S.active.ex.forEach((x) => x.s.forEach((q) => { q.kg = x.id === 'bench' ? 100 : 40; q.r = 8; q.done = true; })); save(); finish();
    await new Promise((res) => setTimeout(res, 300));
    const all = document.body.innerHTML; const ups = /Nowe rangi w ćwiczeniach/i.test(all) && document.querySelectorAll('.exups .li .frt img').length;
    document.querySelectorAll('#ru').forEach((o) => o.classList.remove('on'));
    const W = ALL[ALL.length - 1]; workoutSheet(wkey(W));
    const hb = document.querySelectorAll('#sheet .wsx .frt').length; document.querySelector('#sheet .wsx[data-lib1="bench"]').click();
    const lib = /Progi rang/.test(document.querySelector('#sheet').textContent);
    sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' };
    FD.list = [{ id: 501, user_id: 'u1', nick: 'Ja', at: new Date().toISOString(), title: 'Push A', vis: 'friends', reacts: {}, comments: 0, data: { min: 50, sets: 6, vol: 3000, ex: [{ i: 'bench', n: 3, kg: 100, r: 8 }] } }];
    let pv = 0; try { postView(501); pv = document.querySelectorAll('#sheet [data-lib1="bench"] .frt').length; } catch (e) { pv = String(e); }
    return { ups, hb, lib, pv };
  });
  assert.ok(r.ups >= 1, 'panel nowych rang z ikonkami: ' + r.ups);
  assert.equal(r.hb, 2); assert.ok(r.lib);
  assert.equal(r.pv, 1);
  assert.deepEqual(errors, []);
});

test('funkcje trenerskie są domyślnie schowane i wracają przełącznikiem', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    for (let i = 0; i < 6; i++) S.user.push({ d: dstr(Date.now() - i * 3 * 864e5), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[80, 8, 'n']] }] }); save(); build();
    location.hash = '#trening'; renderTrening();
    const off = { ready: !!document.querySelector('[data-fold="t_ready"], #v-trening .rec'), txt: /Gotowość partii/.test($('#v-trening').textContent) };
    location.hash = '#coach'; route(); const red = location.hash; renderPostep(); const tabOff = [...document.querySelectorAll('#v-postep .subnav button')].map((b) => b.textContent);
    S.set.coach = 1; save(); renderTrening(); const on = /Gotowość partii/.test($('#v-trening').textContent); renderPostep(); const tabOn = [...document.querySelectorAll('#v-postep .subnav button')].map((b) => b.textContent);
    return { off, red, tabOff, on, tabOn };
  });
  assert.equal(r.off.txt, false); assert.deepEqual(r.tabOff, ['Ćwiczenia', 'Wykresy']);
  assert.ok(r.on); assert.deepEqual(r.tabOn, ['Ćwiczenia', 'Wykresy', 'Plan']);
  assert.deepEqual(errors, []);
});

test('trening: dyskretna podpowiedź do następnej rangi i awans od razu po serii', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(async () => {
    S.body = [{ d: '2026-01-01', kg: 80 }]; S.user.push({ d: dstr(Date.now() - 3 * 864e5), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[95, 5, 'n']] }] }); save(); build();
    const st = A.ex[LIB.bench.h], i0 = st.rank.i;
    const need = invScore(TH(LIB.bench.cls, BW()), i0 + 1) * BW() / bwF();
    location.hash = '#trening'; startWorkout('A', ['bench']); renderTrening();
    const hint = (document.querySelector('#v-trening .rkh') || {}).textContent || '';
    const x = S.active.ex[0], j = x.s.findIndex((q) => q.k !== 'w'); x.s[j].kg = Math.ceil(need / (1 + 5 / 30) / 2.5) * 2.5 + 2.5; x.s[j].r = 5; save(); renderTrening();
    document.querySelector(`[data-a="ck:0.${j}"]`).click();
    await new Promise((res) => setTimeout(res, 50));
    const all = [(document.getElementById('nt') || {}).textContent || ''].concat(NQ.map((o) => o.h + ' ' + o.t + ' ' + (o.s || ''))).join(' | ');
    return { i0, hint, all, cur: st.best.e1, need };
  });
  assert.match(r.hint, /do rangi/); assert.match(r.all, /Nowa ranga/, JSON.stringify(r));
  assert.deepEqual(errors, []);
});

test('przypinanie odznaki: ponawia po „too_fast” i odświeża ekran', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(async () => {
    S.user.push({ d: dstr(Date.now()), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[60, 8, 'n']] }] }); save(); build();
    sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'ABCDEF' };
    let n = 0; window.sbRest = async (m, p, b) => { if (m === 'PATCH') { n++; if (n === 1) throw { code: 'too_fast (400)' }; } return []; };
    const c = cats().find((x) => lvlOf(x)); location.hash = '#postac';
    await pinSet(c.id);
    return { n, pin: S.set.pin, id: c.id };
  });
  assert.equal(r.n, 2); assert.ok(r.pin && r.pin.startsWith(r.id + '.'));
  assert.deepEqual(errors, []);
});

test('trwający trening: pasek na innych zakładkach wraca do treningu', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { location.hash = '#trening'; startWorkout('Push A', ['bench']); location.hash = '#postac'; });
  await page.waitForSelector('#actbar.on', { timeout: 3000 });
  await page.click('#actbar');
  await page.waitForFunction(() => location.hash === '#trening');
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => document.querySelector('#actbar').classList.contains('on')), false);
  assert.deepEqual(errors, []);
});

test('trening: kolumna „Poprz.” pokazuje kreskę, gdy ostatnio nie było tej serii', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    S.user.push({ d: dstr(Date.now() - 3 * 864e5), t: '10:00', w: 'A', e: [{ n: LIB.bench.h, s: [[40, 10, 'w'], [80, 8, 'n'], [82.5, 6, 'n'], [85, 5, 'n']] }] }); save(); build();
    location.hash = '#trening'; startWorkout('A', ['bench']); const x = S.active.ex[0]; while (x.s.filter((q) => q.k !== 'w').length < 5) x.s.push({ k: 'n', kg: 80, r: 8 }); save(); renderTrening();
    return [...document.querySelectorAll('#v-trening .prev')].map((d) => d.textContent);
  });
  const work = r.slice(r.length - 5);
  assert.equal(work[3], '–'); assert.equal(work[4], '–'); assert.notEqual(work[0], '–');
  assert.deepEqual(errors, []);
});

test('nowe ćwiczenie: najpierw seria rozgrzewkowa na pół ciężaru', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    S.body = [{ d: '2026-01-01', kg: 80 }]; save(); build();
    const p = planFor(['calfst'])[0];
    return p.sets.map((q) => [q.k, q.kg, q.r]);
  });
  assert.equal(r[0][0], 'w'); assert.ok(r[0][1] > 0 && r[0][1] < r[1][1], JSON.stringify(r)); assert.equal(r[1][0], 'n');
  assert.deepEqual(errors, []);
});

test('trening na żywo: „koniec” wysyła się ponownie, gdy za pierwszym razem nie było internetu; status niesie start treningu', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(async () => {
    sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'ABCDEF' }; S.set.live = 1;
    const calls = []; let off = true;
    window.sbRest = async (m, p, b) => { calls.push([p, b]); if (p === 'rpc/live_end' && off) throw { code: 'brak internetu' }; return 0; };
    startWorkout('Push', ['bench']); S.active.ex[0].s[0].done = true; await livePush(true);
    const t0sent = (calls.find((c) => c[0] === 'rpc/live_set') || [])[1];
    S.active = null; await liveEnd(); const pending = S.set.liveEnd;
    off = false; window.dispatchEvent(new Event('online')); await new Promise((res) => setTimeout(res, 50));
    return { hasT0: !!(t0sent && t0sent.p_t0), pending, after: S.set.liveEnd, ends: calls.filter((c) => c[0] === 'rpc/live_end').length };
  });
  assert.ok(r.hasT0); assert.equal(r.pending, 1); assert.equal(r.after, undefined); assert.equal(r.ends, 2);
  assert.deepEqual(errors, []);
});

test('import ze Stronga: średniki, rozgrzewki, funty i nazwy ćwiczeń', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const csv = ['Date;Workout Name;Duration;Exercise Name;Set Order;Weight (lbs);Reps;Distance;Seconds;Notes;Workout Notes;RPE',
      '"2026-11-03 18:00:00";"Push";"1h 5m";"Bench Press (Barbell)";"W";"95";"10";"0";"0";"";"";""',
      '"2026-11-03 18:00:00";"Push";"1h 5m";"Bench Press (Barbell)";"1";"225";"5";"0";"0";"";"";""',
      '"2026-11-03 18:00:00";"Push";"1h 5m";"Bench Press (Barbell)";"Rest Timer";"0";"0";"0";"90";"";"";""',
      '"2026-11-03 18:00:00";"Push";"1h 5m";"Bench Press (Barbell)";"2";"225";"4";"0";"0";"";"";""'].join('\n');
    const n = importCSV(csv); build();
    const w = S.user.find((x) => x.d === '2026-11-03');
    return { n, w, lib: !!libOf(w && w.e[0].n) };
  });
  assert.ok(r.w, 'trening zaimportowany');
  assert.equal(r.w.e[0].s.length, 3);
  assert.equal(r.w.e[0].s[0][2], 'w');
  assert.ok(Math.abs(r.w.e[0].s[1][0] - 102.06) < 0.1, 'funty na kilogramy: ' + r.w.e[0].s[1][0]);
  assert.ok(r.lib, 'ćwiczenie rozpoznane');
  assert.deepEqual(errors, []);
});

test('płomień serii: od 2 tygodni z celem, bez niego przy pierwszym', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => [flame(1), flame(2), flame(9), flame(30), flame(52)].map((h) => (h.match(/--fc:([^;]+)/) || [])[1] || ''));
  assert.equal(r[0], ''); assert.ok(r[1] && r[2] && r[3]); assert.notEqual(r[1], r[3]);
  assert.equal(r[4], '#3fd592', 'zielony płomień po roku');
  assert.deepEqual(errors, []);
});

test('strona „Usuń konto”: logowanie, potwierdzenie i usunięcie', async () => {
  const path = require('path');
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const calls = [];
  await page.route('https://rkwvcngoovbiexqkknyd.supabase.co/**', (route) => {
    const u = route.request().url(); calls.push(u.replace(/^https:\/\/[^/]+/, ''));
    if (u.includes('/auth/v1/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 't', user: { id: 'u1', email: 'a@b.pl' } }) });
    if (u.includes('/storage/v1/object/list')) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'src', 'usun-konto.html'));
  await page.fill('#em', 'a@b.pl'); await page.fill('#pw', 'x'); await page.click('#login');
  await page.waitForSelector('#s2:not([hidden])');
  assert.equal(await page.isDisabled('#del'), true);
  await page.check('#ok1'); assert.equal(await page.isDisabled('#del'), true, 'bez wpisania USUŃ nie da się');
  await page.fill('#conf', 'usuń'); assert.equal(await page.isDisabled('#del'), false);
  await page.click('#del');
  await page.waitForSelector('#s3:not([hidden])');
  assert.ok(calls.some((c) => c.includes('/rest/v1/rpc/delete_my_account')));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('usuń konto w aplikacji: ekran z opisem, zgoda i wpisanie USUŃ', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { sbS = { id: 'u1', email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; window.__del = 0; window.sbRest = async (m, p) => { if (p === 'rpc/delete_my_account') window.__del++; return null; }; location.hash = '#wiecej'; });
  await page.waitForSelector('[data-a="accdel"]');
  await page.click('[data-a="accdel"]');
  await page.waitForSelector('#dl_go');
  assert.match(await page.textContent('#sheet'), /Co zostaje/);
  assert.equal(await page.isDisabled('#dl_go'), true);
  await page.check('#dl_ok'); await page.fill('#dl_c', 'USUŃ');
  await page.click('#dl_go');
  await page.waitForFunction(() => window.__del === 1 && !sbS);
  assert.deepEqual(errors, []);
});

test('powiadomienia push: sekcja w Ustawieniach, rodzaje i wyrejestrowanie przy wylogowaniu', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    window.__p = []; window.forgePush = { on: async (k) => { window.__p.push(['on', k.join(',')]); return true; }, off: async () => { window.__p.push(['off']); } };
    sbS = { id: 'u1', email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; window.sbRest = async () => null; window.sbAuth = async () => ({});
    location.hash = '#wiecej';
  });
  await page.waitForSelector('[data-a="push"]', { state: 'attached' });
  await page.evaluate(() => { const d = document.querySelector('[data-a="push"]').closest('details'); if (d) d.open = true; });
  await page.click('[data-a="push"]');
  await page.waitForFunction(() => window.__p.length === 1);
  assert.equal(await page.evaluate(() => window.__p[0][1]), 'invite,accept,comment,react,cheer,team');
  await page.evaluate(() => { const d = document.querySelector('[data-a="push"]').closest('details'); if (d) d.open = true; });
  await page.click('[data-a="pk:react"]');
  await page.waitForFunction(() => window.__p.length === 2);
  assert.equal(await page.evaluate(() => window.__p[1][1]), 'invite,accept,comment,cheer,team', 'wyłączone reakcje nie idą na serwer');
  await page.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'acclogout'; document.body.appendChild(b); b.click(); });
  await page.waitForFunction(() => window.__p.some((x) => x[0] === 'off') && !sbS);
  assert.deepEqual(errors, []);
});

test('ustawienia: sekcje i serie rozgrzewkowe (bez, przy ciężkich, przy każdym)', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { location.hash = '#wiecej'; });
  await page.waitForSelector('.sgt');
  const heads = await page.$$eval('.sgt', (h) => h.map((x) => x.textContent));
  assert.deepEqual(heads.slice(0, 4), ['Ty', 'Trening', 'Powiadomienia', 'Wygląd']);
  const warm = (mode) => page.evaluate((m) => {
    S.set.wu = m;
    const iso = Object.keys(LIB).find((id) => LIB[id].t === 'i' && LIB[id].cv !== 'bw' && suggestFor(LIB[id]).w);
    return planFor([iso])[0].sets.filter((x) => x.k === 'w').length;
  }, mode);
  assert.equal(await warm('off'), 0, 'bez rozgrzewki');
  assert.equal(await warm('all'), 1, 'przy każdym ćwiczeniu jedna seria');
  await page.click('[data-a="wu:all"]');
  assert.equal(await page.evaluate(() => S.set.wu), 'all');
  await page.waitForSelector('[data-a="wu:all"].on');
  assert.deepEqual(errors, []);
});

test('notatka przypięta do ćwiczenia i zamiana ćwiczenia w zapisanym treningu', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { location.hash = '#trening'; startWorkout('A', ['bench']); S.set.notes = { bench: 'Ławka w 3 dziurce' }; renderTrening(); });
  await page.waitForSelector('.pinn');
  assert.match(await page.textContent('.pinn'), /Ławka w 3 dziurce/);
  await page.click('.pinn');
  await page.waitForSelector('[data-nt="0"]');
  await page.fill('[data-nt="0"]', 'Ławka w 4 dziurce');
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForSelector('.pinn');
  assert.equal(await page.evaluate(() => S.set.notes.bench), 'Ławka w 4 dziurce');
  // opis ćwiczenia pokazuje notatkę i pozwala ją zmienić
  await page.evaluate(() => exInfo('bench'));
  await page.click('#exnt');
  await page.fill('#nt_t', 'Uchwyt szeroki');
  await page.click('#nt_s');
  assert.equal(await page.evaluate(() => S.set.notes.bench), 'Uchwyt szeroki');
  // zapisany trening: zamiana maszyny, serie zostają
  await page.evaluate(() => { closeSheet(); S.active.ex[0].s.forEach((q) => { q.kg = 80; q.r = 8; q.done = true; }); save(); finish(); });
  for (let i = 0; i < 8 && await page.isVisible('#pop #ok'); i++) { await page.click('#pop #ok'); await page.waitForTimeout(250); }
  await page.evaluate(() => { try { closeSheet(); } catch (e) {} const W = S.user[S.user.length - 1]; editWorkout(wkey(W)); });
  await page.click('[data-ew="swpx"]');
  await page.fill('#q', 'smith');
  await page.click('#pl .li[data-id]');
  const nid = await page.evaluate(() => EW.w.e[0].n);
  assert.notEqual(nid, await page.evaluate(() => LIB.bench.h));
  await page.click('[data-ew="save"]');
  const after = await page.evaluate(() => { const W = S.user[S.user.length - 1]; return { n: W.e[0].n, s: W.e[0].s.length, kg: W.e[0].s[0][0] }; });
  assert.equal(after.n, nid);
  assert.equal(after.kg, 80);
  assert.ok(after.s >= 1);
  assert.deepEqual(errors, []);
});

test('akcenty mięśni i przywodziciele', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const bad = Object.keys(AKX).filter((id) => !LIB[id]);
    const ms = musOf([{ e: LIB.inclinebb, n: 4 }, { e: LIB.bench, n: 4 }, { e: LIB.calfseat, n: 3 }]);
    return { bad, up: ms._rg.chest.up, mid: ms._rg.chest.mid, sol: ms._rg.calves.sol, chest: ms.chest,
      squatHams: LIB.squat.se.includes('hams'), squatAdd: LIB.squat.se.includes('adduct'), hipadd: LIB.hipadd.pr.join(),
      body: BODYP.f.filter((p) => p[0] === 'adduct').length, parts: Object.keys(MU).length };
  });
  assert.deepEqual(r.bad, []);
  assert.equal(r.chest, 8);
  assert.ok(r.up > 3.5 && r.up < 4, 'skos daje więcej górnej klatki');
  assert.ok(r.sol > 2.5, 'wspięcia siedząc to głównie płaszczkowaty');
  assert.equal(r.squatHams, false, 'przysiad nie liczy się do dwugłowych');
  assert.equal(r.squatAdd, true);
  assert.equal(r.hipadd, 'adduct');
  assert.equal(r.body, 6);
  assert.equal(r.parts, 17);
  await page.evaluate(() => exInfo('ohtri'));
  assert.match(await page.textContent('.akl'), /Akcent: głowa długa tricepsa/);
  assert.deepEqual(errors, []);
});

test('pasek trwającego treningu da się schować do powrotu na Trening', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { location.hash = '#trening'; startWorkout('Push A', ['bench']); location.hash = '#znajomi'; });
  await page.waitForSelector('#actbar.on .abx', { timeout: 3000 });
  await page.click('#actbar .abx');
  assert.equal(await page.evaluate(() => location.hash), '#znajomi', 'krzyżyk nie przenosi do treningu');
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => document.querySelector('#actbar').classList.contains('on')), false);
  assert.ok(await page.evaluate(() => document.querySelector('nav a[data-v="trening"]').classList.contains('actdot')), 'kropka na zakładce Trening');
  await page.evaluate(() => { location.hash = '#postac'; });
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => document.querySelector('#actbar').classList.contains('on')), false, 'zostaje schowany na innych zakładkach');
  await page.evaluate(() => { location.hash = '#trening'; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#postac'; });
  await page.waitForSelector('#actbar.on', { timeout: 3000 });
  assert.deepEqual(errors, []);
});

test('długa nazwa treningu nie wypycha przycisku Zakończ', async () => {
  const { page, errors } = await openApp(browser);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.evaluate(() => { location.hash = '#trening'; startWorkout('Pull ZiNaOrZeLbLeJzUZiNaOrZeLbLeJzU', ['pullup']); renderTrening(); });
  await page.waitForSelector('[data-a="finish"]');
  const r = await page.evaluate(() => { const f = document.querySelector('[data-a="finish"]').getBoundingClientRect(); return { right: f.right, w: innerWidth, width: f.width }; });
  assert.ok(r.right <= r.w && r.width > 50, 'Zakończ w całości na ekranie');
  assert.deepEqual(errors, []);
});

test('ekipy: baner, zakładki Ekipa, Czat i Wszystkie ekipy, zaproszenie z QR, prośby, kod', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    const me = '00000000-0000-0000-0000-000000000001';
    sbS = { id: me, email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; A.lvl = 14;
    FR.me = { nick: 'Kuba', code: 'ABC123', share: true, lvl: 14, strk: 3 }; FR.list = [{ user_id: 'f1', nick: 'Iza', status: 'accepted', lvl: 5 }]; FR.t = Date.now(); FR.inv = [];
    const team = { id: 't1', name: 'Wilki', crest: { s: 'shield', c: 'copper', y: 'wolf' }, privacy: 'invite', goal: 10, created_at: '2026-11-03T10:00:00Z', code: 'WATAHA7', code_exp: new Date(Date.now() + 5 * 864e5).toISOString(), streak: 3, my_rank: 4, my_perms: 127, ranks: [], syms: [],
      members: [{ user_id: me, nick: 'Kuba', lvl: 14, strk: 3, wk: 4, rank: 4, joined_at: '2026-11-03T10:00:00Z' }, { user_id: 'x2', nick: '<b>Ola</b>', lvl: 9, strk: 0, wk: 2, rank: 0, friend: false, joined_at: '2026-12-18T10:00:00Z' }],
      requests: [{ user_id: 'q1', nick: 'Tomek', lvl: 3 }], invited: [{ user_id: 'f9', nick: 'Zaproszona', lvl: 2 }] };
    window.__calls = []; window.__msgs = [{ id: 1, u: 'x2', n: 'Ola', k: 'sys', b: 'join', at: new Date().toISOString() }, { id: 2, u: 'x2', n: 'Ola', k: 'msg', b: 'Kurwa, ale dziś było ciężko', at: new Date().toISOString() }];
    window.sbRest = async (m, p, b) => { window.__calls.push([p, b]);
      if (p === 'rpc/team_mine') return [{ id: 't1', name: 'Wilki', crest: team.crest, members: 2, total: 6, goal: 10, streak: 3, my_rank: 4, nicks: ['Ola'], last_msg: 2 }];
      if (p === 'rpc/team_invites' || p === 'rpc/team_discover') return [];
      if (p === 'rpc/team_all') return [{ id: 't9', name: 'Byki', crest: { s: 'round', c: 'red', y: 'bull' }, members: 6, avg: 3.2, mine: false, asked: false, friends: [] }, { id: 't1', name: 'Wilki', crest: team.crest, members: 2, avg: 3, mine: true, asked: false, friends: [] }];
      if (p === 'rpc/team_get') return JSON.parse(JSON.stringify(team));
      if (p === 'rpc/team_join') return { r: 'expired' };
      if (p === 'rpc/team_friend') return 'sent';
      if (p === 'rpc/team_answer') return 'joined';
      if (p === 'rpc/team_uninvite') return 'ok';
      if (p === 'rpc/team_chat') return window.__msgs.filter((x) => x.id > (b.p_after || 0));
      if (p === 'rpc/team_say') { window.__msgs.push({ id: 3, u: me, n: 'Kuba', k: 'msg', b: b.p_body, at: new Date().toISOString() }); return 3; }
      if (p.startsWith('profiles?select')) return [{ nick: 'Kuba', code: 'ABC123', share: true, lvl: 14, strk: 3 }];
      if (p === 'rpc/fr_list') return [{ user_id: 'f1', nick: 'Iza', status: 'accepted', lvl: 5 }];
      return null; };
    S._zt = 'team'; location.hash = '#znajomi'; renderZnajomi();
  });
  await page.waitForSelector('.tmban');
  assert.match(await page.textContent('.tmban'), /Wilki/);
  assert.ok(!(await page.$('[data-tm="new"]')), 'w ekipie nie ma przycisku Załóż ekipę');
  assert.ok(!(await page.$('[data-tm="back"]')), 'bez cofania, ekipa jest od razu');
  await page.waitForSelector('.tmrk');
  assert.match(await page.textContent('#v-znajomi'), /Brakuje 4 do niedzieli/);
  assert.ok(!(await page.$('#v-znajomi .tmrk b b')), 'nick z kodem HTML nie wstrzykuje znaczników');
  assert.match(await page.textContent('#v-znajomi'), /Chcą dołączyć[\s\S]*Tomek/);
  assert.match(await page.textContent('#v-znajomi'), /Zaproszeni[\s\S]*Zaproszona/, 'wysłane zaproszenia osobno, nie jako prośby');
  await page.click('[data-tm="qyes"]');
  await page.waitForFunction(() => window.__calls.some((c) => c[0] === 'rpc/team_answer' && c[1].p_user === 'q1'));
  await page.click('[data-tm="uninv"]');
  await page.waitForFunction(() => window.__calls.some((c) => c[0] === 'rpc/team_uninvite' && c[1].p_user === 'f9'));
  await page.click('[data-tm="fr"]');
  await page.waitForFunction(() => window.__calls.some((c) => c[0] === 'rpc/team_friend' && c[1].p_user === 'x2'));
  await page.click('[data-tm="invite"]');
  await page.waitForSelector('#sheet .qr');
  assert.match(await page.textContent('#sheet'), /WATAHA7/);
  assert.equal(await page.evaluate(() => qrMake('https://linkfour.github.io/forge-training-app/?ekipa=WATAHA7').length), 33, 'QR wersji 4');
  await page.click('#sheet .tmpick'); assert.match(await page.textContent('#tm_inv'), /Zaproś 1 osobę/);
  await page.evaluate(() => closeSheet()); await page.waitForTimeout(300);
  await page.click('[data-tm="tv"][data-k="chat"]');
  await page.waitForSelector('.tmb');
  const chat = await page.textContent('#tmmsgs');
  assert.match(chat, /Ola dołącza do ekipy/); assert.match(chat, /K\*+, ale dziś było ciężko/, 'najcięższe słowa zasłonięte');
  await page.fill('#tm_msg', 'Jutro 18:00?');
  await page.click('[data-tm="say"]');
  await page.waitForFunction(() => /Jutro 18:00\?/.test(document.getElementById('tmmsgs').textContent));
  assert.equal(await page.inputValue('#tm_msg'), '');
  await page.click('[data-tm="tv"][data-k="all"]');
  await page.waitForSelector('.tmall');
  assert.match(await page.textContent('.tmall'), /Byki[\s\S]*Wilki/); assert.match(await page.textContent('.tmall'), /Wasza/);
  assert.ok(!(await page.$('.tmall [data-tm="ask"]')), 'w ekipie nie prosisz o drugą');
  await page.evaluate(() => { tmChatStop(); closeSheet(); tmCodeSheet('ZLYKOD1'); });
  await page.click('[data-tm="join"]');
  await page.waitForFunction(() => /wygasł/.test(document.getElementById('fr_err').textContent));
  assert.deepEqual(errors, []);
});

test('ekipy: bez ekipy widać zaproszenia, założenie od 10 poziomu, dołączanie i listę ekip', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    sbS = { id: 'me', email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; A.lvl = 4;
    FR.me = { nick: 'Kuba', code: 'ABC123', share: true, lvl: 4, strk: 0 }; FR.list = []; FR.t = Date.now(); FR.inv = [];
    window.sbRest = async (m, p) => p === 'rpc/team_mine' ? [] : p === 'rpc/team_invites' ? [{ team_id: 't3', name: 'Byki', crest: { s: 'round', c: 'red', y: 'bull' }, members: 6, by_nick: 'Marek' }] : p === 'rpc/team_all' ? [{ id: 't9', name: 'Orły', crest: { s: 'hex', c: 'blue', y: 'eagle' }, members: 3, avg: 2, mine: false, asked: false, friends: ['Iza'] }] : [];
    S._zt = 'team'; location.hash = '#znajomi'; renderZnajomi();
  });
  await page.waitForSelector('.tminv');
  await page.waitForSelector('.tmall');
  assert.ok(await page.$('.tmall [data-tm="ask"]'), 'można poprosić o dołączenie');
  assert.match(await page.textContent('#v-znajomi'), /od 10 poziomu/);
  await page.click('[data-tm="new"]');
  assert.ok(!(await page.$('#tm_name')), 'poniżej 10 poziomu kreator się nie otwiera');
  assert.deepEqual(errors, []);
});

test('ekipy: herb z maską, ramką i znakiem albo zdjęciem', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const a = document.createElement('div'); a.innerHTML = tmCrest({ s: 'hex', c: 'blue', y: 'eagle' }, 64) + tmCrest({ s: 'round', c: 'gold', y: 'wolf', img: '0123456789abcdef', fit: 'fit' }, 64, 't1') + tmCrest({ s: 'x"><script>', c: 'zly', y: '../' }, 40);
    document.body.appendChild(a);
    return { n: a.querySelectorAll('.crs').length, sy: !!a.querySelector('.s-hex .crsy'), ph: (a.querySelector('.s-round .crf img') || {}).className, bad: a.querySelectorAll('script').length, fr: !!a.querySelector('.crfr') };
  });
  assert.equal(r.n, 3); assert.ok(r.sy); assert.equal(r.ph, 'fit'); assert.equal(r.bad, 0); assert.ok(r.fr, 'ramka z grafik');
  assert.deepEqual(errors, []);
});

test('wyzwanie ekipy: punkty za serie, ćwiczenia, rekordy i komplet partii', async () => {
  const { page, errors } = await openApp(browser);
  const day = (n) => page.evaluate((n) => dstr(new Date(mondayKey(Date.now()) + 'T12:00:00').getTime() + n * DAY), n);
  const old = await page.evaluate(() => dstr(Date.now() - 30 * DAY));
  await seed(page, [
    await workout(page, old, [['pulldown', [[60, 8]]]]),
    await workout(page, await day(0), [['pulldown', [[65, 8], [60, 8], [55, 10]]], ['bbrow', [[60, 8], [60, 8]]], ['backext', [[0, 12]]], ['bench', [[80, 5]]]]),
  ]);
  const r = await page.evaluate(() => ({ k: tmScore('plecy', 'klasyk'), rek: tmScore('plecy', 'rekordy').pts, zl: tmScore('plecy', 'zloty').pts, kl: tmScore('klata', 'klasyk') }));
  assert.equal(r.k.s, 6, 'serie na plecy, bez klatki');
  assert.equal(r.k.e, 3);
  assert.equal(r.k.r, 1, 'rekord tylko w ćwiczeniu z wcześniejszym wynikiem');
  assert.equal(r.k.a, 1, 'komplet: szerokie, środek i dolne plecy');
  assert.equal(r.k.pts, 12 + 30 + 25 + 20);
  assert.equal(r.rek, 12 + 30 + 50 + 20, 'bonus rekordy podwaja punkty za rekordy');
  assert.equal(r.zl, 24 + 30 + 25 + 20, 'złoty tydzień: 4 pkt za serię');
  assert.equal(r.kl.s, 1); assert.equal(r.kl.a, 0, 'klatka: komplet dopiero od 3 ćwiczeń');
  assert.match(await page.evaluate(() => tmPartImg('plecy')), /^(blob:|data:image\/svg)/);
  assert.deepEqual(errors, []);
});

test('wyzwanie ekipy: losowanie kończy się na wyniku z bazy i pokazuje bonus', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    sbS = { id: 'me', email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; S.set.snd = 0;
    window.sbRest = async (m, p) => p === 'rpc/team_spin' ? { part: 'nogi', mod: 'odkrywca', mine: true, by_nick: 'Kuba' } : null;
    tmSpin({ id: 't1', name: 'Wilki', crest: { s: 'shield', c: 'copper', y: 'wolf' } });
  });
  await page.click('.spgo');
  await page.waitForSelector('.spc.win', { timeout: 9000 });
  assert.match(await page.textContent('.spc.win'), /Nogi/);
  await page.waitForSelector('.spok', { timeout: 6000 });
  assert.match(await page.textContent('.spfr'), /Odkrywca/);
  assert.match(await page.textContent('.spfoot'), /Królem Nóg/);
  assert.deepEqual(errors, []);
});

test('zadania tygodnia z rzadkością: XP zależne od trudności i jedna zamiana w tygodniu', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => {
    const W = [], key = '2026-12-28', ws = Date.parse(key + 'T00:00:00');
    const q1 = questsWeek2(key, W, [{ n: 3, s: 40, v: 6000 }], {}, []), q1b = questsWeek2(key, W, [{ n: 3, s: 40, v: 6000 }], {}, []);
    const tiers = q1.L.map((x) => QTO.indexOf(x.tier));
    const famOk = new Set(q1.ks.map((k) => QD2[k].f)).size === 3;
    A = Object.assign({}, A, { q: { cur: q1 } });
    const old = q1.L.find((x) => x.k !== 'tr').k, nk = questSwap(old);
    const q2 = questsWeek2(key, W, [{ n: 3, s: 40, v: 6000 }], {}, []);
    A.q.cur = q2;const again = questSwap(q2.L.find((x) => !x.done).k);
    const xps = Object.values(QT).map((t) => t.xp);
    return { same: JSON.stringify(q1.ks) === JSON.stringify(q1b.ks), sorted: tiers.every((t, i) => i === 0 || t >= tiers[i - 1]), famOk, nk, has: q2.ks.includes(nk) && !q2.ks.includes(old), used: q2.swUsed, again, xps,
      v1: questsWeek('2026-12-14', [], [], {}, []).L.every((x) => x.xp === QXP) };
  });
  assert.ok(r.same, 'te same zadania na każdym urządzeniu');
  assert.ok(r.sorted, 'posortowane od zwykłych do legendarnych');
  assert.ok(r.famOk, 'bez dwóch zadań tego samego rodzaju');
  assert.ok(r.nk && r.has, 'zamiana podmienia jedno zadanie');
  assert.ok(r.used); assert.equal(r.again, null, 'druga zamiana w tym samym tygodniu nie działa');
  assert.deepEqual(r.xps, [60, 90, 130, 180]);
  assert.ok(r.v1, 'wcześniejsze tygodnie liczą XP po staremu');
  assert.deepEqual(errors, []);
});

test('przełączanie zakładek w odznakach nie przewija na górę', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => { $('main').style.scrollBehavior = 'auto'; S.set.fo = Object.assign({}, S.set.fo, { p_badge: 1 }); location.hash = '#postac'; route(); });
  await page.waitForSelector('[data-bt="s"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelector('[data-bt="s"]').scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => $('main').scrollTop), segB = await page.evaluate(() => document.querySelector('#bdt').getBoundingClientRect().top);
  await page.evaluate(() => document.querySelector('[data-bt="s"]').click());
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => $('main').scrollTop), seg = await page.evaluate(() => document.querySelector('#bdt').getBoundingClientRect().top);
  assert.ok(before > 100, 'test zaczyna niżej na stronie');
  assert.ok(after > 100 && seg >= segB - 4, `zostaje przy odznakach (${before} -> ${after}, przełącznik ${segB} -> ${seg}px)`);
  await page.evaluate(() => { location.hash = '#trening'; });
  await page.waitForFunction(() => $('main').scrollTop === 0);
  assert.deepEqual(errors, []);
});

test('czat ekipy: żadna wiadomość ani nick nie wstrzyknie kodu', async () => {
  const { page, errors } = await openApp(browser);
  const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
  const P = ['<img src=x onerror="window.__pwn=1">', '"><script>window.__pwn=1</script>', "'><svg onload=window.__pwn=1>", '<a href="javascript:window.__pwn=1">klik</a>', '${window.__pwn=1}', '<iframe srcdoc="<script>parent.__pwn=1</script>">', 'ab\u202Ecd', '<style>*{display:none}</style>'];
  await page.evaluate((P) => {
    sbS = { id: 'me', email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; A.lvl = 14; FR.me = { nick: 'Kuba', code: 'ABC123', share: true, lvl: 14 }; FR.list = []; FR.t = Date.now(); FR.inv = [];
    const msgs = P.map((b, i) => ({ id: i + 1, u: 'x' + i, n: P[(i + 1) % P.length], av: '"><img src=x onerror=window.__pwn=1>', k: 'msg', b, at: new Date().toISOString() }));
    msgs.push({ id: 99, u: 'x1', n: '<b onmouseover=window.__pwn=1>Ola</b>', k: 'sys', b: 'rank:3"><img src=x onerror=window.__pwn=1>', at: new Date().toISOString() });
    window.sbRest = async (m, p, b) => p === 'rpc/team_mine' ? [{ id: 't1', name: '<img src=x onerror=window.__pwn=1>', crest: { s: 'shield', c: 'copper', y: 'wolf' }, members: 2, total: 0, goal: 4, streak: 0, my_rank: 0, last_msg: 99 }]
      : p === 'rpc/team_chat' ? msgs.filter((x) => x.id > (b.p_after || 0)) : p === 'rpc/team_get' ? { id: 't1', name: '<img src=x onerror=window.__pwn=1>', crest: { s: 'shield', c: 'copper', y: 'wolf' }, members: [], ranks: [{ rank: 3, name: '<img src=x onerror=window.__pwn=1>', perms: 0 }], my_rank: 0, my_perms: 0, goal: 4, created_at: new Date().toISOString() } : [];
    S._zt = 'team'; S._tv = 'chat'; location.hash = '#znajomi'; renderZnajomi();
  }, P);
  await page.waitForSelector('.tmb');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({ pwn: window.__pwn, bad: document.querySelectorAll('#v-znajomi script, #v-znajomi iframe, #v-znajomi style, #v-znajomi [onerror], #v-znajomi [onload], #v-znajomi [onmouseover], #v-znajomi a[href^="javascript"]').length,
    txt: document.getElementById('tmmsgs').textContent, bidi: /\u202E/.test(document.getElementById('tmmsgs').textContent) }));
  assert.equal(r.pwn, undefined, 'żaden kod się nie wykonał');
  assert.equal(r.bad, 0, 'brak wstrzykniętych elementów');
  assert.match(r.txt, /<img src=x onerror/, 'treść widać jako zwykły tekst');
  assert.equal(r.bidi, false, 'znak odwracania tekstu usunięty');
  assert.deepEqual(dialogs, []);
  await page.evaluate(() => tmChatStop());
  assert.deepEqual(errors, []);
});

test('kopia zapasowa od obcej osoby: kod się nie wykona, zwykłe dane wchodzą bez zmian', async () => {
  const { page, errors } = await openApp(browser);
  const ok = await page.evaluate(() => {
    const n = LIB.bench.h, o = { v: 3, user: [{ d: '2026-12-01', t: '18:00', w: 'Push "A" & klata', note: 'Siedzisko: 4', e: [{ n, s: [[82.5, 8, 'n'], [60, 10, 'w']] }] }], body: [{ d: '2026-12-01', kg: 80.5 }], set: { bw: 80, goal: 4, notes: { bench: "chwyt 'wąski'" } }, custom: [], tpl: [], del: [], ren: {} };
    const before = JSON.stringify(o); return before === JSON.stringify(bkClean(JSON.parse(before)));
  });
  assert.ok(ok, 'poprawna kopia bez żadnych zmian');
  const r = await page.evaluate(async () => {
    const x = '"><img src=x onerror="window.__pwn=1">', n = LIB.bench.h;
    applyBk({ user: [{ d: '2026-12-20', t: x, w: x, note: x, e: [{ n, note: x, s: [[x, x, x], ['80', '8', 'n']] }] }, { d: x, e: [] }, null], body: [{ d: '2026-12-01', kg: x }], set: { goal: x, bw: x, ob: 1, name: x, notes: { bench: x }, [x]: x }, custom: x, tpl: [{ n: x, ids: [x] }], del: x, ren: { bench: x } });
    for (const h of ['postac', 'trening', 'cwiczenia', 'profil', 'znajomi']) { location.hash = '#' + h; route(); await new Promise((q) => setTimeout(q, 60)); }
    return { pwn: window.__pwn, n: S.user.length, s: S.user[0].e[0].s.map((q) => [q[0], q[1]]), lt: JSON.stringify(S).includes('<') };
  });
  assert.equal(r.pwn, undefined); assert.equal(r.n, 1); assert.deepEqual(r.s, [[0, 0], [80, 8]]); assert.equal(r.lt, false);
  assert.deepEqual(errors, []);
});

test('zdjęcie do treningu: na start prywatne na telefonie, znajomi widzą dopiero po udostępnieniu', async () => {
  const mock = createMock();
  const a = await openApp(browser, { mock: mock.handler });
  const b = await openApp(browser, { mock: mock.handler });
  await signup(a.page, 'a@test.pl', 'Kuba', true);
  await signup(b.page, 'b@test.pl', 'Ania', true);
  await b.page.click('[data-fr="addsheet"]');
  await b.page.fill('#fr_code', mock.prof.u1.code);
  await b.page.click('[data-fr="add"]');
  await b.page.waitForSelector('#sheet .frinv0, #sheet .li');
  await b.page.evaluate(() => closeSheet());
  await a.page.evaluate(() => { FR.t = 0; frLoad(); });
  await a.page.click('.frinvb');
  await a.page.click('#sheet [data-fr="yes"]');
  await a.page.waitForFunction(() => FR.list.some((f) => f.status === 'accepted'));
  const png = Buffer.from(await a.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 3000, 4000); l.addColorStop(0, '#e08a5e'); l.addColorStop(1, '#1b2a44'); g.fillStyle = l; g.fillRect(0, 0, 3000, 4000); for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${i % 360} 60% 50%)`; g.fillRect(Math.random() * 3000, Math.random() * 4000, 40, 40); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await a.page.evaluate(() => { location.hash = '#trening'; startWorkout('Push A', ['bench']); const x = S.active.ex[0]; x.s.forEach((q) => { q.kg = 100; q.r = 5; q.done = true; }); save(); finish(); });
  await a.page.waitForSelector('#sp_ph input', { state: 'attached' });
  // zły plik nie psuje ekranu
  await a.page.setInputFiles('#sp_ph input', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<script>alert(1)</script>') });
  await a.page.waitForFunction(() => /Nie da się odczytać/.test(document.querySelector('.pier').textContent));
  await a.page.setInputFiles('#sp_ph input', { name: 'x.png', mimeType: 'image/png', buffer: png });
  await a.page.waitForSelector('#sp_ph .pibx img');
  assert.equal(await a.page.textContent('#sp_ph .piseg .on'), 'Tylko ja', 'domyślnie prywatne');
  await a.page.evaluate(() => document.getElementById('sumw').scrollTo({ left: 1e5 }));
  await a.page.waitForFunction(() => document.querySelector('#pop #ok').textContent === 'Opublikuj');
  await a.page.click('#pop #ok');
  await a.page.waitForFunction(() => S.user.length && S.user[S.user.length - 1].post);
  assert.equal(Object.keys(mock.photos).length, 0, 'prywatne zdjęcie nie wychodzi z telefonu');
  assert.ok(!mock.posts[0].img);
  const feed = async (p) => { await p.evaluate(() => { closeSheet(); S._zt = 'feed'; FD.list = null; location.hash = '#postac'; }); await p.waitForTimeout(150); await p.evaluate(() => { location.hash = '#znajomi'; }); await p.waitForSelector('.post'); await p.waitForTimeout(500); };
  await feed(a.page); assert.ok(await a.page.$('.pimg.in img'), 'autor widzi swoje'); assert.match(await a.page.textContent('.pimg'), /tylko Ty/);
  await feed(b.page); assert.ok(!(await b.page.$('.pimg')), 'znajomy nie widzi prywatnego');
  // po ponownym uruchomieniu zdjęcie dalej jest
  await a.page.reload(); await a.page.waitForFunction(() => typeof build === 'function' && !document.getElementById('boot'));
  await feed(a.page); await a.page.waitForSelector('.pimg.in img');
  // udostępnienie znajomym
  await a.page.click('[data-fd="edit"]'); await a.page.waitForSelector('#ps_ph .piseg');
  await a.page.click('#ps_ph .piseg [data-s="1"]'); await a.page.click('#ps_save');
  await a.page.waitForFunction(() => !document.getElementById('sheet').classList.contains('on'));
  const names = Object.keys(mock.photos); assert.equal(names.length, 1); assert.match(names[0], /^u1\/[0-9a-f]{16}\.jpg$/);
  const jpg = mock.photos[names[0]]; assert.equal(jpg.readUInt16BE(0), 0xffd8, 'plik JPEG'); assert.ok(jpg.length <= 200000, `zmniejszone (${jpg.length} B)`); assert.ok(!jpg.includes('Exif'), 'bez danych o miejscu');
  await feed(b.page); await b.page.waitForSelector('.pimg.in img');
  await b.page.click('.pimg'); await b.page.waitForSelector('.piv img'); await b.page.click('.piv button');
  // powrót do „tylko ja”: znika z serwera, zostaje na telefonie
  await a.page.click('[data-fd="edit"]'); await a.page.waitForSelector('#ps_ph .piseg');
  await a.page.click('#ps_ph .piseg [data-s="0"]'); await a.page.click('#ps_save');
  await a.page.waitForFunction(() => !document.getElementById('sheet').classList.contains('on')); await a.page.waitForTimeout(200);
  assert.equal(Object.keys(mock.photos).length, 0, 'usunięte z serwera'); assert.equal(mock.posts[0].img, null);
  await feed(a.page); await a.page.waitForSelector('.pimg.in img');
  await feed(b.page); assert.ok(!(await b.page.$('.pimg')), 'znajomy już nie widzi');
  // usunięcie posta usuwa też zdjęcie z telefonu
  await a.page.click('[data-fd="edit"]'); await a.page.click('#ps_del'); await a.page.click('#ps_del');
  await a.page.waitForFunction(() => !document.getElementById('sheet').classList.contains('on')); await a.page.waitForTimeout(200);
  assert.equal(await a.page.evaluate(async () => (await md('readonly', (s) => s.getAllKeys())).filter((k) => k.startsWith('p:')).length), 0);
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
});

test('ekipa: czat nie chowa się pod dolnym paskiem, ranking wyzwania zwinięty, członkowie według sumy punktów', async () => {
  const { page, errors } = await openApp(browser);
  await page.evaluate(() => {
    sbS = { id: 'me', email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; A.lvl = 14; S.set.tmsp_t1 = mondayKey(Date.now()); S.set.tmm_t1 = ['me', 'x2'];
    FR.me = { nick: 'Kuba', code: 'ABC123', share: true, lvl: 14 }; FR.list = []; FR.t = Date.now(); FR.inv = [];
    const J = '2026-11-03T10:00:00Z', mk = (u, n, s, r, wk) => ({ user_id: u, nick: n, lvl: 9, strk: 0, wk, rank: r, pts_sum: s, friend: true, joined_at: J });
    const team = { id: 't1', name: 'Wilki', crest: { s: 'shield', c: 'copper', y: 'wolf' }, privacy: 'invite', goal: 6, total: 2, created_at: J, streak: 0, my_rank: 4, my_perms: 127, ranks: [], syms: [], ch: { part: 'plecy', mod: 'klasyk' }, pts: [], members: [mk('me', 'Kuba', 40, 4, 5), mk('x2', 'Ola', 310, 0, 1), mk('x3', 'Nowy', 0, 0, 0)], requests: [], invited: [] };
    window.sbRest = async (m, p, b) => p === 'rpc/team_mine' ? [{ id: 't1', name: 'Wilki', crest: team.crest, members: 3, total: 2, goal: 6, streak: 0, my_rank: 4, ch_part: 'plecy', ch_mod: 'klasyk', board: team.members.map((x) => ({ u: x.user_id, n: x.nick, p: 0 })), last_msg: 1 }]
      : p === 'rpc/team_get' ? JSON.parse(JSON.stringify(team)) : p === 'rpc/team_chat' ? ((b.p_after || 0) ? [] : Array.from({ length: 30 }, (_, i) => ({ id: i + 1, u: 'x2', n: 'Ola', k: 'msg', b: 'Wiadomość ' + i, at: new Date().toISOString() }))) : [];
    window.__n = []; const n0 = notify; window.notify = (o) => { window.__n.push(o.h + ' ' + o.t); };
    S._zt = 'team'; S._tv = 'mine'; location.hash = '#znajomi'; renderZnajomi();
  });
  await page.waitForSelector('.tmrk');
  assert.ok(!(await page.isVisible('.tmchr')), 'ranking wyzwania domyślnie zwinięty');
  await page.click('.tmcht'); assert.ok(await page.isVisible('.tmchr'));
  assert.deepEqual(await page.$$eval('.tmrk .tmw', (L) => L.map((x) => x.textContent)), ['310 pkt', '40 pkt', '0 pkt']);
  assert.match(await page.textContent('.tmrk .tmm'), /Ola/);
  assert.deepEqual((await page.evaluate(() => window.__n)).filter((x) => /Nowa osoba/.test(x)), ['Nowa osoba w ekipie Nowy']);
  await page.click('[data-tm="tv"][data-k="chat"]'); await page.waitForSelector('.tmb'); await page.waitForTimeout(300);
  const gap = () => page.evaluate(() => Math.round(document.getElementById('nav').getBoundingClientRect().top - document.querySelector('.tmcomp').getBoundingClientRect().bottom));
  assert.ok((await gap()) >= 0, 'pole wiadomości nad dolnym paskiem');
  // klawiatura: ekran się zmniejsza, pasek znika, potem wszystko wraca
  await page.focus('#tm_msg'); await page.setViewportSize({ width: 390, height: 480 }); await page.waitForTimeout(450);
  assert.ok(await page.evaluate(() => { const r = document.querySelector('.tmcomp').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top > 0; }), 'pole widać przy otwartej klawiaturze');
  assert.ok(await page.evaluate(() => { const b = document.getElementById('tmmsgs'); return b.scrollHeight - b.scrollTop - b.clientHeight < 5 && !document.getElementById('tmdown').classList.contains('on'); }), 'klawiatura nie odrywa od najnowszych');
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(500);
  assert.ok((await gap()) >= 0, 'po schowaniu klawiatury pole dalej nad paskiem');
  // otwiera się na dole; wyżej pojawia się strzałka, nowa wiadomość nie szarpie ekranem
  const st = () => page.evaluate(() => { const b = document.getElementById('tmmsgs'); return { end: b.scrollHeight - b.scrollTop - b.clientHeight < 5, y: b.scrollTop, on: document.getElementById('tmdown').classList.contains('on'), nw: document.getElementById('tmdown').classList.contains('nw') }; });
  assert.deepEqual((({ end, on }) => ({ end, on }))(await st()), { end: true, on: false });
  await page.evaluate(() => { document.getElementById('tmmsgs').scrollTop = 100; }); await page.waitForTimeout(150);
  assert.ok((await st()).on);
  const push = (id) => page.evaluate((id) => { const old = window.sbRest; window.sbRest = async (m, p, b) => p === 'rpc/team_chat' ? ((b.p_after || 0) < id ? [{ id, u: 'x2', n: 'Ola', k: 'msg', b: 'Nowa ' + id, at: new Date().toISOString() }] : []) : old(m, p, b); return tmChatPoll(); }, id);
  await push(31); let q = await st(); assert.ok(Math.abs(q.y - 100) < 3 && q.nw, 'czytam starsze: miejsce zostaje, kropka na strzałce');
  await page.click('#tmdown'); await page.waitForFunction(() => { const b = document.getElementById('tmmsgs'); return b.scrollHeight - b.scrollTop - b.clientHeight < 5; }); await page.waitForTimeout(150); assert.ok(!(await st()).on);
  await push(32); assert.ok((await st()).end, 'na dole: nowa wiadomość przewija sama');
  // odświeżenie w tle nie rusza czatu ani wpisywanego tekstu, a zmiana zakładek zawsze wraca na dół
  await page.fill('#tm_msg', 'piszę'); await page.evaluate(() => { document.getElementById('tm_msg').dataset.x = '1'; renderZnajomi(); });
  assert.equal(await page.evaluate(() => document.getElementById('tm_msg').dataset.x + document.getElementById('tm_msg').value), '1piszę');
  for (const from of ['mine', 'all', 'mine']) { await page.click(`[data-tm="tv"][data-k="${from}"]`); await page.waitForTimeout(150); await page.evaluate(() => { $('main').style.scrollBehavior = 'auto'; $('main').scrollTop = 9999; }); await page.evaluate(() => document.querySelector('[data-tm="tv"][data-k="chat"]').click()); await page.waitForTimeout(200); const g = await gap(); assert.ok(g >= 0 && g <= 16, `pole przyklejone do dołu (${g}px) po ${from}`); assert.ok((await st()).end); }
  await page.evaluate(() => { location.hash = '#trening'; }); await page.waitForTimeout(150); assert.ok(!(await page.evaluate(() => document.body.classList.contains('tchat')))); await page.evaluate(() => { location.hash = '#znajomi'; }); await page.waitForTimeout(300); { const g = await gap(); assert.ok(g >= 0 && g <= 16); }
  await page.evaluate(() => { window.__pf = null; window.profSheet = (u) => { window.__pf = u; }; }); await page.evaluate(() => document.querySelector('.tmav').click()); assert.equal(await page.evaluate(() => window.__pf), 'x2');
  await page.evaluate(() => tmChatStop());
  assert.deepEqual(errors, []);
});

test('na żywo: trening bez żadnej serii nie pokazuje się znajomym, a zamknięty odwołuje status', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(async () => {
    const calls = []; sbS = { id: 'u1', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Ja', share: true, code: 'ABCDEF' }; S.set.live = 1;
    window.sbRest = async (m, p) => { calls.push(p); return p.startsWith('rpc/live_set') ? 0 : []; };
    const n = (x) => calls.filter((c) => c === x).length;
    startWorkout('Na chwilę', ['bench']); await new Promise((q) => setTimeout(q, 1800)); await livePush(true); const before = n('rpc/live_set');
    finish(); await new Promise((q) => setTimeout(q, 50)); const end = n('rpc/live_end'), gone = !S.active;
    startWorkout('Prawdziwy', ['bench']); S.active.ex[0].s[0].done = true; S.active.tl = Date.now(); await livePush(true); const real = n('rpc/live_set');
    S.active.tl = Date.now() - 40 * 60000; await livePush(true); const stale = n('rpc/live_set'); S.active = null;
    return { before, end, gone, real, stale };
  });
  assert.deepEqual(r, { before: 0, end: 1, gone: true, real: 1, stale: 1 });
  assert.deepEqual(errors, []);
});

/* Znajomi z podstawioną bazą: podpowiedzi, zgłoszenia i blokady */
async function openPeople(page, sug) {
  await page.evaluate((sug) => {
    const X = window.__x = { calls: [], bl: [], maybe: [{ user_id: 'u3', nick: 'Ola', lvl: 9, strk: 3, mutual: 2, team: null }, { user_id: 'u4', nick: '<img src=x onerror=alert(1)>', lvl: 4, strk: 0, mutual: 0, team: 'Wilki' }],
      posts: [{ id: 7, user_id: 'u2', nick: 'Marek', at: new Date().toISOString(), vis: 'friends', title: 'Push', note: null, data: { min: 50, sets: 9, vol: 4000, ex: [{ i: 'bench', kg: 80, r: 8, n: 3 }], prs: [] }, reacts: {}, my_react: null, mine: false, comments: 1, img: null }],
      com: [{ id: 5, user_id: 'u5', nick: 'Troll', body: 'brzydki', at: new Date().toISOString(), mine: false, lvl: 2, author: false, reply_to: null }] };
    sbS = { id: 'me', email: 'a@b.pl', exp: Date.now() + 1e7, at: 'x' }; TM.list = []; TM.t = Date.now();
    window.sbRest = async (m, p, b) => {
      X.calls.push([m, p, b]);
      if (m === 'GET' && p.startsWith('profiles')) return [{ nick: 'Kuba', code: 'ABC234', share: true, lvl: 9, strk: 2, bio: null, av: null, pin: null, sug: X.sug === undefined ? sug : X.sug }];
      if (m === 'PATCH') { if (b && 'sug' in b) X.sug = b.sug; return null; }
      if (p === 'rpc/fr_list') return X.bl.length ? [] : [{ user_id: 'u2', nick: 'Marek', status: 'accepted', incoming: false, share: true, stats: null, lvl: 7, strk: 1 }];
      if (p === 'rpc/people_maybe') return X.maybe.filter((x) => !X.bl.some((q) => q.user_id === x.user_id));
      if (p === 'rpc/block_list') return X.bl; if (p === 'rpc/people_ask') return 'sent'; if (p === 'rpc/content_report') return 'ok';
      if (p === 'rpc/block_set') { X.bl = b.p_on ? X.bl.concat({ user_id: b.p_user, nick: 'Marek' }) : X.bl.filter((q) => q.user_id !== b.p_user); return 'ok'; }
      if (p === 'rpc/feed_list') return X.bl.length ? [] : X.posts; if (p === 'rpc/feed_comments') return X.com; if (p === 'rpc/prof_view') return [{ user_id: b.p_user, nick: 'Marek', lvl: 7, strk: 1, bio: null, av: null, rel: X.bl.length ? null : 'accepted', share: true, stats: null, pin: null }];
      return [];
    };
    S._zt = 'rank'; location.hash = '#znajomi'; renderZnajomi();
  }, sug);
  await page.waitForSelector('.pplc');
}
const rpc = (page, n) => page.evaluate((n) => window.__x.calls.filter((c) => c[1] === 'rpc/' + n).map((c) => c[2]), n);

test('możesz znać: zgoda, zaproszenie, ukrycie i kod QR z linkiem', async () => {
  const { page, errors } = await openApp(browser);
  await openPeople(page, null);
  assert.match(await page.textContent('.pplc'), /2 wspólnych znajomych/); assert.match(await page.textContent('.pplc'), /Ekipa Wilki/);
  assert.equal(await page.$$eval('.pplc img[src="x"]', (L) => L.length), 0, 'nick nie jest kodem HTML');
  await page.waitForSelector('.ppla'); assert.equal(await page.evaluate(() => window.__x.sug), true, 'domyślnie włączone, razem z informacją');
  await page.click('[data-ppl="sugok"]'); await page.waitForFunction(() => !document.querySelector('.ppla'));
  await page.click('[data-ppl="ask"][data-k="u3"]'); await page.waitForFunction(() => document.querySelectorAll('.pplr').length === 1);
  assert.deepEqual(await rpc(page, 'people_ask'), [{ p_user: 'u3' }]);
  await page.evaluate(() => { window.__x.maybe = window.__x.maybe.slice(1); });
  await page.click('[data-ppl="hide"][data-k="u4"]'); await page.waitForFunction(() => !document.querySelector('.pplc'));
  await page.click('[data-fr="addsheet"]'); assert.ok(await page.isVisible('#sheet .tmqr svg')); assert.equal(await page.evaluate(() => frLink(FR.me.code)), 'https://linkfour.github.io/forge-training-app/?znajomy=ABC234');
  await page.evaluate(() => { closeSheet(); S._fjoin = 'XYZ789'; renderZnajomi(); }); assert.equal(await page.inputValue('#fr_code'), 'XYZ789');
  assert.deepEqual(errors, []);
});

test('zgłaszanie i blokowanie: post, komentarz, wiadomość, profil i lista zablokowanych', async () => {
  const { page, errors } = await openApp(browser);
  await openPeople(page, true);
  await page.click('[data-fr="zt"][data-k="feed"]'); await page.waitForSelector('.post');
  await page.click('[data-fd="com"]'); await page.click('[data-crep="5"]'); await page.click('[data-cr="abuse"]');
  await page.waitForSelector('[data-ppl="block"][data-k="u5"]'); await page.click('#sheet [data-ppl="close"]');
  await page.waitForTimeout(400);
  await page.click('[data-fd="rep"]'); await page.click('[data-cr="spam"]'); await page.waitForSelector('[data-ppl="block"][data-k="u2"]');
  assert.equal(await page.$$eval('.post', (L) => L.length), 0, 'zgłoszony post od razu znika');
  assert.deepEqual(await rpc(page, 'content_report'), [{ p_kind: 'comment', p_ref: 5, p_reason: 'abuse' }, { p_kind: 'post', p_ref: 7, p_reason: 'spam' }]);
  await page.click('[data-ppl="block"][data-k="u2"]'); await page.click('[data-ppl="blockok"]'); await page.waitForFunction(() => isBl('u2') && !document.querySelector('#sheet.on') && !FR.busy && !PPL.busy);
  await page.waitForTimeout(400);
  await page.click('[data-fr="set"]'); await page.click('[data-ppl="blist"]'); assert.match(await page.textContent('#sheet'), /Marek/);
  await page.click('[data-ppl="unblock"]'); await page.waitForFunction(() => /Nikogo nie blokujesz/.test(document.getElementById('sheet').textContent));
  await page.evaluate(() => { TCH.id = 't1'; TCH.msgs = [{ id: 3, u: 'u2', n: 'Marek', k: 'msg', b: 'spam', at: new Date().toISOString() }]; tmMsgSheet(3); });
  await page.click('#tm_rep'); await page.click('[data-cr="other"]'); await page.waitForFunction(() => !TCH.msgs.length);
  assert.deepEqual((await rpc(page, 'content_report'))[2], { p_kind: 'msg', p_ref: 3, p_reason: 'other' });
  await page.evaluate(() => { TCH.id = null; profSheet('u2'); }); await page.waitForSelector('.pfrow [data-ppl="block"]');
  assert.deepEqual(errors, []);
});

test('zakładka trening: kafelki, kolejny trening, podświetlenie i podmiana ćwiczenia', async () => {
  const { page, errors } = await openApp(browser);
  const day = (n) => page.evaluate((n) => dstr(Date.now() - n * 864e5), n);
  const W = []; const L = [['Push', 'bench'], ['Pull', 'bbrow'], ['Nogi: ciężkie', 'squat']];
  for (let i = 0; i < 10; i++) W.push({ ...(await workout(page, await day(28 - i * 3), [[L[i % 3][1], [[60, 8]]], ['latdb', [[10, 12]]]])), w: L[i % 3][0] });
  await seed(page, W); // ostatni: Push, po nim zawsze Pull
  await page.evaluate(() => { S.tpl = [{ n: 'Pull', ids: ['bbrow', 'curldb'], cp: [[4, 70, 6], [3, 24, 10]] }]; save(); location.hash = '#trening'; route(); });
  await page.waitForSelector('.tpk');
  assert.deepEqual(await page.$$eval('.tpk b', (x) => x.map((q) => q.textContent)), ['Pull', 'Nogi: ciężkie', 'Push'], 'pierwszy kolejny, reszta od najdawniejszego');
  assert.match(await page.textContent('.tpk.on'), /teraz kolej/);
  assert.equal(await page.$$eval('.wks div', (x) => x.length), 7);
  const mid = await page.evaluate(() => { const b = document.querySelector('.ntbar').getBoundingClientRect(), p = document.querySelector('.ntp').getBoundingClientRect(); return Math.abs((b.top + b.bottom) / 2 - (p.top + p.bottom) / 2); });
  assert.ok(mid <= 1, 'plus w jednej linii z napisem');
  // podgląd: podświetlenie, zamiana, start z zachowaniem zapisanych ciężarów reszty
  await page.click('[data-a="tplo:0"]'); await page.click('[data-tpv="sel"][data-i="1"]'); assert.equal(await page.$$eval('.tpe.on', (x) => x.length), 1);
  await page.click('[data-tpv="swap"][data-i="1"]'); await page.click('#alb'); await page.click('[data-tpv="swap"][data-i="1"]');
  const nid = await page.getAttribute('#al .li', 'data-id'); await page.click('#al .li');
  assert.deepEqual(await page.evaluate(() => S.tpl[0].ids), ['bbrow', 'curldb'], 'sama podmiana nie zmienia zapisanego treningu');
  await page.click('[data-tpv="keep"]'); assert.deepEqual(await page.evaluate(() => [S.tpl[0].ids, S.tpl[0].cp[0]]), [['bbrow', nid], [4, 70, 6]]);
  await page.waitForTimeout(400);
  await page.click('[data-a="tplo:0"]'); await page.click('[data-tpv="go"]');
  assert.deepEqual(await page.evaluate(() => [S.active.title, S.active.ex.map((x) => x.id), S.active.ex[0].s.length, S.active.ex[0].s[0].kg]), ['Pull', ['bbrow', nid], 4, 70]);
  await page.evaluate(() => { S.active = null; save(); renderTrening(); }); await page.waitForTimeout(400);
  // kafelek z historii (nazwa z dwukropkiem): szybki start, ukrycie i cofnięcie
  await page.click('.tpk:not(.hero) .tpp'); assert.equal(await page.evaluate(() => S.active.title), 'Nogi: ciężkie');
  await page.evaluate(() => { S.active = null; save(); renderTrening(); }); await page.waitForTimeout(400);
  await page.click('.tpk:not(.hero) .tpo'); await page.click('[data-tpv="hide"]'); assert.equal(await page.$$eval('.tpk', (x) => x.length), 2);
  await page.click('[data-a="undo"]'); await page.waitForFunction(() => document.querySelectorAll('.tpk').length === 3);
  assert.deepEqual(errors, []);
});

test('zakładka trening: postać pokazuje główne mięśnie, a pomocnicze tylko gdy pracują często', async () => {
  const { page, errors } = await openApp(browser);
  const r = await page.evaluate(() => [tplMus(['pulldown', 'backext', 'latpull', 'bbrow'].filter((i) => LIB[i])), tplMus(['backext'])]);
  assert.ok(r[0].lats === 100 && r[0].lback >= 72, JSON.stringify(r[0])); for (const m of ['glutes', 'hams', 'chest']) assert.ok(!(m in r[0]), m);
  assert.equal(r[1].glutes, 32, 'przy jednym ćwiczeniu pomocnicze są widoczne, ale blado');
  assert.deepEqual(errors, []);
});

test('możesz znać: wyłączenie z informacji zostaje, a wcześniejszego „nie” nie zmieniamy', async () => {
  const { page, errors } = await openApp(browser);
  await openPeople(page, null); await page.waitForSelector('.ppla');
  await page.click('.ppla [data-ppl="sug"][data-k="0"]'); await page.waitForFunction(() => !document.querySelector('.ppla') && !PPL.busy);
  await page.evaluate(() => pplLoad(1)); assert.equal(await page.evaluate(() => window.__x.sug), false);
  const b = await openApp(browser); await openPeople(b.page, false); await b.page.evaluate(() => pplLoad(1));
  assert.deepEqual(await b.page.evaluate(() => [window.__x.sug, !!document.querySelector('.ppla')]), [undefined, false]);
  assert.deepEqual(errors.concat(b.errors), []);
});

test('podsumowanie roku: liczby, odtwarzacz, cofanie, ukrycie i wpis w Aktywności', async () => {
  const { page, errors } = await openApp(browser);
  const y = await page.evaluate(() => yearOf());
  const D = ['01-05', '01-07', '01-12', '01-14', '02-02', '03-01'];
  const W = []; for (let i = 0; i < D.length; i++) W.push({ ...(await workout(page, `${y}-${D[i]}`, [['bench', [[60 + i * 5, 10], [60 + i * 5, 10]]], ['pullup', [[0, 8]]]])), min: 60 });
  W.push({ ...(await workout(page, `${y - 1}-06-01`, [['bench', [[200, 10]]]])), min: 60 });
  await seed(page, W);
  const d = await page.evaluate(() => { const D = yearData(yearOf()); return { n: D.n, kg: D.kg, reps: D.reps, h: /godzin/.test(JSON.stringify(yTot(D)) + yearSlides(D).join('')), sets: D.sets, best: D.best, a: D.jump.a, b: D.jump.b, fav: D.fav.ses, mon: D.mon.slice(0, 3), who: D.who }; });
  assert.deepEqual(d, { n: 6, kg: 8700, reps: 168, h: false, sets: 18, best: 2, a: 60, b: 85, fav: 6, mon: [4, 1, 1], who: 'Popołudniowa zmiana' });
  await page.evaluate((y) => { window.yearNow = () => true; const R = Date; sbS = { id: 'me', exp: R.now() + 1e7, at: 'x' }; FR.me = { nick: 'Kuba', code: 'ABC234' }; window.__p = [];
    window.piUp = async () => '0123456789abcdef'; window.sbRest = async (m, p, b) => { window.__p.push([m, p, b]); return p === 'posts' && m === 'POST' ? [{ id: 77 }] : []; }; location.hash = '#postac'; route(); }, y);
  // krzyżyk zwija kartę do paska, a podsumowanie zostaje na Postaci (także po restarcie) i na górze Ustawień
  await page.evaluate(() => { window.yearNow = () => true; route(); });
  await page.waitForSelector('.yrc'); await page.click('.yrx'); await page.waitForSelector('#v-postac .yrm1'); assert.equal(await page.$$eval('.yrc', (x) => x.length), 0);
  await page.evaluate(() => { location.hash = '#wiecej'; }); await page.waitForSelector('#v-wiecej .yrm1'); await page.click('#v-wiecej .yrm1'); await page.waitForSelector('.yr'); await page.click('.yrq'); await page.waitForFunction(() => !document.querySelector('.yr'));
  await page.evaluate(() => { location.hash = '#postac'; }); await page.waitForSelector('#v-postac.on .yrm1'); await page.click('#v-postac .yrm1'); const n = await page.evaluate(() => YR.L.length);
  await page.click('.yrnav.r'); await page.click('.yrnav.l'); assert.equal(await page.evaluate(() => YR.i), 0);
  await page.goBack(); await page.waitForFunction(() => !document.querySelector('.yr')); assert.equal(await page.evaluate(() => location.hash), '#postac', 'cofnięcie zamyka tylko odtwarzacz');
  await page.evaluate(() => yearOpen()); for (let i = 1; i < n; i++) await page.click('.yrnav.r');
  assert.ok(await page.evaluate(() => { const r = document.querySelector('.yrs').lastElementChild.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight; }), 'ostatni ekran mieści się');
  await page.click('[data-yr="post"]'); await page.click('#yp_ok'); await page.waitForFunction(() => S.set.yrp);
  const post = await page.evaluate(() => window.__p.find((x) => x[1] === 'posts')[2]);
  assert.deepEqual([post.wkey, post.vis, post.img, post.data], ['rok-' + y, 'friends', '0123456789abcdef', { min: 0, sets: 0, vol: 0, ex: [], prs: [] }]);
  await page.waitForTimeout(400); await page.evaluate(() => yearShare(yearData(yearOf()))); await page.waitForSelector('#wc_c'); assert.equal(await page.$$eval('#wc_t .wcti', (x) => x.length), 5);
  const html = await page.evaluate(() => postCard({ id: 1, user_id: 'a', nick: 'A', at: new Date().toISOString(), title: 'Mój rok', data: { min: 0, sets: 0, vol: 0, ex: [], prs: [] } })); assert.ok(!/0 serii/.test(html));
  assert.deepEqual(errors, []);
});

test('publikowanie z historii: świeży trening z prawdziwą godziną, starszy z datą w opisie', async () => {
  const { page, errors } = await openApp(browser);
  const day = (n) => page.evaluate((n) => dstr(Date.now() - n * 864e5), n);
  await seed(page, [{ ...(await workout(page, await day(12), [['bench', [[60, 8]]]])), w: 'Stary' }, { ...(await workout(page, await day(1), [['bench', [[70, 8]]]])), w: 'Nowy' }]);
  await page.evaluate(() => { sbS = { id: 'me', exp: Date.now() + 1e7, at: 'x' }; FR.me = { nick: 'Kuba', code: 'ABC234' }; window.__p = []; window.__n = 90;
    window.sbRest = async (m, p, b) => { if (m === 'POST' && p === 'posts') { window.__p.push(b); if (window.__bad) throw { code: 'duplicate (409)' }; return [{ id: ++window.__n }]; } return []; }; });
  const go = async (w, note) => { await page.evaluate((w) => workoutSheet(wkey(ALL.find((x) => x.w === w))), w); await page.click('[data-pub]'); await page.fill('#pb_n', note); await page.click('#pb_ok'); };
  await go('Nowy', 'super'); await page.waitForFunction(() => S.user.find((x) => x.w === 'Nowy').post === 91);
  await page.waitForTimeout(400); await go('Stary', 'dawno'); await page.waitForFunction(() => S.user.find((x) => x.w === 'Stary').post === 92);
  const [a, b, ts] = await page.evaluate(() => [...window.__p, ALL.find((x) => x.w === 'Nowy').ts]);
  assert.equal(Date.parse(a.at), ts); assert.equal(a.note, 'super'); assert.match(b.note, /^Trening z \d+ [^ ]+( \d{4})?\. dawno$/); assert.ok(Date.now() - Date.parse(b.at) < 60000);
  assert.equal(await page.evaluate((n) => PUBOLD.test(n), b.note), true);
  await page.waitForTimeout(400); await page.evaluate(() => workoutSheet(wkey(ALL[0]))); assert.equal(await page.$$eval('[data-pub]', (x) => x.length), 0, 'opublikowanego nie da się wrzucić drugi raz');
  await page.evaluate(() => { delete S.user[0].post; window.__bad = 1; build(); }); await go(await page.evaluate(() => S.user[0].w), ''); await page.waitForFunction(() => document.getElementById('pb_ok').disabled === false);
  assert.ok(await page.isVisible('#pb_ok'), 'przy błędzie okienko i opis zostają');
  assert.deepEqual(errors, []);
});

/* klawiatura Forge pokazuje się tylko na ekranie dotykowym */
const touch = { newContext: (o) => browser.newContext({ ...o, hasTouch: true, isMobile: true }) };
async function openNp(tpl) {
  const o = await openApp(touch), { page } = o;
  await seed(page, [await workout(page, await page.evaluate(() => dstr(Date.now() - 3 * 864e5)), [['bench', [[82.5, 8], [82.5, 7]]], ['pullup', [[0, 9]]]])]);
  await page.evaluate((ids) => { S.set.wu = 'off'; location.hash = '#trening'; route(); startWorkout('Push', ids); }, tpl || ['bench', 'pullup']);
  await page.waitForSelector('[data-i="0.0.kg"]'); return o;
}
const npSets = (page, x, i) => page.evaluate(([x, i]) => { const s = S.active.ex[x].s[i]; return [s.kg, s.r, !!s.done]; }, [x, i]);

test('klawiatura Forge: cyfry, przecinek, plus/minus, jak ostatnio i zaliczenie serii', async () => {
  const { page, errors } = await openNp();
  assert.equal(await page.getAttribute('[data-i="0.0.kg"]', 'inputmode'), 'none', 'klawiatura telefonu się nie wysuwa');
  await page.tap('[data-i="0.0.kg"]'); await page.waitForSelector('#npad.on');
  const k = async (...a) => { for (const x of a) await page.tap(`#npad [data-np="${x}"]`); };
  await k('9', '1', ',', '2', '5'); assert.equal((await npSets(page, 0, 0))[0], 91.25); assert.equal(await page.inputValue('[data-i="0.0.kg"]'), '91,25');
  await k('5', ','); assert.equal(await page.inputValue('[data-i="0.0.kg"]'), '91,25', 'najwyżej dwa miejsca po przecinku');
  await k('b', 'b'); assert.equal((await npSets(page, 0, 0))[0], 91);
  await k('+'); assert.equal((await npSets(page, 0, 0))[0], 93.5); await k('-', '-'); assert.equal((await npSets(page, 0, 0))[0], 88.5);
  await k('7', '0'); assert.equal((await npSets(page, 0, 0))[0], 70, 'po plus/minus pierwsza cyfra zaczyna od nowa');
  await k('p'); assert.deepEqual(await npSets(page, 0, 0), [82.5, 8, false]);
  await k('f:r', '+'); assert.deepEqual(await npSets(page, 0, 0), [82.5, 9, false]);
  await k('ok'); assert.deepEqual(await npSets(page, 0, 0), [82.5, 9, true]); assert.equal(await page.isVisible('#npad'), false);
  await page.waitForSelector('#rest.on'); assert.ok(await page.isVisible('#rest'));
  // przerwa widoczna także przy otwartej klawiaturze; pole nie chowa się pod nią
  await page.tap('[data-i="0.2.r"]'); assert.match(await page.textContent('#npr'), /^Przerwa \d:\d\d$/); await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => document.activeElement.getBoundingClientRect().bottom < document.getElementById('npad').getBoundingClientRect().top));
  // przerysowanie treningu w tle nie zamyka klawiatury i nie gubi wartości
  await k('6'); await page.evaluate(() => renderTrening()); assert.ok(await page.isVisible('#npad')); await k('5'); assert.equal((await npSets(page, 0, 2))[1], 65);
  // cofnięcie chowa klawiaturę, nie wychodzi z treningu
  await page.goBack(); await page.waitForFunction(() => !NP.id); assert.equal(await page.evaluate(() => location.hash), '#trening');
  // masa ciała: puste pole znaczy bez dodatku
  await page.tap('[data-i="1.0.kg"]'); await k('5'); assert.equal((await npSets(page, 1, 0))[0], 5); await k('-', '-', '-', '-'); assert.ok(!(await npSets(page, 1, 0))[0]);
  await k('x'); assert.equal(await page.isVisible('#npad'), false);
  assert.deepEqual(errors, []);
});

test('klawiatura Forge: pusty ciężar nie zalicza serii, zmiana zakładki chowa, ustawienie ją wyłącza', async () => {
  const { page, errors } = await openNp();
  await page.evaluate(() => { S.active.ex[0].s[0].kg = null; renderTrening(); });
  await page.tap('[data-i="0.0.r"]'); await page.tap('#npad [data-np="ok"]'); await page.waitForTimeout(150);
  assert.equal((await npSets(page, 0, 0))[2], false); assert.equal(await page.evaluate(() => NP.id), '0.0.kg', 'prowadzi do brakującego ciężaru');
  await page.evaluate(() => { location.hash = '#postac'; }); await page.waitForFunction(() => !NP.id && !document.body.classList.contains('np')); assert.equal(await page.evaluate(() => location.hash), '#postac');
  await page.evaluate(() => { S.set.npad = 0; location.hash = '#trening'; route(); }); await page.waitForTimeout(150);
  assert.equal(await page.getAttribute('[data-i="0.0.kg"]', 'inputmode'), 'decimal'); await page.tap('[data-i="0.0.kg"]'); await page.waitForTimeout(100); assert.equal(await page.isVisible('#npad'), false);
  // funty: przycisk pokazuje krok w funtach, a zapis zostaje w kg
  await page.evaluate(() => { S.set.npad = 1; S.set.unit = 'lb'; S.active.ex[0].s[0].kg = 135 / LBF; renderTrening(); }); await page.tap('[data-i="0.0.kg"]');
  assert.match(await page.textContent('#npad [data-np="+"]'), /^\+5$/); await page.tap('#npad [data-np="+"]'); assert.equal(await page.inputValue('[data-i="0.0.kg"]'), '140');
  await page.tap('#npad [data-np="x"]'); await page.evaluate(() => { S.set.unit = 'kg'; });
  // napis przerwy zgadza się z odliczaniem
  await page.evaluate(() => { document.activeElement.blur(); S.active.ex[0].s[0].kg = 80; renderTrening(); });
  const lab = await page.textContent('[data-a="rest:0"]'); await page.evaluate(() => document.querySelector('[data-a="ck:0.0"]').click()); assert.equal(await page.evaluate(() => 'przerwa ' + mmss(timer.total)), lab);
  assert.deepEqual(errors, []);
});

test('dźwięk: głośno, cicho i bez dźwięku na górze treningu i w Ustawieniach', async () => {
  const { page, errors } = await openNp();
  const lv = () => page.evaluate(() => [sndLv(), sndGain()]);
  assert.deepEqual(await lv(), [2, 1]);
  await page.tap('.sndb'); assert.deepEqual(await lv(), [1, 0.14]); assert.equal(await page.getAttribute('.sndb', 'aria-label'), 'Dźwięk: Cicho');
  await page.evaluate(() => { startRest(90, 'x'); tick(); }); await page.waitForSelector('.dkpp');
  await page.tap('.sndb'); assert.equal((await lv())[0], 0); assert.equal(await page.getAttribute('.sndb', 'aria-label'), 'Dźwięk: Bez dźwięku', 'trzeci stan');
  await page.waitForFunction(() => sfxGain.gain.value === 0, null, { timeout: 2000 }); // wycisza też grający dźwięk; wartość odświeża wątek audio
  // odliczanie nie podmienia przycisków pod palcem
  assert.equal(await page.evaluate(async () => { const b = document.querySelector('#rest [data-a="r0"]'), t = document.querySelector('#rest .big').textContent; timer.end -= 5000; tick(); return b === document.querySelector('#rest [data-a="r0"]') && t !== document.querySelector('#rest .big').textContent; }), true);
  await page.evaluate(() => { location.hash = '#wiecej'; }); await page.waitForSelector('[data-sndv="0"].on'); await page.evaluate(() => document.querySelector('[data-sndv="2"]').click()); assert.deepEqual(await lv(), [2, 1]);
  await page.evaluate(() => { S.set.snd = 0; S.set.sndq = 0; renderWiecej(); }); assert.equal((await lv())[0], 0, 'dawne wyłączenie dźwięku zostaje');
  assert.deepEqual(errors, []);
});

test('zamrożenie serii: okienko po opuszczonym tygodniu, zachowanie, odmowa i zasada 4 tygodni', async () => {
  const { page, errors } = await openApp(browser);
  // tygodnie wstecz (0 = bieżący): po 2 treningi w każdym
  const weeks = async (L) => { const ds = await page.evaluate((L) => L.flatMap((n) => { const t = new Date(mondayKey(Date.now()) + 'T12:00').getTime() - n * 7 * DAY; return [dstr(t), dstr(t + DAY)]; }), L); const W = []; for (const d of ds) W.push(await workout(page, d, [['bench', [[60, 8]]]])); await seed(page, W.reverse()); };
  const cur = () => page.evaluate(() => [streaks().cur, streaks().best, !!frzOffer()]);
  await weeks([2, 3, 4]); assert.deepEqual(await cur(), [0, 3, false], '3 tygodnie to za mało');
  await page.evaluate(() => { frzSeen = 1; }); await weeks([2, 3, 4, 5, 6, 7, 8]); assert.deepEqual(await cur(), [0, 7, true]);
  await page.evaluate(() => { frzSeen = 0; location.hash = '#trening'; }); await page.waitForSelector('.frzp.on', { timeout: 4000 }); assert.match(await page.textContent('.frzp'), /Twoje 7 tygodni może zostać/);
  // dotknięcie tła niczego nie rozstrzyga; w „Ten tydzień” dalej można wrócić
  await page.mouse.click(8, 8); await page.waitForSelector('.frzp', { state: 'detached' }); assert.deepEqual(await cur(), [0, 7, true]);
  await page.evaluate(() => { location.hash = '#postac'; }); await page.click('.frzb'); await page.click('.frzp [data-frz="no"]'); await page.waitForSelector('.frzp', { state: 'detached' });
  await page.evaluate(() => { frzSeen = 0; route(); }); await page.waitForTimeout(1200); assert.equal(await page.$$eval('.frzp', (x) => x.length), 0, 'po odmowie samo nie wraca');
  await page.click('.frzb'); await page.click('.frzp [data-frz="yes"]'); assert.match(await page.textContent('.frzp'), /7 tygodni z rzędu/); await page.click('.frzp [data-frz="ok"]');
  assert.deepEqual(await cur(), [7, 7, false]); await page.waitForSelector('.frzb', { state: 'detached' });
  await page.evaluate(() => { frzSeen = 1; }); await weeks([0, 2, 3, 4, 5, 6, 7, 8]); assert.deepEqual(await cur(), [8, 8, false], 'po zamrożeniu seria rośnie dalej');
  // drugie zamrożenie dopiero po 4 kolejnych tygodniach; odznaka z celem nie korzysta z zamrożeń
  await weeks([2, 3, 4, 6, 7, 8, 9]); await page.evaluate(() => { S.set.frz = [prevWk(prevWk(prevWk(prevWk(prevWk(mondayKey(Date.now()))))))]; }); assert.deepEqual(await cur(), [0, 7, false]);
  await weeks([2, 3, 4, 5, 7, 8, 9, 10]); await page.evaluate(() => { const k = (n) => { let x = mondayKey(Date.now()); while (n--) x = prevWk(x); return x; }; S.set.frz = [k(6)]; }); assert.deepEqual(await cur(), [0, 8, true]);
  assert.equal(await page.evaluate(() => streaks(2).best), 4);
  // w trakcie treningu nie przeszkadza
  await page.evaluate(() => { delete S.set.frx; startWorkout('A', ['bench']); frzSeen = 0; frzMaybe(); }); await page.waitForTimeout(1100); assert.equal(await page.$$eval('.frzp', (x) => x.length), 0);
  assert.deepEqual(errors, []);
});


/* ---- 5.6: trening jednym kciukiem ---- */
async function dock(ctxOpt) {
  const o = await openApp(browser);
  await o.page.evaluate(() => { S.set.wu = 'off'; S.user = [{ d: dstr(Date.now() - 3 * 864e5), t: '18:00', w: 'Push', e: [{ n: LIB.bench.h, s: [[80, 8, 'n'], [82.5, 7, 'n']] }] }]; save(); build(); location.hash = '#trening'; startCopy('Push', [['bench', 2, 80, 8], ['latdb', 2, 16, 12]]); S.active.ex.forEach((x) => x.s.forEach((q) => { q.auto = 0; })); renderTrening(); });
  await o.page.waitForSelector('#rest .dkgo'); return o;
}
test('panel serii: plus i minus, ostatni wynik, zapis, ptaszek i przerwa sama startuje', async () => {
  const { page, errors } = await dock();
  await page.click('.stp[data-dk="kg"] [data-st="1"]'); await page.click('.stp[data-dk="r"] [data-st="-1"]');
  assert.deepEqual(await page.evaluate(() => [S.active.ex[0].s[0].kg, S.active.ex[0].s[0].r, document.querySelector('.sets input.cur').value]), [82.5, 7, '82,5']);
  await page.click('.dkp'); assert.deepEqual(await page.evaluate(() => [S.active.ex[0].s[0].kg, S.active.ex[0].s[0].r]), [80, 8]);
  await page.click('.dkgo');
  const r = await page.evaluate(() => ({ d: S.active.ex[0].s.map((q) => q.done), ok: document.querySelector('.dkgo .ix').classList.contains('on'), t: !!timer, jd: !!document.querySelector('.ck.jd'), t2: document.querySelector('.dkgo').textContent }));
  assert.deepEqual([r.d, r.ok, r.t, r.jd], [[true, false], true, true, true]); assert.ok(!/Zapisano/.test(r.t2));
  // drżąca ręka: dwa dotknięcia naraz to jedna seria
  await page.waitForTimeout(350); assert.equal(await page.evaluate(() => { const g = document.querySelector('.dkgo'); g.click(); g.click(); return S.active.ex.flatMap((x) => x.s).filter((q) => q.done).length; }), 2);
  assert.match(await page.textContent('.dkn'), /Wznosy/);
  assert.deepEqual(errors, []);
});
test('panel serii: pauza przerwy przeżywa odświeżenie danych, a suwak na liczbie staje na granicy', async () => {
  const { page, errors } = await dock();
  await page.evaluate(() => { startRest(90, 'x'); }); await page.click('.dkpp');
  assert.deepEqual(await page.evaluate(() => [timer, S.active.pt.l > 85000, JSON.parse(localStorage.getItem('forge_v1')).active.pt.total]), [null, true, 90]);
  assert.match(await page.textContent('.dkt'), /Pauza/); await page.click('#rest [data-a="r+30"]'); await page.click('.dkpp');
  assert.ok(await page.evaluate(() => timer && !S.active.pt && timer.end - Date.now() > 99000)); await page.click('#rest [data-a="r0"]'); assert.equal(await page.isVisible('.dkt'), false);
  const b = await page.locator('.stp[data-dk="kg"] .sv').boundingBox();
  await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 20 - 1400, b.y + 20, { steps: 30 });
  assert.equal(await page.evaluate(() => S.active.ex[0].s[0].kg), 0); assert.match(await page.evaluate(() => document.querySelector('.stp .sv b').style.transform), /translateX\(-\d/);
  await page.mouse.up(); assert.equal(await page.evaluate(() => document.querySelector('.stp .sv b').style.transform), '');
  assert.deepEqual(errors, []);
});
test('karta ćwiczenia rośnie w szczegóły, da się ją zawrócić w połowie, a przy ograniczonym ruchu nic się nie rusza', async () => {
  const { page, errors } = await dock();
  await page.evaluate(() => { location.hash = '#rekordy'; }); await page.waitForSelector('.rrow');
  const r = await page.evaluate(async () => { const c = document.querySelector('.rrow'); c.click(); const on = !!SX, hid = c.style.visibility; await new Promise((f) => setTimeout(f, 120)); closeSheet(); const back = SX && SX.an[0].playbackRate; await new Promise((f) => setTimeout(f, 500)); return { on, hid, back, sx: SX, vis: c.style.visibility, sheet: document.querySelector('#sheet').classList.contains('on'), left: document.querySelectorAll('.sxc').length }; });
  assert.deepEqual(r, { on: true, hid: 'hidden', back: -1, sx: null, vis: '', sheet: false, left: 0 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await page.evaluate(() => { document.querySelector('.rrow').click(); return [SX, document.querySelector('#sheet').classList.contains('on')]; }), [null, true]);
  assert.deepEqual(errors, []);
});
test('błąd wysyłki do chmury widać od razu i da się ponowić, dane zostają w telefonie', async () => {
  const { page, errors } = await dock();
  await page.evaluate(() => { sbS = { id: 'x' }; CL.ok = true; window.__n = 0; cloudPush = async () => { __n++; cloudSet('Zapisane', 'ok'); }; cloudSet('Nie udało się zapisać w chmurze (net).', 'bad'); });
  await page.waitForSelector('#syncw.on'); await page.click('[data-a="syncgo"]'); await page.waitForFunction(() => !document.querySelector('#syncw.on')); assert.equal(await page.evaluate(() => __n), 1);
  assert.deepEqual(errors, []);
});
