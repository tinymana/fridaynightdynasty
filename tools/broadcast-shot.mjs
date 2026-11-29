// The broadcast layer: plays a game until a lower third and a slow-motion replay have both been seen. Run: node tools/broadcast-shot.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 760 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL('site/play/index.html').href + '?lowres');
const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
await sleep(500); await click('#title'); await sleep(150); await click('#goExhibition'); await sleep(150); await click('[data-team="0"]');
await page.evaluate(() => window.__fnd.replays(true));
const seen = { third: 0, drive: 0, replay: 0, skipped: false, afterReplay: '' };
let thirdText = '';
for (let i = 0; i < 7000 && !(seen.third && seen.replay > 1 && seen.drive); i++) {
  const s = await page.evaluate(() => ({ mode: window.__fnd.state().mode, l3: document.querySelector('#banner:not(.hidden) .l3')?.textContent ?? '', small: document.querySelector('#banner:not(.hidden) small')?.textContent ?? '', tag: !document.getElementById('tag').classList.contains('hidden') }));
  if (s.mode === 'final') break;
  if (s.mode === 'choose') {
    // Snap at the line; otherwise a kick, the third play on the sheet, or a defensive call. A front on its own calls nothing.
    const acts = await page.$$eval('#panel [data-act]', (els) => els.map((e) => e.dataset.act));
    const pick = acts.includes('snap') ? 'snap' : acts.find((a) => a.startsWith('k:')) ?? acts.filter((a) => a.startsWith('p:'))[2] ?? acts.find((a) => a.startsWith('d:')) ?? acts[0];
    if (pick) await page.evaluate((a) => document.querySelector(`#panel [data-act="${a}"]`)?.click(), pick);
  }
  if (s.l3 && !seen.third) { seen.third = 1; thirdText = s.l3; await page.screenshot({ path: '/tmp/fnd-shots/bc-third.png' }); }
  if (/Drive: /.test(s.small) && !seen.drive) { seen.drive = 1; seen.driveText = s.small; }
  if (s.mode === 'replay' && s.tag) {
    seen.replay++;
    if (seen.replay === 8) await page.screenshot({ path: '/tmp/fnd-shots/bc-replay.png' });
    // A tap on the field skips it.
    if (seen.replay === 12) { await click('#stage'); await sleep(60); seen.skipped = (await page.evaluate(() => window.__fnd.state().mode)) !== 'replay'; }
  }
  await sleep(30);
}
console.log(JSON.stringify({ ...seen, thirdText, errors, end: await page.evaluate(() => ({ m: window.__fnd.state().mode, b: document.getElementById('banner').textContent.slice(0, 80), p: document.getElementById('panel').textContent.slice(0, 80) })) }));
await browser.close();
