import { useState } from 'react';
import { fmt, pct, tfLabel } from '../utils';

function StrengthBar({ strength }) {
  const { bars, label, color, factors } = strength;
  const [open, setOpen] = useState(false);

  const statusIcon = s => s === 'positive' ? '✓' : s === 'negative' ? '✗' : '~';
  const statusColor = s => s === 'positive' ? '#16a34a' : s === 'negative' ? '#dc2626' : '#94a3b8';

  return (
    <div className="strength-wrap">
      <div className="strength-row">
        <span className="strength-label">Signal strength</span>
        <div className="strength-bars">
          {[1,2,3,4,5].map(i => (
            <span key={i} className="strength-bar" style={{ background: i <= bars ? color : 'var(--color-border-tertiary)' }} />
          ))}
        </div>
        <span className="strength-text" style={{ color }}>{label}</span>
        <button className="strength-toggle" onClick={() => setOpen(v => !v)}>
          {open ? 'Hide' : 'Why?'}
        </button>
      </div>
      {open && (
        <div className="strength-factors">
          {factors.map(f => (
            <div key={f.label} className="strength-factor">
              <span style={{ color: statusColor(f.status), fontWeight: 700, minWidth: '14px' }}>{statusIcon(f.status)}</span>
              <span className="strength-factor-label">{f.label}</span>
              <span className="strength-factor-note">{f.note}</span>
              {f.delta !== 0 && (
                <span style={{ marginLeft: 'auto', fontSize: '11px', fontWeight: 700, color: f.delta > 0 ? '#16a34a' : '#dc2626' }}>
                  {f.delta > 0 ? `+${f.delta}` : f.delta}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function LevelsPanel({ loading, error, data }) {
  if (!loading && !error && !data) return null;

  if (loading) {
    return (
      <div className="levels-panel" style={{ marginBottom: '1.25rem' }}>
        <div className="lp-loading">
          Calculating levels{data ? ` for ${data.alert.symbol.replace('USDT', '')}/USDT` : ''}…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="levels-panel" style={{ marginBottom: '1.25rem' }}>
        <div className="lp-loading" style={{ color: 'var(--color-text-danger)' }}>
          Failed: {error}
        </div>
      </div>
    );
  }

  const {
    alert, entry, sl, tp1, tp2, slDist, atr, slRatio, tooRisky,
    emaTrend, emaStatus, emaClass, dotCls, trendAligned, emaDiff, trueDir,
    strength,
  } = data;

  const isBuy = trueDir === 'BUY';
  const sigBg = isBuy ? '#dcfce7' : '#fee2e2';
  const sigColor = isBuy ? '#15803d' : '#b91c1c';

  return (
    <div className="levels-panel fadein" style={{ marginBottom: '1.25rem' }}>
      <div className="lp-hdr">
        <span className="lp-sym">
          {alert.symbol.replace('USDT', '')}/USDT{' '}
          <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 400 }}>
            {tfLabel(alert.tf)}
          </span>
        </span>
        <div className="lp-badges">
          {alert.dual && (
            <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '3px', fontWeight: 500, background: sigBg, color: sigColor }}>
              <i className="ti ti-bolt" style={{ fontSize: '12px' }} aria-hidden="true" /> Dual TF
            </span>
          )}
          <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '3px', fontWeight: 500, background: sigBg, color: sigColor }}>
            {isBuy ? '▲ BUY' : '▼ SELL'}
          </span>
          <span className={`ema-ok ${emaClass}`}>
            <span className={`dot ${dotCls}`} style={{ marginRight: '4px' }} />
            {emaTrend}
          </span>
        </div>
      </div>

      {!trendAligned && (
        <div className="warn-box">
          <i className="ti ti-alert-triangle" style={{ fontSize: '14px', verticalAlign: '-2px', marginRight: '6px' }} aria-hidden="true" />
          Trend not aligned: {isBuy
            ? 'buy signal but price is below EMA 200'
            : 'sell signal but price is above EMA 200'
          }. Consider skipping or reducing size.
        </div>
      )}
      {tooRisky && (
        <div className="warn-box" style={{ marginTop: '6px' }}>
          <i className="ti ti-alert-triangle" style={{ fontSize: '14px', verticalAlign: '-2px', marginRight: '6px' }} aria-hidden="true" />
          SL is {slRatio.toFixed(1)}× ATR from entry (max 2.5×) — low-confidence setup.
        </div>
      )}
      {emaDiff < 1 && (
        <div className="warn-box" style={{ marginTop: '6px' }}>
          <i className="ti ti-alert-triangle" style={{ fontSize: '14px', verticalAlign: '-2px', marginRight: '6px' }} aria-hidden="true" />
          {emaStatus}
        </div>
      )}

      {strength && <StrengthBar strength={strength} />}

      <div className="levels-grid" style={{ marginTop: '12px' }}>
        <div className="lcard">
          <div className="lcard-lbl">
            <i className="ti ti-arrow-right" style={{ fontSize: '14px' }} aria-hidden="true" />
            Entry price
          </div>
          <div className="lcard-val">{fmt(entry)}</div>
          <div className="lcard-sub">Open of current candle (after crossover candle closed)</div>
        </div>
        <div className="lcard sl">
          <div className="lcard-lbl">
            <i className="ti ti-shield" style={{ fontSize: '14px' }} aria-hidden="true" />
            Stop-loss
          </div>
          <div className="lcard-val">{fmt(sl)}</div>
          <div className="lcard-sub">
            {isBuy ? 'Swing low' : 'Swing high'} (10 bars) ± 0.5× ATR · {pct(entry, sl)} from entry
          </div>
        </div>
        <div className="lcard tp1">
          <div className="lcard-lbl">
            <i className="ti ti-target" style={{ fontSize: '14px' }} aria-hidden="true" />
            TP1 — close 50%
          </div>
          <div className="lcard-val">{fmt(tp1)}</div>
          <div className="lcard-sub">2× risk · move SL to breakeven at TP1 · {pct(entry, tp1)} from entry</div>
        </div>
        <div className="lcard tp2">
          <div className="lcard-lbl">
            <i className="ti ti-target" style={{ fontSize: '14px' }} aria-hidden="true" />
            TP2 — close 50%
          </div>
          <div className="lcard-val">{fmt(tp2)}</div>
          <div className="lcard-sub">3× risk · let remaining run · {pct(entry, tp2)} from entry</div>
        </div>
      </div>

      <div className="rr-row">
        <div className="rr-card">
          <div className="rr-lbl">Risk (SL dist)</div>
          <div className="rr-val">{fmt(slDist)}</div>
        </div>
        <div className="rr-card">
          <div className="rr-lbl">ATR (14)</div>
          <div className="rr-val">{fmt(atr)}</div>
        </div>
        <div className="rr-card">
          <div className="rr-lbl">SL / ATR ratio</div>
          <div className="rr-val" style={{ color: tooRisky ? '#dc2626' : 'var(--color-text-primary)' }}>
            {slRatio.toFixed(2)}×
          </div>
        </div>
      </div>
    </div>
  );
}
