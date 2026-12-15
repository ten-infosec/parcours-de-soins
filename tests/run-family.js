// Family profiles: add a child and an adult profile in More, pick the child on the consultation screen,
// check the age question is skipped and Pediatrics comes first, check the profile survives a reload,
// and that deleting it works. Runs in KO, EN and FR and fails on any page error.
// Usage: serve the repo root (e.g. python3 -m http.server 8765), then
//   node tests/run-family.js [http://localhost:8765/] [screenshot-dir]
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8765/';
const shots = process.argv[3] || '';
const SENT = { ko: '어제부터 열이 나고 기침을 해요', en: 'I have a fever and a cough since yesterday', fr: 'J’ai de la fièvre et je tousse depuis hier' };
const NAME = { ko: '첫째', en: 'Leo', fr: 'Léo' };
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  for (const lang of ['ko', 'en', 'fr']) {
    const ctx = await browser.newContext({ locale: lang, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => { if (!/oapi\.map\.naver\.com/.test(e.stack || '')) problems.push(`[${lang}] ${e.message}`); });
    const step = async (name, fn) => { try { await fn(); } catch (e) { problems.push(`[${lang}] ${name}: ${e.message.split('\n')[0]}`); } };
    const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/fam-${lang}-${name}.png`, fullPage: false }); };
    const onboard = async () => {
      if (await page.$('.splash')) await page.click('.splash');
      await page.click(`[data-olang="${lang}"]`);
      for (let i = 0; i < 6 && !(await page.$('[data-perm]')); i++) await page.click('[data-onb]');
      await page.click('[data-perm="loc:off"]');
      await page.click('[data-perm="noti:off"]');
      await page.waitForSelector('[data-tab="home"].on');
    };
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await step('onboarding', onboard);
    await step('add profiles in More', async () => {
      await page.click('[data-tab="more"]');
      await page.click('#famcard [data-act="fam"]');
      await page.waitForSelector('#famname');
      if (!(await page.$eval('[data-act="famsave"]', b => b.disabled))) throw new Error('save enabled before input');
      await page.fill('#famname', NAME[lang]);
      await page.click('[data-famage="kid"]');
      await page.click('[data-act="famsave"]');
      await page.waitForSelector('[data-famdel]');
      await page.fill('#famname', '<b>x</b>');
      await page.click('[data-famage="adult"]');
      await page.focus('#famname');
      await page.keyboard.press('Enter');
      const n = await page.$$eval('[data-famdel]', e => e.length);
      if (n !== 2) throw new Error('expected 2 profiles, got ' + n);
      if (await page.$('.body b b')) throw new Error('nickname not escaped');
      await shot('manage');
    });
    await step('consultation with child profile', async () => {
      await page.click('[data-tab="consult"]');
      const ids = await page.$$eval('[data-who]', e => e.map(x => x.dataset.who));
      if (ids.length !== 3) throw new Error('who chips: ' + ids.length);
      await page.click(`[data-who="${ids[1]}"]`);
      if ((await page.getAttribute(`[data-who="${ids[1]}"]`, 'aria-pressed')) !== 'true') throw new Error('not pressed');
      await page.fill('#sym', SENT[lang]);
      await page.click('[data-act="start"]');
      await page.waitForSelector('[data-ans]');
      const chat = await page.textContent('#chatbody');
      if (!chat.includes(NAME[lang])) throw new Error('profile note missing in chat');
      for (let i = 0; i < 10 && (await page.$('[data-ans]')); i++) {
        const opts = await page.$$eval('[data-ans]', e => e.map(x => x.dataset.ans));
        if (opts.includes('kid')) throw new Error('age question was asked');
        await page.click(opts.includes('no') ? '[data-ans="no"]' : '[data-ans]');
      }
      await page.waitForSelector('[data-lv]', { timeout: 8000 }).catch(() => {});
      const txt = await page.textContent('#app');
      const ped = { ko: '소아청소년과', en: 'Pediatrics', fr: 'Pédiatrie' }[lang];
      if (!txt.includes(ped)) throw new Error('pediatrics not shown in result');
      await shot('result');
      await page.click('[data-tab="mine"]');
      if (!(await page.textContent('#app')).includes(NAME[lang])) throw new Error('history without profile name');
    });
    await step('consultation without profile asks age', async () => {
      await page.click('[data-tab="consult"]');
      await page.click('[data-who=""]');
      await page.fill('#sym', SENT[lang]);
      await page.click('[data-act="start"]');
      let asked = false;
      for (let i = 0; i < 10 && (await page.$('[data-ans]')); i++) {
        const opts = await page.$$eval('[data-ans]', e => e.map(x => x.dataset.ans));
        if (opts.includes('kid')) asked = true;
        await page.click(opts.includes('no') ? '[data-ans="no"]' : '[data-ans]');
      }
      if (!asked) throw new Error('age question not asked');
    });
    await step('reload keeps profiles, delete works', async () => {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await onboard();
      await page.click('[data-tab="consult"]');
      const n = await page.$$eval('[data-who]', e => e.length);
      if (n !== 3) throw new Error('profiles after reload: ' + n);
      await shot('start');
      await page.click('[data-tab="more"]');
      await page.click('#famcard [data-act="fam"]');
      await page.click('[data-famdel]');
      if ((await page.$$eval('[data-famdel]', e => e.length)) !== 1) throw new Error('delete failed');
      await page.click('[data-act="back"]');
      await page.click('[data-act="clearask"]');
      await page.click('[data-act="clearyes"]');
      const left = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('pds.v1') || '{}').prof || []; } catch (e) { return 'err'; } });
      if (Array.isArray(left) ? left.length : left) throw new Error('profiles not cleared: ' + JSON.stringify(left));
    });
    await ctx.close();
  }
  await browser.close();
  if (problems.length) { console.error('FAIL\n' + problems.join('\n')); process.exit(1); }
  console.log('family profiles: OK (ko, en, fr)');
})();
