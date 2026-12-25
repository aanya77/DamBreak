from pathlib import Path
import time
import numpy as np
import geopandas as gpd
import osmnx as ox
import rasterio
from rasterio.features import shapes
from shapely.geometry import shape
import yaml
ox.settings.requests_timeout = 60
ox.settings.log_console = True
ox.settings.use_cache = True
ox.settings.overpass_url = 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
ox.settings.timeout = 180


OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

def _ox_call_with_mirrors(fn, *args, **kwargs):
    last_err = None
    for url in OVERPASS_MIRRORS:
        ox.settings.overpass_url = url
        try:
            return fn(*args, **kwargs)
        except Exception as exc:
            last_err = exc
            print(f"[WARN] Overpass mirror failed ({url}): {exc}")
    raise last_err

def sample_raster_at_points(raster_path: Path, gdf_utm: gpd.GeoDataFrame) -> np.ndarray:
    """Sample a GeoTIFF at point geometries (or centroids of lines/polygons)."""
    if gdf_utm.empty:
        return np.array([], dtype=np.float32)
    coords = [(geom.centroid.x, geom.centroid.y) for geom in gdf_utm.geometry]
    with rasterio.open(raster_path) as src:
        vals = np.array([v[0] for v in src.sample(coords)], dtype=np.float32)
        nodata = src.nodata if src.nodata is not None else -9999.0
    return np.where(vals == nodata, np.nan, vals)

def run_impact_assessment(config_path: str='config/scenario.yaml') -> None:
    """Fetch OSM roads/settlements, intersect with flood raster, and export GeoJSON."""
    t0 = time.perf_counter()
    with open(config_path, 'r') as f:
        cfg = yaml.safe_load(f)
    loc = cfg.get('location') or cfg
    bbox = loc.get('bbox_wgs84') or cfg.get('bbox_wgs84')
    if not bbox:
        raise KeyError('Missing location.bbox_wgs84 in scenario config')
    west, south, east, north = bbox
    target_crs = cfg.get('location', cfg)['target_crs']
    out_dir = Path(cfg['simulation']['output_dir'])
    threshold = float(cfg['simulation']['flood_depth_threshold_m'])
    max_depth_tif = out_dir / 'max_depth.tif'
    arrival_tif = out_dir / 'arrival_time_sec.tif'
    cache_dir = Path('data/roads')
    cache_dir.mkdir(parents=True, exist_ok=True)
    dam_slug = str(cfg.get('dam_id') or cfg.get('id') or cfg.get('name') or 'dam').split('_')[0].lower()
    roads_cache = cache_dir / f'{dam_slug}_roads_utm.gpkg'
    places_cache = cache_dir / f'{dam_slug}_settlements_utm.gpkg'
    if roads_cache.exists():
        print(f'[CACHE HIT] Loading roads from {roads_cache}')
        roads_utm = gpd.read_file(roads_cache)
    else:
        print('[DOWNLOADING] OSM drivable road network for Tehri bbox...')
        G = _ox_call_with_mirrors(ox.graph_from_bbox, bbox=(west, south, east, north), network_type='drive')
        _, edges = ox.graph_to_gdfs(G)
        roads_utm = edges.reset_index().to_crs(target_crs)
        keep_cols = [c for c in ['u', 'v', 'key', 'name', 'highway', 'length', 'geometry'] if c in roads_utm.columns]
        roads_utm = roads_utm[keep_cols].copy()
        for col in ['name', 'highway']:
            if col in roads_utm.columns:
                roads_utm[col] = roads_utm[col].astype(str)
        roads_utm.to_file(roads_cache, driver='GPKG')
    if places_cache.exists():
        print(f'[CACHE HIT] Loading settlements from {places_cache}')
        places_utm = gpd.read_file(places_cache)
    else:
        print('[DOWNLOADING] OSM settlements for Tehri bbox...')
        tags = {'place': ['city', 'town', 'village', 'hamlet', 'suburb', 'locality', 'isolated_dwelling', 'neighbourhood']}
        places = _ox_call_with_mirrors(ox.features_from_bbox, bbox=(west, south, east, north), tags=tags)
        places_utm = places.reset_index().to_crs(target_crs)
        places_utm['geometry'] = places_utm.geometry.centroid
        keep_cols = [c for c in ['name', 'place', 'geometry'] if c in places_utm.columns]
        places_utm = places_utm[keep_cols].copy()
        if 'name' not in places_utm.columns:
            places_utm['name'] = 'Unnamed settlement'
        places_utm['name'] = places_utm['name'].fillna('Unnamed settlement').astype(str)
        places_utm['place'] = places_utm['place'].astype(str)
        places_utm.to_file(places_cache, driver='GPKG')
    with rasterio.open(max_depth_tif) as src:
        depth_arr = src.read(1)
        transform = src.transform
        crs = src.crs
    wet_mask = (depth_arr >= threshold).astype(np.uint8)
    flood_polys = [shape(geom) for geom, val in shapes(wet_mask, mask=wet_mask == 1, transform=transform) if val == 1]
    flood_gdf = gpd.GeoDataFrame(geometry=flood_polys, crs=crs)
    flood_union = flood_gdf.geometry.union_all()
    roads_utm['flooded'] = roads_utm.geometry.intersects(flood_union)
    roads_utm['est_depth_m'] = np.round(sample_raster_at_points(max_depth_tif, roads_utm), 2)
    roads_utm['est_arrival_min'] = np.round(sample_raster_at_points(arrival_tif, roads_utm) / 60.0, 1)
    places_utm['flooded'] = places_utm.geometry.intersects(flood_union)
    places_utm['est_depth_m'] = np.round(sample_raster_at_points(max_depth_tif, places_utm), 2)
    places_utm['est_arrival_min'] = np.round(sample_raster_at_points(arrival_tif, places_utm) / 60.0, 1)
    affected_roads = roads_utm[roads_utm['flooded']]
    affected_places = places_utm[places_utm['flooded']]
    export_dir = out_dir / 'impact'
    export_dir.mkdir(parents=True, exist_ok=True)
    flood_gdf.to_crs('EPSG:4326').to_file(export_dir / 'flood_extent.geojson', driver='GeoJSON')
    roads_utm.to_crs('EPSG:4326').to_file(export_dir / 'roads_impact.geojson', driver='GeoJSON')
    places_utm.to_crs('EPSG:4326').to_file(export_dir / 'settlements_impact.geojson', driver='GeoJSON')
    print(f'[DONE] Impact assessment completed in {time.perf_counter() - t0:.2f}s (model estimates only):')
    print(f'  Roads       : {len(affected_roads):,} / {len(roads_utm):,} segments intersect flood extent')
    print(f'  Settlements : {len(affected_places):,} / {len(places_utm):,} points intersect flood extent')
    if not affected_places.empty:
        print('  Affected settlements sample:')
        for _, row in affected_places.head(10).iterrows():
            print(f"    - {row['name']} ({row['place']}): depth~{row['est_depth_m']}m, arrival~{row['est_arrival_min']} min")
    print(f'  Exported GeoJSONs to {export_dir}/')
if __name__ == '__main__':
    run_impact_assessment()
