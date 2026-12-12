// Mahjong_Trump — ゲームエンジン（DOMに依存しない純粋ロジック）
// カード: { id: 'S1', suit: 'S'|'H'|'D'|'C', rank: 1..13 }  (A=1, J=11, Q=12, K=13)

export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const RANK_LABEL = [null, 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const ROUNDS = 8;
export const START_SCORE = 10;
export const ROUND_NAMES = ['東1局', '東2局', '東3局', '東4局', '南1局', '南2局', '南3局', '南4局'];

export const YAKU = {
  NONE: { key: 'none', name: '役なし', han: 0 },
  TANYAO: { key: 'tanyao', name: 'タンヤオ', han: 1 },
  CHANTA: { key: 'chanta', name: 'チャンタ', han: 1 },
  FULLHOUSE: { key: 'fullhouse', name: 'フルハウス', han: 1 },
  STRAIGHT: { key: 'straight', name: 'ストレート', han: 2 },
  JUNCHAN: { key: 'junchan', name: 'ジュンチャン', han: 2 },
  FLUSH: { key: 'flush', name: 'フラッシュ', han: 3, openHan: 2 },
  ROYAL: { key: 'royal', name: 'ロイヤルストレート', han: 4 },
  SF: { key: 'sf', name: 'ストレートフラッシュ', han: 6 },
  RSF: { key: 'rsf', name: 'ロイヤルストレートフラッシュ', han: 10 },
  FIVE: { key: 'five', name: 'ファイブカード', han: 10 },
  DOUBLE_RIICHI: { key: 'doubleRiichi', name: 'ダブルリーチ', han: 1 },
  IPPATSU: { key: 'ippatsu', name: '一発', han: 1 },
  HAITEI: { key: 'haitei', name: '海底摸月', han: 1 },
  HOUTEI: { key: 'houtei', name: '河底撈魚', han: 1 },
  PINFU: { key: 'pinfu', name: '平和', han: 0 },
  RIICHI: { key: 'riichi', name: 'リーチ', han: 0 },
  MENZEN_TSUMO: { key: 'menzenTsumo', name: '門前ツモ', han: 0 },
  TENHOU: { key: 'tenhou', name: '天和', han: 2 },
  CHIIHOU: { key: 'chiihou', name: '地和', han: 2 },
};
export const JOKER_COUNT = 2;

export function makeCard(suit, rank) { return { id: suit + rank, suit, rank }; }
export function makeJoker(n) { return { id: 'JK' + n, suit: 'JK', rank: 0, joker: true }; }
export const isJoker = (c) => !!(c && c.joker);
/** ジョーカーなしの52枚 */
export function makeNaturalDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push(makeCard(s, r));
  return d;
}
/** 52枚＋ジョーカー2枚＝54枚 */
export function makeDeck() {
  const d = makeNaturalDeck();
  for (let i = 1; i <= JOKER_COUNT; i++) d.push(makeJoker(i));
  return d;
}
const RANK_PARSE = { A: 1, J: 11, Q: 12, K: 13 };
/** 'SA H10 DK C5' のような文字列からカード配列を作る（テスト用） */
export function parseCards(str) {
  let jn = 0;
  return str.trim().split(/\s+/).filter(Boolean).map((t) => {
    if (t.startsWith('JK')) return makeJoker(t.length > 2 ? Number(t.slice(2)) : ++jn);
    const suit = t[0];
    const rr = t.slice(1);
    const rank = RANK_PARSE[rr] ?? Number(rr);
    if (!SUITS.includes(suit) || !(rank >= 1 && rank <= 13)) throw new Error('bad card ' + t);
    return makeCard(suit, rank);
  });
}
export function cardLabel(c) { return c.joker ? 'JOKER' : SUIT_SYMBOL[c.suit] + RANK_LABEL[c.rank]; }
export function nextRank(r) { return r === 13 ? 1 : r + 1; }
export function doraRanksOf(indicator) { return indicator ? [indicator.rank, nextRank(indicator.rank)] : []; }
export function sortCards(cards) {
  const k = (c) => (c.joker ? 99 : c.rank);
  return [...cards].sort((a, b) => k(a) - k(b) || SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || (a.id < b.id ? -1 : 1));
}

// mulberry32: シード付き乱数（シミュレーション・テスト用）
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- 形の判定 ----
/** 3枚の順子か（A-2-3 〜 Q-K-A、K-A-2 の回り込みはなし） */
export function isRunRanks(ranks) {
  if (ranks.length !== 3) return false;
  const s = [...ranks].sort((a, b) => a - b);
  if (s[0] === 1 && s[1] === 12 && s[2] === 13) return true; // Q-K-A
  return s[1] === s[0] + 1 && s[2] === s[1] + 1;
}
export function isSetRanks(ranks) { return ranks.length === 3 && ranks[0] === ranks[1] && ranks[1] === ranks[2]; }
/** 5枚連番か（A-2-3-4-5 〜 10-J-Q-K-A） */
export function isStraightRanks(ranks) {
  if (ranks.length !== 5) return false;
  const s = [...ranks].sort((a, b) => a - b);
  if (new Set(s).size !== 5) return false;
  if (s.join(',') === '1,10,11,12,13') return true;
  return s[4] - s[0] === 4;
}
export function isRoyalRanks(ranks) {
  return [...ranks].sort((a, b) => a - b).join(',') === '1,10,11,12,13';
}

/**
 * アガリ形の分解を列挙する（ジョーカーなしの具体的なカード用）。
 * hand: 手の内のカード（アガリ牌を含む）, melds: 鳴いた面子 [{type:'set'|'run', cards:[3枚]}]
 */
export function decompositions(hand, melds = []) {
  const out = [];
  if (melds.length > 1) return out;
  if (melds.length === 1) {
    if (hand.length !== 2) return out;
    if (hand[0].rank === hand[1].rank) out.push({ shape: 'A', meld: { type: melds[0].type, cards: melds[0].cards, open: true }, pair: [...hand] });
    return out;
  }
  if (hand.length !== 5) return out;
  const ranks = hand.map((c) => c.rank);
  if (isStraightRanks(ranks)) out.push({ shape: 'B', cards: [...hand] });
  const idx = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
    if (hand[i].rank !== hand[j].rank) continue;
    const restIdx = [0, 1, 2, 3, 4].filter((k) => k !== i && k !== j);
    const rest = restIdx.map((k) => hand[k]);
    const rr = rest.map((c) => c.rank);
    let type = null;
    if (isSetRanks(rr)) type = 'set';
    else if (isRunRanks(rr)) type = 'run';
    if (type) idx.push({ i, j, restIdx, type, pairRank: hand[i].rank });
  }
  // 同じ数字のペアが複数あるときは1通りにまとめる（ただしアガリ牌がペアになる分け方は残す）
  const seen = new Set();
  for (const d of idx) {
    const winInPair = !!hand[d.i].winCard || !!hand[d.j].winCard;
    const key = d.type + ':' + d.pairRank + ':' + (winInPair ? 'w' : '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ shape: 'A', meld: { type: d.type, cards: d.restIdx.map((k) => hand[k]), idx: d.restIdx, open: false }, pair: [hand[d.i], hand[d.j]] });
  }
  return out;
}

// 門前のアガリ形（数字だけ）の全パターン: 雀頭+刻子 / ファイブカード / 雀頭+順子 / ストレート
const CLOSED_PATTERNS = (() => {
  const set = new Map();
  const add = (arr) => { const s = [...arr].sort((x, y) => x - y); set.set(s.join(','), s); };
  const runs = [];
  for (let a = 1; a <= 11; a++) runs.push([a, a + 1, a + 2]);
  runs.push([12, 13, 1]);
  for (let r = 1; r <= 13; r++) {
    for (let t = 1; t <= 13; t++) add([r, r, t, t, t]); // r===t はファイブカード
    for (const run of runs) add([r, r, ...run]);
  }
  for (let a = 1; a <= 9; a++) add([a, a + 1, a + 2, a + 3, a + 4]);
  add([10, 11, 12, 13, 1]);
  return [...set.values()];
})();

const patternMemo = new Map();
/** ジョーカー以外の数字（昇順）を含む門前パターンと、ジョーカーが埋める数字の一覧 */
function matchingPatterns(naturalRanks) {
  const key = naturalRanks.join(',');
  let hit = patternMemo.get(key);
  if (hit) return hit;
  hit = [];
  if (naturalRanks.length <= 5) {
    const need = new Array(14).fill(0);
    for (const r of naturalRanks) need[r]++;
    for (const pat of CLOSED_PATTERNS) {
      const have = new Array(14).fill(0);
      for (const r of pat) have[r]++;
      let ok = true;
      for (let r = 1; r <= 13; r++) if (need[r] > have[r]) { ok = false; break; }
      if (!ok) continue;
      const missing = [];
      for (let r = 1; r <= 13; r++) for (let k = need[r]; k < have[r]; k++) missing.push(r);
      hit.push({ pattern: pat, missing });
    }
  }
  patternMemo.set(key, hit);
  return hit;
}

/** アガリ形か（ジョーカー対応・高速） */
export function isWinningShape(hand, melds = []) {
  if (melds.length > 1) return false;
  if (melds.length === 1) {
    if (hand.length !== 2) return false;
    return hand[0].joker || hand[1].joker || hand[0].rank === hand[1].rank;
  }
  if (hand.length !== 5) return false;
  const nat = hand.filter((c) => !c.joker).map((c) => c.rank).sort((x, y) => x - y);
  return matchingPatterns(nat).length > 0;
}

/** ジョーカーを具体的なカードに置き換えた候補を列挙 */
export function jokerAssignments(hand, melds = []) {
  const jokers = hand.filter((c) => c.joker);
  if (!jokers.length) return [hand];
  const nat = hand.filter((c) => !c.joker);
  const suits = new Set(nat.map((c) => c.suit));
  const suit = suits.size === 1 ? [...suits][0] : 'S'; // フラッシュの可能性を残す
  const as = (j, r) => ({ id: j.id, suit, rank: r, joker: true, asJoker: true });
  const out = [];
  if (melds.length === 1) {
    if (hand.length !== 2) return out;
    if (nat.length === 1) out.push([nat[0], as(jokers[0], nat[0].rank)]);
    else for (let r = 1; r <= 13; r++) out.push([as(jokers[0], r), as(jokers[1], r)]);
    return out;
  }
  if (hand.length !== 5) return out;
  const ranks = nat.map((c) => c.rank).sort((x, y) => x - y);
  for (const { missing } of matchingPatterns(ranks)) {
    out.push([...nat, ...jokers.map((j, i) => as(j, missing[i]))]);
  }
  return out;
}


/** 順子の位置（0..9: 0=A23 … 8=9-10-J, 9=10-J-Q）と QKA は 10、JOKER扱いなし */
function runPositions(ranks) {
  const s = [...ranks].sort((a, b) => a - b);
  const out = [];
  if (s[0] === 1 && s[1] === 12 && s[2] === 13) out.push(10);
  if (s[1] === s[0] + 1 && s[2] === s[1] + 1) out.push(s[0] - 1);
  return out;
}

/**
 * 平和: 門前、順子＋雀頭、雀頭は2〜10、アガリ牌が順子を両面待ちで完成させる。
 * 両面: 順子の残り2枚が連続する r, r+1（2〜10の範囲）で、アガリ牌が r-1 か r+2。
 * ジョーカーは何にでもなれるので両面として扱う。
 */
export function isPinfu(dec, closed, winCard) {
  if (!closed || !winCard || dec.shape !== 'A' || dec.meld.type !== 'run' || dec.meld.open) return false;
  const pr = dec.pair[0].rank;
  if (!(pr >= 2 && pr <= 10)) return false;
  if (dec.pair.some((c) => c.id === winCard.id)) return false;
  if (winCard.joker) return true;
  const meld = dec.meld.cards;
  if (!meld.some((c) => c.id === winCard.id)) return false;
  const others = meld.filter((c) => c.id !== winCard.id);
  if (others.some((c) => c.joker)) return true;
  const [a, b] = others.map((c) => c.rank).sort((x, y) => x - y);
  if (b !== a + 1) return false; // 連続していない（Q-A など）
  if (!(a >= 2 && b <= 10)) return false;
  const w = winCard.rank;
  if (!(w === a - 1 || w === b + 1)) return false;
  // 順子として成立しているか（A-2-3 の A 側も可）
  return isRunRanks([a, b, w]);
}

const isChantaRank = (r) => r === 1 || r >= 11; // チャンタ: A または J/Q/K（10は含まない）

/** 1つの分解に対する役（ドラ・状況役以外）を返す */
export function yakuForDecomposition(dec, closed, hasJoker = false) {
  const all = dec.shape === 'B' ? dec.cards : [...dec.meld.cards, ...dec.pair];
  const ranks = all.map((c) => c.rank);
  const flush = all.every((c) => c.suit === all[0].suit);
  const list = [];
  const add = (y, han = y.han) => list.push({ key: y.key, name: y.name, han });
  if (dec.shape === 'B') {
    const royal = isRoyalRanks(ranks);
    if (royal && flush) add(YAKU.RSF);
    else if (flush) add(YAKU.SF);
    else if (royal) add(YAKU.ROYAL);
    else add(YAKU.STRAIGHT);
  } else {
    const mr = dec.meld.cards.map((c) => c.rank);
    const pr = dec.pair[0].rank;
    const five = dec.meld.type === 'set' && mr[0] === pr;
    if (five) add(YAKU.FIVE);
    else if (dec.meld.type === 'set') add(YAKU.FULLHOUSE);
    // ジュンチャン: 展開した5枚すべてが A/J/Q/K（ジョーカーは A/J/Q/K として使う）
    if (ranks.every(isChantaRank)) add(YAKU.JUNCHAN);
    else if (isChantaRank(pr) && mr.some(isChantaRank)) add(YAKU.CHANTA);
    if (flush && !five) add(YAKU.FLUSH, closed ? YAKU.FLUSH.han : YAKU.FLUSH.openHan);
  }
  // ジョーカーを使った手はタンヤオにならない
  if (!hasJoker && ranks.every((r) => r >= 2 && r <= 10)) add(YAKU.TANYAO);
  return list;
}

/**
 * ドラの枚数。
 * 表示牌がジョーカーなら5枚全部がドラ（ジョーカー自身も数える）。
 * 表示牌が通常カードなら、その数字と次の数字。
 * ジョーカーは変化した数字（rank）でドラを数える。変化前（rank 0）のジョーカーは数えない。
 */
export function countDora(cards, indicator) {
  if (!indicator) return 0;
  if (indicator.joker) return cards.length;
  const dr = doraRanksOf(indicator);
  return cards.filter((c) => (!c.joker || c.asJoker) && dr.includes(c.rank)).length;
}

/**
 * アガリの評価。成立しなければ null。
 * ctx: { doraInd, uraInd, riichi, isDealer, doubleRiichi, ippatsu, haitei, houtei, tenhou, chiihou }
 */
export function evaluateWin(hand, melds = [], ctx = {}) {
  if (!isWinningShape(hand, melds)) return null;
  const closed = melds.length === 0;
  const hasJoker = hand.some((c) => c.joker) || melds.some((m) => m.cards.some((c) => c.joker));
  const doraOf = (cards) => countDora(cards, ctx.doraInd) + (ctx.riichi ? countDora(cards, ctx.uraInd) : 0);
  let best = null;
  for (const concrete of jokerAssignments(hand, melds)) {
    for (const dec of decompositions(concrete, melds)) {
      const yaku = yakuForDecomposition(dec, closed, hasJoker);
      const yh = yaku.reduce((s, y) => s + y.han, 0);
      // ジョーカーの変化先は、役＋ドラ（裏ドラ）の合計がいちばん高いものを選ぶ（同点ならドラが多い方）
      const resolved = dec.shape === 'B' ? dec.cards : [...dec.meld.cards, ...dec.pair];
      const dh = hasJoker ? doraOf(resolved) : 0;
      if (!best || yh + dh > best.yakuHan + best.doraHan || (yh + dh === best.yakuHan + best.doraHan && dh > best.doraHan)) {
        best = { dec, yaku, yakuHan: yh, doraHan: dh, concrete: hasJoker ? resolved : concrete };
      }
    }
  }
  if (!best) return null;
  const yaku = [...best.yaku];
  let pinfu = false;
  if (ctx.winCard && melds.length === 0) {
    // 同じ分け方で、アガリ牌が順子側に入る分解があれば平和
    const winId = ctx.winCard.id;
    for (const concrete of jokerAssignments(hand, melds)) {
      const tagged = concrete.map((c) => (c.id === winId ? { ...c, winCard: true } : c));
      for (const dec of decompositions(tagged, melds)) {
        if (dec.shape !== 'A' || dec.meld.type !== 'run') continue;
        const sameYaku = yakuForDecomposition(dec, true, hasJoker).reduce((s, y) => s + y.han, 0);
        if (sameYaku !== best.yakuHan) continue;
        const wc = tagged.find((c) => c.id === winId);
        if (wc && isPinfu(dec, true, wc)) { pinfu = true; break; }
      }
      if (pinfu) break;
    }
  }
  if (pinfu) {
    const i = yaku.findIndex((y) => y.key === 'none');
    if (i >= 0) yaku.splice(i, 1);
    yaku.unshift({ key: 'pinfu', name: '平和', han: 0 });
  }
  // 0翻でも「役」になるもの: リーチ、門前ツモ
  if (ctx.riichi) yaku.push({ key: 'riichi', name: 'リーチ', han: 0 });
  if (ctx.tsumo && closed) yaku.push({ key: 'menzenTsumo', name: '門前ツモ', han: 0 });
  const sit = [];
  if (ctx.riichi && ctx.doubleRiichi) sit.push(YAKU.DOUBLE_RIICHI);
  if (ctx.riichi && ctx.ippatsu) sit.push(YAKU.IPPATSU);
  if (ctx.haitei) sit.push(YAKU.HAITEI);
  if (ctx.houtei) sit.push(YAKU.HOUTEI);
  // 天和・地和はリーチ（ダブルリーチ）とは複合しない。リーチ中なら天和・地和は無視する
  if (!ctx.riichi && !ctx.doubleRiichi) {
    if (ctx.tenhou) sit.push(YAKU.TENHOU);
    if (ctx.chiihou) sit.push(YAKU.CHIIHOU);
  }
  for (const y of sit) yaku.push({ key: y.key, name: y.name, han: y.han });
  // 役なしアガリ不可: 1翻以上の役、リーチ、門前ツモ、平和 のどれもなければアガれない（ドラだけでは役にならない）
  const qualified = yaku.some((y) => y.han > 0 || ['riichi', 'menzenTsumo', 'pinfu'].includes(y.key));
  if (ctx.enforceYaku && !qualified) return null;
  {
    const i = yaku.findIndex((y) => y.key === 'none');
    if (i >= 0 && yaku.length > 1) yaku.splice(i, 1);
  }
  const yakuHan = yaku.reduce((s, y) => s + y.han, 0);
  const all = [...hand, ...melds.flatMap((m) => m.cards)];
  // ドラはジョーカーが変化した数字も含めて数える
  const doraCards = hasJoker ? best.concrete : all;
  const dora = countDora(doraCards, ctx.doraInd);
  const ura = ctx.riichi ? countDora(doraCards, ctx.uraInd) : 0;
  const jokers = all.filter((c) => c.joker).length;
  const hanBeforeJoker = yakuHan + dora + ura;
  const jokerPenalty = Math.min(jokers, hanBeforeJoker); // 合計0翻未満にはしない
  const han = hanBeforeJoker - jokerPenalty;
  const winScore = ctx.isDealer ? Math.floor(han * 1.5) : han;
  const jokerAs = best.concrete.filter((c) => c.asJoker).map((c) => ({ id: c.id, rank: c.rank, suit: c.suit }));
  return {
    shape: best.dec.shape, dec: best.dec, yaku: yaku.length ? yaku : [{ key: 'none', name: '役なし', han: 0 }],
    qualified, yakuHan, dora, ura, jokers, hanBeforeJoker, jokerPenalty, han, base: han, dealer: !!ctx.isDealer, winScore, cards: all, jokerAs,
  };
}

/** 聴牌時の待ち（数字）。手の内+鳴きで4枚相当のとき。ジョーカーはどの待ちにもなる */
export function waitRanks(hand, melds = []) {
  const waits = [];
  for (let r = 1; r <= 13; r++) {
    if (isWinningShape([...hand, { id: 'probe', suit: 'S', rank: r }], melds)) waits.push(r);
  }
  return waits;
}
export function isTenpai(hand, melds = []) { return waitRanks(hand, melds).length > 0; }

// ---- 点数移動 ----
/** ロン: 放銃者のみ支払い */
export function ronDeltas(winner, from, winScore) {
  const d = [0, 0, 0, 0];
  d[winner] += winScore; d[from] -= winScore;
  return d;
}
/** ツモ: 他3人で均等割り。端数は親（アガリが親でなければ）から順に+1ずつ */
export function tsumoDeltas(winner, dealer, winScore) {
  const d = [0, 0, 0, 0];
  const payers = [];
  const start = dealer === winner ? (winner + 1) % 4 : dealer;
  for (let i = 0; i < 4; i++) { const s = (start + i) % 4; if (s !== winner) payers.push(s); }
  const each = Math.floor(winScore / 3);
  let rem = winScore % 3;
  for (const p of payers) { let pay = each; if (rem > 0) { pay++; rem--; } d[p] -= pay; d[winner] += pay; }
  return d;
}

// ---- 対局の状態機械 ----
export class Game {
  constructor({ rng = Math.random, names = ['あなた', 'CPU1', 'CPU2', 'CPU3'] } = {}) {
    this.rng = rng;
    this.names = names;
    this.scores = [START_SCORE, START_SCORE, START_SCORE, START_SCORE];
    this.round = 0;
    this.dealerSeat = 0;
    this.honba = 0;
    this.handsPlayed = 0;
    this.history = [];
    this.pending = { kind: 'idle' };
  }

  get dealer() { return this.dealerSeat; }
  /**
   * 天和・地和: 鳴きがなく、まだ親の2回目のツモが来ていない（最初の1巡）とき、
   * 親のアガリは天和、子のアガリは地和。ツモでもロンでも成立。
   */
  inFirstCycle() { return !this.anyCall && this.drawCount[this.dealer] <= 1; }
  firstCycleYaku(seat) {
    // 自分の最初の番を終えて捨てた人は、最初の1巡でも天和・地和にならない
    if (!this.inFirstCycle() || this.discards[seat].length > 0 || this.riichi[seat] || this.doubleRiichi[seat]) return { tenhou: false, chiihou: false };
    return { tenhou: seat === this.dealer, chiihou: seat !== this.dealer };
  }

  ctxFor(seat) {
    return {
      doraInd: this.doraInd, uraInd: this.uraInd, riichi: this.riichi[seat], isDealer: seat === this.dealer,
      doubleRiichi: this.doubleRiichi[seat], ippatsu: this.ippatsu[seat],
    };
  }

  startRound(presetDeck) {
    // 54枚全部を混ぜてから、表ドラ表示牌・裏ドラ表示牌を1枚ずつ取る（ジョーカーも表示牌になりうる）
    const deck = presetDeck ? [...presetDeck] : shuffle(makeDeck(), this.rng);
    this.doraInd = deck.pop();
    this.uraInd = deck.pop();
    this.hands = [[], [], [], []];
    for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) this.hands[(this.dealer + i) % 4].push(deck.pop());
    this.wall = deck;
    this.melds = [[], [], [], []];
    this.discards = [[], [], [], []];
    this.riichi = [false, false, false, false];
    this.furitenTemp = [false, false, false, false];
    this.furitenPerm = [false, false, false, false];
    this.ippatsu = [false, false, false, false];
    this.doubleRiichi = [false, false, false, false];
    this.firstDiscardDone = [false, false, false, false];
    this.anyCall = false;
    this.drawCount = [0, 0, 0, 0];
    this.result = null;
    this.lastDiscard = null;
    this.drawn = null;
    this.turnCount = 0;
    this.events = [];
    this._beginTurn(this.dealer);
  }

  _log(e) { this.events.push(e); }

  _beginTurn(seat) {
    if (this.wall.length === 0) { this._ryuukyoku(); return; }
    const c = this.wall.pop();
    this.hands[seat].push(c);
    this.drawn = c;
    this.furitenTemp[seat] = false;
    this.drawCount[seat]++;
    this.turnCount++;
    this.pending = { kind: 'discard', seat, afterCall: false };
    this._log({ type: 'draw', seat });
  }

  /** 今の手番でツモアガリできるときは評価結果を返す */
  tsumoEval(seat) {
    const p = this.pending;
    if (p.kind !== 'discard' || p.seat !== seat || p.afterCall) return null;
    return evaluateWin(this.hands[seat], this.melds[seat], { ...this.ctxFor(seat), winCard: this.drawn, tsumo: true, enforceYaku: true, haitei: this.wall.length === 0,
      ...this.firstCycleYaku(seat) });
  }

  isLocked(seat) { return this.riichi[seat]; }

  /** リーチ宣言できる捨て札のid一覧 */
  riichiOptions(seat) {
    const p = this.pending;
    if (p.kind !== 'discard' || p.seat !== seat || p.afterCall) return [];
    if (this.riichi[seat] || this.melds[seat].length || this.wall.length < 1) return [];
    const h = this.hands[seat];
    return h.filter((c) => isTenpai(h.filter((x) => x !== c), [])).map((c) => c.id);
  }

  /** 捨てられるカードのid一覧 */
  discardOptions(seat) {
    const p = this.pending;
    if (p.kind !== 'discard' || p.seat !== seat) return [];
    if (this.riichi[seat] && this.drawn) return [this.drawn.id];
    return this.hands[seat].map((c) => c.id);
  }

  waits(seat) { return waitRanks(this.hands[seat], this.melds[seat]); }

  /** 形としては待ちだが、ロンしたときに役がなくてアガれない待ちしかないか */
  ronYakunashi(seat) {
    const hand = this.hands[seat];
    const melds = this.melds[seat];
    if (hand.length + melds.length * 3 !== 4) return false;
    const w = waitRanks(hand, melds);
    if (!w.length) return false;
    const cands = [];
    for (let r = 1; r <= 13; r++) for (const su of SUITS) cands.push(makeCard(su, r));
    for (let i = 1; i <= JOKER_COUNT; i++) cands.push(makeJoker(i));
    let anyShape = false;
    for (const c of cands) {
      if (!isWinningShape([...hand, c], melds)) continue;
      anyShape = true;
      const ev = evaluateWin([...hand, c], melds, { ...this.ctxFor(seat), riichi: false, winCard: c, tsumo: false, enforceYaku: true });
      if (ev) return false;
    }
    return anyShape;
  }

  isFuriten(seat) {
    if (this.furitenPerm[seat] || this.furitenTemp[seat]) return true;
    const w = this.waits(seat);
    if (!w.length) return false;
    // 自分の捨て札に待ちがある（ジョーカーはどの待ちにもなるので、捨てていれば聴牌中は常にフリテン）
    return this.discards[seat].some((d) => d.card.joker || w.includes(d.card.rank));
  }

  tsumo(seat) {
    const ev = this.tsumoEval(seat);
    if (!ev) throw new Error('tsumo not allowed');
    const deltas = tsumoDeltas(seat, this.dealer, ev.winScore);
    this._finish({ type: 'tsumo', winner: seat, from: null, card: this.drawn, eval: ev, deltas });
  }

  discard(seat, cardId, { riichi = false } = {}) {
    const p = this.pending;
    if (p.kind !== 'discard' || p.seat !== seat) throw new Error('not your turn');
    if (!this.discardOptions(seat).includes(cardId)) throw new Error('illegal discard ' + cardId);
    if (riichi && !this.riichiOptions(seat).includes(cardId)) throw new Error('illegal riichi');
    const h = this.hands[seat];
    const idx = h.findIndex((c) => c.id === cardId);
    const [card] = h.splice(idx, 1);
    this.ippatsu[seat] = false; // リーチ後、自分の次の打牌で一発は消える
    if (riichi) {
      this.riichi[seat] = true;
      this.ippatsu[seat] = true;
      this.doubleRiichi[seat] = !this.firstDiscardDone[seat] && !this.anyCall;
    }
    this.firstDiscardDone[seat] = true;
    this.discards[seat].push({ card, riichi, called: false, tsumogiri: this.drawn && this.drawn.id === cardId });
    this.drawn = null;
    this.lastDiscard = { seat, card };
    this._log({ type: 'discard', seat, card, riichi });
    // 鳴き・ロンの候補
    const options = {};
    for (let i = 1; i < 4; i++) {
      const s = (seat + i) % 4;
      const o = {};
      const ev = evaluateWin([...this.hands[s], card], this.melds[s], { ...this.ctxFor(s), winCard: card, tsumo: false, enforceYaku: true, houtei: this.wall.length === 0, ...this.firstCycleYaku(s) });
      if (ev && !this.isFuriten(s)) o.ron = ev;
      if (!card.joker && this.wall.length > 0 && this.melds[s].length === 0 && !this.riichi[s]) {
        const same = this.hands[s].filter((c) => !c.joker && c.rank === card.rank);
        if (same.length >= 2) o.pon = [[same[0].id, same[1].id]];
        if (i === 1) {
          const chi = [];
          const hs = this.hands[s].filter((c) => !c.joker);
          const seen = new Set();
          for (let a = 0; a < hs.length; a++) for (let b = a + 1; b < hs.length; b++) {
            const rr = [hs[a].rank, hs[b].rank, card.rank];
            if (!isRunRanks(rr)) continue;
            const key = [hs[a].rank, hs[b].rank].sort((x, y) => x - y).join('-');
            if (seen.has(key)) continue;
            seen.add(key);
            chi.push([hs[a].id, hs[b].id]);
          }
          if (chi.length) o.chi = chi;
        }
      }
      if (Object.keys(o).length) options[s] = o;
    }
    if (Object.keys(options).length) {
      this.pending = { kind: 'claims', from: seat, card, options, decisions: {} };
    } else {
      this._advance(seat);
    }
  }

  _advance(fromSeat) { this._beginTurn((fromSeat + 1) % 4); }

  /** 鳴き・ロンの判断。decision: {type:'ron'|'pon'|'chi'|'pass', cards?:[id,id]} */
  claim(seat, decision) {
    const p = this.pending;
    if (p.kind !== 'claims' || !p.options[seat]) throw new Error('no claim for seat');
    const o = p.options[seat];
    const t = decision.type;
    if (t === 'ron' && !o.ron) throw new Error('ron not allowed');
    if (t === 'pon' && !(o.pon || []).some((c) => sameIds(c, decision.cards))) throw new Error('pon not allowed');
    if (t === 'chi' && !(o.chi || []).some((c) => sameIds(c, decision.cards))) throw new Error('chi not allowed');
    p.decisions[seat] = decision;
    if (Object.keys(p.options).every((s) => p.decisions[s])) this._resolveClaims();
  }

  _resolveClaims() {
    const p = this.pending;
    const order = [1, 2, 3].map((i) => (p.from + i) % 4);
    // ロンを見逃した人はフリテン（リーチ中は永久）
    for (const s of order) {
      if (p.options[s]?.ron && p.decisions[s]?.type !== 'ron') {
        if (this.riichi[s]) this.furitenPerm[s] = true; else this.furitenTemp[s] = true;
      }
    }
    const ron = order.find((s) => p.decisions[s]?.type === 'ron'); // 頭ハネ
    if (ron !== undefined) {
      const ev = p.options[ron].ron;
      this._finish({ type: 'ron', winner: ron, from: p.from, card: p.card, eval: ev, deltas: ronDeltas(ron, p.from, ev.winScore) });
      return;
    }
    const pon = order.find((s) => p.decisions[s]?.type === 'pon');
    if (pon !== undefined) { this._call(pon, 'set', p.decisions[pon].cards, p); return; }
    const chi = order.find((s) => p.decisions[s]?.type === 'chi');
    if (chi !== undefined) { this._call(chi, 'run', p.decisions[chi].cards, p); return; }
    this._advance(p.from);
  }

  _call(seat, type, ids, p) {
    const h = this.hands[seat];
    const taken = ids.map((id) => h.splice(h.findIndex((c) => c.id === id), 1)[0]);
    const cards = sortCards([...taken, p.card]);
    this.melds[seat].push({ type, cards, from: p.from, called: p.card });
    this.anyCall = true;
    this.ippatsu = [false, false, false, false];
    this.discards[p.from][this.discards[p.from].length - 1].called = true;
    this.drawn = null;
    this.lastDiscard = null;
    this._log({ type: type === 'set' ? 'pon' : 'chi', seat, from: p.from, cards });
    this.pending = { kind: 'discard', seat, afterCall: true };
  }

  _finish(res) {
    if (res.eval && this.riichi[res.winner]) res.uraRevealed = true;
    res.round = this.round;
    res.honba = this.honba;
    res.renchan = res.winner !== null && res.winner === this.dealer;
    res.riichiSeats = [...this.riichi];
    res.meldCount = this.melds.map((m) => m.length);
    res.dealer = this.dealer;
    res.before = [...this.scores];
    for (let i = 0; i < 4; i++) this.scores[i] += res.deltas[i];
    res.after = [...this.scores];
    this.result = res;
    this.history.push(res);
    this.pending = { kind: 'roundEnd' };
    this._log({ type: 'end', res });
  }

  _ryuukyoku() {
    this._finish({ type: 'draw', winner: null, from: null, eval: null, deltas: [0, 0, 0, 0] });
  }

  nextRound() {
    if (this.pending.kind !== 'roundEnd') throw new Error('round not ended');
    this.handsPlayed++;
    if (this.result && this.result.renchan) {
      this.honba++;
    } else {
      this.round++;
      this.dealerSeat = (this.dealerSeat + 1) % 4;
      this.honba = 0;
      if (this.round >= ROUNDS) { this.pending = { kind: 'matchEnd' }; return; }
    }
    this.startRound();
  }

  /** 最終順位（同点は起家=席0に近い順） */
  standings() {
    return [0, 1, 2, 3].map((s) => ({ seat: s, name: this.names[s], score: this.scores[s] }))
      .sort((a, b) => b.score - a.score || a.seat - b.seat)
      .map((x, i) => ({ ...x, rank: i + 1 }));
  }
}

function sameIds(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  const x = [...a].sort().join(','), y = [...b].sort().join(',');
  return x === y;
}
