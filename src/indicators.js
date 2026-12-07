export function calcRSI(closes, p) {
  let g = 0, l = 0;
  for (let i = 1; i <= p; i++) {
    const d = closes[i] - closes[i - 1];
    d > 0 ? (g += d) : (l -= d);
  }
  let ag = g / p, al = l / p;
  const out = new Array(p).fill(null);
  out.push(al === 0 ? 100 : 100 - 100 / (1 + ag / al));
  for (let i = p + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1], gv = d > 0 ? d : 0, lv = d < 0 ? -d : 0;
    ag = (ag * (p - 1) + gv) / p;
    al = (al * (p - 1) + lv) / p;
    out.push(al === 0 ? 100 : 100 - 100 / (1 + ag / al));
  }
  return out;
}

function sma(arr, p) {
  return arr.map((_, i) => {
    if (i < p - 1) return null;
    const sl = arr.slice(i - p + 1, i + 1).filter(v => v !== null);
    return sl.length === p ? sl.reduce((a, b) => a + b, 0) / p : null;
  });
}

export function calcStochRSI(closes, rL, sL, kS, dS) {
  const rv = calcRSI(closes, rL);
  const raw = rv.map((_, i) => {
    if (i < sL - 1) return null;
    const w = rv.slice(i - sL + 1, i + 1).filter(v => v !== null);
    if (w.length < sL) return null;
    const lo = Math.min(...w), hi = Math.max(...w);
    return hi === lo ? 0 : ((rv[i] - lo) / (hi - lo)) * 100;
  });
  return { k: sma(raw, kS), d: sma(sma(raw, kS), dS) };
}

export function calcATR(candles, p) {
  const tr = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], pc = candles[i - 1].c;
    tr.push(Math.max(c.h - c.l, Math.abs(c.h - pc), Math.abs(c.l - pc)));
  }
  if (tr.length < p) return null;
  let atr = tr.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < tr.length; i++) atr = (atr * (p - 1) + tr[i]) / p;
  return atr;
}

export function calcEMA(closes, p) {
  const k = 2 / (p + 1);
  let ema = closes.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < closes.length; i++) ema = closes[i] * k + ema * (1 - k);
  return ema;
}

// Average Directional Index — measures trend strength (0-100), independent of direction.
// Uses Wilder's smoothing, same approach as calcATR/calcRSI.
// Returns null if there isn't enough data to produce a converged value (needs n >= p*2).
export function calcADX(candles, p = 14) {
  const n = candles.length;
  if (n < p * 2) return null;

  const plusDM = [], minusDM = [], tr = [];
  for (let i = 1; i < n; i++) {
    const upMove = candles[i].h - candles[i - 1].h;
    const downMove = candles[i - 1].l - candles[i].l;
    plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0);
    tr.push(Math.max(
      candles[i].h - candles[i].l,
      Math.abs(candles[i].h - candles[i - 1].c),
      Math.abs(candles[i].l - candles[i - 1].c)
    ));
  }

  let smPlusDM = plusDM.slice(0, p).reduce((a, b) => a + b, 0);
  let smMinusDM = minusDM.slice(0, p).reduce((a, b) => a + b, 0);
  let smTR = tr.slice(0, p).reduce((a, b) => a + b, 0);

  const dx = [];
  for (let i = p; i < tr.length; i++) {
    smPlusDM = smPlusDM - smPlusDM / p + plusDM[i];
    smMinusDM = smMinusDM - smMinusDM / p + minusDM[i];
    smTR = smTR - smTR / p + tr[i];

    const plusDI = smTR === 0 ? 0 : 100 * (smPlusDM / smTR);
    const minusDI = smTR === 0 ? 0 : 100 * (smMinusDM / smTR);
    const sum = plusDI + minusDI;
    dx.push(sum === 0 ? 0 : 100 * Math.abs(plusDI - minusDI) / sum);
  }

  if (dx.length < p) return null;

  // First ADX value = simple average of first p DX values, then Wilder-smoothed
  let adx = dx.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < dx.length; i++) adx = (adx * (p - 1) + dx[i]) / p;
  return adx;
}

export function detectSig(k, d, lo, hi) {
  const n = k.length, p1 = n - 2, cur = n - 1;
  if ([k[p1], k[cur], d[p1], d[cur]].some(v => v === null)) return null;
  const ck = parseFloat(k[cur].toFixed(2)), cd = parseFloat(d[cur].toFixed(2));
  const pk = parseFloat(k[p1].toFixed(2)), pd = parseFloat(d[p1].toFixed(2));
  if (pk <= pd && ck > cd && ck < lo) return { type: 'BUY', k: ck, d: cd };
  if (pk >= pd && ck < cd && ck > hi) return { type: 'SELL', k: ck, d: cd };
  return null;
}
