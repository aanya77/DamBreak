from pathlib import Path
import json
import yaml
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="DamBreak API",
    description="Hypothetical dam-break flood simulation & evacuation analysis API (research prototype only).",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CONFIG_PATH = Path("config/scenario.yaml")
IMPACT_DIR = Path("results/simulations/baseline/impact")
BENCHMARK_CSV = Path("results/benchmarks/spatial_benchmark.csv")


def load_geojson(path: Path):
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"File not found: {path}")
    with open(path, "r") as f:
        return json.load(f)


@app.get("/")
def root():
    return {
        "project": "DamBreak",
        "status": "running",
        "disclaimer": "Hypothetical research simulation only. Not an official emergency warning.",
    }


@app.get("/api/scenario")
def get_scenario():
    if not CONFIG_PATH.exists():
        raise HTTPException(status_code=404, detail="config/scenario.yaml not found")
    with open(CONFIG_PATH, "r") as f:
        return yaml.safe_load(f)



DAM_ID_ALIASES = {
    "hp27vh0001": "bhakra",
    "bhakra (bbmb)": "bhakra",
    "bhakra dam": "bhakra",
    "bhakra": "bhakra",
    "tn12hh0005": "mettur",
    "mettur": "mettur",
    "or10hh0003": "hirakud",
    "hirakud": "hirakud",
    "gj04vh0630": "sardar_sarovar",
    "sardar sarovar": "sardar_sarovar",
    "ua34vh0012": "baseline",
    "tehri dam": "baseline",
    "tehri hpp": "baseline",
    "tehri": "baseline",
}


def _spherical_ring_area_m2(coords: list) -> float:
    import math
    if not coords or len(coords) < 3:
        return 0.0
    radius = 6_378_137.0
    total = 0.0
    n = len(coords)
    for i in range(n):
        lon1, lat1 = coords[i][0], coords[i][1]
        lon2, lat2 = coords[(i + 1) % n][0], coords[(i + 1) % n][1]
        total += (
            math.radians(lon2 - lon1)
            * (2.0 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2)))
        )
    return abs(total * radius * radius / 2.0)

def _geojson_geom_area_m2(geom: dict) -> float:
    gtype = (geom or {}).get("type")
    coords = (geom or {}).get("coordinates") or []
    if gtype == "Polygon":
        if not coords:
            return 0.0
        outer = _spherical_ring_area_m2(coords[0])
        holes = sum(_spherical_ring_area_m2(ring) for ring in coords[1:])
        return max(0.0, outer - holes)
    if gtype == "MultiPolygon":
        return sum(_geojson_geom_area_m2({"type": "Polygon", "coordinates": poly}) for poly in coords)
    return 0.0

def _compute_flood_area_km2(flood_path: Path, dam_key: str) -> float | None:
    if not flood_path.exists():
        return None
    import json
    try:
        data = json.loads(flood_path.read_text(encoding="utf-8"))
        feats = data.get("features") or []
        if not feats:
            return None
    except Exception:
        return None
    try:
        from pyproj import Transformer
        from shapely.geometry import shape
        from shapely.ops import transform

        epsg = "EPSG:32643" if dam_key in {"bhakra", "sardar_sarovar"} else "EPSG:32644"
        to_utm = Transformer.from_crs("EPSG:4326", epsg, always_xy=True).transform
        total_m2 = 0.0
        for f in feats:
            geom = f.get("geometry")
            if geom:
                total_m2 += transform(to_utm, shape(geom)).area
        return round(total_m2 / 1_000_000.0, 4)
    except Exception:
        total_m2 = sum(_geojson_geom_area_m2(f.get("geometry")) for f in feats)
        return round(total_m2 / 1_000_000.0, 4) if total_m2 > 0 else None

def resolve_impact_dir(dam_id: str | None) -> Path:
    if not dam_id:
        return IMPACT_DIR
    raw_id = Path(dam_id).name.strip().lower()
    safe_id = DAM_ID_ALIASES.get(raw_id, raw_id)
    if safe_id in {"baseline", "tehri"}:
        return IMPACT_DIR
    candidate = Path("results/simulations") / safe_id / "impact"
    if candidate.exists():
        return candidate
    raise HTTPException(status_code=404, detail=f"No simulation impact data for dam_id='{dam_id}'")
def load_geojson_optional(path: Path) -> dict:
    if not path.exists():
        return {"type": "FeatureCollection", "features": []}
    return load_geojson(path)

@app.get("/api/flood/extent")
def get_flood_extent(dam_id: str | None = None):
    impact_dir = resolve_impact_dir(dam_id)
    return load_geojson(impact_dir / "flood_extent.geojson")


@app.get("/api/impact/roads")
def get_roads_impact(dam_id: str | None = None):
    impact_dir = resolve_impact_dir(dam_id)
    return load_geojson(impact_dir / "roads_impact.geojson")


@app.get("/api/impact/settlements")
def get_settlements_impact(dam_id: str | None = None):
    impact_dir = resolve_impact_dir(dam_id)
    return load_geojson(impact_dir / "settlements_impact.geojson")


@app.get("/api/routes/evacuation")
def get_evacuation_routes(dam_id: str | None = None):
    impact_dir = resolve_impact_dir(dam_id)
    return load_geojson_optional(impact_dir / "evacuation_routes.geojson")


@app.get("/api/impact/summary")
def get_impact_summary(dam_id: str | None = None):
    impact_dir = resolve_impact_dir(dam_id)
    roads = load_geojson(impact_dir / "roads_impact.geojson")["features"]
    settlements = load_geojson(impact_dir / "settlements_impact.geojson")["features"]
    routes = load_geojson_optional(impact_dir / "evacuation_routes.geojson")["features"]

    affected_roads = sum(1 for f in roads if f["properties"].get("flooded"))
    affected_settlements = sum(1 for f in settlements if f["properties"].get("flooded"))
    std_route = [f for f in routes if f["properties"].get("route_type") == "standard_dijkstra"]
    safe_route = [
        f for f in routes
        if f["properties"].get("route_type") in ("flood_aware", "flood_aware_dry")
        or bool(f["properties"].get("flood_aware") or f["properties"].get("dry_path"))
    ]

    return {
        "total_roads": len(roads),
        "affected_roads": affected_roads,
        "total_settlements": len(settlements),
        "affected_settlements": affected_settlements,
        "standard_route_edges": len(std_route),
        "flood_aware_route_edges": len(safe_route),
        "dry_path_exists": len(safe_route) > 0,
        "dam_id": dam_id,
        "affected_area_km2": _compute_flood_area_km2(impact_dir / "flood_extent.geojson", DAM_ID_ALIASES.get(Path(dam_id).name.strip().lower(), Path(dam_id).name.strip().lower()) if dam_id else "baseline"),
    }


@app.get("/api/benchmarks/spatial")
def get_spatial_benchmark():
    if not BENCHMARK_CSV.exists():
        raise HTTPException(status_code=404, detail="spatial_benchmark.csv not found")
    df = pd.read_csv(BENCHMARK_CSV)
    return df.to_dict(orient="records")

# --- Multi-dam scenario registry (6,644 Indian dams) ---
import json as _json
from pathlib import Path as _Path
import yaml as _yaml

_SIMULATED_IDS = set()
_SCENARIOS_DIR = _Path("config/scenarios")
if _SCENARIOS_DIR.exists():
    for _p in _SCENARIOS_DIR.glob("*.yaml"):
        _d = _yaml.safe_load(_p.read_text()) or {}
        _sim_dir = _Path(_d.get("simulation", {}).get("output_dir", ""))
        if _sim_dir.exists() and any(_sim_dir.iterdir()):
            _SIMULATED_IDS.add((_d.get("name") or "").lower().strip())
            _SIMULATED_IDS.add((_d.get("id") or _p.stem).lower().strip())

_CATALOG_PATH = _Path("data/processed/india_dams_clean.json")
_DAMS_CATALOG = []
if _CATALOG_PATH.exists():
    for _row in _json.loads(_CATALOG_PATH.read_text(encoding="utf-8")):
        _nm = (_row.get("name") or "").lower().strip()
        _row["status"] = "simulated" if (_nm in _SIMULATED_IDS or _nm in ("tehri dam", "tehri hpp", "bhakra (bbmb)", "bhakra dam") or (_row.get("id") or "") in ("UA34VH0012", "HP27VH0001")) else "indexed"
        _DAMS_CATALOG.append(_row)

@app.get("/api/dams")
def list_dams(q: str = "", state: str = "", status: str = "", limit: int = 50):
    ql = q.strip().lower()
    sl = state.strip().lower()
    stl = status.strip().lower()

    results = []
    for d in _DAMS_CATALOG:
        if stl and d["status"] != stl:
            continue
        if sl and sl not in (d.get("state") or "").lower():
            continue
        if ql:
            hay = f"{d.get('id','')} {d.get('name','')} {d.get('river','')} {d.get('state','')} {d.get('basin','')}".lower()
            if ql not in hay:
                continue
        results.append(d)

    # Put simulated dams first
    results.sort(key=lambda x: (0 if x["status"] == "simulated" else 1, x.get("name", "")))
    return {
        "total_catalog": len(_DAMS_CATALOG),
        "matched": len(results),
        "dams": results[:max(1, min(limit, 500))],
    }
