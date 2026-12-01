// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, roofY: 640, topY: 84 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LANTERN = {
  width: 46,
  height: 58,
  speed: 520,
  gravity: 520,
  thrust: 1500,
  maxFall: 380,
  maxRise: 330,
  invulnerable: 1.5,
};

export const LIVES = 3;

export const FIREFLY = {
  size: 14,
  speed: 70,
  speedPerWave: 6,
  interval: 1.1,
  intervalScale: 0.92,
  minInterval: 0.45,
  intervalJitter: 0.7,
  points: 10,
};

export const MOONCAKE = {
  size: 26,
  speed: 46,
  interval: 7.0,
  intervalJitter: 3.0,
  points: 25,
};

export const FIREWORK = {
  rocketSpeed: 420,
  rocketSpeedPerWave: 18,
  burstMaxRadius: 96,
  burstGrow: 0.35,
  burstLife: 1.15,
  interval: 2.6,
  intervalScale: 0.9,
  minInterval: 1.1,
  intervalJitter: 1.2,
  dodgePoints: 5,
};

export const CROW = {
  width: 54,
  height: 26,
  speed: 240,
  speedPerWave: 22,
  interval: 4.2,
  intervalScale: 0.88,
  minInterval: 1.6,
  intervalJitter: 1.8,
};

/** Seconds of play per wave, and the last wave: speeds and spawn rates stop growing there. */
export const WAVE = { seconds: 30, max: 12 };

/** The sideways wind: a slow gust whose strength grows with the wave. */
export const WIND = { base: 0, perWave: 9, max: 70, gustPeriod: 7 };

/** Collects within this many seconds of each other build a combo, up to this multiplier. */
export const COMBO = { window: 4, max: 5 };

/** How many flying things can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 96;

export const PALETTE = {
  backdrop: '#0a0d1a',
  skyTop: '#0b1030',
  skyMid: '#1a2350',
  skyLow: '#3a2b5e',
  roofFar: '#2a2350',
  roofMid: '#1c1638',
  roofNear: '#120e22',
  window: '#ffd27a',
  moon: '#f5e9c8',
  star: '#e8ecff',
  lantern: '#ff9d2e',
  lanternDeep: '#e07b12',
  lanternHot: '#ffd27a',
  lanternRed: '#c0392b',
  firefly: '#ffd94d',
  mooncake: '#f2b544',
  mooncakeDark: '#c98a2b',
  firework: '#ff5d73',
  fireworkGold: '#ffd166',
  fireworkCyan: '#6ee7ff',
  crow: '#0c0a14',
  panel: '#1c2140',
  panelEdge: '#3a4470',
  text: '#f4f1e6',
  muted: '#a9b0d0',
  accent: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-sky.best';
