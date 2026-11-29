// The call sheet over the field, the single penalty flag and the game menu, on a desktop and a phone. Run: node tools/sheet-shot.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const out = {};
for (const [name, w, h] of [['wide', 1000, 900], ['phone', 390, 844]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL('site/play/index.html').href + '?lowres');
  const st = () => page.evaluate(() => window.__fnd.state());
  const click = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
  await sleep(500); await click('#title'); await sleep(150); await click('#goExhibition'); await sleep(150); await click('[data-team="0"]');
  for (let i = 0; i < 100 && (await st()).mode !== 'choose'; i++) await sleep(100);
  await sleep(300);
  // The kickoff sheet is over the field.
  out[`${name}Sheet`] = await page.evaluate(() => ({ sheet: document.getElementById('game').classList.contains('sheet'), stage: getComputedStyle(document.getElementById('stage')).visibility, scroll: document.documentElement.scrollHeight - window.innerHeight }));
  await page.screenshot({ path: `/tmp/fnd-shots/sheet-${name}-kick.png` });
  await click('#peekBtn'); await sleep(100);
  out[`${name}Peek`] = await page.evaluate(() => ({ sheet: document.getElementById('game').classList.contains('sheet'), label: document.getElementById('peekBtn').textContent }));
  await click('#peekBtn');
  await click('#panel [data-act]');
  for (let i = 0; i < 200 && (await st()).mode !== 'choose'; i++) await sleep(100);
  await page.screenshot({ path: `/tmp/fnd-shots/sheet-${name}-call.png` });
  out[`${name}Call`] = await page.evaluate(() => ({ sheet: document.getElementById('game').classList.contains('sheet'), scroll: document.documentElement.scrollHeight - window.innerHeight, last: document.getElementById('lastPlay').textContent }));
  // The game menu: the clock waits while it is open.
  await click('#menuBtn'); await sleep(100);
  const c0 = await page.$eval('#pclock', (e) => e.textContent);
  await page.screenshot({ path: `/tmp/fnd-shots/sheet-${name}-menu.png` });
  await sleep(1500);
  const c1 = await page.$eval('#pclock', (e) => e.textContent);
  await click('#pmClose'); await sleep(1300);
  const c2 = await page.$eval('#pclock', (e) => e.textContent);
  out[`${name}Menu`] = { waits: c0 === c1, runsAgain: c2 !== c1, hidden: await page.$eval('#pause', (e) => e.classList.contains('hidden')) };
  // Call a play and throw a flag while it runs.
  await click('#panel .card[data-act]'); await sleep(200); await click('#panel [data-act="snap"]');
  for (let i = 0; i < 100 && (await st()).mode !== 'live'; i++) await sleep(50);
  await page.evaluate(() => window.__fnd.flag(4));
  await sleep(1100);
  out[`${name}Flags`] = await page.$$eval('.flagdrop', (els) => els.length);
  await page.screenshot({ path: `/tmp/fnd-shots/sheet-${name}-flag.png` });
  await page.close();
}
console.log(JSON.stringify({ ...out, errors }));
await browser.close();
