const HEADERS = [
  'entryId','createdAt','closedAt',
  'symbol','signalTimeframe','signalTimestamp','direction',
  'kAtSignal','dAtSignal','dualTFConfirmed','rsiLength','stochLength',
  'warningsActive','ema200Value','atrAtEntry',
  'entryPriceSuggestion','slSuggestion','tp1Suggestion','tp2Suggestion',
  'htfContext','relativeVolume','nearKeyLevel','priceAction',
  'entryType','entryPrice','stopLoss','takeProfit1','takeProfit2',
  'positionSizeUSDT','leverageX','slDistanceATRMultiple',
  'outcome','exitPrice','exitReason','realisedR',
  'signalQuality','setupNotes','lessonsLearned','tags',
];

function escape(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (Array.isArray(v)) return v.join(';');
  const s = String(v);
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportDiaryCSV(entries) {
  const rows = [HEADERS.join(',')];
  for (const e of entries) {
    rows.push(HEADERS.map(h => escape(e[h])).join(','));
  }
  const csv = rows.join('\n');
  const date = new Date().toISOString().slice(0, 10);
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stochrsi_diary_${date}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
