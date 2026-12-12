import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCards, evaluateWin, decompositions, isWinningShape, waitRanks, doraRanksOf, nextRank,
  countDora, tsumoDeltas, ronDeltas, Game, makeRng, makeDeck, makeCard, START_SCORE,
} from '../src/engine.js';
import { cpuTurn, cpuClaims } from '../src/ai.js';

const P = parseCards;
const names = (ev) => ev.yaku.map((y) => y.name).sort();
const han = (ev) => ev.han;
const ind = (s) => P(s)[0];
// ドラが乗らない表示牌（テスト用）
const NODORA = { doraInd: null, uraInd: null };

test('デッキは52枚・重複なし', () => {
  const d = makeDeck();
  assert.equal(d.length, 52);
  assert.equal(new Set(d.map((c) => c.id)).size, 52);
});

test('役なし（順子＋ペア、マーク不問）は0翻でアガれる', () => {
  const ev = evaluateWin(P('SA H2 D3 C9 S9'), [], NODORA);
  assert.ok(ev);
  assert.equal(han(ev), 0);
  assert.deepEqual(names(ev), ['役なし']);
});

test('順子は A-2-3 と Q-K-A はOK、K-A-2 の回り込みはNG', () => {
  assert.ok(isWinningShape(P('SA H2 D3 C9 S9')));
  assert.ok(isWinningShape(P('SQ HK DA C9 S9')));
  assert.equal(isWinningShape(P('SK HA D2 C9 S9')), false);
});

test('タンヤオ 1翻', () => {
  const ev = evaluateWin(P('S3 H4 D5 C8 S8'), [], NODORA);
  // 3,4,5,8,8 は全部2〜9 → タンヤオ
  assert.deepEqual(names(ev), ['タンヤオ']);
  assert.equal(han(ev), 1);
});

test('役なし 0翻（Aを含むがチャンタ不成立）', () => {
  const ev = evaluateWin(P('SA H2 D3 C8 S8'), [], NODORA);
  assert.equal(han(ev), 0);
  assert.deepEqual(names(ev), ['役なし']);
});

test('フルハウス 1翻（+タンヤオで2翻）', () => {
  const ev = evaluateWin(P('S5 H5 D5 C8 S8'), [], NODORA);
  assert.deepEqual(names(ev), ['タンヤオ', 'フルハウス']);
  assert.equal(han(ev), 2);
});

test('チャンタ 1翻（10/J/Q/K/A を面子と雀頭の両方に）', () => {
  const ev = evaluateWin(P('S10 HJ DQ CQ SQ'), [], NODORA);
  // J-Q-K? ここは 10-J-Q 順子 + Q Q ペア
  assert.ok(names(ev).includes('チャンタ'));
  assert.equal(names(ev).includes('ジュンチャン'), false);
  const ev2 = evaluateWin(P('S8 H9 D10 CJ SJ'), [], NODORA);
  assert.deepEqual(names(ev2), ['チャンタ']);
  assert.equal(han(ev2), 1);
});

test('ジュンチャン 2翻（A/K）はチャンタと重複しない', () => {
  const ev = evaluateWin(P('SA H2 D3 CK SK'), [], NODORA);
  assert.deepEqual(names(ev), ['ジュンチャン']);
  assert.equal(han(ev), 2);
});

test('フルハウス＋ジュンチャンは重ねがけ（3翻）', () => {
  const ev = evaluateWin(P('SA HA DA CK SK'), [], NODORA);
  assert.deepEqual(names(ev), ['ジュンチャン', 'フルハウス']);
  assert.equal(han(ev), 3);
});

test('ストレート 2翻、タンヤオと重ねがけ', () => {
  const ev = evaluateWin(P('S2 H3 D4 C5 S6'), [], NODORA);
  assert.deepEqual(names(ev), ['ストレート', 'タンヤオ']);
  assert.equal(han(ev), 3);
  const ev2 = evaluateWin(P('SA H2 D3 C4 S5'), [], NODORA);
  assert.deepEqual(names(ev2), ['ストレート']);
  assert.equal(han(ev2), 2);
});

test('ロイヤルストレート 4翻（ストレートと重複しない）', () => {
  const ev = evaluateWin(P('S10 HJ DQ CK SA'), [], NODORA);
  assert.deepEqual(names(ev), ['ロイヤルストレート']);
  assert.equal(han(ev), 4);
});

test('ストレートフラッシュ 6翻（ストレート・フラッシュと重複しない、タンヤオは重ねがけ）', () => {
  const ev = evaluateWin(P('H5 H6 H7 H8 H9'), [], NODORA);
  assert.deepEqual(names(ev), ['ストレートフラッシュ', 'タンヤオ']);
  assert.equal(han(ev), 7);
  const ev2 = evaluateWin(P('CA C2 C3 C4 C5'), [], NODORA);
  assert.deepEqual(names(ev2), ['ストレートフラッシュ']);
  assert.equal(han(ev2), 6);
});

test('ロイヤルストレートフラッシュ 10翻（下位役と重複しない）', () => {
  const ev = evaluateWin(P('S10 SJ SQ SK SA'), [], NODORA);
  assert.deepEqual(names(ev), ['ロイヤルストレートフラッシュ']);
  assert.equal(han(ev), 10);
});

test('フォーカードは役にならずアガれない', () => {
  assert.equal(evaluateWin(P('S7 H7 D7 C7 S9'), [], NODORA), null);
  assert.equal(isWinningShape(P('S7 H7 D7 C7 SK')), false);
});

test('フラッシュだけ（形なし）はアガれない', () => {
  assert.equal(evaluateWin(P('S2 S5 S9 SJ SK'), [], NODORA), null);
});

test('同じ手で複数の分解があるときは高い方を採用（ストレート優先）', () => {
  // 3-4-5-6-7 は ストレート(+タンヤオ) のみ。ペアなしなので形Aは不可
  const ev = evaluateWin(P('S3 H4 D5 C6 S7'), [], NODORA);
  assert.equal(ev.shape, 'B');
  // 5-5-5-6-6? → フルハウス. 4-5-6-6-6 → 順子456+66 or 刻子666+...（456+66 / 666+45×）
  const ev2 = evaluateWin(P('S4 H5 D6 C6 H6'), [], NODORA);
  assert.equal(han(ev2), 1); // タンヤオのみ
});

test('ストレートは門前のみ（鳴きありは形Aのみ）', () => {
  const melds = [{ type: 'run', cards: P('S2 H3 D4') }];
  // 鳴き 2-3-4 + 5,6 は ペアでないのでアガれない
  assert.equal(evaluateWin(P('C5 S6'), melds, NODORA), null);
  const ev = evaluateWin(P('C6 S6'), melds, NODORA);
  assert.ok(ev);
  assert.deepEqual(names(ev), ['タンヤオ']);
});

test('鳴いてもチャンタ1翻・ジュンチャン2翻は固定', () => {
  const m1 = [{ type: 'run', cards: P('S10 HJ DQ') }];
  assert.equal(evaluateWin(P('CK SK'), m1, NODORA).han, 1);
  const m2 = [{ type: 'run', cards: P('SQ HK DA') }];
  assert.equal(evaluateWin(P('CA SA'), m2, NODORA).han, 2);
  const m3 = [{ type: 'set', cards: P('SK HK DK') }];
  const ev = evaluateWin(P('CA HA'), m3, NODORA);
  assert.deepEqual(names(ev), ['ジュンチャン', 'フルハウス']);
});

test('ドラは表示牌の数字そのもの＋次の数字（マーク不問）', () => {
  assert.deepEqual(doraRanksOf(ind('H5')), [5, 6]);
  assert.equal(nextRank(13), 1);
  assert.deepEqual(doraRanksOf(ind('SK')), [13, 1]);
  const ev = evaluateWin(P('S3 H4 D5 C6 S6'), [], { doraInd: ind('H5'), uraInd: ind('C2') });
  // 5,6,6 → ドラ3、リーチしていないので裏なし
  assert.equal(ev.dora, 3);
  assert.equal(ev.ura, 0);
  assert.equal(ev.han, 1 + 3);
});

test('K表示ならA、Kがドラ（回り込み）', () => {
  const ev = evaluateWin(P('SA H2 D3 CK SK'), [], { doraInd: ind('HK') });
  assert.equal(ev.dora, 3); // A,K,K
  assert.equal(ev.han, 2 + 3);
});

test('裏ドラはリーチ和了のときだけ。表と同じ数字なら両方数える', () => {
  const ctx = { doraInd: ind('H8'), uraInd: ind('C8') };
  const noR = evaluateWin(P('S3 H4 D5 C8 S8'), [], { ...ctx, riichi: false });
  assert.equal(noR.dora, 2); assert.equal(noR.ura, 0);
  const r = evaluateWin(P('S3 H4 D5 C8 S8'), [], { ...ctx, riichi: true });
  assert.equal(r.dora, 2); assert.equal(r.ura, 2);
  assert.equal(r.han, 1 + 2 + 2);
});

test('親は×1.5で小数点以下切り捨て', () => {
  const a = evaluateWin(P('S3 H4 D5 C8 S8'), [], { ...NODORA, isDealer: true });
  assert.equal(a.han, 1); assert.equal(a.winScore, 1);
  const b = evaluateWin(P('S5 H5 D5 C8 S8'), [], { ...NODORA, isDealer: true });
  assert.equal(b.winScore, 3);
  const c = evaluateWin(P('S2 H3 D4 C5 S6'), [], { ...NODORA, isDealer: true });
  assert.equal(c.han, 3); assert.equal(c.winScore, 4);
  const d = evaluateWin(P('S10 SJ SQ SK SA'), [], { ...NODORA, isDealer: true });
  assert.equal(d.winScore, 15);
});

test('ロン/ツモの点数移動はゼロサム（ツモ端数は親から）', () => {
  assert.deepEqual(ronDeltas(1, 2, 4), [0, 4, -4, 0]);
  assert.deepEqual(tsumoDeltas(0, 0, 3), [3, -1, -1, -1]);
  // 子ツモ4: 親(0)が端数+1
  assert.deepEqual(tsumoDeltas(2, 0, 4), [-2, -1, 4, -1]);
  // 子ツモ5、親は3 → 3,0(まわって),1の順で端数
  assert.deepEqual(tsumoDeltas(2, 3, 5), [-2, -1, 5, -2]);
  // 親ツモ2: 親の次(1)から
  assert.deepEqual(tsumoDeltas(0, 0, 2), [2, -1, -1, 0]);
  for (let w = 0; w <= 30; w++) for (let s = 0; s < 4; s++) for (let dl = 0; dl < 4; dl++) {
    const d = tsumoDeltas(s, dl, w);
    assert.equal(d.reduce((a, b) => a + b, 0), 0);
    assert.equal(d[s], w);
  }
});

test('待ちの計算（ストレートの両面・ペア待ち）', () => {
  assert.deepEqual(waitRanks(P('S5 H6 D7 C8')), [4, 5, 8, 9]);
  // 5678: 4/9 でストレート、5/8 で順子+ペア
  assert.deepEqual(waitRanks(P('C9'), [{ type: 'run', cards: P('S2 H3 D4') }]), [9]);
});

// ---- 状態機械 ----
// presetDeck: 末尾から pop される順
function deckFor({ dora, ura, hands, wall }) {
  // 配り: dealer から 1枚ずつ4周（k周目, i=席）。pop順 = dora, ura, 配り16, その後 wall の先頭から引く
  const seq = [dora, ura];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) seq.push(hands[i][k]);
  seq.push(...wall);
  const used = new Set(seq.map((c) => c.id));
  if (used.size !== seq.length) throw new Error('duplicate card in spec');
  const rest = makeDeck().filter((c) => !used.has(c.id));
  return [...rest, ...seq.reverse()];
}

function setup(spec) {
  const g = new Game({ rng: makeRng(1) });
  g.startRound(deckFor(spec));
  return g;
}

test('配牌: 4枚ずつ配って親が1枚引く、山は34枚から', () => {
  const g = new Game({ rng: makeRng(5) });
  g.startRound();
  assert.equal(g.hands[0].length, 5);
  assert.equal(g.hands[1].length, 4);
  assert.equal(g.wall.length, 33);
  assert.equal(g.pending.kind, 'discard');
});

test('ロン成立と点数（子・タンヤオ1翻）', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S2 HJ DJ CJ'), P('S3 H4 D5 C8'), P('C2 C4 C6 C10'), P('D9 H10 HK H2')],
    wall: P('D8'),
  });
  // 親(0)は D8 を引いた。D8 を切れば席1がロン
  g.discard(0, 'D8');
  assert.equal(g.pending.kind, 'claims');
  assert.ok(g.pending.options[1].ron);
  g.claim(1, { type: 'ron' });
  assert.equal(g.pending.kind, 'roundEnd');
  assert.equal(g.result.type, 'ron');
  assert.equal(g.result.eval.han, 1);
  assert.deepEqual(g.scores, [9, 11, 10, 10]);
});

test('ツモ成立（親・フルハウス+タンヤオ 2翻×1.5=3）と端数なし配分', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S5 H5 D5 C8'), P('S3 H4 D6 C9'), P('C2 C4 C6 C10'), P('D9 H10 HK H2')],
    wall: P('S8'),
  });
  const ev = g.tsumoEval(0);
  assert.ok(ev);
  assert.equal(ev.winScore, 3);
  g.tsumo(0);
  assert.deepEqual(g.scores, [13, 9, 9, 9]);
  assert.equal(g.scores.reduce((a, b) => a + b), 4 * START_SCORE);
});

test('0翻アガリは点数移動なし', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('SA H2 D3 C8'), P('S4 H6 D6 C9'), P('C2 C4 C6 C10'), P('D9 D10 HK H7')],
    wall: P('S8'),
  });
  const ev = g.tsumoEval(0);
  assert.equal(ev.han, 0); assert.equal(ev.winScore, 0);
  g.tsumo(0);
  assert.deepEqual(g.scores, [10, 10, 10, 10]);
});

test('ポン: 2枚持っていれば誰でも、鳴いたら3枚を晒して1枚捨てる', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S2 HJ D4 C9'), P('S3 H4 D6 C10'), P('C7 D7 C6 CK'), P('D9 H10 HK H2')],
    wall: P('H7'),
  });
  g.discard(0, 'H7');
  assert.equal(g.pending.kind, 'claims');
  assert.ok(g.pending.options[2].pon);
  g.claim(2, { type: 'pon', cards: g.pending.options[2].pon[0] });
  assert.equal(g.pending.kind, 'discard');
  assert.equal(g.pending.seat, 2);
  assert.equal(g.pending.afterCall, true);
  assert.equal(g.melds[2].length, 1);
  assert.equal(g.melds[2][0].type, 'set');
  assert.equal(g.hands[2].length, 2);
  assert.equal(g.tsumoEval(2), null, '鳴いた直後はツモできない');
  assert.deepEqual(g.riichiOptions(2), [], '鳴いたらリーチ不可');
  g.discard(2, 'C13');
  assert.equal(g.hands[2].length, 1);
  assert.equal(g.pending.seat ?? 3, 3);
});

test('チー: 下家だけ、順子になる2枚で', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S2 HJ D4 C9'), P('S3 H4 D10 CK'), P('C3 S4 C6 C10'), P('D9 H10 HK H2')],
    wall: P('H5'),
  });
  g.discard(0, 'H5');
  assert.equal(g.pending.kind, 'claims');
  assert.ok(g.pending.options[1].chi, '下家はチーできる');
  assert.equal(g.pending.options[2]?.chi, undefined, '対面はチー不可');
  g.claim(1, { type: 'chi', cards: g.pending.options[1].chi[0] });
  if (g.pending.kind === 'claims') g.claim(2, { type: 'pass' });
  assert.equal(g.melds[1][0].type, 'run');
  assert.equal(g.pending.seat, 1);
});

test('ロンはポン・チーより優先', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S2 HJ DJ CJ'), P('S7 H7 D10 CK'), P('C3 D4 C5 S8'), P('D9 H10 HK H2')],
    wall: P('D8'),
  });
  g.discard(0, 'D8'); // 席1: なし(7,7)… 席2: 3-4-5 + 8 待ち → ロン
  assert.ok(g.pending.options[2].ron);
  g.claim(2, { type: 'ron' });
  if (g.pending.kind === 'claims') g.claim(1, { type: 'pass' });
  assert.equal(g.result.type, 'ron');
  assert.equal(g.result.winner, 2);
});

test('リーチ: 門前聴牌で宣言、その後はツモ切りのみ', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S3 H4 D5 C8'), P('S2 H6 D10 CK'), P('C2 D4 C6 C10'), P('D9 H10 HK H2')],
    wall: P('SJ HA DA S9 D2 S10'),
  });
  // 親は SJ を引いて 5枚。SJ を切ってリーチ（待ち 8）
  assert.ok(g.riichiOptions(0).includes('S11'));
  assert.ok(!g.riichiOptions(0).includes('S3'));
  assert.throws(() => g.discard(0, 'S3', { riichi: true }));
  g.discard(0, 'S11', { riichi: true });
  assert.equal(g.riichi[0], true);
  // 他家が順番に（ポン等が出たらパス）
  const pass = () => { while (g.pending.kind === 'claims') for (const s of Object.keys(g.pending.options)) if (!g.pending.decisions[s]) g.claim(Number(s), { type: 'pass' }); };
  pass(); g.discard(1, g.hands[1][0].id); pass();
  g.discard(2, g.hands[2][0].id); pass();
  g.discard(3, g.hands[3][0].id); pass();
  // 親に戻る。リーチ中は引いたカードしか捨てられない
  assert.equal(g.pending.seat, 0);
  assert.deepEqual(g.discardOptions(0), [g.drawn.id]);
});

test('フリテン: 自分の捨て札に待ちがあるとロンできない（ツモは可）', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S3 H4 D5 C8'), P('S2 H6 D10 CK'), P('C2 D4 C6 C10'), P('D9 H10 HK H2')],
    wall: P('S8'),
  });
  // 親は S8 を引いた（ツモアガリ可）が、あえて S3 を切る → 4,5,8,8 は待ち 3/6 … S3 を捨てたのでフリテン
  assert.ok(g.tsumoEval(0));
  g.discard(0, 'S3');
  assert.deepEqual(g.waits(0).sort((a, b) => a - b), [3, 6]);
  assert.equal(g.isFuriten(0), true);
});

test('リーチ後のロン見逃しは永久フリテン', () => {
  const g = new Game({ rng: makeRng(2) });
  g.startRound();
  g.riichi[1] = true;
  g.furitenPerm[1] = false;
  g.pending = { kind: 'claims', from: 0, card: makeCard('S', 5), options: { 1: { ron: { winScore: 0 } } }, decisions: {} };
  g.wall = [makeCard('S', 6)];
  g.claim(1, { type: 'pass' });
  assert.equal(g.furitenPerm[1], true);
});

test('流局: 山が尽きたら点数移動なし', () => {
  const g = new Game({ rng: makeRng(3) });
  g.startRound();
  let guard = 0;
  while (g.pending.kind !== 'roundEnd' && guard++ < 500) {
    if (g.pending.kind === 'discard') g.discard(g.pending.seat, g.discardOptions(g.pending.seat).at(-1));
    else if (g.pending.kind === 'claims') for (const s of Object.keys(g.pending.options)) if (!g.pending.decisions[s] && g.pending.kind === 'claims') g.claim(Number(s), { type: 'pass' });
  }
  assert.equal(g.pending.kind, 'roundEnd');
  assert.ok(['draw', 'ron', 'tsumo'].includes(g.result.type));
  if (g.result.type === 'draw') { assert.deepEqual(g.scores, [10, 10, 10, 10]); assert.equal(g.wall.length, 0); }
});

// ---- CPU同士の8局シミュレーション ----
export function simulateMatch(seed) {
  const g = new Game({ rng: makeRng(seed) });
  g.startRound();
  let steps = 0;
  while (g.pending.kind !== 'matchEnd') {
    if (++steps > 20000) throw new Error('stuck');
    const p = g.pending;
    if (p.kind === 'discard') cpuTurn(g, p.seat);
    else if (p.kind === 'claims') cpuClaims(g);
    else if (p.kind === 'roundEnd') {
      assert.equal(g.scores.reduce((a, b) => a + b, 0), 40);
      g.nextRound();
    }
  }
  return g;
}

test('CPU同士の8局シミュレーション 30試合: 例外なし・合計40点を保持', () => {
  const stat = { ron: 0, tsumo: 0, draw: 0, zero: 0, riichi: 0, calls: 0 };
  for (let seed = 1; seed <= 30; seed++) {
    const g = simulateMatch(seed);
    assert.equal(g.history.length, 8);
    assert.equal(g.scores.reduce((a, b) => a + b, 0), 40);
    const dealers = g.history.map((h) => h.dealer);
    assert.deepEqual(dealers, [0, 1, 2, 3, 0, 1, 2, 3]);
    for (const h of g.history) {
      stat[h.type]++;
      stat.riichi += h.riichiSeats.filter(Boolean).length;
      stat.calls += h.meldCount.reduce((x, y) => x + y, 0);
      if (h.eval && h.eval.winScore === 0) stat.zero++;
      if (h.eval) assert.equal(h.deltas[h.winner], h.eval.winScore);
    }
  }
  console.log('sim stats', JSON.stringify(stat));
  assert.ok(stat.ron + stat.tsumo > 0);
});
