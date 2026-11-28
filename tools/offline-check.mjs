// Checks that the game opens with no connection once the service worker has it. Run: node tools/offline-check.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const PORT = 8807;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'site'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(700);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) errors.push(name); };
try {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${PORT}/play/index.html?lowres`);
  await sleep(500);
  // The page only registers the worker on the website itself, so register it by hand here.
  await page.evaluate(async () => { await navigator.serviceWorker.register('../sw.js'); await navigator.serviceWorker.ready; });
  await sleep(1500);
  check('the worker keeps the game and the site', await page.evaluate(async () => { const c = await caches.open('fnd-v2'); const keys = (await c.keys()).map((r) => new URL(r.url).pathname); return keys.includes('/play/index.html') && keys.includes('/index.html'); }));
  await page.reload(); await sleep(600);
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'load' }).catch((e) => errors.push(`offline reload: ${e}`));
  await sleep(800);
  check('the game opens with no connection', (await page.$('#title')) !== null && typeof (await page.evaluate(() => typeof window.__fnd)) === 'string' && (await page.evaluate(() => typeof window.__fnd)) === 'object');
  await page.goto(`http://localhost:${PORT}/`).catch((e) => errors.push(`offline site: ${e}`));
  check('the website opens with no connection', (await page.title()).length > 0 && (await page.$('body')) !== null && !(await page.content()).includes('ERR_INTERNET_DISCONNECTED'));
  const manifest = await page.evaluate(async () => (await (await fetch('manifest.webmanifest')).json()));
  check('the home-screen details use paths that exist under the site', manifest.start_url === 'play/index.html' && manifest.icons.every((i) => !i.src.startsWith('/')));
} finally {
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  server.kill();
}
