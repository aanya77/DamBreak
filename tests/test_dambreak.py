import pytest
from shapely.geometry import Point, Polygon
from fastapi.testclient import TestClient

from src.routing.evacuation import dijkstra_shortest_path
from src.benchmarking.spatial_benchmark import brute_force_query, strtree_query
from src.api.main import app


def test_dijkstra_shortest_path():
    # Simple synthetic graph: 1 -> 2 -> 4 costs 3, 1 -> 3 -> 4 costs 10
    adj = {
        1: [(2, 1.0, False), (3, 5.0, False)],
        2: [(4, 2.0, False)],
        3: [(4, 5.0, False)],
        4: [],
    }
    path, dist = dijkstra_shortest_path(adj, 1, 4)
    assert path == [1, 2, 4]
    assert dist == pytest.approx(3.0)


def test_dijkstra_unreachable():
    adj = {1: [(2, 1.0, False)], 2: [], 3: []}
    path, dist = dijkstra_shortest_path(adj, 1, 3)
    assert path is None
    assert dist == float("inf")


def test_spatial_query_equivalence():
    polys = [
        Polygon([(0, 0), (10, 0), (10, 10), (0, 10)]),
        Polygon([(20, 20), (30, 20), (30, 30), (20, 30)]),
    ]
    pts = [Point(5, 5), Point(15, 15), Point(25, 25), Point(-1, -1)]
    bf_hits = brute_force_query(pts, polys)
    rt_hits = strtree_query(pts, polys)
    assert bf_hits == rt_hits == {0, 2}


def test_api_root_and_summary():
    client = TestClient(app)
    r_root = client.get("/")
    assert r_root.status_code == 200
    assert r_root.json()["project"] == "DamBreak"

    r_sum = client.get("/api/impact/summary")
    assert r_sum.status_code == 200
    data = r_sum.json()
    assert data["total_roads"] > 0
    assert data["total_settlements"] > 0
