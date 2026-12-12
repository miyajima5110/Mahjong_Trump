import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCards, evaluateWin, decompositions, isWinningShape, waitRanks, doraRanksOf, nextRank,
  countDora, tsumoDeltas, makeJoker, ronDeltas, Game, makeRng, makeDeck, makeCard, START_SCORE,
} from '../src/engine.js';
import { cpuTurn, cpuClaims, decideClaim, chooseDiscard, openWaitInfo, unseen } from '../src/ai.js';

const P = parseCards;
const names = (ev) => ev.yaku.map((y) => y.name).sort();
const han = (ev) => ev.han;
const ind = (s) => P(s)[0];
// ドラが乗らない表示牌（テスト用）
const NODORA = { doraInd: null, uraInd: null };

test('デッキは52枚＋ジョーカー2枚＝54枚・重複なし', () => {
  const d = makeDeck();
  assert.equal(d.length, 54);
  assert.equal(new Set(d.map((c) => c.id)).size, 54);
  assert.equal(d.filter((c) => c.joker).length, 2);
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

test('チャンタ 1翻（A/J/Q/K を面子と雀頭の両方に。10は含まない）', () => {
  const ev = evaluateWin(P('S10 HJ DQ CQ SQ'), [], NODORA);
  // 10-J-Q 順子 + Q Q ペア。10-J-Q にはJ/Qが含まれる
  assert.ok(names(ev).includes('チャンタ'));
  assert.equal(names(ev).includes('ジュンチャン'), false);
  const ev2 = evaluateWin(P('S9 H10 DJ CJ SJ'), [], NODORA);
  assert.deepEqual(names(ev2), ['チャンタ']);
  assert.equal(han(ev2), 1);
});

test('10はチャンタではなくタンヤオ（2〜10）', () => {
  // 8-9-10 順子 + 10 10 ペア：全部2〜10 → タンヤオ、チャンタではない
  const ev = evaluateWin(P('S8 H9 D10 C10 H10'), [], NODORA);
  assert.deepEqual(names(ev), ['タンヤオ']);
  assert.equal(han(ev), 1);
  // 8-9-10 + J J：Jを含むのでタンヤオではない。面子8-9-10にA/J/Q/Kがないのでチャンタでもない → 役なし
  const ev2 = evaluateWin(P('S8 H9 D10 CJ SJ'), [], NODORA);
  assert.deepEqual(names(ev2), ['役なし']);
  // 10-J-Q + 10 10 → Jを含むのでタンヤオではない。雀頭10はA/J/Q/Kではないのでチャンタでもない → 役なし
  const ev3 = evaluateWin(P('S10 HJ DQ C10 H10'), [], NODORA);
  assert.deepEqual(names(ev3), ['役なし']);
  // 9-10-J + J J → 面子にJ、雀頭J → チャンタ（タンヤオではない）
  const ev3b = evaluateWin(P('S9 H10 DJ CJ SJ'), [], NODORA);
  assert.deepEqual(names(ev3b), ['チャンタ']);
  // ジョーカーを10として当てはめても 2〜10
  const ev4 = evaluateWin(P('S8 H9 D10 C10 JK1'), [], NODORA);
  assert.ok(!names(ev4).includes('タンヤオ')); // ジョーカーを使うとタンヤオなし（t302u）
  assert.ok(!names(ev4).includes('チャンタ'));
  // ジョーカー: Q Q Q + J JK → J として使えば J J J + Q Q。5枚すべて A/J/Q/K なのでジュンチャン
  const ev5 = evaluateWin(P('SQ HQ DQ CJ JK1'), [], NODORA);
  assert.ok(names(ev5).includes('ジュンチャン'));
  assert.ok(!names(ev5).includes('チャンタ'));
});

test('ジュンチャン 2翻（旧: A-2-3 + K K はジュンチャンだったが、2・3 があるのでチャンタのみ）', () => {
  const ev = evaluateWin(P('SA H2 D3 CK SK'), [], NODORA);
  assert.deepEqual(names(ev), ['チャンタ']);
  assert.equal(han(ev), 1);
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
  assert.equal(ev.han, 1 + 3); // チャンタ1 + ドラ3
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
  assert.equal(g.wall.length, 35); // 54-2(表示牌)-16(配牌)=36、親が1枚引いて35
  assert.ok(!g.doraInd.joker && !g.uraInd.joker, '表示牌はジョーカー以外');
  const all = [...g.wall, ...g.hands.flat(), g.doraInd, g.uraInd];
  assert.equal(new Set(all.map((c) => c.id)).size, 54);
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
  assert.equal(g.result.eval.han, 3); // タンヤオ1 + 地和2（最初の1巡のロン）
  assert.ok(names(g.result.eval).includes('地和'));
  assert.deepEqual(g.scores, [7, 13, 10, 10]);
});

test('ツモ成立（親・フルハウス+タンヤオ 2翻×1.5=3）と端数なし配分', () => {
  const g = setup({
    dora: P('CQ')[0], ura: P('HQ')[0],
    hands: [P('S5 H5 D5 C8'), P('S3 H4 D6 C9'), P('C2 C4 C6 C10'), P('D9 H10 HK H2')],
    wall: P('S8'),
  });
  const ev = g.tsumoEval(0);
  assert.ok(ev);
  g.drawCount[0] = 2; // 天和(+2)を外して計算を確認
  const ev2 = g.tsumoEval(0);
  assert.equal(ev2.winScore, 3);
  assert.equal(ev.winScore, 6, '親の最初のツモは天和+2で 4翻×1.5=6');
  g.drawCount[0] = 2;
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
  g.drawCount[0] = 2; // 天和を外す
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


// ================= ジョーカー =================
test('表示牌にもジョーカーが出ることがある（54枚を混ぜて取る）', () => {
  const g = new Game({ rng: makeRng(77) });
  let jokerInd = 0;
  for (let i = 0; i < 400; i++) {
    g.startRound();
    const all = [...g.wall, ...g.hands.flat(), g.doraInd, g.uraInd];
    assert.equal(new Set(all.map((c) => c.id)).size, 54);
    if (g.doraInd.joker || g.uraInd.joker) jokerInd++;
  }
  assert.ok(jokerInd > 0, '表示牌にジョーカーが出る');
});

test('表示牌がジョーカーなら5枚全部がドラ（+5翻）', () => {
  const jk = makeJoker(1);
  const ev = evaluateWin(P('S3 H4 D5 C8 S8'), [], { doraInd: jk, uraInd: ind('C2') });
  assert.equal(ev.dora, 5);
  assert.equal(ev.ura, 0);
  assert.equal(ev.han, 1 + 5);
  // 手の中のジョーカーも数える
  const ev2 = evaluateWin(P('S3 H4 D5 C8 JK2'), [], { doraInd: jk });
  assert.equal(ev2.dora, 5);
  // 裏ドラ表示牌がジョーカー：リーチアガリのときだけ +5
  const noR = evaluateWin(P('S3 H4 D5 C8 S8'), [], { doraInd: ind('C2'), uraInd: jk, riichi: false });
  assert.equal(noR.ura, 0);
  const r = evaluateWin(P('S3 H4 D5 C8 S8'), [], { doraInd: ind('C2'), uraInd: jk, riichi: true });
  assert.equal(r.ura, 5);
  // 両方ジョーカーでリーチ → +10
  const both = evaluateWin(P('S3 H4 D5 C8 S8'), [], { doraInd: jk, uraInd: makeJoker(2), riichi: true });
  assert.equal(both.dora + both.ura, 10);
  // 鳴いた面子も含めて5枚
  const m = [{ type: 'run', cards: P('S3 H4 D5') }];
  assert.equal(evaluateWin(P('C8 S8'), m, { doraInd: jk }).dora, 5);
  assert.equal(countDora([makeJoker(2)], jk), 1);
});

test('ジョーカー: 面子＋雀頭の代わり（雀頭・順子・刻子）', () => {
  assert.ok(evaluateWin(P('S3 H4 D5 C8 JK1'), [], NODORA)); // 8のペア
  assert.ok(evaluateWin(P('S3 JK1 D5 C8 S8'), [], NODORA)); // 4の代わり
  const ev = evaluateWin(P('S8 H8 D8 C2 JK1'), [], NODORA); // 刻子+2のペア → フルハウス（ジョーカーありなのでタンヤオなし）
  assert.deepEqual(names(ev), ['フルハウス']);
  assert.equal(evaluateWin(P('S2 H5 D9 CJ JK1'), [], NODORA), null);
});

test('ジョーカー2枚', () => {
  const ev = evaluateWin(P('S3 H4 C6 JK1 JK2'), [], NODORA);
  assert.ok(ev);
  assert.ok(names(ev).includes('ストレート'), 'ストレートになるよう選ぶ');
  assert.equal(ev.han, 0); // ストレート2 - ジョーカー2枚
  assert.equal(evaluateWin(P('S3 H4 C9 JK1 JK2'), [], NODORA).han, 0); // 3-4-5 + 9のペア、ジョーカーありでタンヤオなし
  assert.equal(evaluateWin(P('S2 H6 CJ JK1 JK2'), [], NODORA), null);
});

test('ジョーカーはストレート・フラッシュ・ロイヤルにもなる（最高翻を選ぶ）', () => {
  const st = evaluateWin(P('S2 H3 D4 C6 JK1'), [], NODORA);
  assert.ok(names(st).includes('ストレート'));
  const sf = evaluateWin(P('H5 H6 H7 H9 JK1'), [], NODORA);
  assert.deepEqual(names(sf), ['ストレートフラッシュ']); // ジョーカーありなのでタンヤオなし
  const rsf = evaluateWin(P('S10 SJ SQ JK1 SA'), [], NODORA);
  assert.deepEqual(names(rsf), ['ロイヤルストレートフラッシュ']);
  assert.equal(rsf.han, 9); // 10-1
  const rsf2 = evaluateWin(P('S10 JK2 SQ JK1 SA'), [], NODORA);
  assert.equal(rsf2.han, 8); // 10-2
  assert.equal(rsf.jokerAs[0].rank, 13);
  assert.equal(rsf.jokerAs[0].suit, 'S');
});

test('ファイブカード 10翻（4枚＋ジョーカー / 3枚＋ジョーカー2枚）、フルハウスとは重複しない', () => {
  const a = evaluateWin(P('S7 H7 D7 C7 JK1'), [], NODORA);
  assert.deepEqual(names(a), ['ファイブカード']); // ジョーカーありなのでタンヤオなし
  assert.equal(a.han, 9); // 10-1
  const b = evaluateWin(P('SK HK DK JK1 JK2'), [], NODORA);
  assert.deepEqual(names(b), ['ジュンチャン', 'ファイブカード']);
  assert.equal(b.han, 10); // 12-2
  // 鳴いた刻子 + 同じ数字 + ジョーカー でもファイブカード
  const m = [{ type: 'set', cards: P('S9 H9 D9') }];
  const c = evaluateWin(P('C9 JK1'), m, NODORA);
  assert.ok(names(c).includes('ファイブカード'));
  const d = evaluateWin(P('JK1 JK2'), m, NODORA);
  assert.ok(names(d).includes('ファイブカード'));
});

test('フォーカード＋無関係な1枚は引き続きアガれない', () => {
  assert.equal(evaluateWin(P('S7 H7 D7 C7 S9'), [], NODORA), null);
  assert.equal(evaluateWin(P('S7 H7 D7 C7 SK'), [], NODORA), null);
});

test('ジョーカーはドラの数字に変化すればドラとして数える（t302u）', () => {
  const ev = evaluateWin(P('S5 H5 D5 C6 JK1'), [], { doraInd: ind('H5'), uraInd: ind('H5'), riichi: true });
  assert.equal(ev.jokerAs[0].rank, 6); // 5のペア（6はドラではない）か、5 として5枚目の5 → ドラになる5を選ぶ
  assert.equal(ev.dora, 4 + 1); // 5,5,5,6 + ジョーカー(5)
  assert.equal(ev.ura, 5);
  assert.equal(countDora([makeJoker(1)], ind('H5')), 0); // 変化前のジョーカーは数えない
});

test('ジョーカーがあると待ちが広がる', () => {
  // 3,4,5 + JK: 3〜5のペア待ち、2/6のストレート、どの数字でもJKと雀頭…
  const w = waitRanks(P('S3 H4 D5 JK1'));
  assert.equal(w.length, 13);
  assert.deepEqual(waitRanks(P('S2 H6 D10 JK1')), []);
  assert.deepEqual(waitRanks(P('S2 H2 D10 JK1')), [2, 8, 9, 10, 11, 12]);
});

// ---- ジョーカーと進行 ----
function giveTurn(g, seat, hand, drawn) {
  g.hands[seat] = hand; g.drawn = drawn; g.pending = { kind: 'discard', seat, afterCall: false };
}

test('捨てられたジョーカーでロンできる・ポン/チーはできない', () => {
  const g = new Game({ rng: makeRng(4) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  g.hands[1] = P('S3 H4 D5 C8');
  g.hands[2] = P('S9 H9 C2 C3');
  g.hands[3] = P('D9 H10 HK H2');
  giveTurn(g, 0, P('SA H6 DJ C7 JK1'), P('JK1')[0]);
  g.discard(0, 'JK1');
  assert.equal(g.pending.kind, 'claims');
  assert.ok(g.pending.options[1].ron);
  assert.equal(g.pending.options[2]?.pon, undefined);
  assert.equal(g.pending.options[1].chi, undefined);
});

test('フリテン（ジョーカーあり）: 手にジョーカーがあり待ちの数字を捨てているとロン不可', () => {
  const g = new Game({ rng: makeRng(5) });
  g.startRound();
  g.hands[1] = P('S2 H2 D10 JK1'); // 待ち 2・8・9・10・J・Q
  g.discards[1] = [{ card: P('C9')[0] }];
  assert.equal(g.isFuriten(1), true);
  g.discards[1] = [{ card: P('C7')[0] }];
  assert.equal(g.isFuriten(1), false);
  g.discards[1] = [{ card: makeJoker(2) }];
  assert.equal(g.isFuriten(1), true, 'ジョーカーを捨てていたら聴牌中はフリテン');
});

test('同巡内フリテン: ロンを見逃したら自分の番までロン不可、次の自分のツモで解除', () => {
  const g = new Game({ rng: makeRng(6) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  g.hands[1] = P('D9 H10 HK H2');
  g.hands[2] = P('S3 H4 D5 C8'); // 8待ち
  g.hands[3] = P('SA SJ C4 D2');
  giveTurn(g, 0, P('S2 H6 DJ C7 D8'), P('D8')[0]);
  g.discard(0, 'D8');
  assert.ok(g.pending.options[2].ron);
  for (const s of Object.keys(g.pending.options)) if (g.pending.kind === 'claims' && !g.pending.decisions[s]) g.claim(Number(s), { type: 'pass' });
  assert.equal(g.furitenTemp[2], true);
  assert.equal(g.isFuriten(2), true);
  // 席1が H8 を捨てても席2はロンできない
  giveTurn(g, 1, [...P('D9 H10 HK H2'), P('H8')[0]], P('H8')[0]);
  g.discard(1, 'H8');
  assert.ok(!(g.pending.options?.[2]?.ron));
  // 席2の番（ツモ）で解除
  if (g.pending.kind === 'claims') for (const s of Object.keys(g.pending.options)) if (g.pending.kind === 'claims' && !g.pending.decisions[s]) g.claim(Number(s), { type: 'pass' });
  assert.equal(g.pending.seat, 2);
  assert.equal(g.furitenTemp[2], false);
});

// ================= 状況役 =================
function passAll(g) {
  while (g.pending.kind === 'claims') for (const s of Object.keys(g.pending.options)) if (g.pending.kind === 'claims' && !g.pending.decisions[s]) g.claim(Number(s), { type: 'pass' });
}
// 全員の手をアガれない・鳴けない手に固定
function quietHands(g) {
  g.hands[1] = P('S2 H6 D10 CK'); g.hands[2] = P('C2 D4 C6 C10'); g.hands[3] = P('D9 H10 HQ H2');
}

test('ダブルリーチ +1翻（第一打でリーチ、それまでに鳴きなし）＋一発 +1翻', () => {
  const g = new Game({ rng: makeRng(8) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  quietHands(g);
  giveTurn(g, 0, P('S3 H4 D5 C8 SJ'), P('SJ')[0]);
  g.firstDiscardDone = [false, false, false, false];
  g.discard(0, 'S11', { riichi: true });
  assert.equal(g.doubleRiichi[0], true);
  assert.equal(g.ippatsu[0], true);
  passAll(g);
  // 席1 が S8 を捨てる → 席0 ロン（ダブルリーチ+一発+タンヤオ）
  giveTurn(g, 1, [...P('S2 H6 D10 CK'), P('S8')[0]], P('S8')[0]);
  g.discard(1, 'S8');
  assert.ok(g.pending.options[0].ron);
  const ev = g.pending.options[0].ron;
  assert.ok(names(ev).includes('ダブルリーチ'));
  assert.ok(names(ev).includes('一発'));
  assert.equal(ev.han, 1 + 1 + 1); // 親はすでに第一打を出しているので天和なし
});

test('ダブルリーチは先に鳴きがあると不成立', () => {
  const g = new Game({ rng: makeRng(9) });
  g.startRound();
  quietHands(g);
  g.anyCall = true;
  g.firstDiscardDone = [false, false, false, false];
  giveTurn(g, 0, P('S3 H4 D5 C8 SJ'), P('SJ')[0]);
  g.discard(0, 'S11', { riichi: true });
  assert.equal(g.doubleRiichi[0], false);
});

test('ダブルリーチは第一打以外では不成立', () => {
  const g = new Game({ rng: makeRng(10) });
  g.startRound();
  quietHands(g);
  g.firstDiscardDone[0] = true;
  giveTurn(g, 0, P('S3 H4 D5 C8 SJ'), P('SJ')[0]);
  g.discard(0, 'S11', { riichi: true });
  assert.equal(g.doubleRiichi[0], false);
  assert.equal(g.ippatsu[0], true);
});

test('一発: 鳴きが入ると消える', () => {
  const g = new Game({ rng: makeRng(11) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  quietHands(g);
  g.hands[2] = P('C7 D7 C6 CK');
  giveTurn(g, 0, P('S3 H4 D5 C8 H7'), P('H7')[0]);
  g.firstDiscardDone[0] = true;
  g.discard(0, 'H7', { riichi: true });
  assert.ok(g.pending.options[2].pon);
  g.claim(2, { type: 'pon', cards: g.pending.options[2].pon[0] });
  passAll(g);
  assert.equal(g.ippatsu[0], false);
});

test('一発: 1巡すぎる（自分の次の打牌）と消える', () => {
  const g = new Game({ rng: makeRng(12) });
  g.startRound();
  quietHands(g);
  g.firstDiscardDone[0] = true;
  giveTurn(g, 0, P('S3 H4 D5 C8 SJ'), P('SJ')[0]);
  g.discard(0, 'S11', { riichi: true });
  assert.equal(g.ippatsu[0], true);
  giveTurn(g, 0, [...P('S3 H4 D5 C8'), P('HQ')[0]], P('HQ')[0]);
  g.discard(0, 'H12');
  assert.equal(g.ippatsu[0], false);
});

test('一発ツモ（リーチ後の最初のツモ）', () => {
  const g = new Game({ rng: makeRng(13) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  quietHands(g);
  g.firstDiscardDone[0] = true;
  giveTurn(g, 0, P('S3 H4 D5 C8 SJ'), P('SJ')[0]);
  g.discard(0, 'S11', { riichi: true });
  passAll(g);
  giveTurn(g, 0, [...P('S3 H4 D5 C8'), P('H8')[0]], P('H8')[0]);
  const ev = g.tsumoEval(0);
  assert.ok(names(ev).includes('一発'));
  assert.ok(!names(ev).includes('ダブルリーチ'));
});

test('海底摸月: 最後の1枚でツモ +1翻', () => {
  const g = new Game({ rng: makeRng(14) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  g.wall = [];
  g.drawCount[0] = 3; // 天和ではない
  giveTurn(g, 0, P('S3 H4 D5 C8 S8'), P('S8')[0]);
  const ev = g.tsumoEval(0);
  assert.deepEqual(names(ev), ['タンヤオ', '海底摸月', '門前ツモ']);
  assert.equal(ev.han, 2);
  g.wall = [P('D2')[0]];
  assert.ok(!names(g.tsumoEval(0)).includes('海底摸月'));
});

test('河底撈魚: 最後のツモの後の捨て札でロン +1翻', () => {
  const g = new Game({ rng: makeRng(15) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  quietHands(g);
  g.hands[1] = P('S3 H4 D5 C8');
  g.wall = [];
  giveTurn(g, 0, P('S2 H6 DJ C7 D8'), P('D8')[0]);
  g.discard(0, 'D8');
  const ev = g.pending.options[1].ron;
  assert.ok(names(ev).includes('河底撈魚'));
  g.claim(1, { type: 'ron' });
  passAll(g);
  assert.equal(g.result.type, 'ron');
  assert.ok(names(g.result.eval).includes('河底撈魚'));
});

test('天和: 親が局の最初のツモでアガると +2翻', () => {
  const g = new Game({ rng: makeRng(21) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  giveTurn(g, 0, P('S3 H4 D5 C8 S8'), P('S8')[0]);
  g.drawCount = [1, 0, 0, 0];
  const ev = g.tsumoEval(0);
  assert.ok(names(ev).includes('天和'));
  assert.equal(ev.han, 1 + 2);
  // 親の2回目のツモでは付かない
  g.drawCount[0] = 2;
  assert.ok(!names(g.tsumoEval(0)).includes('天和'));
});

test('地和: 子が自分の最初のツモでアガると +2翻、それまでに鳴きがあれば不成立', () => {
  const g = new Game({ rng: makeRng(22) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  giveTurn(g, 1, P('S3 H4 D5 C8 S8'), P('S8')[0]);
  g.drawCount = [1, 1, 0, 0];
  g.anyCall = false;
  const ev = g.tsumoEval(1);
  assert.ok(names(ev).includes('地和'));
  assert.ok(!names(ev).includes('天和'));
  assert.equal(ev.han, 3);
  g.anyCall = true;
  assert.ok(!names(g.tsumoEval(1)).includes('地和'));
  g.anyCall = false;
  g.drawCount[0] = 2; // 親の2回目のツモ以降は最初の1巡ではない
  assert.ok(!names(g.tsumoEval(1)).includes('地和'));
});

test('地和: 実際の進行で、最初のツモ前にポンが入ると消える', () => {
  const g = new Game({ rng: makeRng(23) });
  g.startRound();
  // 親の最初のツモで天和にならない手にしておく
  g.hands[0] = P('S2 H6 DJ C7 SK');
  g.hands[1] = P('C7 D7 C2 C3');
  const pass = () => { while (g.pending.kind === 'claims') for (const s of Object.keys(g.pending.options)) if (g.pending.kind === 'claims' && !g.pending.decisions[s]) g.claim(Number(s), { type: 'pass' }); };
  const c = g.hands[0].find((x) => x.rank === 7);
  if (c) {
    g.discard(0, c.id);
    if (g.pending.kind === 'claims' && g.pending.options[1]?.pon) {
      g.claim(1, { type: 'pon', cards: g.pending.options[1].pon[0] });
      pass();
      assert.equal(g.anyCall, true);
    }
  }
});

test('ロイヤルストレート 4翻（ジョーカーでも成立）', () => {
  const ev = evaluateWin(P('S10 HJ DQ CK JK1'), [], NODORA);
  assert.deepEqual(names(ev), ['ロイヤルストレート']);
  assert.equal(han(ev), 3); // 4-1
  const ev2 = evaluateWin(P('S10 HJ JK2 CK JK1'), [], NODORA);
  assert.ok(names(ev2).includes('ロイヤルストレート'));
});

// ================= 今回の追加 =================
const W = (hand, win, melds = [], ctx = {}) => { const h = P(hand); return evaluateWin(h, melds, { ...NODORA, ...ctx, winCard: h.find((c) => c.id === P(win)[0].id) ?? P(win)[0] }); };

test('平和: 両面待ち＋雀頭2〜10で成立（0翻、タンヤオ等とは併記）', () => {
  assert.deepEqual(names(W('SA H2 D3 C9 S9', 'SA')), ['平和']); // 役なしの代わりに平和
  assert.equal(W('SA H2 D3 C9 S9', 'SA').han, 0);
  assert.deepEqual(names(W('S3 H4 D5 C8 S8', 'S3')), ['タンヤオ', '平和']);
  assert.deepEqual(names(W('S3 H4 D5 C8 S8', 'D5')), ['タンヤオ', '平和']);
  assert.deepEqual(names(W('S2 H3 D4 C8 S8', 'D4')), ['タンヤオ', '平和']); // 2-3-4 の 2 か 4 あがり
  assert.deepEqual(names(W('S8 H9 D10 C5 S5', 'S8')), ['タンヤオ', '平和']);
});

test('平和: カンチャン・ペンチャン・雀頭あがり・雀頭A/K・鳴きは不成立', () => {
  assert.ok(!names(W('S3 H4 D5 C8 S8', 'H4')).includes('平和')); // カンチャン
  assert.ok(!names(W('SA H2 D3 C6 S6', 'D3')).includes('平和')); // ペンチャン A-2 で 3
  assert.ok(!names(W('SQ HK DA C6 S6', 'DA')).includes('平和')); // ペンチャン Q-K で A
  assert.ok(!names(W('S3 H4 D5 C8 S8', 'C8')).includes('平和')); // 雀頭あがり
  assert.ok(!names(W('S3 H4 D5 CA HA', 'S3')).includes('平和')); // 雀頭A
  assert.ok(!names(W('S3 H4 D5 CK SK', 'D5')).includes('平和')); // 雀頭K
  assert.ok(!names(W('C8 S8', 'C8', [{ type: 'run', cards: P('S3 H4 D5') }])).includes('平和'));
  assert.equal(W('C6 S7', 'C6', [{ type: 'run', cards: P('S3 H4 D5') }]), null);
  assert.ok(!names(W('S5 H5 D5 C8 S8', 'S5')).includes('平和')); // フルハウス
  assert.ok(!names(W('S3 H4 D5 C6 S7', 'S3')).includes('平和')); // ストレート
});

test('ジョーカー使用: 1枚につき -1翻（0未満にはしない）', () => {
  const st = evaluateWin(P('S2 H3 D4 C6 JK1'), [], NODORA); // ストレート2（ジョーカーありでタンヤオなし）-1
  assert.ok(names(st).includes('ストレート'));
  assert.equal(st.han, 1);
  const z = evaluateWin(P('SA H2 D3 C9 JK1'), [], NODORA); // 役なし0-1 → 0
  assert.equal(z.han, 0); assert.equal(z.jokerPenalty, 0); assert.equal(z.jokers, 1);
  const d = evaluateWin(P('SA H2 D3 C9 JK1'), [], { doraInd: ind('S9') }); // ドラ: 9 と、9 に変化したジョーカー → 2 - 1 = 1
  assert.equal(d.dora, 2); assert.equal(d.han, 1);
  const f1 = evaluateWin(P('S7 H7 D7 C7 JK1'), [], NODORA);
  assert.equal(f1.han, 9); assert.equal(f1.jokerPenalty, 1); // ファイブカード10、タンヤオなし
  const f2 = evaluateWin(P('SK HK DK JK1 JK2'), [], NODORA);
  assert.equal(f2.han, 10); assert.equal(f2.jokerPenalty, 2);
  const nj = evaluateWin(P('S2 H3 D4 C5 S6'), [], NODORA);
  assert.equal(nj.han, 3); assert.equal(nj.jokers, 0);
});

test('天和・地和: 最初の1巡のロンでも成立', () => {
  const g = new Game({ rng: makeRng(31) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  // 親(0)が捨て、子(1)が捨て → 親(0)がロン = 天和
  quietHands(g);
  g.hands[0] = P('S3 H4 D5 C8');
  g.hands[1] = P('S2 H6 D10 CK');
  giveTurn(g, 1, [...P('S2 H6 D10 CK'), P('S8')[0]], P('S8')[0]);
  g.drawCount = [1, 1, 0, 0];
  g.discard(1, 'S8');
  assert.ok(g.pending.options[0]?.ron);
  assert.ok(names(g.pending.options[0].ron).includes('天和'));
  assert.ok(!names(g.pending.options[0].ron).includes('地和'));
});

test('地和ロン: 最初の1巡で子がロン +2、2巡目は不成立、鳴きで不成立', () => {
  const mk = () => {
    const g = new Game({ rng: makeRng(32) });
    g.startRound();
    g.doraInd = ind('C12'); g.uraInd = ind('H12');
    quietHands(g);
    g.hands[2] = P('S3 H4 D5 C8');
    return g;
  };
  let g = mk();
  giveTurn(g, 1, [...P('S2 H6 D10 CK'), P('S8')[0]], P('S8')[0]);
  g.drawCount = [1, 1, 0, 0];
  g.discard(1, 'S8');
  assert.ok(names(g.pending.options[2].ron).includes('地和'));
  assert.equal(g.pending.options[2].ron.han, 1 + 2);
  g = mk();
  giveTurn(g, 1, [...P('S2 H6 D10 CK'), P('S8')[0]], P('S8')[0]);
  g.drawCount = [2, 2, 1, 1];
  g.discard(1, 'S8');
  assert.ok(!names(g.pending.options[2].ron).includes('地和'));
  g = mk();
  giveTurn(g, 1, [...P('S2 H6 D10 CK'), P('S8')[0]], P('S8')[0]);
  g.drawCount = [1, 1, 0, 0];
  g.anyCall = true;
  g.discard(1, 'S8');
  assert.ok(!names(g.pending.options[2].ron).includes('地和'));
});

// ---- 一発ツモ ----
function riichiThenTsumo({ humanSeat = 0, call = false, secondDraw = false } = {}) {
  const g = new Game({ rng: makeRng(41) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  const S = humanSeat;
  const order = [1, 2, 3].map((i) => (S + i) % 4);
  for (let s = 0; s < 4; s++) g.hands[s] = P('S2 H6 D10 CK');
  if (call) g.hands[order[1]] = P('C7 D7 C2 C3');
  g.hands[S] = P('S3 H4 D5 C8 SJ'); g.drawn = P('SJ')[0];
  g.pending = { kind: 'discard', seat: S, afterCall: false };
  g.firstDiscardDone = [true, true, true, true];
  g.drawCount = [3, 3, 3, 3];
  g.discard(S, 'S11', { riichi: true });
  passAll(g);
  // 他家3人の番
  const draws = call ? ['H7', 'S4', 'D4'] : ['C4', 'D4', 'H9'];
  for (let k = 0; k < 3; k++) {
    const s = order[k];
    if (g.pending.kind !== 'discard' || g.pending.seat !== s) throw new Error('unexpected turn ' + JSON.stringify(g.pending.kind) + g.pending.seat);
    g.hands[s] = [...g.hands[s], P(draws[k])[0]]; g.drawn = P(draws[k])[0];
    // CPUの判断で捨てる（鳴きはしない想定）
    g.discard(s, draws[k]);
    if (call && k === 0) {
      if (g.pending.kind !== 'claims' || !g.pending.options[order[1]]?.pon) throw new Error('pon expected');
      g.claim(order[1], { type: 'pon', cards: g.pending.options[order[1]].pon[0] });
      passAll(g);
      g.discard(order[1], 'C2'); // ポンした人が1枚捨てる
      passAll(g);
      k++; // order[1] は鳴いたので通常のツモはない
      continue;
    }
    passAll(g);
  }
  if (g.pending.kind !== 'discard' || g.pending.seat !== S) throw new Error('not back to riichi player');
  g.hands[S] = [...P('S3 H4 D5 C8'), P('H8')[0]]; g.drawn = P('H8')[0];
  if (secondDraw) {
    g.hands[S] = [...P('S3 H4 D5 C8'), P('H9')[0]]; g.drawn = P('H9')[0];
    g.discard(S, 'H9');
    passAll(g);
    for (let k = 0; k < 3; k++) {
      const s = order[k];
      g.hands[s] = [...g.hands[s], P('D2')[0]]; g.drawn = P('D2')[0];
      g.discard(s, g.hands[s].at(-1).id === 'D2' ? 'D2' : g.hands[s].at(-1).id);
      passAll(g);
    }
    g.hands[S] = [...P('S3 H4 D5 C8'), P('H8')[0]]; g.drawn = P('H8')[0];
  }
  return g;
}

test('一発ツモ: リーチ後の最初のツモでアガると一発（人間=席0）', () => {
  const g = riichiThenTsumo({ humanSeat: 0 });
  const ev = g.tsumoEval(0);
  assert.ok(ev);
  assert.ok(names(ev).includes('一発'), JSON.stringify(names(ev)));
  g.tsumo(0);
  assert.ok(names(g.result.eval).includes('一発'));
});

test('一発ツモ: CPU（席2）でも一発', () => {
  const g = riichiThenTsumo({ humanSeat: 2 });
  const ev = g.tsumoEval(2);
  assert.ok(names(ev).includes('一発'), JSON.stringify(names(ev)));
});

test('一発ツモ: 途中でポンが入ると消える', () => {
  const g = riichiThenTsumo({ humanSeat: 0, call: true });
  const ev = g.tsumoEval(0);
  assert.ok(ev);
  assert.ok(!names(ev).includes('一発'), JSON.stringify(names(ev)));
});

test('一発: リーチ後の最初のツモを見送って捨てると、その後は一発なし', () => {
  const g = riichiThenTsumo({ humanSeat: 0, secondDraw: true });
  const ev = g.tsumoEval(0);
  assert.ok(ev);
  assert.ok(!names(ev).includes('一発'), JSON.stringify(names(ev)));
});

// ================= 役なしアガリ不可 =================
test('役なしアガリ不可: 門前ダマのロンは役がなければ不可、門前ツモ・リーチ・平和なら可', () => {
  const h = P('SA H2 D3 C9 S9'); // A-2-3 + 9,9 : 役なしの形
  // ロン（ダマ）: 9 で雀頭あがり → 役なし → 不可
  assert.equal(evaluateWin(h, [], { ...NODORA, winCard: P('C9')[0], tsumo: false, enforceYaku: true }), null);
  // 門前ツモ → 門前ツモ 0翻で可
  const ts = evaluateWin(h, [], { ...NODORA, winCard: P('C9')[0], tsumo: true, enforceYaku: true });
  assert.ok(ts); assert.deepEqual(names(ts), ['門前ツモ']); assert.equal(ts.han, 0);
  // リーチ → リーチ 0翻で可
  const ri = evaluateWin(h, [], { ...NODORA, riichi: true, winCard: P('C9')[0], tsumo: false, enforceYaku: true });
  assert.ok(ri); assert.ok(names(ri).includes('リーチ'));
  // ドラだけでも役にはならない
  assert.equal(evaluateWin(h, [], { doraInd: ind('C9'), winCard: P('C9')[0], tsumo: false, enforceYaku: true }), null);
  // 平和（両面）ならダマのロンでも可
  const pf = evaluateWin(h, [], { ...NODORA, winCard: P('SA')[0], tsumo: false, enforceYaku: true });
  assert.ok(pf); assert.deepEqual(names(pf), ['平和']);
});

test('役なしアガリ不可: 鳴いた手は役がなければツモもロンも不可、役があれば可', () => {
  const m = [{ type: 'run', cards: P('SA H2 D3') }];
  const h = P('C9 S9');
  assert.equal(evaluateWin(h, m, { ...NODORA, winCard: P('C9')[0], tsumo: true, enforceYaku: true }), null);
  assert.equal(evaluateWin(h, m, { ...NODORA, winCard: P('C9')[0], tsumo: false, enforceYaku: true }), null);
  // 海底なら可
  const ht = evaluateWin(h, m, { ...NODORA, winCard: P('C9')[0], tsumo: true, haitei: true, enforceYaku: true });
  assert.ok(ht); assert.ok(names(ht).includes('海底摸月'));
  // タンヤオがあれば可
  const ty = evaluateWin(P('C8 S8'), [{ type: 'run', cards: P('S3 H4 D5') }], { ...NODORA, tsumo: true, enforceYaku: true });
  assert.ok(ty); assert.deepEqual(names(ty), ['タンヤオ']);
});

test('役なしアガリ不可: 実際の進行で、ダマの役なしロンは選択肢に出ない', () => {
  const g = new Game({ rng: makeRng(51) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  quietHands(g);
  g.hands[1] = P('SA H2 D3 C9'); // 9 待ち（雀頭）、役なし
  g.drawCount = [2, 2, 1, 1]; // 最初の1巡ではない（地和なし）
  giveTurn(g, 0, P('S5 H7 DJ C4 C9'), P('C9')[0]);
  g.discard(0, 'C9');
  assert.ok(!(g.pending.options?.[1]?.ron), 'ダマ役なしロンは不可');
  // リーチしていれば可
  const g2 = new Game({ rng: makeRng(52) });
  g2.startRound();
  g2.doraInd = ind('C12'); g2.uraInd = ind('H12');
  quietHands(g2);
  g2.hands[1] = P('SA H2 D3 C9');
  g2.riichi[1] = true;
  g2.drawCount = [2, 2, 1, 1];
  giveTurn(g2, 0, P('S5 H7 DJ C4 C9'), P('C9')[0]);
  g2.discard(0, 'C9');
  assert.ok(g2.pending.options?.[1]?.ron, 'リーチなら可');
});

test('役なしアガリ不可: 門前の役なしでもツモなら可（門前ツモ）', () => {
  const g = new Game({ rng: makeRng(53) });
  g.startRound();
  g.doraInd = ind('C12'); g.uraInd = ind('H12');
  g.drawCount = [2, 2, 2, 2];
  giveTurn(g, 0, P('SA H2 D3 C9 S9'), P('S9')[0]);
  const ev = g.tsumoEval(0);
  assert.ok(ev); assert.deepEqual(names(ev), ['門前ツモ']);
  g.tsumo(0);
  assert.deepEqual(g.scores, [10, 10, 10, 10]);
});

// ================= 親続行（連荘） =================
function endWith(g, winner) {
  // 局を強制終了させる（winner=null は流局）
  if (winner === null) g._finish({ type: 'draw', winner: null, from: null, eval: null, deltas: [0, 0, 0, 0] });
  else g._finish({ type: 'tsumo', winner, from: null, card: null, eval: null, deltas: [0, 0, 0, 0] });
}

test('連荘: 親のツモで親続行、局は進まず本場+1', () => {
  const g = new Game({ rng: makeRng(61) });
  g.startRound();
  endWith(g, 0);
  assert.equal(g.result.renchan, true);
  g.nextRound();
  assert.equal(g.round, 0); assert.equal(g.dealer, 0); assert.equal(g.honba, 1);
});

test('連荘: 親のロンでも親続行', () => {
  const g = new Game({ rng: makeRng(62) });
  g.startRound();
  g._finish({ type: 'ron', winner: 0, from: 2, card: null, eval: null, deltas: [0, 0, 0, 0] });
  assert.equal(g.result.renchan, true);
  g.nextRound();
  assert.equal(g.round, 0); assert.equal(g.dealer, 0); assert.equal(g.honba, 1);
});

test('連荘: 連続すると本場 0→1→2', () => {
  const g = new Game({ rng: makeRng(63) });
  g.startRound();
  assert.equal(g.honba, 0);
  endWith(g, 0); g.nextRound(); assert.equal(g.honba, 1);
  endWith(g, 0); g.nextRound(); assert.equal(g.honba, 2);
  assert.equal(g.round, 0); assert.equal(g.dealer, 0);
});

test('子のアガリで局が進み、親交代、本場0に戻る', () => {
  const g = new Game({ rng: makeRng(64) });
  g.startRound();
  endWith(g, 0); g.nextRound(); assert.equal(g.honba, 1);
  endWith(g, 2);
  assert.equal(g.result.renchan, false);
  g.nextRound();
  assert.equal(g.round, 1); assert.equal(g.dealer, 1); assert.equal(g.honba, 0);
});

test('流局で局が進み、親交代、本場0に戻る', () => {
  const g = new Game({ rng: makeRng(65) });
  g.startRound();
  endWith(g, 0); g.nextRound(); assert.equal(g.honba, 1);
  endWith(g, null);
  assert.equal(g.result.renchan, false);
  g.nextRound();
  assert.equal(g.round, 1); assert.equal(g.dealer, 1); assert.equal(g.honba, 0);
});

test('8局目: 親アガリなら続行、子アガリなら終了', () => {
  const g = new Game({ rng: makeRng(66) });
  g.startRound();
  for (let i = 0; i < 7; i++) { endWith(g, (g.dealer + 1) % 4); g.nextRound(); }
  assert.equal(g.round, 7);
  const d = g.dealer;
  endWith(g, d);
  g.nextRound();
  assert.equal(g.pending.kind, 'discard');
  assert.equal(g.round, 7); assert.equal(g.dealer, d); assert.equal(g.honba, 1);
  endWith(g, (d + 1) % 4);
  g.nextRound();
  assert.equal(g.pending.kind, 'matchEnd');
});

test('8局目: 流局なら終了', () => {
  const g = new Game({ rng: makeRng(67) });
  g.startRound();
  for (let i = 0; i < 7; i++) { endWith(g, (g.dealer + 1) % 4); g.nextRound(); }
  endWith(g, null);
  g.nextRound();
  assert.equal(g.pending.kind, 'matchEnd');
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
    assert.ok(g.history.length >= 8);
    assert.equal(g.scores.reduce((a, b) => a + b, 0), 40);
    // 親は、親がアガらなかったときだけ次へ進む
    let d = 0;
    for (const h of g.history) { assert.equal(h.dealer, d); if (!h.renchan) d = (d + 1) % 4; }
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

// ---- t298u: 門前ツモは鳴くと消滅 / CPUはアガれない状態が確定するなら鳴かない ----

test('門前ツモ: 門前のツモなら役になるが、鳴いた手では消滅する（ドラだけでも不可）', () => {
  const closed = evaluateWin(P('C9 S9 SA H2 D3'), [], { winCard: P('S9')[0], tsumo: true, enforceYaku: true });
  assert.ok(names(closed).includes('門前ツモ'));
  const meldChi = [{ type: 'run', cards: P('SA H2 D3') }];
  for (const m of [meldChi]) {
    assert.equal(evaluateWin(P('C9 S9'), m, { winCard: P('S9')[0], tsumo: true, enforceYaku: true }), null);
    // ドラが乗っていても役にはならない
    assert.equal(evaluateWin(P('C9 S9'), m, { winCard: P('S9')[0], tsumo: true, enforceYaku: true, doraInd: P('C8')[0] }), null);
    // ロンでも同様
    assert.equal(evaluateWin(P('C9 S9'), m, { winCard: P('S9')[0], tsumo: false, enforceYaku: true }), null);
  }
});

function claimSetup(h1, draw, extra = {}) {
  const g = new Game({ rng: makeRng(1) });
  g.startRound(deckFor({
    dora: P(extra.dora || 'CK')[0], ura: P('H9')[0],
    hands: [P('SK HQ CA DA'), P(h1), P('HA H8 D6 C11'), P('DQ D8 C6 H11')],
    wall: [P(draw)[0], ...P((extra.wall || []).join(' '))],
  }));
  g.discard(0, P(draw)[0].id);
  assert.equal(g.pending.kind, 'claims');
  return g;
}
function finishCall(g, seat, d) {
  g.claim(seat, d);
  for (const s of [0, 1, 2, 3]) if (g.pending.kind === 'claims' && g.pending.options[s] && !g.pending.decisions[s]) g.claim(s, { type: 'pass' });
}

test('CPU: 鳴いた後に役のある待ちが残らないチーはしない（9-10-J に 5・7 / 2-3-4 に A・K）', () => {
  for (const [h1, draw] of [['S9 C10 C5 D7', 'DJ'], ['S2 C3 SA HK', 'D4']]) {
    const g = claimSetup(h1, draw);
    assert.ok(g.pending.options[1] && g.pending.options[1].chi, h1);
    assert.equal(decideClaim(g, 1, g.pending.options[1]).type, 'pass', h1);
  }
});

test('CPU: フルハウスのポン、2-3-4 チーで 5 を残してタンヤオ待ちになるなら鳴き、役のない方を捨てる', () => {
  const gp = claimSetup('S7 H7 D7 C12', 'C7');
  let dp = decideClaim(gp, 1, gp.pending.options[1]);
  if (dp.type === 'pass') dp = { type: 'pon', cards: gp.pending.options[1].pon[0] }; // 見送っても、鳴いた場合の捨て方を確認
  finishCall(gp, 1, dp);
  assert.equal(gp.pending.afterCall, true);
  assert.equal(chooseDiscard(gp, 1).cardId, 'C12');

  const gc = claimSetup('S2 H3 C5 DK', 'D4');
  const dc = decideClaim(gc, 1, gc.pending.options[1]);
  assert.equal(dc.type, 'chi');
  finishCall(gc, 1, dc);
  assert.deepEqual(gc.hands[1].map((c) => c.id).sort(), ['C5', 'D13']);
  assert.equal(chooseDiscard(gc, 1).cardId, 'D13');
});

test('CPU: 役つきの待ちがあっても、その待ちが全部見えている（残り0枚）なら鳴かない', () => {
  // 7 をポンすると D7 単騎（フルハウス）。残りの 7 は D7 自身で、ジョーカー2枚も見えていれば待ちは0枚
  const live = claimSetup('S7 H7 D7 C12', 'C7');
  assert.ok(['pon', 'pass'].includes(decideClaim(live, 1, live.pending.options[1]).type));
  assert.ok(openWaitInfo(live, 1, P('D7')[0], [{ type: 'set', cards: P('S7 H7 C7') }], unseen(live, 1)).liveOuts > 0);
  const dead = claimSetup('S7 H7 D7 C12', 'C7', { dora: 'JK1' });
  dead.discards[2].push({ card: P('JK2')[0], riichi: false });
  assert.equal(decideClaim(dead, 1, dead.pending.options[1]).type, 'pass');
});

// ---- t299u: 天和・地和は自分の最初の番を終えたら不成立 / ジュンチャンは5枚すべて A/J/Q/K ----
const passClaims = (g) => { while (g.pending.kind === 'claims') for (const s of Object.keys(g.pending.options)) if (g.pending.kind === 'claims' && !g.pending.decisions[s]) g.claim(Number(s), { type: 'pass' }); };
function realGame({ hands, draws, dora = 'CK' }) {
  // draws: 山から引く順（親の最初のツモから）
  const g = new Game({ rng: makeRng(3) });
  g.startRound(deckFor({ dora: P(dora)[0], ura: P('H9')[0], hands: hands.map((h) => P(h)), wall: P(draws.join(' ')) }));
  return g;
}
const disc = (g, seat, id, riichi = false) => { g.discard(seat, id, { riichi }); passClaims(g); };

test('t299u 天和: 親の最初のツモでツモアガリ → 天和', () => {
  const g = realGame({ hands: ['S3 H4 D5 C8', 'S2 H6 D10 C12', 'C2 D4 C6 C10', 'D9 S10 HQ H2'], draws: ['S8', 'C5', 'C7'] });
  assert.equal(g.discards[0].length, 0);
  const ev = g.tsumoEval(0);
  assert.ok(names(ev).includes('天和'));
});

test('t299u 天和: 親が第一打（リーチ）した後、次の人の第一打でロン → 天和なし', () => {
  const g = realGame({ hands: ['S3 H4 D5 C8', 'S2 H6 D10 C12', 'C2 D4 C6 C10', 'D9 S10 HQ H2'], draws: ['S11', 'S8', 'C7'] });
  g.discard(0, 'S11', { riichi: true });
  passClaims(g);
  assert.equal(g.discards[0].length, 1);
  assert.equal(g.pending.kind, 'discard'); assert.equal(g.pending.seat, 1);
  g.discard(1, 'S8');
  assert.ok(g.pending.options[0]?.ron);
  const n = names(g.pending.options[0].ron);
  assert.ok(!n.includes('天和'));
  assert.ok(n.includes('ダブルリーチ'));
});

test('t299u 地和: 子が親の第一打でロン（自分の番の前） → 地和', () => {
  const g = realGame({ hands: ['S8 D6 H10 C12', 'S3 H4 D5 C8', 'D4 C6 C10 H11', 'D9 S10 HQ H2'], draws: ['D2', 'C7', 'S7'] });
  g.discard(0, 'S8');
  assert.equal(g.discards[1].length, 0);
  assert.ok(names(g.pending.options[1].ron).includes('地和'));
});

test('t299u 地和: 子が自分の最初のツモでツモアガリ → 地和', () => {
  const g = realGame({ hands: ['C2 D6 H10 C12', 'S3 H4 D5 C8', 'D4 C6 C10 H11', 'D9 S10 HQ H2'], draws: ['D2', 'S8', 'C7'] });
  disc(g, 0, 'D2');
  assert.equal(g.pending.seat, 1);
  assert.equal(g.drawn.id, 'S8');
  assert.ok(names(g.tsumoEval(1)).includes('地和'));
});

test('t299u 地和: 子が自分の第一打を出した後、後の人の第一打でロン → 地和なし', () => {
  const g = realGame({ hands: ['C2 D6 H10 C12', 'S3 H4 D5 C8', 'S8 C6 C10 H11', 'D9 S10 HQ H2'], draws: ['D2', 'C7', 'D7'] });
  disc(g, 0, 'D2');
  disc(g, 1, 'C7');
  assert.equal(g.discards[1].length, 1);
  assert.equal(g.pending.seat, 2);
  g.discard(2, 'S8');
  assert.ok(g.pending.options[1]?.ron);
  assert.ok(!names(g.pending.options[1].ron).includes('地和'));
});

test('t299u チャンタ: A-2-3 + J J、9-10-J + K K はチャンタ1翻', () => {
  for (const h of ['SA H2 D3 CJ HJ', 'S9 H10 DJ CK SK']) {
    const ev = evaluateWin(P(h), [], NODORA);
    assert.deepEqual(names(ev), ['チャンタ'], h);
    assert.equal(ev.han, 1);
  }
});

test('t299u ジュンチャン: 5枚すべて A/J/Q/K（+ジョーカー）なら2翻、チャンタとは重複しない', () => {
  const a = evaluateWin(P('SJ HQ DK CA HA'), [], NODORA);
  assert.deepEqual(names(a), ['ジュンチャン']); assert.equal(a.han, 2);
  const b = evaluateWin(P('SQ HK DA CQ JK1'), [], NODORA);
  assert.deepEqual(names(b), ['ジュンチャン']); assert.equal(b.han, 1); // 2 - ジョーカー1
  const c = evaluateWin(P('SJ HJ DJ CQ HQ'), [], NODORA);
  assert.deepEqual(names(c), ['ジュンチャン', 'フルハウス']); assert.equal(c.han, 3);
  const d = evaluateWin(P('SA H2 D3 CK SK'), [], NODORA);
  assert.deepEqual(names(d), ['チャンタ']);
  const e = evaluateWin(P('SA HA DA CA JK1'), [], NODORA); // ファイブカード + ジュンチャン
  assert.ok(names(e).includes('ジュンチャン')); assert.ok(names(e).includes('ファイブカード'));
});

// ---- t301u: 天和・地和はリーチ・ダブルリーチと複合しない ----
test('t301u evaluateWin: リーチ・ダブルリーチ中は天和・地和を無視する', () => {
  const a = evaluateWin(P('S3 H4 D5 C8 S8'), [], { ...NODORA, riichi: true, doubleRiichi: true, tenhou: true, tsumo: true });
  assert.ok(names(a).includes('リーチ')); assert.ok(names(a).includes('ダブルリーチ'));
  assert.ok(!names(a).includes('天和'));
  const b = evaluateWin(P('S3 H4 D5 C8 S8'), [], { ...NODORA, riichi: true, doubleRiichi: true, chiihou: true });
  assert.ok(names(b).includes('ダブルリーチ')); assert.ok(!names(b).includes('地和'));
  const c = evaluateWin(P('S3 H4 D5 C8 S8'), [], { ...NODORA, riichi: true, chiihou: true });
  assert.ok(!names(c).includes('地和'));
  // リーチなしなら従来どおり
  assert.ok(names(evaluateWin(P('S3 H4 D5 C8 S8'), [], { ...NODORA, tenhou: true, tsumo: true })).includes('天和'));
});

test('t301u 親がダブルリーチ後にロン/ツモ → ダブルリーチあり、天和なし', () => {
  // ロン
  let g = realGame({ hands: ['S3 H4 D5 C8', 'S2 H6 D10 C12', 'C2 D4 C6 C10', 'D9 H10 HQ H2'], draws: ['S11', 'S8', 'C7'] });
  g.discard(0, 'S11', { riichi: true }); passClaims(g);
  assert.equal(g.doubleRiichi[0], true);
  g.discard(1, 'S8');
  let n = names(g.pending.options[0].ron);
  assert.ok(n.includes('ダブルリーチ')); assert.ok(!n.includes('天和'));
  assert.deepEqual(g.firstCycleYaku(0), { tenhou: false, chiihou: false });
  // ツモ（一発ツモ）
  g = realGame({ hands: ['S3 H4 D5 C8', 'S2 H6 D10 C12', 'C2 D4 C6 C10', 'D9 H10 HQ H2'], draws: ['S11', 'C7', 'D7', 'H7', 'S8'] });
  g.discard(0, 'S11', { riichi: true }); passClaims(g);
  disc(g, 1, 'C7'); disc(g, 2, 'D7'); disc(g, 3, 'H7');
  assert.equal(g.pending.seat, 0);
  n = names(g.tsumoEval(0));
  assert.ok(n.includes('ダブルリーチ')); assert.ok(n.includes('一発')); assert.ok(!n.includes('天和'));
});

test('t301u 子がダブルリーチ後にロン/ツモ → ダブルリーチあり、地和なし', () => {
  // ツモ
  let g = realGame({ hands: ['C2 D6 H10 C12', 'S3 H4 D5 C8', 'D4 C6 C10 H11', 'D9 S10 HQ H2'], draws: ['D2', 'C7', 'S8', 'D7', 'H7', 'H8'] });
  disc(g, 0, 'D2');
  g.discard(1, 'C7', { riichi: true }); passClaims(g);
  assert.equal(g.doubleRiichi[1], true);
  disc(g, 2, 'S8'); disc(g, 3, 'D7'); disc(g, 0, 'H7');
  assert.equal(g.pending.seat, 1);
  let n = names(g.tsumoEval(1));
  assert.ok(n.includes('ダブルリーチ')); assert.ok(!n.includes('地和'));
  // ロン: 子1がダブルリーチ → 子2の捨て札でロン
  g = realGame({ hands: ['C2 D6 H10 C12', 'S3 H4 D5 C8', 'S8 C6 C10 H11', 'D9 S10 HQ H2'], draws: ['D2', 'C7', 'D7'] });
  disc(g, 0, 'D2');
  g.discard(1, 'C7', { riichi: true }); passClaims(g);
  assert.equal(g.doubleRiichi[1], true);
  g.discard(2, 'S8');
  assert.ok(g.pending.options[1]?.ron);
  n = names(g.pending.options[1].ron);
  assert.ok(n.includes('ダブルリーチ')); assert.ok(!n.includes('地和'));
});

// ---- t302u: ジョーカーありはタンヤオなし / ジョーカーはドラの数字に優先して変化 ----
test('t302u ジョーカーを含む 2〜10 の手はタンヤオなし（リーチ・門前ツモならアガれる）', () => {
  const r = evaluateWin(P('S4 H5 D6 C8 JK1'), [], { ...NODORA, riichi: true });
  assert.ok(!names(r).includes('タンヤオ')); assert.ok(names(r).includes('リーチ'));
  const t = evaluateWin(P('S4 H5 D6 C8 JK1'), [], { ...NODORA, tsumo: true });
  assert.ok(!names(t).includes('タンヤオ')); assert.ok(names(t).includes('門前ツモ'));
  // ジョーカーなしなら従来どおりタンヤオ
  assert.ok(names(evaluateWin(P('S4 H5 D6 C8 S8'), [], NODORA)).includes('タンヤオ'));
});

test('t302u 鳴いた手でジョーカーがあり 2〜10 だけ → 役なしでアガれない', () => {
  const m = [{ type: 'run', cards: P('S4 H5 D6') }];
  assert.equal(evaluateWin(P('C8 JK1'), m, { ...NODORA, winCard: P('C8')[0], tsumo: true, enforceYaku: true }), null);
  assert.equal(evaluateWin(P('C8 JK1'), m, { ...NODORA, winCard: P('JK1')[0], tsumo: false, enforceYaku: true }), null);
  // CPU もこの待ちを役つきとは数えない
});

test('t302u 8-9-JK の両面: 10 がドラならジョーカーは 10 に変化してドラ +1', () => {
  for (const pair of ['SA HA', 'S2 H2']) {
    const base = { ...NODORA, riichi: true };
    const none = evaluateWin(P('S8 H9 JK1 ' + pair), [], { ...base, doraInd: ind('C3') }); // 3,4 がドラ
    const d10 = evaluateWin(P('S8 H9 JK1 ' + pair), [], { ...base, doraInd: ind('S9') }); // 9,10 がドラ
    assert.equal(none.jokerAs[0].rank === 7 || none.jokerAs[0].rank === 10, true);
    assert.equal(d10.jokerAs[0].rank, 10, pair);
    assert.equal(d10.dora, 2, pair); // 9 + ジョーカー(10)
    const dInd10 = evaluateWin(P('S8 H9 JK1 ' + pair), [], { ...base, doraInd: ind('S10') }); // 10,J がドラ
    assert.equal(dInd10.jokerAs[0].rank, 10, pair);
    assert.equal(dInd10.dora, 1, pair);
  }
});

test('t302u ジョーカー2枚のペア: K がドラなら両方 K に変化してドラ +2', () => {
  const ev = evaluateWin(P('S4 H5 D6 JK1 JK2'), [], { ...NODORA, riichi: true, doraInd: ind('HQ') }); // Q,K がドラ
  assert.ok(ev.jokerAs.every((j) => j.rank === 12 || j.rank === 13)); // Q も K もドラ
  assert.equal(ev.dora, 2);
});

test('t302u 裏ドラもジョーカーの変化先で数え、裏ドラになる変化を優先', () => {
  // 表ドラ表示 3（3,4 がドラ）、裏ドラ表示 9（9,10 がドラ）
  const ev = evaluateWin(P('S8 H9 JK1 SA HA'), [], { doraInd: ind('C3'), uraInd: ind('S9'), riichi: true });
  assert.equal(ev.jokerAs[0].rank, 10);
  assert.equal(ev.ura, 2); // 9 + ジョーカー(10)
  // リーチしていなければ裏ドラは数えず、優先もしない
  const nr = evaluateWin(P('S8 H9 JK1 SA HA'), [], { doraInd: ind('C3'), uraInd: ind('S9'), riichi: false });
  assert.equal(nr.ura, 0);
});

test('t302u 表示牌がジョーカーなら従来どおり5枚全部ドラ', () => {
  const ev = evaluateWin(P('S4 H5 D6 C8 JK1'), [], { ...NODORA, riichi: true, doraInd: makeJoker(2) });
  assert.equal(ev.dora, 5);
});
