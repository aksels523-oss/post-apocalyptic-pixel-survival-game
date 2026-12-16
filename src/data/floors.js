// Built floors & paths (floor layer, Uint8). Each has a same-named placeable item.
// NEVER renumber ids. speed: movement multiplier. paint: uses PAINT masks. path: outdoor path/road.
export const FLOORS = [
  { id: 1, key: 'floor_wood', name: 'Wood floor', speed: 1.1, paint: true, color: '#b57a45' },
  { id: 2, key: 'floor_brick', name: 'Stone tiles', speed: 1.1, paint: true, color: '#a8472a' },
  { id: 3, key: 'floor_concrete', name: 'Concrete floor', speed: 1.15, paint: true, color: '#b3a8a2' },
  { id: 4, key: 'floor_metal', name: 'Metal grating', speed: 1.15, paint: true, color: '#96a0ae' },
  { id: 5, key: 'floor_carpet', name: 'Carpet', speed: 1.05, paint: true, color: '#a82b32' },
  { id: 6, key: 'floor_tile', name: 'Checker tiles', speed: 1.1, paint: true, color: '#d6cdc4' },
  { id: 7, key: 'path_dirt', name: 'Dirt path', speed: 1.12, path: true, color: '#a07246' },
  { id: 8, key: 'path_gravel', name: 'Gravel path', speed: 1.18, path: true, color: '#8e8282' },
  { id: 9, key: 'road_brick', name: 'Brick road', speed: 1.25, path: true, paint: true, color: '#a8472a' },
  { id: 10, key: 'road_asphalt', name: 'Asphalt road', speed: 1.3, path: true, color: '#4b5361' },
  { id: 11, key: 'floor_parquet', name: 'Parquet', speed: 1.1, paint: true, color: '#8a5630' },
];
export const F = {};
export const FLOOR_BY_ID = [];
for (const f of FLOORS) { F[f.key] = f.id; FLOOR_BY_ID[f.id] = f; }
