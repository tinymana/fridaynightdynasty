// More website screenshots: the game card with its scouting report, practice and goals; and the recruiting page.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const out = process.argv[2] ?? '/tmp/fnd-site-shots';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 960, height: 1000, deviceScaleFactor: 1.5 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const st = () => page.evaluate(() => window.__fnd.state());
await page.goto(pathToFileURL('site/play/index.html').href);
await sleep(500); await page.click('#title'); await sleep(300);
await page.click('#dynastyBtn'); await page.select('#dyState', 'TX'); await sleep(100); await page.select('#dyQuarter', '4');
const job = await page.$eval('#dyBody .job [data-school]', (e) => e.dataset.school);
await page.click(`#dyBody [data-school="${job}"]`); await sleep(200);
for (let w = 1; w <= 2; w++) { await page.click('#dySim'); for (let t = 0; t < 600 && (await st()).dynasty.week !== w; t++) await sleep(100); await sleep(80); }
const box = await (await page.$('#dynasty')).boundingBox();
await page.screenshot({ path: `${out}/shot_scout.png`, clip: { x: box.x, y: box.y, width: box.width, height: Math.min(box.height, 760) } });
for (let w = 3; w <= 12 && !(await st()).dynasty.over; w++) { await page.click('#dySim').catch(() => {}); await sleep(1500); }
for (let t = 0; t < 100 && !(await page.$('#dyOff')); t++) { await page.click('#dySim').catch(() => {}); await sleep(800); }
await page.click('#dyOff'); await sleep(150);
// Banquet, signing day, the carousel and the boosters come before recruiting.
for (let k = 0; k < 4; k++) { await page.click('#offNext'); await sleep(120); }
const first = await page.$$eval('#dyBody [data-recruit]', (els) => els.slice(0, 2).map((e) => e.dataset.recruit));
for (const g of first) { await page.click(`#dyBody [data-recruit="${g}"]`); await sleep(100); }
const b2 = await (await page.$('#dynasty')).boundingBox();
await page.screenshot({ path: `${out}/shot_recruit.png`, clip: { x: b2.x, y: b2.y, width: b2.width, height: Math.min(b2.height, 820) } });
console.log('done');
await browser.close();
