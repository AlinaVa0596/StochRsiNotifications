// Thresholds from trader guidance
const OB_THRESHOLD     = 0.2;    // orderbook imbalance ±20%
const OI_THRESHOLD     = 0.005;  // OI change ±0.5% over 1h
const FUNDING_EXTREME  = 0.001;  // 0.1% per 8h
const VOL_SPIKE        = 1.5;    // signal candle volume > 1.5× 20-bar avg = conviction
const VOL_LOW          = 0.7;    // signal candle volume < 0.7× 20-bar avg = thin move
const KD_CLEAN         = 3.0;    // %K/%D separation > 3 = clean momentum
const KD_WEAK          = 1.0;    // %K/%D separation < 1 = marginal crossover
const ADX_RANGING      = 20;     // ADX below this = ranging market

// Maximum score achievable without a positive EMA factor is +6
// (dual+1, vol+1, sep+1, OB+1, OI+1, ADX+1). That maps to bars=4 at score≥4.
// To prevent non-EMA-aligned signals from ever reaching bars=5 (Strong),
// we cap the score at 3 when EMA is ambiguous or opposing, ensuring
// bars≤4 and the signal is still surfaced as Good but never top-rated.
// An opposing EMA (−1 factor) keeps its penalty on top of the cap.
const EMA_GATE_CAP = 3; // max score when EMA is not clearly aligned

export function calcSignalStrength({
  trueDir, trendAligned, emaDiff, dual,
  obImbalance, oiChange, fundingRate, tooRisky,
  tfCandles,        // signal-TF candle array (with .v volume) — for volume factor
  kAtCross, dAtCross, // %K and %D values at the crossover candle — for separation factor
  adx,              // ADX value on signal-TF candles — for trend strength factor
}) {
  let score = 0;
  const factors = [];

  // ── Factor 1: EMA 200 trend (hard gate + weighted +2 / 0 / −1) ──
  // EMA alignment is the single most reliable filter in this strategy.
  // Ambiguous or opposing EMA = score is capped at EMA_GATE_CAP so the signal
  // can still appear (as Good) but can never reach the top Strong tier.
  let emaGateActive = false;
  if (emaDiff < 1) {
    emaGateActive = true;
    factors.push({ label: 'EMA 200 trend', status: 'neutral', note: 'Price within 1% of EMA — ambiguous (score capped)', delta: 0 });
  } else if (trendAligned) {
    score += 2;
    factors.push({ label: 'EMA 200 trend', status: 'positive', note: 'Aligned with trend', delta: 2 });
  } else {
    emaGateActive = true;
    score -= 1;
    factors.push({ label: 'EMA 200 trend', status: 'negative', note: 'Signal against trend direction (score capped)', delta: -1 });
  }

  // ── Factor 2: Dual TF confirmation (+1 / 0) ──
  if (dual) {
    score += 1;
    factors.push({ label: 'Dual TF', status: 'positive', note: 'Confirmed on both timeframes', delta: 1 });
  } else {
    factors.push({ label: 'Dual TF', status: 'neutral', note: 'Single timeframe only', delta: 0 });
  }

  // ── Factor 3: Volume on signal candle (+1 / 0 / −1) ──
  // Compares the signal candle's volume to the 20-bar average of the preceding candles.
  // A spike confirms conviction behind the reversal; a thin candle raises doubt.
  if (tfCandles && tfCandles.length >= 22) {
    // Use candles excluding the last one (still-forming) and the one before it (signal candle)
    // The signal candle is the second-to-last confirmed candle: index [length - 2]
    // 20-bar lookback uses [length - 22] to [length - 3] (the 20 candles before the signal)
    const sigIdx = tfCandles.length - 2;
    const sigVol = tfCandles[sigIdx].v;
    const avgVol = tfCandles.slice(sigIdx - 20, sigIdx).reduce((s, c) => s + c.v, 0) / 20;
    if (avgVol > 0) {
      const ratio = sigVol / avgVol;
      const pctStr = (ratio * 100 - 100).toFixed(0);
      if (ratio >= VOL_SPIKE) {
        score += 1;
        factors.push({ label: 'Volume', status: 'positive', note: `Signal candle ${pctStr}% above 20-bar avg — conviction spike`, delta: 1 });
      } else if (ratio < VOL_LOW) {
        score -= 1;
        factors.push({ label: 'Volume', status: 'negative', note: `Signal candle ${Math.abs(pctStr)}% below 20-bar avg — thin, low conviction`, delta: -1 });
      } else {
        factors.push({ label: 'Volume', status: 'neutral', note: `Signal candle volume near average (${pctStr > 0 ? '+' : ''}${pctStr}%)`, delta: 0 });
      }
    }
  }

  // ── Factor 4: %K/%D separation at crossover (+1 / 0 / −1) ──
  // A crossover where the lines have barely separated is fragile and likely to reverse.
  // Clean separation (>3 points) shows the momentum has decisively shifted.
  //
  // Depth penalty: %K < 5 or > 95 means the oscillator has been pinned at an extreme
  // for many periods — a sign of a sustained trend, not an exhaustion reversal.
  // Crossovers from these extremes frequently produce dead-cat bounces rather than
  // genuine reversals, so we apply an additional −1 on top of the separation score.
  if (kAtCross != null && dAtCross != null) {
    const sep = Math.abs(kAtCross - dAtCross);
    const atExtreme = kAtCross < 5 || kAtCross > 95;

    if (sep >= KD_CLEAN) {
      if (atExtreme) {
        // Clean separation but pinned at extreme — net 0 (gains cancel out)
        factors.push({ label: 'Crossover quality', status: 'neutral', note: `%K/%D separation ${sep.toFixed(1)} pts but %K at extreme (${kAtCross}) — likely bounce, not reversal`, delta: 0 });
      } else {
        score += 1;
        factors.push({ label: 'Crossover quality', status: 'positive', note: `%K/%D separation ${sep.toFixed(1)} pts — clean momentum shift`, delta: 1 });
      }
    } else if (sep < KD_WEAK) {
      score -= 1;
      if (atExtreme) {
        score -= 1; // stacks: −1 separation + −1 depth = −2 total
        factors.push({ label: 'Crossover quality', status: 'negative', note: `%K/%D separation only ${sep.toFixed(1)} pts and %K pinned at extreme (${kAtCross}) — high bounce risk`, delta: -2 });
      } else {
        factors.push({ label: 'Crossover quality', status: 'negative', note: `%K/%D separation only ${sep.toFixed(1)} pts — marginal crossover`, delta: -1 });
      }
    } else {
      if (atExtreme) {
        score -= 1;
        factors.push({ label: 'Crossover quality', status: 'negative', note: `%K at extreme (${kAtCross}) — oscillator pinned, bounce risk`, delta: -1 });
      } else {
        factors.push({ label: 'Crossover quality', status: 'neutral', note: `%K/%D separation ${sep.toFixed(1)} pts — acceptable`, delta: 0 });
      }
    }
  }

  // ── Factor 5: Orderbook imbalance (+1 / 0 / −1) ──
  if (obImbalance !== null) {
    const pct = (obImbalance * 100).toFixed(1);
    const confirms = (trueDir === 'BUY' && obImbalance > OB_THRESHOLD) || (trueDir === 'SELL' && obImbalance < -OB_THRESHOLD);
    const opposes  = (trueDir === 'BUY' && obImbalance < -OB_THRESHOLD) || (trueDir === 'SELL' && obImbalance > OB_THRESHOLD);
    if (confirms) {
      score += 1;
      factors.push({ label: 'Orderbook', status: 'positive', note: `Imbalance ${pct > 0 ? '+' : ''}${pct}% — favours signal`, delta: 1 });
    } else if (opposes) {
      score -= 1;
      factors.push({ label: 'Orderbook', status: 'negative', note: `Imbalance ${pct > 0 ? '+' : ''}${pct}% — opposes signal`, delta: -1 });
    } else {
      factors.push({ label: 'Orderbook', status: 'neutral', note: `Imbalance ${pct > 0 ? '+' : ''}${pct}% — neutral`, delta: 0 });
    }
  }

  // ── Factor 6: Open interest trend — direction-aware (+1 / 0 / −1) ──
  // Rising OI + price moving WITH signal = new money entering in the right direction.
  // Rising OI + price moving AGAINST signal = wrong-way squeeze risk (bearish for the signal).
  if (oiChange !== null) {
    const oiPct = (oiChange * 100).toFixed(2);
    if (Math.abs(oiChange) <= OI_THRESHOLD) {
      factors.push({ label: 'Open interest', status: 'neutral', note: `${oiPct > 0 ? '+' : ''}${oiPct}% over 1h — flat`, delta: 0 });
    } else {
      // Determine price direction on the signal candle (close vs open)
      let priceWithSignal = null;
      if (tfCandles && tfCandles.length >= 2) {
        const sigCandle = tfCandles[tfCandles.length - 2]; // confirmed signal candle
        const candleUp = sigCandle.c > sigCandle.o;
        priceWithSignal = (trueDir === 'BUY' && candleUp) || (trueDir === 'SELL' && !candleUp);
      }

      if (oiChange > OI_THRESHOLD) {
        if (priceWithSignal === true) {
          score += 1;
          factors.push({ label: 'Open interest', status: 'positive', note: `+${oiPct}% over 1h — new money entering with signal direction`, delta: 1 });
        } else if (priceWithSignal === false) {
          score -= 1;
          factors.push({ label: 'Open interest', status: 'negative', note: `+${oiPct}% over 1h — new money entering against signal (squeeze risk)`, delta: -1 });
        } else {
          // Can't read candle direction, fall back to previous neutral-positive logic
          score += 1;
          factors.push({ label: 'Open interest', status: 'positive', note: `+${oiPct}% over 1h — new money entering`, delta: 1 });
        }
      } else {
        // oiChange < -OI_THRESHOLD: traders closing positions
        score -= 1;
        factors.push({ label: 'Open interest', status: 'negative', note: `${oiPct}% over 1h — traders closing positions`, delta: -1 });
      }
    }
  }

  // ── Factor 7: Funding rate (+0 / −1) ──
  if (fundingRate !== null) {
    const pct = (fundingRate * 100).toFixed(4);
    const crowded = (trueDir === 'BUY' && fundingRate > FUNDING_EXTREME) || (trueDir === 'SELL' && fundingRate < -FUNDING_EXTREME);
    if (crowded) {
      score -= 1;
      factors.push({ label: 'Funding rate', status: 'negative', note: `${pct}% — crowded trade, mean-reversion risk`, delta: -1 });
    } else {
      factors.push({ label: 'Funding rate', status: 'positive', note: `${pct}% — not extreme`, delta: 0 });
    }
  }

  // ── Factor 8: SL / ATR ratio (+0 / −1) ──
  if (tooRisky) {
    score -= 1;
    factors.push({ label: 'SL / ATR ratio', status: 'negative', note: 'SL wider than 2.5× ATR — low confidence', delta: -1 });
  } else {
    factors.push({ label: 'SL / ATR ratio', status: 'positive', note: 'SL within acceptable range', delta: 0 });
  }

  // ── Factor 9: Trend strength (ADX) — zero extra API calls ──
  // ADX measures how strongly a trend is established, independent of direction.
  // Complements the EMA factor: EMA tells us *which way* the trend points,
  // ADX tells us *how strongly* it's currently expressed.
  //   - Low ADX (ranging) — StochRSI reversals tend to work here regardless
  //     of EMA position. Neutral.
  //   - High ADX + EMA aligned — strong trend, this signal is a pullback in
  //     its favour. Positive.
  //   - High ADX + EMA clearly opposing — strong trend, this signal calls for
  //     a reversal against it (classic "falling knife" failure mode). Negative.
  //   - High ADX + EMA ambiguous — direction unclear, neutral.
  if (adx !== null && adx !== undefined) {
    if (adx < ADX_RANGING) {
      factors.push({ label: 'Trend strength (ADX)', status: 'neutral', note: `ADX ${adx.toFixed(1)} — ranging market, reversal favoured`, delta: 0 });
    } else if (trendAligned) {
      score += 1;
      factors.push({ label: 'Trend strength (ADX)', status: 'positive', note: `ADX ${adx.toFixed(1)} — strong trend supports signal direction`, delta: 1 });
    } else if (emaDiff >= 1) {
      score -= 1;
      factors.push({ label: 'Trend strength (ADX)', status: 'negative', note: `ADX ${adx.toFixed(1)} — strong trend against signal direction, elevated failure risk`, delta: -1 });
    } else {
      factors.push({ label: 'Trend strength (ADX)', status: 'neutral', note: `ADX ${adx.toFixed(1)} — strong trend but EMA ambiguous`, delta: 0 });
    }
  }

  // ── Apply EMA gate cap ──
  // If EMA was ambiguous or opposing, cap score at EMA_GATE_CAP (3).
  // This means even a perfect score on all other factors cannot reach bars=5.
  // The signal still surfaces if it scores exactly 3 (Good, bars=4), but the
  // trader sees the "score capped" note on the EMA factor and knows to be cautious.
  if (emaGateActive) score = Math.min(score, EMA_GATE_CAP);

  // ── Score → bars mapping ──
  // Max possible score is +8 (EMA+2, dual+1, vol+1, sep+1, OB+1, OI+1, ADX+1).
  // EMA gate caps non-aligned signals at score 3 → bars 4 at most.
  // Threshold: score ≥ 4 = Strong (bars 5) · 3 = Good (bars 4) · 2 = Moderate (3) · 1 = Weak (2) · ≤ 0 = Very weak (1)
  const bars = score >= 4 ? 5 : score === 3 ? 4 : score === 2 ? 3 : score === 1 ? 2 : 1;
  const label = bars >= 4 ? 'Strong' : bars === 3 ? 'Moderate' : 'Weak';
  const color = bars >= 4 ? '#16a34a' : bars === 3 ? '#d97706' : '#dc2626';

  return { score, bars, label, color, factors };
}
