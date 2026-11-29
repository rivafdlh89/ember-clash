// config.js — one home for every tuning number, colour and size.
// The playfield is a fixed 1280x720 logical area. The renderer scales it
// to the window, so no rule in the game depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 620 };
export const STEP = 1 / 60; // fixed simulation step: 60 updates a second
export const ROUND_TIME = 60; // seconds in one round
export const ROUNDS_TO_WIN = 2; // best of 3

export const PALETTE = {
  backdropTop: '#171226',
  backdropBottom: '#241a33',
  floorTop: '#33284a',
  floorBottom: '#1a1426',
  floorLine: '#4a3a68',
  crowd: '#2c2140',
  spotlight: 'rgba(255, 214, 130, 0.10)',
  text: '#f5f1e8',
  muted: '#b9b0c9',
  timer: '#ffd23e',
  barBack: '#241d33',
  barBorder: '#0e0a16',
  spark: '#ffe45c',
  sparkWhite: '#ffffff',
  block: '#7dd3fc',
  parry: '#f0abfc',
  ko: '#ff3b30',
  chip: '#9aa0a6',
};

export const FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';
export const FONT_BODY = '"Segoe UI", system-ui, sans-serif';

// Seeded RNG (mulberry32) so staged screenshots repeat exactly.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
