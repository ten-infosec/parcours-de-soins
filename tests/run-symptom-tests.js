// Checks the rule-based symptom router on sample sentences in KO/EN/FR.
// Usage: serve the repo root (e.g. python3 -m http.server 8765), then
//   node tests/run-symptom-tests.js [http://localhost:8765/]
// Expected value "!" means the sentence must open the emergency (red-flag) screen.
// Any other value is the expected top department, and the sentence must NOT be flagged.
// The app script is wrapped in a block, so only its function declarations
// (route, redFlag) are reachable from outside. Each language runs in a browser
// context with that locale, because the app picks its language from the browser.
const { chromium } = require('playwright');
const cases = require('./symptom-cases.json');
const url = process.argv[2] || 'http://localhost:8765/';
(async () => {
  const browser = await chromium.launch();
  const results = [];
  for (const lang of Object.keys(cases)) {
    const ctx = await browser.newContext({ locale: lang });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => { if (!/oapi\.map\.naver\.com/.test(e.stack || '')) errors.push(e.message); });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const res = await page.evaluate((list) => list.map(([text, want]) => {
      const flag = redFlag(text);
      const top = route(text).map(t => t.d);
      const ok = want === '!' ? !!flag : (!flag && top[0] === want);
      return { text, want, flag, top, ok };
    }), cases[lang]);
    res.forEach(r => results.push({ lang, ...r }));
    if (errors.length) results.push({ lang, text: 'page errors: ' + errors.join(' | '), want: '-', top: [], ok: false });
    await ctx.close();
  }
  await browser.close();
  let fail = 0;
  for (const r of results) {
    if (!r.ok) fail++;
    console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.lang}] ${r.text}  → ${r.flag ? 'FLAG: ' + r.flag : r.top.join(',')}  (want ${r.want})`);
  }
  console.log(`\n${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
