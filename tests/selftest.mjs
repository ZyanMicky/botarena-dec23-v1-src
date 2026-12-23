// Deterministic selftest for the BotArena engine. Run: node tests/selftest.mjs
import { BUILT_IN_BOTS, botById } from "../game/src/bot-interface.js";
import { runDuel, runRoundRobin, compareVersions, isValidBid } from "../game/src/duel-engine.js";
import { exportDuelLogJson, importDuelLogJson } from "../game/src/duel-log-export-import.js";

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}`); };

const a = runDuel("424242", botById("taktik-v2"), botById("sprint"));
const b = runDuel("424242", botById("taktik-v2"), botById("sprint"));
check("same seed+bots => identical log & hash", JSON.stringify(a) === JSON.stringify(b) && a.hash === b.hash);
const c = runDuel("999", botById("taktik-v2"), botById("sprint"));
check("different seed diverges", c.hash !== a.hash && JSON.stringify(c.orders) !== JSON.stringify(a.orders));
check("30 orders, size 1-5, ceiling 8-28", a.orders.length === 30 &&
  a.orders.every((o) => o.size >= 1 && o.size <= 5 && o.ceiling >= 8 && o.ceiling <= 28 && o.cost === 3 * o.size));
check("two playings, seats swapped, 60 steps", a.playings.length === 2 &&
  a.playings[0].seatAId === a.playings[1].seatBId && a.playings[0].seatBId === a.playings[1].seatAId &&
  a.playings.every((p) => p.steps.length === 30));
check("capacity starts 24, never negative, winner spends size", a.playings.every((p) => {
  let capA = 24, capB = 24;
  return p.steps.every((s) => {
    if (s.winnerSeat === "A") capA -= s.size;
    if (s.winnerSeat === "B") capB -= s.size;
    return s.capAfterA === capA && s.capAfterB === capB && capA >= 0 && capB >= 0;
  });
}));
check("profit = bid - cost, totals consistent", a.playings.every((p) =>
  p.steps.every((s) => !s.winnerSeat || s.profit === (s.winnerSeat === "A" ? s.bidA : s.bidB) - s.cost)) &&
  a.totalX === a.playings[0].scoreA + a.playings[1].scoreB &&
  a.totalY === a.playings[0].scoreB + a.playings[1].scoreA);
check("lowest valid bid wins; equal bids -> Seat A", a.playings.every((p) => p.steps.every((s) => {
  if (s.validA && s.validB) return s.bidA === s.bidB ? s.winnerSeat === "A"
    : s.winnerSeat === (s.bidA < s.bidB ? "A" : "B");
  if (!s.validA && !s.validB) return s.winnerSeat === null;
  return s.winnerSeat === (s.validA ? "A" : "B");
})));
check("validity rule: cost < bid <= ceiling + capacity",
  isValidBid(10, { size: 2, ceiling: 20, cost: 6 }, 24) &&
  !isValidBid(6, { size: 2, ceiling: 20, cost: 6 }, 24) &&
  !isValidBid(21, { size: 2, ceiling: 20, cost: 6 }, 24) &&
  !isValidBid(10, { size: 5, ceiling: 20, cost: 15 }, 4));
check("replay from seed reproduces every step",
  JSON.stringify(runDuel(a.seed, botById(a.botX), botById(a.botY)).playings) === JSON.stringify(a.playings));
const roundTrip = importDuelLogJson(exportDuelLogJson(a));
check("export/import JSON round-trip + hash verify", roundTrip.hash === a.hash);
let tamperCaught = false;
try { const t = JSON.parse(exportDuelLogJson(a)); t.totalX += 1; importDuelLogJson(JSON.stringify(t)); }
catch { tamperCaught = true; }
check("tampered log rejected on import", tamperCaught);
const league = runRoundRobin(BUILT_IN_BOTS, "league-7");
check("round-robin: 6 bots, 30 duels, pts = 3W + D", league.matches.length === 30 &&
  league.table.every((r) => r.duels === 10 && r.pts === 3 * r.w + r.d && r.w + r.d + r.l === 10));
const cmp = compareVersions(botById("taktik-v1"), botById("taktik-v2"),
  [botById("sprint"), botById("marge"), botById("wall")], ["101", "202", "303", "404"]);
check("version comparison: 3 opponents, delta + changed orders",
  cmp.legs.length === 3 && cmp.changed.length > 0 && Number.isInteger(cmp.yTotal - cmp.xTotal));
console.log(`compare taktik-v1=${cmp.xTotal} taktik-v2=${cmp.yTotal} delta=${cmp.yTotal - cmp.xTotal} changed=${cmp.changed.length}`);
console.log(`sample duel seed=${a.seed} hash=#${a.hash} ${a.botX} ${a.totalX}-${a.totalY} ${a.botY}`);
console.log(`SELFTEST ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
