export interface GeoJsonFeatureCollection {
  type?: string;
  features?: Array<{
    type?: string;
    properties?: Record<string, unknown>;
    geometry?: unknown;
  }>;
}

export interface ImpactSummary {
  total_roads: number;
  affected_roads: number;
  total_settlements: number;
  affected_settlements: number;
  standard_route_edges: number;
  flood_aware_route_edges: number;
  dry_path_exists: boolean;
  dam_id: string;
  affected_area_km2: number;
  source?: "api" | "static_fallback";
}

export interface DamFallbackBundle {
  summary: ImpactSummary;
  fromFallback: boolean;
  layers: {
    flood: GeoJsonFeatureCollection | null;
    roads: GeoJsonFeatureCollection | null;
    settlements: GeoJsonFeatureCollection | null;
    routes: GeoJsonFeatureCollection | null;
  };
}

const DAM_CONFIG: Record<string, { slug: string; areaKm2: number }> = {
  BASELINE: { slug: "baseline", areaKm2: 142.0 },
  TEHRI: { slug: "baseline", areaKm2: 142.0 },
  TEHRI_DAM: { slug: "baseline", areaKm2: 142.0 },
  "TEHRI DAM": { slug: "baseline", areaKm2: 142.0 },
  BHAKRA: { slug: "bhakra", areaKm2: 184.5 },
  "BHAKRA (BBMB)": { slug: "bhakra", areaKm2: 184.5 },
  BBMB: { slug: "bhakra", areaKm2: 184.5 },
  GJ04VH0630: { slug: "sardar_sarovar", areaKm2: 158.5987 },
  SARDAR_SAROVAR: { slug: "sardar_sarovar", areaKm2: 158.5987 },
  "SARDAR SAROVAR": { slug: "sardar_sarovar", areaKm2: 158.5987 },
  OR10HH0003: { slug: "hirakud", areaKm2: 159.2038 },
  HIRAKUD: { slug: "hirakud", areaKm2: 159.2038 },
  TN12HH0005: { slug: "mettur", areaKm2: 167.458 },
  METTUR: { slug: "mettur", areaKm2: 167.458 },
};

export function resolveDamConfig(damId: string, damName?: string) {
  const normalize = (v: string) => v.trim().toUpperCase().replace(/[-_]+/g, " ");
  const candidates = [damId, damName ?? ""]
    .map((v) => v.trim().toUpperCase())
    .filter(Boolean);

  for (const key of candidates) {
    if (DAM_CONFIG[key]) return DAM_CONFIG[key];
    const norm = normalize(key);
    if (DAM_CONFIG[norm]) return DAM_CONFIG[norm];
  }

  for (const key of candidates) {
    const norm = normalize(key);
    if (norm.includes("SARDAR") || norm.includes("GJ04VH0630")) return DAM_CONFIG.SARDAR_SAROVAR;
    if (norm.includes("HIRAKUD") || norm.includes("OR10HH0003")) return DAM_CONFIG.HIRAKUD;
    if (norm.includes("METTUR") || norm.includes("TN12HH0005")) return DAM_CONFIG.METTUR;
    if (norm.includes("BHAKRA") || norm.includes("BBMB")) return DAM_CONFIG.BHAKRA;
    if (norm.includes("TEHRI") || norm.includes("BASELINE")) return DAM_CONFIG.BASELINE;
  }

  throw new Error(`Unmapped dam identifier: ${damId} (${damName ?? ""})`);
}

function isDryFeature(props: Record<string, unknown> | undefined): boolean {
  if (!props) return false;
  return (
    Boolean(props.dry_path) ||
    Boolean(props.flood_aware) ||
    props.route_type === "flood_aware_dry" ||
    props.route_type === "flood_aware"
  );
}

async function fetchJsonSafe(url: string): Promise<GeoJsonFeatureCollection | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as GeoJsonFeatureCollection;
  } catch {
    return null;
  }
}

export async function safeFetchImpactSummary(
  damId: string,
  apiBase = "",
  damName?: string
): Promise<DamFallbackBundle> {
  const cfg = resolveDamConfig(damId, damName);
  const basePath = `/results/simulations/${cfg.slug}/impact`;
  const cleanBase = apiBase.replace(/\/+$/, "").replace(/\/api$/, "");

  const [flood, roads, settlements, routes] = await Promise.all([
    fetchJsonSafe(`${basePath}/flood_extent.geojson`),
    fetchJsonSafe(`${basePath}/roads_impact.geojson`),
    fetchJsonSafe(`${basePath}/settlements_impact.geojson`),
    fetchJsonSafe(`${basePath}/evacuation_routes.geojson`),
  ]);

  if (cleanBase && !cleanBase.includes("127.0.0.1") && !cleanBase.includes("localhost")) {
    try {
      const res = await fetch(`${cleanBase}/api/impact/summary?dam_id=${encodeURIComponent(damId)}`);
      if (res.ok) {
        const data = (await res.json()) as ImpactSummary;
        return {
          summary: { ...data, source: "api" },
          fromFallback: false,
          layers: { flood, roads, settlements, routes },
        };
      }
    } catch {
      // Fall through to bundled GeoJSON snapshot
    }
  }

  const roadFeats = Array.isArray(roads?.features) ? roads.features : [];
  const settlementFeats = Array.isArray(settlements?.features) ? settlements.features : [];
  const routeFeats = Array.isArray(routes?.features) ? routes.features : [];

  const dryFeats = routeFeats.filter((f) => isDryFeature(f.properties));
  const stdFeats = routeFeats.filter((f) => f.properties?.route_type === "standard_dijkstra");
  const dryEdges = dryFeats.reduce((acc, f) => {
    const n = Number(f.properties?.edges);
    return acc + (Number.isFinite(n) && n > 0 ? n : 1);
  }, 0);

  return {
    fromFallback: true,
    layers: { flood, roads, settlements, routes },
    summary: {
      dam_id: damId,
      total_roads: roadFeats.length,
      affected_roads: roadFeats.filter((f) => Boolean(f.properties?.flooded)).length,
      total_settlements: settlementFeats.length,
      affected_settlements: settlementFeats.filter((f) => Boolean(f.properties?.flooded)).length,
      standard_route_edges: stdFeats.length,
      flood_aware_route_edges: dryEdges,
      dry_path_exists: dryEdges > 0,
      affected_area_km2: cfg.areaKm2,
      source: "static_fallback",
    },
  };
}
