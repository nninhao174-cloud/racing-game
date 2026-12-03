// Ember Ridge GP — tuning and content tables.
// All values are the game's own numbers; nothing here is copied from
// another game. World units are pixels on a 2400 x 1600 circuit map.

export const WORLD = { width: 2400, height: 1600 };

// The circuit: control points of a closed Catmull-Rom loop. Shape, in
// order: long main straight, tight hairpin, fast right kink, top straight,
// an S through the infield, and a long left sweeper back to the line.
export const TRACK_POINTS = [
  [300, 1250],
  [900, 1320],
  [1600, 1300],
  [2050, 1200],
  [2180, 950],
  [2050, 700],
  [1850, 550],
  [1500, 420],
  [1100, 380],
  [800, 450],
  [650, 650],
  [500, 850],
  [350, 1050],
];

export const TRACK = {
  samplesPerSegment: 60,
  halfWidth: 48,
  kerbWidth: 10,
};

// Three cars that play differently: the choice is the first race decision.
// silhouette picks the body shape the renderer draws.
export const CARS = [
  {
    id: 'comet',
    name: 'Comet',
    color: '#ffcf3d',
    dark: '#c78d00',
    silhouette: 'wedge',
    topSpeed: 470,
    accel: 265,
    grip: 3.4,
    turn: 2.7,
    blurb: 'Balanced — quick everywhere, master of nothing.',
  },
  {
    id: 'falcon',
    name: 'Falcon',
    color: '#ff5a4e',
    dark: '#a11f16',
    silhouette: 'longtail',
    topSpeed: 520,
    accel: 235,
    grip: 3.0,
    turn: 2.4,
    blurb: 'Fastest on the straight, lazy in the hairpin.',
  },
  {
    id: 'badger',
    name: 'Badger',
    color: '#4ecb71',
    dark: '#1d7a37',
    silhouette: 'hatch',
    topSpeed: 440,
    accel: 300,
    grip: 4.0,
    turn: 3.1,
    blurb: 'Grips and goes — brakes latest, turns tightest.',
  },
];

// The five rivals. Each has its own colour, car and a small pace spread so
// the field stays close for a whole race instead of spreading out.
export const RIVALS = [
  { name: 'VEX', color: '#7aa2ff', dark: '#2c4ea8', car: 1, pace: 1.0 },
  { name: 'JUNO', color: '#e58cff', dark: '#8a2fa8', car: 0, pace: 0.985 },
  { name: 'ORIN', color: '#ff9a3d', dark: '#a85a00', car: 2, pace: 0.975 },
  { name: 'MIRA', color: '#3dd6c8', dark: '#0f7a70', car: 1, pace: 0.965 },
  { name: 'KOBO', color: '#d8d8e0', dark: '#6d6d7a', car: 0, pace: 0.95 },
];

export const RACE = {
  laps: 3,
  cars: 6,
  countdownMs: 3000,
  // Nitro pads sit on the racing line at these distances along the lap.
  nitroAt: [0.22, 0.62],
  nitroSeconds: 2.0,
  // Rubber-band window: an AI car this far behind the player gains pace,
  // one this far ahead loses it. Keeps the field close.
  bandDistance: 1500,
  bandGain: 0.07,
  bandLoss: 0.05,
};

export const PHYSICS = {
  brake: 540,
  reverseMax: 130,
  drag: 0.35,
  grassDrag: 1.6,
  grassTop: 185,
  // Steering: how fast the nose turns, scaled down as speed rises.
  turnHighSpeed: 0.55,
  // Slide: lateral velocity builds while steering hard, decays with grip.
  slideBuild: 1.4,
  slideScrub: 0.22,
  driftThreshold: 55,
  collisionRadius: 17,
};

export const COLOURS = {
  grassA: '#4c8a3f',
  grassB: '#437c37',
  sand: '#c9a86a',
  asphalt: '#3a3d46',
  asphaltEdge: '#2c2e36',
  kerbRed: '#d83a2e',
  kerbWhite: '#f2ede2',
  lineWhite: '#f2ede2',
  sky: '#2b1a33',
  hudPill: 'rgba(12, 14, 22, 0.82)',
  hudText: '#f5f2e8',
  accent: '#ffcf3d',
};
