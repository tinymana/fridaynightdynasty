// Checks the recorded announcer: served over http the game finds the clips and plays them for what happens on the field. Run: node tools/pa-check.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const PORT = 8811;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'site'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(700);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) errors.push(name); };
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 900 });
  const played = [];
  const missing = [];
  page.on('request', (r) => { const m = /\/pa\/([a-z0-9_]+)\.mp3/.exec(r.url()); if (m) played.push(m[1]); });
  page.on('response', (r) => { if (/\/pa\/.*\.mp3/.test(r.url()) && r.status() >= 400) missing.push(r.url()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/play/index.html?lowres`);
  await sleep(600); await page.click('#title'); await sleep(300);
  const st = () => page.evaluate(() => window.__fnd.state());
  check('the game finds the recorded lines', (await st()).paLines >= 50);
  await page.click('#goExhibition'); await sleep(150); await page.select('#quarterPick', '4');
  await page.evaluate(() => { window.__fnd.setPlayClock(false); });
  await page.click('[data-team="0"]'); await sleep(600);
  // Fast, not skipped: the announcer is silent when plays are being run through.
  await page.click('[data-speed="2"]').catch(() => {});
  const t0 = Date.now();
  while (Date.now() - t0 < 85000) {
    const s = await st();
    if (s.phase === 'final') break;
    if (s.mode === 'choose') {
      const acts = await page.$$eval('#panel [data-act]', (els) => els.map((e) => e.dataset.act));
      const pick = acts.includes('snap') ? 'snap' : acts.find((a) => a.startsWith('k:')) ?? acts.filter((a) => a.startsWith('p:'))[Math.floor(Math.random() * 6)] ?? acts.find((a) => a.startsWith('d:')) ?? acts.find((a) => a === 'pat') ?? acts[0];
      if (pick) await page.evaluate((a) => document.querySelector(`#panel [data-act="${a}"]`)?.click(), pick);
    }
    await sleep(40);
  }
  const lines = [...new Set(played.map((p) => p.replace(/_[0-9]$/, '')))];
  console.log('   played:', played.length, 'clips;', lines.join(', '));
  check('the welcome and the toss are read out', lines.some((l) => l.startsWith('welcome')) && lines.some((l) => l.startsWith('toss_')));
  check('plays on the field get a call', lines.filter((l) => !l.startsWith('welcome') && !l.startsWith('toss_')).length >= 4);
  check('every clip asked for exists', missing.length === 0);
  // No autoplay flag: the clips have to be audible with nothing but the clicks a player makes.
  check('the clips actually start playing, without any autoplay allowance', (await st()).paPlayed >= 4);
  check('takes rotate: the same take is not played twice running', played.every((p, i) => i === 0 || p !== played[i - 1]));
  if (missing.length) console.log('   missing:', missing.slice(0, 5));
} finally {
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  server.kill();
}
