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

const cardStyle = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  padding: 20,
};

export function MethodologyView() {
  const steps = [
    {
      num: '01',
      title: 'Terrain & Data Ingestion',
      desc: 'Extracted Copernicus GLO-30 Digital Elevation Model (DEM) data for the Tehri Dam basin along the Bhagirathi River, combined with OpenStreetMap road networks and settlement nodes.',
    },
    {
      num: '02',
      title: 'Hydrodynamic Simulation',
      desc: 'Executed hypothetical dam-break flood propagation using LISFLOOD-FP 8.1.0 to model inundation depth and spatial extent across downstream terrain.',
    },
    {
      num: '03',
      title: 'Spatial Impact Analysis',
      desc: 'Vectorized the flood extent polygon and intersected it against 256 road segments and 134 settlements, identifying 58 affected roads and 5 impacted settlements.',
    },
    {
      num: '04',
      title: 'Evacuation Routing',
      desc: 'Implemented custom Dijkstra shortest-path routing comparing the baseline route (13 edges) against a flood-aware graph with inundated edges penalized/removed.',
    },
  ];

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>
          Methodology & Pipeline
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 14, color: '#475569' }}>
          End-to-end hydrodynamic modeling, spatial indexing, and graph routing architecture.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        {steps.map((s) => (
          <div key={s.num} style={cardStyle}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#0284c7', fontFamily: "'IBM Plex Mono', monospace", marginBottom: 6 }}>
              STEP {s.num}
            </div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', marginBottom: 8 }}>{s.title}</div>
            <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.55 }}>{s.desc}</div>
          </div>
        ))}
      </div>

      <div style={{ ...cardStyle, background: '#f8fafc' }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
          Research Disclaimer
        </div>
        <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.55 }}>
          This project models a <strong>hypothetical research scenario</strong> for algorithmic benchmarking and GIS visualization. It is not an official emergency warning, forecast, or structural assessment of Tehri Dam.
        </p>
      </div>
    </div>
  );
}

export function BenchmarksView({ benchmarks }: { benchmarks: any[] }) {
  return (
    <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>
          Spatial Query Benchmarks
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 14, color: '#475569' }}>
          Comparing brute-force point-in-polygon checks against R-tree (STRtree) spatial indexing on the Tehri flood extent.
        </p>
      </div>

      <div style={cardStyle}>
        <div style={{ height: 340 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={benchmarks}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="num_points" stroke="#475569" fontSize={12} />
              <YAxis stroke="#475569" fontSize={12} unit="s" />
              <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 6 }} />
              <Legend />
              <Line type="monotone" dataKey="brute_force_sec" name="Brute Force (s)" stroke="#dc2626" strokeWidth={2} />
              <Line type="monotone" dataKey="rtree_sec" name="R-tree STRtree (s)" stroke="#0284c7" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={cardStyle}>
        <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 600, color: '#0f172a' }}>Measured Execution Times</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
              <th style={{ padding: '8px 12px' }}>Query Points</th>
              <th style={{ padding: '8px 12px' }}>Brute Force (s)</th>
              <th style={{ padding: '8px 12px' }}>STRtree (s)</th>
            </tr>
          </thead>
          <tbody style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#0f172a' }}>
            {benchmarks.map((row, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '8px 12px' }}>{row.num_points}</td>
                <td style={{ padding: '8px 12px' }}>{Number(row.brute_force_sec).toFixed(5)}</td>
                <td style={{ padding: '8px 12px' }}>{Number(row.rtree_sec).toFixed(5)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ margin: '12px 0 0', fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>
          <strong>Engineering takeaway:</strong> With a single vectorized flood polygon, STRtree index construction overhead slightly exceeds brute-force checks. Spatial indexing delivers major speedups when querying against hundreds or thousands of discrete polygons.
        </p>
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
    <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>
            API & Tech Stack
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: '#475569' }}>
            Live FastAPI backend deployed on Render with a React + TypeScript frontend on Vercel.
          </p>
        </div>
        <a
          href="https://hydroroute.onrender.com/docs"
          target="_blank"
          rel="noreferrer"
          style={{
            background: '#0f4c81',
            color: '#ffffff',
            textDecoration: 'none',
            padding: '8px 14px',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          Open Swagger UI ↗
        </a>
      </div>

      <div style={cardStyle}>
        <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 600, color: '#0f172a' }}>REST Endpoints</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {endpoints.map((ep) => (
            <div
              key={ep.path}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 12px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 6,
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: "'IBM Plex Mono', monospace",
                  color: '#0284c7',
                  background: '#e0f2fe',
                  padding: '2px 6px',
                  borderRadius: 4,
                }}
              >
                {ep.method}
              </span>
              <code style={{ fontSize: 13, fontFamily: "'IBM Plex Mono', monospace", color: '#0f172a' }}>
                {ep.path}
              </code>
              <span style={{ fontSize: 13, color: '#475569' }}>— {ep.desc}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={cardStyle}>
        <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 600, color: '#0f172a' }}>Technology Stack</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: 13 }}>
          <div><strong>Simulation:</strong> LISFLOOD-FP 8.1.0, Copernicus GLO-30</div>
          <div><strong>Backend:</strong> Python 3.12, FastAPI, Shapely (STRtree)</div>
          <div><strong>Frontend:</strong> React, TypeScript, Leaflet, Recharts</div>
          <div><strong>Deployment:</strong> Render (API), Vercel (Web), pytest</div>
        </div>
      </div>
    </div>
  );
}
