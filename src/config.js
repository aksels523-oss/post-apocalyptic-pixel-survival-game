// Global constants. Keep in sync with DESIGN.md.
export const TILE = 16;            // pixels per tile
export const CHUNK = 32;           // tiles per chunk side
export const CHUNK_SHIFT = 5;
export const CHUNK_MASK = 31;
export const CHUNK_AREA = CHUNK * CHUNK;
export const TICK_HZ = 60;
export const DT = 1 / TICK_HZ;
export const MACHINE_HZ = 20;      // automation tick rate
export const DAY_SECONDS = 840;    // real seconds per in-game day
export const HOUR_SECONDS = DAY_SECONDS / 24;
export const NIGHT_START = 21;     // hour
export const NIGHT_END = 5;        // hour
export const BLOCK_FACE = 8;       // px height of a block's front face (drawn below footprint)
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // 0=E 1=S 2=W 3=N
export const DIR_NAMES = ['right', 'down', 'left', 'up'];
export const SAVE_VERSION = 1;
export const GAME_TITLE = 'Melimos';
