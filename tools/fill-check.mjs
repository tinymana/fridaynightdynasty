// Dead air: a coach who thinks for a few seconds before each call should hear the announcer fill the gap.
// Run: node tools/fill-check.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const PORT = 8814;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'site'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(700);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const req = [];
page.on('request', (r) => { const m = /\/pa\/([a-z0-9_]+)\.mp3/.exec(r.url()); if (m) req.push(m[1]); });
await page.goto(`http://localhost:${PORT}/play/index.html?lowres`);
await sleep(600); await page.click('#title'); await sleep(300);
await page.click('#goExhibition'); await sleep(150); await page.select('#quarterPick', '4');
await page.evaluate(() => { window.__fnd.setPlayClock(false); });
await page.click('[data-team="0"]');
const t0 = Date.now(); let calls = 0;
while (Date.now() - t0 < 105000) {
  const s = await page.evaluate(() => window.__fnd.state());
  if (s.mode === 'final') break;
  if (s.mode === 'choose') {
    const acts = await page.$$eval('#panel [data-act]', (els) => els.map((e) => e.dataset.act));
    const pick = acts.includes('snap') ? 'snap' : acts.find((a) => a.startsWith('k:')) ?? acts.filter((a) => a.startsWith('p:'))[2] ?? acts.find((a) => a.startsWith('d:')) ?? acts[0];
    // Think about it, the way a person does, before every call but the snap.
    if (pick !== 'snap') { await sleep(calls % 3 === 1 ? 24000 : 6500); calls++; }
    if (pick) await page.evaluate((a) => document.querySelector(`#panel [data-act="${a}"]`)?.click(), pick);
  }
  await sleep(80);
}
const filler = req.filter((n) => /^(fill|ad|joke|tale|story|raquel|back)/.test(n));
const ok = (name, pass) => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
console.log(`   ${calls} calls thought over; ${req.length} clips, ${filler.length} of them filler: ${filler.join(', ')}`);
ok('the announcer fills the quiet while a call is being thought over', filler.length >= Math.max(2, Math.floor(calls / 4)));
ok('no filler line is heard twice in a game', new Set(filler).size === filler.length);
ok('a clip really plays for each one asked for', (await page.evaluate(() => window.__fnd.state().paPlayed)) >= req.length - 2);
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'errors: none');
await browser.close(); server.kill();
