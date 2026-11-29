// The goal posts: plays until the ball is inside the fifteen at each end and takes a picture of the field there.
// Run: node tools/post-shot.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 900, height: 800 });
await page.goto(pathToFileURL('site/play/index.html').href);
const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
await sleep(600); await click('#title'); await sleep(150); await click('#goExhibition'); await sleep(150); await click('[data-team="0"]');
await page.evaluate(() => document.querySelector('[data-speed="4"]')?.click());
const seen = new Set(); const t0 = Date.now();
while (Date.now() - t0 < 105000 && seen.size < 2) {
  const s = await page.evaluate(() => window.__fnd.state());
  if (s.mode === 'choose') {
    const acts = await page.$$eval('#panel [data-act]', (els) => els.map((e) => e.dataset.act));
    const dd = await page.$eval('#mid .dd', (e) => e.textContent);
    const m = /([A-Z]+) (\d+)$/.exec(dd);
    if (acts.includes('snap') && m && Number(m[2]) <= 14 && !seen.has(m[1])) {
      seen.add(m[1]);
      await (await page.$('#stage')).screenshot({ path: `/tmp/fnd-shots/post-${seen.size}.png` });
      console.log(dd);
    }
    const pick = acts.includes('snap') ? 'snap' : acts.find((a) => a.startsWith('k:')) ?? acts.filter((a) => a.startsWith('p:'))[2] ?? acts.find((a) => a.startsWith('d:')) ?? acts[0];
    if (pick) await page.evaluate((a) => document.querySelector(`#panel [data-act="${a}"]`)?.click(), pick);
  }
  await sleep(80);
}
await browser.close();
