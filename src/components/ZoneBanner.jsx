export default function ZoneBanner({ loThr, hiThr }) {
  return (
    <div className="zone-banner">
      <div className="zpill zbuy">
        <div className="zlbl">▲ Buy signal</div>
        <div className="zdesc">%K crosses above %D · %K &lt; {loThr}</div>
        <div className="zsub">Oversold reversal only</div>
      </div>
      <div className="zpill zsell">
        <div className="zlbl">▼ Sell signal</div>
        <div className="zdesc">%K crosses below %D · %K &gt; {hiThr}</div>
        <div className="zsub">Overbought reversal only</div>
      </div>
    </div>
  );
}
