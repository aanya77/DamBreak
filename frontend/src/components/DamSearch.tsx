import { useEffect, useRef, useState } from 'react';

export interface ApiDam {
  id: string;
  name: string;
  river: string;
  state: string;
  basin: string;
  height_m: number | null;
  year: number | null;
  purpose: string;
  lat: number;
  lon: number;
  status: 'simulated' | 'indexed';
}

interface DamSearchProps {
  selectedName: string;
  onSelect: (dam: ApiDam) => void;
}

const API_BASE = 'https://hydroroute.onrender.com';

export function DamSearch({ selectedName, onSelect }: DamSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ApiDam[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `${API_BASE}/api/dams?q=${encodeURIComponent(query.trim())}&limit=12`
        );
        const data = await res.json();
        setResults(data.dams || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [query, open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: 250 }}>
      <input
        type="text"
        value={query}
        placeholder={selectedName || 'Search 6,644 dams...'}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        style={{
          width: '100%',
          fontSize: 12,
          fontFamily: "'IBM Plex Mono', monospace",
          color: '#0f172a',
          background: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: 6,
          padding: '6px 10px',
          outline: 'none',
        }}
      />
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            right: 0,
            width: 320,
            maxHeight: 320,
            overflowY: 'auto',
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
            zIndex: 1000,
          }}
        >
          {loading && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: '#64748b' }}>
              Searching 6,644 dams...
            </div>
          )}
          {!loading && results.length === 0 && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: '#64748b' }}>
              No matching dams found.
            </div>
          )}
          {!loading &&
            results.map((dam) => (
              <button
                key={dam.id}
                onClick={() => {
                  onSelect(dam);
                  setQuery('');
                  setOpen(false);
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  width: '100%',
                  textAlign: 'left',
                  padding: '8px 12px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px solid #f1f5f9',
                  cursor: 'pointer',
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                    {dam.name}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {dam.state || 'India'}
                    {dam.height_m ? ` · ${dam.height_m}m` : ''}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 10,
                    fontFamily: "'IBM Plex Mono', monospace",
                    padding: '2px 6px',
                    borderRadius: 4,
                    background: dam.status === 'simulated' ? '#dcfce7' : '#f1f5f9',
                    color: dam.status === 'simulated' ? '#166534' : '#475569',
                  }}
                >
                  {dam.status === 'simulated' ? 'LIVE' : 'INDEXED'}
                </span>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
