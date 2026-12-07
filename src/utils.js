export function fmt(n) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  if (n >= 1000) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4);
  return n.toPrecision(4);
}

export function pct(a, b) {
  return (((b - a) / Math.abs(a)) * 100).toFixed(2) + '%';
}

export function tfLabel(tf) {
  return tf === 'D' ? '1D' : tf == 60 ? '1H' : tf == 240 ? '4H' : tf + 'M';
}
