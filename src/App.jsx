import { useState, useEffect, useRef } from 'react';
import { loadToks as apiLoadToks, fetchKlines, fetchOrderbookImbalance, fetchOIChange, fetchFundingRate } from './api';
import { calcStochRSI, calcATR, calcEMA, calcADX, detectSig } from './indicators';
import { calcSignalStrength } from './strength';
import { tfLabel, fmt, pct } from './utils';
import { getDiaryEntries, addDiaryEntry, updateDiaryEntry, deleteDiaryEntry, clearDiaryEntries } from './diary/diaryApi';
import { checkOpenTrades } from './diary/monitor';
import { OUTCOME } from './diary/schema';
import Header from './components/Header';
import ZoneBanner from './components/ZoneBanner';
import ParamsCard from './components/ParamsCard';
import TokenGrid from './components/TokenGrid';
import ScanControls from './components/ScanControls';
import StatsRow from './components/StatsRow';
import AlertsList from './components/AlertsList';
import LevelsPanel from './components/LevelsPanel';
import StatusBar from './components/StatusBar';
import { useToast, ToastContainer } from './components/Toast';
import DiaryNav from './components/DiaryNav';
import DiaryEntryForm from './components/DiaryEntryForm';
import TradeLog from './components/TradeLog';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import TradeMonitor from './components/TradeMonitor';
import { exportDiaryCSV } from './diary/export';

export default function App() {
  const [allToks, setAllToks] = useState([]);
  const [selToks, setSelToks] = useState(new Set());
  const [tokSearch, setTokSearch] = useState('');

  const [rsiLen, setRsiLen] = useState(14);
  const [stochLen, setStochLen] = useState(14);
  const [kSmooth, setKSmooth] = useState(3);
  const [dSmooth, setDSmooth] = useState(3);
  const [loThr, setLoThr] = useState(15);
  const [hiThr, setHiThr] = useState(86);

  const [tf1, setTf1] = useState('15');
  const [tf2, setTf2] = useState('60');
  const [refRate, setRefRate] = useState('300');

  const [alerts, setAlerts] = useState([]);
  const [selectedAlertIdx, setSelectedAlertIdx] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, show: false });
  const [statusMsg, setStatusMsg] = useState('Loading token list from Bybit…');
  const [statusLoading, setStatusLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [isLive, setIsLive] = useState(false);

  const [levelLoading, setLevelLoading] = useState(false);
  const [levelError, setLevelError] = useState(null);
  const [levelData, setLevelData] = useState(null);

  const [diaryEntries, setDiaryEntries] = useState([]);
  const [activeTab, setActiveTab] = useState('scanner');
  const [diaryFormData, setDiaryFormData] = useState(null); // { alert, levelData }
  const [monitorResults, setMonitorResults] = useState([]);

  const { toasts, showToast, dismissToast } = useToast();

  const autoTimerRef = useRef(null);
  const startScanRef = useRef(null);
  const levelsPanelRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const toks = await apiLoadToks();
        setAllToks(toks);
        setSelToks(new Set(toks.slice(0, 50)));
        setStatusMsg(`${toks.length} USDT perpetual pairs loaded`);
        setStatusLoading(false);
      } catch (e) {
        setStatusMsg('Failed to load tokens: ' + e.message);
        setStatusLoading(false);
      }
    })();
    getDiaryEntries().then(setDiaryEntries).catch(console.error);
    return () => { if (autoTimerRef.current) clearTimeout(autoTimerRef.current); };
  }, []);

  async function handleSaveDiaryEntry(entry) {
    const saved = await addDiaryEntry(entry);
    setDiaryEntries(prev => [saved, ...prev]);
    setDiaryFormData(null);
  }

  async function handleUpdateDiaryEntry(id, updates) {
    const updated = await updateDiaryEntry(id, updates);
    setDiaryEntries(prev => prev.map(e => e.entryId === id ? updated : e));
  }

  async function handleDeleteDiaryEntry(id) {
    await deleteDiaryEntry(id);
    setDiaryEntries(prev => prev.filter(e => e.entryId !== id));
  }

  async function handleClearDiary() {
    await clearDiaryEntries();
    setDiaryEntries([]);
  }

  const filteredToks = tokSearch
    ? allToks.filter(t => t.includes(tokSearch.toUpperCase().trim()))
    : allToks;

  function toggleTok(t) {
    setSelToks(prev => {
      const next = new Set(prev);
      next.has(t) ? next.delete(t) : next.add(t);
      return next;
    });
  }

  function selAll() {
    setSelToks(prev => new Set([...prev, ...filteredToks]));
  }

  function selNone() {
    setSelToks(prev => {
      const next = new Set(prev);
      filteredToks.forEach(t => next.delete(t));
      return next;
    });
  }

  function selTop50() {
    setSelToks(new Set(allToks.slice(0, 50)));
  }

  async function startScan() {
    if (!allToks.length) return;
    setScanning(true);
    setSelectedAlertIdx(null);
    setLevelData(null);
    setLevelError(null);
    setIsLive(true);

    const toks = [...selToks];
    const tfs = [tf1, tf2];
    const total = toks.length * tfs.length;
    let done = 0;

    setProgress({ done: 0, total, show: true });
    setStatusMsg(`Scanning ${toks.length} tokens…`);
    setStatusLoading(true);

    // Phase 1 — detect signals across all tokens / timeframes
    const sigMap = {};
    for (let i = 0; i < toks.length; i += 5) {
      const batch = toks.slice(i, i + 5);
      await Promise.all(
        batch.map(async sym => {
          sigMap[sym] = {};
          for (const tf of tfs) {
            try {
              const candles = await fetchKlines(sym, tf, 200);
              const closes = candles.map(c => c.c);
              const { k, d } = calcStochRSI(closes, rsiLen, stochLen, kSmooth, dSmooth);
              // Exclude the last (still-forming) candle — only detect on confirmed closes
              sigMap[sym][tf] = detectSig(k.slice(0, -1), d.slice(0, -1), loThr, hiThr);
            } catch {
              sigMap[sym][tf] = null;
            }
            done++;
            setProgress({ done, total, show: true });
            setStatusMsg(`Scanning ${sym} ${tfLabel(tf)}… (${done}/${total})`);
          }
        })
      );
      await new Promise(r => setTimeout(r, 50));
    }

    // Collect raw candidates (before strength filtering)
    // ── Stop-out cooldown filter ──
    // If a diary entry for this symbol+direction+timeframe was stopped out recently
    // (within the last 8 candles' worth of time on that TF), suppress the candidate.
    // This prevents re-entering the same failed signal before the market has had
    // time to develop a genuinely new setup.
    const TF_MINUTES = { '1': 1, '3': 3, '5': 5, '15': 15, '30': 30, '60': 60, '120': 120, '240': 240, '360': 360, '720': 720, 'D': 1440, 'W': 10080, 'M': 43200 };
    const COOLDOWN_CANDLES = 8;
    const stoppedOutRecently = new Set(); // keys: `${symbol}|${direction}|${tf}`
    const now = Date.now();
    for (const entry of diaryEntries) {
      if (entry.exitReason !== 'STOPPED_OUT' || !entry.closedAt) continue;
      const closedMs = new Date(entry.closedAt).getTime();
      const tfMins = TF_MINUTES[entry.signalTimeframe] ?? 60;
      const cooldownMs = COOLDOWN_CANDLES * tfMins * 60 * 1000;
      if (now - closedMs < cooldownMs) {
        stoppedOutRecently.add(`${entry.symbol}|${entry.direction}|${entry.signalTimeframe}`);
      }
    }

    const candidates = [];
    for (const sym of toks) {
      for (const tf of tfs) {
        const sig = sigMap[sym]?.[tf];
        if (!sig) continue;
        // Skip if this symbol+direction+timeframe was stopped out within the cooldown window
        if (stoppedOutRecently.has(`${sym}|${sig.type}|${tf}`)) continue;
        const otherTf = tfs.find(t => t !== tf);
        const dual = !!(sigMap[sym]?.[otherTf] && sigMap[sym][otherTf].type === sig.type);
        candidates.push({ symbol: sym, tf, signal: sig, dual });
      }
    }

    // Phase 2 — compute signal strength for every candidate and keep only Strong (bars >= 4)
    // scanDataMap is built here as a side-effect, used by the trade monitor after Phase 2
    setStatusMsg(`Computing signal strength for ${candidates.length} candidates…`);
    const newAlerts = [];
    const scanDataMap = {}; // { [symbol]: { candles1h, candlesTF, obImbalance, oiChange, fundingRate } }
    const strengthBatch = 3; // conservative — 5 API calls per candidate
    for (let i = 0; i < candidates.length; i += strengthBatch) {
      const batch = candidates.slice(i, i + strengthBatch);
      await Promise.all(
        batch.map(async cand => {
          try {
            const { symbol, tf, signal, dual } = cand;
            const trueDir = signal.type;

            const [candles1h, candlesTFRaw, obImbalance, oiChange, fundingRate] = await Promise.all([
              fetchKlines(symbol, '60', 300),
              tf === '60' ? Promise.resolve(null) : fetchKlines(symbol, tf, 200),
              fetchOrderbookImbalance(symbol).catch(() => null),
              fetchOIChange(symbol).catch(() => null),
              fetchFundingRate(symbol).catch(() => null),
            ]);

            const tfCandles = tf === '60' ? candles1h : candlesTFRaw;
            const closes1h = candles1h.map(c => c.c);
            const ema200 = calcEMA(closes1h, 200);
            const lastClose = closes1h[closes1h.length - 1];
            const emaDiff = Math.abs(lastClose - ema200) / ema200 * 100;
            const trendAligned = (trueDir === 'BUY' && lastClose > ema200) || (trueDir === 'SELL' && lastClose < ema200);

            const atr = calcATR(tfCandles, 14);
            const adx = calcADX(tfCandles, 14); // zero extra calls — same candles already fetched
            const win = tfCandles.slice(-10);
            const swingLow = Math.min(...win.map(c => c.l));
            const swingHigh = Math.max(...win.map(c => c.h));
            const entry = tfCandles[tfCandles.length - 1].o;
            const sl = trueDir === 'BUY' ? swingLow - 0.5 * atr : swingHigh + 0.5 * atr;
            const slDist = Math.abs(entry - sl);
            const tooRisky = slDist / atr > 2.5;

            const strength = calcSignalStrength({
              trueDir, trendAligned, emaDiff, dual,
              obImbalance, oiChange, fundingRate, tooRisky,
              tfCandles,
              kAtCross: signal.k,
              dAtCross: signal.d,
              adx,
            });

            // Store candle + market data for the trade monitor — zero extra calls
            // Last writer wins if the same symbol appears on multiple TFs (both are useful)
            scanDataMap[symbol] = { candles1h, candlesTF: tfCandles, obImbalance, oiChange, fundingRate };

            // Only keep Strong signals (bars 4 = Good, bars 5 = Strong)
            if (strength.bars >= 4) {
              newAlerts.push({
                symbol, tf, signal, dual,
                strength,
                time: new Date().toLocaleTimeString(),
              });
            }
          } catch {
            // If strength can't be computed, skip — uncertain signals aren't worth acting on
          }
        })
      );
      await new Promise(r => setTimeout(r, 80));
    }

    // Count unique symbols per stat category (post-filter)
    const buySyms = new Set(), sellSyms = new Set(), dualSyms = new Set();
    for (const a of newAlerts) {
      if (a.signal.type === 'BUY') buySyms.add(a.symbol); else sellSyms.add(a.symbol);
      if (a.dual) dualSyms.add(a.symbol);
    }
    const buys = buySyms.size, sells = sellSyms.size, duals = dualSyms.size;
    newAlerts.sort((a, b) => b.dual - a.dual || b.strength.score - a.strength.score);

    setAlerts(prev => [...newAlerts, ...prev].slice(0, 200));
    setStats({ scanned: toks.length, buys, sells, duals });
    setScanning(false);
    setProgress(p => ({ ...p, show: false }));
    setStatusLoading(false);
    setStatusMsg(
      `Scan complete · ${toks.length} pairs · ${buys} buy, ${sells} sell · ${newAlerts.length} strong signal${newAlerts.length !== 1 ? 's' : ''} · ${new Date().toLocaleTimeString()}`
    );

    // Trade monitor — re-evaluate open diary trades against fresh scan data
    // Runs after scan completes; uses data already fetched above (zero extra API calls)
    const openEntries = diaryEntries.filter(
      e => e.outcome === OUTCOME.OPEN && e.entryPrice !== null && e.stopLoss !== null
    );
    if (openEntries.length > 0 && Object.keys(scanDataMap).length > 0) {
      try {
        const results = await checkOpenTrades(openEntries, scanDataMap, { loThr, hiThr });
        setMonitorResults(results);
      } catch {
        // Monitor failure never affects the scan results
      }
    }

    const rate = parseInt(refRate);
    if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    if (rate > 0) autoTimerRef.current = setTimeout(() => startScanRef.current?.(), rate * 1000);
  }

  // Keep ref pointing to the latest startScan so the auto-refresh timer always uses current params
  startScanRef.current = startScan;

  async function calcLevels(alert) {
    setLevelLoading(true);
    setLevelData(null);
    setLevelError(null);
    setTimeout(() => levelsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);

    try {
      const [candles1h, candlesTF, obImbalance, oiChange, fundingRate] = await Promise.all([
        fetchKlines(alert.symbol, '60', 300),
        alert.tf === '60' ? Promise.resolve(null) : fetchKlines(alert.symbol, alert.tf, 200),
        fetchOrderbookImbalance(alert.symbol).catch(() => null),
        fetchOIChange(alert.symbol).catch(() => null),
        fetchFundingRate(alert.symbol).catch(() => null),
      ]);
      const tfCandles = alert.tf === '60' ? candles1h : candlesTF;
      const closes1h = candles1h.map(c => c.c);
      const ema200 = calcEMA(closes1h, 200);
      const lastClose = closes1h[closes1h.length - 1];
      const emaDiff = Math.abs(lastClose - ema200) / ema200 * 100;

      let emaTrend, emaStatus, emaClass, dotCls;
      if (emaDiff < 1) {
        emaTrend = 'Ambiguous';
        emaStatus = `Price within 1% of EMA 200 (${fmt(ema200)}) — reduce size`;
        emaClass = 'ema-warn'; dotCls = 'dot-warn';
      } else if (lastClose > ema200) {
        emaTrend = 'Bullish';
        emaStatus = `Above EMA 200 (${fmt(ema200)})`;
        emaClass = 'ema-bull'; dotCls = 'dot-bull';
      } else {
        emaTrend = 'Bearish';
        emaStatus = `Below EMA 200 (${fmt(ema200)})`;
        emaClass = 'ema-bear'; dotCls = 'dot-bear';
      }

      const trueDir = alert.signal.type;
      const trendAligned = (trueDir === 'BUY' && lastClose > ema200) || (trueDir === 'SELL' && lastClose < ema200);
      const entry = tfCandles[tfCandles.length - 1].o;
      const atr = calcATR(tfCandles, 14);
      const adx = calcADX(tfCandles, 14); // zero extra calls — same candles already fetched
      const win = tfCandles.slice(-10);
      const swingLow = Math.min(...win.map(c => c.l));
      const swingHigh = Math.max(...win.map(c => c.h));

      let sl, tp1, tp2, slDist;
      if (trueDir === 'BUY') {
        sl = swingLow - 0.5 * atr;
        slDist = Math.abs(entry - sl);
        tp1 = entry + 2 * slDist;
        tp2 = entry + 3 * slDist;
      } else {
        sl = swingHigh + 0.5 * atr;
        slDist = Math.abs(entry - sl);
        tp1 = entry - 2 * slDist;
        tp2 = entry - 3 * slDist;
      }

      const slRatio = slDist / atr;
      const tooRisky = slRatio > 2.5;

      const strength = calcSignalStrength({
        trueDir, trendAligned, emaDiff, dual: alert.dual,
        obImbalance, oiChange, fundingRate, tooRisky,
        tfCandles,
        kAtCross: alert.signal.k,
        dAtCross: alert.signal.d,
        adx,
      });

      setLevelData({
        alert, entry, sl, tp1, tp2, slDist, atr, slRatio, tooRisky,
        emaTrend, emaStatus, emaClass, dotCls, trendAligned, emaDiff, trueDir,
        obImbalance, oiChange, fundingRate, strength,
      });
    } catch (e) {
      setLevelError(e.message);
    } finally {
      setLevelLoading(false);
    }
  }

  function selectAlert(i) {
    setSelectedAlertIdx(i);
    calcLevels(alerts[i]);
  }

  function clearAlerts() {
    setAlerts([]);
    setSelectedAlertIdx(null);
    setLevelData(null);
    setLevelError(null);
    setStats(null);
  }

  function handleRefRateChange(val) {
    setRefRate(val);
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }

  // Reconstruct a minimal alert shape from a diary entry so DiaryEntryForm's close flow works unchanged
  function buildAlertFromEntry(entry) {
    return {
      symbol: entry.symbol,
      tf: entry.signalTimeframe,
      signal: { type: entry.direction, k: entry.kAtSignal, d: entry.dAtSignal },
      dual: entry.dualTFConfirmed ?? false,
      strength: entry.signalStrengthScore ? { score: entry.signalStrengthScore } : null,
      time: entry.createdAt,
    };
  }

  return (
    <div className="root">
      <Header isLive={isLive} />
      <ZoneBanner loThr={loThr} hiThr={hiThr} />
      <ParamsCard
        rsiLen={rsiLen} setRsiLen={setRsiLen}
        stochLen={stochLen} setStochLen={setStochLen}
        kSmooth={kSmooth} setKSmooth={setKSmooth}
        dSmooth={dSmooth} setDSmooth={setDSmooth}
        loThr={loThr} setLoThr={setLoThr}
        hiThr={hiThr} setHiThr={setHiThr}
      />
      <TokenGrid
        allToks={allToks}
        filteredToks={filteredToks}
        selToks={selToks}
        tokSearch={tokSearch}
        setTokSearch={setTokSearch}
        toggleTok={toggleTok}
        selAll={selAll}
        selNone={selNone}
        selTop50={selTop50}
      />
      {progress.show && (
        <div className="progbar">
          <div
            className="progfill"
            style={{ width: progress.total ? `${Math.round(progress.done / progress.total * 100)}%` : '0%' }}
          />
        </div>
      )}
      <ScanControls
        tf1={tf1} setTf1={setTf1}
        tf2={tf2} setTf2={setTf2}
        refRate={refRate}
        onRefRateChange={handleRefRateChange}
        onScan={startScan}
        disabled={scanning || !allToks.length}
      />
      <StatsRow stats={stats} />
      <DiaryNav activeTab={activeTab} onTabChange={setActiveTab} />
      {activeTab === 'scanner' && (
        <>
          <div ref={levelsPanelRef}>
            <LevelsPanel loading={levelLoading} error={levelError} data={levelData} />
          </div>
          <TradeMonitor
            results={monitorResults}
            onLogClose={(entry) => setDiaryFormData({ alert: buildAlertFromEntry(entry), levelData: null })}
          />
          {diaryFormData && (
            <DiaryEntryForm
              alert={diaryFormData.alert}
              levelData={diaryFormData.levelData}
              rsiLen={rsiLen}
              stochLen={stochLen}
              onSave={async entry => {
                await handleSaveDiaryEntry(entry);
                showToast(`Trade logged — ${diaryFormData.alert.symbol.replace('USDT', '')} ${diaryFormData.alert.signal.type}`);
                setDiaryFormData(null);
              }}
              onDiscard={() => setDiaryFormData(null)}
            />
          )}
          <AlertsList
            alerts={alerts}
            selectedAlertIdx={selectedAlertIdx}
            levelData={levelData}
            onSelectAlert={selectAlert}
            onClear={clearAlerts}
            onLogTrade={(alert, ld) => setDiaryFormData({ alert, levelData: ld })}
          />
        </>
      )}
      {activeTab === 'log' && (
        <TradeLog
          entries={diaryEntries}
          onUpdate={handleUpdateDiaryEntry}
          onDelete={handleDeleteDiaryEntry}
          onClear={handleClearDiary}
          onExportCSV={exportDiaryCSV}
          showToast={showToast}
        />
      )}
      {activeTab === 'analytics' && (
        <AnalyticsDashboard entries={diaryEntries} />
      )}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <StatusBar msg={statusMsg} loading={statusLoading} />
    </div>
  );
}
