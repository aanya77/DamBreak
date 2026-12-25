# HydroRoute

Interactive dam-break flood impact and evacuation routing platform covering **5 major Indian dams**: Tehri, Bhakra, Sardar Sarovar, Hirakud, and Mettur.

**[HydroRoute](https://hydro-route-git-main-aanya-d42a.vercel.app)**

## Preview

| Dry-Path Evacuation Available (Sardar Sarovar) | Isolated Zone — Zero Dry Paths (Tehri Dam) |
| :---: | :---: |
|<img width="1024" height="609" alt="image" src="https://github.com/user-attachments/assets/a42ca637-17a2-45e7-b892-cd740e6df658" /> | <img width="959" height="568" alt="image" src="https://github.com/user-attachments/assets/0c64908e-a6c2-4ccf-86e5-8e438061df30" /> |


## Features
- **Interactive Leaflet Maps:** Toggle flood extent, affected roads, settlements, and evacuation routes per dam.
- **Flood-Aware vs. Standard Routing:** Compares standard Dijkstra routes against dry-path evacuation routes, flagging isolated zones (Tehri, Bhakra).
- **Offline-First Static Deployment:** Uses per-dam GeoJSON bundles with zero backend dependency on Vercel (`VITE_API_URL` gated).
- **Spatial Benchmarking:** Visualizes brute-force vs. R-tree (STRtree) lookup performance with Recharts.

## Tech Stack
React, TypeScript, Leaflet, GeoJSON, Vite, Recharts, Python (LISFLOOD-FP), Vercel

## Local Development
```bash
cd frontend
npm install
npm run dev
```
