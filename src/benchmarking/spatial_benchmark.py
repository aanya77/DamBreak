from pathlib import Path
import time
import numpy as np
import pandas as pd
import geopandas as gpd
from shapely.geometry import Point
from shapely.strtree import STRtree
import matplotlib.pyplot as plt


def brute_force_query(points, flood_polys):
    """Check every point against every flood polygon (O(N * M))."""
    hits = set()
    for i, pt in enumerate(points):
        for poly in flood_polys:
            if poly.intersects(pt):
                hits.add(i)
                break
    return hits


def strtree_query(points, flood_polys):
    """Build an R-tree (STRtree) over flood polygons and query with points."""
    tree = STRtree(flood_polys)
    hits = set()
    for i, pt in enumerate(points):
        candidates = tree.query(pt)
        for idx in candidates:
            if flood_polys[idx].intersects(pt):
                hits.add(i)
                break
    return hits


def run_benchmark():
    flood_geojson = Path("results/simulations/baseline/impact/flood_extent.geojson")
    flood_gdf = gpd.read_file(flood_geojson).to_crs("EPSG:32644")
    flood_polys = list(flood_gdf.geometry)

    minx, miny, maxx, maxy = flood_gdf.total_bounds
    rng = np.random.default_rng(42)

    sizes = [100, 1000, 5000, 10000]
    rows = []

    print(f"[BENCHMARK] Using {len(flood_polys)} real flood-extent polygons from Tehri baseline")
    for n in sizes:
        xs = rng.uniform(minx, maxx, n)
        ys = rng.uniform(miny, maxy, n)
        points = [Point(x, y) for x, y in zip(xs, ys)]

        t0 = time.perf_counter()
        bf_hits = brute_force_query(points, flood_polys)
        bf_time = time.perf_counter() - t0

        t0 = time.perf_counter()
        rt_hits = strtree_query(points, flood_polys)
        rt_time = time.perf_counter() - t0

        assert bf_hits == rt_hits, f"Mismatch at N={n}: {len(bf_hits)} vs {len(rt_hits)}"
        speedup = bf_time / rt_time if rt_time > 0 else float("inf")

        rows.append({
            "num_points": n,
            "num_flood_polys": len(flood_polys),
            "matches_found": len(rt_hits),
            "brute_force_sec": round(bf_time, 5),
            "rtree_sec": round(rt_time, 5),
            "speedup_x": round(speedup, 2),
        })
        print(
            f"  N={n:>6,} | hits={len(rt_hits):>5,} | "
            f"brute_force={bf_time:.4f}s | rtree={rt_time:.4f}s | speedup={speedup:.2f}x"
        )

    out_dir = Path("results/benchmarks")
    out_dir.mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame(rows)
    csv_path = out_dir / "spatial_benchmark.csv"
    df.to_csv(csv_path, index=False)

    plt.figure(figsize=(8, 5))
    plt.plot(df["num_points"], df["brute_force_sec"], marker="o", label="Brute Force")
    plt.plot(df["num_points"], df["rtree_sec"], marker="s", label="R-tree (STRtree)")
    plt.xlabel("Number of Query Points (N)")
    plt.ylabel("Execution Time (seconds)")
    plt.title("Spatial Intersection Query: Brute Force vs. R-tree (STRtree)")
    plt.legend()
    plt.grid(True, alpha=0.3)
    plt.tight_layout()
    plot_path = out_dir / "spatial_benchmark.png"
    plt.savefig(plot_path, dpi=150)
    plt.close()

    print(f"[DONE] Saved CSV: {csv_path}")
    print(f"[DONE] Saved Plot: {plot_path}")


if __name__ == "__main__":
    run_benchmark()
