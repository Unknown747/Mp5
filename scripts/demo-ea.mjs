/**
 * MT5 Bridge — Demo EA Simulator
 * Mensimulasikan Expert Advisor yang push data ke server bridge.
 *
 * Usage:
 *   node scripts/demo-ea.mjs [SERVER_URL] [API_KEY]
 *
 * Default: localhost:80 (Replit dev proxy)
 */

const SERVER_URL = process.argv[2] ?? "http://localhost:80";
const API_KEY    = process.argv[3] ?? process.env["EA_API_KEY"] ?? "00a390eedeb84751a8e9c528f3db770b";

const PUSH_INTERVAL_MS = 3000;   // push data setiap 3 detik
const POLL_INTERVAL_MS = 2000;   // poll sinyal setiap 2 detik

// ─── State akun simulasi ────────────────────────────────────────────────────

const STARTING_BALANCE = 10_000;

let state = {
  balance:      STARTING_BALANCE,
  equity:       STARTING_BALANCE,
  freeMargin:   8_000,
  marginLevel:  450,
  dailyPnl:     0,
  totalTrades:  42,
  winTrades:    27,
  winRate:      64.3,
  dynamicRisk:  1.0,
  isRunning:    true,
  symbol:       "EURUSD",
  magic:        202501,
};

// Posisi terbuka simulasi
let positions = [
  {
    ticket:       11111001,
    symbol:       "EURUSD",
    type:         "BUY",
    lots:         0.10,
    openPrice:    1.08450,
    currentPrice: 1.08450,
    stopLoss:     1.08100,
    takeProfit:   1.09000,
    profit:       0,
    profitPips:   0,
    openTime:     new Date(Date.now() - 45 * 60_000).toISOString(),
    comment:      "Demo BUY",
  },
  {
    ticket:       11111002,
    symbol:       "XAUUSD",
    type:         "SELL",
    lots:         0.05,
    openPrice:    2321.50,
    currentPrice: 2321.50,
    stopLoss:     2330.00,
    takeProfit:   2305.00,
    profit:       0,
    profitPips:   0,
    openTime:     new Date(Date.now() - 20 * 60_000).toISOString(),
    comment:      "Demo SELL",
  },
];

// Riwayat trade seeding awal
const closedTradeSeeds = [
  { ticket: 10000001, symbol: "EURUSD", type: "BUY",  lots: 0.10, openPrice: 1.07800, closePrice: 1.08100, profit:  30.00, pips:  30, minsAgo: 480 },
  { ticket: 10000002, symbol: "GBPUSD", type: "SELL", lots: 0.10, openPrice: 1.26500, closePrice: 1.26200, profit:  30.00, pips:  30, minsAgo: 420 },
  { ticket: 10000003, symbol: "EURUSD", type: "BUY",  lots: 0.10, openPrice: 1.08200, closePrice: 1.08050, profit: -15.00, pips: -15, minsAgo: 360 },
  { ticket: 10000004, symbol: "XAUUSD", type: "BUY",  lots: 0.05, openPrice: 2310.00, closePrice: 2318.50, profit:  42.50, pips:  85, minsAgo: 300 },
  { ticket: 10000005, symbol: "GBPUSD", type: "BUY",  lots: 0.10, openPrice: 1.26100, closePrice: 1.26050, profit:  -5.00, pips:  -5, minsAgo: 240 },
  { ticket: 10000006, symbol: "EURUSD", type: "SELL", lots: 0.15, openPrice: 1.08600, closePrice: 1.08350, profit:  37.50, pips:  25, minsAgo: 180 },
  { ticket: 10000007, symbol: "USDJPY", type: "BUY",  lots: 0.10, openPrice: 153.200, closePrice: 153.500, profit:  20.00, pips:  30, minsAgo: 120 },
  { ticket: 10000008, symbol: "EURUSD", type: "BUY",  lots: 0.10, openPrice: 1.08300, closePrice: 1.08450, profit:  15.00, pips:  15, minsAgo:  60 },
];

// ─── HTTP helpers ────────────────────────────────────────────────────────────

async function post(path, body) {
  try {
    const res = await fetch(`${SERVER_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": API_KEY },
      body: JSON.stringify({ apiKey: API_KEY, ...body }),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function get(path) {
  try {
    const res = await fetch(`${SERVER_URL}${path}`, {
      headers: { "X-Api-Key": API_KEY },
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// ─── Simulasi market movement ─────────────────────────────────────────────────

function randomWalk(current, stepPct, decimals) {
  const step = current * stepPct * (Math.random() - 0.48);
  return parseFloat((current + step).toFixed(decimals));
}

function updatePositions() {
  let totalProfit = 0;

  for (const p of positions) {
    if (p.symbol === "EURUSD" || p.symbol === "GBPUSD") {
      p.currentPrice = randomWalk(p.currentPrice, 0.0003, 5);
      const diff = p.type === "BUY"
        ? p.currentPrice - p.openPrice
        : p.openPrice - p.currentPrice;
      p.profit       = parseFloat((diff * 100_000 * p.lots).toFixed(2));
      p.profitPips   = parseFloat((diff * 10_000).toFixed(1));
    } else if (p.symbol === "XAUUSD") {
      p.currentPrice = randomWalk(p.currentPrice, 0.0008, 2);
      const diff = p.type === "BUY"
        ? p.currentPrice - p.openPrice
        : p.openPrice - p.currentPrice;
      p.profit     = parseFloat((diff * p.lots * 100).toFixed(2));
      p.profitPips = parseFloat((diff / 0.1).toFixed(1));
    } else if (p.symbol === "USDJPY") {
      p.currentPrice = randomWalk(p.currentPrice, 0.0003, 3);
      const diff = p.type === "BUY"
        ? p.currentPrice - p.openPrice
        : p.openPrice - p.currentPrice;
      p.profit     = parseFloat((diff * 100_000 * p.lots / p.currentPrice).toFixed(2));
      p.profitPips = parseFloat((diff * 100).toFixed(1));
    }
    totalProfit += p.profit;
  }

  state.equity     = parseFloat((state.balance + totalProfit).toFixed(2));
  state.freeMargin = parseFloat((state.equity * 0.85).toFixed(2));
  state.marginLevel = parseFloat(((state.equity / (state.equity - state.freeMargin)) * 100).toFixed(2));

  return totalProfit;
}

// ─── Seed riwayat trade ───────────────────────────────────────────────────────

async function seedHistory() {
  for (const t of closedTradeSeeds) {
    const openTime  = new Date(Date.now() - (t.minsAgo + 30) * 60_000).toISOString();
    const closeTime = new Date(Date.now() - t.minsAgo * 60_000).toISOString();
    await post("/api/ea/history", {
      ticket: t.ticket, symbol: t.symbol, type: t.type,
      lots: t.lots, openPrice: t.openPrice, closePrice: t.closePrice,
      profit: t.profit, pips: t.pips,
      openTime, closeTime,
      comment: "Demo trade",
    });
  }
  console.log(`  ✓ Seeded ${closedTradeSeeds.length} riwayat trade`);
}

// ─── Handle sinyal dari dashboard ───────────────────────────────────────────

let pollCount = 0;

async function pollSignals() {
  const signals = await get("/api/signals");
  if (!signals?.length) return;

  for (const sig of signals) {
    console.log(`\n📡 Sinyal diterima: [${sig.type}] id=${sig.id.substring(0,8)}`);

    if (sig.type === "START") {
      state.isRunning = true;
      console.log("   → EA STARTED (simulasi)");
    } else if (sig.type === "STOP") {
      state.isRunning = false;
      console.log("   → EA STOPPED (simulasi)");
    } else if (sig.type === "CLOSE_ALL") {
      console.log(`   → CLOSE ALL — menutup ${positions.length} posisi`);
      for (const p of positions) {
        await closePosition(p, "CLOSE_ALL signal");
      }
      positions = [];
    } else if (sig.type === "CLOSE_TICKET") {
      const idx = positions.findIndex((p) => p.ticket === sig.ticket);
      if (idx !== -1) {
        console.log(`   → CLOSE ticket #${sig.ticket}`);
        await closePosition(positions[idx], "Manual close");
        positions.splice(idx, 1);
      }
    } else if (sig.type === "BUY" || sig.type === "SELL") {
      console.log(`   → Eksekusi ${sig.type} ${sig.symbol} lots=${sig.lots}`);
      await openPosition(sig);
    } else if (sig.type === "UPDATE_CONFIG") {
      console.log("   → UPDATE_CONFIG — mengambil config baru");
    }

    // Ack sinyal
    await post(`/api/signals/${sig.id}/ack`, { status: "acknowledged" });
  }
}

async function openPosition(sig) {
  const prices = { EURUSD: 1.08550, GBPUSD: 1.26300, XAUUSD: 2320.00, USDJPY: 153.300 };
  const basePrice = prices[sig.symbol] ?? 1.10000;
  const newPos = {
    ticket:       Date.now(),
    symbol:       sig.symbol ?? "EURUSD",
    type:         sig.type,
    lots:         sig.lots ?? 0.10,
    openPrice:    basePrice,
    currentPrice: basePrice,
    stopLoss:     sig.stopLoss ?? (sig.type === "BUY" ? basePrice * 0.997 : basePrice * 1.003),
    takeProfit:   sig.takeProfit ?? (sig.type === "BUY" ? basePrice * 1.005 : basePrice * 0.995),
    profit:       0,
    profitPips:   0,
    openTime:     new Date().toISOString(),
    comment:      "Manual via dashboard",
  };
  positions.push(newPos);
  console.log(`   ✓ Posisi dibuka: #${newPos.ticket} ${newPos.symbol} ${newPos.type}`);
}

async function closePosition(pos, reason) {
  const closePrice = pos.currentPrice;
  const closedTrade = {
    ticket:     pos.ticket,
    symbol:     pos.symbol,
    type:       pos.type,
    lots:       pos.lots,
    openPrice:  pos.openPrice,
    closePrice,
    profit:     pos.profit,
    pips:       pos.profitPips,
    openTime:   pos.openTime,
    closeTime:  new Date().toISOString(),
    comment:    reason,
  };

  state.totalTrades++;
  if (pos.profit > 0) {
    state.winTrades++;
    state.balance = parseFloat((state.balance + pos.profit).toFixed(2));
  }
  state.winRate   = parseFloat(((state.winTrades / state.totalTrades) * 100).toFixed(1));
  state.dailyPnl  = parseFloat((state.dailyPnl + pos.profit).toFixed(2));

  await post("/api/ea/history", closedTrade);
  console.log(`   ✓ Posisi ditutup: #${pos.ticket} profit=${pos.profit}`);
}

// ─── Main push loop ───────────────────────────────────────────────────────────

let pushCount = 0;

async function pushData() {
  updatePositions();

  const payload = {
    ...state,
    serverTime: new Date().toISOString(),
    positions,
  };

  const result = await post("/api/ea/data", payload);
  pushCount++;

  const profitStr = positions
    .map((p) => `${p.symbol}:${p.profit >= 0 ? "+" : ""}${p.profit.toFixed(2)}`)
    .join("  ");

  process.stdout.write(
    `\r[${String(pushCount).padStart(4)}] bal=${state.balance.toFixed(2)}  eq=${state.equity.toFixed(2)}  pos=${positions.length}  ${profitStr}  ${result ? "✓" : "✗"}`
  );
}

// ─── Entry point ─────────────────────────────────────────────────────────────

async function main() {
  console.log("╔══════════════════════════════════════════════════╗");
  console.log("║       MT5 Bridge — Demo EA Simulator             ║");
  console.log("╠══════════════════════════════════════════════════╣");
  console.log(`║  Server : ${SERVER_URL.padEnd(40)}║`);
  console.log(`║  API Key: ${API_KEY.substring(0, 8)}...${" ".repeat(31)}║`);
  console.log("╚══════════════════════════════════════════════════╝");
  console.log("");

  // Cek koneksi server
  const health = await get("/api/healthz");
  if (!health) {
    console.error("✗ Server tidak dapat dijangkau. Pastikan workflow API Server berjalan.");
    process.exit(1);
  }
  console.log(`✓ Server online: ${JSON.stringify(health)}`);

  // Seed riwayat trade awal
  console.log("→ Menambahkan riwayat trade demo...");
  await seedHistory();

  console.log(`→ Push data setiap ${PUSH_INTERVAL_MS / 1000}s, polling sinyal setiap ${POLL_INTERVAL_MS / 1000}s`);
  console.log("→ Buka dashboard untuk melihat data live");
  console.log("→ Tekan Ctrl+C untuk berhenti\n");

  // Push pertama segera
  await pushData();

  // Push loop
  setInterval(pushData, PUSH_INTERVAL_MS);

  // Poll loop
  setInterval(pollSignals, POLL_INTERVAL_MS);
}

main().catch((err) => {
  console.error("\n✗ Fatal error:", err.message);
  process.exit(1);
});
