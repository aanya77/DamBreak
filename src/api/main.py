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


@app.get("/api/flood/extent")
def get_flood_extent():
    return load_geojson(IMPACT_DIR / "flood_extent.geojson")


@app.get("/api/impact/roads")
def get_roads_impact():
    return load_geojson(IMPACT_DIR / "roads_impact.geojson")


@app.get("/api/impact/settlements")
def get_settlements_impact():
    return load_geojson(IMPACT_DIR / "settlements_impact.geojson")


@app.get("/api/routes/evacuation")
def get_evacuation_routes():
    return load_geojson(IMPACT_DIR / "evacuation_routes.geojson")


@app.get("/api/impact/summary")
def get_impact_summary():
    roads = load_geojson(IMPACT_DIR / "roads_impact.geojson")["features"]
    settlements = load_geojson(IMPACT_DIR / "settlements_impact.geojson")["features"]
    routes = load_geojson(IMPACT_DIR / "evacuation_routes.geojson")["features"]

    affected_roads = sum(1 for f in roads if f["properties"].get("flooded"))
    affected_settlements = sum(1 for f in settlements if f["properties"].get("flooded"))
    std_route = [f for f in routes if f["properties"].get("route_type") == "standard_dijkstra"]
    safe_route = [f for f in routes if f["properties"].get("route_type") == "flood_aware"]

    return {
        "total_roads": len(roads),
        "affected_roads": affected_roads,
        "total_settlements": len(settlements),
        "affected_settlements": affected_settlements,
        "standard_route_edges": len(std_route),
        "flood_aware_route_edges": len(safe_route),
        "dry_path_exists": len(safe_route) > 0,
    }


@app.get("/api/benchmarks/spatial")
def get_spatial_benchmark():
    if not BENCHMARK_CSV.exists():
        raise HTTPException(status_code=404, detail="spatial_benchmark.csv not found")
    df = pd.read_csv(BENCHMARK_CSV)
    return df.to_dict(orient="records")


# --- Multi-dam scenario registry ---
@app.get("/api/dams")
def list_dams():
    from pathlib import Path
    import yaml

    scenarios_dir = Path("config/scenarios")
    dams = []
    if scenarios_dir.exists():
        for path in sorted(scenarios_dir.glob("*.yaml")):
            data = yaml.safe_load(path.read_text()) or {}
            sim_dir = Path(data.get("simulation", {}).get("output_dir", ""))
            dams.append({
                "id": data.get("id", path.stem),
                "name": data.get("name", path.stem.title()),
                "river": data.get("river", "Unknown"),
                "state": data.get("state", "India"),
                "latitude": data.get("latitude"),
                "longitude": data.get("longitude"),
                "target_crs": data.get("target_crs"),
                "bbox_wgs84": data.get("bbox_wgs84"),
                "height_m": data.get("height_m"),
                "status": "simulated" if sim_dir.exists() and any(sim_dir.iterdir()) else data.get("status", "indexed"),
            })
    return {"count": len(dams), "dams": dams}
