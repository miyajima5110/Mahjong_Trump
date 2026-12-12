// Mahjong_Trump — CPU AI
import { isTenpai, evaluateWin, waitRanks, makeCard, makeJoker, SUITS, countDora, JOKER_COUNT } from './engine.js';

/** seat から見えていない各数字の残り枚数と、見えているカードid */
export function unseen(game, seat) {
  const seenIds = new Set();
  const add = (c) => seenIds.add(c.id);
  game.hands[seat].forEach(add);
  game.discards.forEach((ds) => ds.forEach((d) => add(d.card)));
  game.melds.forEach((ms) => ms.forEach((m) => m.cards.forEach(add)));
  add(game.doraInd);
  const cnt = new Array(14).fill(0);
  for (let r = 1; r <= 13; r++) for (const s of SUITS) if (!seenIds.has(s + r)) cnt[r]++;
  let jokers = 0;
  for (let i = 1; i <= JOKER_COUNT; i++) if (!seenIds.has('JK' + i)) jokers++;
  return { cnt, seenIds, jokers, total: cnt.reduce((a, b) => a + b, 0) + jokers };
}

function repCard(r, seenIds, preferSuit) {
  if (preferSuit && !seenIds.has(preferSuit + r)) return makeCard(preferSuit, r);
  for (const s of SUITS) if (!seenIds.has(s + r)) return makeCard(s, r);
  return makeCard('S', r);
}

/** 聴牌形（4枚相当）の価値: Σ 残り枚数 × (1 + 期待翻)。ジョーカーを引いてもアガれる */
export function tenpaiValue(game, seat, hand, melds, un, assumeRiichi = false, memo) {
  const key = memo ? hand.map((c) => c.id).sort().join(',') + '|' + melds.length : null;
  if (memo && memo.has(key)) return memo.get(key);
  const res = tenpaiValueRaw(game, seat, hand, melds, un, assumeRiichi);
  if (memo) memo.set(key, res);
  return res;
}
/** 自分の最初のツモなら天和/地和の見込みを入れる */
function sitCtx(game, seat) {
  if (!game.inFirstCycle || !game.inFirstCycle() || game.drawCount[seat] !== 0) return {};
  if (game.discards[seat].length > 0 || game.riichi[seat] || game.doubleRiichi[seat]) return {};
  return seat === game.dealer ? { tenhou: true } : { chiihou: true };
}

function tenpaiValueRaw(game, seat, hand, melds, un, assumeRiichi) {
  const waits = waitRanks(hand, melds);
  if (!waits.length) return { tenpai: false, outs: 0, value: 0, waits, avgHan: 0 };
  const ctx = { ...game.ctxFor(seat), riichi: assumeRiichi || game.riichi[seat] };
  const suit0 = hand[0]?.suit;
  let outs = 0, value = 0, hanSum = 0;
  for (const r of waits) {
    const c = un.cnt[r];
    if (!c) continue;
    const rc = repCard(r, un.seenIds, suit0);
    const ev = evaluateWin([...hand, rc], melds, { ...ctx, uraInd: null, enforceYaku: true, tsumo: melds.length === 0, winCard: rc, ...sitCtx(game, seat) });
    if (!ev) continue; // 役がなくてアガれない待ちは数えない
    const han = ev.han;
    outs += c; value += c * (1 + han); hanSum += c * han;
  }
  if (un.jokers) {
    let jk = null;
    for (let i = 1; i <= JOKER_COUNT; i++) if (!un.seenIds.has('JK' + i)) { jk = makeJoker(i); break; }
    const ev = evaluateWin([...hand, jk], melds, { ...ctx, uraInd: null, enforceYaku: true, tsumo: melds.length === 0, winCard: jk, ...sitCtx(game, seat) });
    if (!ev) return { tenpai: waits.length > 0, outs, value, waits, avgHan: outs ? hanSum / outs : 0, yakunashi: true };
    const han = ev.han;
    outs += un.jokers; value += un.jokers * (1 + han); hanSum += un.jokers * han;
  }
  return { tenpai: true, outs, value, waits, avgHan: outs ? hanSum / outs : 0 };
}

/** 門前4枚の価値（聴牌なら即値、そうでなければ1手先読み） */
function handValue(game, seat, hand4, un, memo) {
  const t = tenpaiValue(game, seat, hand4, [], un, false, memo);
  if (t.tenpai) return 4 + t.value;
  let exp = 0;
  const draws = [];
  for (let r = 1; r <= 13; r++) if (un.cnt[r]) draws.push([un.cnt[r], repCard(r, un.seenIds)]);
  if (un.jokers) draws.push([un.jokers, makeJoker(9)]);
  for (const [c, card] of draws) {
    const h5 = [...hand4, card];
    let best = 0;
    for (let i = 0; i < 5; i++) {
      const v = tenpaiValue(game, seat, h5.filter((_, k) => k !== i), [], un, false, memo).value;
      if (v > best) best = v;
    }
    exp += c * best;
  }
  const dora = countDora(hand4, game.doraInd);
  const jokers = hand4.filter((c) => c.joker).length;
  return (exp / Math.max(1, un.total)) * 0.6 + dora * 0.15 + jokers * 1.5;
}

function danger(game, seat, card) {
  if (card.joker) return 0; // ジョーカーは危険度ではなく価値で判断（下で大きく減点）
  let d = 0;
  for (let s = 0; s < 4; s++) {
    if (s === seat || !game.riichi[s]) continue;
    const safe = game.discards[s].some((x) => x.card.rank === card.rank);
    if (!safe) d += 1;
  }
  return d;
}

/** 捨て札を選ぶ: {cardId, riichi} */
export function chooseDiscard(game, seat) {
  const opts = game.discardOptions(seat);
  if (opts.length === 1) return { cardId: opts[0], riichi: false };
  const hand = game.hands[seat];
  const melds = game.melds[seat];
  const un = unseen(game, seat);
  const riichiOpts = new Set(game.riichiOptions(seat));
  const someoneRiichi = game.riichi.some((r, s) => r && s !== seat);
  let best = null;
  const memo = new Map();
  // 鳴いた後は、役つきで待てる（待ちが残っている）捨て方があるなら、それ以外は選ばない
  let liveIds = null;
  if (melds.length && hand.length === 2) {
    liveIds = new Set(opts.filter((id) => {
      const rest = hand.filter((c) => c.id !== id);
      const info = openWaitInfo(game, seat, rest[0], melds, un);
      return info.anyYaku && info.liveOuts > 0;
    }));
  }
  for (const id of opts) {
    if (liveIds && liveIds.size && !liveIds.has(id)) continue;
    const card = hand.find((c) => c.id === id);
    const rest = hand.filter((c) => c.id !== id);
    let v;
    if (melds.length) {
      const info = openWaitInfo(game, seat, rest[0], melds, un);
      v = info.anyYaku && info.liveOuts > 0 ? 4 + info.liveOuts * (1 + info.avgHan) : (isTenpai(rest, melds) ? 0.5 : 0);
    }
    else v = handValue(game, seat, rest, un, memo);
    if (card.joker) v -= 40; // ジョーカーはほぼ手放さない
    // 自分で捨てた牌が待ちになるとフリテン
    const w = waitRanks(rest, melds);
    if (w.length && (card.joker || game.discards[seat].some((d) => d.card.joker) || w.includes(card.rank) || game.discards[seat].some((d) => w.includes(d.card.rank)))) v *= 0.6;
    const dg = danger(game, seat, card);
    if (dg) v -= dg * (v > 8 ? 3 : 10);
    v += game.rng() * 0.01;
    if (!best || v > best.v) best = { id, v };
  }
  let riichi = false;
  if (riichiOpts.has(best.id)) {
    const rest = hand.filter((c) => c.id !== best.id);
    const t = tenpaiValue(game, seat, rest, [], un);
    riichi = t.outs >= 1 && game.wall.length >= 2;
  }
  return { cardId: best.id, riichi };
}

/** 0翻アガリは序盤なら見送ることがある */
export function wantWin(game, seat, ev) {
  if (!ev) return false;
  if (ev.han > 0) return true;
  if (game.riichi[seat]) return true;
  if (game.riichi.some((r, s) => r && s !== seat)) return true;
  return game.wall.length <= 12;
}

export function decideTsumo(game, seat) { return wantWin(game, seat, game.tsumoEval(seat)); }

const SITUATIONAL = ['haitei', 'houtei', 'tenhou', 'chiihou', 'ippatsu', 'doubleRiichi'];

/**
 * 鳴いた後の手（手の内1枚＋鳴き3枚）について、役つきで待てる枚数を数える。
 * 海底・河底・天和・地和などの状況役には頼らない。門前ツモは鳴いているので付かない。
 */
export function openWaitInfo(game, seat, keep, melds, un) {
  const cands = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) cands.push(makeCard(s, r));
  for (let i = 1; i <= JOKER_COUNT; i++) cands.push(makeJoker(i));
  let liveOuts = 0, anyYaku = false, hanSum = 0;
  for (const c of cands) {
    const ev = evaluateWin([keep, c], melds, { doraInd: game.doraInd, uraInd: null, riichi: false, winCard: c, tsumo: false, enforceYaku: true });
    if (!ev) continue;
    if (!ev.yaku.some((y) => y.han > 0 && !SITUATIONAL.includes(y.key))) continue;
    anyYaku = true;
    if (un.seenIds.has(c.id)) continue;
    liveOuts++; hanSum += ev.han;
  }
  return { anyYaku, liveOuts, avgHan: liveOuts ? hanSum / liveOuts : 0 };
}

/** 鳴き・ロンの判断 */
export function decideClaim(game, seat, opt) {
  if (opt.ron && wantWin(game, seat, opt.ron)) return { type: 'ron' };
  if (!opt.pon && !opt.chi) return { type: 'pass' };
  const un = unseen(game, seat);
  const hand = game.hands[seat];
  const card = game.pending.card;
  const cur = tenpaiValue(game, seat, hand, [], un);
  const curV = cur.tenpai ? 4 + cur.value : handValue(game, seat, hand, un);
  let best = null;
  const tryCall = (type, ids) => {
    const rest = hand.filter((c) => !ids.includes(c.id));
    const meldCards = [...hand.filter((c) => ids.includes(c.id)), card];
    const melds = [{ type, cards: meldCards }];
    for (const keep of rest) {
      // 鳴いた直後に1枚捨てて keep を残した場合に、役つきで待てて、かつ待ちが残っていること
      const info = openWaitInfo(game, seat, keep, melds, un);
      if (!info.anyYaku || info.liveOuts <= 0) continue; // アガれない状態が確定 → 鳴かない
      const v = 4 + info.liveOuts * (1 + info.avgHan);
      if (!best || v > best.v) best = { v, type, ids };
    }
  };
  for (const ids of opt.pon || []) tryCall('set', ids);
  for (const ids of opt.chi || []) tryCall('run', ids);
  // 門前でまだ聴牌していないなら、鳴いてすぐ役つき聴牌になれるときは積極的に鳴く
  const ratio = cur.tenpai ? 1.1 : 0.8;
  if (best && best.v > curV * ratio && !(cur.tenpai && cur.outs >= 4 && cur.avgHan >= best.v / 8)) {
    return { type: best.type === 'set' ? 'pon' : 'chi', cards: best.ids };
  }
  return { type: 'pass' };
}

/** 1手分CPUを動かす（discardフェーズ） */
export function cpuTurn(game, seat) {
  if (game.tsumoEval(seat) && decideTsumo(game, seat)) { game.tsumo(seat); return { type: 'tsumo' }; }
  const d = chooseDiscard(game, seat);
  game.discard(seat, d.cardId, { riichi: d.riichi });
  return { type: 'discard', ...d };
}

/** claimsフェーズでCPU全員の判断を入れる（humanSeatは除く） */
export function cpuClaims(game, humanSeat = -1) {
  const p = game.pending;
  for (const s of Object.keys(p.options).map(Number)) {
    if (s === humanSeat || p.decisions[s]) continue;
    if (game.pending !== p) return;
    game.claim(s, decideClaim(game, s, p.options[s]));
  }
}
