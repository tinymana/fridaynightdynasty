// The booth: the score read out from number clips, a player called by his jersey, the two-voice banter, the home
// letters from the stands, and Rachel's line after a story. Run: node tools/booth-check.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const PORT = 8816;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'site'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(700);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://localhost:${PORT}/play/index.html?lowres`, { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('fnd.talk.v1', '2'));
await page.goto(`http://localhost:${PORT}/play/index.html?lowres&again`, { waitUntil: 'load' });
await sleep(600); await page.click('#title'); await sleep(1200);
const ok = (name, pass) => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
const log = () => page.evaluate(() => window.__fnd.state().paLog);
const tail = async (n) => (await log()).slice(-n).join(' ');
const lines = await page.evaluate(() => window.__fnd.state().paLines);
ok(`the booth clips are loaded (${lines} lines)`, lines >= 200);
ok('a player is called by his jersey', await page.evaluate(() => window.__fnd.pa.jersey(12, 'QB')));
await sleep(4500);
ok('  number, twelve, the quarterback', /number_\d num_12 pos_qb_1$/.test(await tail(3)));
ok('a safety is called a defensive back', await page.evaluate(() => window.__fnd.pa.jersey(0, 'S')));
await sleep(4500);
ok('  and zero is a number', /num_0 pos_db_1$/.test(await tail(2)));
ok('ninety nine is the last number he knows', await page.evaluate(() => window.__fnd.pa.jersey(99, 'K')) && !(await page.evaluate(() => window.__fnd.pa.jersey(100, 'K'))));
await sleep(4500);
ok('he sets it up and she ends it', await page.evaluate(() => window.__fnd.pa.sequence([['bantr', 'bantr_4'], ['bantd', 'bantd_4']])));
await sleep(12000);
ok('  in that order', /bantr_4 bantd_4$/.test(await tail(2)));
ok('a part with no recording drops the whole line', !(await page.evaluate(() => window.__fnd.pa.sequence(['score_is', ['num', 'num_100']]))));
ok('the stands spell the letters', await page.evaluate(() => window.__fnd.pa.chant('OHS')) && /chant:OHS$/.test(await tail(1)));
ok('one letter is not a chant', !(await page.evaluate(() => window.__fnd.pa.chant('7A'))));
await sleep(5500);
// Into a game, for the score.
await page.click('#goExhibition'); await sleep(150); await page.select('#quarterPick', '4');
await page.evaluate(() => { window.__fnd.setPlayClock(false); });
await page.click('[data-team="0"]');
for (let i = 0; i < 300 && !(await page.evaluate(() => window.__fnd.pa.callTake('joke', 'joke_7'))); i++) await sleep(200);
await sleep(9000);
ok('she answers the very joke he told', /joke_7 re_joke_7/.test((await log()).join(' ')));
const t0 = Date.now(); let read = null; let rachel = null;
while (Date.now() - t0 < 60000) {
  let s;
  try { s = await page.evaluate(() => window.__fnd.state()); } catch { break; }
  if (s.mode === 'final') break;
  const l = s.paLog.join(' ');
  read ??= l.match(/score_is_\d home_team_\d num_(\d+) visitors_\d num_(\d+)/);
  rachel ??= l.match(/rach_[a-z]+_\d/);
  if (read && !read.score) read.score = s.score;
  if (s.mode === 'choose') {
    const acts = await page.$$eval('#panel [data-act]', (els) => els.map((e) => e.dataset.act));
    const pick = acts.includes('snap') ? 'snap' : acts.find((a) => a.startsWith('k:')) ?? acts.filter((a) => a.startsWith('p:'))[2] ?? acts.find((a) => a.startsWith('d:')) ?? acts[0];
    if (pick) await page.evaluate((a) => document.querySelector(`#panel [data-act="${a}"]`)?.click(), pick);
  }
  await sleep(120);
}
ok('the score is read out in a game', !!read);
if (read) console.log(`   he read ${read[1]}-${read[2]}; the board said ${read.score}`);
ok('  and it is the score on the board', !!read && Number(read[1]) === read.score[0] && Number(read[2]) === read.score[1]);
ok('Rachel says something during a game', !!rachel);
console.log(`   ${(await log()).slice(-40).join(', ')}`);
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'errors: none');
await browser.close(); server.kill();
