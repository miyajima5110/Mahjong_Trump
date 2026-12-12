// CPU同士の対局シミュレーション: node tools/sim.mjs [試合数]
import { Game, makeRng } from '../src/engine.js';
import { cpuTurn, cpuClaims } from '../src/ai.js';
const N = Number(process.argv[2] || 200);
const st = { matches: 0, rounds: 0, ron: 0, tsumo: 0, draw: 0, zeroHanWins: 0, riichi: 0, calls: 0, jokerDiscards: 0, winsWithJoker: 0, hanSum: 0, wins: 0, maxScore: -999, minScore: 999, maxHan: 0 };
const yakuCount = {};
let riichiTenhouConflict = 0, tanyaoJoker = 0;
let handsTotal = 0, renchanTotal = 0, maxHands = 0;
let jokerIndicatorRounds = 0, bothJokerIndicatorRounds = 0;
const t0 = Date.now();
for (let seed = 1000; seed < 1000 + N; seed++) {
  const g = new Game({ rng: makeRng(seed) });
  g.startRound();
  let guard = 0;
  while (g.pending.kind !== 'matchEnd') {
    if (++guard > 50000) throw new Error('stuck seed ' + seed);
    const p = g.pending;
    if (p.kind === 'discard') cpuTurn(g, p.seat);
    else if (p.kind === 'claims') cpuClaims(g);
    else {
      if (g.scores.reduce((a, b) => a + b, 0) !== 40) throw new Error('sum != 40 seed ' + seed);
      st.jokerDiscards += g.discards.flat().filter((d) => d.card.joker).length;
      if (g.doraInd.joker || g.uraInd.joker) jokerIndicatorRounds++;
      if (g.doraInd.joker && g.uraInd.joker) bothJokerIndicatorRounds++;
      g.nextRound();
    }
  }
  st.matches++;
  handsTotal += g.history.length; renchanTotal += g.history.filter((h) => h.renchan).length; maxHands = Math.max(maxHands, g.history.length);
  for (const h of g.history) {
    st.rounds++; st[h.type]++;
    st.riichi += h.riichiSeats.filter(Boolean).length;
    st.calls += h.meldCount.reduce((a, b) => a + b, 0);
    if (h.eval) {
      st.wins++; st.hanSum += h.eval.han; st.maxHan = Math.max(st.maxHan, h.eval.han);
      if (h.eval.winScore === 0) st.zeroHanWins++;
      if (h.eval.cards.some((c) => c.joker)) st.winsWithJoker++;
      for (const y of h.eval.yaku) yakuCount[y.name] = (yakuCount[y.name] || 0) + 1;
      const ks = h.eval.yaku.map((y) => y.key);
      if (ks.includes('tanyao') && h.eval.jokers > 0) tanyaoJoker++;
      if ((ks.includes('riichi') || ks.includes('doubleRiichi')) && (ks.includes('tenhou') || ks.includes('chiihou'))) riichiTenhouConflict++;
    }
  }
  st.maxScore = Math.max(st.maxScore, ...g.scores); st.minScore = Math.min(st.minScore, ...g.scores);
}
st.avgHan = +(st.hanSum / st.wins).toFixed(2);
st.ms = Date.now() - t0;
console.log(JSON.stringify({ ...st, handsTotal, avgHandsPerMatch: +(handsTotal / N).toFixed(2), renchanTotal, maxHandsInMatch: maxHands, jokerIndicatorRounds, bothJokerIndicatorRounds, riichiTenhouConflict, tanyaoJoker, yakuCount }, null, 1));
