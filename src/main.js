// Mahjong_Trump — 画面と操作
import {
  Game, waitRanks, SUIT_SYMBOL, RANK_LABEL, ROUND_NAMES, ROUNDS, doraRanksOf, sortCards, parseCards, cardLabel,
} from './engine.js';
import { cpuTurn, cpuClaims } from './ai.js';

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let game = null;
let busy = false;
let speed = 650;
let selected = null;
let riichiMode = false;
let message = '';
const POS = { 1: '下家', 2: '対面', 3: '上家' };

// テスト用フック
window.__mt = {
  get game() { return game; },
  setSpeed(ms) { speed = ms; },
  render() { render(); },
};

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

function isDoraRank(r) {
  if (!game || !game.doraInd) return false;
  if (game.doraInd.joker) return true;
  return doraRanksOf(game.doraInd).includes(r);
}

function cardEl(c, size = '', { dora = true } = {}) {
  if (c.joker) {
    const j = el('div', 'card joker' + (size ? ' ' + size : ''));
    j.innerHTML = '<span class="rk">JOKER</span><span class="st">🃏</span>';
    j.dataset.id = c.id;
    j.setAttribute('aria-label', 'ジョーカー');
    return j;
  }
  const red = c.suit === 'H' || c.suit === 'D';
  const e = el('div', 'card' + (size ? ' ' + size : '') + (red ? ' red' : '') + (dora && isDoraRank(c.rank) ? ' dora' : ''));
  e.innerHTML = '<span class="rk">' + RANK_LABEL[c.rank] + '</span><span class="st">' + SUIT_SYMBOL[c.suit] + '</span>';
  e.dataset.id = c.id;
  e.setAttribute('aria-label', cardLabel(c));
  return e;
}
function backEl(size = 'sm') { return el('div', 'card back ' + size); }
const rankList = (rs) => rs.map((r) => RANK_LABEL[r]).join('・');

// ---- 役の説明 ----
const YAKU_DOC = [
  ['平和（ピンフ）', '0翻', '門前で「順子＋雀頭」、雀頭が2〜10、アガリ牌が順子を両面待ちで完成させたとき。ダマのロンでもアガれる役になる。', 'S3 H4 D5 C8 S8'],
  ['リーチ', '0翻', 'リーチしていれば、形がそろえば役になる（ツモ・ロンとも）。', ''],
  ['門前ツモ', '0翻', '門前（鳴きなし）でツモアガリすると役になる。鳴くと消滅（ポン・チーした後は門前ツモはつかない）。', ''],
  ['タンヤオ', '1翻', '5枚すべて2〜10（A・J・Q・K・ジョーカーを含まない）。ジョーカーを使うとタンヤオにはならない。', 'S8 H9 D10 C8 S8'],
  ['チャンタ', '1翻', '順子と雀頭の両方に A・J・Q・K のどれかを含む（10は含まない。鳴いても1翻）。例：A-2-3＋J J、9-10-J＋K K。', 'S9 H10 DJ CJ SJ'],
  ['フルハウス', '1翻', '刻子（同じ数字3枚）＋雀頭。', 'S5 H5 D5 C8 S8'],
  ['ストレート', '2翻', '5枚の連番。A-2-3-4-5 〜 10-J-Q-K-A。門前（鳴きなし）のみ。', 'S2 H3 D4 C5 S6'],
  ['ジュンチャン', '2翻', 'アガリ手の5枚すべてが A・J・Q・K（ジョーカーは A・J・Q・K として使う）。例：J-Q-K＋A A、J-J-J＋Q Q（フルハウスと重ねて3翻）。チャンタとは重複しない（鳴いても2翻）。', 'SJ HQ DK CA HA'],
  ['フラッシュ', '3翻（鳴き2翻）', 'アガリ形を満たした上で5枚すべて同じマーク。フラッシュだけではアガれない。', 'H2 H3 H4 H5 H7|※形が必要'],
  ['ロイヤルストレート', '4翻', '10-J-Q-K-A のストレート。ストレートとは重複しない。門前のみ。', 'S10 HJ DQ CK SA'],
  ['ストレートフラッシュ', '6翻', '5枚同じマークのストレート。ストレート・フラッシュとは重複しない。門前のみ。', 'H5 H6 H7 H8 H9'],
  ['ロイヤルストレートフラッシュ', '10翻', '同じマークの 10-J-Q-K-A。下の役とは重複しない。門前のみ。', 'S10 SJ SQ SK SA'],
  ['ファイブカード', '10翻', '同じ数字5枚（ジョーカーを使う）。フルハウスとは重複せず、フラッシュとも複合しない。タンヤオ・チャンタ・ジュンチャン・ドラは重ねて数える。鳴いた刻子＋同じ数字＋ジョーカーでも成立。', 'S7 H7 D7 C7 JK1'],
  ['ダブルリーチ', '+1翻', '自分の最初の捨て札でリーチ（それまでに誰もポン・チーしていないこと）。', ''],
  ['一発', '+1翻', 'リーチしてから1巡以内（自分の次の打牌まで）にアガる。間にポン・チーが入ると消える。', ''],
  ['海底摸月（ハイテイ）', '+1翻', '山の最後の1枚でツモアガリ。', ''],
  ['河底撈魚（ホウテイ）', '+1翻', '最後のツモの後の捨て札でロンアガリ。', ''],
  ['天和', '+2翻', '親が自分の最初のツモ（最初の捨て札より前）でツモアガリ。親が一度捨てた後は、最初の1巡でもロンで天和にはならない。誰かがポン・チーしていたら不成立。リーチ（ダブルリーチ）とは複合しない。', ''],
  ['地和', '+2翻', '子が自分の最初の番を終える前にアガリ。自分の番より前の捨て札でロン、または自分の最初のツモでツモアガリ。自分が一度捨てた後は、最初の1巡でも地和にはならない。誰かがポン・チーしていたら不成立。リーチ（ダブルリーチ）とは複合しない。', ''],
];
function buildRules() {
  const b = $('#yakuBody');
  b.innerHTML = '';
  const r = el('div', 'rules');
  r.innerHTML =
    '<h3>基本</h3><ul>' +
    '<li>4人対戦（あなた＋CPU3人）。52枚＋ジョーカー2枚の54枚。全8局。親がアガったときは親続行（連荘）で局は進まず本場が増える。子のアガリか流局で親が交代し、局が進む。</li>' +
    '<li>最初に4枚ずつ配られ、自分の番に山から1枚引いて1枚捨てる。5枚でアガリ形になればアガリ。</li>' +
    '<li>山（36枚）が無くなったら流局（点数移動なし）。</li>' +
    '<li>全員10翻からスタート。翻はマイナスにもなる。</li></ul>' +
    '<h3>役がないとアガれない</h3><ul>' +
    '<li>アガリ形がそろっても、<b>役が1つ以上ないとアガれません</b>。ドラ・裏ドラだけでは役になりません。</li>' +
    '<li>役になるもの：1翻以上の役（タンヤオ・チャンタ・ジュンチャン・フルハウス・ストレート・フラッシュなど）、天和・地和・ダブルリーチ・一発・海底摸月・河底撈魚、そして0翻の<b>リーチ</b>・<b>門前ツモ</b>・<b>平和</b>。</li>' +
    '<li>門前でダマ（リーチなし）のとき、両面以外の待ちや雀頭あがりで役がなければロンできません（ツモなら門前ツモでアガれます）。門前ツモは鳴くと消滅する（門前のみ）ため、鳴いた手は役がなければツモでもロンでもアガれません（ドラだけでも不可）。</li>' +
    '<li>リーチ・門前ツモ・平和だけの0翻アガリは、ドラがなければ0翻アガリ（±0）です。</li></ul>' +
    '<h3>アガリ形</h3><ul>' +
    '<li><b>面子＋雀頭</b>：順子（A-2-3 〜 Q-K-A、マーク不問。K-A-2 の回り込みは不可）か刻子（同じ数字3枚）＋ペア。</li>' +
    '<li><b>ストレート</b>：5枚の連番（門前のみ）。</li>' +
    '<li>フォーカードは役にならない。フラッシュだけではアガれない。</li></ul>' +
    '<h3>ドラ</h3><ul>' +
    '<li>表ドラ表示牌と裏ドラ表示牌の2枚だけ（カンなし）。</li>' +
    '<li>表示牌の<b>数字そのもの</b>と<b>次の数字</b>がドラ（マーク不問、Kの次はA）。1枚につき+1翻。</li>' +
    '<li>54枚全部を混ぜてから表示牌を取るので、<b>表示牌がジョーカー</b>になることもある。その場合は<b>アガリの5枚全部がドラ（+5翻）</b>。表と裏の両方がジョーカーでリーチアガリならドラだけで+10翻。</li>' +
    '<li>裏ドラはリーチしてアガったときだけ有効。</li></ul>' +
    '<h3>点数</h3><ul>' +
    '<li>アガリ点＝合計翻数。<b>親は×1.5（小数点以下切り捨て）</b>。</li>' +
    '<li>ロン：振り込んだ人だけが支払う。ツモ：他の3人で均等割り（端数は親から順に1ずつ多く払う）。</li>' +
    '<li>ツモ・ロン・リーチ自体は0翻。0翻アガリは点数移動なし。</li></ul>' +
    '<h3>ポン・チー・リーチ</h3><ul>' +
    '<li><b>ポン</b>：誰の捨て札でも、同じ数字を2枚持っていれば鳴ける。</li>' +
    '<li><b>チー</b>：上家（ひとつ前の人）の捨て札で順子を作れるときに鳴ける。</li>' +
    '<li>鳴いたら3枚を晒して1枚捨てる。残り1枚の単騎待ち。鳴いた後はリーチ不可。ロンは鳴きより優先。</li>' +
    '<li><b>リーチ</b>：門前で聴牌になる捨て牌を選ぶと宣言できる（0翻・点棒なし）。以後は手が固定され、引いたカードを捨てる。</li>' +
    '<li><b>フリテン</b>（ロンできない。ツモは可）：<br>①自分の待ちの数字を自分で捨てている（ジョーカーを捨てていたら聴牌中は常にフリテン）<br>②ロンを見逃したら、次の自分のツモまでロン不可（同巡内フリテン）<br>③リーチ中にロンを見逃したら、その局はずっとロン不可</li></ul>' +
    '<h3>ジョーカー（2枚）</h3><ul>' +
    '<li>どの数字・どのマークの代わりにもなる。いちばん翻が高くなるように自動で当てはめる。</li>' +
    '<li><b>ジョーカーを使ってアガると、使ったジョーカー1枚につき -1翻</b>（合計0翻より少なくはならない）。例：ジョーカー1枚のストレートは2-1＝1翻。</li>' +
    '<li>ジョーカーがドラの数字に変化した場合はドラとして数え、複数の変化先があるときはドラになる変化を優先する（裏ドラも同じ）。表示牌がジョーカーのときは5枚全部がドラなので、手の中のジョーカーも1枚として数える。</li>' +
    '<li>ジョーカーを使った手はタンヤオにならない。</li>' + +
    '<li>捨てられたジョーカーでもロンできる（聴牌ならどの待ちにもなる）。ポン・チーには使えない。</li>' +
    '<li>フォーカード（4枚＋関係ない1枚）は相変わらずアガリにならない。4枚＋ジョーカーならファイブカード。</li></ul>' +
    '<h3>役一覧</h3>';
  for (const [name, h, desc, ex] of YAKU_DOC) {
    const it = el('div', 'yaku-item');
    it.innerHTML = '<div class="yh"><span>' + name + '</span><span class="h">' + h + '</span></div><div class="yd">' + desc + '</div>';
    const [cards, note] = ex.split('|');
    const exEl = el('div', 'ex');
    if (cards) for (const c of parseCards(cards)) exEl.appendChild(cardEl(c, 'md', { dora: false }));
    if (note) exEl.appendChild(el('span', 'yd', '　' + note));
    it.appendChild(exEl);
    r.appendChild(it);
  }
  const d = el('div', 'yaku-item');
  d.innerHTML = '<div class="yh"><span>表ドラ / 裏ドラ</span><span class="h">1枚+1翻</span></div><div class="yd">例：表示牌が♥5なら、5と6がドラ。表示牌がKならKとA。表と裏が同じ数字なら両方数える。ジョーカーがドラの数字に変化した場合はドラとして数え、複数の変化先があるときはドラになる変化を優先する。</div>';
  r.appendChild(d);
  const dj = el('div', 'yaku-item');
  dj.innerHTML = '<div class="yh"><span>表示牌がジョーカー</span><span class="h">+5翻</span></div><div class="yd">表示牌がジョーカーなら、アガリの5枚全部がドラ（1枚につき+1翻で合計+5翻）。裏ドラ表示牌がジョーカーのときは、リーチしてアガった場合だけ+5翻。</div>';
  const exj = el('div', 'ex'); exj.appendChild(cardEl({ id: 'JK1', suit: 'JK', rank: 0, joker: true }, 'md'));
  dj.appendChild(exj);
  r.appendChild(dj);
  b.appendChild(r);
}

// ---- 画面切替 ----
function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}
function openModal(id) { $('#' + id).classList.remove('hidden'); }
function closeModal(id) { $('#' + id).classList.add('hidden'); }

function startMatch() {
  closeModal('finalModal');
  closeModal('resultModal');
  game = new Game();
  game.startRound();
  selected = null; riichiMode = false; message = '';
  showScreen('game');
  loop();
}

// ---- 描画 ----
function render() {
  if (!game || game.pending.kind === 'idle') return;
  const g = game;
  const roundIdx = Math.min(g.round, ROUNDS - 1);
  $('#roundName').textContent = ROUND_NAMES[roundIdx];
  $('#roundSub').textContent = (roundIdx + 1) + '/' + ROUNDS + '局' + (g.honba > 0 ? ' ' + g.honba + '本場' : '');
  $('#wallLeft').textContent = '残り' + (g.wall ? g.wall.length : 0) + '枚';
  const dc = $('#doraCard'); dc.innerHTML = '';
  if (g.doraInd) dc.appendChild(cardEl(g.doraInd, 'sm', { dora: false }));
  $('#doraRanks').textContent = g.doraInd?.joker ? 'ドラ: ALL(全部)' : 'ドラ: ' + rankList(doraRanksOf(g.doraInd));

  const p = g.pending;
  const turnSeat = p.kind === 'discard' ? p.seat : null;
  const lastId = g.lastDiscard ? g.lastDiscard.card.id : null;

  // 相手（上家・対面・下家の順に並べる）
  const opps = $('#opponents'); opps.innerHTML = '';
  for (const s of [3, 2, 1]) {
    const o = el('div', 'opp' + (turnSeat === s ? ' turn' : ''));
    o.dataset.seat = s;
    const head = el('div', 'opp-head');
    head.innerHTML = '<span class="pname">' + g.names[s] + '</span><span class="pos">' + POS[s] + '</span>';
    o.appendChild(head);
    const sc = el('div', 'opp-head');
    sc.innerHTML = '<span class="score">' + g.scores[s] + '翻</span>' + (g.dealer === s ? '<span class="badge oya">親</span>' : '') + (g.riichi[s] ? '<span class="badge riichi">リーチ</span>' : '');
    o.appendChild(sc);
    const backs = el('div', 'backs');
    for (let i = 0; i < g.hands[s].length; i++) backs.appendChild(backEl());
    if (g.melds[s].length) {
      const m = el('div', 'meld');
      for (const c of g.melds[s][0].cards) m.appendChild(cardEl(c, 'sm'));
      backs.appendChild(m);
    }
    o.appendChild(backs);
    o.appendChild(riverEl(g.discards[s], lastId));
    opps.appendChild(o);
  }

  // 自分
  $('#meScore').textContent = g.scores[0] + '翻';
  $('#meBadges').innerHTML = (g.dealer === 0 ? '<span class="badge oya">親</span>' : '') + (g.riichi[0] ? '<span class="badge riichi">リーチ</span>' : '');
  const mr = $('#meRiver'); mr.replaceWith(riverEl(g.discards[0], lastId, 'river me-river', 'meRiver'));
  const mm = $('#meMeld'); mm.innerHTML = '';
  for (const m of g.melds[0]) {
    const me = el('div', 'meld');
    for (const c of m.cards) me.appendChild(cardEl(c, 'md'));
    mm.appendChild(me);
  }

  // 待ち表示
  const wb = $('#waitBadge');
  wb.classList.add('hidden'); wb.classList.remove('furiten');
  const myTurn = p.kind === 'discard' && p.seat === 0;
  const handCount = g.hands[0].length + g.melds[0].length * 3;
  if (handCount === 4) {
    const w = g.waits(0);
    if (w.length) {
      const fur = g.isFuriten(0);
      const noRon = !g.riichi[0] && g.ronYakunashi(0);
      wb.textContent = '聴牌 待ち: ' + rankList(w) + (fur ? '（フリテン）' : '') + (noRon ? (g.melds[0].length ? '　役なし(アガリ不可)' : '　役なし(リーチ/ツモのみ)') : '');
      wb.classList.remove('hidden');
      if (fur) wb.classList.add('furiten');
    }
  }

  // 手札
  const hand = $('#hand'); hand.innerHTML = '';
  const canDiscard = myTurn ? new Set(g.discardOptions(0)) : new Set();
  const riichiOk = myTurn ? new Set(g.riichiOptions(0)) : new Set();
  const drawn = myTurn && g.drawn && g.hands[0].some((c) => c.id === g.drawn.id) ? g.drawn : null;
  const cards = sortCards(g.hands[0].filter((c) => !drawn || c.id !== drawn.id));
  const addCard = (c) => {
    const ce = cardEl(c);
    if (selected === c.id) ce.classList.add('sel');
    if (myTurn && !busy) {
      if (!canDiscard.has(c.id) || (riichiMode && !riichiOk.has(c.id))) ce.classList.add('dim');
      else if (riichiMode) ce.classList.add('ok');
    }
    ce.addEventListener('click', () => onCardTap(c.id));
    hand.appendChild(ce);
  };
  cards.forEach(addCard);
  if (drawn) { hand.appendChild(el('div', 'gap')); addCard(drawn); }

  renderActions();
  $('#message').textContent = message || '　';
}

function riverEl(list, lastId, cls = 'river', id) {
  const r = el('div', cls);
  if (id) r.id = id;
  for (const d of list) {
    const c = cardEl(d.card, 'sm');
    if (d.riichi) c.classList.add('riichi-tile');
    if (d.called) c.classList.add('called');
    if (d.card.id === lastId && !d.called) c.classList.add('last');
    r.appendChild(c);
  }
  return r;
}

function actionBtn(label, cls, fn) {
  const b = el('button', 'btn act ' + cls, label);
  b.addEventListener('click', () => { if (!busy) fn(); });
  return b;
}

function renderActions() {
  const a = $('#actions'); a.innerHTML = '';
  const hint = $('#hint');
  hint.textContent = '';
  const g = game, p = g.pending;
  if (busy && !(p.kind === 'claims' && p.options[0] && !p.decisions[0])) return;
  if (p.kind === 'discard' && p.seat === 0) {
    const ev = g.tsumoEval(0);
    if (ev) a.appendChild(actionBtn('ツモ', 'tsumo', () => { g.tsumo(0); selected = null; riichiMode = false; loop(); }));
    if (g.riichi[0]) {
      if (ev) a.appendChild(actionBtn('ツモ切り', 'skip', () => doDiscard(g.drawn.id)));
      hint.textContent = ev ? 'ツモアガリできます（' + ev.han + '翻）' : '';
      return;
    }
    const ro = g.riichiOptions(0);
    if (ro.length) a.appendChild(actionBtn(riichiMode ? 'リーチ解除' : 'リーチ', 'riichi' + (riichiMode ? ' on' : ''), () => { riichiMode = !riichiMode; if (riichiMode && selected && !ro.includes(selected)) selected = null; render(); }));
    if (ev) hint.textContent = 'ツモアガリできます（' + ev.han + '翻）。続けるならカードを捨ててください';
    else if (riichiMode) hint.textContent = '光っているカードを捨てるとリーチ';
    else if (selected) {
      const rest = g.hands[0].filter((c) => c.id !== selected);
      const w = waitsOf(rest);
      hint.textContent = 'もう一度タップで捨てる' + (w.length ? '（聴牌 待ち: ' + rankList(w) + '）' : '');
    } else hint.textContent = 'カードをタップで選択、もう一度タップで捨てる';
    return;
  }
  if (p.kind === 'claims' && p.options[0] && !p.decisions[0]) {
    const o = p.options[0];
    if (o.ron) a.appendChild(actionBtn('ロン', 'ron', () => humanClaim({ type: 'ron' })));
    for (const ids of o.pon || []) a.appendChild(actionBtn('ポン', 'pon', () => humanClaim({ type: 'pon', cards: ids })));
    for (const ids of o.chi || []) {
      const rs = [...ids.map((id) => g.hands[0].find((c) => c.id === id).rank), p.card.rank].sort((x, y) => x - y);
      a.appendChild(actionBtn('チー ' + rankList(rs).replace(/・/g, '-'), 'chi', () => humanClaim({ type: 'chi', cards: ids })));
    }
    a.appendChild(actionBtn('スキップ', 'skip', () => humanClaim({ type: 'pass' })));
    hint.textContent = g.names[p.from] + ' の ' + cardLabel(p.card) + (o.ron ? '：ロンできます（' + o.ron.han + '翻）' : '：鳴けます');
  }
}

function waitsOf(rest) { return waitRanks(rest, game.melds[0]); }

function onCardTap(id) {
  const g = game;
  if (busy || !g || g.pending.kind !== 'discard' || g.pending.seat !== 0) return;
  if (!g.discardOptions(0).includes(id)) return;
  if (riichiMode && !g.riichiOptions(0).includes(id)) return;
  if (selected === id) { doDiscard(id); return; }
  selected = id;
  render();
}

function doDiscard(id) {
  const r = riichiMode;
  game.discard(0, id, { riichi: r });
  if (r) message = 'あなた：リーチ！';
  selected = null; riichiMode = false;
  loop();
}

function humanClaim(d) {
  game.claim(0, d);
  if (d.type === 'pon' || d.type === 'chi') message = 'あなた：' + (d.type === 'pon' ? 'ポン' : 'チー') + '！ 1枚捨ててください';
  loop();
}

function describe(seat, act) {
  const n = game.names[seat];
  const last = game.discards[seat].at(-1);
  if (act.type === 'discard' && last) return n + '：' + cardLabel(last.card) + ' を捨てた' + (act.riichi ? '（リーチ！）' : '');
  return '';
}

// ---- 進行ループ ----
async function loop() {
  if (busy) return;
  busy = true;
  try {
    while (true) {
      render();
      const g = game, p = g.pending;
      if (p.kind === 'discard') {
        if (p.seat === 0) {
          if (g.riichi[0] && !g.tsumoEval(0)) {
            message = 'リーチ中：ツモ切り';
            render();
            await sleep(speed);
            g.discard(0, g.drawn.id);
            continue;
          }
          if (!message.startsWith('あなた')) message = 'あなたの番です';
          break;
        }
        await sleep(speed);
        if (g !== game) return;
        const act = cpuTurn(g, p.seat);
        message = describe(p.seat, act);
        continue;
      }
      if (p.kind === 'claims') {
        const before = g.melds.map((m) => m.length);
        cpuClaims(g, 0);
        if (g.pending === p) break; // あなたの判断待ち
        const caller = [1, 2, 3].find((s) => g.melds[s].length > before[s]);
        if (caller !== undefined) message = g.names[caller] + '：' + (g.melds[caller][0].type === 'set' ? 'ポン！' : 'チー！');
        continue;
      }
      if (p.kind === 'roundEnd') { render(); await sleep(Math.min(speed, 500)); showResult(); break; }
      if (p.kind === 'matchEnd') { showFinal(); break; }
      break;
    }
  } finally {
    busy = false;
    render();
  }
}

// ---- 結果 ----
function showResult() {
  const g = game, res = g.result;
  const b = $('#resultBody'); b.innerHTML = '';
  const roundLabel = ROUND_NAMES[res.round];
  if (res.type === 'draw') {
    b.appendChild(el('div', 'res-title', '流局'));
    b.appendChild(el('div', 'res-sub', roundLabel + '：山がなくなりました（点数移動なし）'));
  } else {
    const ev = res.eval;
    const who = g.names[res.winner];
    b.appendChild(el('div', 'res-title', who + '　' + (res.type === 'tsumo' ? 'ツモ' : 'ロン')));
    b.appendChild(el('div', 'res-sub', roundLabel + (res.type === 'ron' ? '：' + g.names[res.from] + ' から' : '') + (res.winner === res.dealer ? '（親）' : '')));
    const cards = el('div', 'res-cards');
    const handCards = sortCards(g.hands[res.winner].filter((c) => c.id !== res.card.id));
    for (const c of handCards) cards.appendChild(cardEl(c, 'md'));
    const win = cardEl(res.card, 'md'); win.classList.add('last'); cards.appendChild(win);
    if (g.melds[res.winner].length) {
      cards.appendChild(el('div', 'meldsep'));
      for (const c of g.melds[res.winner][0].cards) cards.appendChild(cardEl(c, 'md'));
    }
    b.appendChild(cards);
    const y = el('div', 'res-yaku');
    for (const yk of ev.yaku) y.appendChild(el('div', '', '<span>' + yk.name + '</span><span>' + (yk.han > 0 && ['doubleRiichi', 'ippatsu', 'haitei', 'houtei', 'tenhou', 'chiihou'].includes(yk.key) ? '+' : '') + yk.han + '翻</span>'));
    for (const ja of ev.jokerAs || []) y.appendChild(el('div', 'joker-as', '<span>🃏 ジョーカー → ' + SUIT_SYMBOL[ja.suit] + RANK_LABEL[ja.rank] + ' として</span><span></span>'));
    if (ev.jokers) y.appendChild(el('div', 'joker-as', '<span>ジョーカー使用（' + ev.jokers + '枚）</span><span>' + (ev.jokerPenalty ? '-' + ev.jokerPenalty : '±0') + '翻</span>'));
    const indRow = (label, ind, n) => {
      const d = el('div', '');
      const left = el('span', '', label + ' ');
      left.appendChild(cardEl(ind, 'sm', { dora: false }));
      d.appendChild(left);
      d.appendChild(el('span', '', n + '翻'));
      return d;
    };
    y.appendChild(indRow('ドラ', g.doraInd, ev.dora));
    if (res.uraRevealed) y.appendChild(indRow('裏ドラ', g.uraInd, ev.ura));
    y.appendChild(el('div', 'total', '<span>合計</span><span>' + ev.han + '翻</span>'));
    if (ev.dealer) y.appendChild(el('div', '', '<span>親 ×1.5（切り捨て）</span><span>' + ev.winScore + '点</span>'));
    b.appendChild(y);
    if (ev.winScore === 0) b.appendChild(el('div', 'zero-banner', '0翻アガリ（±0）'));
  }
  const t = el('table', 'scores');
  for (let s = 0; s < 4; s++) {
    const d = res.deltas[s];
    const tr = el('tr');
    tr.innerHTML = '<td>' + g.names[s] + (s === res.dealer ? ' <span class="badge oya">親</span>' : '') + '</td><td class="num">' + res.before[s] + '</td><td class="num ' + (d > 0 ? 'plus' : d < 0 ? 'minus' : '') + '">' + (d > 0 ? '+' + d : d === 0 ? '±0' : d) + '</td><td class="num">→ ' + res.after[s] + '翻</td>';
    t.appendChild(tr);
  }
  b.appendChild(t);
  if (res.renchan) b.appendChild(el('div', 'renchan-note', '親続行（連荘）　→ ' + ((res.honba || 0) + 1) + '本場'));
  const lastRound = res.round >= ROUNDS - 1 && !res.renchan;
  $('#btnNext').textContent = lastRound ? '最終結果へ' : (res.renchan ? '次の局へ（連荘）' : '次の局へ');
  openModal('resultModal');
}

function showFinal() {
  const b = $('#finalBody'); b.innerHTML = '';
  b.appendChild(el('div', 'res-title', '最終結果'));
  const t = el('table', 'scores');
  for (const s of game.standings()) {
    const tr = el('tr');
    tr.innerHTML = '<td class="' + (s.rank === 1 ? 'rank1' : '') + '">' + s.rank + '位</td><td class="' + (s.rank === 1 ? 'rank1' : '') + '">' + s.name + '</td><td class="num">' + s.score + '翻</td>';
    t.appendChild(tr);
  }
  b.appendChild(t);
  const me = game.standings().find((s) => s.seat === 0);
  b.appendChild(el('div', 'res-sub', me.rank === 1 ? 'おめでとうございます！ 1位です！' : 'あなたは ' + me.rank + '位でした'));
  openModal('finalModal');
}

// ---- イベント ----
function init() {
  const tc = $('#titleCards');
  for (const c of parseCards('S10 HJ DQ CK SA')) tc.appendChild(cardEl(c, '', { dora: false }));
  buildRules();
  $('#btnStart').addEventListener('click', startMatch);
  $('#btnRules').addEventListener('click', () => openModal('yakuModal'));
  $('#btnYaku').addEventListener('click', () => openModal('yakuModal'));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));
  $('#btnNext').addEventListener('click', () => {
    closeModal('resultModal');
    message = '';
    game.nextRound();
    loop();
  });
  $('#btnAgain').addEventListener('click', startMatch);
  $('#btnTitle').addEventListener('click', () => { closeModal('finalModal'); game = null; showScreen('title'); });
}
init();
