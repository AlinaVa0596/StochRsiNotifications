export default function ScanControls({ tf1, setTf1, tf2, setTf2, refRate, onRefRateChange, onScan, disabled }) {
  return (
    <div className="crow">
      <div className="cg">
        <label>Timeframe 1</label>
        <select value={tf1} onChange={e => setTf1(e.target.value)}>
          <option value="15">15 min</option>
          <option value="60">1 hour</option>
          <option value="240">4 hour</option>
          <option value="D">1 day</option>
        </select>
      </div>
      <div className="cg">
        <label>Timeframe 2</label>
        <select value={tf2} onChange={e => setTf2(e.target.value)}>
          <option value="15">15 min</option>
          <option value="60">1 hour</option>
          <option value="240">4 hour</option>
          <option value="D">1 day</option>
        </select>
      </div>
      <div className="cg">
        <label>Auto-refresh</label>
        <select value={refRate} onChange={e => onRefRateChange(e.target.value)}>
          <option value="0">Manual only</option>
          <option value="60">Every 1 min</option>
          <option value="300">Every 5 min</option>
          <option value="900">Every 15 min</option>
        </select>
      </div>
      <button className="scanbtn" onClick={onScan} disabled={disabled}>▶ Scan</button>
    </div>
  );
}
