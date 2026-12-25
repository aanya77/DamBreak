import { useEffect, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import type { ApiDam } from './DamSearch';

export type ClusterFilter = 'all' | 'simulated' | 'indexed';

interface DamClusterLayerProps {
  map: L.Map | null;
  filter: ClusterFilter;
  selectedDamId: string;
  onSelectDam: (dam: ApiDam) => void;
}

const API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

function buildClusterLayer(options: Record<string, unknown>): L.FeatureGroup {
  const g = globalThis as typeof globalThis & {
    L?: typeof L & { markerClusterGroup?: (opts: Record<string, unknown>) => L.FeatureGroup };
  };
  if (!g.L) {
    g.L = L;
  }
  const direct = (L as typeof L & { markerClusterGroup?: (opts: Record<string, unknown>) => L.FeatureGroup })
    .markerClusterGroup;
  const factory = typeof direct === "function" ? direct : g.L?.markerClusterGroup;
  if (typeof factory === "function") {
    return factory.call(g.L, options);
  }
  return L.featureGroup();
}

export function DamClusterLayer({
  map,
  filter,
  selectedDamId,
  onSelectDam,
}: DamClusterLayerProps) {
  const [markers, setMarkers] = useState<ApiDam[]>([]);

  useEffect(() => {
    let active = true;
    API_BASE ? fetch(`${API_BASE}/api/dams/markers`) : Promise.resolve(new Response(null, { status: 204 }))
      .then((r) => r.json())
      .then((data) => {
        if (active && Array.isArray(data.markers)) {
          setMarkers(data.markers);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!map) return;

    const clusterGroup = buildClusterLayer({
      chunkedLoading: true,
      maxClusterRadius: 45,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
    });

    const filtered = markers.filter((m) => {
      if (typeof m.lat !== 'number' || typeof m.lon !== 'number') return false;
      if (filter === 'all') return true;
      return m.status === filter;
    });

    for (const dam of filtered) {
      const isLive = dam.status === 'simulated';
      const isSelected = dam.id === selectedDamId;

      const marker = L.circleMarker([dam.lat, dam.lon], {
        radius: isSelected ? 8 : isLive ? 7 : 4,
        fillColor: isLive ? '#16a34a' : '#475569',
        color: isSelected ? '#0f172a' : '#ffffff',
        weight: isSelected ? 2.5 : 1,
        opacity: 1,
        fillOpacity: isLive ? 0.95 : 0.72,
      });

      marker.bindTooltip(
        `<strong>${dam.name}</strong><br/>${dam.state || 'India'} · ${
          isLive ? 'LIVE' : 'INDEXED'
        }`,
        { direction: 'top' }
      );

      marker.on('click', () => {
        onSelectDam(dam);
        map.flyTo([dam.lat, dam.lon], Math.max(map.getZoom(), 11), {
          duration: 0.8,
        });
      });

      clusterGroup.addLayer(marker);
    }

    map.addLayer(clusterGroup);
    return () => {
      map.removeLayer(clusterGroup);
    };
  }, [map, markers, filter, selectedDamId, onSelectDam]);

  return null;
}
