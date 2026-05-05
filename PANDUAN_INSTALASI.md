# Panduan Instalasi & Penggunaan MT5 Bridge

## Daftar Isi
1. [Gambaran Umum](#gambaran-umum)
2. [Prasyarat](#prasyarat)
3. [Instalasi Server (Replit)](#instalasi-server-replit)
4. [Instalasi EA di MetaTrader 5](#instalasi-ea-di-metatrader-5)
5. [Konfigurasi EA Parameters](#konfigurasi-ea-parameters)
6. [Penggunaan Dashboard Web](#penggunaan-dashboard-web)
7. [Referensi Endpoint API](#referensi-endpoint-api)
8. [Troubleshooting](#troubleshooting)

---

## Gambaran Umum

MT5 Bridge adalah sistem **Full Bridge** antara MetaTrader 5 dan panel web real-time.

```
MetaTrader 5 (EA)
    │
    ├── [setiap 5 detik] → POST /api/ea/data   (kirim data akun + posisi)
    ├── [setiap 2 detik] → GET  /api/signals    (ambil sinyal pending)
    └── [saat eksekusi]  → POST /api/signals/:id/ack (konfirmasi eksekusi)
           │
           ▼
    Express API Server (bridge, in-memory)
           │
           ▼
    React Dashboard (real-time monitor)
    ├── Dashboard  /           → statistik live, equity curve, PnL harian
    ├── Positions  /positions  → posisi terbuka + tombol close per-ticket
    ├── History    /history    → riwayat trade (paginated)
    ├── Signals    /signals    → kirim order manual + antrean sinyal
    └── Config     /config     → konfigurasi EA + API Key
```

---

## Prasyarat

### Server (Replit)
- Akun Replit (free tier sudah cukup untuk development)
- Project ini sudah berjalan di Replit

### MetaTrader 5
- MT5 build 2755 ke atas (support `WebRequest` ke URL eksternal)
- Koneksi internet dari komputer/VPS MT5

---

## Instalasi Server (Replit)

### Langkah 1 — Jalankan workflows

Pastikan kedua workflow berikut berstatus **Running** di panel Replit:
- `artifacts/api-server: API Server` → backend bridge
- `artifacts/dashboard: web` → panel dashboard

### Langkah 2 — Dapatkan URL aplikasi

URL aplikasi Anda tersedia di preview pane Replit. Formatnya:
```
https://<nama-repl>.<username>.replit.app
```

Untuk mode development, gunakan domain yang terlihat di address bar preview.

### Langkah 3 — Catat API Key

1. Buka panel dashboard → halaman **Config**
2. Di bagian atas ada kartu **EA API KEY AUTHENTICATION**
3. Klik **Show** lalu **Copy** untuk menyalin API key
4. Simpan key ini — dibutuhkan untuk konfigurasi EA

> API Key disimpan sebagai environment variable `EA_API_KEY`. Dapat diubah di menu **Secrets** Replit.

---

## Instalasi EA di MetaTrader 5

### Langkah 1 — Izinkan WebRequest

1. Buka MetaTrader 5
2. Menu **Tools → Options**
3. Tab **Expert Advisors**
4. Centang **Allow WebRequest for listed URLs**
5. Klik **+** dan tambahkan URL server Anda:
   ```
   https://<nama-repl>.<username>.replit.app
   ```
6. Klik **OK**

> **Penting**: URL harus sama persis dengan `InpServerURL` di EA (termasuk `https://`, tanpa trailing slash).

### Langkah 2 — Copy file EA

1. Di MT5, menu **File → Open Data Folder**
2. Masuk ke folder `MQL5 → Experts`
3. Copy file `BestPerformanceEA_Bridge.mq5` ke folder tersebut
4. Kembali ke MT5, di panel **Navigator** → **Expert Advisors**, klik kanan → **Refresh**

### Langkah 3 — Kompilasi EA

1. Double-click `BestPerformanceEA_Bridge` di Navigator
2. MetaEditor akan terbuka
3. Tekan **F7** atau klik tombol **Compile**
4. Pastikan tidak ada error di tab **Errors** (warning boleh ada)
5. Tutup MetaEditor

### Langkah 4 — Pasang EA ke Chart

1. Pilih chart yang ingin digunakan (simbol & timeframe terserah)
2. Drag & drop `BestPerformanceEA_Bridge` dari Navigator ke chart, atau double-click
3. Jendela konfigurasi EA akan muncul

---

## Konfigurasi EA Parameters

### Tab "Inputs" — Wajib Diisi

| Parameter | Keterangan | Contoh |
|---|---|---|
| `InpServerURL` | URL server Replit (tanpa trailing slash) | `https://myapp.user.replit.app` |
| `InpApiKey` | API Key dari halaman Config dashboard | `00a390eedeb84751a8e9c528f3db770b` |
| `InpMagicNumber` | Nomor unik EA (jangan sama dengan EA lain) | `202501` |

### Tab "Inputs" — Opsional

#### Bridge Settings
| Parameter | Default | Keterangan |
|---|---|---|
| `InpPushIntervalSec` | `5` | Seberapa sering EA kirim data (detik) |
| `InpPollIntervalSec` | `2` | Seberapa sering EA cek sinyal (detik) |
| `InpSymbol` | `` (kosong) | Simbol trading; kosong = ikuti chart |

#### Strategi Moving Average
| Parameter | Default | Keterangan |
|---|---|---|
| `InpMAFastPeriod` | `10` | Period MA cepat |
| `InpMASlowPeriod` | `50` | Period MA lambat |
| `InpMAMethod` | `EMA` | Metode MA |

#### RSI
| Parameter | Default | Keterangan |
|---|---|---|
| `InpRSIPeriod` | `14` | Period RSI |
| `InpRSIOversold` | `30` | Level oversold (sinyal BUY) |
| `InpRSIOverbought` | `70` | Level overbought (sinyal SELL) |

#### Bollinger Bands
| Parameter | Default | Keterangan |
|---|---|---|
| `InpBBPeriod` | `20` | Period BB |
| `InpBBDeviation` | `2.0` | Deviasi standar BB |

#### MACD
| Parameter | Default | Keterangan |
|---|---|---|
| `InpMACDFast` | `12` | Fast EMA MACD |
| `InpMACDSlow` | `26` | Slow EMA MACD |
| `InpMACDSignal` | `9` | Signal line MACD |

#### Risk Management
| Parameter | Default | Keterangan |
|---|---|---|
| `InpRiskPercent` | `1.0` | Risiko per trade (% dari balance) |
| `InpMaxDailyDrawdown` | `5.0` | Max drawdown harian (%), EA berhenti jika terlampaui |
| `InpMaxPositions` | `5` | Maksimal posisi terbuka bersamaan |
| `InpPortfolioRiskMax` | `10.0` | Max total risiko portofolio (%) |

#### Position Management
| Parameter | Default | Keterangan |
|---|---|---|
| `InpBreakevenPips` | `25` | Pips profit untuk pindah SL ke breakeven |
| `InpPartialClosePips` | `40` | Pips profit untuk partial close |
| `InpPartialClosePct` | `50.0` | Persentase lot yang di-close saat partial |
| `InpTrailingPips` | `30` | Trailing stop distance (pips) |
| `InpTrailingStep` | `10` | Trailing stop step minimum (pips) |

### Aktifkan EA

1. Setelah mengisi parameter, klik **OK**
2. Pastikan tombol **AutoTrading** di toolbar MT5 berwarna **hijau**
3. EA akan mulai dengan status **Stopped** — menunggu sinyal START dari dashboard

---

## Penggunaan Dashboard Web

### Halaman Dashboard (/)

Tampilan utama real-time:
- **Statistik akun**: Balance, Equity, Daily PnL, Win Rate, Drawdown, Open Positions
- **Equity Curve**: grafik equity vs balance live
- **Daily PnL History**: bar chart PnL per hari
- **EA Status**: online/offline + running/stopped
- **Tombol kontrol**:
  - **Start** — kirim sinyal ke EA untuk mulai trading otomatis
  - **Stop** — kirim sinyal ke EA untuk berhenti
  - **Close All** — kirim sinyal untuk menutup semua posisi

### Halaman Positions (/positions)

- Daftar semua posisi terbuka real-time
- Info: Ticket, Symbol, Type, Lots, Open Price, Current Price, Profit, Pips, SL/TP, Open Time
- Tombol **×** per baris untuk menutup posisi spesifik (kirim CLOSE_TICKET signal)

### Halaman History (/history)

- Riwayat trade yang sudah ditutup
- Navigasi halaman (20 trade per halaman)
- Total PnL halaman aktif ditampilkan di bawah

### Halaman Signals (/signals)

#### Kirim Order Manual
1. Pilih **Order Type**: BUY atau SELL
2. Isi **Symbol** (misal: EURUSD, XAUUSD)
3. Isi **Lots** (misal: 0.10)
4. Opsional: isi **Stop Loss** dan **Take Profit** (harga, bukan pips)
5. Opsional: isi **Note** untuk catatan internal
6. Klik **Send Signal**

EA akan mengeksekusi order pada poll interval berikutnya (~2 detik).

#### Signal Queue
- Tabel semua sinyal dengan status: **pending** (menunggu EA), **acknowledged** (sudah dieksekusi), **failed** (gagal)
- Diperbarui otomatis setiap 3 detik

### Halaman Config (/config)

#### API Key
- Tampilkan/sembunyikan API key dengan tombol **Show/Hide**
- Salin key dengan tombol **Copy**
- Buat key baru dengan tombol **Regenerate** (key lama langsung tidak berlaku)
  - Setelah regenerate, **update `InpApiKey` di EA** sebelum di-restart

#### Konfigurasi EA
- Edit parameter strategi langsung dari web
- Klik **Save Config** untuk menyimpan ke server
- Klik **Send Config to EA** untuk mengirim sinyal UPDATE_CONFIG ke EA

---

## Referensi Endpoint API

Semua endpoint berada di bawah `/api`.

### Endpoint Publik (Dashboard)

| Method | Path | Deskripsi |
|---|---|---|
| `GET` | `/api/healthz` | Health check server |
| `GET` | `/api/ea/status` | Status online/offline EA, last heartbeat |
| `GET` | `/api/signals` | Daftar sinyal pending |
| `POST` | `/api/signals` | Buat sinyal baru (dari dashboard) |
| `GET` | `/api/positions` | Daftar posisi terbuka |
| `GET` | `/api/history` | Riwayat trade (query: `limit`, `offset`) |
| `GET` | `/api/config` | Konfigurasi EA saat ini |
| `POST` | `/api/config` | Update konfigurasi EA |
| `GET` | `/api/stats/summary` | Ringkasan statistik performa |
| `GET` | `/api/stats/equity-curve` | Data equity curve (query: `limit` max 500) |
| `GET` | `/api/stats/daily-pnl` | PnL harian (max 90 hari) |
| `GET` | `/api/admin/api-key` | Tampilkan API key aktif |
| `POST` | `/api/admin/api-key/regenerate` | Generate API key baru |

### Endpoint EA (Butuh API Key)

| Method | Path | Header / Body | Deskripsi |
|---|---|---|---|
| `POST` | `/api/ea/data` | `X-Api-Key: <key>` | EA push data akun + posisi |
| `POST` | `/api/signals/:id/ack` | `apiKey` di body | EA konfirmasi eksekusi sinyal |

### Format Autentikasi

Kirim API key dengan salah satu cara berikut:
```
Header: X-Api-Key: 00a390eedeb84751a8e9c528f3db770b
Header: Authorization: Bearer 00a390eedeb84751a8e9c528f3db770b
Body JSON: { "apiKey": "00a390eedeb84751a8e9c528f3db770b", ... }
Query: ?apiKey=00a390eedeb84751a8e9c528f3db770b
```

### Contoh Body POST /api/ea/data

```json
{
  "apiKey": "00a390eedeb84751a8e9c528f3db770b",
  "balance": 10000.00,
  "equity": 10250.50,
  "freeMargin": 8500.00,
  "marginLevel": 450.25,
  "dailyPnl": 250.50,
  "totalTrades": 152,
  "winTrades": 89,
  "winRate": 58.55,
  "dynamicRisk": 1.0,
  "isRunning": true,
  "symbol": "EURUSD",
  "magic": 202501,
  "serverTime": "2026-05-05T08:30:00",
  "positions": [
    {
      "ticket": 12345678,
      "symbol": "EURUSD",
      "type": "BUY",
      "lots": 0.10,
      "openPrice": 1.08500,
      "currentPrice": 1.08720,
      "stopLoss": 1.08200,
      "takeProfit": 1.09000,
      "profit": 22.00,
      "profitPips": 22.0,
      "openTime": "2026-05-05T07:15:00"
    }
  ]
}
```

---

## Troubleshooting

### EA tidak terhubung ke dashboard

**Gejala**: Status EA tetap "Offline" di dashboard.

**Solusi**:
1. Pastikan URL di `InpServerURL` sudah benar (cek di address bar preview Replit)
2. Pastikan URL sudah ditambahkan di MT5 → Tools → Options → Expert Advisors → Allow WebRequest
3. Cek tab **Journal** di MT5 untuk pesan error dari EA
4. Pastikan AutoTrading aktif (tombol hijau di toolbar MT5)
5. Cek kedua workflow di Replit berstatus Running

### EA terhubung tapi tidak mau trading (STOPPED)

**Gejala**: EA Online tapi status Stopped.

**Solusi**:
1. Buka dashboard → klik tombol **Start**
2. Atau kirim sinyal START dari halaman Signals

### Error 401 atau 403 saat push data

**Gejala**: Di Journal MT5 muncul error HTTP 401 atau 403.

**Solusi**:
1. Buka halaman Config di dashboard
2. Klik Show untuk melihat API key
3. Pastikan nilai `InpApiKey` di EA **sama persis** dengan key yang ditampilkan
4. Jika baru regenerate key, update `InpApiKey` di EA dan restart EA

### Sinyal manual tidak dieksekusi

**Gejala**: Sinyal terkirim (status pending) tapi tidak berubah jadi acknowledged.

**Solusi**:
1. Pastikan EA berstatus Online dan Running
2. Pastikan simbol di sinyal valid untuk akun broker Anda
3. Cek tab Journal MT5 untuk detail error eksekusi
4. Cek margin/balance cukup untuk membuka posisi

### Data posisi tidak update

**Gejala**: Posisi di dashboard tidak sinkron dengan MT5.

**Solusi**:
1. Data diperbarui setiap 5 detik dari EA push
2. Pastikan EA masih running (cek status di sidebar)
3. Jika EA terlalu lama tidak push (>30 detik), status berubah jadi Offline

### Key API hilang setelah server restart

**Gejala**: API key berubah setelah Replit di-restart.

**Solusi**:
Ini terjadi jika Anda menggunakan fitur Regenerate. Key baru hanya disimpan di memori.
Untuk menyimpan permanen:
1. Copy key baru dari halaman Config
2. Buka menu **Secrets** di Replit
3. Update nilai `EA_API_KEY` dengan key baru
4. Restart workflow API Server

---

## Catatan Keamanan

- API Key melindungi endpoint push data dan ack dari akses tidak sah
- Jangan share URL dashboard ke publik jika akun broker Anda aktif
- Gunakan fitur Regenerate jika key bocor, lalu update di MT5 dan env var
- Untuk production, pertimbangkan menggunakan Replit Auth untuk melindungi dashboard
