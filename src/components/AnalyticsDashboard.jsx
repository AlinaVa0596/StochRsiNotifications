import { useState, useMemo } from 'react';
import { OUTCOME } from '../diary/schema';

function calcStats(entries) {
  if (!entries.length) return null;
  const wins = entries.filter(e => e.outcome === OUTCOME.WIN);
  const losses = entries.filter(e => e.outcome === OUTCOME.LOSS);
  const n = entries.length;
  const winRate = wins.length / n;
  const avgWin = wins.length ? wins.reduce((s, e) => s + e.realisedR, 0) / wins.length : 0;
  const avgLoss = losses.length ? losses.reduce((s, e) => s + e.realisedR, 0) / losses.length : 0;
  const avgR = entries.reduce((s, e) => s + e.realisedR, 0) / n;
  const totalR = entries.reduce((s, e) => s + e.realisedR, 0);
  const maxWin = Math.max(...entries.map(e => e.realisedR));
  const maxLoss = Math.min(...entries.map(e => e.realisedR));
  const expectancy = winRate * avgWin + (1 - winRate) * avgLoss;
  return { n, winRate, avgR, totalR, maxWin, maxLoss, expectancy };
}

function KpiCard({ label, value, color }) {
  return (
    <div className="analytics-kpi">
      <div className="analytics-kpi-label">{label}</div>
      <div className="analytics-kpi-value" style={color ? { color } : {}}>{value}</div>
    </div>
  );
}

function GroupTable({ title, groups }) {
  return (
    <div className="analytics-table-wrap">
      <div className="analytics-table-title">{title}</div>
      <table className="analytics-table">
        <thead><tr><th>Group</th><th>n</th><th>Win rate</th><th>Avg R</th></tr></thead>
        <tbody>
          {groups.map(g => {
            const s = calcStats(g.entries);
            return (
              <tr key={g.label}>
                <td>{g.label}</td>
                <td>{g.entries.length}</td>
                {g.entries.length < 5
                  ? <td colSpan={2} style={{ color: 'var(--color-text-secondary)', fontSize: '11px' }}>n &lt; 5</td>
                  : <>
                      <td>{s ? `${(s.winRate * 100).toFixed(0)}%` : '—'}</td>
                      <td style={{ color: s?.avgR >= 0 ? '#16a34a' : '#dc2626' }}>{s ? `${s.avgR >= 0 ? '+' : ''}${s.avgR.toFixed(2)}R` : '—'}</td>
                    </>
                }
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RChart({ entries }) {
  if (!entries.length) return null;
  const maxAbs = Math.max(...entries.map(e => Math.abs(e.realisedR)), 1);
  const barH = 60;
  const barW = 18;
  const gap = 4;
  const totalW = entries.length * (barW + gap);
  const mid = barH;

  const color = e => e.outcome === OUTCOME.WIN ? '#16a34a' : e.outcome === OUTCOME.LOSS ? '#dc2626' : '#94a3b8';

  return (
    <div className="analytics-chart-wrap">
      <div className="analytics-table-title">Realised R per trade</div>
      <svg width={totalW} height={barH * 2 + 10} style={{ overflowX: 'auto', display: 'block' }}>
        <line x1={0} y1={mid} x2={totalW} y2={mid} stroke="#e2e8f0" strokeWidth={1} />
        {entries.map((e, i) => {
          const h = Math.max(2, Math.abs(e.realisedR) / maxAbs * barH);
          const x = i * (barW + gap);
          const y = e.realisedR >= 0 ? mid - h : mid;
          return (
            <g key={e.entryId}>
              <rect x={x} y={y} width={barW} height={h} fill={color(e)} rx={2}>
                <title>{e.symbol?.replace('USDT', '')} {e.realisedR >= 0 ? '+' : ''}{e.realisedR}R</title>
              </rect>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function AnalyticsDashboard({ entries }) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const closed = useMemo(() => entries.filter(e => {
    if (!e.closedAt) return false;
    if (dateFrom && new Date(e.closedAt) < new Date(dateFrom)) return false;
    if (dateTo && new Date(e.closedAt) > new Date(dateTo + 'T23:59:59')) return false;
    return true;
  }), [entries, dateFrom, dateTo]);

  const stats = useMemo(() => calcStats(closed), [closed]);

  const groups = useMemo(() => [
    {
      title: 'By EMA trend',
      groups: ['BULLISH','BEARISH','AMBIGUOUS'].map(t => ({ label: t, entries: closed.filter(e => e.emaTrend === t || (t === 'BULLISH' && e.ema200Value && e.entryPrice && e.entryPrice > e.ema200Value)) })),
    },
    {
      title: 'By Dual TF',
      groups: [{ label: 'Yes', entries: closed.filter(e => e.dualTFConfirmed) }, { label: 'No', entries: closed.filter(e => !e.dualTFConfirmed) }],
    },
    {
      title: 'By warnings',
      groups: [{ label: 'No warnings', entries: closed.filter(e => !e.warningsActive?.length) }, { label: 'Has warnings', entries: closed.filter(e => e.warningsActive?.length > 0) }],
    },
    {
      title: 'By signal quality',
      groups: [{ label: '1–3 stars', entries: closed.filter(e => e.signalQuality && e.signalQuality <= 3) }, { label: '4–5 stars', entries: closed.filter(e => e.signalQuality && e.signalQuality >= 4) }],
    },
  ], [closed]);

  const fmt2 = n => n !== null && n !== undefined ? (n >= 0 ? `+${n.toFixed(2)}` : n.toFixed(2)) : '—';

  return (
    <div className="analytics-panel">
      <div className="tlog-hdr" style={{ marginBottom: '12px' }}>
        <span className="tlog-title">Analytics</span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <label className="def-label">From</label>
          <input type="date" className="def-input" style={{ width: '140px' }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
          <label className="def-label">To</label>
          <input type="date" className="def-input" style={{ width: '140px' }} value={dateTo} onChange={e => setDateTo(e.target.value)} />
        </div>
      </div>

      {!closed.length ? (
        <div className="empty">No closed trades yet. Close a trade in the Trade Log to see analytics.</div>
      ) : (
        <>
          <div className="analytics-kpi-grid">
            <KpiCard label="Closed trades" value={stats.n} />
            <KpiCard label="Win rate" value={stats.n < 5 ? 'n < 5' : `${(stats.winRate * 100).toFixed(0)}%`} color={stats.winRate >= 0.5 ? '#16a34a' : '#dc2626'} />
            <KpiCard label="Avg R" value={stats.n < 5 ? 'n < 5' : `${fmt2(stats.avgR)}R`} color={stats.avgR >= 0 ? '#16a34a' : '#dc2626'} />
            <KpiCard label="Total R" value={`${fmt2(stats.totalR)}R`} color={stats.totalR >= 0 ? '#16a34a' : '#dc2626'} />
            <KpiCard label="Largest win" value={`+${stats.maxWin.toFixed(2)}R`} color="#16a34a" />
            <KpiCard label="Largest loss" value={`${stats.maxLoss.toFixed(2)}R`} color="#dc2626" />
            <KpiCard label="Expectancy" value={stats.n < 5 ? 'n < 5' : `${fmt2(stats.expectancy)}R`} />
          </div>

          <RChart entries={[...closed].sort((a, b) => new Date(a.closedAt) - new Date(b.closedAt))} />

          <div className="analytics-tables">
            {groups.map(g => <GroupTable key={g.title} title={g.title} groups={g.groups} />)}
          </div>
        </>
      )}
    </div>
  );
}
