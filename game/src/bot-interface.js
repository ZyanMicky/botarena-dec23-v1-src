// Bot interface: a bot is { id, name, tagline, color, bid(visibleState) }.
// bid() receives ONLY what the rules let it see and returns an integer bid or null (pass).
// visibleState = { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, seat,
//                  score, opponentScore, history }  // history = past orders of this playing
// A bid is valid only when cost < bid <= ceiling and size <= capacityLeft (engine enforces).

export function clampBid(state, wanted) {
  if (state.size > state.capacityLeft) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost || bid > state.ceiling) return null;
  return bid;
}

// Deterministic pseudo-random in [0,1) from a string key — same key, same value, forever.
export function seededUnit(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export const BOT_SPRINT = {
  id: "sprint", name: "Sprint", color: "#ffb020",
  tagline: "Bids cost+1: wins volume, thin margin",
  bid(state) { return clampBid(state, state.cost + 1); },
};

export const BOT_MARGE = {
  id: "marge", name: "Marge", color: "#ff5d8f",
  tagline: "Holds out for a fat margin, passes thin orders",
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 5) return null;
    return clampBid(state, state.cost + Math.max(4, Math.round(margin * 0.72)));
  },
};

function taktikBid(state, reservePerOrder, marginShare, minDensity) {
  // Spend capacity where points-per-unit is best; keep a reserve while orders remain.
  const margin = state.ceiling - state.cost;
  if (margin < 2) return null;
  const density = margin / state.size;
  const scarce = state.capacityLeft < reservePerOrder * state.ordersLeft;
  if (scarce && density < minDensity) return null;       // save units for richer orders
  const share = density >= 4 ? 0.34 : density >= 2.6 ? 0.5 : 0.68;
  return clampBid(state, state.cost + Math.max(1, Math.round(margin * share * marginShare)));
}

export const BOT_TAKTIK_V1 = {
  id: "taktik-v1", name: "Taktik v1", color: "#38d6c4",
  tagline: "Adapts to capacity left and orders remaining",
  bid(state) { return taktikBid(state, 0.8, 1.0, 2.2); },
};

export const BOT_TAKTIK_V2 = {
  id: "taktik-v2", name: "Taktik v2", color: "#4da3ff",
  tagline: "v1 tuned: stricter density filter, holds margin",
  bid(state) { return taktikBid(state, 0.8, 1.25, 2.8); },
};

export const BOT_ZUFALL = {
  id: "zufall-fix", name: "Zufall-fix", color: "#b78bff",
  tagline: "Seeded pseudo-random bid in the valid range",
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 1 || state.size > state.capacityLeft) return null;
    const r = seededUnit(`${state.seed}|zufall|${state.playing}|${state.orderIndex}|${state.seat}`);
    if (r < 0.12) return null;
    return clampBid(state, state.cost + 1 + Math.floor(r * margin));
  },
};

export const BOT_WALL = {
  id: "wall", name: "Wall", color: "#8ee06a",
  tagline: "Only takes big, rich orders; guards capacity",
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (state.size < 3 || margin < 7) return null;
    return clampBid(state, state.cost + Math.max(3, Math.round(margin * 0.55)));
  },
};

export const BUILT_IN_BOTS = [BOT_SPRINT, BOT_MARGE, BOT_TAKTIK_V1, BOT_TAKTIK_V2, BOT_ZUFALL, BOT_WALL];
export const botById = (id) => BUILT_IN_BOTS.find((b) => b.id === id) || BUILT_IN_BOTS[0];
