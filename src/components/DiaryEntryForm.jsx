import { useState, useEffect } from 'react';
import { createEmptyEntry, OUTCOME, EXIT_REASON, ENTRY_TYPE, RELATIVE_VOLUME, HTF_CONTEXT } from '../diary/schema';
import { fmt } from '../utils';

function Field({ label, children }) {
  return (
    <div className="def-field">
      <label className="def-label">{label}</label>
      {children}
    </div>
  );
}

function ReadOnly({ label, value }) {
  return (
    <div className="def-field">
      <label className="def-label">{label}</label>
      <div className="def-ro">{value ?? '—'}</div>
    </div>
  );
}

function SectionHeader({ title, children }) {
  return (
    <div className="def-section-hdr">
      <span className="def-section-title">{title}</span>
      {children}
    </div>
  );
}

export default function DiaryEntryForm({ alert, levelData, rsiLen, stochLen, onSave, onDiscard }) {
  const [form, setForm] = useState(() => {
    const e = createEmptyEntry();
    const warnings = [];
    if (levelData) {
      if (!levelData.trendAligned) warnings.push('trend_not_aligned');
      if (levelData.tooRisky) warnings.push('too_risky');
      if (levelData.emaDiff < 1) warnings.push('near_ema200');
    }
    return {
      ...e,
      symbol: alert.symbol,
      signalTimeframe: alert.tf,
      signalTimestamp: new Date().toISOString(),
      direction: alert.signal.type,
      kAtSignal: alert.signal.k,
      dAtSignal: alert.signal.d,
      dualTFConfirmed: alert.dual,
      rsiLength: rsiLen,
      stochLength: stochLen,
      warningsActive: warnings,
      ema200Value: levelData?.ema200Value ?? null,
      atrAtEntry: levelData?.atr ?? null,
      entryPriceSuggestion: levelData?.entry ?? null,
      slSuggestion: levelData?.sl ?? null,
      tp1Suggestion: levelData?.tp1 ?? null,
      tp2Suggestion: levelData?.tp2 ?? null,
      entryPrice: levelData?.entry ?? null,
      stopLoss: levelData?.sl ?? null,
      takeProfit1: levelData?.tp1 ?? null,
      takeProfit2: levelData?.tp2 ?? null,
    };
  });

  const [showOutcome, setShowOutcome] = useState(false);
  const [dirty, setDirty] = useState(false);

  function set(field, value) {
    setForm(f => ({ ...f, [field]: value }));
    setDirty(true);
  }

  // Auto-calc slDistanceATRMultiple
  useEffect(() => {
    const ep = parseFloat(form.entryPrice);
    const sl = parseFloat(form.stopLoss);
    const atr = parseFloat(form.atrAtEntry);
    if (ep && sl && atr) {
      set('slDistanceATRMultiple', parseFloat((Math.abs(ep - sl) / atr).toFixed(2)));
    }
  }, [form.entryPrice, form.stopLoss]);

  // Auto-calc realisedR
  const calcR = () => {
    const ep = parseFloat(form.exitPrice);
    const entry = parseFloat(form.entryPrice);
    const sl = parseFloat(form.stopLoss);
    if (!ep || !entry || !sl) return null;
    const r = form.direction === 'BUY'
      ? (ep - entry) / (entry - sl)
      : (entry - ep) / (sl - entry);
    return parseFloat(r.toFixed(2));
  };

  function handleSave() {
    const entry = {
      ...form,
      entryId: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      realisedR: showOutcome ? calcR() : null,
      outcome: showOutcome ? form.outcome : OUTCOME.OPEN,
    };
    onSave(entry);
  }

  function handleDiscard() {
    if (dirty && !confirm('Discard this entry?')) return;
    onDiscard();
  }

  const isBuy = form.direction === 'BUY';
  const sigBg = isBuy ? '#dcfce7' : '#fee2e2';
  const sigColor = isBuy ? '#15803d' : '#b91c1c';

  return (
    <div className="def-panel fadein">
      <div className="lp-hdr">
        <span className="lp-sym">
          {alert.symbol.replace('USDT', '')}/USDT
          <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 400 }}> Log trade</span>
        </span>
        <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '3px', fontWeight: 500, background: sigBg, color: sigColor }}>
          {isBuy ? '▲ BUY' : '▼ SELL'}
        </span>
      </div>

      {/* 1. Signal context */}
      <div className="def-section">
        <SectionHeader title="Signal context" />
        <div className="def-grid">
          <ReadOnly label="Symbol" value={`${alert.symbol.replace('USDT', '')}/USDT`} />
          <ReadOnly label="Timeframe" value={form.signalTimeframe + 'M'} />
          <ReadOnly label="Direction" value={form.direction} />
          <ReadOnly label="%K at signal" value={form.kAtSignal} />
          <ReadOnly label="%D at signal" value={form.dAtSignal} />
          <ReadOnly label="Dual TF" value={form.dualTFConfirmed ? 'Yes' : 'No'} />
          <ReadOnly label="RSI length" value={form.rsiLength} />
          <ReadOnly label="Stoch length" value={form.stochLength} />
          <ReadOnly label="EMA 200" value={form.ema200Value ? fmt(form.ema200Value) : null} />
          <ReadOnly label="ATR at entry" value={form.atrAtEntry ? fmt(form.atrAtEntry) : null} />
          <ReadOnly label="Entry suggestion" value={form.entryPriceSuggestion ? fmt(form.entryPriceSuggestion) : null} />
          <ReadOnly label="SL suggestion" value={form.slSuggestion ? fmt(form.slSuggestion) : null} />
        </div>
        {form.warningsActive.length > 0 && (
          <div className="def-ro" style={{ marginTop: '6px', fontSize: '11px', color: '#92400e' }}>
            Warnings: {form.warningsActive.join(', ')}
          </div>
        )}
      </div>

      {/* 2. Market structure */}
      <div className="def-section">
        <SectionHeader title="Market structure" />
        <div className="def-grid">
          <Field label="HTF context">
            <select className="def-input" value={form.htfContext ?? ''} onChange={e => set('htfContext', e.target.value || null)}>
              <option value="">— select —</option>
              {Object.values(HTF_CONTEXT).map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </Field>
          <Field label="Relative volume">
            <select className="def-input" value={form.relativeVolume ?? ''} onChange={e => set('relativeVolume', e.target.value || null)}>
              <option value="">— select —</option>
              {Object.values(RELATIVE_VOLUME).map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </Field>
          <Field label="Near key level">
            <input type="checkbox" checked={form.nearKeyLevel} onChange={e => set('nearKeyLevel', e.target.checked)} />
          </Field>
        </div>
        <Field label="Price action notes">
          <textarea className="def-input def-textarea" value={form.priceAction} onChange={e => set('priceAction', e.target.value)} rows={2} />
        </Field>
      </div>

      {/* 3. Trade parameters */}
      <div className="def-section">
        <SectionHeader title="Trade parameters" />
        <div className="def-grid">
          <Field label="Entry type">
            <select className="def-input" value={form.entryType ?? ''} onChange={e => set('entryType', e.target.value || null)}>
              <option value="">— select —</option>
              {Object.values(ENTRY_TYPE).map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </Field>
          <Field label="Entry price">
            <input className="def-input" type="number" step="any" value={form.entryPrice ?? ''} onChange={e => set('entryPrice', e.target.value ? parseFloat(e.target.value) : null)} />
          </Field>
          <Field label="Stop loss">
            <input className="def-input" type="number" step="any" value={form.stopLoss ?? ''} onChange={e => set('stopLoss', e.target.value ? parseFloat(e.target.value) : null)} />
          </Field>
          <Field label="TP1">
            <input className="def-input" type="number" step="any" value={form.takeProfit1 ?? ''} onChange={e => set('takeProfit1', e.target.value ? parseFloat(e.target.value) : null)} />
          </Field>
          <Field label="TP2">
            <input className="def-input" type="number" step="any" value={form.takeProfit2 ?? ''} onChange={e => set('takeProfit2', e.target.value ? parseFloat(e.target.value) : null)} />
          </Field>
          <Field label="Position size (USDT)">
            <input className="def-input" type="number" step="any" value={form.positionSizeUSDT ?? ''} onChange={e => set('positionSizeUSDT', e.target.value ? parseFloat(e.target.value) : null)} />
          </Field>
          <Field label="Leverage (×)">
            <input className="def-input" type="number" step="1" min="1" value={form.leverageX ?? ''} onChange={e => set('leverageX', e.target.value ? parseFloat(e.target.value) : null)} />
          </Field>
          <ReadOnly label="SL / ATR multiple" value={form.slDistanceATRMultiple ? `${form.slDistanceATRMultiple}×` : null} />
        </div>
      </div>

      {/* 4. Outcome (optional) */}
      <div className="def-section">
        <SectionHeader title="Outcome">
          <button className="def-toggle-btn" onClick={() => setShowOutcome(v => !v)}>
            {showOutcome ? 'Hide' : 'Mark outcome'}
          </button>
        </SectionHeader>
        {showOutcome && (
          <div className="def-grid">
            <Field label="Outcome">
              <select className="def-input" value={form.outcome} onChange={e => set('outcome', e.target.value)}>
                {[OUTCOME.WIN, OUTCOME.LOSS, OUTCOME.BREAKEVEN].map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </Field>
            <Field label="Exit price">
              <input className="def-input" type="number" step="any" value={form.exitPrice ?? ''} onChange={e => set('exitPrice', e.target.value ? parseFloat(e.target.value) : null)} />
            </Field>
            <Field label="Exit reason">
              <select className="def-input" value={form.exitReason ?? ''} onChange={e => set('exitReason', e.target.value || null)}>
                <option value="">— select —</option>
                {Object.values(EXIT_REASON).map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </Field>
            <ReadOnly label="Realised R" value={calcR() !== null ? `${calcR() >= 0 ? '+' : ''}${calcR()}R` : null} />
          </div>
        )}
      </div>

      {/* 5. Quality & notes */}
      <div className="def-section">
        <SectionHeader title="Quality & notes" />
        <Field label="Signal quality (1–5)">
          <div style={{ display: 'flex', gap: '6px' }}>
            {[1,2,3,4,5].map(n => (
              <button
                key={n}
                className={`def-star${form.signalQuality >= n ? ' active' : ''}`}
                onClick={() => set('signalQuality', n)}
              >★</button>
            ))}
          </div>
        </Field>
        <Field label="Setup notes">
          <textarea className="def-input def-textarea" value={form.setupNotes} onChange={e => set('setupNotes', e.target.value)} rows={2} />
        </Field>
        <Field label="Lessons learned">
          <textarea className="def-input def-textarea" value={form.lessonsLearned} onChange={e => set('lessonsLearned', e.target.value)} rows={2} />
        </Field>
        <Field label="Tags (comma-separated)">
          <input className="def-input" type="text" value={form.tags} onChange={e => set('tags', e.target.value)} placeholder="e.g. breakout, trending" />
        </Field>
      </div>

      <div className="def-actions">
        <button className="def-btn-save" onClick={handleSave}>Save entry</button>
        <button className="def-btn-discard" onClick={handleDiscard}>Discard</button>
      </div>
    </div>
  );
}
