// Phone check of the scouting report, the coach level, the two-minute drill buttons and the final-screen buttons. Run: node tools/v37-shot.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const errors = []; const facts = {};
page.on('pageerror', (e) => errors.push(String(e)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const st = () => page.evaluate(() => window.__fnd.state());
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) errors.push(`check failed: ${name}`); };
await page.goto(pathToFileURL('site/play/index.html').href + '?lowres');
await sleep(400); await page.click('#title'); await sleep(150);
await page.click('#dynastyBtn'); await page.select('#dyState', 'OH'); await sleep(100); await page.select('#dyQuarter', '4');
const job = await page.$eval('#dyBody .job [data-school]', (e) => e.dataset.school);
await page.click(`#dyBody [data-school="${job}"]`); await sleep(200);
check('the next game has a scouting report', (await page.$$('#dyBody .scout .sc-star')).length === 3 && (await page.$$('#dyBody .scout .sc-unit')).length === 4);
await page.select('#dyLevel', 'hard'); await sleep(80);
await page.screenshot({ path: '/tmp/fnd-shots/v37-scout.png', fullPage: true });
const chip = await page.$('#dyBody .scout .gr');
const letter = await chip.evaluate((e) => e.textContent);
await chip.click(); await sleep(60);
const number = await chip.evaluate((e) => e.textContent);
check('tapping a grade shows the number behind it', /^[A-F][+-]?$/.test(letter) && /^\d+$/.test(number));
await page.click('#dyPlay'); await sleep(300);
await page.evaluate(() => { window.__fnd.setSpeed(0); window.__fnd.setPlayClock(false); });
let sawDrill = false, sawScout = false;
for (let i = 0; i < 6000; i++) {
  const s = await st();
  if (s.phase === 'final') break;
  if (s.mode !== 'choose') { await sleep(15); continue; }
  const acts = await page.$$eval('#panel [data-act]', (els) => els.map((e) => e.dataset.act));
  if (!sawScout && acts.some((a) => a.startsWith('p:'))) {
    await page.click('#sidelineBtn'); await sleep(100);
    await page.click('#slTabs [data-tab="scout"]'); await sleep(100);
    sawScout = (await page.$$('#slBody .scout .sc-star')).length === 3;
    await page.screenshot({ path: '/tmp/fnd-shots/v37-sideline-scout.png' });
    await page.click('#slClose').catch(() => page.keyboard.press('Escape')); await sleep(100);
  }
  if (!sawDrill && acts.includes('hurry') && acts.includes('spike')) {
    sawDrill = true;
    await page.screenshot({ path: '/tmp/fnd-shots/v37-drill.png', fullPage: true });
    const before = (await st());
    await page.evaluate(() => document.querySelector('#panel [data-act="spike"]').click()); await sleep(150);
    facts.spike = { downBefore: before.down ?? null };
    continue;
  }
  const pick = acts.includes('snap') ? 'snap' : acts.find((a) => a.startsWith('k:')) ?? acts.find((a) => a.startsWith('p:')) ?? acts.find((a) => a.startsWith('d:')) ?? acts.find((a) => a === 'pat') ?? acts[0];
  if (pick) await page.evaluate((a) => document.querySelector(`#panel [data-act="${a}"]`)?.click(), pick);
  await sleep(15);
}
check('the scouting tab on the sideline shows their best players', sawScout);
check('the hurry-up and the spike are offered late in a half', sawDrill);
for (let i = 0; i < 100 && !(await page.$eval('#shareBtn', (e) => e.offsetParent !== null)); i++) await sleep(100);
check('the game finished', (await st()).phase === 'final');
check('the final screen offers to share and not to play again offline', (await page.$eval('#shareBtn', (e) => e.offsetParent !== null)) && (await page.$eval('#rematch', (e) => e.classList.contains('hidden'))));
await page.screenshot({ path: '/tmp/fnd-shots/v37-final.png' });
console.log(JSON.stringify({ facts, errors: errors.length ? errors : 'none' }));
await browser.close();
