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

const DAM_SLUGS: Record<string, { slug: string; areaKm2: number }> = {
  TEHRI: { slug: "baseline", areaKm2: 142.0 },
  BHAKRA: { slug: "bhakra", areaKm2: 184.5 },
  BBMB: { slug: "bhakra", areaKm2: 184.5 },
  GJ04VH0630: { slug: "sardar_sarovar", areaKm2: 158.5987 },
  OR10HH0003: { slug: "hirakud", areaKm2: 159.2038 },
  TN12HH0005: { slug: "mettur", areaKm2: 167.458 },
};

function isDryFeature(props: Record<string, unknown> | undefined): boolean {
  if (!props) return false;
  return (
    Boolean(props.dry_path) ||
    Boolean(props.flood_aware) ||
    props.route_type === "flood_aware_dry" ||
    props.route_type === "flood_aware"
  );
}

export async function safeFetchImpactSummary(
  damId: string,
  apiBase = ""
): Promise<{ summary: ImpactSummary; fromFallback: boolean }> {
  const cleanBase = apiBase.replace(/\/$/, "");
  try {
    const res = await fetch(`${cleanBase}/api/impact/summary?dam_id=${encodeURIComponent(damId)}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as ImpactSummary;
    return { summary: { ...data, source: "api" }, fromFallback: false };
  } catch {
    const meta = DAM_SLUGS[damId];
    if (!meta) {
      throw new Error("Backend returned an error. Is FastAPI running on port 8000?");
    }

    const basePath = `/results/simulations/${meta.slug}/impact`;
    const [roadsRes, settlementsRes, routesRes] = await Promise.all([
      fetch(`${basePath}/roads_impact.geojson`),
      fetch(`${basePath}/settlements_impact.geojson`),
      fetch(`${basePath}/evacuation_routes.geojson`),
    ]);

    const roadsJson = roadsRes.ok ? await roadsRes.json() : { features: [] };
    const settlementsJson = settlementsRes.ok ? await settlementsRes.json() : { features: [] };
    const routesJson = routesRes.ok ? await routesRes.json() : { features: [] };

    const roads = Array.isArray(roadsJson.features) ? roadsJson.features : [];
    const settlements = Array.isArray(settlementsJson.features) ? settlementsJson.features : [];
    const routes = Array.isArray(routesJson.features) ? routesJson.features : [];

    const dryFeatures = routes.filter((f: { properties?: Record<string, unknown> }) =>
      isDryFeature(f.properties)
    );
    const stdFeatures = routes.filter(
      (f: { properties?: Record<string, unknown> }) => f.properties?.route_type === "standard_dijkstra"
    );

    const dryEdges = dryFeatures.reduce((sum: number, f: { properties?: Record<string, unknown> }) => {
      const edges = Number(f.properties?.edges);
      return sum + (Number.isFinite(edges) && edges > 0 ? edges : 1);
    }, 0);

    return {
      fromFallback: true,
      summary: {
        dam_id: damId,
        total_roads: roads.length,
        affected_roads: roads.filter((f: { properties?: Record<string, unknown> }) => Boolean(f.properties?.flooded)).length,
        total_settlements: settlements.length,
        affected_settlements: settlements.filter((f: { properties?: Record<string, unknown> }) => Boolean(f.properties?.flooded)).length,
        standard_route_edges: stdFeatures.length,
        flood_aware_route_edges: dryEdges,
        dry_path_exists: dryEdges > 0,
        affected_area_km2: meta.areaKm2,
        source: "static_fallback",
      },
    };
  }
}
