export default function DiaryNav({ activeTab, onTabChange }) {
  const tabs = [
    { id: 'scanner', label: 'Scanner' },
    { id: 'log', label: 'Trade Log' },
    { id: 'analytics', label: 'Analytics' },
  ];
  return (
    <div className="diary-nav">
      {tabs.map(t => (
        <button
          key={t.id}
          className={`diary-nav-tab${activeTab === t.id ? ' active' : ''}`}
          onClick={() => onTabChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
