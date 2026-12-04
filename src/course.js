/** Shared layout for 晴空航空訓練機場. Metres, Y up, heading 0 faces +Z. */

export const START = { x: -70, z: 64, heading: Math.PI / 2 };

export const CHECKPOINTS = [
  { x: -50, z: 64, r: 11 },
  { x: -50, z: 40, r: 11 },
  { x: -50, z: 8, r: 11 },
  { x: -50, z: -8, r: 11 },
  { x: -22, z: -8, r: 12 },
  { x: 0, z: 30, r: 13 },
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

export const LEVELS = [
  {
    name: '晨間離場',
    flight: 'QK128',
    time: 78,
    brief: '機坪很安靜。跟著黃色檢查點，滑到跑道 36。',
    traffic: [],
  },
  {
    name: '讓行地勤',
    flight: 'QK256',
    time: 74,
    brief: '油罐車會橫切滑行道。停穩讓它過去，再繼續。',
    traffic: [{ id: 'tanker', speed: 4.6 }],
  },
  {
    name: '趕場起飛',
    flight: 'QK512',
    time: 68,
    brief: '時間更緊。滑行道和聯絡道都有車要讓。',
    traffic: [
      { id: 'tanker', speed: 7.1 },
      { id: 'bus', speed: 5.6 },
      { id: 'followme', speed: 7.5 },
    ],
  },
];

export const TRAFFIC = {
  tanker: { model: 'tanker', from: { x: -72, z: 24 }, to: { x: -24, z: 24 }, r: 2.7 },
  bus: { model: 'bus', from: { x: -76, z: -8 }, to: { x: -6, z: -8 }, r: 2.9 },
  followme: { model: 'followme', from: { x: -86, z: 50 }, to: { x: -86, z: 100 }, r: 2.1 },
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

/** Soft playable limit. Encloses pavement, buildings and the fence, not the whole grass field. */
export const BOUNDS = { minX: -200, maxX: 180, minZ: -100, maxZ: 300 };

/** QA start poses. `cp` is the next checkpoint index (6 = all done, ready to take off). */
export const SPAWNS = {
  runway: { x: 0, z: 24, heading: 0, cp: 6 },
  cp5: { x: -38, z: -8, heading: Math.PI / 2, cp: 4 },
  tower: { x: 9, z: 86, heading: Math.PI / 2, cp: 0 },
  truck: { x: -50, z: 32, heading: Math.PI, cp: 2 },
};


export function clampInBounds(x, z) {
  const cx = Math.min(BOUNDS.maxX, Math.max(BOUNDS.minX, x));
  const cz = Math.min(BOUNDS.maxZ, Math.max(BOUNDS.minZ, z));
  return { x: cx, z: cz, hit: cx !== x || cz !== z };
}

export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
