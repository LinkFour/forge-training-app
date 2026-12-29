/* Testy obliczeń: e1RM, drabinki rang, ranga partii (XP), ranga całej postaci, import, edycja. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, openApp, seed, workout } = require('./helpers');

let browser, app;
before(async () => { browser = await launch(); app = await openApp(browser); });
after(async () => { assert.deepEqual(app.errors, [], 'błędy w konsoli strony'); await browser.close(); });

test('e1RM liczy się wzorem Epleya, masa ciała nie wchodzi do e1RM', async () => {
  const r = await app.page.evaluate(() => [e1rm(100, 1), e1rm(100, 10), e1rm(0, 5), e1rm(20, 10, { cv: 'bw' })]);
  assert.ok(Math.abs(r[0] - 100) < 4, 'pojedyncze powtórzenie ≈ ciężar');
  assert.ok(Math.abs(r[1] - 133.3) < 3, '100 × 10 ≈ 133 kg');
  assert.equal(r[2], 0); assert.equal(r[3], 0);
});

test('każde ćwiczenie ma poprawną drabinkę rang (5 rosnących progów + źródło)', async () => {
  const bad = await app.page.evaluate(() => Object.values(LIB).filter((e) => {
    if (e.nr) return false; // cardio i szyja: bez rang, z założenia
    const a = e.cls && CLS[e.cls];
    if (!a || a.length !== 6 || !['SL', 'ex', 'est'].includes(a[5])) return true;
    for (let i = 0; i < 5; i++) if (!(a[i] > 0) || (i && a[i] <= a[i - 1])) return true;
    return false;
  }).map((e) => e.id));
  assert.deepEqual(bad, []);
});

test('poziom partii rośnie od samych serii, ma limit tygodnia i nie daje XP za starą historię', async () => {
  const r = await app.page.evaluate(() => { const keep = [S.user, S.del]; const w = (d, n) => ({ d, t: '18:00', w: 'T', e: [{ n: LIB.bench.h, s: Array.from({ length: n }, () => [60, 8, 'n']) }] }); const run = (u) => { S.user = u; build(); return { p: A.dev.chest.p, l: A.dev.chest.l, tri: A.dev.triceps.p, xp: devAll().xp }; };
    const o = { old: run([w('2026-11-02', 10), w('2026-11-09', 10)]), cap: run([w('2026-11-02', 35)]), fresh: run([w('2026-11-02', 10), w('2027-01-05', 10)]) }; [S.user, S.del] = keep; build(); return o; });
  assert.deepEqual(r.old, { p: 20, l: 2, tri: 10, xp: 0 }); assert.equal(r.cap.p, 20); assert.equal(r.fresh.l, 2); assert.equal(r.fresh.xp, 30);
});

test('tytuły Króla: nieznana partia odpada, nazwa ekipy jest bezpieczna', async () => {
  const r = await app.page.evaluate(() => { const L = [{ part: 'klata', team: '<img src=x onerror=1>' }, { part: 'nogi', team: null }]; const h = ttHtml(L); const k = [sbS, S.set.ktt]; sbS = { id: 'u1' }; S.set.ktt = { u: 'u1', L: [...L, { part: 'zla' }] }; const mine = ttMine().length; S.set.ktt.u = 'u2'; const other = ttMine().length; [sbS, S.set.ktt] = k; return { h, mine, other, none: ttHtml([]) }; });
  assert.match(r.h, /Król Klaty/); assert.match(r.h, /Król Nóg/); assert.ok(!r.h.includes('<img src=x')); assert.equal(r.mine, 2); assert.equal(r.other, 0); assert.equal(r.none, '');
});

test('animacje: stawy nie przeskakują, kości trzymają długość, nic nie wchodzi pod podłogę, opis jest poza rysunkiem', async () => {
  const bad = await app.page.evaluate(() => {
    const out = [], P = (s) => [...s.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)" stroke="([^"]+)"/g)].filter((m) => /--ag|--am/.test(m[5])).map((m) => [+m[1], +m[2], +m[3], +m[4]]);
    // rysunki od przodu i z góry skracają kości w perspektywie, a przy zmianie strony kolejność linii się odwraca
    const persp = ['pecdeck', 'fly', 'dbpress', 'facepull', 'hipab', 'upright', 'latlunge', 'crunch', 'lyabs', 'shtaps', 'woodchop', 'landtwist', 'legraise', 'lunge', 'cardio', 'floorp', 'decpress', 'carry', 'beltsq'];
    Object.keys(ANOF).forEach((id) => { const a = ANOF[id]; let q = null;
      for (let i = 0; i < 180; i++) { const tm = i * 50, s = AN.draw(a, (1 - Math.cos(tm / 2600 * 2 * Math.PI)) / 2, tm).s; if (/NaN|undefined|<text/.test(s) || (!['legraise', 'pullup', 'musup', 'boxjump'].includes(a.p) && P(s).some((l) => Math.max(l[1], l[3]) > 138))) { out.push(id + ' w ruchu ' + tm); break; } }
      for (let i = 0; i <= 120; i++) { const d = AN.draw(a, i / 120), L = P(d.s); if (/<text|NaN|undefined/.test(d.s)) { out.push(id + ' treść'); break; }
        if (!['legraise', 'pullup', 'musup'].includes(a.p) && L.some((l) => Math.max(l[1], l[3]) > 137.5)) { out.push(id + ' podłoga'); break; }
        if (q && q.length === L.length && !persp.includes(a.p) && !['slam', 'burpee', 'snatch', 'jerk'].includes(a.p) && L.some((l, j) => Math.hypot(l[2] - q[j][2], l[3] - q[j][3]) > 16)) { out.push(id + ' skok ' + i); break; } q = L; } });
    return out; });
  assert.deepEqual(bad, []);
  const cap = await app.page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = anSvg('pulldown'); return d.querySelector('.ancap').textContent; });
  assert.match(cap, /nachwyt/);
});

test('animacje w prawdziwym czasie: bez przeskoków, całość w kadrze, każde ćwiczenie ma wskazówki', async () => {
  const bad = await app.page.evaluate(() => {
    const out = [], P = (s) => [...s.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)" stroke="([^"]+)"/g)].filter((m) => /--ag|--am/.test(m[5])).map((m) => [+m[1], +m[2], +m[3], +m[4]]);
    const H = Math.hypot, dist = (l, o) => Math.min(Math.max(H(l[0] - o[0], l[1] - o[1]), H(l[2] - o[2], l[3] - o[3])), Math.max(H(l[2] - o[0], l[3] - o[1]), H(l[0] - o[2], l[1] - o[3])));
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:160px'; box.innerHTML = '<svg viewBox="0 0 160 150" width="160" height="150"><g></g></svg>'; document.body.appendChild(box); const g = box.querySelector('g');
    Object.keys(ANOF).forEach((id) => { const a = ANOF[id]; let q = null;
      if (!(ANTIP[id] || ANTIP[a.p])) out.push(id + ' bez wskazówek');
      for (let tm = 0; tm <= 9000; tm += 20) { const s = AN.draw(a, (1 - Math.cos(tm / 2600 * 2 * Math.PI)) / 2, tm).s, L = P(s);
        // shtaps: przy zmianie ręki znika tylko krótka kreska dłoni
        if (q && id !== 'shtaps' && L.some((l) => Math.min(...q.map((o) => dist(l, o))) > 13)) { out.push(id + ' przeskok ' + tm); break; } q = L;
        if (tm % 300 === 0) { g.innerHTML = s; const c = g.getBBox(); if (c.x < -1 || c.y < -1 || c.x + c.width > 161 || c.y + c.height > 148) { out.push(id + ' poza kadrem ' + tm); break; } } } });
    Object.keys(ANTIP).forEach((k) => { if (!ANOF[k] && !AN.P[k]) out.push('martwa wskazówka ' + k); });
    box.remove(); return out; });
  assert.deepEqual(bad, []);
});

test('progi podobnych ćwiczeń trzymają kolejność u obu płci, a długie serie z masą ciała się liczą', async () => {
  const r = await app.page.evaluate(() => { const bad = [], LT = [['incline', 'bench'], ['frontsq', 'squat'], ['zerch', 'squat'], ['snat', 'cj'], ['defdl', 'dead'], ['lext1', 'legext'], ['lcurl1', 'legcurl'], ['slrdl', 'dbrdl'], ['sealr', 'row'], ['latpl', 'latmach'], ['smcg', 'smithbench'], ['musup', 'pullup'], ['dead', 'rackp']];
    [['m', CLSM], ['k', CLSW]].forEach(([p, C]) => LT.forEach(([a, b]) => [2, 3, 4].forEach((i) => { if (C[a][i] > C[b][i] * 1.02) bad.push(p + ' ' + a + '>' + b + ' ' + i); })));
    const keep = [S.user, S.body]; S.body = [{ d: '2026-11-30', kg: 80 }]; const run = (n) => { S.user = [{ d: '2026-12-01', t: '18:00', w: 'T', e: [{ n: LIB.bwsquat.h, s: [[0, n, 'n']] }] }]; build(); return A.ex[LIB.bwsquat.h].score; };
    const a = run(30), b = run(70), c = run(500), d = run(150);[S.user, S.body] = keep; build(); return { bad, a, b, c, d }; });
  assert.deepEqual(r.bad, []); assert.ok(r.b > r.a + 2, JSON.stringify(r)); assert.equal(r.c, r.d);
});

test('płeć: progi kobiece są niższe i rosnące, po zmianie wracają męskie, bez wyboru nic się nie zmienia', async () => {
  const r = await app.page.evaluate(() => { const keep = [S.set.sex, S.user, S.body, S.set.bw]; const bad = []; const m = JSON.stringify(CLS);
    S.user = [{ d: '2026-12-01', t: '18:00', w: 'T', e: [{ n: LIB.bench.h, s: [[45, 5, 'n']] }] }]; S.body = [{ d: '2026-11-30', kg: 66 }];
    const run = (x) => { S.set.sex = x; build(); return A.ex[LIB.bench.h].score; };
    const none = run(''), k = run('k');
    Object.entries(CLS).forEach(([c, a]) => { for (let i = 0; i < 5; i++) if (!(a[i] > 0) || (i && a[i] <= a[i - 1]) || a[i] > CLSM[c][i] + .11) { bad.push(c); break; } });
    const man = run('m'), same = JSON.stringify(CLS) === m; [S.set.sex, S.user, S.body, S.set.bw] = keep; build(); return { none, k, man, same, bad }; });
  assert.deepEqual(r.bad, []); assert.equal(r.none, r.man); assert.ok(r.same); assert.ok(r.k > 4.5 && r.k < 5.6, 'przeciętna kobieta ma środek skali: ' + r.k); assert.ok(r.none < r.k - 1.5);
});

test('każda wersja na talerze ma parę na stosie, animację i wspólną rangę', async () => {
  const r = await app.page.evaluate(() => ({ n: PLV.length, bad: PLV.filter(([id, , , b]) => !LIB[id] || !LIB[b] || LIB[id].eq !== 'plate' || !ANOF[id] || !twinOf(id).includes(b) || LIB[id].pr[0] !== LIB[b].pr[0]).map((x) => x[0]), hint: cvOf(LIB.latpl)[0], lat: CLS[LIB.latpl.cls][4] * 80, found: exSearch(Object.values(LIB), 'wznosy bokiem', '', '').map((e) => e.id) }));
  assert.deepEqual(r.bad, []); assert.ok(r.n >= 14); assert.equal(r.hint, 'Maszyna na talerze');
  assert.ok(Math.abs(r.lat - 57.3) < 1); assert.ok(r.found.includes('latpl'));
});

test('progi drabinki dają kolejne rangi, a wynik rośnie razem z ciężarem', async () => {
  const r = await app.page.evaluate(() => {
    const a = CLS.bench, at = a.slice(0, 5).map((x) => score('bench', x));
    let mono = true, prev = -1;
    for (let x = 0.1; x < 3; x += 0.05) { const s = score('bench', x); if (s < prev) mono = false; prev = s; }
    return { at, mono, top: score('bench', 9), zero: score('bench', 0), tiers: [tierOf(0).n, tierOf(4.5).n, tierOf(9.99).n, tierOf(10).n] };
  });
  assert.deepEqual(r.at.map((x) => Math.round(x)), [1, 3, 5, 7, 9]);
  assert.ok(r.mono); assert.equal(r.top, 10); assert.equal(r.zero, 0);
  assert.deepEqual(r.tiers, ['Żelazo', 'Platyna', 'Legenda', 'Legenda']);
});

test('przelicznik masy ciała trafia w tabele: 60, 80 i 100 kg u mężczyzn, 50 i 80 kg u kobiet (środek i elita, do 10%)', async () => {
  const r = await app.page.evaluate(() => { const keep = [S.set.sex, S.user, S.body], bad = [];
    const T = { m: { bench: { 60: [72, 119], 80: [98, 151], 100: [120, 179] }, squat: { 60: [98, 162], 80: [132, 206], 100: [163, 244] }, dead: { 60: [117, 191], 80: [155, 239], 100: [188, 279] }, pulldown: { 60: [69, 113], 80: [85, 133], 100: [98, 150] }, legpress: { 60: [173, 319], 80: [230, 395], 100: [280, 460] } },
      k: { bench: { 50: [40, 79], 65: [50, 92], 80: [59, 104] }, squat: { 50: [63, 116], 65: [76, 134], 80: [88, 149] }, dead: { 50: [76, 136], 65: [90, 155], 80: [102, 170] }, pulldown: { 50: [42, 72], 65: [47, 79], 80: [52, 85] } } };
    ['m', 'k'].forEach((x) => { S.set.sex = x; build(); Object.entries(T[x]).forEach(([c, W]) => Object.entries(W).forEach(([bw, v]) => { const t = TH(c, +bw), kg = (i) => t[i] * bw / Math.pow(bw / 80, .33); [2, 4].forEach((i, j) => { if (Math.abs(kg(i) / v[j] - 1) > .1) bad.push([x, c, bw, i, Math.round(kg(i)), v[j]].join(' ')); }); })); });
    [S.set.sex, S.user, S.body] = keep; build(); return bad; });
  assert.deepEqual(r, []);
});

test('zmiana progów nie odbiera XP ani poziomu za zdobyte odznaki rang', async () => {
  const r = await app.page.evaluate(() => { const keep = S.set.bd2; S.set.bd2 = undefined; build(); const a = cats().find((c) => c.id === 'rk').val, x = A.xp; S.set.bd2 = [0, 1, 2, 3, 4, 5].map((k) => 'rk.' + k); build(); const b = cats().find((c) => c.id === 'rk').val, y = A.xp; S.set.bd2 = keep; build(); return { a, b, x, y }; });
  assert.equal(r.b, Math.max(6, r.a)); assert.ok(r.y >= r.x);
});

/* ranga partii jako XP */
const musScore = (page, m) => page.evaluate((m) => A.mus[m].score, m);
const exScore = (page, id) => page.evaluate((id) => Object.values(A.ex).find((x) => x.e && x.e.id === id).score, id);

test('jedno ćwiczenie: partia o rangę niżej niż ćwiczenie', async () => {
  const { page } = app;
  await seed(page, [await workout(page, '2026-11-01', [['legcurl', [[60, 8]]]])]);
  const ex = await exScore(page, 'legcurl'), m = await musScore(page, 'hams');
  assert.ok(Math.abs(m - (ex - 1)) < 0.01, `partia ${m}, ćwiczenie ${ex}`);
});

test('różnorodność nigdy nie obniża rangi partii, a różne ruchy ją podnoszą', async () => {
  const { page } = app;
  await seed(page, [await workout(page, '2026-11-01', [['bench', [[100, 5]]]])]);
  const one = await musScore(page, 'chest');
  await seed(page, [await workout(page, '2026-11-01', [['bench', [[100, 5]]], ['dbfly', [[10, 10]]]])]);
  const weakAdded = await musScore(page, 'chest');
  await seed(page, [await workout(page, '2026-11-01', [['bench', [[100, 5]]], ['dbbench', [[80, 6]]], ['pecdeck', [[100, 8]]], ['chestdip', [[20, 8]]]])]);
  const four = await musScore(page, 'chest');
  assert.ok(weakAdded >= one, `słabe ćwiczenie obniżyło rangę: ${one} → ${weakAdded}`);
  assert.ok(four > one + 0.4, `4 różne ruchy powinny wyraźnie podnieść rangę: ${one} → ${four}`);
});

test('premia za różnorodność ma sufit', async () => {
  const r = await app.page.evaluate(() => { const f = (n) => Math.log2(Array.from({ length: n }, (_, i) => Math.pow(2, 4) * Math.pow(0.775, i)).reduce((a, b) => a + b, 0) / 2) - 4; return [f(1), f(4), f(10), f(40)]; });
  assert.ok(Math.abs(r[0] + 1) < 0.01); assert.ok(r[1] > 0.4 && r[1] < 0.6); assert.ok(r[2] > 0.9 && r[2] < 1.1); assert.ok(r[3] < 1.2);
});

test('warianty tego samego ruchu liczą się raz', async () => {
  const { page } = app;
  await seed(page, [await workout(page, '2026-11-01', [['pulldown', [[70, 8]]]])]);
  const one = await musScore(page, 'lats');
  await seed(page, [await workout(page, '2026-11-01', [['pulldown', [[70, 8]]], ['pulldownwg', [[70, 8]]], ['pulldowncg', [[70, 8]]]])]);
  assert.ok(Math.abs((await musScore(page, 'lats')) - one) < 0.01);
});

test('ranga całej postaci: nietrenowane główne partie liczą się jako 0', async () => {
  const { page } = app;
  await seed(page, [await workout(page, '2026-11-01', [['bench', [[120, 5]]]])]);
  const r = await page.evaluate(() => ({ tot: A.total, chest: A.mus.chest.score }));
  assert.ok(r.tot < r.chest / 5, `sama klatka nie może dawać wysokiej rangi: ${r.tot}`);
});

test('ćwiczenia na czas i maszyny z asystą mają rangi', async () => {
  const { page } = app;
  await seed(page, [{ d: '2026-11-01', t: '18:00', w: 'T', e: await page.evaluate(() => [
    { n: LIB.plank.h, s: [[0, 110, 'n']] }, { n: LIB.assistpu.h, s: [[20, 8, 'n']] }, { n: LIB.assistpu.h, s: [[60, 8, 'n']] }]) }]);
  const r = await page.evaluate(() => {
    const g = (id) => Object.values(A.ex).find((x) => x.e && x.e.id === id);
    return { plank: g('plank').score, assist: g('assistpu').score };
  });
  assert.ok(Math.abs(r.plank - 5) < 0.01, 'deska 110 s = próg średniozaawansowany');
  assert.ok(r.assist > 0, 'asysta 20 kg przy 80 kg masy ciała ma rangę');
});

test('statystyki dla znajomych mają kształt akceptowany przez bazę', async () => {
  const { page } = app;
  await seed(page, [await workout(page, '2026-11-01', [['bench', [[100, 5]]], ['squat', [[140, 5]]], ['plank', [[0, 90]]]])]);
  const st = await page.evaluate(() => frStats());
  assert.deepEqual(Object.keys(st).sort(), ['ex', 'lvl', 'mus', 'nr', 't', 'v', 'wk']);
  for (const [k, v] of Object.entries(st.ex)) {
    assert.match(k, /^[a-z][a-z0-9_]{0,39}$/);
    assert.deepEqual(Object.keys(v).sort(), ['e1', 'r', 's']);
    assert.ok(v.s >= 0 && v.s <= 10 && v.e1 >= 0 && v.e1 <= 600);
  }
  assert.ok(st.t >= 0 && st.t <= 10 && st.wk >= 0 && st.wk <= 14);
});

test('import CSV z Hevy dodaje treningi i nie dubluje przy ponownym imporcie', async () => {
  const { page } = app;
  await seed(page, []);
  const csv = ['"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
    '"Push","3 Nov 2026, 18:00","3 Nov 2026, 19:00","","Bench Press (Barbell)","","","0","normal","80","8","","",""',
    '"Push","3 Nov 2026, 18:00","3 Nov 2026, 19:00","","Bench Press (Barbell)","","","1","normal","80","7","","",""',
    '"Pull","5 Nov 2026, 18:00","5 Nov 2026, 19:00","","Lat Pulldown (Cable)","","","0","normal","60","10","","",""'].join('\n');
  const n1 = await page.evaluate((c) => { const n = importCSV(c); build(); return n; }, csv);
  const n2 = await page.evaluate((c) => { const n = importCSV(c); build(); return n; }, csv);
  assert.equal(n1, 2); assert.equal(n2, 0);
  assert.equal(await page.evaluate(() => ALL.length), 2);
});

test('edycja zapisanego treningu zmienia serie i da się ją cofnąć', async () => {
  const { page } = app;
  await seed(page, [await workout(page, '2026-11-02', [['bench', [[80, 8], [80, 8]]]])]);
  await page.evaluate(() => editWorkout(wkey(ALL[0])));
  await page.fill('[data-ewv="0.0.0"]', '85');
  await page.click('[data-ew="dels"][data-i="0.1"]');
  await page.click('[data-ew="save"]');
  assert.deepEqual(await page.evaluate(() => ALL[0].e[0].s.map((s) => s[0])), [85]);
  await page.evaluate(() => undoFn());
  assert.deepEqual(await page.evaluate(() => ALL[0].e[0].s.map((s) => s[0])), [80, 80]);
});

test('wyszukiwanie po synonimach i slangu', async () => {
  const r = await app.page.evaluate(() => Object.fromEntries(['motylek', 'klata', 'rdl', 'allahy', 'bułgary', 'ohp', 'face pull', 'łydki'].map((q) => [q, exSearch(Object.values(LIB), q, '', '').map((e) => e.id)])));
  assert.ok(r.motylek.includes('butterfly')); assert.ok(r.klata.includes('bench')); assert.ok(r.rdl.includes('rdl'));
  assert.ok(r.allahy.includes('cablecrunch')); assert.ok(r['bułgary'].includes('splitsq')); assert.ok(r.ohp.includes('ohpbb'));
  assert.ok(r['face pull'].includes('facepull')); assert.ok(r['łydki'].includes('calfst'));
});

test('nazwy z Hevy trafiają do właściwych ćwiczeń', async () => {
  const r = await app.page.evaluate(() => ['Hack Squat', 'Chest Fly (Machine)', 'Sumo Deadlift', 'Bulgarian Split Squat', 'Triceps Pressdown', 'Hip Thrust (Machine)', 'Rear Kick (Machine)', 'Sumo Squat (Kettlebell)'].map((n) => (BYH[n] || BYH[ALIAS[n]] || {}).id));
  assert.deepEqual(r, ['hack', 'butterfly', 'sumodl', 'splitsq', 'pushdown', 'hipthrustm', 'glutekickm', 'sumosqdb']);
});

test('cardio: czas w minutach, bez rangi i bez wpływu na partie', async () => {
  const r = await app.page.evaluate(() => { const e = LIB.treadmill; return { u: e.u, cls: e.cls, nr: e.nr, txt: setTxt(e, [0, 30]), n: Object.values(LIB).filter((x) => x.nr).length }; });
  assert.equal(r.u, 'min'); assert.equal(r.cls, null); assert.equal(r.txt, '30 min');
  assert.equal(r.n, 16, 'bez rang są tylko cardio, szyja, rotatory, piszczele i zginacze biodra');
});
