export type TabId = 'overview' | 'methodology' | 'benchmarks' | 'api';

interface NavbarProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'methodology', label: 'Methodology' },
  { id: 'benchmarks', label: 'Benchmarks' },
  { id: 'api', label: 'API & Stack' },
];

export function Navbar({ activeTab, onTabChange }: NavbarProps) {
  return (
    <nav
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid #e2e8f0',
        background: '#ffffff',
        padding: '0 24px',
        height: 58,
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
        <div
          onClick={() => onTabChange('overview')}
          style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}
        >
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              background: '#0f4c81',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontSize: 12,
              fontWeight: 700,
              fontFamily: "'IBM Plex Mono', monospace",
            }}
          >
            H
          </span>
          <span style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>
            HydroRoute
          </span>
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                style={{
                  background: active ? '#f1f5f9' : 'transparent',
                  color: active ? '#0f172a' : '#64748b',
                  border: 'none',
                  borderRadius: 6,
                  padding: '6px 12px',
                  fontSize: 13,
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                  fontFamily: "'Inter', system-ui, sans-serif",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <span style={{ fontSize: 11, color: '#64748b', fontFamily: "'IBM Plex Mono', monospace" }}>
          Tehri Dam • Bhagirathi River
        </span>
        <a
          href="https://github.com/aanya77/DamBreak"
          target="_blank"
          rel="noreferrer"
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: '#0f172a',
            textDecoration: 'none',
            border: '1px solid #e2e8f0',
            borderRadius: 6,
            padding: '5px 10px',
            background: '#f8fafc',
          }}
        >
          GitHub ↗
        </a>
      </div>
    </nav>
  );
}
