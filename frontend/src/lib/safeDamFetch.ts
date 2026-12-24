export type FeatureCollection<T = Record<string, unknown>> = {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    geometry: unknown;
    properties: T;
  }>;
};

export type ImpactSummary = {
  total_roads: number;
  affected_roads: number;
  total_settlements: number;
  affected_settlements: number;
  standard_route_edges: number;
  flood_aware_route_edges: number;
  dry_path_exists: boolean;
};

export const EMPTY_FC: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

export const EMPTY_SUMMARY: ImpactSummary = {
  total_roads: 0,
  affected_roads: 0,
  total_settlements: 0,
  affected_settlements: 0,
  standard_route_edges: 0,
  flood_aware_route_edges: 0,
  dry_path_exists: false,
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000").replace(/\/+$/, "");

export function normalizeGeoJSON(raw: unknown): FeatureCollection {
  if (
    raw &&
    typeof raw === "object" &&
    "features" in raw &&
    Array.isArray((raw as FeatureCollection).features)
  ) {
    return {
      type: "FeatureCollection",
      features: (raw as FeatureCollection).features.filter(
        (f) => f && typeof f === "object" && f.geometry != null
      ),
    };
  }
  return EMPTY_FC;
}

export async function safeFetchJson<T>(
  path: string,
  fallback: T,
  signal?: AbortSignal
): Promise<T> {
  try {
    const res = await fetch(`${API_BASE}${path}`, { signal });
    if (!res.ok) {
      console.warn(`[HydroRoute] ${path} returned HTTP ${res.status}`);
      return fallback;
    }
    const data = (await res.json()) as T;
    return data ?? fallback;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    console.warn(`[HydroRoute] ${path} failed:`, err);
    return fallback;
  }
}

export async function fetchDamBundle(damId: string, signal: AbortSignal) {
  const qs = `?dam_id=${encodeURIComponent(damId)}`;
  const [floodExtent, roads, settlements, routes, summary] = await Promise.all([
    safeFetchJson<FeatureCollection>(`/api/flood/extent${qs}`, EMPTY_FC, signal),
    safeFetchJson<FeatureCollection>(`/api/impact/roads${qs}`, EMPTY_FC, signal),
    safeFetchJson<FeatureCollection>(`/api/impact/settlements${qs}`, EMPTY_FC, signal),
    safeFetchJson<FeatureCollection>(`/api/routes/evacuation${qs}`, EMPTY_FC, signal),
    safeFetchJson<ImpactSummary>(`/api/impact/summary${qs}`, EMPTY_SUMMARY, signal),
  ]);

  return {
    floodExtent: normalizeGeoJSON(floodExtent),
    roads: normalizeGeoJSON(roads),
    settlements: normalizeGeoJSON(settlements),
    routes: normalizeGeoJSON(routes),
    summary: { ...EMPTY_SUMMARY, ...summary },
  };
}
