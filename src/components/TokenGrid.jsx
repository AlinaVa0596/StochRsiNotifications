export default function TokenGrid({
  allToks, filteredToks, selToks, tokSearch,
  setTokSearch, toggleTok, selAll, selNone, selTop50,
}) {
  return (
    <>
      <div className="srow">
        <span className="slbl">
          Tokens (<span>{selToks.size}</span>/<span>{allToks.length}</span>)
        </span>
        <input
          type="text"
          placeholder="Filter tokens…"
          value={tokSearch}
          onChange={e => setTokSearch(e.target.value)}
        />
        <div className="sbtns">
          <button className="sbtn" onClick={selAll}>All</button>
          <button className="sbtn" onClick={selNone}>None</button>
          <button className="sbtn" onClick={selTop50}>Top 50</button>
        </div>
      </div>
      <div className="tgrid">
        {!allToks.length ? (
          <div className="loading-tok">Loading pairs from Bybit…</div>
        ) : !filteredToks.length ? (
          <div className="loading-tok">No tokens match.</div>
        ) : (
          filteredToks.map(t => (
            <label key={t} className={`tchip ${selToks.has(t) ? 'active' : ''}`}>
              <input
                type="checkbox"
                checked={selToks.has(t)}
                onChange={() => toggleTok(t)}
              />
              <span>{t.replace('USDT', '')}</span>
            </label>
          ))
        )}
      </div>
    </>
  );
}
