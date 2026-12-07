import { fmt } from '../utils';

const TF_LABEL = {
  '1':'1m','3':'3m','5':'5m','15':'15m','30':'30m',
  '60':'1H','120':'2H','240':'4H','360':'6H','720':'12H',
  'D':'1D','W':'1W','M':'1M',
};

const CLASSIFICATION = {
  EXIT:       { label: 'Exit now',            borderColor: '#dc2626', badgeBg: '#fee2e2', badgeColor: '#b91c1c', icon: '✕' },
  MOVE_SL:    { label: 'Move SL to B/E',      borderColor: '#f59e0b', badgeBg: '#fef3c7', badgeColor: '#92400e', icon: '⇧' },
  TIGHTEN_SL: { label: 'Tighten SL',          borderColor: '#f59e0b', badgeBg: '#fef3c7', badgeColor: '#92400e', icon: '⇩' },
};

function ScorePill({ scoreAtEntry, currentScore }) {
  if (scoreAtEntry === null || currentScore === null) return null;
  const delta = scoreAtEntry - currentScore;
  return (
    <span className="tmon-score-pill">
      Score {scoreAtEntry} → {currentScore}
      {delta > 0 && <span style={{ color: '#dc2626', marginLeft: '3px' }}>▼{delta}</span>}
    </span>
  );
}

function MonitorCard({ result, onLogClose }) {
  const { classification, symbol, direction, reason, currentPrice, suggestedSL, scoreAtEntry, currentScore, progress, entry } = result;
  const cfg = CLASSIFICATION[classification];
  const isBuy = direction === 'BUY';
  const tf = TF_LABEL[entry.signalTimeframe] ?? entry.signalTimeframe + 'M';

  return (
    <div className="tmon-card" style={{ borderLeftColor: cfg.borderColor }}>
      <div className="tmon-card-top">
        {/* Symbol + direction */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <span className="tmon-symbol">{symbol.replace('USDT', '')}/USDT</span>
          <span style={{
            fontSize: '11px', padding: '1px 6px', borderRadius: '3px', fontWeight: 500,
            background: isBuy ? '#dcfce7' : '#fee2e2',
            color: isBuy ? '#15803d' : '#b91c1c',
          }}>
            {isBuy ? '▲ BUY' : '▼ SELL'}
          </span>
          <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>{tf}</span>
        </div>

        {/* Classification badge */}
        <span className="tmon-badge" style={{ background: cfg.badgeBg, color: cfg.badgeColor }}>
          {cfg.icon} {cfg.label}
        </span>
      </div>

      {/* Reason */}
      <div className="tmon-reason">{reason}</div>

      {/* Detail row */}
      <div className="tmon-detail-row">
        <span className="tmon-detail-item">
          Current price <strong>{fmt(currentPrice)}</strong>
        </span>
        {entry.entryPrice && (
          <span className="tmon-detail-item">
            Entry <strong>{fmt(entry.entryPrice)}</strong>
          </span>
        )}
        {entry.stopLoss && (
          <span className="tmon-detail-item">
            SL <strong>{fmt(entry.stopLoss)}</strong>
          </span>
        )}
        {progress !== null && (
          <span className="tmon-detail-item">
            TP1 progress <strong>{Math.max(0, Math.round(progress * 100))}%</strong>
          </span>
        )}
        <ScorePill scoreAtEntry={scoreAtEntry} currentScore={currentScore} />
      </div>

      {/* Suggested action detail */}
      {classification === 'MOVE_SL' && suggestedSL !== null && (
        <div className="tmon-suggestion">
          Move SL to breakeven: <strong>{fmt(suggestedSL)}</strong>
          <span style={{ color: 'var(--color-text-secondary)', marginLeft: '6px' }}>
            (your entry price)
          </span>
        </div>
      )}
      {classification === 'TIGHTEN_SL' && suggestedSL !== null && (
        <div className="tmon-suggestion">
          Suggested new SL: <strong>{fmt(suggestedSL)}</strong>
          {entry.stopLoss && (
            <span style={{ color: 'var(--color-text-secondary)', marginLeft: '6px' }}>
              (current: {fmt(entry.stopLoss)})
            </span>
          )}
        </div>
      )}

      {/* Action button for EXIT */}
      {classification === 'EXIT' && (
        <div style={{ marginTop: '10px' }}>
          <button className="tmon-log-close-btn" onClick={() => onLogClose(entry)}>
            Log close
          </button>
        </div>
      )}
    </div>
  );
}

export default function TradeMonitor({ results, onLogClose }) {
  if (!results || results.length === 0) return null;

  const exitCount = results.filter(r => r.classification === 'EXIT').length;
  const otherCount = results.length - exitCount;

  return (
    <div className="tmon-panel fadein">
      <div className="tmon-hdr">
        <span className="tmon-title">Trade monitor</span>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {exitCount > 0 && (
            <span className="tmon-count-badge tmon-count-exit">
              {exitCount} exit{exitCount !== 1 ? 's' : ''}
            </span>
          )}
          {otherCount > 0 && (
            <span className="tmon-count-badge tmon-count-warn">
              {otherCount} SL alert{otherCount !== 1 ? 's' : ''}
            </span>
          )}
          <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
            Updated each scan
          </span>
        </div>
      </div>

      <div className="tmon-cards">
        {/* EXIT cards first, then SL suggestions */}
        {[...results]
          .sort((a, b) => {
            const order = { EXIT: 0, MOVE_SL: 1, TIGHTEN_SL: 2 };
            return order[a.classification] - order[b.classification];
          })
          .map(r => (
            <MonitorCard key={r.entryId} result={r} onLogClose={onLogClose} />
          ))}
      </div>
    </div>
  );
}
