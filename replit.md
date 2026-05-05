# Workspace

## Overview

pnpm workspace monorepo using TypeScript. MT5 Bridge system — Full Bridge between MetaTrader 5 Expert Advisor and a Web Dashboard.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: SQLite via `better-sqlite3` → `/home/runner/workspace/mt5.db`
- **Validation**: Zod (`zod/v4`)
- **API codegen**: Orval (from OpenAPI spec at `lib/api-spec/openapi.yaml`)
- **Frontend**: React + Vite + TailwindCSS + Recharts
- **Build**: esbuild (CJS bundle)

## Artifacts

| Name | Kind | Preview Path | Description |
|---|---|---|---|
| MT5 Bridge Dashboard | web | `/` | Dark-themed trading control panel |
| API Server | api | `/api` | Express bridge server (in-memory store) |
| Canvas | design | `/__mockup` | Internal Replit canvas tool |

## Architecture — Full Bridge

```
MetaTrader 5 (EA)
  │
  ├── POST /api/ea/data     → push live account + position data every 5s
  ├── GET  /api/signals      → poll pending signals every 2s
  └── POST /api/signals/:id/ack → acknowledge executed signal
       │
       ▼
   Express API Server (in-memory store)
       │
       ▼
   React Dashboard
  ├── Dashboard  /          → live stats, equity curve, PnL chart
  ├── Positions  /positions → open trades + close button
  ├── History    /history   → closed trades (paginated)
  ├── Signals    /signals   → manual order form + signal queue
  └── Config     /config    → EA parameter editor
```

## EA Files

- `BestPerformanceEA_Bridge.mq5` — Full Bridge EA (HTTP push + signal polling + core strategy)

To use:
1. Set `InpServerURL` to your deployed Replit app URL (e.g. `https://your-app.replit.app`)
2. Set `InpApiKey` to the key shown in the dashboard Config page
3. Allow the URL in MT5 Tools → Options → Expert Advisors → Allow WebRequest

## Database Persistence (SQLite)

File: `/home/runner/workspace/mt5.db` (WAL mode, survives server restart)

| Table | Isi | Limit |
|---|---|---|
| `ea_live_data` | Satu baris — balance, equity, status EA terakhir | — |
| `positions` | Posisi terbuka saat ini (replace on every push) | — |
| `history` | Riwayat trade tertutup | 200 trade terbaru |
| `signals` | Antrean sinyal + status | tidak terbatas |
| `ea_config` | Satu baris konfigurasi EA | — |
| `equity_curve` | Time series equity/balance | 500 titik terbaru |
| `daily_pnl` | Agregasi PnL per hari | 90 hari |

Env var `DB_PATH` dapat digunakan untuk mengganti lokasi file DB.

## API Key Authentication

EA-only endpoints are protected by an API key (`EA_API_KEY` env var, stored as shared env var).

**Protected endpoints (require `X-Api-Key` header, `Authorization: Bearer <key>`, body `apiKey`, or query `apiKey`):**
- `POST /api/ea/data`
- `GET /api/signals`
- `POST /api/signals/:id/ack`

**Open endpoints (no auth needed — dashboard/admin):**
- `GET /api/ea/status`, `POST /api/signals`, `GET /api/positions`, `GET /api/history`, `GET /api/config`, `POST /api/config`, `GET /api/stats/*`
- `GET /api/admin/api-key` — returns the key for display in Config page

## API Endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/api/ea/data` | EA pushes live data |
| GET | `/api/ea/status` | EA heartbeat status |
| GET | `/api/signals` | EA polls pending signals |
| POST | `/api/signals` | Web panel creates signal |
| POST | `/api/signals/:id/ack` | EA acknowledges signal |
| GET | `/api/positions` | Open positions |
| GET | `/api/history` | Trade history |
| GET | `/api/config` | EA config |
| POST | `/api/config` | Update EA config |
| GET | `/api/stats/summary` | Performance summary |
| GET | `/api/stats/equity-curve` | Equity curve data |
| GET | `/api/stats/daily-pnl` | Daily PnL by day |

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/api-server run dev` — run API server locally
