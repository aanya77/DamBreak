from pathlib import Path
import re
import numpy as np
import rasterio
import matplotlib.pyplot as plt
import yaml


def load_ascii_grid(path: Path) -> np.ndarray:
    """Read a LISFLOOD-FP ASCII raster (.wd) into a 2D float32 numpy array."""
    with open(path, "r") as f:
        header = {}
        for _ in range(6):
            line = f.readline().strip().split()
            header[line[0].lower()] = float(line[1])
        data = np.loadtxt(f, dtype=np.float32)

    nodata = header.get("nodata_value", -9999.0)
    data = np.where(data == nodata, np.nan, data)
    return data


def parse_simulation_results(config_path: str = "config/scenario.yaml") -> None:
    """Parse LISFLOOD-FP .wd outputs into max depth, arrival time, and summary maps."""
    with open(config_path, "r") as f:
        cfg = yaml.safe_load(f)

    out_dir = Path(cfg["simulation"]["output_dir"])
    sim_name = cfg["simulation"]["sim_name"]
    saveint = float(cfg["simulation"]["saveint_sec"])
    threshold = float(cfg["simulation"]["flood_depth_threshold_m"])
    dem_tif = Path(cfg["dem"]["processed_tif"])

    pattern = re.compile(rf"^{re.escape(sim_name)}-(\d+)\.wd$")
    wd_files = []
    for p in out_dir.iterdir():
        m = pattern.match(p.name)
        if m:
            wd_files.append((int(m.group(1)), p))
    wd_files.sort(key=lambda x: x[0])

    if not wd_files:
        raise FileNotFoundError(f"No {sim_name}-XXXX.wd files found in {out_dir}")

    print(f"[PARSING] Found {len(wd_files)} water-depth snapshots in {out_dir}")

    with rasterio.open(dem_tif) as src:
        meta = src.meta.copy()
        cell_area_m2 = abs(src.transform.a * src.transform.e)

    max_depth = None
    arrival_time = None

    for step_idx, path in wd_files:
        depth = load_ascii_grid(path)
        t_sec = step_idx * saveint

        if max_depth is None:
            max_depth = np.zeros_like(depth, dtype=np.float32)
            arrival_time = np.full_like(depth, np.nan, dtype=np.float32)

        valid = ~np.isnan(depth)
        max_depth = np.where(valid & (depth > max_depth), depth, max_depth)

        newly_wet = valid & (depth >= threshold) & np.isnan(arrival_time)
        arrival_time[newly_wet] = t_sec

    wet_mask = max_depth >= threshold
    wet_cells = int(np.sum(wet_mask))
    flood_area_km2 = (wet_cells * cell_area_m2) / 1e6
    peak_depth_m = float(np.nanmax(max_depth))

    meta.update({"dtype": "float32", "nodata": -9999.0, "count": 1})

    max_depth_tif = out_dir / "max_depth.tif"
    arrival_tif = out_dir / "arrival_time_sec.tif"

    with rasterio.open(max_depth_tif, "w", **meta) as dst:
        dst.write(np.where(np.isnan(max_depth), -9999.0, max_depth).astype(np.float32), 1)

    with rasterio.open(arrival_tif, "w", **meta) as dst:
        dst.write(np.where(np.isnan(arrival_time), -9999.0, arrival_time).astype(np.float32), 1)

    print(f"[RESULTS] Real LISFLOOD-FP outputs (threshold >= {threshold} m):")
    print(f"  Wet cells       : {wet_cells:,}")
    print(f"  Flooded area    : {flood_area_km2:.3f} km^2")
    print(f"  Peak water depth: {peak_depth_m:.2f} m")
    print(f"  Saved GeoTIFFs  : {max_depth_tif}, {arrival_tif}")

    plot_path = Path("results/maps/tehri_flood_results.png")
    plot_path.parent.mkdir(parents=True, exist_ok=True)

    fig, axes = plt.subplots(1, 2, figsize=(13, 6))

    d_plot = np.where(wet_mask, max_depth, np.nan)
    im0 = axes[0].imshow(d_plot, cmap="Blues")
    plt.colorbar(im0, ax=axes[0], label="Max Water Depth (m)")
    axes[0].set_title("Max Flood Depth (Hypothetical Scenario)")
    axes[0].set_xlabel("Column (30m pixels)")
    axes[0].set_ylabel("Row (30m pixels)")

    im1 = axes[1].imshow(arrival_time / 60.0, cmap="plasma_r")
    plt.colorbar(im1, ax=axes[1], label="Arrival Time (minutes)")
    axes[1].set_title(f"Flood Arrival Time (>= {threshold} m)")
    axes[1].set_xlabel("Column (30m pixels)")
    axes[1].set_ylabel("Row (30m pixels)")

    plt.tight_layout()
    plt.savefig(plot_path, dpi=150)
    plt.close()
    print(f"  Saved Plot      : {plot_path}")


if __name__ == "__main__":
    parse_simulation_results()
