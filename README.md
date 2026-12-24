# DamBreak — Dam-Break Flood Simulation & Evacuation Analysis

A Python-based scientific computing, geospatial, and full-stack research prototype that models a hypothetical dam-break scenario at **Tehri Dam, Uttarakhand (Bhagirathi River)** using **LISFLOOD-FP 8.1.0**, **Copernicus GLO-30 DEM**, **OpenStreetMap**, custom **Dijkstra** routing, **STRtree** spatial indexing benchmarks, **FastAPI**, and **React + TypeScript + Leaflet**.

> **Disclaimer:** All breach parameters, flood extents, depths, arrival times, and evacuation routes in this repository are **hypothetical research estimates only**. They are not official forecasts, structural assessments, or emergency evacuation warnings.

## Architecture
1. **Geospatial Pipeline (`src/geospatial/`)**
   - Downloads & caches Copernicus GLO-30 DEM (`N30_00_E078_00`).
   - Crops to the Tehri bounding box `[78.44, 30.28, 78.55, 30.40]`, reprojects to **UTM Zone 44N (`EPSG:32644`)** at 30 m resolution (`364 × 453`, `164,892` cells), and exports GeoTIFF + ESRI ASCII Grid (`.asc`).
2. **Hydrodynamic Simulation (`src/simulation/`)**
   - `engine_adapter.py`: Generates `.bdy`, `.bci`, and `.par` inputs and runs compiled **LISFLOOD-FP 8.1.0** (`acceleration` solver, 1-hour hypothetical triangular hydrograph).
   - `result_parser.py`: Parses time-series `.wd` snapshots into `max_depth.tif`, `arrival_time_sec.tif`, and summary maps.
3. **Impact Assessment (`src/impact/assessment.py`)**
   - Fetches & caches OSM roads and settlements, intersects them with the vectorized flood extent (`>= 0.1 m`), and exports GeoJSON layers.
4. **Evacuation Routing (`src/routing/evacuation.py`)**
   - Custom **Dijkstra's algorithm** (`heapq`) comparing standard shortest-path routing against conservative flood-aware routing (blocking flooded segments).
5. **Spatial Indexing Benchmark (`src/benchmarking/spatial_benchmark.py`)**
   - Compares brute-force intersection vs. `shapely.strtree.STRtree` across `N = 100` to `10,000` points, asserting identical results.
6. **Backend & Frontend (`src/api/`, `frontend/`)**
   - **FastAPI** serves scenario config, GeoJSON overlays, impact summaries, and benchmark CSV data.
   - **React + TypeScript + Leaflet + Recharts** renders the interactive map, layer toggles, summary cards, and benchmark chart.

## Key Measured Results (Baseline Hypothetical Run)
- **Simulation:** `18,989` wet cells (`17.090 km²`), peak depth `445.10 m` at the inlet cell.
- **Impact Assessment:** `58 / 256` road segments and `5 / 134` settlements intersect the flood extent.
- **Evacuation Routing:** Origin `299478958` → Destination `10858711583`:
  - Standard Dijkstra: `31,527.8 m` (`13` edges, `7` flooded, `0.089 ms`).
  - Flood-Aware Route: No completely dry path exists (demonstrating network isolation).
- **Spatial Query Benchmark (`1` vectorized flood polygon, `N = 10,000`):**
  - Brute Force: `0.0430 s` | R-tree (`STRtree`): `0.0681 s` (`0.63×` speedup).

## Scientific Limitations & Honest Notes
- **DEM resolution:** 30 m Copernicus GLO-30 is a surface model (not bare-earth bathymetry), which introduces uncertainty in narrow Himalayan gorges.
- **Inlet pile-up:** Injecting a hypothetical `15,000 m³/s` point-source inflow into a single 30 m × 30 m cell produces an unrealistic localized peak depth (`445.10 m`). Distributed breach inflow across multiple cells would improve realism.
- **STRtree overhead:** Because the flood extent vectorized into a single polygon, R-tree lookup overhead slightly exceeded brute-force checking. Spatial indexing becomes strongly beneficial when querying hundreds or thousands of polygons.

## How to Run
```bash
# 1. Backend
source .venv/bin/activate
python -m src.geospatial.dem_acquisition
python -m src.geospatial.dem_processing
python -m src.simulation.engine_adapter
python -m src.simulation.result_parser
python -m src.impact.assessment
python -m src.benchmarking.spatial_benchmark
python -m src.routing.evacuation
python -m pytest -v
uvicorn src.api.main:app --reload --port 8000

# 2. Frontend (separate terminal)
cd frontend && /usr/bin/npm run dev
'''
