export default function StatsRow({ stats }) {
  return (
    <div className="stats">
      <div className="stat">
        <div className="stlbl">Scanned</div>
        <div className="stval">{stats?.scanned ?? '—'}</div>
      </div>
      <div className="stat">
        <div className="stlbl">Buy signals</div>
        <div className="stval buy">{stats?.buys ?? '—'}</div>
      </div>
      <div className="stat">
        <div className="stlbl">Sell signals</div>
        <div className="stval sell">{stats?.sells ?? '—'}</div>
      </div>
      <div className="stat">
        <div className="stlbl">Dual TF</div>
        <div className="stval">{stats?.duals ?? '—'}</div>
      </div>
    </div>
  );
}
