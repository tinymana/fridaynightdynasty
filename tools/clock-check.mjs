// The scoreboard clock counts down between plays and during them, and never shows a later time after a play than before it.
// Run: node tools/clock-check.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL('site/play/index.html').href + '?lowres');
const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
await sleep(500); await click('#title'); await sleep(150); await click('#goExhibition'); await sleep(150); await click('[data-team="0"]');
const read = () => page.evaluate(() => { const t = document.querySelector('#mid .clk').textContent; const m = /Q(\d)\s+(\d+):(\d\d)/.exec(t); return { mode: window.__fnd.state().mode, q: m ? Number(m[1]) : 0, sec: m ? Number(m[2]) * 60 + Number(m[3]) : -1, true: window.__fnd.state().clock }; });
let waited = 0, ticked = 0, liveTicks = 0, back = 0, last = null, plays = 0;
const t0 = Date.now();
while (Date.now() - t0 < 80000 && plays < 14) {
  const a = await read();
  if (last && a.q === last.q && a.sec > last.sec + 0.5) back++;
  if (last && last.mode === 'live' && a.mode === 'live' && a.sec < last.sec) liveTicks++;
  last = a;
  if (a.mode === 'choose') {
    // Think for three seconds on a scrimmage down and see whether the clock moved.
    const before = await read();
    await sleep(3000);
    const after = await read();
    if (after.mode === 'choose' && before.q === after.q) { waited++; if (after.sec < before.sec) ticked++; }
    last = after;
    if (!(await click('#panel [data-act="snap"]'))) await click('#panel .card[data-act], #panel [data-act]');
    plays++;
  }
  await sleep(120);
}
const ok = (name, pass) => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
console.log(`   ${plays} calls; clock moved during ${ticked} of ${waited} waits; ticks seen during plays: ${liveTicks}; times it went back up: ${back}`);
ok('the clock counts down while a call is being chosen', ticked >= 3);
ok('the clock counts down during a play', liveTicks >= 2);
ok('the clock never shows a later time than it did a moment before', back === 0);
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'errors: none');
await browser.close();
