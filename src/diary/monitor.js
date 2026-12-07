import { calcStochRSI, calcATR, calcEMA, calcADX, detectSig } from '../indicators';
import { calcSignalStrength } from '../strength';

/**
 * Re-evaluates every open diary trade against data already fetched during the scan cycle.
 * Zero additional API calls — scanDataMap is built as a side-effect of Phase 2.
 *
 * @param {object[]} openEntries   - diary entries where outcome === 'OPEN' and entryPrice !== null
 * @param {object}   scanDataMap   - { [symbol]: { candles1h, candlesTF, obImbalance, oiChange, fundingRate } }
 * @param {object}   params        - { loThr, hiThr } — current scanner threshold values
 * @returns {object[]} array of result objects, one per actionable trade (valid/unchanged excluded)
 */
export async function checkOpenTrades(openEntries, scanDataMap, { loThr, hiThr }) {
  const results = [];

  for (const entry of openEntries) {
    try {
      const data = scanDataMap[entry.symbol];
      // Symbol wasn't scanned this cycle — skip rather than make extra calls
      if (!data) continue;

      const { candles1h, candlesTF, obImbalance, oiChange, fundingRate } = data;
      if (!candlesTF || candlesTF.length < 30) continue;

      const closes1h = candles1h.map(c => c.c);
      const ema200 = calcEMA(closes1h, 200);
      const lastClose1h = closes1h[closes1h.length - 1];
      const emaDiff = Math.abs(lastClose1h - ema200) / ema200 * 100;
      const trendAligned = (entry.direction === 'BUY' && lastClose1h > ema200) ||
                           (entry.direction === 'SELL' && lastClose1h < ema200);

      const currentATR = calcATR(candlesTF, 14);
      const adx = calcADX(candlesTF, 14); // re-uses candlesTF already in scanDataMap — zero extra calls
      const win = candlesTF.slice(-10);
      const swingLow = Math.min(...win.map(c => c.l));
      const swingHigh = Math.max(...win.map(c => c.h));

      // Current price = close of last confirmed candle (second-to-last; last is still forming)
      const currentPrice = candlesTF[candlesTF.length - 2]?.c ?? candlesTF[candlesTF.length - 1].c;

      // SL distance check using entry's actual SL
      const entryToSL = Math.abs(entry.entryPrice - entry.stopLoss);
      const tooRisky = currentATR ? entryToSL / currentATR > 2.5 : false;

      // Re-run StochRSI using parameters stored at entry time
      const rsiLen = entry.rsiLength ?? 14;
      const stochLen = entry.stochLength ?? 14;
      const closes = candlesTF.map(c => c.c);
      const { k, d } = calcStochRSI(closes, rsiLen, stochLen, 3, 3);

      // Check for opposite crossover on confirmed candles
      const crossoverSig = detectSig(k.slice(0, -1), d.slice(0, -1), loThr, hiThr);
      const oppositeCrossover = !!(crossoverSig && crossoverSig.type !== entry.direction);

      // Last confirmed %K/%D for strength rescoring
      const lastK = k[k.length - 2];
      const lastD = d[d.length - 2];

      // Re-score signal strength with fresh data
      const freshStrength = calcSignalStrength({
        trueDir: entry.direction,
        trendAligned,
        emaDiff,
        dual: entry.dualTFConfirmed ?? false,
        obImbalance,
        oiChange,
        fundingRate,
        tooRisky,
        tfCandles: candlesTF,
        kAtCross: lastK,
        dAtCross: lastD,
        adx,
      });

      const currentScore = freshStrength.score;
      const entryScore = entry.signalStrengthScore ?? null;
      const scoreDelta = entryScore !== null ? entryScore - currentScore : null;

      // Price progress toward TP1 (0 = at entry, 1.0 = at TP1, >1 = past TP1)
      let progress = null;
      if (entry.takeProfit1 !== null && entry.entryPrice !== null) {
        const totalDist = Math.abs(entry.takeProfit1 - entry.entryPrice);
        const movedDist = entry.direction === 'BUY'
          ? currentPrice - entry.entryPrice
          : entry.entryPrice - currentPrice;
        progress = totalDist > 0 ? movedDist / totalDist : 0;
      }

      // ATR contraction ratio vs ATR at entry time
      const atrRatio = (entry.atrAtEntry && currentATR) ? currentATR / entry.atrAtEntry : null;

      // ── Classification — first match wins ──

      // 1. EXIT: opposite crossover confirmed OR score dropped ≥ 4 points
      //
      // Threshold raised from ≥3 to ≥4: a 3-point drop on a score-5 signal still
      // leaves it at score 2 (Moderate) — not a clear invalidation. Requiring ≥4
      // means the signal has genuinely deteriorated to near-zero strength.
      //
      // Opposite crossover guard: if price has already moved 40%+ toward TP1,
      // the trade is working. A new crossover at that point is usually noise
      // within the move — not a reversal signal worth exiting for. We only fire
      // EXIT on opposite crossover when the trade hasn't yet made meaningful progress.
      const exitByScore = scoreDelta !== null && scoreDelta >= 4;
      const exitByCrossover = oppositeCrossover && (progress === null || progress < 0.40);
      if (exitByCrossover || exitByScore) {
        const reasons = [];
        if (exitByCrossover) reasons.push(`Opposite ${crossoverSig.type} crossover on ${entry.signalTimeframe}M`);
        if (exitByScore) reasons.push(`Score dropped ${scoreDelta} pts (was ${entryScore}, now ${currentScore})`);

        results.push({
          entryId: entry.entryId,
          symbol: entry.symbol,
          direction: entry.direction,
          classification: 'EXIT',
          reason: reasons.join(' · '),
          currentScore,
          scoreAtEntry: entryScore,
          scoreDelta,
          currentPrice,
          progress,
          suggestedSL: null,
          entry,
        });
        continue;
      }

      // 2. MOVE SL TO BREAKEVEN: price ≥ 75% to TP1 AND score drop ≥ 2
      //
      // Raised from 60%→75% progress and 1→2 score drop required.
      // At 60% progress with a single score point drop, the trade is still well
      // on track — moving SL to breakeven at that point risks being stopped out
      // of a winning trade by normal pullback. 75% + score ≥ 2 is a much stronger
      // signal that the momentum is fading with the target nearly reached.
      if (progress !== null && progress >= 0.75 && scoreDelta !== null && scoreDelta >= 2) {
        results.push({
          entryId: entry.entryId,
          symbol: entry.symbol,
          direction: entry.direction,
          classification: 'MOVE_SL',
          reason: `Price ${Math.round(progress * 100)}% to TP1 · score dropped ${scoreDelta} pt${scoreDelta !== 1 ? 's' : ''}`,
          currentScore,
          scoreAtEntry: entryScore,
          scoreDelta,
          currentPrice,
          progress,
          suggestedSL: entry.entryPrice, // breakeven = entry price
          entry,
        });
        continue;
      }

      // 3. TIGHTEN SL: ATR contracted ≥ 30% AND any score deterioration
      if (atrRatio !== null && atrRatio < 0.70 && scoreDelta !== null && scoreDelta >= 1) {
        const tighterSL = entry.direction === 'BUY'
          ? swingLow - 0.5 * currentATR
          : swingHigh + 0.5 * currentATR;

        // Only suggest if the new SL is genuinely tighter than the existing one
        const isTighter = entry.direction === 'BUY'
          ? tighterSL > entry.stopLoss
          : tighterSL < entry.stopLoss;

        if (isTighter) {
          results.push({
            entryId: entry.entryId,
            symbol: entry.symbol,
            direction: entry.direction,
            classification: 'TIGHTEN_SL',
            reason: `ATR contracted to ${Math.round(atrRatio * 100)}% of entry value · score dropped ${scoreDelta} pt${scoreDelta !== 1 ? 's' : ''}`,
            currentScore,
            scoreAtEntry: entryScore,
            scoreDelta,
            currentPrice,
            progress,
            suggestedSL: tighterSL,
            entry,
          });
        }
        // If not actually tighter, no card shown — valid by default
      }

      // 4. VALID — no card shown

    } catch {
      // Individual trade failure never affects other checks
    }
  }

  return results;
}
