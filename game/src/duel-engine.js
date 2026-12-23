// Duel engine — the sealed-bid rules, exactly:
// 30 orders (size 1-5, ceiling 8-28) · each bot starts each playing with 24 capacity ·
// cost = 3/unit · valid bid: cost < bid <= ceiling and size <= capacity left ·
// lowest valid bid wins, equal bids go to Seat A (fixed priority, shown in the UI) ·
// winner spends capacity, earns bid - cost · no valid bid = order to nobody ·
// the same 30 orders are played twice with seats swapped; higher total wins, equal = draw.
import { seededUnit } from "./bot-interface.js";

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = "A";

export function ordersFromSeed(seed) {
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(seededUnit(`${seed}|order|${i}|size`) * 5);
    const ceiling = 8 + Math.floor(seededUnit(`${seed}|order|${i}|ceil`) * 21);
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && order.size <= capacityLeft;
}

function playOnce(seed, orders, seatA, seatB, playing) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const history = [];
  const steps = orders.map((order) => {
    const mkState = (seat) => ({
      seed, playing, seat, orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
      size: order.size, ceiling: order.ceiling, cost: order.cost,
      capacityLeft: cap[seat], score: score[seat], opponentScore: score[seat === "A" ? "B" : "A"],
      history: history.slice(),
    });
    const bidA = seatA.bid(mkState("A"));
    const bidB = seatB.bid(mkState("B"));
    const validA = isValidBid(bidA, order, cap.A);
    const validB = isValidBid(bidB, order, cap.B);
    let winnerSeat = null, why;
    if (validA && validB) {
      if (bidA < bidB) { winnerSeat = "A"; why = `lowest valid bid ${bidA} beats ${bidB}`; }
      else if (bidB < bidA) { winnerSeat = "B"; why = `lowest valid bid ${bidB} beats ${bidA}`; }
      else { winnerSeat = TIE_PRIORITY_SEAT; why = `equal bids ${bidA} — fixed Seat ${TIE_PRIORITY_SEAT} priority decides`; }
    } else if (validA || validB) {
      winnerSeat = validA ? "A" : "B";
      const loserBid = validA ? bidB : bidA;
      why = loserBid == null ? "opponent passed — only valid bid wins"
        : `opponent bid ${loserBid} invalid (must be > cost ${order.cost}, <= ceiling ${order.ceiling}, capacity enough)`;
    } else {
      why = `no valid bid (cost ${order.cost}, ceiling ${order.ceiling}) — order goes to nobody`;
    }
    let profit = 0;
    if (winnerSeat) {
      const winBid = winnerSeat === "A" ? bidA : bidB;
      profit = winBid - order.cost;
      cap[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const step = {
      playing, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatAId: seatA.id, seatBId: seatB.id, bidA: bidA ?? null, bidB: bidB ?? null,
      validA, validB, winnerSeat, winnerId: winnerSeat === "A" ? seatA.id : winnerSeat === "B" ? seatB.id : null,
      profit, why, capAfterA: cap.A, capAfterB: cap.B, scoreAfterA: score.A, scoreAfterB: score.B,
    };
    history.push(step);
    return step;
  });
  return { playing, seatAId: seatA.id, seatBId: seatB.id, steps, scoreA: score.A, scoreB: score.B, capLeftA: cap.A, capLeftB: cap.B };
}

// runDuel(seed, botX, botY): playing 1 X in Seat A, playing 2 seats swapped. Pure + deterministic.
export function runDuel(seed, botX, botY) {
  const orders = ordersFromSeed(seed);
  const p1 = playOnce(seed, orders, botX, botY, 1);
  const p2 = playOnce(seed, orders, botY, botX, 2);
  const totalX = p1.scoreA + p2.scoreB;
  const totalY = p1.scoreB + p2.scoreA;
  const log = {
    game: "BotArena", version: 1, seed: String(seed), botX: botX.id, botY: botY.id,
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, tiePrioritySeat: TIE_PRIORITY_SEAT },
    orders, playings: [p1, p2], totalX, totalY,
    winnerId: totalX > totalY ? botX.id : totalY > totalX ? botY.id : null,
  };
  log.hash = hashDuelLog(log);
  return log;
}

// Short stable hash of the whole log (FNV-1a 64-bit over canonical JSON, 12 hex chars shown).
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0xcbf29ce4, h2 = 0x84222325;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i); h1 = Math.imul(h1, 0x01000193);
    h2 ^= text.charCodeAt(i) + (h1 >>> 8); h2 = Math.imul(h2, 0x01000193);
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

export function runRoundRobin(bots, baseSeed) {
  const rows = new Map(bots.map((b) => [b.id, { bot: b, w: 0, d: 0, l: 0, pts: 0, scoreSum: 0, duels: 0 }]));
  const matches = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    // Each pair meets twice: both seat orders, different seeds.
    for (const swap of [false, true]) {
      const x = swap ? bots[j] : bots[i], y = swap ? bots[i] : bots[j];
      const log = runDuel(`${baseSeed}-${bots[i].id}-${bots[j].id}-${swap ? 2 : 1}`, x, y);
      matches.push(log);
      const rx = rows.get(x.id), ry = rows.get(y.id);
      rx.duels++; ry.duels++; rx.scoreSum += log.totalX; ry.scoreSum += log.totalY;
      if (log.winnerId === x.id) { rx.w++; ry.l++; rx.pts += 3; }
      else if (log.winnerId === y.id) { ry.w++; rx.l++; ry.pts += 3; }
      else { rx.d++; ry.d++; rx.pts += 1; ry.pts += 1; }
    }
  }
  const table = [...rows.values()].sort((a, b) => b.pts - a.pts || b.scoreSum - a.scoreSum);
  return { table, matches };
}

export function compareVersions(botX, botY, opponents, seeds) {
  const legs = opponents.map((opp) => {
    let xScore = 0, yScore = 0, xWins = 0, yWins = 0;
    const changed = [];
    for (const seed of seeds) {
      const lx = runDuel(seed, botX, opp);
      const ly = runDuel(seed, botY, opp);
      xScore += lx.totalX; yScore += ly.totalX;
      if (lx.winnerId === botX.id) xWins++;
      if (ly.winnerId === botY.id) yWins++;
      lx.playings.forEach((p, pi) => p.steps.forEach((s, si) => {
        const t = ly.playings[pi].steps[si];
        const mine = (st, id) => (st.winnerId === id ? st.profit : 0);
        if (mine(s, botX.id) !== mine(t, botY.id) || (s.winnerId === botX.id) !== (t.winnerId === botY.id)) {
          changed.push({ seed, playing: pi + 1, order: si + 1, size: s.size, ceiling: s.ceiling,
            xBid: s.seatAId === botX.id ? s.bidA : s.bidB, yBid: t.seatAId === botY.id ? t.bidA : t.bidB,
            xProfit: mine(s, botX.id), yProfit: mine(t, botY.id), opp: opp.id });
        }
      }));
    }
    return { opp, xScore, yScore, xWins, yWins, changed };
  });
  return { legs, changed: legs.flatMap((l) => l.changed),
    xTotal: legs.reduce((a, l) => a + l.xScore, 0), yTotal: legs.reduce((a, l) => a + l.yScore, 0) };
}
