// Checks the romanized clinic names shown under Korean names in EN/FR
// (Revised Romanization of Korean with the common sound-change rules; approximate).
// Usage: serve the repo root (e.g. python3 -m http.server 8765), then
//   node tests/run-romanize-tests.js [http://localhost:8765/]
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8765/';
const cases = [
  ['연세대학교의과대학세브란스병원', 'Yeonse Daehakgyo Uigwadaehak Sebeuranseu Byeongwon'],
  ['(의)가산의료재단 광동병원', 'Gasan Uiryojaedan Gwangdong Byeongwon'],
  ['삼성서울병원', 'Samseong Seoul Byeongwon'],
  ['서초성모정형외과의원', 'Seocho Seongmo Jeonghyeongoegwa Uiwon'],
  ['독립문내과의원', 'Dongnimmun Naegwa Uiwon'],
  ['신라의원', 'Silla Uiwon'],
  ['종로약국', 'Jongno Yakguk'],
  ['협력의원', 'Hyeomnyeok Uiwon'],
  ['좋은내과', 'Joeun Naegwa'],
  ['국립중앙의료원', 'Gungnipjungang Uiryowon'],
  ['BLS(비엘에스)의원', 'BLS (Biereseu) Uiwon'],
  ['현대미학성형외과(現代美學整形外科)의원', 'Hyeondaemihak Seonghyeongoegwa Uiwon'],
  ['365힐링의원', '365Hilling Uiwon']
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const res = await page.evaluate(list => list.map(([ko, want]) => ({ ko, want, got: romanize(ko) })), cases);
  await browser.close();
  let fail = 0;
  res.forEach(r => { const ok = r.got === r.want; if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${r.ko} → ${r.got}${ok ? '' : '  (want ' + r.want + ')'}`); });
  console.log(`\n${res.length - fail}/${res.length} passed`);
  process.exit(fail ? 1 : 0);
})();
