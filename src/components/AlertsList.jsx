import { tfLabel } from '../utils';

function StrengthBadge({ strength }) {
  if (!strength) return null;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '3px',
      fontSize: '11px',
      fontWeight: 600,
      color: strength.color,
      background: strength.color + '1a',
      border: `1px solid ${strength.color}55`,
      borderRadius: '4px',
      padding: '1px 5px',
      letterSpacing: '0.01em',
    }}>
      {'█'.repeat(strength.bars)}{'░'.repeat(5 - strength.bars)} {strength.label}
    </span>
  );
}

function AlertItem({ alert, index, isSelected, levelData, onClick, onLogTrade }) {
  const isBuy = alert.signal.type === 'BUY';
  const typeClass = isBuy ? 'abuy' : 'asell';
  const dualClass = alert.dual ? (isBuy ? 'dual-buy' : 'dual-sell') : '';
  const canLog = isSelected && levelData;

  return (
    <div
      className={`alert-item ${typeClass} ${dualClass} ${isSelected ? 'selected' : ''}`}
      onClick={onClick}
    >
      {alert.dual
        ? <div className={`dual-bar ${isBuy ? 'dual-bar-buy' : 'dual-bar-sell'}`} />
        : <div style={{ width: '3px' }} />
      }
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <span className="asym">{alert.symbol.replace('USDT', '')}/USDT</span>
          {alert.dual && (
            <span className={`dual-pill ${isBuy ? 'dual-pill-buy' : 'dual-pill-sell'}`}>
              <i className="ti ti-bolt" style={{ fontSize: '11px' }} aria-hidden="true" />
              {' '}Dual TF
            </span>
          )}
          {alert.strength && <StrengthBadge strength={alert.strength} />}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
          <div className="atf">{tfLabel(alert.tf)}</div>
          <span className={`asig ${isBuy ? 'sbuy' : 'ssell'}`}>{isBuy ? '▲ BUY' : '▼ SELL'}</span>
          <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
            %K {alert.signal.k} · %D {alert.signal.d}
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {canLog && (
          <button
            className="log-trade-btn"
            onClick={e => { e.stopPropagation(); onLogTrade(alert, levelData); }}
          >
            <i className="ti ti-notebook" style={{ fontSize: '12px' }} aria-hidden="true" /> Log trade
          </button>
        )}
        <div className="atime">{alert.time}</div>
      </div>
    </div>
  );
}

export default function AlertsList({ alerts, selectedAlertIdx, levelData, onSelectAlert, onClear, onLogTrade }) {
  const duals = alerts.filter(a => a.dual);
  const singles = alerts.filter(a => !a.dual);

  return (
    <>
      <div className="ahdr">
        <span className="atitle">
          Alerts
          {alerts.length > 0 && (
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 400 }}>
              {' '}({alerts.length})
            </span>
          )}
        </span>
        <button className="clrbtn" onClick={onClear}>Clear all</button>
      </div>
      {alerts.length > 0 && (
        <div className="tap-hint">Tap an alert to view entry, SL and TP — all pre-scored Strong</div>
      )}
      <div>
        {!alerts.length ? (
          <div className="empty">
            Load tokens then run a scan.<br />Only strong oversold/overbought crossovers appear here.
          </div>
        ) : (
          <>
            {duals.length > 0 && (
              <>
                <div className="section-divider dual-sep">
                  <i className="ti ti-bolt" style={{ fontSize: '13px' }} aria-hidden="true" />
                  {' '}Dual TF · Strong ({duals.length})
                </div>
                {duals.map(a => {
                  const i = alerts.indexOf(a);
                  return (
                    <AlertItem
                      key={`${a.symbol}-${a.tf}-${i}`}
                      alert={a}
                      index={i}
                      isSelected={selectedAlertIdx === i}
                      levelData={selectedAlertIdx === i ? levelData : null}
                      onClick={() => onSelectAlert(i)}
                      onLogTrade={onLogTrade}
                    />
                  );
                })}
              </>
            )}
            {singles.length > 0 && (
              <>
                <div className="section-divider" style={{ marginTop: duals.length ? '12px' : '0' }}>
                  Single TF · Strong ({singles.length})
                </div>
                {singles.map(a => {
                  const i = alerts.indexOf(a);
                  return (
                    <AlertItem
                      key={`${a.symbol}-${a.tf}-${i}`}
                      alert={a}
                      index={i}
                      isSelected={selectedAlertIdx === i}
                      levelData={selectedAlertIdx === i ? levelData : null}
                      onClick={() => onSelectAlert(i)}
                      onLogTrade={onLogTrade}
                    />
                  );
                })}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
