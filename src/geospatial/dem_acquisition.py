from pathlib import Path
import time
import math
import requests
import yaml


COPERNICUS_S3_BASE = "https://copernicus-dem-30m.s3.amazonaws.com"


def tile_name_for_coord(lat: float, lon: float) -> str:
    """Return the Copernicus GLO-30 1x1 degree tile name for a lat/lon point."""
    lat_deg = math.floor(lat)
    lon_deg = math.floor(lon)
    lat_prefix = "N" if lat_deg >= 0 else "S"
    lon_prefix = "E" if lon_deg >= 0 else "W"
    return f"Copernicus_DSM_COG_10_{lat_prefix}{abs(lat_deg):02d}_00_{lon_prefix}{abs(lon_deg):03d}_00_DEM"


def download_dem(config_path: str = "config/scenario.yaml", force: bool = False) -> Path:
    """Download and cache the Copernicus GLO-30 DEM tile covering the study bbox."""
    with open(config_path, "r") as f:
        cfg = yaml.safe_load(f)

    west, south, east, north = cfg["location"]["bbox_wgs84"]
    raw_path = Path(cfg["dem"]["raw_path"])
    raw_path.parent.mkdir(parents=True, exist_ok=True)

    if raw_path.exists() and not force:
        size_mb = raw_path.stat().st_size / (1024 * 1024)
        print(f"[CACHE HIT] DEM already exists at {raw_path} ({size_mb:.2f} MB). Skipping download.")
        return raw_path

    # Check corners fall inside the same 1x1 tile for this single-tile downloader
    sw_tile = tile_name_for_coord(south, west)
    ne_tile = tile_name_for_coord(north, east)
    if sw_tile != ne_tile:
        raise ValueError(f"Bounding box spans multiple tiles ({sw_tile} vs {ne_tile}). Mosaic logic needed.")

    url = f"{COPERNICUS_S3_BASE}/{sw_tile}/{sw_tile}.tif"
    print(f"[DOWNLOADING] {url}")

    t0 = time.perf_counter()
    with requests.get(url, stream=True, timeout=60) as r:
        r.raise_for_status()
        with open(raw_path, "wb") as out:
            for chunk in r.iter_content(chunk_size=1024 * 1024):
                if chunk:
                    out.write(chunk)

    elapsed = time.perf_counter() - t0
    size_mb = raw_path.stat().st_size / (1024 * 1024)
    print(f"[DONE] Saved {raw_path} ({size_mb:.2f} MB) in {elapsed:.2f}s.")
    return raw_path


if __name__ == "__main__":
    download_dem()
