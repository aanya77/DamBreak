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
import { OverviewDashboard } from './components/OverviewDashboard';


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
  const [viewMode, setViewMode] = useState<'overview' | 'detail'>('overview');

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

  const loadIdRef = useRef(0);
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
    const reqId = ++loadIdRef.current;
    const isStale = () => loadIdRef.current !== reqId;
    async function loadData() {
      const slugById: Record<string, string> = {
        baseline: "baseline",
        tehri: "baseline",
        bhakra: "bhakra",
        GJ04VH0630: "sardar_sarovar",
        sardar_sarovar: "sardar_sarovar",
        OR10HH0003: "hirakud",
        hirakud: "hirakud",
        TN12HH0005: "mettur",
        mettur: "mettur",
      };
      const slug = slugById[selectedDam.id] || selectedDam.id.toLowerCase();

      const fetchJsonOrNull = async (url: string) => {
        try {
          const r = await fetch(url);
          if (!r.ok) return null;
          return await r.json();
        } catch {
          return null;
        }
      };

      let nextSummary = null;
      let floodData = null;
      let roadsData = null;
      let placesData = null;
      let routesData = null;

      const remoteApiBase = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
      if (remoteApiBase) try {
        const [sumRes, benchRes, fRes, rRes, pRes, rtRes] = await Promise.all([
          fetch(`${remoteApiBase}/api/impact/summary?dam_id=${encodeURIComponent(selectedDam.id)}`),
          fetch(`${remoteApiBase}/api/benchmarks/spatial?dam_id=${encodeURIComponent(selectedDam.id)}`),
          fetch(`${remoteApiBase}/api/flood/extent?dam_id=${encodeURIComponent(selectedDam.id)}`),
          fetch(`${remoteApiBase}/api/impact/roads?dam_id=${encodeURIComponent(selectedDam.id)}`),
          fetch(`${remoteApiBase}/api/impact/settlements?dam_id=${encodeURIComponent(selectedDam.id)}`),
          fetch(`${remoteApiBase}/api/routes/evacuation?dam_id=${encodeURIComponent(selectedDam.id)}`),
        ]);

        if (sumRes.ok) nextSummary = await sumRes.json();
        if (benchRes.ok && !isStale()) setBenchmarks(await benchRes.json());
        if (fRes.ok) floodData = await fRes.json();
        if (rRes.ok) roadsData = await rRes.json();
        if (pRes.ok) placesData = await pRes.json();
        if (rtRes.ok) routesData = await rtRes.json();
      } catch {
        // Offline / Vercel static mode
      }

      if (!nextSummary || !floodData || !roadsData || !placesData || !routesData) {
        const bundle = await safeFetchImpactSummary(selectedDam.id, API_BASE, selectedDam.name);
        if (isStale()) return;
        nextSummary = nextSummary ?? { ...bundle.summary, dam_id: selectedDam.id };
        floodData = floodData ?? bundle.layers.flood ?? (await fetchJsonOrNull(`/results/simulations/${slug}/impact/flood_extent.geojson`));
        roadsData = roadsData ?? bundle.layers.roads ?? (await fetchJsonOrNull(`/results/simulations/${slug}/impact/roads_impact.geojson`));
        placesData = placesData ?? bundle.layers.settlements ?? (await fetchJsonOrNull(`/results/simulations/${slug}/impact/settlements_impact.geojson`));
        routesData = routesData ?? bundle.layers.routes ?? (await fetchJsonOrNull(`/results/simulations/${slug}/impact/evacuation_routes.geojson`));
      }

      if (isStale()) return;
      setSummary({ ...nextSummary, dam_id: selectedDam.id });
      setError(null);

      const groups = layerGroups.current;
      if (!groups) return;

      groups.flood.clearLayers();
      groups.roads.clearLayers();
      groups.settlements.clearLayers();
      groups.routes.clearLayers();

      const boundsList: L.LatLngBounds[] = [];

      if (floodData?.features?.length) {
        const layer = L.geoJSON(floodData, {
          style: { color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.25, weight: 2 },
        }).addTo(groups.flood);
        if (layer.getBounds().isValid()) boundsList.push(layer.getBounds());
      }

      if (roadsData?.features?.length) {
        const layer = L.geoJSON(roadsData, {
          style: (f: any) => ({
            color: f?.properties?.flooded ? "#ef4444" : "#64748b",
            weight: f?.properties?.flooded ? 3 : 1.5,
          }),
        }).addTo(groups.roads);
        if (layer.getBounds().isValid()) boundsList.push(layer.getBounds());
      }

      if (placesData?.features?.length) {
        const layer = L.geoJSON(placesData, {
          pointToLayer: (f: any, latlng: L.LatLng) =>
            L.circleMarker(latlng, {
              radius: 5,
              color: "#ffffff",
              weight: 1,
              fillColor: f?.properties?.flooded ? "#f97316" : "#0ea5e9",
              fillOpacity: 0.9,
            }),
        }).addTo(groups.settlements);
        if (layer.getBounds().isValid()) boundsList.push(layer.getBounds());
      }

      if (routesData?.features?.length) {
        const layer = L.geoJSON(routesData, {
          style: (f: any) => {
            const rt = String(f?.properties?.route_type || "");
            const isSafe = ["flood_aware", "flood_aware_dry"].includes(rt) || Boolean(f?.properties?.dry_path);
            return {
              color: isSafe ? "#10b981" : "#f59e0b",
              weight: 4,
              dashArray: isSafe ? undefined : "6, 6",
            };
          },
        }).addTo(groups.routes);
        if (layer.getBounds().isValid()) boundsList.push(layer.getBounds());
      }

      if (leafletMap.current && boundsList.length > 0) {
        const merged = boundsList.slice(1).reduce((acc, b) => acc.extend(b), boundsList[0]);
        if (merged.isValid()) leafletMap.current.fitBounds(merged.pad(0.08));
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

  if (viewMode === 'overview') {
    return (
      <OverviewDashboard
        onSelectDam={(dam) => {
          setSelectedDam(dam);
          setViewMode('detail');
        }}
      />
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ padding: '10px 20px', borderBottom: '1px solid #e2e8f0', background: '#fff', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={() => setViewMode('overview')}
          style={{
            padding: '5px 12px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            background: '#f8fafc',
            color: '#0f172a',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          ← All Dams
        </button>
        <span style={{ fontSize: 13, color: '#64748b' }}>{selectedDam.name} — {selectedDam.river} ({selectedDam.state})</span>
      </div>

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
