export default function Header({ isLive }) {
  return (
    <div className="hdr">
      <div>
        <div className="htitle">StochRSI Scanner + Trade Levels</div>
        <div className="hsub">Bybit USDT perpetuals · tap any alert to calculate entry, SL and TP</div>
      </div>
      {isLive && <span className="blive">● LIVE</span>}
    </div>
  );
}
