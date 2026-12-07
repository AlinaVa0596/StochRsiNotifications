export default function ParamsCard({
  rsiLen, setRsiLen, stochLen, setStochLen,
  kSmooth, setKSmooth, dSmooth, setDSmooth,
  loThr, setLoThr, hiThr, setHiThr,
}) {
  return (
    <div className="params-card">
      <div className="prow">
        <div className="pi">
          <label>RSI length</label>
          <input type="number" value={rsiLen} min="5" max="50"
            onChange={e => setRsiLen(parseInt(e.target.value) || 14)} />
        </div>
        <div className="pi">
          <label>Stoch length</label>
          <input type="number" value={stochLen} min="5" max="50"
            onChange={e => setStochLen(parseInt(e.target.value) || 14)} />
        </div>
        <div className="pi">
          <label>%K smooth</label>
          <input type="number" value={kSmooth} min="1" max="10"
            onChange={e => setKSmooth(parseInt(e.target.value) || 3)} />
        </div>
        <div className="pi">
          <label>%D smooth</label>
          <input type="number" value={dSmooth} min="1" max="10"
            onChange={e => setDSmooth(parseInt(e.target.value) || 3)} />
        </div>
      </div>
      <div className="trow">
        <label>Oversold &lt; <span>{loThr}</span></label>
        <input type="range" min="10" max="35" step="1" value={loThr}
          onChange={e => setLoThr(parseInt(e.target.value))} />
        <label style={{ marginLeft: '12px' }}>Overbought &gt; <span>{hiThr}</span></label>
        <input type="range" min="65" max="90" step="1" value={hiThr}
          onChange={e => setHiThr(parseInt(e.target.value))} />
      </div>
    </div>
  );
}
