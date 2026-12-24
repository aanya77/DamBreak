from pathlib import Path
import time
import numpy as np
import rasterio
from rasterio.mask import mask
from rasterio.warp import calculate_default_transform, reproject, Resampling
from shapely.geometry import box
import matplotlib.pyplot as plt
import yaml


NODATA_VAL = -9999.0


def process_dem(config_path: str = "config/scenario.yaml") -> None:
    """Crop, reproject to UTM (meters), export GeoTIFF + ASCII grid, and plot terrain."""
    t0 = time.perf_counter()

    with open(config_path, "r") as f:
        cfg = yaml.safe_load(f)

    raw_path = Path(cfg["dem"]["raw_path"])
    out_tif = Path(cfg["dem"]["processed_tif"])
    out_asc = Path(cfg["dem"]["processed_asc"])
    target_crs = cfg["location"]["target_crs"]
    res_m = float(cfg["dem"]["target_resolution_m"])
    west, south, east, north = cfg["location"]["bbox_wgs84"]

    out_tif.parent.mkdir(parents=True, exist_ok=True)
    preview_path = Path("results/maps/tehri_dem_preview.png")
    preview_path.parent.mkdir(parents=True, exist_ok=True)

    # 1. Crop to study bounding box in WGS84
    bbox_geom = [box(west, south, east, north)]
    with rasterio.open(raw_path) as src:
        cropped, cropped_transform = mask(src, bbox_geom, crop=True, nodata=NODATA_VAL)
        src_crs = src.crs
        src_meta = src.meta.copy()

    # 2. Reproject cropped raster to target UTM CRS (square 30m cells)
    height, width = cropped.shape[1], cropped.shape[2]
    left, bottom, right, top = rasterio.transform.array_bounds(height, width, cropped_transform)
    dst_transform, dst_width, dst_height = calculate_default_transform(
        src_crs, target_crs, width, height, left, bottom, right, top, resolution=(res_m, res_m)
    )

    dst_data = np.full((dst_height, dst_width), NODATA_VAL, dtype=np.float32)
    reproject(
        source=cropped[0],
        destination=dst_data,
        src_transform=cropped_transform,
        src_crs=src_crs,
        dst_transform=dst_transform,
        dst_crs=target_crs,
        resampling=Resampling.bilinear,
        src_nodata=NODATA_VAL,
        dst_nodata=NODATA_VAL,
    )

    # Replace any NaN values with NODATA_VAL
    dst_data = np.where(np.isnan(dst_data), NODATA_VAL, dst_data)

    # 3. Save processed GeoTIFF
    out_meta = src_meta.copy()
    out_meta.update({
        "driver": "GTiff",
        "height": dst_height,
        "width": dst_width,
        "transform": dst_transform,
        "crs": target_crs,
        "dtype": "float32",
        "nodata": NODATA_VAL,
        "count": 1,
    })
    with rasterio.open(out_tif, "w", **out_meta) as dst:
        dst.write(dst_data, 1)

    # 4. Save ESRI ASCII Grid (.asc) for LISFLOOD-FP
    # Ensure exact square cellsize header for LISFLOOD-FP compatibility
    xllcorner = dst_transform.c
    yllcorner = dst_transform.f + dst_transform.e * dst_height
    with open(out_asc, "w") as f:
        f.write(f"ncols         {dst_width}\n")
        f.write(f"nrows         {dst_height}\n")
        f.write(f"xllcorner     {xllcorner:.6f}\n")
        f.write(f"yllcorner     {yllcorner:.6f}\n")
        f.write(f"cellsize      {res_m:.6f}\n")
        f.write(f"NODATA_value  {NODATA_VAL:.1f}\n")
        np.savetxt(f, dst_data, fmt="%.2f")

    # 5. Print elevation summary stats
    valid = dst_data[dst_data != NODATA_VAL]
    print(f"[DONE] Processed DEM in {time.perf_counter() - t0:.2f}s")
    print(f"  Grid size : {dst_width} x {dst_height} ({dst_width * dst_height:,} cells at {res_m:.0f}m)")
    print(f"  CRS       : {target_crs}")
    print(f"  Elevation : min={valid.min():.1f} m, max={valid.max():.1f} m, mean={valid.mean():.1f} m")
    print(f"  NoData %  : {100.0 * (dst_data.size - valid.size) / dst_data.size:.2f}%")
    print(f"  Saved TIF : {out_tif}")
    print(f"  Saved ASC : {out_asc}")

    # 6. Generate terrain preview plot
    plot_data = np.where(dst_data == NODATA_VAL, np.nan, dst_data)
    plt.figure(figsize=(8, 7))
    im = plt.imshow(plot_data, cmap="terrain")
    plt.colorbar(im, label="Elevation (m)")
    plt.title(f"Tehri Dam Study Area — Copernicus GLO-30 ({res_m:.0f}m, {target_crs})")
    plt.xlabel("Column (30m pixels)")
    plt.ylabel("Row (30m pixels)")
    plt.tight_layout()
    plt.savefig(preview_path, dpi=150)
    plt.close()
    print(f"  Saved Plot: {preview_path}")


if __name__ == "__main__":
    process_dem()
