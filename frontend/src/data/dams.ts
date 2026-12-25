export interface DamProfile {
  id: string;
  name: string;
  river: string;
  state: string;
  coords: [number, number];
  zoom: number;
  heightM: number;
  status: 'simulated' | 'planned';
  notes: string;
}

export const DAMS: DamProfile[] = [
  {
    id: 'tehri',
    name: 'Tehri Dam',
    river: 'Bhagirathi River',
    state: 'Uttarakhand',
    coords: [30.3782, 78.4803],
    zoom: 12,
    heightM: 260.5,
    status: 'simulated',
    notes: 'Full LISFLOOD-FP 8.1.0 simulation, 30m DEM, Dijkstra routing & STRtree benchmarks.',
  },
  {
    id: 'bhakra',
    name: 'Bhakra Dam',
    river: 'Sutlej River',
    state: 'Himachal Pradesh',
    coords: [31.4113, 76.4339],
    zoom: 12,
    heightM: 226,
    status: 'simulated',
    notes: 'Baseline coordinates indexed. Awaiting Copernicus GLO-30 crop & LISFLOOD-FP run.',
  },
  {
    id: 'sardar-sarovar',
    name: 'Sardar Sarovar',
    river: 'Narmada River',
    state: 'Gujarat',
    coords: [21.8304, 73.7495],
    zoom: 12,
    heightM: 163,
    status: 'simulated',
    notes: 'Baseline coordinates indexed. Awaiting Copernicus GLO-30 crop & LISFLOOD-FP run.',
  },
  {
    id: 'hirakud',
    name: 'Hirakud Dam',
    river: 'Mahanadi River',
    state: 'Odisha',
    coords: [21.5297, 83.8698],
    zoom: 11,
    heightM: 60.96,
    status: 'simulated',
    notes: 'Baseline coordinates indexed. Awaiting Copernicus GLO-30 crop & LISFLOOD-FP run.',
  },
  {
    id: 'mullaperiyar',
    name: 'Mullaperiyar Dam',
    river: 'Periyar River',
    state: 'Kerala',
    coords: [9.5284, 77.1444],
    zoom: 12,
    heightM: 53.6,
    status: 'simulated',
    notes: 'Baseline coordinates indexed. Awaiting Copernicus GLO-30 crop & LISFLOOD-FP run.',
  },
];
