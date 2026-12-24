import { useEffect, useState } from 'react';
import L from 'leaflet';

declare global {
  interface Window {
    L?: typeof L;
  }
}

type ClusterCapableL = typeof L & {
  markerClusterGroup?: (options?: Record<string, unknown>) => L.FeatureGroup;
};

let pluginLoaded = false;

async function ensureMarkerCluster(): Promise<ClusterCapableL> {
  const leaf = L as ClusterCapableL;
  if (typeof window !== 'undefined') {
    window.L = L;
  }
  if (!pluginLoaded && typeof window !== 'undefined') {
    await import('leaflet.markercluster');
    pluginLoaded = true;
  }
  return (typeof window !== 'undefined' && (window.L as ClusterCapableL)) || leaf;
}

export function useLeafletCluster() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    ensureMarkerCluster()
      .then(() => {
        if (active) setReady(true);
      })
      .catch((err) => {
        console.warn('[HydroRoute] markercluster unavailable, falling back:', err);
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return ready;
}

export function createSafeClusterGroup(map: L.Map): L.FeatureGroup {
  const leaf = ((typeof window !== 'undefined' && window.L) || L) as ClusterCapableL;
  const group: L.FeatureGroup =
    typeof leaf.markerClusterGroup === 'function'
      ? leaf.markerClusterGroup({ chunkedLoading: true })
      : L.featureGroup();
  group.addTo(map);
  return group;
}
