// Keyboard-only walk: the app re-renders the whole screen on every action, so this checks that focus is kept.
// Usage: serve the repo root (e.g. python3 -m http.server 8765), then
//   node tests/run-keyboard.js [http://localhost:8765/] [screenshot-dir]
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8765/';
const shots = process.argv[3] || '';
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  for (const lang of ['ko', 'en', 'fr']) {
    const ctx = await browser.newContext({ locale: lang, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); // the service worker is tested in run-pwa.js
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => { if (!/oapi\.map\.naver\.com/.test(e.stack || '')) problems.push(`[${lang}] ${e.message}`); });
    const step = async (name, fn) => { try { await fn(); } catch (e) { problems.push(`[${lang}] ${name}: ${e.message.split('\n')[0]}`); } };
    const active = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.id ? '#' + a.id : [...a.attributes].filter(x => x.name.startsWith('data-')).map(x => `[${x.name}="${x.value}"]`)[0] || a.tagName) : null; });
    // press Tab until the element matching sel has focus, then press Enter
    const tabTo = async (sel, max = 80) => {
      for (let i = 0; i < max; i++) {
        if (await page.evaluate(s => document.activeElement && document.activeElement.matches(s), sel)) { await page.keyboard.press('Enter'); return; }
        await page.keyboard.press('Tab');
      }
      throw new Error('could not reach ' + sel + ' with Tab (focus on ' + (await active()) + ')');
    };
    const expectFocus = async (want, why) => { const a = await active(); if (a !== want) throw new Error(`${why}: focus on ${a}, expected ${want}`); };
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await step('onboarding by keyboard', async () => {
      await page.waitForSelector('.splash');
      await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
      await page.waitForSelector(`[data-olang="${lang}"]`);
      await tabTo(`[data-olang="${lang}"]`);
      await expectFocus(`[data-olang="${lang}"]`, 'language pick keeps focus');
      for (let i = 0; i < 6 && !(await page.$('[data-perm]')); i++) await tabTo('[data-onb]');
      await tabTo('[data-perm="loc:off"]');
      await tabTo('[data-perm="noti:off"]');
      await page.waitForSelector('[data-tab="home"].on');
    });
    await step('language switch keeps focus', async () => {
      const other = lang === 'en' ? 'fr' : 'en';
      await page.click('[data-act="er"]'); await page.waitForSelector('#vt');
      await tabTo(`[data-lang="${other}"]`);
      await expectFocus(`[data-lang="${other}"]`, 'after switching language');
      await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); // back to own language button area
      await tabTo(`[data-lang="${lang}"]`);
      await expectFocus(`[data-lang="${lang}"]`, 'after switching back');
      await tabTo('[data-act="back"]');
      await page.waitForSelector('[data-tab="home"].on');
    });
    await step('new screen focuses its title', async () => {
      await page.focus('[data-near]'); await page.keyboard.press('Enter');
      await page.waitForSelector('[data-open]', { timeout: 15000 });
      await expectFocus('#vt', 'department list');
      await tabTo('[data-open]');
      await page.waitForSelector('.hos');
      await expectFocus('#vt', 'hospital detail');
    });
    await step('save button keeps focus and state', async () => {
      await tabTo('.hos [data-fav]');
      const st = await page.$eval('.hos [data-fav]', b => [b.getAttribute('aria-pressed'), b.getAttribute('aria-label')]);
      if (st[0] !== 'true' || !st[1] || st[1].includes('♥')) throw new Error('save button state/label: ' + st);
      const a = await active(); if (!/^\[data-fav=/.test(a)) throw new Error('focus after save: ' + a);
      await page.keyboard.press('Enter'); // unsave
      if (shots) await page.screenshot({ path: `${shots}/${lang}-kbd-focus.png` });
    });
    await step('consultation by keyboard', async () => {
      await page.click('[data-tab="consult"]');
      await page.focus('#sym'); await page.keyboard.type(lang === 'ko' ? '목이 아파요' : lang === 'fr' ? 'J’ai mal à la gorge' : 'I have a sore throat');
      await tabTo('[data-act="start"]');
      await page.waitForSelector('#chatin');
      for (let i = 0; i < 12 && !(await page.$('[data-dept]')); i++) {
        const sel = (await page.$('[data-ans="no"]')) ? '[data-ans="no"]' : '[data-ans]';
        if (!(await page.$(sel))) break;
        await page.focus(sel); await page.keyboard.press('Enter');
      }
      await page.waitForSelector('[data-dept]', { timeout: 5000 });
    });
    await step('focus outline visible', async () => {
      await page.click('[data-tab="home"]');
      await page.keyboard.press('Tab');
      const o = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle + ' ' + s.outlineWidth; });
      if (!/solid 3px/.test(o)) throw new Error('no focus outline: ' + o);
    });
    await ctx.close();
  }
  await browser.close();
  if (problems.length) { console.log('FAIL\n' + problems.join('\n')); process.exit(1); }
  console.log('PASS: keyboard walk in KO/EN/FR, focus kept across re-renders');
})();
