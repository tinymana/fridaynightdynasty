// The recorded 'squib' and 'hurry' lines now have a code path that can play them.
// Run: node tools/squib-hurry-check.mjs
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
await page.goto(`http://localhost:${PORT}/play/index.html?lowres`, { waitUntil: 'load' });
await sleep(600); await page.click('#title'); await sleep(1200);
const ok = (name, pass) => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
await page.evaluate(() => window.__fnd.pa.callTake('squib', 'squib_1'));
await sleep(3500);
ok('squib plays on its own', (await page.evaluate(() => window.__fnd.state().paLog)).includes('squib_1'));
await page.evaluate(() => window.__fnd.pa.callTake('hurry', 'hurry_1'));
await sleep(3500);
ok('hurry plays on its own', (await page.evaluate(() => window.__fnd.state().paLog)).includes('hurry_1'));
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'errors: none');
await browser.close(); server.kill();
