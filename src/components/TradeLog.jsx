import { useState } from 'react';
import { OUTCOME, EXIT_REASON } from '../diary/schema';
import { fmt } from '../utils';

const TF_LABEL = { '1':'1m','3':'3m','5':'5m','15':'15m','30':'30m','60':'1H','120':'2H','240':'4H','360':'6H','720':'12H','D':'1D','W':'1W','M':'1M' };

function outcomeColor(o) {
  if (o === OUTCOME.WIN) return '#16a34a';
  if (o === OUTCOME.LOSS) return '#dc2626';
  if (o === OUTCOME.BREAKEVEN) return '#64748b';
  return '#f59e0b';
}

function formatR(r) {
  if (r === null || r === undefined) return '—';
  return `${r >= 0 ? '+' : ''}${r}R`;
}

function CloseTradeForm({ entry, onSave, onCancel }) {
  const [outcome, setOutcome] = useState(OUTCOME.WIN);
  const [exitPrice, setExitPrice] = useState('');
  const [exitReason, setExitReason] = useState('');

  const calcR = () => {
    const ep = parseFloat(exitPrice);
    const en = parseFloat(entry.entryPrice);
    const sl = parseFloat(entry.stopLoss);
    if (!ep || !en || !sl) return null;
    const r = entry.direction === 'BUY'
      ? (ep - en) / (en - sl)
      : (en - ep) / (sl - en);
    return parseFloat(r.toFixed(2));
  };

  const r = calcR();
  const canSave = outcome && exitPrice && exitReason;

  return (
    <div className="close-form">
      <div className="close-form-grid">
        <div className="def-field">
          <label className="def-label">Outcome</label>
          <select className="def-input" value={outcome} onChange={e => setOutcome(e.target.value)}>
            {[OUTCOME.WIN, OUTCOME.LOSS, OUTCOME.BREAKEVEN].map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div className="def-field">
          <label className="def-label">Exit price</label>
          <input className="def-input" type="number" step="any" value={exitPrice} onChange={e => setExitPrice(e.target.value)} />
        </div>
        <div className="def-field">
          <label className="def-label">Exit reason</label>
          <select className="def-input" value={exitReason} onChange={e => setExitReason(e.target.value)}>
            <option value="">— select —</option>
            {Object.values(EXIT_REASON).map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div className="def-field">
          <label className="def-label">Realised R</label>
          <div className="def-ro" style={{ color: r !== null ? (r >= 0 ? '#16a34a' : '#dc2626') : undefined }}>
            {r !== null ? formatR(r) : '—'}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
        <button
          className="def-btn-save"
          style={{ fontSize: '12px', padding: '5px 14px' }}
          disabled={!canSave}
          onClick={() => onSave({ outcome, exitPrice: parseFloat(exitPrice), exitReason, realisedR: r, closedAt: new Date().toISOString() })}
        >Save</button>
        <button className="def-btn-discard" style={{ fontSize: '12px', padding: '5px 10px' }} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

function TradeRow({ entry, onUpdate, onDelete, showToast }) {
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isOpen = !entry.closedAt;
  const isBuy = entry.direction === 'BUY';

  async function handleClose(updates) {
    await onUpdate(entry.entryId, updates);
    setClosing(false);
    showToast(`Trade closed — ${entry.symbol?.replace('USDT', '')} ${updates.outcome} ${formatR(updates.realisedR)}`);
  }

  async function handleDelete() {
    await onDelete(entry.entryId);
    showToast('Entry deleted');
  }

  return (
    <div className={`tlog-row${isOpen ? ' tlog-open' : ''}`}>
      <div className="tlog-row-summary" onClick={() => setExpanded(v => !v)}>
        <div className="tlog-col tlog-date">{new Date(entry.createdAt).toLocaleString()}</div>
        <div className="tlog-col" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontWeight: 600, fontSize: '13px' }}>{entry.symbol?.replace('USDT', '')}/USDT</span>
          <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '3px', fontWeight: 500,
            background: isBuy ? '#dcfce7' : '#fee2e2', color: isBuy ? '#15803d' : '#b91c1c' }}>
            {isBuy ? '▲ BUY' : '▼ SELL'}
          </span>
        </div>
        <div className="tlog-col tlog-tf">{TF_LABEL[entry.signalTimeframe] ?? entry.signalTimeframe}</div>
        <div className="tlog-col">
          {entry.dualTFConfirmed && (
            <span style={{ fontSize: '10px', padding: '1px 5px', borderRadius: '3px', background: '#ede9fe', color: '#6d28d9' }}>
              Dual TF
            </span>
          )}
        </div>
        <div className="tlog-col">
          <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '3px', fontWeight: 600,
            background: `${outcomeColor(entry.outcome)}18`, color: outcomeColor(entry.outcome) }}>
            {entry.outcome}
          </span>
        </div>
        <div className="tlog-col tlog-r" style={{ color: entry.realisedR !== null ? (entry.realisedR >= 0 ? '#16a34a' : '#dc2626') : '#f59e0b' }}>
          {formatR(entry.realisedR)}
        </div>
        <div className="tlog-col tlog-chevron">{expanded ? '▲' : '▼'}</div>
      </div>

      {expanded && (
        <div className="tlog-expanded">
          <div className="tlog-detail-grid">
            <div><span className="def-label">Signal time</span><div className="def-ro">{entry.signalTimestamp ? new Date(entry.signalTimestamp).toLocaleString() : '—'}</div></div>
            <div><span className="def-label">%K / %D</span><div className="def-ro">{entry.kAtSignal} / {entry.dAtSignal}</div></div>
            <div><span className="def-label">EMA 200</span><div className="def-ro">{entry.ema200Value ? fmt(entry.ema200Value) : '—'}</div></div>
            <div><span className="def-label">ATR</span><div className="def-ro">{entry.atrAtEntry ? fmt(entry.atrAtEntry) : '—'}</div></div>
            <div><span className="def-label">Entry price</span><div className="def-ro">{entry.entryPrice ? fmt(entry.entryPrice) : '—'}</div></div>
            <div><span className="def-label">Stop loss</span><div className="def-ro">{entry.stopLoss ? fmt(entry.stopLoss) : '—'}</div></div>
            <div><span className="def-label">TP1 / TP2</span><div className="def-ro">{entry.takeProfit1 ? fmt(entry.takeProfit1) : '—'} / {entry.takeProfit2 ? fmt(entry.takeProfit2) : '—'}</div></div>
            <div><span className="def-label">HTF context</span><div className="def-ro">{entry.htfContext ?? '—'}</div></div>
            <div><span className="def-label">Volume</span><div className="def-ro">{entry.relativeVolume ?? '—'}</div></div>
            <div><span className="def-label">Signal quality</span><div className="def-ro">{entry.signalQuality ? '★'.repeat(entry.signalQuality) : '—'}</div></div>
            {entry.setupNotes && <div style={{ gridColumn: '1/-1' }}><span className="def-label">Setup notes</span><div className="def-ro">{entry.setupNotes}</div></div>}
            {entry.lessonsLearned && <div style={{ gridColumn: '1/-1' }}><span className="def-label">Lessons</span><div className="def-ro">{entry.lessonsLearned}</div></div>}
            {entry.tags && <div><span className="def-label">Tags</span><div className="def-ro">{entry.tags}</div></div>}
            {entry.warningsActive?.length > 0 && <div><span className="def-label">Warnings</span><div className="def-ro">{entry.warningsActive.join(', ')}</div></div>}
          </div>

          {isOpen && !closing && (
            <button className="tlog-close-btn" onClick={() => setClosing(true)}>Close trade</button>
          )}
          {isOpen && closing && (
            <CloseTradeForm entry={entry} onSave={handleClose} onCancel={() => setClosing(false)} />
          )}

          {!confirmDelete ? (
            <button className="tlog-delete-btn" onClick={() => setConfirmDelete(true)}>Delete entry</button>
          ) : (
            <div className="tlog-confirm-delete">
              <span>Delete this entry? This cannot be undone.</span>
              <button className="def-btn-save" style={{ background: '#dc2626', fontSize: '12px', padding: '4px 12px' }} onClick={handleDelete}>Confirm delete</button>
              <button className="def-btn-discard" style={{ fontSize: '12px', padding: '4px 10px' }} onClick={() => setConfirmDelete(false)}>Cancel</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TradeLog({ entries, onUpdate, onDelete, onClear, onExportCSV, showToast }) {
  const [symFilter, setSymFilter] = useState('');
  const [dirFilter, setDirFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showDanger, setShowDanger] = useState(false);
  const [clearInput, setClearInput] = useState('');

  const filtered = entries.filter(e => {
    if (symFilter && !e.symbol?.toLowerCase().includes(symFilter.toLowerCase())) return false;
    if (dirFilter !== 'ALL' && e.direction !== dirFilter) return false;
    if (outcomeFilter.length && !outcomeFilter.includes(e.outcome)) return false;
    if (dateFrom && new Date(e.createdAt) < new Date(dateFrom)) return false;
    if (dateTo && new Date(e.createdAt) > new Date(dateTo + 'T23:59:59')) return false;
    return true;
  });

  const openCount = entries.filter(e => !e.closedAt).length;

  async function handleClearAll() {
    if (clearInput !== 'DELETE') return;
    await onClear();
    showToast('All diary data cleared.');
    setShowDanger(false);
    setClearInput('');
  }

  return (
    <div className="tlog-panel">
      <div className="tlog-hdr">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="tlog-title">Trade Log</span>
          <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{filtered.length} entries</span>
          {openCount > 0 && (
            <span style={{ fontSize: '11px', padding: '1px 7px', borderRadius: '10px', background: '#fef3c7', color: '#b45309', fontWeight: 600 }}>
              {openCount} open
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="tlog-action-btn" onClick={() => onExportCSV(filtered)}>Export CSV</button>
        </div>
      </div>

      <div className="tlog-filters">
        <input className="def-input" style={{ width: '140px' }} placeholder="Symbol…" value={symFilter} onChange={e => setSymFilter(e.target.value)} />
        <div style={{ display: 'flex', gap: '4px' }}>
          {['ALL','BUY','SELL'].map(d => (
            <button key={d} className={`tlog-filter-btn${dirFilter === d ? ' active' : ''}`} onClick={() => setDirFilter(d)}>{d}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {Object.values(OUTCOME).map(o => (
            <button
              key={o}
              className={`tlog-filter-btn${outcomeFilter.includes(o) ? ' active' : ''}`}
              onClick={() => setOutcomeFilter(prev => prev.includes(o) ? prev.filter(x => x !== o) : [...prev, o])}
            >{o}</button>
          ))}
        </div>
        <input type="date" className="def-input" style={{ width: '140px' }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
        <input type="date" className="def-input" style={{ width: '140px' }} value={dateTo} onChange={e => setDateTo(e.target.value)} />
      </div>

      {!entries.length ? (
        <div className="empty">No trades logged yet. Select an alert and click Log trade to get started.</div>
      ) : !filtered.length ? (
        <div className="empty">No entries match the current filters.</div>
      ) : (
        <div className="tlog-list">
          {[...filtered].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(e => (
            <TradeRow key={e.entryId} entry={e} onUpdate={onUpdate} onDelete={onDelete} showToast={showToast} />
          ))}
        </div>
      )}

      {/* Danger zone */}
      <div className="tlog-danger-zone">
        <button className="tlog-danger-toggle" onClick={() => setShowDanger(v => !v)}>
          {showDanger ? '▲' : '▼'} Danger zone
        </button>
        {showDanger && (
          <div className="tlog-danger-body">
            <p style={{ fontSize: '13px', color: '#b91c1c', marginBottom: '8px' }}>
              This will permanently delete all diary data. Type <strong>DELETE</strong> to confirm.
            </p>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input className="def-input" style={{ width: '120px' }} placeholder="DELETE" value={clearInput} onChange={e => setClearInput(e.target.value)} />
              <button
                className="def-btn-save"
                style={{ background: '#dc2626', opacity: clearInput === 'DELETE' ? 1 : 0.4, cursor: clearInput === 'DELETE' ? 'pointer' : 'not-allowed' }}
                onClick={handleClearAll}
              >Clear all data</button>
              <button className="def-btn-discard" onClick={() => { setShowDanger(false); setClearInput(''); }}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
