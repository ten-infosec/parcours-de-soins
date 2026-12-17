// Dentistry (치과) and Korean medicine (한의원) in KO/EN/FR.
// Checks: both appear on the home department grid; each list shows only that kind of place
// near Sinchon; a dental clinic opens in the detail screen with its type label; the "All" list
// and home "nearby" do not mix them in; searching "치과"/"dentist" picks the department; a
// toothache consultation ends with Dentistry first and real dental clinics. Fails on page errors.
// Usage: serve the repo root (python3 -m http.server 8765), then
//   node tests/run-dent-kmed.js [http://localhost:8765/] [screenshot-dir]
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8765/';
const shots = process.argv[3] || '';
const ALT = ['치과의원', '치과병원', '한의원', '한방병원'];
const TOOTH = { ko: '어제부터 어금니가 욱신거리고 잇몸이 부었어요', en: 'I have a toothache and my gum is swollen', fr: 'J’ai mal aux dents et la gencive gonflée' };
const SEARCH = { ko: '치과', en: 'dentist', fr: 'dentiste' };
const TYPE = { ko: '치과', en: 'Dental', fr: 'dentaire' };
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  for (const lang of ['ko', 'en', 'fr']) {
    const ctx = await browser.newContext({ locale: lang, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => { if (!/oapi\.map\.naver\.com/.test(e.stack || '')) problems.push(`[${lang}] ${e.message}`); });
    const step = async (name, fn) => { try { await fn(); } catch (e) { problems.push(`[${lang}] ${name}: ${e.message.split('\n')[0]}`); } };
    const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${lang}-${name}.png`, fullPage: false }); };
    // types of the clinics currently listed (ids from the rows → records in the loaded data)
    const listedTypes = () => page.evaluate(() => [...document.querySelectorAll('[data-open]')].map(b => b.dataset.open));
    const typesOf = ids => page.evaluate(ids => { const m = {}; Object.values(window.__dk || {}).forEach(a => a.forEach(h => m[h.id] = h.t)); return ids.map(i => m[i]); }, ids);
    await page.addInitScript(() => { // keep a copy of the district records the app loads, for checking types
      let real; window.__dk = {};
      Object.defineProperty(window, '__gu', { configurable: true, get: () => real && ((gu, d) => { window.__dk[gu] = d.h; return real(gu, d); }), set: f => { real = f; } });
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await step('onboarding', async () => {
      if (await page.$('.splash')) await page.click('.splash', { timeout: 1500 }).catch(() => {});
      await page.click(`[data-olang="${lang}"]`);
      for (let i = 0; i < 6 && !(await page.$('[data-perm]')); i++) await page.click('[data-onb]');
      await page.click('[data-perm="loc:off"]');
      await page.click('[data-perm="noti:off"]');
      await page.waitForSelector('[data-tab="home"].on');
      await page.waitForSelector('.hrow [data-open], [data-open]', { timeout: 15000 });
    });
    await step('home grid + nearby has no dental/KM', async () => {
      for (const k of ['dent', 'kmed']) if (!(await page.$(`.dgrid [data-near="${k}"] img[src="img/${k}.png"]`))) throw new Error('grid button missing: ' + k);
      const t = await typesOf(await listedTypes());
      if (t.some(x => ALT.includes(x))) throw new Error('home nearby shows ' + t.join(','));
      await shot('dk-home');
    });
    for (const [k, want] of [['dent', ['치과의원', '치과병원']], ['kmed', ['한의원', '한방병원']]]) {
      await step(`${k} list`, async () => {
        await page.click(`.dgrid [data-near="${k}"]`);
        await page.waitForSelector('[data-open]', { timeout: 15000 });
        const t = await typesOf(await listedTypes());
        if (!t.length || t.filter(x => want.includes(x)).length < Math.min(5, t.length)) throw new Error('list types ' + t.slice(0, 8).join(','));
        if (await page.$(`.chips [data-near="${k}"].on`) === null) throw new Error('chip not selected');
        await shot(`dk-${k}-list`);
        if (k === 'dent') {
          const first = (await listedTypes())[t.findIndex(x => x === '치과의원')];
          await page.click(`[data-open="${first}"]`);
          await page.waitForSelector('h1');
          const body = await page.textContent('#app');
          if (!body.includes(TYPE[lang])) throw new Error('detail has no dental type label');
          await shot('dk-dent-detail');
          await page.click('[data-act="back"]');
        }
        await page.click('.chips [data-near="all"]');
        const all = await typesOf(await listedTypes());
        if (all.some(x => ALT.includes(x))) throw new Error('"All" list shows ' + all.filter(x => ALT.includes(x)).join(','));
        await page.click('[data-act="back"]');
        await page.waitForSelector('[data-tab="home"].on');
      });
    }
    await step('search picks dentistry', async () => {
      await page.fill('#q', SEARCH[lang]);
      await page.press('#q', 'Enter');
      await page.waitForSelector('.chips [data-near="dent"].on');
      await page.click('[data-act="back"]');
      await page.waitForSelector('[data-tab="home"].on');
    });
    await step('toothache consultation', async () => {
      await page.click('[data-tab="consult"]');
      await page.fill('#sym', TOOTH[lang]);
      await page.click('[data-act="start"]');
      for (let i = 0; i < 12 && !(await page.$('[data-dept]')); i++) {
        const sel = (await page.$('[data-ans="no"]')) ? '[data-ans="no"]' : '[data-ans]';
        if (!(await page.$(sel))) break;
        await page.locator(sel).first().click({ timeout: 3000 }).catch(() => page.waitForTimeout(300));
      }
      await page.waitForSelector('[data-dept]', { timeout: 5000 });
      const first = await page.getAttribute('[data-dept]', 'data-dept');
      if (first !== 'dent') throw new Error('top department ' + first);
      await page.waitForSelector('.hcard [data-open]', { timeout: 15000 });
      const t = await typesOf(await page.$$eval('.hcard [data-open]', b => b.map(x => x.dataset.open)));
      if (!t.length || !t.every(x => ['치과의원', '치과병원', '병원', '종합병원', '상급종합'].includes(x)) || !t.some(x => x.startsWith('치과'))) throw new Error('result types ' + t.join(','));
      await shot('dk-result');
    });
    await ctx.close();
  }
  await browser.close();
  if (problems.length) { console.error('FAIL\n' + problems.join('\n')); process.exit(1); }
  console.log('PASS: dentistry and Korean medicine in KO/EN/FR');
})();
