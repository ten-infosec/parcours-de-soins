// Walks through the main screens in KO, EN and FR and fails on any page error.
// Usage: serve the repo root (e.g. python3 -m http.server 8765), then
//   node tests/run-e2e.js [http://localhost:8765/] [screenshot-dir]
// Errors thrown only inside NAVER's map script (it rejects localhost auth) are ignored.
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8765/';
const shots = process.argv[3] || '';
const SENT = {
  ko: { ok: '어제부터 열이 나고 기침을 해요', mind: '요즘 죽고 싶다는 생각이 들어요', chest: '가슴이 쥐어짜듯 아파요' },
  en: { ok: 'I have a sore throat and it hurts to swallow', mind: 'I want to kill myself', chest: 'I have chest pain' },
  fr: { ok: 'Je tousse beaucoup et je crache', mind: 'J’ai envie de mourir', chest: 'J’ai une douleur thoracique' }
};
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  for (const lang of ['ko', 'en', 'fr']) {
    const ctx = await browser.newContext({ locale: lang, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); // the service worker is tested in run-pwa.js
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => { if (!/oapi\.map\.naver\.com/.test(e.stack || '')) problems.push(`[${lang}] ${e.message}`); });
    const step = async (name, fn) => { if (process.env.VERBOSE) console.log(lang, name); try { await fn(); } catch (e) { problems.push(`[${lang}] ${name}: ${e.message.split('\n')[0]}`); } };
    const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${lang}-${name}.png` }); };
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await step('onboarding', async () => {
      if (await page.$('.splash')) await page.click('.splash', { timeout: 1500 }).catch(() => {}); // the splash auto-advances after 2.2 s, so it may be gone already
      await page.click(`[data-olang="${lang}"]`);
      for (let i = 0; i < 6 && !(await page.$('[data-perm]')); i++) await page.click('[data-onb]');
      await page.click('[data-perm="loc:off"]');
      await page.click('[data-perm="noti:off"]');
      await page.waitForSelector('[data-tab="home"].on');
      await shot('home');
    });
    await step('department list + hospital', async () => {
      await page.click('[data-near]');
      await page.waitForSelector('[data-open]', { timeout: 15000 });
      await page.click('[data-open]');
      await page.waitForSelector('[data-act="back"]');
      const rom = await page.$$eval('h1 .rom', e => e.map(x => x.textContent));
      if (lang === 'ko' ? rom.length : !(rom.length && /^[A-Z0-9(]/.test(rom[0]))) throw new Error('romanized name: ' + JSON.stringify(rom));
      await shot('hospital');
      await page.click('[data-act="back"]');
    });
    const consult = async (text) => {
      await page.click('[data-tab="consult"]');
      await page.fill('#sym', text);
      await page.click('[data-act="start"]');
    };
    await step('consultation', async () => {
      await consult(SENT[lang].ok);
      // render() replaces #app, so answer through locators (resolved at click time) instead of element handles
      for (let i = 0; i < 12 && !(await page.$('[data-dept]')); i++) {
        const sel = (await page.$('[data-ans="no"]')) ? '[data-ans="no"]' : '[data-ans]';
        if (!(await page.$(sel))) break;
        await page.locator(sel).first().click({ timeout: 3000 }).catch(() => page.waitForTimeout(300));
      }
      await page.waitForSelector('[data-dept]', { timeout: 5000 });
      await shot('result');
    });
    await step('red flag: chest', async () => {
      await consult(SENT[lang].chest);
      await page.waitForSelector('a[href="tel:119"]');
      if (await page.$('a[href="tel:109"]')) throw new Error('109 card shown for chest pain');
    });
    await step('red flag: self-harm', async () => {
      await consult(SENT[lang].mind);
      await page.waitForSelector('a[href="tel:109"]');
      await shot('emergency-mind');
    });
    await step('emergency screen', async () => {
      await page.click('[data-tab="home"]');
      await page.click('[data-act="er"]');
      await page.waitForSelector('a[href="tel:119"]');
      if (await page.$('a[href="tel:109"]')) throw new Error('109 card shown without a flag');
      await page.waitForSelector('.ercard [data-nroute]');
      const n = await page.$$eval('.ercard', e => e.length);
      if (n < 1) throw new Error('no emergency rooms listed');
      await shot('emergency');
      await page.click('.ercard [data-open]');
      await page.waitForSelector('[data-act="back"]');
      await page.click('[data-act="back"]');
      await page.waitForSelector('.ercard');
    });
    await step('My visits', async () => { await page.click('[data-tab="mine"]'); await page.waitForSelector('[data-tab="mine"].on'); });
    await step('More', async () => { await page.click('[data-tab="more"]'); await page.waitForSelector('[data-tab="more"].on'); await shot('more'); });
    await step('saved data survives reload', async () => {
      // save a clinic and check in from its detail screen, then reload with district files blocked
      await page.click('[data-tab="home"]');
      await page.click('[data-near]');
      await page.waitForSelector('[data-open]', { timeout: 15000 });
      await page.click('[data-open]');
      await page.waitForSelector('[data-fav]');
      await page.click('[data-fav]');
      const qb = await page.$('[data-quickbook]');
      if (qb) { await qb.click(); await page.click('[data-act="confirm"]:not([disabled])'); }
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pds.v1') || 'null'));
      if (!saved || saved.fav.length !== 1 || saved.history.length < 1) throw new Error('nothing saved: ' + JSON.stringify(saved && { fav: saved.fav, h: saved.history.length }));
      if (qb && !saved.tk) throw new Error('check-in not saved');
      await page.route(/data\/seoul\/\d+\.js/, r => r.abort());
      await page.reload({ waitUntil: 'domcontentloaded' });
      if (await page.$('.splash')) await page.click('.splash');
      await page.click(`[data-olang="${lang}"]`);
      for (let i = 0; i < 6 && !(await page.$('[data-perm]')); i++) await page.click('[data-onb]');
      await page.click('[data-perm="loc:off"]');
      await page.click('[data-perm="noti:off"]');
      await page.click('[data-tab="mine"]');
      await page.waitForSelector('.hrow [data-fav]');
      if (qb) await page.waitForSelector('.tk .no');
      const cards = await page.$$eval('.body .card', e => e.length);
      if (cards < 1) throw new Error('history not restored');
      await shot('mine-restored');
      await page.click('.hrow [data-open]');
      await page.waitForSelector('[data-act="back"]');
      await page.click('[data-act="back"]');
      await page.unroute(/data\/seoul\/\d+\.js/);
      await page.click('[data-tab="more"]');
      await page.click('[data-act="clearask"]');
      await shot('more-clear');
      await page.click('[data-act="clearyes"]');
      const after = await page.evaluate(() => localStorage.getItem('pds.v1'));
      const st = after && JSON.parse(after);
      if (st && (st.fav.length || st.history.length || st.tk)) throw new Error('clear did not remove data');
    });
    await page.waitForTimeout(500);
    await ctx.close();
  }
  await browser.close();
  if (problems.length) { console.log('FAIL\n' + problems.join('\n')); process.exit(1); }
  console.log('PASS: all screens in KO/EN/FR, no page errors');
})();
