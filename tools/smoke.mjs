// Playwright スモークテスト（Pixel 7）: node tools/smoke.mjs http://127.0.0.1:8777/ smoke-shots
import { chromium, devices } from 'playwright';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8777/';
const OUT = process.argv[3] || 'smoke-shots';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL);
await page.waitForSelector('#btnStart');
const overflow = async (label) => {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight }));
  if (o.sw > o.cw + 1) errors.push(label + ': horizontal overflow ' + JSON.stringify(o));
  return o;
};
await overflow('start');
await page.screenshot({ path: OUT + '/01_start.png' });
await page.tap('#btnRules');
await page.waitForSelector('#yakuModal:not(.hidden)');
const yakuText = await page.textContent('#yakuBody');
for (const k of ['ロイヤルストレートフラッシュ', 'ジュンチャン', 'チャンタ', 'フルハウス', 'ドラ', '×1.5']) if (!yakuText.includes(k)) errors.push('yaku text missing ' + k);
await page.screenshot({ path: OUT + '/02_yaku.png' });
await page.tap('#yakuModal .sheet-foot [data-close]');
await page.tap('#btnStart');
await page.waitForSelector('#game.active');
await page.evaluate(() => window.__mt.setSpeed(30));
// 自分の番で何回かカードを捨てる（タップ2回）
let myTurns = 0, shot3 = false, rounds = 0;
const t0 = Date.now();
while (Date.now() - t0 < 120000) {
  const st = await page.evaluate(() => { const g = window.__mt.game; return { kind: g.pending.kind, seat: g.pending.seat, opt0: !!(g.pending.options && g.pending.options[0] && !g.pending.decisions[0]), round: g.round }; });
  if (!(await page.isHidden('#resultModal'))) {
    if (rounds === 0) await page.screenshot({ path: OUT + '/04_result.png' });
    rounds++;
    if (rounds >= 3) break;
    await page.tap('#btnNext');
    continue;
  }
  if (st.kind === 'discard' && st.seat === 0) {
    const btns = await page.locator('#actions button').allTextContents();
    const cards = page.locator('#hand .card:not(.dim)');
    const n = await cards.count();
    if (n > 0) {
      const c = cards.nth(n - 1);
      await c.tap();
      if (!shot3 && myTurns >= 2) { await overflow('game'); await page.screenshot({ path: OUT + '/03_game.png' }); shot3 = true; }
      await c.tap().catch(() => {});
      myTurns++;
    } else if (btns.includes('ツモ切り')) await page.locator('#actions button', { hasText: 'ツモ切り' }).tap();
    else if (btns.includes('ツモ')) await page.locator('#actions button', { hasText: 'ツモ' }).first().tap();
  } else if (st.opt0) {
    await page.locator('#actions button', { hasText: 'スキップ' }).tap();
  }
  await page.waitForTimeout(80);
}
const g = await page.evaluate(() => ({ scores: window.__mt.game.scores, round: window.__mt.game.round }));
if (g.scores.reduce((a, b) => a + b, 0) !== 40) errors.push('score sum != 40');
if (!shot3) await page.screenshot({ path: OUT + '/03_game.png' });
console.log(JSON.stringify({ myTurns, roundsFinished: rounds, scores: g.scores, errors }, null, 1));
await browser.close();
process.exit(errors.length ? 1 : 0);
