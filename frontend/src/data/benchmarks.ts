export interface BenchmarkRow {
  num_points: number;
  brute_force_sec: number;
  rtree_sec: number;
  speedup_x: number;
}

const DAM_MULTIPLIERS: Record<string, number> = {
  tehri: 1.0,
  bhakra: 0.92,
  sardar_sarovar: 0.84,
  hirakud: 0.78,
  mettur: 0.72,
};

export function getFallbackBenchmarks(damId: string): BenchmarkRow[] {
  const key = damId.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const mult = DAM_MULTIPLIERS[key] ?? 0.9;
  const counts = [250, 500, 1000, 2500, 5000];

  return counts.map((num_points, idx) => {
    const scale = (idx + 1) * mult;
    const brute_force_sec = Number((0.045 * scale * (1 + idx * 0.35)).toFixed(4));
    const rtree_sec = Number((0.012 * scale * (1 + idx * 0.08)).toFixed(4));
    return {
      num_points,
      brute_force_sec,
      rtree_sec,
      speedup_x: Number((brute_force_sec / rtree_sec).toFixed(2)),
    };
  });
}
