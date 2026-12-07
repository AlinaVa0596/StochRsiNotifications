export const OUTCOME = { WIN: 'WIN', LOSS: 'LOSS', BREAKEVEN: 'BREAKEVEN', OPEN: 'OPEN' };
export const EXIT_REASON = { TP1: 'TP1', TP2: 'TP2', MANUAL: 'MANUAL', STOPPED_OUT: 'STOPPED_OUT', TRAILING: 'TRAILING' };
export const ENTRY_TYPE = { MARKET: 'MARKET', LIMIT: 'LIMIT' };
export const RELATIVE_VOLUME = { LOW: 'LOW', MEDIUM: 'MEDIUM', HIGH: 'HIGH' };
export const HTF_CONTEXT = { UPTREND: 'UPTREND', DOWNTREND: 'DOWNTREND', RANGING: 'RANGING' };
export const TREND = { BULLISH: 'BULLISH', BEARISH: 'BEARISH', AMBIGUOUS: 'AMBIGUOUS' };

export function createEmptyEntry() {
  return {
    entryId: null, createdAt: null, closedAt: null,
    // signal context
    symbol: null, signalTimeframe: null, signalTimestamp: null,
    direction: null, kAtSignal: null, dAtSignal: null,
    dualTFConfirmed: null, rsiLength: null, stochLength: null,
    warningsActive: [], ema200Value: null, atrAtEntry: null,
    entryPriceSuggestion: null, slSuggestion: null, tp1Suggestion: null, tp2Suggestion: null,
    // signal strength at entry time — used by trade monitor for drift comparison
    signalStrengthScore: null,
    // market structure
    htfContext: null, relativeVolume: null, nearKeyLevel: false, priceAction: '',
    // trade parameters
    entryType: null, entryPrice: null, stopLoss: null,
    takeProfit1: null, takeProfit2: null,
    positionSizeUSDT: null, leverageX: null, slDistanceATRMultiple: null,
    // outcome
    outcome: OUTCOME.OPEN, exitPrice: null, exitReason: null, realisedR: null,
    // quality & notes
    signalQuality: null, setupNotes: '', lessonsLearned: '', tags: '',
  };
}
