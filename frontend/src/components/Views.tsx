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

const headerStyle = { borderLeft: '3px solid #0f4c81', paddingLeft: 14 };

export function MethodologyView({
  damName = 'this dam',
  river = '',
  summary,
}: {
  damName?: string;
  river?: string;
  summary?: {
    total_roads?: number;
    affected_roads?: number;
    total_settlements?: number;
    affected_settlements?: number;
    standard_route_edges?: number;
    affected_area_km2?: number | null;
  } | null;
}) {
  const steps = [
    { num: '01', tag: 'INPUT DATA', title: 'Terrain & Data Ingestion', desc: `Extracted Copernicus GLO-30 DEM data for the ${damName} basin${river ? ` along the ${river}` : ''}, combined with OpenStreetMap road networks and settlement nodes.` },
    { num: '02', tag: 'PHYSICS MODEL', title: 'Hydrodynamic Simulation', desc: 'Executed hypothetical dam-break flood propagation using LISFLOOD-FP 8.1.0 to model inundation depth and spatial extent across downstream terrain.' },
    { num: '03', tag: 'GIS INTERSECTION', title: 'Spatial Impact Analysis', desc: summary && (summary.total_roads || summary.affected_roads) ? `Vectorized the flood extent polygon and intersected it against ${summary.total_roads ?? 0} road segments and ${summary.total_settlements ?? 0} settlements, identifying ${summary.affected_roads ?? 0} affected roads and ${summary.affected_settlements ?? 0} impacted settlements${summary.affected_area_km2 != null ? ` (${summary.affected_area_km2} km²)` : ''}.` : `Spatial impact intersection pending for ${damName}.` },
    { num: '04', tag: 'GRAPH ALGORITHM', title: 'Evacuation Routing', desc: summary && (summary.standard_route_edges ?? 0) > 0 ? `Implemented custom Dijkstra shortest-path routing comparing the baseline route (${summary.standard_route_edges} edges) against a flood-aware graph with inundated edges penalized/removed.` : `Evacuation routing has not yet been generated for ${damName}.` },
  ];

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={headerStyle}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>Methodology & Pipeline</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>Four-stage pipeline from raw elevation raster to flood-aware evacuation graph.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 16 }}>
        {steps.map((s) => (
          <div key={s.num} style={{ background: '#fff', border: '1px solid #e2e8f0', borderTop: '2px solid #0f172a', borderRadius: 4, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontFamily: "'IBM Plex Mono', monospace" }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#0f4c81' }}>{s.num}</span>
              <span style={{ fontSize: 10, fontWeight: 600, color: '#64748b', letterSpacing: '0.06em' }}>{s.tag}</span>
            </div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', marginBottom: 8 }}>{s.title}</div>
            <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.6 }}>{s.desc}</div>
          </div>
        ))}
      </div>

      <div style={{ borderLeft: '3px solid #94a3b8', background: '#f1f5f9', padding: '14px 18px', borderRadius: '0 4px 4px 0' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>Scope & Disclaimer</div>
        <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.55 }}>
          This project models a <strong>hypothetical research scenario</strong> for algorithmic benchmarking and GIS visualization. It is not an official emergency warning, forecast, or structural assessment of {damName}.
        </p>
      </div>
    </div>
  );
}

export function BenchmarksView({ benchmarks }: { benchmarks: any[] }) {
  return (
    <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={headerStyle}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>Spatial Query Benchmarks</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>Brute-force point-in-polygon checks vs. R-tree (STRtree) indexing on the active flood extent.</p>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 4, padding: 20, height: 320 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={benchmarks}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="num_points" stroke="#475569" fontSize={12} />
            <YAxis stroke="#475569" fontSize={12} unit="s" />
            <Tooltip contentStyle={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 4, fontFamily: "'IBM Plex Mono', monospace", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="brute_force_sec" name="Brute Force (s)" stroke="#dc2626" strokeWidth={2} dot={{ r: 3 }} />
            <Line type="monotone" dataKey="rtree_sec" name="R-tree STRtree (s)" stroke="#0f4c81" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 12, fontWeight: 600, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Measured Execution Times
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
              <th style={{ padding: '10px 16px', textAlign: 'left' }}>Query Points</th>
              <th style={{ padding: '10px 16px', textAlign: 'right' }}>Brute Force (s)</th>
              <th style={{ padding: '10px 16px', textAlign: 'right' }}>STRtree (s)</th>
            </tr>
          </thead>
          <tbody style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#0f172a' }}>
            {benchmarks.map((row, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 1 ? '#f8fafc' : '#fff' }}>
                <td style={{ padding: '10px 16px', textAlign: 'left' }}>{Number(row.num_points).toLocaleString()}</td>
                <td style={{ padding: '10px 16px', textAlign: 'right' }}>{Number(row.brute_force_sec).toFixed(5)}</td>
                <td style={{ padding: '10px 16px', textAlign: 'right' }}>{Number(row.rtree_sec).toFixed(5)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ padding: '12px 16px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 12, color: '#475569', lineHeight: 1.55 }}>
          <strong>Engineering takeaway:</strong> With a single vectorized flood polygon, STRtree index construction overhead slightly exceeds brute-force checks. Spatial indexing delivers major speedups with hundreds or thousands of discrete polygons.
        </div>
      </div>
    </div>
  );
}

export function ApiDocsView() {
  const endpoints = [
    { method: 'GET', path: '/api/impact/summary', desc: 'Aggregated counts of affected roads, settlements, and routing status.' },
    { method: 'GET', path: '/api/flood/extent', desc: 'GeoJSON polygon of the LISFLOOD-FP inundation extent.' },
    { method: 'GET', path: '/api/impact/roads', desc: 'Road segments classified by flood intersection status.' },
    { method: 'GET', path: '/api/impact/settlements', desc: 'Settlement coordinates and impact classification.' },
    { method: 'GET', path: '/api/routes/evacuation', desc: 'Baseline Dijkstra route vs. flood-aware dry path.' },
    { method: 'GET', path: '/api/benchmarks/spatial', desc: 'Timing results comparing brute-force vs. STRtree spatial queries.' },
  ];

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={headerStyle}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>API & Tech Stack</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>FastAPI backend on Render · React + TypeScript frontend on Vercel.</p>
        </div>
        <a href="https://hydroroute.onrender.com/docs" target="_blank" rel="noreferrer" style={{ background: '#0f4c81', color: '#fff', textDecoration: 'none', padding: '8px 14px', borderRadius: 4, fontSize: 13, fontWeight: 500 }}>
          Open Swagger UI ↗
        </a>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 12, fontWeight: 600, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          REST Endpoints
        </div>
        {endpoints.map((ep, idx) => (
          <div key={ep.path} style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '12px 16px', borderBottom: idx < endpoints.length - 1 ? '1px solid #f1f5f9' : 'none', background: idx % 2 === 1 ? '#f8fafc' : '#fff', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, fontWeight: 700, fontFamily: "'IBM Plex Mono', monospace", color: '#0f4c81', minWidth: 32 }}>{ep.method}</span>
            <code style={{ fontSize: 13, fontFamily: "'IBM Plex Mono', monospace", color: '#0f172a', minWidth: 210 }}>{ep.path}</code>
            <span style={{ fontSize: 13, color: '#475569' }}>{ep.desc}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
        {[
          { k: 'Simulation', v: 'LISFLOOD-FP 8.1.0, Copernicus GLO-30' },
          { k: 'Backend', v: 'Python 3.12, FastAPI, Shapely (STRtree)' },
          { k: 'Frontend', v: 'React, TypeScript, Leaflet, Recharts' },
          { k: 'Deployment', v: 'Render (API), Vercel (Web), pytest' },
        ].map((item) => (
          <div key={item.k} style={{ background: '#fff', border: '1px solid #e2e8f0', borderTop: '2px solid #0f4c81', borderRadius: 4, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>{item.k}</div>
            <div style={{ fontSize: 13, color: '#0f172a', lineHeight: 1.5 }}>{item.v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
