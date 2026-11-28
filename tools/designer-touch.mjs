// Drives the play designer with touches on a phone-sized screen: take hold of a player near but not on him, drag him,
// add a point to his route with a tap, drag that point, and check a tap that wobbles is still a tap. Run: node tools/designer-touch.mjs
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) errors.push(`check failed: ${name}`); };
await page.goto(pathToFileURL('site/play/index.html').href + '?lowres');
await sleep(400); await page.click('#title'); await sleep(150);
await page.click('#editBook'); await sleep(200);
await page.click('#newPlay'); await sleep(300);
// Screen position of player i, and of the selected player's path points.
const players = () => page.$$eval('#dsField [data-i]', (els) => els.map((e) => { const b = e.getBoundingClientRect(); return { i: Number(e.dataset.i), x: b.x + b.width / 2, y: b.y + b.height / 2, sel: /d8262c/.test(e.outerHTML) }; }));
const points = () => page.$$eval('#dsField circle[stroke="#111"][r="6"]', (els) => els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }));
const drag = async (from, to, steps = 6) => {
  await page.touchscreen.touchStart(from.x, from.y);
  for (let k = 1; k <= steps; k++) { await page.touchscreen.touchMove(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps); await sleep(25); }
  if (to.shot) await page.screenshot({ path: to.shot });
  await page.touchscreen.touchEnd(); await sleep(120);
};
const tap = async (at, wobble = 0) => { await page.touchscreen.touchStart(at.x, at.y); if (wobble) await page.touchscreen.touchMove(at.x + wobble, at.y + wobble); await page.touchscreen.touchEnd(); await sleep(120); };
await page.screenshot({ path: '/tmp/fnd-shots/ds-phone.png', fullPage: true });
let ps = await players();
check('the designer shows eleven players', ps.length === 11);
// The widest player on the left: nobody else is near him, so a touch a little off him must still take him.
const wide = [...ps].sort((a, b) => a.x - b.x)[0];
await tap({ x: wide.x + 12, y: wide.y - 10 }, 3);
ps = await players();
check('a touch near a player, with a wobble, selects him', ps.find((p) => p.i === wide.i).sel && Math.abs(ps.find((p) => p.i === wide.i).x - wide.x) < 2);
await drag({ x: wide.x + 10, y: wide.y - 8 }, { x: wide.x + 40, y: wide.y + 24, shot: '/tmp/fnd-shots/ds-drag.png' });
const moved = (await players()).find((p) => p.i === wide.i);
check('dragging moves him, and only him', Math.abs(moved.x - (wide.x + 30)) < 12 && moved.y > wide.y + 8 && (await players()).filter((p) => p.i !== wide.i).every((p) => { const was = ps.find((o) => o.i === p.i); return Math.abs(p.x - was.x) < 1 && Math.abs(p.y - was.y) < 1; }));
// Give him a route (he may have one already), then add a point with a tap on open grass.
const route = await page.$('#dsSide [data-job="route"]');
if (route) { await route.tap(); await sleep(150); }
const before = (await points()).length;
const box = await page.$eval('#dsField', (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
await tap({ x: box.x + box.w * 0.5, y: box.y + box.h * 0.12 }, 2);
let pts = await points();
check('a tap on open grass adds a point to his route', pts.length === before + 1);
const last = pts[pts.length - 1];
await drag({ x: last.x + 6, y: last.y + 6 }, { x: last.x - 50, y: last.y + 30 });
const after = await points();
check('a point of the route can be dragged', after.length === pts.length && Math.abs(after[after.length - 1].x - (last.x - 56)) < 14 && after[after.length - 1].y > last.y + 10);
check('dragging a point does not move the player', Math.abs((await players()).find((p) => p.i === wide.i).x - moved.x) < 1);
check('nothing is left over after the finger lifts', (await page.$$('#dsField g[pointer-events="none"]')).length === 0);
check('the page does not scroll sideways', (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
check('every designer button is big enough to tap', (await page.$$eval('#designer button, #designer select, #designer input:not([type=range])', (els) => els.filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height < 40; }).map((e) => e.id || e.textContent))).length === 0);
await page.screenshot({ path: '/tmp/fnd-shots/ds-phone-after.png', fullPage: true });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
