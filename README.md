# BotArena — replayable sealed-bid duel arena for autonomous bots

[![make.fun](https://img.shields.io/badge/make.fun-BotArena-ffb020)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?ref=3p4skphc)

Two autonomous bot strategies duel over 30 delivery orders. Watch the duel order by
order, replay any finished duel from its seed, run the round-robin leaderboard, and
compare two versions of your bot on identical tasks. Fully deterministic: the same
seed and the same two bots always produce exactly the same duel log (shown with its
short hash). No network, no build step, no libraries.

## Open the app

Serve the `game/` folder with any static HTTP server and open it in desktop Chrome:

```sh
cd game && python3 -m http.server 8080   # then open http://localhost:8080
```

(ES modules do not load from a double-clicked `file://` page; a static server is all
it needs. Nothing is fetched from the network.)

## The duel rules

- A duel is exactly **30 delivery orders**, each needing **1–5 capacity units** with a
  **price ceiling of 8–28 points**.
- Each bot starts each playing with **24 capacity units**. Cost is **3 points per unit**.
- On every order both bots see the size, the ceiling and their own capacity left, and
  submit one hidden integer bid, or pass.
- A bid is valid only if it is **above cost** and **not above the ceiling**, and the bot
  has enough capacity left. An order with no valid bid goes to nobody.
- The **lowest valid bid wins**; on equal bids the fixed **Seat A priority** decides
  (shown on every bot card).
- The winner spends the capacity and earns **its bid minus its cost**.
- The same 30 orders are played **twice with the seats swapped** (capacity reset to 24).
  The higher total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step forward
   and back, scrub; both bids, winner, capacity left and running score are visible.
2. **Replay** — reopen any finished duel from its seed and step through every order,
   with the seed, the duel-log hash, and why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair twice, both seat
   orders): wins, draws, losses, league points (3 per win, 1 per draw), average score,
   plus a head-to-head matrix.
4. **Version comparison** — run version X and version Y against the same three
   opponents on the same seeds; see the score difference and the orders whose result
   changed.
5. **Developer page** — the bot interface and JSON export/import of a full duel log
   (import verifies the log hash and loads it into Replay).

Built-in bots: **Sprint** (bids low to win volume), **Marge** (bids for margin),
**Taktik v1 / v2** (adapt to remaining capacity and orders left), **Zufall-fix**
(seeded pseudo-random) and **Wall** (only big, rich orders). All deterministic.

## Bot interface

A bot is a JavaScript object in `game/src/bot-interface.js`:

```js
export const MY_BOT = {
  id: "my-bot", name: "MyBot", color: "#ffffff",
  tagline: "What it does, in one line",
  bid(visibleState) {
    // visibleState = { orderIndex, ordersLeft, size, ceiling, cost,
    //                  capacityLeft, seat, score, opponentScore, history }
    if (visibleState.size > visibleState.capacityLeft) return null; // pass
    return visibleState.cost + 2; // integer bid, must be cost < bid <= ceiling
  },
};
```

Add it to `BUILT_IN_BOTS` in the same file and it appears in every screen. For
randomness use the exported `seededUnit(key)` helper, never `Math.random`, so replays
stay exact. The engine (`game/src/duel-engine.js`, `runDuel(seed, botX, botY)`) is
pure and also runs under Node: `node tests/selftest.mjs` verifies determinism, the
rules, export/import and the league.

## License

MIT — see `LICENSE`. No third-party libraries are used.

---
Built for make.fun · referral ref `3p4skphc` · https://make.fun/?ref=3p4skphc
