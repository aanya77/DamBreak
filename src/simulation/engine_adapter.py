from pathlib import Path
import subprocess
import time
import yaml
from pyproj import Transformer
import rasterio


def generate_bdy_file(bdy_path: Path, cfg: dict) -> str:
    """Create a hypothetical triangular inflow hydrograph (.bdy) for LISFLOOD-FP."""
    b = cfg["breach_assumptions"]
    sim_time = float(cfg["simulation"]["sim_time_sec"])
    peak_q = float(b["peak_discharge_m3s"])
    t_peak = float(b["time_to_peak_sec"])
    t_end = float(b["recession_time_sec"])
    bdy_name = "breach_inflow"

    # Build time-discharge pairs (time in seconds, discharge in m^3/s)
    points = [
        (0.0, 0.0),
        (t_peak, peak_q),
        (t_end, 0.0),
    ]
    if sim_time > t_end:
        points.append((sim_time, 0.0))

    with open(bdy_path, "w") as f:
        f.write(f"# Hypothetical triangular breach hydrograph for research prototype\n")
        f.write(f"{bdy_name}\n")
        f.write(f"{len(points)} seconds\n")
        for q_time, q_val in points:
            f.write(f"{q_val:.2f}\t{q_time:.2f}\n")

    return bdy_name


def generate_bci_file(bci_path: Path, cfg: dict, bdy_name: str) -> tuple[float, float]:
    """Create boundary condition index (.bci) placing a point source at the dam location."""
    lat = float(cfg["location"]["latitude"])
    lon = float(cfg["location"]["longitude"])
    target_crs = cfg["location"]["target_crs"]
    dem_tif = Path(cfg["dem"]["processed_tif"])

    transformer = Transformer.from_crs("EPSG:4326", target_crs, always_xy=True)
    x_utm, y_utm = transformer.transform(lon, lat)

    # Verify the dam coordinate falls inside the processed DEM bounds
    with rasterio.open(dem_tif) as src:
        b = src.bounds
        if not (b.left <= x_utm <= b.right and b.bottom <= y_utm <= b.top):
            raise ValueError(
                f"Dam point ({x_utm:.1f}, {y_utm:.1f}) is outside DEM bounds "
                f"[{b.left:.1f}, {b.bottom:.1f}, {b.right:.1f}, {b.top:.1f}]."
            )

    with open(bci_path, "w") as f:
        f.write(f"P\t{x_utm:.2f}\t{y_utm:.2f}\tQVAR\t{bdy_name}\n")

    return x_utm, y_utm


def generate_par_file(par_path: Path, cfg: dict, bci_path: Path, bdy_path: Path, out_dir: Path) -> None:
    """Create the main LISFLOOD-FP parameter file (.par)."""
    sim = cfg["simulation"]
    dem_asc = Path(cfg["dem"]["processed_asc"]).resolve()

    lines = [
        f"DEMfile         {dem_asc}",
        f"resroot         {sim['sim_name']}",
        f"dirroot         {out_dir.resolve()}",
        f"sim_time        {float(sim['sim_time_sec']):.1f}",
        f"initial_tstep   {float(sim['initial_tstep_sec']):.2f}",
        f"massint         {float(sim['massint_sec']):.1f}",
        f"saveint         {float(sim['saveint_sec']):.1f}",
        f"fpfric          {float(sim['fpfric']):.4f}",
        f"bcifile         {bci_path.resolve()}",
        f"bdyfile         {bdy_path.resolve()}",
        f"depthoff        ",  # We'll control outputs cleanly
    ]

    # Remove depthoff so LISFLOOD-FP writes water depth (.wd) raster snapshots
    lines = [ln for ln in lines if not ln.startswith("depthoff")]

    if sim.get("solver", "acceleration").lower() == "acceleration":
        lines.append("acceleration")

    with open(par_path, "w") as f:
        f.write("\n".join(lines) + "\n")


def run_simulation(config_path: str = "config/scenario.yaml") -> None:
    """Generate LISFLOOD-FP inputs and execute the solver."""
    with open(config_path, "r") as f:
        cfg = yaml.safe_load(f)

    exe = Path(cfg["simulation"]["executable"]).resolve()
    if not exe.exists():
        raise FileNotFoundError(f"LISFLOOD-FP executable not found at {exe}")

    out_dir = Path(cfg["simulation"]["output_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)

    sim_name = cfg["simulation"]["sim_name"]
    bdy_path = out_dir / f"{sim_name}.bdy"
    bci_path = out_dir / f"{sim_name}.bci"
    par_path = out_dir / f"{sim_name}.par"

    bdy_name = generate_bdy_file(bdy_path, cfg)
    x_utm, y_utm = generate_bci_file(bci_path, cfg, bdy_name)
    generate_par_file(par_path, cfg, bci_path, bdy_path, out_dir)

    print(f"[SETUP] Dam point source at UTM ({x_utm:.1f}, {y_utm:.1f})")
    print(f"[SETUP] Generated: {par_path}, {bci_path}, {bdy_path}")
    print(f"[RUNNING] {exe} {par_path}")

    t0 = time.perf_counter()
    proc = subprocess.run(
        [str(exe), str(par_path.resolve())],
        capture_output=True,
        text=True,
    )
    elapsed = time.perf_counter() - t0

    log_path = out_dir / "solver.log"
    with open(log_path, "w") as f:
        f.write("=== STDOUT ===\n" + proc.stdout + "\n=== STDERR ===\n" + proc.stderr)

    print(f"[EXIT CODE] {proc.returncode} | Runtime: {elapsed:.2f}s | Log: {log_path}")
    if proc.returncode != 0:
        print("--- STDERR ---")
        print(proc.stderr[-1000:])
        print("--- STDOUT ---")
        print(proc.stdout[-1000:])
    else:
        outputs = sorted(p.name for p in out_dir.iterdir() if p.is_file())
        print(f"[OUTPUTS] {len(outputs)} files in {out_dir}:")
        for name in outputs[:15]:
            print(f"  - {name}")


if __name__ == "__main__":
    run_simulation()
