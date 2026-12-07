# StochRSI Scanner + Trade Levels

A browser-based scanner that monitors Bybit USDT perpetual futures in real time, detects StochRSI crossover signals across two configurable timeframes, and calculates trade entry, stop-loss, and take-profit levels on demand.

---

## Table of Contents

1. [What problem does this solve?](#1-what-problem-does-this-solve)
2. [Technology stack](#2-technology-stack)
3. [Trading strategy explained](#3-trading-strategy-explained)
   - [StochRSI indicator](#stochrsi-indicator)
   - [Signal conditions](#signal-conditions)
   - [Dual-timeframe confirmation](#dual-timeframe-confirmation)
   - [Trade levels calculator](#trade-levels-calculator)
   - [EMA 200 trend filter](#ema-200-trend-filter)
4. [Application architecture](#4-application-architecture)
   - [Component tree](#component-tree)
   - [Data flow](#data-flow)
   - [File structure](#file-structure)
5. [Developer guide](#5-developer-guide)
6. [Business / Product context](#6-business--product-context)
7. [QA guide](#7-qa-guide)
8. [Known limitations](#8-known-limitations)
9. [Glossary](#9-glossary)

---

## 1. What problem does this solve?

Manually checking hundreds of crypto trading pairs one by one for technical indicator signals is impractical. This tool automates that process:

- **Scans** all active Bybit USDT perpetual pairs (500+) or a user-selected subset
- **Detects** StochRSI crossover signals in the oversold/overbought zones — the setup used to identify potential price reversals
- **Highlights** setups where the same signal appears on two different timeframes simultaneously (higher-confidence)
- **Calculates** precise entry, stop-loss, and take-profit levels for any detected signal so the trader can act immediately
- **Scores** each setup with a 1–5 signal strength indicator across eight factors: EMA trend, dual-TF confirmation, volume conviction, crossover quality, orderbook imbalance, open interest trend, funding rate, and SL/ATR ratio
- **Logs trades** to a persistent diary with pre-populated signal context, manual market structure notes, and outcome tracking
- **Analyses** trade history with KPI cards, per-group win-rate breakdowns, and a realised-R bar chart
- **Exports** diary data to CSV for use in spreadsheets

The scanner is a decision-support tool. It surfaces candidates; the trader decides whether to take the trade.

---

## 2. Technology stack

| Layer | Technology | Notes |
|---|---|---|
| UI framework | React 18 | Functional components, hooks only |
| Build tool | Vite 5 | Dev server + production build |
| Styling | Plain CSS | Single `index.css`, CSS custom properties for theming |
| Icons | Tabler Icons (webfont CDN) | Loaded in `index.html` |
| Market data | Bybit REST API v5 | Public endpoints, no API key required |
| Local API server | Node.js + Express 4 | Persists trade diary to `server/diary.json` on disk |
| Language | JavaScript (ES modules) | No TypeScript |
| Package manager | npm | |

**No state management library** (Redux, Zustand, etc.) — all state lives in `App.jsx` via `useState` / `useRef`.

**No UI component library** — all components are hand-written, styled with plain CSS.

**No charting library** — the app shows numbers and labels, not charts.

**Two processes run locally:** the Vite dev server (port 5173) and the Express diary server (port 3001). Vite proxies all `/api/*` requests to the Express server so no CORS configuration is needed. In production, both would be replaced by a single deployed backend.

---

## 3. Trading strategy explained

### StochRSI indicator

StochRSI applies the Stochastic formula to RSI values rather than price. This makes it more sensitive than RSI alone and better at identifying when momentum is genuinely exhausted.

**Calculation chain:**

```
1. RSI(closes, rsiLen)
        ↓
2. StochRSI_raw(i) = (RSI[i] - min(RSI, stochLen)) / (max(RSI, stochLen) - min(RSI, stochLen)) × 100
        ↓
3. %K = SMA(StochRSI_raw, kSmooth)
        ↓
4. %D = SMA(%K, dSmooth)
```

**Default parameters:**

| Parameter | Default | Range | Meaning |
|---|---|---|---|
| RSI length | 14 | 5–50 | Lookback for RSI calculation |
| Stoch length | 14 | 5–50 | Lookback window for min/max of RSI |
| %K smooth | 3 | 1–10 | Smoothing periods for %K line |
| %D smooth | 3 | 1–10 | Smoothing periods for %D signal line |
| Oversold threshold | 20 | 10–35 | %K below this = oversold zone |
| Overbought threshold | 80 | 65–90 | %K above this = overbought zone |

These match the TradingView defaults for `ta.stoch(rsi, rsi, rsi, ...)`.

**Warm-up bars required** (with defaults): `rsiLen + stochLen + kSmooth + dSmooth − 2 = 32 bars`. The scanner fetches 200 candles, giving 168 bars of usable signal data.

### Signal conditions

Signals are only detected on **confirmed closed candles**. The last (still-forming) candle returned by the Bybit API is explicitly excluded.

**BUY signal** — oversold reversal:
```
Previous bar:  %K ≤ %D  (K was below or crossing D)
Current bar:   %K > %D  (K has crossed above D)
               AND %K < oversold threshold (default 20)
```
Interpretation: momentum crossed upward while still in the oversold zone — a potential bottom reversal.

**SELL signal** — overbought reversal:
```
Previous bar:  %K ≥ %D
Current bar:   %K < %D  (K has crossed below D)
               AND %K > overbought threshold (default 80)
```
Interpretation: momentum crossed downward while still in the overbought zone — a potential top reversal.

> **Important:** The threshold is checked on the **current** bar (after the cross). A cross from %K=18 to %K=22 with threshold=20 will **not** fire because the current %K (22) is no longer below 20. This is intentional and matches TradingView's `ta.crossover(k, d) and k < 20` behavior — it filters for crossovers that remain within the zone.

All four %K/%D values (current and previous bar) are rounded to 2 decimal places before comparison to avoid floating-point noise.

### Dual-timeframe confirmation

When a scan runs across two timeframes (e.g. 15M and 1H), any symbol that shows the **same signal direction on both timeframes** is flagged as **Dual TF confirmed**.

- Dual alerts appear in a separate section above single-TF alerts
- Each dual symbol generates two alert cards (one per timeframe)
- Stats counters (Buy signals, Sell signals, Dual TF) count **unique symbols**, not alert cards

Dual confirmation is considered higher quality because the same momentum condition is visible at two different time scales simultaneously.

### Trade levels calculator

Clicking any alert fetches fresh candle data and computes:

| Level | Formula |
|---|---|
| **Entry** | Open of the current candle (the candle that opened after the crossover candle closed) |
| **Stop-loss (BUY)** | Swing low of last 10 bars − 0.5 × ATR(14) |
| **Stop-loss (SELL)** | Swing high of last 10 bars + 0.5 × ATR(14) |
| **TP1** | Entry ± 2 × SL distance (2:1 reward-to-risk) |
| **TP2** | Entry ± 3 × SL distance (3:1 reward-to-risk) |

ATR uses Wilder's smoothing (same algorithm as RSI) over 14 periods on the **signal timeframe** candles.

**Suggested trade management:**
- At TP1: close 50% of position, move SL to breakeven
- At TP2: close remaining 50%

**Risk warnings** are automatically shown when:
- SL distance > 2.5× ATR — setup is unusually wide; low confidence
- Price within 1% of EMA 200 — trend is ambiguous near the moving average

### Signal strength score

When a trader clicks an alert to view levels, three additional Bybit API calls fire in parallel alongside the candle fetches. Together with the already-computed EMA, SL, and candle data, they produce a **1–5 bar signal strength score** shown directly in the levels panel.

| # | Factor | Positive (+) | Neutral (0) | Negative (−) |
|---|---|---|---|---|
| 1 | EMA 200 trend | Aligned with signal direction (+2) | Price within 1% of EMA | Against signal direction (−1) |
| 2 | Dual TF | Confirmed on both timeframes (+1) | Single TF only | — |
| 3 | Volume | Signal candle ≥ 1.5× 20-bar avg — conviction spike (+1) | Within 0.7×–1.5× avg | Below 0.7× avg — thin, low-conviction move (−1) |
| 4 | Crossover quality | %K/%D separation > 3 pts — clean momentum shift (+1) | 1–3 pts | < 1 pt — marginal crossover, fragile (−1) |
| 5 | Orderbook imbalance | Bid/ask ratio confirms direction > ±20% (+1) | < ±20% | Opposes direction (−1) |
| 6 | Open interest (1h) | Rising > +0.5% with price moving with signal — new positioned money (+1) | Flat ≤ ±0.5% | Rising against signal direction — squeeze risk (−1); or falling — traders exiting (−1) |
| 7 | Funding rate | Not extreme (0) | — | Crowded trade > 0.1%/8h (−1) |
| 8 | SL / ATR ratio | Within 2.5× (0) | — | Too wide (−1) |

**Maximum possible score:** +7 (EMA +2, dual +1, volume +1, crossover +1, orderbook +1, OI +1).

**Score → strength:** ≥ 4 = Strong (green, 5 bars) · 3 = Good (4 bars) · 2 = Moderate (amber, 3 bars) · 1 = Weak (2 bars) · ≤ 0 = Very weak (red, 1 bar)

Only signals scoring bars ≥ 4 (score ≥ 3) are surfaced by the scanner. This threshold requires EMA alignment plus at least two additional confirmations.

A "Why?" button expands a factor breakdown showing each contributor with a ✓/✗/~ icon, description, and point contribution.

**Data sources per factor:**

| Factor | Data source | Extra API call? |
|---|---|---|
| EMA 200 trend | Kline data already fetched for levels | No |
| Dual TF | Stored on alert from Phase 1 scan | No |
| Volume | Signal candle `.v` field from already-fetched klines | No |
| Crossover quality | `%K` / `%D` values stored on alert from `detectSig` | No |
| Orderbook imbalance | `GET /v5/market/orderbook?limit=25` | Yes |
| Open interest | `GET /v5/market/open-interest?intervalTime=5min&limit=12` | Yes |
| Funding rate | `GET /v5/market/tickers` (field: `fundingRate`) | Yes |
| SL / ATR ratio | Derived from already-computed SL and ATR | No |

The three extra calls are wrapped in `.catch(() => null)` — if any fails, that factor is omitted from the score rather than breaking the levels calculation.

### EMA 200 trend filter

The levels panel shows an EMA 200 trend badge calculated on **1-hour candles** regardless of the signal timeframe.

| Badge | Condition | Meaning |
|---|---|---|
| Bullish (green) | Last close > EMA 200 | Long-term trend up — prefer BUY signals |
| Bearish (red) | Last close < EMA 200 | Long-term trend down — prefer SELL signals |
| Ambiguous (amber) | Price within 1% of EMA 200 | Trend unclear — reduce position size |

A **trend not aligned** warning appears when the signal direction contradicts the EMA 200 trend (e.g. BUY signal but price below EMA 200). This does not suppress the signal — it is advisory only.

> **Limitation:** The EMA 200 is seeded from 300 candles of 1H data (~12.5 days). EMA 200 typically requires 600+ bars to fully converge. The displayed value is a reasonable approximation but will differ slightly from platforms with full history.

---

## 4. Application architecture

### Component tree

```
App.jsx  ← all state and business logic
├── Header
├── ZoneBanner           ← live buy/sell signal descriptions
├── ParamsCard           ← RSI/Stoch parameter inputs + threshold sliders
├── TokenGrid            ← searchable checkbox grid of token pairs
├── [progress bar]       ← inline in App, shown during scan
├── ScanControls         ← timeframe selects, auto-refresh, scan button
├── StatsRow             ← scanned / buy / sell / dual counts
├── DiaryNav             ← Scanner / Trade Log / Analytics tab bar
├── [Scanner tab]
│   ├── LevelsPanel      ← trade levels card (visible after alert click)
│   ├── DiaryEntryForm   ← trade logging form (visible after "Log trade" click)
│   └── AlertsList
│       └── AlertItem    ← individual alert card with "Log trade" button
├── [Trade Log tab]
│   └── TradeLog         ← diary list with filters, close/delete, danger zone
├── [Analytics tab]
│   └── AnalyticsDashboard ← KPIs, breakdown tables, R bar chart
├── ToastContainer       ← fixed-position notification stack
└── StatusBar
```

All state lives in `App.jsx`. Components are stateless — they receive data and callbacks as props. No prop drilling beyond one level (App → direct child).

Diary data is loaded from the Express server on mount and mutated via REST calls (`addDiaryEntry`, `updateDiaryEntry`, `deleteDiaryEntry`, `clearDiaryEntries`). React state is the source of truth for rendering; the server is updated after every mutation.

### Data flow

```
Browser load
    │
    ▼
loadToks()  ───── Bybit /instruments-info ──────► allToks [ ]
                                                   selToks {Set}

User clicks Scan
    │
    ▼
startScan()
    │
    ├─ Phase 1 — for each token × timeframe (batches of 5):
    │      fetchKlines(sym, tf, 200)        ← candles include .v (volume)
    │          └── calcStochRSI(closes, rsiLen, stochLen, kSmooth, dSmooth)
    │                  └── detectSig(k.slice(0,-1), d.slice(0,-1), loThr, hiThr)
    │                              └── returns {type, k, d} or null
    │
    ├─ Phase 2 — for each candidate (batches of 3):
    │      fetchKlines(sym, '60', 300) + fetchKlines(sym, tf, 200)
    │      fetchOrderbookImbalance + fetchOIChange + fetchFundingRate
    │          └── calcSignalStrength({ tfCandles, kAtCross, dAtCross, … })
    │                  └── only bars >= 4 kept
    │
    └─ collect results → alerts [ ] → setAlerts()
                       → stats {buys, sells, duals} → setStats()

User clicks alert
    │
    ▼
calcLevels(alert)
    │
    ├─ fetchKlines(sym, '60', 300)   ── for EMA 200 (1H candles)
    └─ fetchKlines(sym, tf, 200)     ── for ATR, swing, entry, volume (signal TF)
            │
            ├── calcEMA(closes1h, 200)           → trend filter
            ├── calcATR(tfCandles, 14)           → volatility
            ├── swing high/low (last 10 bars)
            ├── entry = tfCandles[last].o        → entry price
            └── calcSignalStrength({
                    tfCandles,                   → volume factor
                    kAtCross: alert.signal.k,    → crossover quality factor
                    dAtCross: alert.signal.d,
                    … })
```

### File structure

```
/
├── index.html                 Entry point — loads Tabler Icons CDN
├── package.json
├── vite.config.js             Vite config — proxies /api/* to localhost:3001
├── stochrsi_scanner.html      Original single-file prototype (kept for reference)
├── server/
│   ├── index.js               Express REST API (GET/POST/PATCH/DELETE /api/diary)
│   └── diary.json             Trade diary data — persisted on disk
└── src/
    ├── main.jsx               React root mount
    ├── App.jsx                All state, scan logic, levels logic
    ├── index.css              CSS custom properties (theme) + all styles
    ├── api.js                 Bybit API calls (loadToks, fetchKlines — candles include .v volume)
    ├── indicators.js          Pure math: calcRSI, calcStochRSI, calcATR, calcEMA, detectSig
    ├── strength.js            Signal strength scoring (8 factors → 1–5 bar score)
    ├── utils.js               Display helpers: fmt, pct, tfLabel
    ├── diary/
    │   ├── diaryApi.js        Fetch wrappers for the diary REST API
    │   ├── schema.js          Enum constants and createEmptyEntry() factory
    │   └── export.js          CSV export utility
    └── components/
        ├── Header.jsx         Title + LIVE badge
        ├── ZoneBanner.jsx     Buy/sell zone descriptions (reactive to threshold sliders)
        ├── ParamsCard.jsx     Parameter inputs
        ├── TokenGrid.jsx      Token selection grid + search
        ├── ScanControls.jsx   TF selects + auto-refresh + scan button
        ├── StatsRow.jsx       4-card stats row
        ├── AlertsList.jsx     Alert list with section dividers + AlertItem
        ├── LevelsPanel.jsx    Trade levels card
        ├── StatusBar.jsx      Spinner + status message
        ├── Toast.jsx          Toast notifications (useToast hook + ToastContainer)
        ├── DiaryNav.jsx       Scanner / Trade Log / Analytics tab bar
        ├── DiaryEntryForm.jsx Trade entry form (pre-populated from alert + levelData)
        ├── TradeLog.jsx       Trade history list with filters, close/delete, danger zone
        └── AnalyticsDashboard.jsx Performance analytics (KPIs, breakdowns, R bar chart)
```

---

## 5. Developer guide

### Running locally

```bash
npm install
npm run dev:all    # starts both Vite (port 5173) and Express diary server (port 3001)
```

Or run them separately in two terminals:
```bash
npm run dev        # Vite dev server — http://localhost:5173
npm run server     # Express diary API — http://localhost:3001
```

> The diary features (`/api/*`) require the Express server to be running. The scanner (Bybit market data) works without it.

### Building for production

```bash
npm run build      # outputs to /dist
npm run preview    # serve the /dist build locally
```

### Extending the scanner

**Adding a new timeframe option:**
Edit the `<option>` lists in `src/components/ScanControls.jsx`. The value must be a valid Bybit `interval` parameter (`1`, `3`, `5`, `15`, `30`, `60`, `120`, `240`, `360`, `720`, `D`, `W`, `M`).

**Adding a new indicator:**
Add the pure calculation function to `src/indicators.js` (no side effects, returns an array). Call it inside the `startScan` batch loop in `App.jsx`.

**Adding persistence for alerts (survive page refresh):**
Alerts are in-memory React state. To persist them, serialize `alerts` to `localStorage` in a `useEffect` and rehydrate on mount — or extend the Express server with a separate `/api/alerts` endpoint following the same pattern as `/api/diary`.

**Changing the market data source:**
All Bybit calls are in `src/api.js`. Both functions are async and return plain JS objects. Swap the implementation there without touching anything else.

**Moving diary storage to the cloud:**
The React app talks to `/api/diary` (relative URL). Vite proxies it to `http://localhost:3001` in development. To move to a cloud backend, update `vite.config.js` to point the proxy at your deployed server URL, or set `VITE_API_BASE` environment variable and prefix calls in `src/diary/diaryApi.js`. The REST contract (`GET/POST/PATCH/DELETE /api/diary`) stays the same — no React code changes needed.

**Theming:**
All colors are CSS custom properties defined at the top of `src/index.css` under `:root`. Change those values to re-theme the entire application.

### Key implementation notes

- **Auto-refresh timer**: `startScanRef` is a ref updated on every render so the `setTimeout` callback always calls the latest version of `startScan` with current parameter values — avoiding the classic React stale closure problem.
- **Batch size**: Tokens are scanned in batches of 5 (5 concurrent `fetchKlines` requests) with a 50ms pause between batches to avoid rate limiting. Phase 2 strength computation runs in batches of 3 (5 API calls per candidate).
- **Signal detection input**: `k.slice(0, -1)` is passed to `detectSig` (not the full array) to exclude the still-forming last candle. `detectSig` always looks at the last two elements of whatever it receives.
- **Volume in candles**: `fetchKlines` includes `v` (volume) on every candle object. The signal candle is index `[length - 2]` (second-to-last confirmed); its volume is compared against the 20-bar average of the preceding candles.
- **Crossover quality**: `detectSig` returns the `%K` and `%D` values at the crossover candle. These are passed through the alert object into `calcSignalStrength` as `kAtCross` / `dAtCross` — no re-fetch needed.
- **OI direction awareness**: the open interest factor cross-references the signal candle's close vs. open direction. Rising OI with price moving against the signal is scored negatively (squeeze risk) rather than positively.
- **Duplicate dual alerts**: A symbol with dual confirmation intentionally appears twice in the alert list — once per timeframe — so the trader can see both TF contexts. The stats counters deduplicate by symbol.

---

## 6. Business / Product context

### Who uses this

Crypto traders who use technical analysis, specifically those familiar with oscillator-based strategies. The target user already knows what StochRSI is and wants to find setups faster than manual chart-by-chart review.

### What it is NOT

- Not an automated trading system — no orders are placed
- Not a backtesting tool — no historical performance data
- Not financial advice — all output is informational only
- Not connected to any wallet or exchange account

### Configurable parameters and their business meaning

| Parameter | Effect on signals |
|---|---|
| Higher RSI length | Slower, less sensitive RSI → fewer, higher-conviction signals |
| Higher Stoch length | Wider lookback for min/max → more compressed oscillator |
| Higher %K smooth | Smoother %K line → fewer crossovers, less noise |
| Higher %D smooth | Smoother signal line → crossovers happen later in the move |
| Lower oversold threshold (e.g. 10) | Only the most extreme oversold conditions generate BUY signals |
| Higher overbought threshold (e.g. 90) | Only the most extreme overbought conditions generate SELL signals |

### Auto-refresh behavior

When auto-refresh is enabled, the timer starts **after the scan completes** (not on a fixed wall-clock interval). This means two consecutive scans are always separated by at least the chosen interval. A scan that takes 2 minutes + 5-minute interval = next scan starts at 7 minutes from the beginning of the previous one.

Changing the auto-refresh dropdown during a running timer cancels the timer immediately; it will not be restarted until the next manual scan completes.

### Alert accumulation

Each new scan **prepends** its results in front of prior alerts (newest first, max 200 total). Alerts are not deduplicated across scans. The same symbol can appear multiple times if it triggered on different scans. Use the timestamp on each alert to distinguish them.

---

## 7. QA guide

### Setup for testing

```bash
npm install && npm run dev
```
Open browser at `http://localhost:5173`. The app makes live API calls to Bybit — no mocking is in place.

### Core test scenarios

| Scenario | Expected result |
|---|---|
| Page load | Token list loads within ~3s; count shown in status bar; Scan button enabled |
| Filter tokens | Typing in search box filters grid in real time; All/None/Top50 buttons respect current filter |
| Scan with 1 token | Progress reaches 100%; 0 or 1 alert generated; stats update |
| Scan with Top 50 | All 50 × 2 TF = 100 steps in progress bar; scan completes without errors |
| Click alert | Levels panel appears; entry/SL/TP values shown; EMA badge shown |
| Dual TF signals | Dual alerts appear above the section divider; stats "Dual TF" count = number of unique symbols with dual confirmation |
| Clear alerts | Alerts list reset to empty state message; stats show "—"; levels panel hidden |
| Auto-refresh 1 min | After scan completes, second scan starts ~60s later; LIVE badge stays visible |
| Change auto-refresh to Manual | Timer cancelled; no second scan fires |
| Same TF on both dropdowns | Scan runs; no false dual signals generated (a symbol can't confirm against itself) |

### Signal correctness checks

To verify a signal manually:
1. Note the symbol and timeframe from an alert
2. Open TradingView → same symbol → same timeframe → add StochRSI indicator with default settings (14, 14, 3, 3)
3. The crossover visible on the most recently **closed** candle should match the alert direction
4. The %K value shown in the alert should match TradingView's %K on that candle (±0.01 tolerance due to rounding)

> Note: Minor differences from TradingView are expected because TradingView has full historical data for EMA/RSI seeding while this app uses 200 candles. The signal itself (crossover + zone) should match if there is a clear visible crossover.

### Edge cases to test

| Case | How to trigger | Expected |
|---|---|---|
| Token with insufficient data | Small new token with <50 candles | Signal silently skipped (null returned, no crash) |
| %K = %D exactly (flat crossover) | Hard to force; check boundary | No signal — requires strict `>` or `<`, not `>=` |
| Price exactly at EMA 200 (within 1%) | Low market volatility pairs | Ambiguous badge + warning box shown |
| SL > 2.5× ATR | Wide-ranging candle | "Low confidence setup" warning shown in yellow; −1 on SL/ATR factor |
| Trend not aligned | BUY on downtrending pair | "Trend not aligned" warning shown; −1 on EMA factor |
| Marginal crossover (%K/%D separation < 1) | Slow-moving pair near threshold | Crossover quality shows negative (−1); signal less likely to pass bars ≥ 4 filter |
| Low volume on signal candle (< 0.7× avg) | Illiquid pair or off-hours candle | Volume factor shows negative (−1) |
| Volume spike on signal candle (≥ 1.5× avg) | High-momentum reversal candle | Volume factor shows positive (+1) |
| Rising OI but candle closes against signal | OI increasing while price moves wrong way | OI factor scores −1 (squeeze risk), not +1 |
| Network error mid-scan | Disable Wi-Fi during scan | Individual token skipped (null); scan continues; error not shown to user |
| Bybit API down | — | Status bar shows error; token grid shows "Failed to load" |

### What is not tested automatically

There are no unit tests or integration tests in this codebase. All testing is manual. Priority areas if tests are added:
1. `detectSig` — crossover logic and boundary conditions; verify returned `k`/`d` values are correct
2. `calcStochRSI` — warm-up period nulls, flat RSI (hi===lo case returns 0)
3. `calcATR` — verify Wilder's smoothing against a known reference
4. `calcSignalStrength` — volume spike/dip thresholds, crossover separation buckets, OI direction-aware logic (rising OI + wrong-way candle should score −1)
5. Stats counting — verify unique-symbol deduplication for dual signals

---

## 8. Known limitations

| Limitation | Impact | Workaround |
|---|---|---|
| EMA 200 uses only 300 1H candles (~12 days) | EMA value may differ by a few percent from full-history platforms | Use as a rough directional filter, not a precise level |
| Alert persistence | Scanner alerts are lost on page refresh | Diary entries are persisted; alert persistence not implemented |
| Signals are point-in-time | A crossover visible on a past candle does not mean the trade is still valid | Check timestamp; always verify on chart before acting |
| No deduplication across scans | Same symbol can appear many times in the list | Use alert timestamps to identify fresh vs. stale |
| Batching delay | 5-token batches with 50ms pause → scanning 500 tokens takes ~5 seconds | Acceptable for the use case |
| No rate-limit handling | Bybit may throttle on very large scans | Reduce selected tokens if errors appear during scan |
| Single-device diary | Trade diary lives in `server/diary.json` on your local machine | Move to a cloud backend to access from multiple devices — see developer guide |
| No fractional candle signals | The forming candle is excluded from detection | A crossover forming right now will only appear after the candle closes |

---

## 9. Glossary

| Term | Definition |
|---|---|
| **%K** | The fast line of StochRSI. SMA of the raw StochRSI oscillator. |
| **%D** | The signal line of StochRSI. SMA of %K. Crossovers between %K and %D generate signals. |
| **ATR** | Average True Range. Measures market volatility in price units. Used to size the stop-loss buffer. |
| **Crossover** | %K crossing above (bullish) or below (bearish) %D on a closed candle. |
| **Dual TF** | Both selected timeframes show the same signal direction for the same symbol. Higher-confidence setup. |
| **EMA** | Exponential Moving Average. Gives more weight to recent prices. Used here as a 200-period trend filter on 1H candles. |
| **Forming candle** | The currently open candle. Its values are incomplete and excluded from signal detection. |
| **Overbought** | %K above the overbought threshold (default 80). Potential top reversal zone. |
| **Oversold** | %K below the oversold threshold (default 20). Potential bottom reversal zone. |
| **RSI** | Relative Strength Index. Compares average gains to average losses over a lookback period. Ranges 0–100. |
| **SL** | Stop-loss. The price level at which a losing trade is closed to limit risk. |
| **StochRSI** | Stochastic RSI. Applies the Stochastic formula to RSI values rather than price, making it faster and more sensitive. |
| **TP1 / TP2** | Take-profit levels 1 and 2. Target prices at 2× and 3× the risk amount respectively. |
| **USDT Perpetual** | A crypto futures contract denominated in USDT with no expiry date. |
| **Wilder smoothing** | `new = (old × (p−1) + current) / p`. The smoothing formula used by RSI and ATR, equivalent to an EMA with multiplier 1/p. |
