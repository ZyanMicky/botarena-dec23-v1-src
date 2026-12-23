// Duel log export / import: the full log as JSON, verified by its hash on the way back in.
import { hashDuelLog } from "./duel-engine.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.game !== "BotArena" || !Array.isArray(log.playings) || log.playings.length !== 2)
    throw new Error("Not a BotArena duel log (need game, seed, two playings).");
  const steps = log.playings.reduce((n, p) => n + p.steps.length, 0);
  if (steps !== 60) throw new Error(`Duel log must hold 60 order steps (30 x 2 playings), found ${steps}.`);
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash)
    throw new Error(`Hash mismatch: log says ${log.hash}, contents hash to ${recomputed}. Log was altered.`);
  return log;
}
