import { safeFetchImpactSummary } from "./lib/safeDamFetch";
import { DamClusterLayer, type ClusterFilter } from './components/DamClusterLayer';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Navbar } from './components/Navbar';
import { DAMS } from './data/dams';
import type { DamProfile } from './data/dams';
import type { TabId } from './components/Navbar';
import { MethodologyView, BenchmarksView, ApiDocsView } from './components/Views';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

interface Summary {
  dam_id?: string;
  total_roads: number;
  affected_roads: number;
  total_settlements: number;
  affected_settlements: number;
  standard_route_edges: number;
  flood_aware_route_edges: number;
  dry_path_exists: boolean;
}

interface BenchmarkRow {
  num_points: number;
  brute_force_sec: number;
  rtree_sec: number;
  speedup_x: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
const [selectedDam, setSelectedDam] = useState<DamProfile>(DAMS[0]);

  useEffect(() => {
    if (leafletMap.current) {
      leafletMap.current.flyTo(selectedDam.coords, selectedDam.zoom, { duration: 1.1 });
    }
  }, [selectedDam]);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const [clusterFilter, setClusterFilter] = useState<ClusterFilter>('all');
  const layerGroups = useRef<{
    flood: L.LayerGroup;
    roads: L.LayerGroup;
    settlements: L.LayerGroup;
    routes: L.LayerGroup;
  } | null>(null);

  const [summary, setSummary] = useState<Summary | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [layers, setLayers] = useState({
    flood: true,
    roads: true,
    settlements: true,
    routes: true,
  });

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapRef.current || leafletMap.current) return;

    const map = L.map(mapRef.current).setView([30.34, 78.49], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    layerGroups.current = {
      flood: L.layerGroup().addTo(map),
      roads: L.layerGroup().addTo(map),
      settlements: L.layerGroup().addTo(map),
      routes: L.layerGroup().addTo(map),
    };
    leafletMap.current = map;

    return () => {
      map.remove();
      leafletMap.current = null;
    };
  }, []);

  // Fetch data from FastAPI backend
  useEffect(() => {
    async function loadData() {
      try {
        const [sumRes, benchRes, floodRes, roadsRes, placesRes, routesRes] =
          await Promise.all([
            fetch(`${API}/impact/summary?dam_id=${encodeURIComponent(selectedDam.id)}`),
            fetch(`${API}/benchmarks/spatial?dam_id=${encodeURIComponent(selectedDam.id)}`),
            fetch(`${API}/flood/extent?dam_id=${encodeURIComponent(selectedDam.id)}`),
            fetch(`${API}/impact/roads?dam_id=${encodeURIComponent(selectedDam.id)}`),
            fetch(`${API}/impact/settlements?dam_id=${encodeURIComponent(selectedDam.id)}`),
            fetch(`${API}/routes/evacuation?dam_id=${encodeURIComponent(selectedDam.id)}`),
          ]);

        const { summary: fallbackSummary } = await safeFetchImpactSummary(selectedDam.id, API_BASE); setSummary({ ...fallbackSummary, dam_id: selectedDam.id }); setError(null); return;

        setSummary(await sumRes.json());
        setBenchmarks(await benchRes.json());

        const floodData = await floodRes.json();
        const roadsData = await roadsRes.json();
        const placesData = await placesRes.json();
        const routesData = await routesRes.json();

        const groups = layerGroups.current;
        if (!groups) return;
if (!groups) return;

        groups?.flood?.clearLayers();
        groups?.roads?.clearLayers();
        groups?.settlements?.clearLayers();
        groups?.routes?.clearLayers();

        // 1. Flood extent polygon
        L.geoJSON(floodData, {
          style: {
            color: '#0284c7',
            weight: 1,
            fillColor: '#38bdf8',
            fillOpacity: 0.45,
          },
        }).addTo(groups!.flood);

        // 2. Roads (red = flooded, gray = dry)
        L.geoJSON(roadsData, {
          style: (feature) => {
            const flooded = feature?.properties?.flooded;
            return {
              color: flooded ? '#ef4444' : '#64748b',
              weight: flooded ? 2.5 : 1.2,
              opacity: flooded ? 0.9 : 0.6,
            };
          },
          onEachFeature: (feature, layer) => {
            const p = feature.properties || {};
            layer.bindPopup(
              `<strong>${p.name || 'Unnamed road'}</strong><br/>
               Status: ${p.flooded ? 'Flooded' : 'Dry'}<br/>
               Est. depth: ${p.est_depth_m ?? 'N/A'} m<br/>
               Est. arrival: ${p.est_arrival_min ?? 'N/A'} min`
            );
          },
        }).addTo(groups!.roads);

        // 3. Settlements
        L.geoJSON(placesData, {
          pointToLayer: (feature, latlng) => {
            const flooded = feature?.properties?.flooded;
            return L.circleMarker(latlng, {
              radius: flooded ? 7 : 4,
              fillColor: flooded ? '#dc2626' : '#16a34a',
              color: '#ffffff',
              weight: 1,
              fillOpacity: 0.9,
            });
          },
          onEachFeature: (feature, layer) => {
            const p = feature.properties || {};
            layer.bindPopup(
              `<strong>${p.name || 'Unnamed settlement'}</strong> (${p.place || 'place'})<br/>
               Status: ${p.flooded ? 'Potentially Affected' : 'Outside Flood Extent'}<br/>
               Est. depth: ${p.est_depth_m ?? 'N/A'} m<br/>
               Est. arrival: ${p.est_arrival_min ?? 'N/A'} min`
            );
          },
        }).addTo(groups!.settlements);

        // 4. Evacuation routes
        L.geoJSON(routesData, {
          style: (feature) => {
            const isSafe = ['flood_aware', 'flood_aware_dry'].includes(String(feature?.properties?.route_type || '')) || Boolean(feature?.properties?.dry_path);
            return {
              color: isSafe ? '#10b981' : '#f59e0b',
              weight: 4,
              dashArray: isSafe ? undefined : '6, 6',
            };
          },
          onEachFeature: (feature, layer) => {
            const p = feature.properties || {};
            layer.bindPopup(
              `<strong>Route:</strong> ${p.route_type}<br/>
               Segment length: ${Math.round(p.length_m || 0)} m<br/>
               Flooded segment: ${p.flooded ? 'Yes' : 'No'}`
            );
          },
        }).addTo(groups!.routes);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data.');
      }
    }
    loadData();
  }, [selectedDam.id]);

  // Toggle layers on/off
  useEffect(() => {
    const map = leafletMap.current;
    const groups = layerGroups.current;
    if (!map || !groups) return;

    (Object.keys(layers) as Array<keyof typeof layers>).forEach((key) => {
      if (layers[key]) {
        if (!map.hasLayer(groups[key])) groups[key].addTo(map);
      } else {
        if (map.hasLayer(groups[key])) map.removeLayer(groups[key]);
      }
    });
  }, [layers, selectedDam.id]);

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <Navbar activeTab={activeTab} onTabChange={setActiveTab} selectedDam={selectedDam} onDamChange={setSelectedDam} />
      <main style={{ padding: '24px' }}>
        <div style={{ display: activeTab === 'overview' ? 'block' : 'none' }}>

    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', background: '#f8fafc', color: '#0f172a', minHeight: '100vh', padding: '16px 24px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>{selectedDam.name} — {selectedDam.river} ({selectedDam.state})</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>
            LISFLOOD-FP 8.1.0 + Copernicus GLO-30 + OpenStreetMap + Custom Dijkstra &amp; STRtree Benchmarks
          </p>
        </div>
        <span style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0'}}>
          Hypothetical research model
        </span>
      </header>

      {error && !summary && (
        <div style={{ background: '#7f1d1d', color: '#fecaca', padding: 12, borderRadius: 8, marginBottom: 12 }}>
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
        <Card title="Affected Roads" value={selectedDam.status === 'simulated' && summary && (!summary.dam_id || summary.dam_id === selectedDam.id) ? `${summary.affected_roads} / ${summary.total_roads}` : '—'} accent={selectedDam.status === 'simulated' ? '#ef4444' : '#94a3b8'} />
        <Card title="Affected Settlements" value={selectedDam.status === 'simulated' && summary && (!summary.dam_id || summary.dam_id === selectedDam.id) ? `${summary.affected_settlements} / ${summary.total_settlements}` : '—'} accent={selectedDam.status === 'simulated' ? '#f97316' : '#94a3b8'} />
        <Card title="Standard Dijkstra Route" value={selectedDam.status === 'simulated' && summary && (!summary.dam_id || summary.dam_id === selectedDam.id) ? `${summary.standard_route_edges} edges` : '—'} accent={selectedDam.status === 'simulated' ? '#f59e0b' : '#94a3b8'} />
        <Card
          title="Flood-Aware Dry Path"
          value={selectedDam.status === 'simulated' && summary && (!summary.dam_id || summary.dam_id === selectedDam.id) ? (summary.dry_path_exists ? `${summary.flood_aware_route_edges} edges` : 'None (isolated)') : 'Not Simulated'}
          accent={selectedDam.status === 'simulated' ? (summary?.dry_path_exists ? '#10b981' : '#ef4444') : '#94a3b8'}
        />
      </div>

      {/* Layer Controls */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 10, fontSize: 13 }}>
        {(['flood', 'roads', 'settlements', 'routes'] as const).map((k) => (
          <label key={k} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              checked={layers[k]}
              onChange={(e) => setLayers((prev) => ({ ...prev, [k]: e.target.checked }))}
            />
            {k.charAt(0).toUpperCase() + k.slice(1)}
          </label>
        ))}
      </div>

      {/* Main Layout: Map + Benchmark Chart */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
              <button
                onClick={() => {
                  if (leafletMap.current) {
                    leafletMap.current.flyTo(selectedDam.coords, selectedDam.zoom, { duration: 0.9 });
                  }
                }}
                style={{
                  fontSize: 12,
                  fontFamily: "'IBM Plex Mono', monospace",
                  color: '#0f172a',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 4,
                  padding: '4px 10px',
                  cursor: 'pointer',
                }}
              >
                Reset View ({selectedDam.name})
              </button>
            </div>
            {selectedDam.status !== 'simulated' && (
              <div style={{ marginBottom: 12, padding: '10px 14px', background: '#f1f5f9', borderLeft: '3px solid #0f4c81', fontSize: 13, color: '#334155', fontFamily: "'IBM Plex Mono', monospace" }}>
                [{selectedDam.id.toUpperCase()}] Height: {selectedDam.heightM}m · Status: INDEXED · {selectedDam.notes}
              </div>
            )}
            <div ref={mapRef} style={{ height: 520, borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0' }} />

        <div style={{ background: '#ffffff', borderRadius: 10, padding: 16, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column' }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600, color: '#0f172a' }}>Spatial Query Benchmark</h2>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: '#475569' }}>
            Brute Force vs. R-tree (STRtree) execution time on Tehri flood extent.
          </p>
          <div style={{ flex: 1, minHeight: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={benchmarks}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="num_points" stroke="#475569" fontSize={12} />
                <YAxis stroke="#475569" fontSize={12} unit="s" />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #e2e8f0' }} />
                <Legend />
                <Line type="monotone" dataKey="brute_force_sec" name="Brute Force (s)" stroke="#dc2626" strokeWidth={2} />
                <Line type="monotone" dataKey="rtree_sec" name="R-tree STRtree (s)" stroke="#0284c7" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p style={{ margin: '10px 0 0', fontSize: 11, color: '#475569' }}>
            Note: With 1 vectorized flood polygon, STRtree lookup overhead slightly exceeds brute force. Indexing shines with hundreds/thousands of polygons.
          </p>
        </div>
      </div>
    </div>
        </div>
        {activeTab === 'methodology' && <MethodologyView damName={selectedDam?.name} river={selectedDam?.river} summary={summary} />}
        {activeTab === 'benchmarks' && <BenchmarksView benchmarks={benchmarks} />}
        {activeTab === 'api' && <ApiDocsView />}
      <DamClusterLayer
        map={leafletMap.current}
        filter={clusterFilter}
        selectedDamId={selectedDam.id}
        onSelectDam={(dam) => {
          setSelectedDam({
            id: dam.id,
            name: dam.name,
            river: dam.river || 'River Basin',
            state: dam.state || 'India',
            coords: [dam.lat, dam.lon],
            zoom: 12,
            heightM: dam.height_m ?? 0,
            status: dam.status === 'simulated' ? 'simulated' : 'planned',
            notes: 'Selected from catalog cluster layer.',
          });
        }}
      />
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        {(['all', 'simulated', 'indexed'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setClusterFilter(mode)}
            style={{
              fontSize: 11,
              padding: '4px 8px',
              borderRadius: 4,
              border: '1px solid #cbd5e1',
              background: clusterFilter === mode ? '#0f172a' : '#ffffff',
              color: clusterFilter === mode ? '#ffffff' : '#0f172a',
              cursor: 'pointer',
            }}
          >
            {mode === 'all' ? 'All (6,644)' : mode === 'simulated' ? 'Live' : 'Indexed'}
          </button>
        ))}
      </div>
      </main>
    </div>
  );
}

function Card({ title, value }: { title: string; value: string; accent?: string }) {
  return (
    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 6, padding: '10px 14px' }}>
      <div style={{ fontSize: 11, color: '#64748b', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: 18, fontWeight: 600, color: '#0f172a', fontFamily: "'IBM Plex Mono', monospace", letterSpacing: '-0.02em' }}>{value}</div>
    </div>
  );
}
