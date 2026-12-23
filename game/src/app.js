// BotArena app: Arena (live duel), Replay, Leaderboard, Version Comparison, Developer.
// Every screen is driven by duel-engine.js runDuel() — no hard-coded results anywhere.
import { BUILT_IN_BOTS, botById } from "./bot-interface.js";
import { runDuel, runRoundRobin, compareVersions, START_CAPACITY } from "./duel-engine.js";
import { exportDuelLogJson, downloadDuelLog, importDuelLogJson } from "./duel-log-export-import.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botOptions = (sel) => BUILT_IN_BOTS.map((b) =>
  `<option value="${b.id}"${b.id === sel ? " selected" : ""}>${b.name} — ${b.tagline}</option>`).join("");
const RULES_STRIP = `<div class="rules"><b>Sealed-bid rules:</b> 30 orders · size 1–5 · ceiling 8–28 pts ·
  each bot starts each playing with <b>24 capacity</b> · cost <b>3 pts/unit</b> · valid bid: <b>cost &lt; bid ≤ ceiling</b>
  + enough capacity · <b>lowest valid bid wins</b> · equal bids → <b>Seat A priority</b> (fixed) ·
  winner spends capacity, earns <b>bid − cost</b> · no valid bid → nobody · same 30 orders played
  <b>twice, seats swapped</b> · higher total wins, equal totals draw.</div>`;

function seedHashBanner(log) {
  return `<div class="seedhash"><div><div class="cap">Seed</div><div class="big">${esc(log.seed)}</div></div>
    <div><div class="cap">Duel-log hash</div><div class="big hash">#${log.hash}</div></div>
    <div class="muted">Same seed + same bots ⇒ identical log, every time.<br>
    ${botById(log.botX).name} <b>${log.totalX}</b> — <b>${log.totalY}</b> ${botById(log.botY).name}
    ${log.winnerId ? `· winner <b>${botById(log.winnerId).name}</b>` : "· draw"}</div></div>`;
}

function botCard(bot, seat, bid, valid, cap, score, isWinner) {
  const bidHtml = bid == null ? `<span class="pass">PASS</span>`
    : `<span class="${valid ? "" : "invalid"}">${bid}</span> <small>pts${valid ? "" : " INVALID"}</small>`;
  return `<div class="botcard${isWinner ? " win" : ""}" style="border-top:6px solid ${bot.color}">
    <div class="seat">SEAT ${seat}${seat === "A" ? " · wins equal bids" : ""}${isWinner ? " · ★ WINS ORDER" : ""}</div>
    <div class="name" style="color:${bot.color}">${bot.name}</div><div class="tag">${bot.tagline}</div>
    <div class="bid">${bidHtml}</div>
    <div class="nums"><span>Capacity left</span><b>${cap} / ${START_CAPACITY}</b></div>
    <div class="bar"><i style="width:${(cap / START_CAPACITY) * 100}%;background:${bot.color}"></i></div>
    <div class="nums"><span>Score this playing</span><b>${score} pts</b></div></div>`;
}

function stageHtml(log, flatIndex) {
  const steps = log.playings.flatMap((p) => p.steps);
  const s = steps[Math.max(0, Math.min(59, flatIndex))];
  const seatA = botById(s.seatAId), seatB = botById(s.seatBId);
  const strip = log.playings[s.playing - 1].steps.map((st, i) => {
    const done = i <= s.orderIndex;
    const col = !done ? "" : st.winnerId ? `background:${botById(st.winnerId).color};color:#141414;font-weight:700` : "background:#3a3f55";
    return `<div class="cell${i === s.orderIndex ? " cur" : ""}" style="${col}" title="order ${i + 1}">${i + 1}</div>`;
  }).join("");
  return `${seedHashBanner(log)}
  <div class="stage">
    ${botCard(seatA, "A", s.bidA, s.validA, s.capAfterA, s.scoreAfterA, s.winnerSeat === "A")}
    <div class="ordercard"><div class="ord">Playing ${s.playing} of 2 ${s.playing === 2 ? "(seats swapped)" : ""} · Order ${s.orderIndex + 1} / 30</div>
      <div class="size">${s.size} units</div><div class="pips">${"▣".repeat(s.size)}${"▢".repeat(5 - s.size)}</div>
      <div>Price ceiling <b>${s.ceiling} pts</b> · cost <b>${s.cost} pts</b> (3/unit)</div>
      <div class="why">${s.winnerId ? `<b>${botById(s.winnerId).name}</b> wins, earns <b>+${s.profit} pts</b> — ` : "<b>Nobody</b> wins — "}${esc(s.why)}</div>
    </div>
    ${botCard(seatB, "B", s.bidB, s.validB, s.capAfterB, s.scoreAfterB, s.winnerSeat === "B")}
  </div>
  <div class="strip">${strip}</div>
  <div class="muted">Order strip (playing ${s.playing}): coloured = winner of that order, grey = nobody, outlined = current.</div>`;
}

// ---------- Arena / live duel ----------
const arena = { a: "taktik-v2", b: "marge", seed: "424242", log: null, idx: 14, timer: null };
function renderArena() {
  arena.log = runDuel(arena.seed, botById(arena.a), botById(arena.b));
  $("#screen-arena").innerHTML = `
    <div class="controls">
      <div><label>Bot A (Seat A first)</label><select id="arena-a">${botOptions(arena.a)}</select></div>
      <div><label>Bot B</label><select id="arena-b">${botOptions(arena.b)}</select></div>
      <div><label>Seed</label><input id="arena-seed" value="${esc(arena.seed)}" size="10"></div>
      <button class="btn" id="arena-new">▶ New duel</button>
      <span class="muted">Hidden bids are revealed together, order by order.</span>
    </div>
    <div id="arena-stage"></div>
    <div class="transport">
      <button class="btn ghost" id="arena-back">⏮ Step back</button>
      <button class="btn" id="arena-play">▶ Play</button>
      <button class="btn ghost" id="arena-fwd">Step forward ⏭</button>
      <input type="range" id="arena-scrub" min="0" max="59" value="${arena.idx}">
      <b id="arena-pos"></b>
    </div>${RULES_STRIP}`;
  const draw = () => {
    $("#arena-stage").innerHTML = stageHtml(arena.log, arena.idx);
    $("#arena-scrub").value = arena.idx;
    $("#arena-pos").textContent = `Step ${arena.idx + 1} / 60`;
  };
  const stop = () => { clearInterval(arena.timer); arena.timer = null; $("#arena-play").textContent = "▶ Play"; };
  $("#arena-new").onclick = () => { arena.a = $("#arena-a").value; arena.b = $("#arena-b").value; arena.seed = $("#arena-seed").value.trim() || "1"; arena.idx = 0; stop(); renderArena(); };
  $("#arena-fwd").onclick = () => { arena.idx = Math.min(59, arena.idx + 1); draw(); };
  $("#arena-back").onclick = () => { arena.idx = Math.max(0, arena.idx - 1); draw(); };
  $("#arena-scrub").oninput = (e) => { arena.idx = +e.target.value; draw(); };
  $("#arena-play").onclick = () => {
    if (arena.timer) return stop();
    if (arena.idx >= 59) arena.idx = 0;
    $("#arena-play").textContent = "⏸ Pause";
    arena.timer = setInterval(() => { if (arena.idx >= 59) return stop(); arena.idx++; draw(); }, 650);
  };
  draw();
}

// ---------- Replay ----------
const replay = { a: "taktik-v2", b: "marge", seed: "424242", log: null, idx: 44 };
function renderReplay() {
  if (!replay.log) replay.log = runDuel(replay.seed, botById(replay.a), botById(replay.b));
  const log = replay.log;
  $("#screen-replay").innerHTML = `
    <div class="controls">
      <div><label>Replay seed</label><input id="rp-seed" value="${esc(log.seed)}" size="10"></div>
      <div><label>Bot X</label><select id="rp-a">${botOptions(log.botX)}</select></div>
      <div><label>Bot Y</label><select id="rp-b">${botOptions(log.botY)}</select></div>
      <button class="btn" id="rp-open">↺ Open replay from seed</button>
      <button class="btn ghost" id="rp-export">Export log JSON</button>
    </div>
    <div id="rp-stage"></div>
    <div class="transport">
      <button class="btn ghost" id="rp-back">⏮ Prev order</button>
      <button class="btn ghost" id="rp-fwd">Next order ⏭</button>
      <input type="range" id="rp-scrub" min="0" max="59" value="${replay.idx}">
      <b id="rp-pos"></b>
    </div>
    <div id="rp-why"></div>${RULES_STRIP}`;
  const draw = () => {
    const steps = log.playings.flatMap((p) => p.steps);
    const s = steps[replay.idx];
    $("#rp-stage").innerHTML = stageHtml(log, replay.idx);
    $("#rp-scrub").value = replay.idx;
    $("#rp-pos").textContent = `Playing ${s.playing} · Order ${s.orderIndex + 1}/30`;
    $("#rp-why").innerHTML = `<div class="why" style="font-size:16px">Why: order ${s.orderIndex + 1} (size ${s.size}, ceiling ${s.ceiling}, cost ${s.cost}) —
      ${botById(s.seatAId).name} bid <b>${s.bidA ?? "pass"}</b>, ${botById(s.seatBId).name} bid <b>${s.bidB ?? "pass"}</b> ⇒ ${esc(s.why)}${s.winnerId ? `, profit +${s.profit}` : ""}.</div>`;
  };
  $("#rp-open").onclick = () => { replay.log = runDuel($("#rp-seed").value.trim() || "1", botById($("#rp-a").value), botById($("#rp-b").value)); replay.idx = 0; renderReplay(); };
  $("#rp-export").onclick = () => downloadDuelLog(log);
  $("#rp-fwd").onclick = () => { replay.idx = Math.min(59, replay.idx + 1); draw(); };
  $("#rp-back").onclick = () => { replay.idx = Math.max(0, replay.idx - 1); draw(); };
  $("#rp-scrub").oninput = (e) => { replay.idx = +e.target.value; draw(); };
  draw();
}

// ---------- Leaderboard ----------
function renderLeague() {
  const { table, matches } = runRoundRobin(BUILT_IN_BOTS, "league-7");
  const rows = table.map((r, i) => `<tr class="${i === 0 ? "top" : ""}">
    <td>${i + 1}. <b style="color:${r.bot.color}">●</b> <b>${r.bot.name}</b> <span class="muted">${r.bot.tagline}</span></td>
    <td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td><b>${r.pts}</b></td><td>${(r.scoreSum / r.duels).toFixed(1)}</td></tr>`).join("");
  const cells = BUILT_IN_BOTS.map((row) => `<tr><td><b>${row.name}</b></td>` + BUILT_IN_BOTS.map((col) => {
    if (row.id === col.id) return "<td>—</td>";
    const ms = matches.filter((m) => [m.botX, m.botY].includes(row.id) && [m.botX, m.botY].includes(col.id));
    const mine = ms.reduce((a, m) => a + (m.botX === row.id ? m.totalX : m.totalY), 0);
    const theirs = ms.reduce((a, m) => a + (m.botX === row.id ? m.totalY : m.totalX), 0);
    return `<td class="${mine > theirs ? "pos" : mine < theirs ? "neg" : ""}">${mine}–${theirs}</td>`;
  }).join("") + "</tr>").join("");
  $("#screen-league").innerHTML = `<div class="panel"><h2>Leaderboard — round-robin, every pair twice (both seat orders)</h2>
    <p class="muted">${BUILT_IN_BOTS.length} built-in bots · ${matches.length} duels · seeds league-7-… · league points: 3 per win, 1 per draw · each duel = 30 orders × 2 playings, seats swapped.</p>
    <table><tr><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th></tr>${rows}</table>
    <h3>Head-to-head total score (both duels)</h3>
    <table><tr><th></th>${BUILT_IN_BOTS.map((b) => `<th>${b.name}</th>`).join("")}</tr>${cells}</table></div>${RULES_STRIP}`;
}

// ---------- Version comparison ----------
const compare = { x: "taktik-v1", y: "taktik-v2" };
function renderCompare() {
  const opponents = BUILT_IN_BOTS.filter((b) => b.id !== compare.x && b.id !== compare.y).slice(0, 3);
  const seeds = ["101", "202", "303", "404"];
  const res = compareVersions(botById(compare.x), botById(compare.y), opponents, seeds);
  const delta = res.yTotal - res.xTotal;
  const legs = res.legs.map((l) => `<tr><td><b>${l.opp.name}</b></td><td>${l.xScore} (${l.xWins}W)</td>
    <td>${l.yScore} (${l.yWins}W)</td><td class="${l.yScore - l.xScore >= 0 ? "pos" : "neg"}"><b>${l.yScore - l.xScore >= 0 ? "+" : ""}${l.yScore - l.xScore}</b></td>
    <td>${l.changed.length}</td></tr>`).join("");
  const changed = res.changed.slice(0, 9).map((c) => `<tr><td>${c.seed}</td><td>${botById(c.opp).name}</td>
    <td>P${c.playing} #${c.order}</td><td>${c.size}u / ceil ${c.ceiling}</td><td>${c.xBid ?? "pass"} → +${c.xProfit}</td>
    <td>${c.yBid ?? "pass"} → +${c.yProfit}</td></tr>`).join("");
  $("#screen-compare").innerHTML = `
    <div class="controls">
      <div><label>Version X</label><select id="cmp-x">${botOptions(compare.x)}</select></div>
      <div><label>Version Y</label><select id="cmp-y">${botOptions(compare.y)}</select></div>
      <button class="btn" id="cmp-run">Compare on identical tasks</button>
      <span class="muted">Same 3 opponents (${opponents.map((o) => o.name).join(", ")}) · same seeds ${seeds.join(", ")} · 24 duels total.</span>
    </div>
    <div class="grid2">
      <div class="panel"><h2>${botById(compare.x).name} vs ${botById(compare.y).name}</h2>
        <div class="verdict">Total ${res.xTotal} → ${res.yTotal} &nbsp;<span class="delta ${delta >= 0 ? "pos" : "neg"}">${delta >= 0 ? "+" : ""}${delta}</span></div>
        <table><tr><th>Opponent</th><th>X score</th><th>Y score</th><th>Δ Y−X</th><th>Changed orders</th></tr>${legs}</table>
        <p class="muted">Identical order sequences for X and Y — every point of Δ is the version change, not luck.</p></div>
      <div class="panel"><h2>Orders where the result changed (${res.changed.length})</h2>
        <table><tr><th>Seed</th><th>Vs</th><th>Order</th><th>Size/ceil</th><th>X bid → profit</th><th>Y bid → profit</th></tr>${changed}</table>
        <p class="muted">First ${Math.min(9, res.changed.length)} of ${res.changed.length} changed orders; replay any seed to inspect one.</p></div>
    </div>
    <div class="devstrip"><b>Developer:</b> <code>bid(visibleState) → integer | null</code>
      <span>visibleState = { size, ceiling, cost, capacityLeft, ordersLeft, seat, score, history }</span>
      <button class="btn ghost" id="cmp-export">Export duel log JSON</button>
      <span class="muted">import verifies the log hash (Developer tab)</span></div>`;
  $("#cmp-run").onclick = () => { compare.x = $("#cmp-x").value; compare.y = $("#cmp-y").value; renderCompare(); };
  $("#cmp-export").onclick = () => downloadDuelLog(runDuel(seeds[0], botById(compare.y), opponents[0]));
}

// ---------- Developer ----------
function renderDev() {
  const sample = runDuel("424242", botById("taktik-v2"), botById("sprint"));
  $("#screen-dev").innerHTML = `<div class="grid2">
    <div class="panel"><h2>Bot interface</h2>
      <p>A bot is a JavaScript object whose <code>bid(visibleState)</code> returns an integer bid or
      <code>null</code> to pass. It sees only the order size, ceiling, its own capacity and past orders —
      never the opponent's hidden bid. The engine rejects bids that are not
      <code>cost &lt; bid ≤ ceiling</code> or exceed capacity.</p>
      <pre>// game/src/bot-interface.js — add yours to BUILT_IN_BOTS
export const MY_BOT = {
  id: "my-bot", name: "MyBot", color: "#ffffff",
  tagline: "What it does, in one line",
  bid({ size, ceiling, cost, capacityLeft, ordersLeft }) {
    if (size &gt; capacityLeft) return null;   // pass
    return cost + 2;                        // integer bid
  },
};</pre>
      <h3>Determinism contract</h3>
      <p>Use <code>seededUnit(key)</code> from bot-interface.js instead of Math.random — the same
      seed and bots must reproduce the identical duel log and hash.</p></div>
    <div class="panel"><h2>Duel log export / import (JSON)</h2>
      <p class="muted">Full log: seed, rules, 30 orders, both playings, every bid, winner, why, totals, hash.</p>
      <div class="controls" style="margin:8px 0">
        <button class="btn" id="dev-export">⬇ Export sample duel (seed ${sample.seed}, #${sample.hash})</button>
        <button class="btn ghost" id="dev-fill">Fill box with it</button>
      </div>
      <textarea id="dev-json" rows="9" style="width:100%" placeholder="Paste a duel log JSON here, then import…"></textarea>
      <div class="controls" style="margin-top:8px"><button class="btn" id="dev-import">Import &amp; verify hash</button>
      <span id="dev-msg" class="muted"></span></div></div></div>${RULES_STRIP}`;
  $("#dev-export").onclick = () => downloadDuelLog(sample);
  $("#dev-fill").onclick = () => { $("#dev-json").value = exportDuelLogJson(sample); };
  $("#dev-import").onclick = () => {
    try {
      const log = importDuelLogJson($("#dev-json").value);
      replay.log = log; replay.idx = 0;
      $("#dev-msg").innerHTML = `<span class="pos">✓ Hash verified #${log.hash} — loaded into Replay.</span>`;
    } catch (e) { $("#dev-msg").innerHTML = `<span class="neg">✗ ${esc(e.message)}</span>`; }
  };
}

// ---------- Tabs + screenshot deep-links (?shot=arena|replay|league|compare) ----------
const renderers = { arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, dev: renderDev };
function show(name) {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.screen === name));
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === `screen-${name}`));
  renderers[name]();
}
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => show(b.dataset.screen)));
const q = new URLSearchParams(location.search);
if (q.get("seed")) { arena.seed = q.get("seed"); replay.seed = q.get("seed"); }
show({ arena: "arena", replay: "replay", league: "league", compare: "compare", dev: "dev" }[q.get("shot")] || "arena");
