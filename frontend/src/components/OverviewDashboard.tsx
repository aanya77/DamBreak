import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { DAMS, type DamProfile } from '../data/dams';

interface OverviewDashboardProps {
  onSelectDam: (dam: DamProfile) => void;
}

const SLUG_MAP: Record<string, string> = {
  tehri: 'baseline',
  'sardar-sarovar': 'sardar_sarovar',
  hirakud: 'hirakud',
  mettur: 'mettur',
  bhakra: 'bhakra',
};

interface DamSummaryLite {
  roadsAffected?: number;
  roadsTotal?: number;
  settlementsAffected?: number;
  settlementsTotal?: number;
  dryEdges?: number;
}

export function OverviewDashboard({ onSelectDam }: OverviewDashboardProps) {
  const [summaries, setSummaries] = useState<Record<string, DamSummaryLite>>({});
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      const next: Record<string, DamSummaryLite> = {};
      await Promise.all(
        DAMS.map(async (dam) => {
          const slug = SLUG_MAP[dam.id] || dam.id;
          try {
            const res = await fetch(`/results/simulations/${slug}/impact/summary.json`);
            if (!res.ok) return;
            const data = await res.json();
            next[dam.id] = {
              roadsAffected: data.roads_affected ?? data.affected_roads ?? 0,
              roadsTotal: data.roads_total ?? data.total_roads ?? 0,
              settlementsAffected: data.settlements_affected ?? data.affected_settlements ?? 0,
              settlementsTotal: data.settlements_total ?? data.total_settlements ?? 0,
              dryEdges: data.flood_aware_route_edges ?? (data.dry_path_exists ? 1 : 0),
            };
          } catch {
            // Leave card with catalog metadata only if summary.json is absent
          }
        })
      );
      if (active) setSummaries(next);
    }
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mapDivRef.current || mapInstanceRef.current) return;
    const map = L.map(mapDivRef.current).setView([22.5, 79.0], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    DAMS.forEach((dam) => {
      const s = summaries[dam.id];
      const isIsolated = (s?.dryEdges ?? 0) === 0;
      const marker = L.circleMarker(dam.coords, {
        radius: 10,
        color: isIsolated ? '#dc2626' : '#0284c7',
        fillColor: isIsolated ? '#f87171' : '#38bdf8',
        fillOpacity: 0.85,
        weight: 2,
      });

      marker.bindTooltip(`${dam.name} (${isIsolated ? 'Isolated' : 'Dry Path'})`, {
        direction: 'top',
      });
      marker.on('click', () => onSelectDam(dam));
      marker.addTo(group);
    });
  }, [summaries, onSelectDam]);

  const totalRoadsAffected = Object.values(summaries).reduce((a, s) => a + (s.roadsAffected || 0), 0);
  const totalSettlementsAffected = Object.values(summaries).reduce(
    (a, s) => a + (s.settlementsAffected || 0),
    0
  );
  const isolatedCount = DAMS.filter((d) => (summaries[d.id]?.dryEdges ?? 0) === 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: 24, maxWidth: 1280, margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 700 }}>HydroRoute</h1>
          <p style={{ margin: '4px 0 0', color: '#64748b' }}>
            National overview of simulated dam-break impact zones &amp; evacuation routing
          </p>
        </div>
        <span style={{ fontSize: 13, color: '#475569', background: '#f1f5f9', padding: '4px 10px', borderRadius: 999 }}>
          {DAMS.length} Simulated Dams • Offline GeoJSON Mode
        </span>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <div style={{ padding: 16, border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
          <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>Simulated Dams</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{DAMS.length}</div>
        </div>
        <div style={{ padding: 16, border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
          <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>Affected Roads</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{totalRoadsAffected}</div>
        </div>
        <div style={{ padding: 16, border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
          <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>Affected Settlements</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{totalSettlementsAffected}</div>
        </div>
        <div style={{ padding: 16, border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
          <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>Isolated (No Dry Path)</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: isolatedCount > 0 ? '#dc2626' : '#16a34a' }}>
            {isolatedCount}
          </div>
        </div>
      </div>

      <div
        ref={mapDivRef}
        style={{ height: 380, borderRadius: 12, overflow: 'hidden', border: '1px solid #e2e8f0' }}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        {DAMS.map((dam) => {
          const s = summaries[dam.id];
          const isIsolated = (s?.dryEdges ?? 0) === 0;
          return (
            <button
              key={dam.id}
              onClick={() => onSelectDam(dam)}
              style={{
                textAlign: 'left',
                padding: 16,
                borderRadius: 12,
                border: '1px solid #e2e8f0',
                background: '#fff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 16, color: '#0f172a' }}>{dam.name}</strong>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: isIsolated ? '#fee2e2' : '#dcfce7',
                    color: isIsolated ? '#b91c1c' : '#15803d',
                  }}
                >
                  {isIsolated ? 'Isolated' : 'Dry Path'}
                </span>
              </div>
              <div style={{ fontSize: 13, color: '#64748b' }}>
                {dam.river} • {dam.state}
              </div>
              {s && (
                <div style={{ fontSize: 12, color: '#334155', display: 'flex', gap: 12, marginTop: 2 }}>
                  <span>Roads: {s.roadsAffected}/{s.roadsTotal}</span>
                  <span>Settlements: {s.settlementsAffected}/{s.settlementsTotal}</span>
                </div>
              )}
              <div style={{ fontSize: 12, color: '#0284c7', fontWeight: 600, marginTop: 4 }}>
                Open Workspace →
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
