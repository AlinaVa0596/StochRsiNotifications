# Trading Diary — Developer Subtasks (EPIC-01)

## Foundation

### Task 1 — Define diary schema constants
**File:** `src/diary/schema.js`

Create `src/diary/schema.js` with all field name constants and enum objects used across the diary feature.

Enums to define:
- `OUTCOME`: `{ WIN, LOSS, BREAKEVEN, OPEN }`
- `EXIT_REASON`: `{ TP1, TP2, MANUAL, STOPPED_OUT, TRAILING }`
- `ENTRY_TYPE`: `{ MARKET, LIMIT }`
- `RELATIVE_VOLUME`: `{ LOW, MEDIUM, HIGH }`
- `HTF_CONTEXT`: `{ UPTREND, DOWNTREND, RANGING }`
- `TREND`: `{ BULLISH, BEARISH, AMBIGUOUS }`

Also export a `createEmptyEntry()` factory that returns a blank entry object with all fields initialized to `null` or appropriate defaults (including `entryId: null`, `createdAt: null`, `closedAt: null`).

> This is a prerequisite for all other diary tasks — nothing should hardcode field names or enum values inline.

---

### Task 2 — Add diary state to App.jsx with REST API persistence
**File:** `src/App.jsx`

Data is persisted via the local Express server (`server/index.js`) which writes to `server/diary.json` on disk. The React app never touches localStorage for diary data.

1. Add state: `const [diaryEntries, setDiaryEntries] = useState([])`
2. Load entries from the API on mount:
   ```js
   useEffect(() => {
     getDiaryEntries().then(setDiaryEntries).catch(console.error);
   }, []);
   ```
3. All mutations go through API functions from `src/diary/diaryApi.js`:
   - Save new entry: `addDiaryEntry(entry)` → append result to state
   - Update entry: `updateDiaryEntry(id, updates)` → replace in state
   - Delete entry: `deleteDiaryEntry(id)` → filter out of state
   - Clear all: `clearDiaryEntries()` → reset state to `[]`
4. State is always the source of truth for rendering. API calls are fire-and-persist — update state optimistically after a successful response.
5. Pass `diaryEntries`, and individual mutation handlers down to `DiaryEntryForm`, `TradeLog`, `AnalyticsDashboard`.

**API client functions** live in `src/diary/diaryApi.js` ✅ already created:
- `getDiaryEntries()` → `GET /api/diary`
- `addDiaryEntry(entry)` → `POST /api/diary`
- `updateDiaryEntry(id, updates)` → `PATCH /api/diary/:id`
- `deleteDiaryEntry(id)` → `DELETE /api/diary/:id`
- `clearDiaryEntries()` → `DELETE /api/diary`

Vite proxies all `/api/*` requests to `http://localhost:3001` so no CORS configuration is needed. ✅ already configured in `vite.config.js`.

**Prerequisites:** Task 1

---

### Task 3 — Create Toast notification component
**File:** `src/components/Toast.jsx`

API:
- `useToast()` hook returning `{ toasts, showToast }`
- `showToast(message, type='success')` — type: `'success'` | `'error'`
- Each toast auto-dismisses after 3000ms

Component:
- `ToastContainer` renders the active toast stack
- Fixed-position, bottom-right, slide-in via CSS `fadein`
- Each toast has a close `×` button for manual dismissal
- Success: green left border; error: red left border
- Add styles to `index.css` under `/* Toast */`

`App.jsx` calls `useToast()` and passes `showToast` to child components that need it (`DiaryEntryForm`, `TradeLog`).

---

## Navigation

### Task 4 — Create DiaryNav tab bar
**File:** `src/components/DiaryNav.jsx`

Tabs: **Scanner | Trade Log | Analytics**

- Props: `activeTab` (string), `onTabChange` (fn)
- Active tab: indigo background (`#4f46e5`); inactive: subtle/muted
- In `App.jsx`: add `const [activeTab, setActiveTab] = useState('scanner')`
- Conditionally render: `AlertsList`/`LevelsPanel` when `scanner`, `TradeLog` when `log`, `AnalyticsDashboard` when `analytics`
- Position `DiaryNav` between `StatsRow` and the panels

Add CSS to `index.css` under `/* DiaryNav */`.

---

## Entry Form (DIARY-01 + DIARY-02)

### Task 5 — Add "Log trade" button to AlertItem
**File:** `src/components/AlertsList.jsx`

- Button shown only when that alert is the selected one (`levelData` is loaded for it)
- New props on `AlertItem`: `isSelected`, `levelData`, `onLogTrade`
- `onLogTrade(alert, levelData)` called on click
- Styling: small outlined indigo button, placed near the existing levels/calc button
- In `App.jsx`: add handler `openDiaryForm(alert, levelData)` that opens `DiaryEntryForm` with those props

**Prerequisites:** Task 2, Task 3

---

### Task 6 — Create DiaryEntryForm component
**File:** `src/components/DiaryEntryForm.jsx`

Props: `alert`, `levelData`, `onSave(entry)`, `onDiscard()`

**5 sections:**

**1. Signal context** (read-only, auto-populated):
`symbol`, `signalTimeframe`, `signalTimestamp`, `direction`, `kAtSignal` (alert.signal.k), `dAtSignal` (alert.signal.d), `dualTFConfirmed`, `rsiLength`, `stochLength`, `warningsActive` (string array), `ema200Value`, `atrAtEntry`, `entryPriceSuggestion`, `slSuggestion`, `tp1Suggestion`, `tp2Suggestion`

**2. Market structure** (user inputs):
`htfContext` (select), `relativeVolume` (select), `nearKeyLevel` (checkbox), `priceAction` (textarea)

**3. Trade parameters** (pre-filled from levelData, editable):
`entryType`, `entryPrice`, `stopLoss`, `takeProfit1`, `takeProfit2`, `positionSizeUSDT`, `leverageX`, `slDistanceATRMultiple` (auto-calc read-only = `|entry−SL| ÷ ATR`, recalcs on price/SL change)

**4. Outcome** (collapsed until "Mark outcome" clicked):
`outcome` (select), `exitPrice`, `exitReason` (select), `realisedR` (auto-calc read-only)
- BUY: `(exitPrice − entry) ÷ (entry − SL)`
- SELL: `(entry − exitPrice) ÷ (SL − entry)`
- Rounded to 2dp

**5. Quality & notes:**
`signalQuality` (1–5 star rating), `setupNotes` (textarea), `lessonsLearned` (textarea), `tags` (text, comma-separated)

**Actions:**
- **Save**: `crypto.randomUUID()` for entryId, set `createdAt`, call `onSave(entry)` → toast "Trade logged — {symbol} {direction}"
- **Discard**: if form dirty show confirm "Discard this entry?", then call `onDiscard()`

Add CSS to `index.css` under `/* DiaryEntryForm */`. Use existing `lcard`/`lcard-lbl` pattern.

**Prerequisites:** Task 1, Task 3

---

## Trade Log (DIARY-03 + DIARY-04)

### Task 7 — Create TradeLog component
**File:** `src/components/TradeLog.jsx`

Props: `entries`, `onUpdate(updatedEntry)`, `onDelete(entryId)`, `onExportCSV()`, `showToast`

**Header:** "Trade Log" title, total count, open count (amber badge), Export CSV button, Clear all button

**Filter bar:** symbol text search, direction radio (All/BUY/SELL), outcome multi-select (WIN/LOSS/BE/OPEN), date range (from/to)

**Empty state:** "No trades logged yet. Select an alert and click Log trade to get started."

**Collapsed row shows:**
- `createdAt` (date + time)
- symbol + direction badge (buy=green, sell=red)
- timeframe
- dual-TF badge if true
- outcome badge (WIN=green, LOSS=red, BE=gray, OPEN=amber)
- `realisedR` formatted as `+2.34R` / `−1.00R`; OPEN shows `—`
- expand chevron

**Expanded row shows:** all fields grouped by section; OPEN rows show "Close trade" button (amber); closed rows show "Edit notes" toggle and "Delete entry" button (red)

OPEN rows: `border-left: 3px solid #f59e0b`

Default sort: newest first (`createdAt` desc)

Add CSS to `index.css` under `/* TradeLog */`.

**Prerequisites:** Task 1, Task 2

---

### Task 8 — Implement "Close trade" inline form in TradeLog
**File:** `src/components/TradeLog.jsx`

Inline form shown inside expanded OPEN row on "Close trade" click.

Required fields:
- `outcome` (select: WIN / LOSS / BREAKEVEN)
- `exitPrice` (number)
- `exitReason` (select: TP1 / TP2 / MANUAL / STOPPED_OUT / TRAILING)

Auto-calculated (read-only, updates on `exitPrice` change):
- `realisedR`:
  - BUY: `(exitPrice − entryPrice) ÷ (entryPrice − stopLoss)`
  - SELL: `(entryPrice − exitPrice) ÷ (stopLoss − entryPrice)`
  - Rounded to 2dp

On save: set `closedAt = new Date().toISOString()`, call `onUpdate(updatedEntry)`, toast "Trade closed — {symbol} {outcome} {realisedR}R"

On cancel: collapse form, no changes.

**Prerequisites:** Task 7

---

## Analytics (DIARY-05)

### Task 9 — Create AnalyticsDashboard component
**File:** `src/components/AnalyticsDashboard.jsx`

Props: `entries`

Only **closed** entries (`closedAt !== null`) are included. OPEN trades excluded from all calculations.

**Date range filter** at top, applied to all sections.

**KPI metric cards** (show "Insufficient data" when n < 5):
- Total closed trades
- Win rate %
- Average R
- Total R (sum of `realisedR`)
- Largest win (max `realisedR`)
- Largest loss (min `realisedR`)
- Expectancy = `(winRate × avgWin) + ((1−winRate) × avgLoss)`

**Breakdown comparison table** — one table per dimension:
1. `emaTrend` (BULLISH / BEARISH / AMBIGUOUS)
2. `dualTFConfirmed` (Yes / No)
3. `warningsActive` (None / Has warnings)
4. `signalQuality` (1–3 / 4–5)

Each row: group label, n, win rate %, avg R. Show "n < 5" note instead of percentages when sample too small.

**SVG bar chart** (chronological, closed trades only):
- One bar per trade
- Bar height ∝ `|realisedR|` (max abs R = ~80px full height)
- Positive bars up, negative bars down, baseline at center
- WIN = `#16a34a`, LOSS = `#dc2626`, BREAKEVEN = `#94a3b8`
- Hover tooltip: symbol + realisedR

Add CSS to `index.css` under `/* AnalyticsDashboard */`.

**Prerequisites:** Task 1, Task 2

---

## Utilities (DIARY-06 + DIARY-07 + DIARY-08)

### Task 10 — Implement CSV export
**Files:** `src/diary/export.js`, `src/components/TradeLog.jsx`

`exportDiaryCSV(entries)` in `src/diary/export.js`:
- Headers = schema field names in data model order
- Booleans → `"TRUE"` / `"FALSE"`
- Arrays (e.g. `warningsActive`) → semicolon-joined: `"trend_not_aligned;too_risky"`
- `null`/`undefined` → empty string
- Filename: `stochrsi_diary_YYYY-MM-DD.csv`
- Download via: `Blob` → `URL.createObjectURL` → anchor click

In `TradeLog.jsx`: "Export CSV" button calls `onExportCSV()` prop.  
In `App.jsx`: handler passes currently **filtered** entries (not all) to `exportDiaryCSV`.

**Prerequisites:** Task 1, Task 7

---

### Task 11 — Implement delete entry in TradeLog (DIARY-07)
**File:** `src/components/TradeLog.jsx`

"Delete entry" button at bottom of expanded row (red/destructive styling).

Flow:
1. Click → inline confirmation: "Delete this entry? This cannot be undone." with "Confirm delete" (red) and "Cancel"
2. Confirm → call `onDelete(entryId)` → parent filters entry out, persists, toast "Entry deleted"
3. Cancel → collapse confirmation, no changes

Do **not** use `window.confirm()` — inline UI only.

**Prerequisites:** Task 7, Task 3

---

### Task 12 — Implement "Clear all data" danger zone (DIARY-08)
**File:** `src/components/TradeLog.jsx`

Collapsible "Danger zone" section at the bottom of the TradeLog view.

Two-step confirm:
1. Click "Clear all data" → expand panel with warning text and a text input
2. User must type `DELETE` (exact, case-sensitive) to enable "Confirm clear" button
3. Confirm:
   - Call `clearDiaryEntries()` from `src/diary/diaryApi.js` (sends `DELETE /api/diary`, empties `server/diary.json`)
   - Reset `diaryEntries` state to `[]`
   - Toast "All diary data cleared."
   - Collapse panel

Cancel / click outside: reset input, collapse panel.

**Prerequisites:** Task 2, Task 3, Task 7

---

## Implementation Order

| Order | Task | Story |
|-------|------|-------|
| 1 | Schema constants | — |
| 2 | App diary state | — |
| 3 | Toast component | — |
| 4 | DiaryNav tabs | — |
| 5 | Log trade button | DIARY-01 |
| 6 | DiaryEntryForm | DIARY-01, DIARY-02 |
| 7 | TradeLog list | DIARY-03 |
| 8 | Close trade form | DIARY-04 |
| 9 | AnalyticsDashboard | DIARY-05 |
| 10 | CSV export | DIARY-06 |
| 11 | Delete entry | DIARY-07 |
| 12 | Clear all data | DIARY-08 |
