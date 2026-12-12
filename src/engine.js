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
};

export function makeCard(suit, rank) { return { id: suit + rank, suit, rank }; }
export function makeDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push(makeCard(s, r));
  return d;
}
const RANK_PARSE = { A: 1, J: 11, Q: 12, K: 13 };
/** 'SA H10 DK C5' のような文字列からカード配列を作る（テスト用） */
export function parseCards(str) {
  return str.trim().split(/\s+/).filter(Boolean).map((t) => {
    const suit = t[0];
    const rr = t.slice(1);
    const rank = RANK_PARSE[rr] ?? Number(rr);
    if (!SUITS.includes(suit) || !(rank >= 1 && rank <= 13)) throw new Error('bad card ' + t);
    return makeCard(suit, rank);
  });
}
export function cardLabel(c) { return SUIT_SYMBOL[c.suit] + RANK_LABEL[c.rank]; }
export function nextRank(r) { return r === 13 ? 1 : r + 1; }
export function doraRanksOf(indicator) { return indicator ? [indicator.rank, nextRank(indicator.rank)] : []; }
export function sortCards(cards) {
  return [...cards].sort((a, b) => a.rank - b.rank || SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit));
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
 * アガリ形の分解を列挙する。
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
  // 形B: ストレート（門前のみ）
  if (isStraightRanks(ranks)) out.push({ shape: 'B', cards: [...hand] });
  // 形A: 面子1つ＋雀頭1つ
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
    if (hand[i].rank !== hand[j].rank) continue;
    const rest = hand.filter((_, k) => k !== i && k !== j);
    const rr = rest.map((c) => c.rank);
    let type = null;
    if (isSetRanks(rr)) type = 'set';
    else if (isRunRanks(rr)) type = 'run';
    if (type) out.push({ shape: 'A', meld: { type, cards: rest, open: false }, pair: [hand[i], hand[j]] });
  }
  return out;
}

export function isWinningShape(hand, melds = []) { return decompositions(hand, melds).length > 0; }

const isTerminal = (r) => r === 1 || r === 13; // ジュンチャン: A または K
const isChantaRank = (r) => r === 1 || r >= 10; // チャンタ: A または 10/J/Q/K

/** 1つの分解に対する役（ドラ以外）を返す */
export function yakuForDecomposition(dec, closed) {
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
    if (dec.meld.type === 'set') add(YAKU.FULLHOUSE);
    if (isTerminal(pr) && mr.some(isTerminal)) add(YAKU.JUNCHAN);
    else if (isChantaRank(pr) && mr.some(isChantaRank)) add(YAKU.CHANTA);
    if (flush) add(YAKU.FLUSH, closed ? YAKU.FLUSH.han : YAKU.FLUSH.openHan);
  }
  if (ranks.every((r) => r >= 2 && r <= 9)) add(YAKU.TANYAO);
  return list;
}

export function countDora(cards, indicator) {
  if (!indicator) return 0;
  const dr = doraRanksOf(indicator);
  return cards.filter((c) => dr.includes(c.rank)).length;
}

/**
 * アガリの評価。成立しなければ null。
 * ctx: { doraInd, uraInd, riichi, isDealer }
 */
export function evaluateWin(hand, melds = [], ctx = {}) {
  const decs = decompositions(hand, melds);
  if (!decs.length) return null;
  const closed = melds.length === 0;
  let best = null;
  for (const dec of decs) {
    const yaku = yakuForDecomposition(dec, closed);
    const yh = yaku.reduce((s, y) => s + y.han, 0);
    if (!best || yh > best.yakuHan) best = { dec, yaku, yakuHan: yh };
  }
  const all = [...hand, ...melds.flatMap((m) => m.cards)];
  const dora = countDora(all, ctx.doraInd);
  const ura = ctx.riichi ? countDora(all, ctx.uraInd) : 0;
  const han = best.yakuHan + dora + ura;
  const winScore = ctx.isDealer ? Math.floor(han * 1.5) : han;
  return {
    shape: best.dec.shape, dec: best.dec, yaku: best.yaku.length ? best.yaku : [{ key: 'none', name: '役なし', han: 0 }],
    yakuHan: best.yakuHan, dora, ura, han, base: han, dealer: !!ctx.isDealer, winScore, cards: all,
  };
}

/** 聴牌時の待ち（数字）。手の内+鳴きで4枚相当のとき */
export function waitRanks(hand, melds = []) {
  const waits = [];
  for (let r = 1; r <= 13; r++) {
    const probe = makeCard('X', r);
    if (isWinningShape([...hand, probe], melds)) waits.push(r);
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
    this.history = [];
    this.pending = { kind: 'idle' };
  }

  get dealer() { return this.round % 4; }
  ctxFor(seat) { return { doraInd: this.doraInd, uraInd: this.uraInd, riichi: this.riichi[seat], isDealer: seat === this.dealer }; }

  startRound(presetDeck) {
    const deck = presetDeck ? [...presetDeck] : shuffle(makeDeck(), this.rng);
    // presetDeck は「末尾から引く」順。テスト用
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
    this.turnCount++;
    this.pending = { kind: 'discard', seat, afterCall: false };
    this._log({ type: 'draw', seat });
  }

  /** 今の手番でツモアガリできるときは評価結果を返す */
  tsumoEval(seat) {
    const p = this.pending;
    if (p.kind !== 'discard' || p.seat !== seat || p.afterCall) return null;
    return evaluateWin(this.hands[seat], this.melds[seat], this.ctxFor(seat));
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

  isFuriten(seat) {
    if (this.furitenPerm[seat] || this.furitenTemp[seat]) return true;
    const w = this.waits(seat);
    return this.discards[seat].some((d) => w.includes(d.card.rank));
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
    if (riichi) this.riichi[seat] = true;
    this.discards[seat].push({ card, riichi, called: false, tsumogiri: this.drawn && this.drawn.id === cardId });
    this.drawn = null;
    this.lastDiscard = { seat, card };
    this._log({ type: 'discard', seat, card, riichi });
    // 鳴き・ロンの候補
    const options = {};
    for (let i = 1; i < 4; i++) {
      const s = (seat + i) % 4;
      const o = {};
      const ev = evaluateWin([...this.hands[s], card], this.melds[s], this.ctxFor(s));
      if (ev && !this.isFuriten(s)) o.ron = ev;
      if (this.wall.length > 0 && this.melds[s].length === 0 && !this.riichi[s]) {
        const same = this.hands[s].filter((c) => c.rank === card.rank);
        if (same.length >= 2) o.pon = [[same[0].id, same[1].id]];
        if (i === 1) {
          const chi = [];
          const hs = this.hands[s];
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
    this.discards[p.from][this.discards[p.from].length - 1].called = true;
    this.drawn = null;
    this.lastDiscard = null;
    this._log({ type: type === 'set' ? 'pon' : 'chi', seat, from: p.from, cards });
    this.pending = { kind: 'discard', seat, afterCall: true };
  }

  _finish(res) {
    if (res.eval && this.riichi[res.winner]) res.uraRevealed = true;
    res.round = this.round;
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
    this.round++;
    if (this.round >= ROUNDS) { this.pending = { kind: 'matchEnd' }; return; }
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
