// The ball: in a runner's hands, in the air, and a replay of an interception that runs on into the return.
// Run: node tools/ball-shot.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 900, height: 800 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL('site/play/index.html').href + '?lowres');
const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
await sleep(500); await click('#title'); await sleep(150); await click('#goExhibition'); await sleep(150); await click('[data-team="0"]');
await page.evaluate(() => window.__fnd.replays(true));
const seen = { held: 0, air: 0, replayWithReturn: 0, fumbleTag: 0 };
const t0 = Date.now(); let lastMode = '';
while (Date.now() - t0 < 420000 && !(seen.held > 12 && seen.replayWithReturn)) {
  const s = await page.evaluate(() => ({ mode: window.__fnd.state().mode, ret: window.__fnd.state().returning, tag: document.getElementById('moveTag').textContent, tagOn: !document.getElementById('moveTag').classList.contains('hidden') }));
  if (s.mode === 'choose') {
    const acts = await page.$$eval('#panel [data-act]', (els) => els.map((e) => e.dataset.act));
    const pick = acts.includes('snap') ? 'snap' : acts.find((a) => a.startsWith('k:')) ?? acts.filter((a) => a.startsWith('p:'))[2] ?? acts.find((a) => a.startsWith('d:')) ?? acts[0];
    if (pick) await page.evaluate((a) => document.querySelector(`#panel [data-act="${a}"]`)?.click(), pick);
  }
  if (s.mode === 'live') {
    seen.held++;
    if (seen.held === 12) await (await page.$('#stage')).screenshot({ path: '/tmp/fnd-shots/ball-held.png' });
  }
  if (s.tagOn && s.tag === 'FUMBLE!') { seen.fumbleTag++; if (seen.fumbleTag === 2) await (await page.$('#stage')).screenshot({ path: '/tmp/fnd-shots/ball-fumble.png' }); }
  if (s.mode === 'replay' && s.ret) seen.replayWithReturn++;
  lastMode = s.mode;
  await sleep(40);
}
console.log(JSON.stringify({ ...seen, errors }));
await browser.close();
