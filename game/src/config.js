// Emberline GP — shared constants, racers, items and the two circuits.
export const VIEW_W = 960;
export const VIEW_H = 540;
export const SEG_LEN = 200;          // world units per road segment
export const ROAD_W = 2100;          // half-width of the road in world units
export const CAM_H = 1180;           // camera height above the road
export const CAM_DEPTH = 0.84;       // projection depth (field of view)
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const DRAW_SEGMENTS = 92;     // how far ahead the road is drawn
export const START_SEGMENT = 20;     // segment holding the start/finish line
export const START_Z = START_SEGMENT * SEG_LEN;
export const TOTAL_LAPS = 3;
export const MAX_SPEED = 6250;       // world units per second
// Off-road cap: high enough to recover from a cut corner, low enough
// that grass is never the fast line.
export const OFFROAD_MAX = 2400;
// How hard curves push the kart out. Eased from 0.315 after a handling
// pass: at full speed the old value shoved the kart off the racing line
// before a drift could catch it, so corners felt punishing rather than
// drifty. 0.30 keeps the slide readable while still rewarding a lift.
export const CENTRIFUGAL = 0.30;

export const RACERS = [
  { name: 'You',   body: '#12b5a5', trim: '#ffb02e', helmet: '#ff7847', skill: 1.0 },
  { name: 'Pico',  body: '#e63b3b', trim: '#ffffff', helmet: '#ffd23e', skill: 0.985 },
  { name: 'Juno',  body: '#7c4dff', trim: '#37e0c8', helmet: '#ffffff', skill: 0.978 },
  { name: 'Mica',  body: '#ffc21c', trim: '#e63b3b', helmet: '#243b6b', skill: 0.97 },
  { name: 'Bram',  body: '#3fae4a', trim: '#ffe9a8', helmet: '#e63b3b', skill: 0.962 },
  { name: 'Sable', body: '#2e6fe8', trim: '#bfe3ff', helmet: '#ffb02e', skill: 0.954 },
  { name: 'Tova',  body: '#ff5fa2', trim: '#ffffff', helmet: '#7c4dff', skill: 0.946 },
  { name: 'Flint', body: '#5b6672', trim: '#ffd23e', helmet: '#12b5a5', skill: 0.938 },
];

export const ITEMS = {
  comet:  { label: 'Comet Boost', hint: 'SPACE — rocket ahead' },
  bubble: { label: 'Bubble Shield', hint: 'SPACE — block one zap' },
  static: { label: 'Static Zap', hint: 'SPACE — spin the kart ahead' },
  magnet: { label: 'Coin Magnet', hint: 'SPACE — pull in nearby coins' },
};

export const DIFFICULTIES = [
  { id: 'rookie', label: 'Rookie', rivalPace: 0.92, zapEvery: 26 },
  { id: 'pro', label: 'Pro', rivalPace: 1.005, zapEvery: 15 },
];

// Each circuit is a recipe of road pieces: [kind, enter, hold, leave, curve, hill].
// kind: straight | curve | hill | scurves | cut (the signposted shortcut hairpin)
export const TRACKS = [
  {
    id: 'canyon',
    name: 'Ember Canyon',
    tagline: 'Sunset switchbacks and the Canyon Cut.',
    seed: 20261223,
    outline: [[0.5,0.92],[0.78,0.86],[0.9,0.66],[0.82,0.44],[0.92,0.24],[0.72,0.08],[0.46,0.16],[0.3,0.06],[0.14,0.2],[0.24,0.38],[0.1,0.56],[0.2,0.78],[0.34,0.9]],
    palette: {
      skyTop: '#2c2a72', skyMid: '#b84a6e', skyLow: '#ff9a3d',
      sun: '#ffd98a', mesaFar: '#7a3b5e', mesaNear: '#4c2748',
      groundA: '#c96f3b', groundB: '#c36a37',
      roadA: '#4a4a58', roadB: '#474754', rumbleA: '#f4f1e8', rumbleB: '#d93b3b',
      lane: '#ffe9a8', fog: '#e8875a', cut: '#41756f',
    },
    recipe: [
      ['straight', 26, 26, 26, 0, 0],
      ['curve', 30, 34, 30, 2, 6],
      ['hill', 26, 26, 26, 0, 26],
      ['curve', 30, 30, 30, -3, -12],
      ['straight', 22, 22, 22, 0, 0],
      ['scurves', 24, 24, 24, 3, 10],
      ['curve', 34, 38, 34, 4, -18],
      ['straight', 26, 26, 26, 0, 0],
      ['cut', 30, 42, 30, -5, 8],
      ['hill', 28, 28, 28, 1, 30],
      ['curve', 30, 34, 30, 3, -22],
      ['straight', 24, 24, 24, 0, 0],
      ['scurves', 24, 24, 24, -3, 6],
      ['curve', 32, 36, 32, -4, -14],
      ['hill', 24, 24, 24, 0, 18],
      ['curve', 28, 30, 28, 2, -18],
      ['straight', 30, 30, 30, 0, 0],
    ],
  },
  {
    id: 'mesa',
    name: 'Moonlit Mesa',
    tagline: 'A tighter, faster night run.',
    seed: 11235813,
    outline: [[0.52,0.94],[0.84,0.84],[0.92,0.58],[0.76,0.4],[0.88,0.18],[0.62,0.06],[0.4,0.2],[0.18,0.1],[0.08,0.34],[0.26,0.52],[0.12,0.74],[0.3,0.9]],
    palette: {
      skyTop: '#0b1035', skyMid: '#27356e', skyLow: '#5a4a8a',
      sun: '#f4f1d8', mesaFar: '#2c2a55', mesaNear: '#1b1938',
      groundA: '#4a4468', groundB: '#463f63',
      roadA: '#3a3f52', roadB: '#373c4e', rumbleA: '#e8ecff', rumbleB: '#37c8e0',
      lane: '#bfe3ff', fog: '#3a3a66', cut: '#6a5583',
    },
    recipe: [
      ['straight', 24, 24, 24, 0, 0],
      ['curve', 28, 32, 28, -3, 8],
      ['scurves', 22, 22, 22, 4, 12],
      ['hill', 26, 26, 26, 0, 34],
      ['curve', 32, 36, 32, 4, -20],
      ['straight', 20, 20, 20, 0, 0],
      ['cut', 28, 40, 28, 5, 6],
      ['curve', 30, 30, 30, -4, 14],
      ['hill', 26, 26, 26, -1, -28],
      ['scurves', 24, 24, 24, -4, 8],
      ['straight', 26, 26, 26, 0, 0],
      ['curve', 34, 38, 34, 3, 16],
      ['hill', 24, 24, 24, 0, -16],
      ['curve', 28, 32, 28, -2, 0],
      ['straight', 28, 28, 28, 0, 0],
    ],
  },
];
