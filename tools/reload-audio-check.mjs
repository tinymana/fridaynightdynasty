// A coach reported that sound sometimes stops working after the site is reloaded. The real-world cause is a phone
// (or a browser just trimming an idle tab) closing the AudioContext outright while the page sits hidden, which
// `resume()` can never undo - so the first tap back never brings sound to life again. This does not need a literal
// page reload to show up, so the check simulates the part that matters: the context going from open to closed while
// the game keeps running, then confirms the booth plays again without the page itself being reloaded.
// Run: node tools/reload-audio-check.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const PORT = 8817;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'site'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(700);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ok = (name, pass) => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);

await page.goto(`http://localhost:${PORT}/play/index.html?lowres&again`, { waitUntil: 'load' });
await sleep(600);
await page.click('#title'); // the first user gesture: this is what unlocks sound on a fresh load
await sleep(800);
ok('sound starts out running', (await page.evaluate(() => window.__fnd.audioStatus())) === 'running');
const before = await page.evaluate(() => window.__fnd.state().paPlayed);
await page.evaluate(() => window.__fnd.pa.call('welcome', '', true));
await sleep(1200);
const afterFirst = await page.evaluate(() => window.__fnd.state().paPlayed);
ok('a line plays before anything closes', afterFirst > before);

// Simulate the tab having been hidden long enough that the browser closed the sound system on its own, the way a
// locked phone or a trimmed background tab does - with no page reload, since the bug does not need one.
await page.evaluate(() => window.__fnd.closeAudio());
await sleep(300);
ok('the sound system is reported closed', (await page.evaluate(() => window.__fnd.audioStatus())) === 'closed');

// The visibility handler alone, with no further tap, should already have discarded the dead context.
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await sleep(200);
const afterHidden = await page.evaluate(() => window.__fnd.audioStatus());
ok('coming back to the tab drops the dead context on its own', afterHidden === 'not started');

// Now the next ordinary tap - not a special recovery gesture, just the same click a coach would make anyway.
await page.evaluate(() => window.__fnd.pa.call('welcome', '', true));
await sleep(1200);
ok('sound comes back on its own after the close, no reload needed', (await page.evaluate(() => window.__fnd.audioStatus())) === 'running');
const afterClose = await page.evaluate(() => window.__fnd.state().paPlayed);
ok('a line plays again after the close', afterClose > afterFirst);

// A merely suspended context (the nearest a Chromium check can get to Safari's own 'interrupted' state, which a
// phone call or another app briefly taking the speaker can leave a context in) should be revived by the
// visibility handler alone, with no tap at all - that used to only fire for the exact string 'suspended'.
await page.evaluate(() => window.__fnd.suspendAudio());
await sleep(200);
ok('a context can be left merely suspended, not closed', (await page.evaluate(() => window.__fnd.audioStatus())) === 'suspended');
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await sleep(300);
ok('coming back to the tab resumes a suspended context on its own', (await page.evaluate(() => window.__fnd.audioStatus())) === 'running');

ok('no page errors', errors.length === 0);
if (errors.length) console.log(errors.join('\n'));

await browser.close();
server.kill();
