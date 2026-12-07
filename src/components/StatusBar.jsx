export default function StatusBar({ msg, loading }) {
  return (
    <div className="status-bar">
      <div className={`spinner ${loading ? 'active' : ''}`} />
      <span>{msg}</span>
    </div>
  );
}
