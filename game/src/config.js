// config.js — Ember Circuit: every tunable number, the cars and the track shape.
// One file, one job: nothing here draws or updates, it only declares.

export const GAME_TITLE = 'EMBER CIRCUIT';
export const GAME_SUBTITLE = 'Sunset Grand Prix';
export const RACE_LAPS = 3;
export const FIELD_SIZE = 6;
export const SEED = 20261203;

// World units are roughly decimetres: the track is about 5.5 km of spline.
export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1500;
export const TRACK_HALF_WIDTH = 46;
export const TRACK_EDGE = 8;

// The circuit, as control points for a closed Catmull-Rom spline. It runs
// clockwise: a long start straight, a hairpin right, fast top sweepers, an
// S-curve, then a tight infield loop back onto the straight. The shape is the
// game's signature — you can read it from one screenshot.
export const TRACK_POINTS = [
  [300, 1250],
  [900, 1250],
  [1500, 1250],
  [2050, 1220],
  [2350, 1050],
  [2300, 750],
  [2050, 550],
  [1600, 480],
  [1250, 600],
  [1000, 420],
  [650, 380],
  [350, 550],
  [220, 850],
  [280, 1100],
];

// Boost pads sit on the track by progress (0..1 around the lap): one just
// past the start line, one on the top straight.
export const BOOST_PADS = [0.055, 0.52];

// Player car choices on the title screen. Each plays differently: top speed,
// acceleration and grip trade against each other.
export const PLAYER_CARS = [
  {
    id: 'comet',
    name: 'Comet GT',
    blurb: 'Balanced all-rounder',
    color: '#ff7a1a',
    dark: '#c24e00',
    topSpeed: 385,
    accel: 300,
    grip: 3.4,
    number: 1,
  },
  {
    id: 'vortex',
    name: 'Vortex S',
    blurb: 'Top speed, loose tail',
    color: '#22c8ff',
    dark: '#0a6ea8',
    topSpeed: 412,
    accel: 252,
    grip: 2.9,
    number: 2,
  },
  {
    id: 'badger',
    name: 'Badger R',
    blurb: 'Grippy, rockets off the line',
    color: '#ffd21a',
    dark: '#a88400',
    topSpeed: 362,
    accel: 368,
    grip: 3.9,
    number: 3,
  },
];

// The five AI rivals: fixed cars, each with its own colour, number and pace
// so the field stays close instead of spreading out.
export const AI_CARS = [
  { name: 'Mara', color: '#e83a4f', dark: '#8f1626', topSpeed: 372, accel: 285, grip: 3.3, number: 7 },
  { name: 'Juno', color: '#7c5cff', dark: '#4526b8', topSpeed: 368, accel: 292, grip: 3.3, number: 12 },
  { name: 'Pip', color: '#39d98a', dark: '#157a45', topSpeed: 376, accel: 278, grip: 3.2, number: 23 },
  { name: 'Sable', color: '#f2f2f2', dark: '#8a8a8a', topSpeed: 364, accel: 296, grip: 3.4, number: 44 },
  { name: 'Rook', color: '#ff5fa2', dark: '#a31e5c', topSpeed: 370, accel: 282, grip: 3.3, number: 88 },
];

// Sunset palette for the world around the asphalt.
export const PALETTE = {
  grassA: '#4d7a35',
  grassB: '#436e2e',
  sand: '#c9a86a',
  asphalt: '#3a3f4a',
  asphaltEdge: '#2c3038',
  curbRed: '#d8402e',
  curbWhite: '#f2ead8',
  line: '#f5f0dc',
  tree: '#2e5d23',
  treeLight: '#3f7a2f',
  water: '#2f6f8f',
  grandstand: '#8a6f4d',
  sky: '#ff9a3c',
};

// Keyboard defaults. Arrow keys mirror WASD; Space is the handbrake.
export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  brake: ['Space'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  confirm: ['Enter'],
};
