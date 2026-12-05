/** Shared layout for 晴空航空訓練機場. Metres, Y up, heading 0 faces +Z. */

export const START = { x: -70, z: 64, heading: Math.PI / 2 };

export const CHECKPOINTS = [
  { x: -50, z: 64, r: 13 },
  { x: -50, z: 40, r: 13 },
  { x: -50, z: 8, r: 13 },
  { x: -50, z: -8, r: 13 },
  { x: -22, z: -8, r: 14 },
  { x: 0, z: 30, r: 15 },
];

/** Short first lesson: apron, down the taxiway, stop at the runway mouth. */
export const TAXI_SHORT = [
  { x: -50, z: 64, r: 15 },
  { x: -50, z: 32, r: 15 },
  { x: -50, z: -8, r: 15 },
  { x: -18, z: -8, r: 16 },
];

export const TAXI_LINE = [
  [START.x, START.z],
  [-50, 64],
  [-50, -8],
  [0, -8],
];

export const RUNWAY_LINE = [
  [0, -8],
  [0, 214],
];

/** Exact 4 m tile rectangles. Edges are inclusive, centres sit 2 m in. */
export const TILES = {
  runway: { minX: -22, maxX: 22, minZ: -20, maxZ: 220 },
  taxi: { minX: -58, maxX: -42, minZ: -20, maxZ: 104 },
  link: { minX: -42, maxX: -22, minZ: -16, maxZ: 0 },
  apron: { minX: -110, maxX: -58, minZ: 0, maxZ: 108 },
};

/** Drivable union, a little wider than the tiles so the edge is not a cliff. */
export const PAVEMENT = [
  { minX: -23.4, maxX: 23.4, minZ: -21.4, maxZ: 221.4 },
  { minX: -59.6, maxX: -40.4, minZ: -21.4, maxZ: 105.4 },
  { minX: -59.6, maxX: -20.4, minZ: -17.6, maxZ: 1.4 },
  { minX: -111.4, maxX: -40.4, minZ: -1.4, maxZ: 109.4 },
];

const RINGS_EASY = [
  { x: 0, y: 22, z: 255, r: 26 },
  { x: 26, y: 28, z: 340, r: 26 },
  { x: 36, y: 32, z: 430, r: 26 },
  { x: 14, y: 28, z: 520, r: 26 },
  { x: 0, y: 24, z: 600, r: 26 },
];

const RINGS_WIDE = [
  { x: 0, y: 24, z: 265, r: 24 },
  { x: 46, y: 32, z: 350, r: 24 },
  { x: 62, y: 36, z: 445, r: 24 },
  { x: 20, y: 34, z: 530, r: 24 },
  { x: -24, y: 30, z: 610, r: 24 },
  { x: 0, y: 26, z: 690, r: 24 },
];

/** Left-hand pattern (screen left is +X) back toward the runway for a gentle landing. */
const RINGS_PATTERN = [
  { x: 0, y: 24, z: 260, r: 26 },
  { x: 50, y: 32, z: 330, r: 26 },
  { x: 96, y: 30, z: 260, r: 26 },
  { x: 64, y: 22, z: 195, r: 24 },
];

export const LIVERIES = [
  { id: 'cloud', name: '白雲', tint: '#ffffff', stars: 0 },
  { id: 'sky', name: '天空', tint: '#8ec8ff', stars: 3 },
  { id: 'banana', name: '香蕉', tint: '#ffe08a', stars: 6 },
  { id: 'berry', name: '草莓', tint: '#ff9aa2', stars: 10 },
  { id: 'grass', name: '草地', tint: '#b6e38a', stars: 14 },
];

export const STICKERS = [
  { id: 'none', name: '沒有', stars: 0 },
  { id: 'star', name: '星星', stars: 4 },
  { id: 'heart', name: '愛心', stars: 8 },
  { id: 'cloud', name: '雲朵', stars: 12 },
];

export const LEVELS = [
  {
    name: '慢慢滑',
    flight: 'QK101',
    goal: 'taxi',
    par: 160,
    brief: '跟著黃色箭頭，把飛機滑到跑道口。',
    traffic: [],
    checkpoints: TAXI_SHORT,
    collectibles: [],
  },
  {
    name: '撿星星',
    flight: 'QK128',
    goal: 'taxi',
    par: 170,
    brief: '路上有星星。撿到它們，再滑到跑道口。',
    traffic: [],
    checkpoints: CHECKPOINTS,
    collectibles: [
      { x: -58, y: 1.7, z: 64, kind: 'star' },
      { x: -50, y: 1.7, z: 22, kind: 'star' },
      { x: -42, y: 1.7, z: -8, kind: 'star' },
      { x: -10, y: 1.7, z: 8, kind: 'star' },
    ],
  },
  {
    name: '起飛囉',
    flight: 'QK201',
    goal: 'takeoff',
    par: 160,
    brief: '滑到跑道，對準中線，油門推滿，飛起來。',
    traffic: [],
    checkpoints: CHECKPOINTS,
    collectibles: [],
  },
  {
    name: '讓巴士走',
    flight: 'QK256',
    goal: 'takeoff',
    par: 180,
    brief: '巴士會從前面開過。停下來等它過去，再起飛。',
    yield: true,
    traffic: [{ id: 'bus', speed: 6.5 }],
    checkpoints: CHECKPOINTS,
    collectibles: [
      { x: -50, y: 1.7, z: 50, kind: 'star' },
    ],
  },
  {
    name: '飛過雲圈',
    flight: 'QK330',
    goal: 'rings',
    par: 150,
    brief: '在跑道上把油門推滿。起飛後，飛進金色圈圈。',
    traffic: [],
    checkpoints: [],
    start: { x: 0, z: 8, heading: 0 },
    rings: RINGS_EASY,
    collectibles: [
      { x: 8, y: 24, z: 295, kind: 'star' },
      { x: 30, y: 30, z: 385, kind: 'star' },
      { x: 8, y: 26, z: 560, kind: 'star' },
    ],
  },
  {
    name: '天上氣球',
    flight: 'QK404',
    goal: 'rings',
    par: 170,
    brief: '起飛以後，飛過圈圈，並碰到彩色氣球。',
    traffic: [],
    checkpoints: [],
    start: { x: 0, z: 8, heading: 0 },
    rings: RINGS_WIDE,
    collectibles: [
      { x: 18, y: 28, z: 310, kind: 'balloon' },
      { x: 54, y: 34, z: 400, kind: 'balloon' },
      { x: 36, y: 36, z: 490, kind: 'balloon' },
      { x: -8, y: 32, z: 570, kind: 'balloon' },
      { x: 6, y: 28, z: 650, kind: 'balloon' },
    ],
  },
  {
    name: '輕輕落地',
    flight: 'QK518',
    goal: 'land',
    par: 190,
    brief: '起飛後繞一小圈，再對準跑道，輕輕落地。',
    traffic: [],
    checkpoints: [],
    start: { x: 0, z: 8, heading: 0 },
    rings: RINGS_PATTERN,
    collectibles: [
      { x: 18, y: 26, z: 290, kind: 'balloon' },
      { x: 98, y: 31, z: 300, kind: 'balloon' },
    ],
  },
];

export const TRAFFIC = {
  // Crosses the taxiway well south of where a plane stops to wait (around
  // z=20–40), then parks on the west apron, off the driving line.
  // clearX: once the bus center is west of this, the body has left the lane.
  bus: {
    model: 'bus',
    from: { x: -26, z: -14 },
    to: { x: -102, z: -14 },
    r: 3.4,
    hold: 56,
    once: true,
    clearX: -70,
  },
};

export function cellsOf(rect) {
  const out = [];
  for (let x = rect.minX + 2; x < rect.maxX - 0.01; x += 4) {
    for (let z = rect.minZ + 2; z < rect.maxZ - 0.01; z += 4) {
      out.push({ x, y: 0, z, ry: 0 });
    }
  }
  return out;
}

export function onPavement(x, z) {
  return PAVEMENT.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
}

export function onRunway(x, z) {
  return x >= -20.5 && x <= 20.5 && z >= -14 && z <= 222;
}

/** Soft playable limit on the ground. Encloses pavement, buildings and the fence. */
export const BOUNDS = { minX: -200, maxX: 180, minZ: -100, maxZ: 300 };

/** Wider box once the aircraft is flying. */
export const AIR_BOUNDS = { minX: -280, maxX: 280, minZ: -80, maxZ: 860 };

/** QA start poses. `cp` is the next checkpoint index. */
export const SPAWNS = {
  runway: { x: 0, z: 24, heading: 0, cp: 6 },
  cp5: { x: -38, z: -8, heading: Math.PI / 2, cp: 4 },
  tower: { x: 9, z: 86, heading: Math.PI / 2, cp: 0 },
  truck: { x: -50, z: 32, heading: Math.PI, cp: 2 },
  // Far enough from the parked airliner that a throttle run reaches it above walking speed.
  bump: { x: -64, z: 24, heading: -Math.PI / 2, cp: 1 },
  // Just north of the next gate, nose a couple of metres from a bus that is
  // waiting across the lane. The first throttle push hits it; the bus then leaves.
  busbump: {
    x: -50,
    z: 32,
    heading: Math.PI,
    cp: 3,
    busFrom: { x: -24, z: 16 },
    busTo: { x: -120, z: 16 },
    busUnit: 0.27,
    busFreeze: true,
  },
  sky: { x: 0, z: 220, heading: 0, cp: 99, alt: 24, speed: 40, air: true },
  land: { x: 6, z: 205, heading: Math.PI, cp: 99, alt: 20, speed: 34, air: true, landing: true },
};

export function clampInBounds(x, z, bounds = BOUNDS) {
  const cx = Math.min(bounds.maxX, Math.max(bounds.minX, x));
  const cz = Math.min(bounds.maxZ, Math.max(bounds.minZ, z));
  return { x: cx, z: cz, hit: cx !== x || cz !== z };
}

export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
