// Turbo Tumble GP — shared constants, the starting grid and the item table.
// Everything visual or numeric that more than one module needs lives here so
// track.js, race.js and render.js agree without importing each other.

export const VIEW = { width: 960, height: 540 };

export const ROAD = {
  segmentLength: 200, // world units per road segment
  rumbleLength: 3, // segments per colour band
  roadWidth: 2000, // half-width of the tarmac in world units
  lanes: 3,
  cameraHeight: 1050,
  cameraDepth: 0.84,
  drawDistance: 130, // segments drawn ahead of the camera
  fogDensity: 4.6,
};
ROAD.playerZ = ROAD.cameraHeight * ROAD.cameraDepth;

export const RACE = {
  laps: 3,
  countdownSeconds: 3.6,
  maxSpeed: 5400, // world units per second, flat out
  boostSpeed: 7200, // with a Turbo Pepper or a drift mini-turbo
  offroadLimit: 2100,
  acceleration: 1480,
  braking: 5200,
  naturalDecel: 650,
  offroadDecel: 2600,
  centrifugal: 0.17, // how hard a curve pushes the kart outward
  steerRate: 2.35, // lateral units per second at full speed
  driftChargeSeconds: 1.15, // hold a drift this long for the big mini-turbo
};

// The grid: name, kart colours and a skill value (top speed share + nerve).
// The player starts fifth so the first lap is spent overtaking, not cruising.
export const RACERS = [
  { name: 'Zara', body: '#e63b7a', trim: '#ffd166', helmet: '#fff3df', skill: 0.95 },
  { name: 'Milo', body: '#2ec4b6', trim: '#0b3954', helmet: '#e0fbfc', skill: 0.94 },
  { name: 'Nova', body: '#7b5cff', trim: '#ffd166', helmet: '#efe6ff', skill: 0.935 },
  { name: 'Bram', body: '#f4842c', trim: '#5c2e0e', helmet: '#ffe8d6', skill: 0.925 },
  { name: 'YOU', body: '#ffd23f', trim: '#c1272d', helmet: '#ffffff', skill: 1.0, player: true },
  { name: 'Kiki', body: '#3fa7d6', trim: '#083d5c', helmet: '#eaf6ff', skill: 0.915 },
  { name: 'Otto', body: '#6abe30', trim: '#274e13', helmet: '#f1f8e9', skill: 0.9 },
  { name: 'Pip', body: '#ef476f', trim: '#5e1730', helmet: '#ffe5ec', skill: 0.89 },
];

// Items are weighted by race position: leaders mostly draw defence, the back
// of the pack draws comebacks. `weights` is [front, mid, back] of the field.
export const ITEMS = {
  pepper: {
    label: 'Turbo Pepper', icon: '🌶', weights: [3, 5, 6],
    blurb: 'A fiery boost for two seconds.',
  },
  shield: {
    label: 'Bubble Shield', icon: '🫧', weights: [6, 4, 2],
    blurb: 'One hit bounces off harmlessly.',
  },
  peel: {
    label: 'Slippery Peel', icon: '🍌', weights: [5, 4, 2],
    blurb: 'Dropped behind you; whoever touches it spins once.',
  },
  comet: {
    label: 'Homing Comet', icon: '☄', weights: [0, 3, 7],
    blurb: 'Chases the kart ahead and spins it exactly once.',
  },
  triple: {
    label: 'Triple Peppers', icon: '🌶', weights: [1, 3, 5],
    blurb: 'Three boosts, fired one at a time.',
  },
};

export const ITEM_KEYS = Object.keys(ITEMS);

// Deterministic little RNG so scenery, shot setups and AI wobble are stable
// for a given seed (screenshots must show the same race every capture).
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
