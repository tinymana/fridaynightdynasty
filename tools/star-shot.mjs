// A star player with the ball: the star over his head. Plays until one carries it. Run: node tools/star-shot.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 760 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL('site/play/index.html').href + '?lowres');
const click = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
await sleep(500); await click('#title'); await sleep(150); await click('#goExhibition'); await sleep(150); await click('[data-team="0"]');
await page.evaluate(() => window.__fnd.starAt(Number(new URLSearchParams(location.search).get('star') ?? 60)));
let stars = 0, arrows = 0, shot = false;
for (let i = 0; i < 2500 && !shot; i++) {
  const s = await page.evaluate(() => ({ mode: window.__fnd.state().mode, v: window.__fnd.view() }));
  if (s.mode === 'choose') await click('#panel [data-act="snap"]') || await click('#panel .card[data-act], #panel [data-act]');
  const c = s.mode === 'live' && s.v ? s.v.find((p) => p.ball) : null;
  if (c?.star) { stars++; if (!shot && stars > 12) { await page.screenshot({ path: '/tmp/fnd-shots/star.png' }); shot = true; } }
  else if (c) arrows++;
  await sleep(30);
}
console.log(JSON.stringify({ stars, arrows, shot, errors }));
await browser.close();
