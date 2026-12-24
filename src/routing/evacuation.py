from pathlib import Path
import heapq
import math
import time
import geopandas as gpd
import pandas as pd


def dijkstra_shortest_path(adj: dict, start, goal):
    """Custom Dijkstra's algorithm using a min-heap priority queue."""
    pq = [(0.0, start)]
    dist = {start: 0.0}
    prev = {}
    visited = set()

    while pq:
        cost, u = heapq.heappop(pq)
        if u in visited:
            continue
        visited.add(u)
        if u == goal:
            break
        for v, weight, _ in adj.get(u, []):
            new_cost = cost + weight
            if new_cost < dist.get(v, float("inf")):
                dist[v] = new_cost
                prev[v] = u
                heapq.heappush(pq, (new_cost, v))

    if goal not in dist:
        return None, float("inf")

    path = []
    cur = goal
    while cur is not None:
        path.append(cur)
        cur = prev.get(cur)
    path.reverse()
    return path, dist[goal]


def build_graph(roads_gdf: gpd.GeoDataFrame, avoid_flooded: bool = False):
    """Build adjacency list from GeoDataFrame of OSM road edges."""
    adj = {}
    edge_lookup = {}

    for _, row in roads_gdf.iterrows():
        u, v = int(row["u"]), int(row["v"])
        length = float(row["length"]) if pd.notna(row["length"]) else float(row.geometry.length)
        flooded = bool(row["flooded"]) if pd.notna(row["flooded"]) else False

        if avoid_flooded and flooded:
            # Skip flooded segments to enforce conservative flood-aware routing
            continue

        adj.setdefault(u, []).append((v, length, flooded))
        adj.setdefault(v, []).append((u, length, flooded))
        edge_lookup[(u, v)] = row
        edge_lookup[(v, u)] = row

    return adj, edge_lookup


def path_to_geodataframe(path, edge_lookup, label: str, crs):
    """Convert a node path into a GeoDataFrame of LineStrings with flood metadata."""
    records = []
    for i in range(len(path) - 1):
        row = edge_lookup.get((path[i], path[i + 1]))
        if row is not None:
            records.append({
                "route_type": label,
                "u": path[i],
                "v": path[i + 1],
                "length_m": float(row["length"]) if pd.notna(row["length"]) else float(row.geometry.length),
                "flooded": bool(row["flooded"]) if pd.notna(row["flooded"]) else False,
                "geometry": row.geometry,
            })
    return gpd.GeoDataFrame(records, crs=crs)


def run_routing_analysis(
    impact_dir: Path = Path("results/simulations/baseline/impact"),
    out_path: Path | None = None,
):
    roads_path = Path(impact_dir) / "roads_impact.geojson"
    roads_gdf = gpd.read_file(roads_path)
    crs = roads_gdf.crs

    adj_std, lookup_std = build_graph(roads_gdf, avoid_flooded=False)
    adj_safe, lookup_safe = build_graph(roads_gdf, avoid_flooded=True)

    # Pick a flooded origin node (near the river valley) and a dry destination node (higher ground)
    flooded_edges = roads_gdf[roads_gdf["flooded"] == True]
    dry_edges = roads_gdf[roads_gdf["flooded"] == False]

    if flooded_edges.empty or dry_edges.empty:
        print("[WARN] Road network does not have both flooded and dry edges to compare.")
        return

    origin = int(flooded_edges.iloc[0]["u"])
    # Choose a dry destination far from the origin that is reachable in the standard graph
    best_dest = None
    best_len = -1.0
    for candidate in dry_edges["v"].unique():
        candidate = int(candidate)
        if candidate == origin:
            continue
        p, d = dijkstra_shortest_path(adj_std, origin, candidate)
        if p is not None and d > best_len:
            best_len = d
            best_dest = candidate

    if best_dest is None:
        print("[WARN] Could not find a reachable dry destination node.")
        return

    t0 = time.perf_counter()
    std_path, std_dist = dijkstra_shortest_path(adj_std, origin, best_dest)
    t_std = time.perf_counter() - t0

    t0 = time.perf_counter()
    safe_path, safe_dist = dijkstra_shortest_path(adj_safe, origin, best_dest)
    t_safe = time.perf_counter() - t0

    std_gdf = path_to_geodataframe(std_path, lookup_std, "standard_dijkstra", crs)
    std_flooded_segs = int(std_gdf["flooded"].sum())

    print(f"[ROUTING] Origin node={origin} -> Destination node={best_dest}")
    print(
        f"  Standard Dijkstra : dist={std_dist:.1f} m | edges={len(std_gdf)} | "
        f"flooded_edges={std_flooded_segs} | time={t_std*1000:.3f} ms"
    )

    out_frames = [std_gdf]
    if safe_path is not None:
        safe_gdf = path_to_geodataframe(safe_path, lookup_safe, "flood_aware", crs)
        print(
            f"  Flood-Aware Route : dist={safe_dist:.1f} m | edges={len(safe_gdf)} | "
            f"flooded_edges=0 | time={t_safe*1000:.3f} ms"
        )
        out_frames.append(safe_gdf)
    else:
        print("  Flood-Aware Route : NO completely dry path exists from this origin node.")

    combined = gpd.GeoDataFrame(pd.concat(out_frames, ignore_index=True), crs=crs)
    out_path = Path(out_path) if out_path is not None else Path(impact_dir) / "evacuation_routes.geojson"
    combined.to_file(out_path, driver="GeoJSON")
    print(f"[DONE] Saved routes to {out_path}")


if __name__ == "__main__":
    run_routing_analysis()
