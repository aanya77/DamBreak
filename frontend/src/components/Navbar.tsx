import { DamSearch, type ApiDam } from './DamSearch';
import { DAMS } from '../data/dams';
import type { DamProfile } from '../data/dams';

export type TabId = 'overview' | 'methodology' | 'benchmarks' | 'api';

interface NavbarProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  selectedDam: DamProfile;
  onDamChange: (dam: DamProfile) => void;
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'methodology', label: 'Methodology' },
  { id: 'benchmarks', label: 'Benchmarks' },
  { id: 'api', label: 'API & Stack' },
];

export function Navbar({ activeTab, onTabChange, selectedDam, onDamChange }: NavbarProps) {
  return (
    <nav
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid #e2e8f0',
        background: '#ffffff',
        padding: '0 20px',
        minHeight: 56,
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
        <div
          onClick={() => onTabChange('overview')}
          style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}
        >
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: 4,
              background: '#0f172a',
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
          <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>
            HydroRoute
          </span>
        </div>

        <div style={{ display: 'flex', gap: 2 }}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                style={{
                  background: 'transparent',
                  color: active ? '#0f172a' : '#64748b',
                  border: 'none',
                  borderBottom: active ? '2px solid #0f4c81' : '2px solid transparent',
                  padding: '16px 12px',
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

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <DamSearch
            selectedName={selectedDam.name}
            onSelect={(dam: ApiDam) => {
              const existing = DAMS.find(
                (d) =>
                  d.id === dam.id ||
                  d.name.toLowerCase() === dam.name.toLowerCase() ||
                  (dam.id === 'UA34VH0012' && d.id === 'tehri')
              );
              if (existing) {
                onDamChange(existing);
                return;
              }
              onDamChange({
                id: dam.id,
                name: dam.name,
                river: dam.river || dam.basin || 'River Basin',
                state: dam.state || 'India',
                coords: [dam.lat, dam.lon] as [number, number],
                zoom: 12,
                heightM: dam.height_m ?? 0,
                status: dam.status === 'simulated' ? 'simulated' : 'planned',
                notes: dam.purpose ? `Purpose: ${dam.purpose}` : 'Baseline coordinates indexed. Awaiting DEM crop & LISFLOOD-FP run.',
              });
            }}
          />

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
            borderRadius: 4,
            padding: '5px 10px',
            background: '#ffffff',
          }}
        >
          GitHub ↗
        </a>
      </div>
    </nav>
  );
}
