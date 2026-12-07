const TOKENTS_TO_IGNORE = ['USDC', 'USD1', 'USDE'];

export async function loadToks() {
  const r = await fetch('https://api.bybit.com/v5/market/instruments-info?category=linear&status=Trading&limit=1000');
  const j = await r.json();
  if (j.retCode !== 0) throw new Error(j.retMsg);
  return j.result.list
    .filter(i => !TOKENTS_TO_IGNORE.includes(i.baseCoin) && i.symbolType !== 'stock' && i.symbol.endsWith('USDT'))
    .map(i => i.symbol)
    .sort();
}

export async function fetchKlines(sym, interval, limit = 300) {
  const r = await fetch(
    `https://api.bybit.com/v5/market/kline?category=linear&symbol=${sym}&interval=${interval}&limit=${limit}`
  );
  const j = await r.json();
  if (j.retCode !== 0) throw new Error(j.retMsg);
  return j.result.list.reverse().map(k => ({
    o: parseFloat(k[1]),
    h: parseFloat(k[2]),
    l: parseFloat(k[3]),
    c: parseFloat(k[4]),
    v: parseFloat(k[5]),
  }));
}

// Returns bid/ask imbalance: (bidSize - askSize) / (bidSize + askSize), range -1 to +1
export async function fetchOrderbookImbalance(sym) {
  const r = await fetch(`https://api.bybit.com/v5/market/orderbook?category=linear&symbol=${sym}&limit=25`);
  const j = await r.json();
  if (j.retCode !== 0) throw new Error(j.retMsg);
  const bidSize = j.result.b.reduce((s, [, sz]) => s + parseFloat(sz), 0);
  const askSize = j.result.a.reduce((s, [, sz]) => s + parseFloat(sz), 0);
  const total = bidSize + askSize;
  return total === 0 ? 0 : (bidSize - askSize) / total;
}

// Returns OI % change over last ~1 hour (12 × 5min intervals)
export async function fetchOIChange(sym) {
  const r = await fetch(
    `https://api.bybit.com/v5/market/open-interest?category=linear&symbol=${sym}&intervalTime=5min&limit=12`
  );
  const j = await r.json();
  if (j.retCode !== 0) throw new Error(j.retMsg);
  const list = j.result.list;
  if (!list || list.length < 2) return 0;
  const latest = parseFloat(list[0].openInterest);
  const oldest = parseFloat(list[list.length - 1].openInterest);
  return oldest === 0 ? 0 : (latest - oldest) / oldest;
}

// Returns current funding rate (e.g. 0.0001 = 0.01%)
export async function fetchFundingRate(sym) {
  const r = await fetch(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${sym}`);
  const j = await r.json();
  if (j.retCode !== 0) throw new Error(j.retMsg);
  return parseFloat(j.result.list[0].fundingRate);
}
