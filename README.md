# HydroRoute

Interactive dam-break flood impact and evacuation routing platform covering **5 major Indian dams**: Tehri, Bhakra, Sardar Sarovar, Hirakud, and Mettur.

**[Live Demo (Vercel)](https://hydro-route-or9vqfon6-aanya-d42a.vercel.app)**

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
