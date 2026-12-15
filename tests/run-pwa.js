// Checks the PWA parts: manifest, icons, service worker, offline reload and the
// "Add to home screen" card in More (KO/EN/FR). Fails on any page error.
// Usage: serve the repo root (e.g. python3 -m http.server 8765), then
//   node tests/run-pwa.js [http://localhost:8765/] [screenshot-dir]
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8765/';
const shots = process.argv[3] || '';
const TITLE = { ko: '홈 화면에 추가', en: 'Add to home screen', fr: 'Ajouter à l’écran d’accueil' };
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  const fail = m => problems.push(m);
  // 1. Manifest and icons
  {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const href = await page.$eval('link[rel="manifest"]', l => l.href);
    const theme = await page.$eval('meta[name="theme-color"]', m => m.content);
    if (theme.toUpperCase() !== '#000091') fail('theme-color is ' + theme);
    const r = await page.request.get(href);
    if (!r.ok()) fail('manifest not served');
    const m = await r.json();
    for (const k of ['name', 'short_name', 'start_url', 'display', 'icons']) if (!m[k]) fail('manifest missing ' + k);
    if (m.display !== 'standalone') fail('display is not standalone');
    const sizes = m.icons.map(i => i.sizes);
    if (!sizes.includes('192x192') || !sizes.includes('512x512')) fail('manifest needs 192 and 512 icons');
    if (!m.icons.some(i => i.purpose === 'maskable')) fail('no maskable icon');
    for (const i of m.icons) {
      const ir = await page.request.get(new URL(i.src, href).href);
      if (!ir.ok() || !/image\/png/.test(ir.headers()['content-type'] || '')) fail('icon not served: ' + i.src);
    }
    const apple = await page.$eval('link[rel="apple-touch-icon"]', l => l.href);
    if (!(await page.request.get(apple)).ok()) fail('apple-touch-icon not served');
    await page.close();
  }
  // 2. Service worker, offline reload, More card in each language
  for (const lang of ['ko', 'en', 'fr']) {
    const ctx = await browser.newContext({ locale: lang, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => { if (!/oapi\.map\.naver\.com/.test(e.stack || '')) fail(`[${lang}] ${e.message}`); });
    const onboard = async () => {
      if (await page.$('.splash')) await page.click('.splash', { timeout: 1500 }).catch(() => {}); // it may auto-advance meanwhile
      await page.click(`[data-olang="${lang}"]`);
      for (let i = 0; i < 6 && !(await page.$('[data-perm]')); i++) await page.click('[data-onb]');
      await page.click('[data-perm="loc:off"]');
      await page.click('[data-perm="noti:off"]');
      await page.waitForSelector('[data-tab="home"].on');
    };
    const log = m => { if (process.env.VERBOSE) console.log(lang, m); };
    try {
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => navigator.serviceWorker.ready);
      log('first visit'); await onboard();
      await page.waitForSelector('[data-fav]'); // the district file has loaded (and is now cached)
      await page.click('[data-tab="more"]');
      await page.waitForSelector('#install');
      const t = await page.$eval('#install h2', h => h.textContent);
      if (t !== TITLE[lang]) fail(`[${lang}] install card title: ${t}`);
      const txt = await page.$eval('#install', c => c.textContent);
      if (txt.length < 60) fail(`[${lang}] install card has no instructions`);
      if (shots) await page.locator('#install').screenshot({ path: `${shots}/${lang}-install.png` });
      if (shots && lang === 'ko') await page.screenshot({ path: `${shots}/${lang}-more.png` });
      // Offline: the page, district data and icons come from the cache
      await page.reload({ waitUntil: 'load' }); // make sure the page is controlled
      log('offline'); await ctx.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await onboard();
      await page.waitForSelector('[data-fav]');
      await page.click('[data-tab="more"]');
      await page.waitForSelector('#install');
      await ctx.setOffline(false);
    } catch (e) { fail(`[${lang}] ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
  // 3. Standalone layout fills the screen
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    // Chromium cannot emulate display-mode, so apply the standalone rules directly
    const found = await page.evaluate(() => {
      for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; }
        for (const r of rules) if (r.media && /display-mode:\s*standalone/.test(r.conditionText || r.media.mediaText)) {
          const st = document.createElement('style'); st.textContent = [...r.cssRules].map(x => x.cssText).join('\n'); document.head.appendChild(st); return true; } }
      return false; });
    if (!found) fail('no display-mode: standalone rules');
    const box = await page.$eval('.phone', p => { const r = p.getBoundingClientRect(); return { w: r.width, h: r.height, radius: getComputedStyle(p).borderTopLeftRadius }; });
    if (box.w < 389 || box.h < 843 || box.radius !== '0px') fail('standalone layout does not fill the screen: ' + JSON.stringify(box));
    await ctx.close();
  }
  await browser.close();
  if (problems.length) { console.error('FAIL\n' + problems.join('\n')); process.exit(1); }
  console.log('PWA checks passed (manifest, icons, service worker offline reload, install card KO/EN/FR, standalone layout)');
})();
