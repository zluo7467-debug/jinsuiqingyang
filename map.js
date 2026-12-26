// World metres and legacy slot migration.
export const MAP_BOUNDS = { minX: -104, maxX: 98, minZ: -86, maxZ: 55 };
const LEGACY_FIELDS = [
  { id:'south-wind', name:'南风麦田', kind:'wheat', x:-17.5, z:-5.3, cols:16, rows:11, dx:1.4, dz:1.38, initial:'ripe', tone:'#bca064' },
  { id:'brook', name:'溪边秧田', kind:'rice', x:11, z:-8, cols:8, rows:6, dx:1.4, dz:1.4, initial:'growing', tone:'#72977a' },
  { id:'west-ridge', name:'西岭长畴', kind:'wheat', x:-50, z:-8, cols:18, rows:14, dx:1.4, dz:1.4, initial:'ripe', tone:'#c7a85b' },
  { id:'willow-bay', name:'柳湾麦田', kind:'wheat', x:-50, z:20, cols:18, rows:13, dx:1.4, dz:1.4, initial:'ripe', tone:'#c6b16e' },
  { id:'south-long', name:'南陌轮作田', kind:'wheat', x:-17.5, z:20, cols:17, rows:17, dx:1.4, dz:1.4, initial:'mixed', tone:'#a3ad65' },
  { id:'east-gold', name:'东陇金畴', kind:'wheat', x:32, z:-8, cols:20, rows:15, dx:1.4, dz:1.4, initial:'ripe', tone:'#d0b26b' },
  { id:'lotus-wind', name:'荷风水田', kind:'rice', x:34, z:22, cols:18, rows:14, dx:1.4, dz:1.4, initial:'growing', tone:'#6f9f6c' },
  { id:'north-pond', name:'北塘稻田', kind:'rice', x:-15, z:-47, cols:15, rows:15, dx:1.4, dz:1.4, initial:'growing', tone:'#83a567' },
  { id:'far-hill', name:'远山麦田', kind:'wheat', x:-50, z:-44, cols:17, rows:13, dx:1.4, dz:1.4, initial:'ripe', tone:'#c8a272' },
  { id:'east-rest', name:'东岭留青田', kind:'wheat', x:32, z:-44, cols:19, rows:15, dx:1.4, dz:1.4, initial:'mixed', tone:'#b0b677' },
];

function measure(f, start) {
  f.start = start;
  f.count = f.count ?? f.cols * f.rows;
  const edge = f.edge ?? 2.1;
  f.width = (f.cols - 1) * f.dx + edge;
  f.depth = (f.rows - 1) * f.dz + edge;
  f.cx = f.x + (f.cols - 1) * f.dx / 2;
  f.cz = f.z + (f.rows - 1) * f.dz / 2;
  return f;
}
let legacyStart = 0;
for (const f of LEGACY_FIELDS) { measure(f, legacyStart); legacyStart += f.count; }

const rice = LEGACY_FIELDS.filter(f => f.kind === 'rice');
const wheat = LEGACY_FIELDS.filter(f => f.kind === 'wheat');
export const LEGACY_CELL_ORDER = [...wheat, ...rice].flatMap(f => Array.from({ length: f.count }, (_, i) => f.start + i));

export const SPAWN = { x: -7.2, z: 7.8 };
export const PARK = { x: -1.6, z: -10.8 };
export const WHEAT_START = { x: -8.6, z: 7.18 };

export const BASE_HUB_BOUNDS = { minX: 1.2, maxX: 15.8, minZ: -22.8, maxZ: -12.0, floorY: 0.24 };
export const DRONE_PADS = [
  { id: 'seeder', name: '青苗一号 · 播栽坪', x: 13.5, y: 0.28, z: -33.8 },
  { id: 'nectar', name: '甘露二号 · 水肥坪', x: 16.5, y: 0.28, z: -33.8 },
  { id: 'harvester', name: '金穗三号 · 采收坪', x: 19.5, y: 0.28, z: -33.8 },
];

const main = measure({
  id: 'south-wind', name: '南风金麦海', kind: 'wheat',
  x: -55.8, z: -41.2, cols: 41, rows: 43, dx: 1.18, dz: 1.18, edge: 1.65,
  count: 1757, initial: 'ripe', tone: '#d4a64a',
}, 0);
let first = main.count;
export const FIELD_DEFS = [
  main,
  ...rice.map(old => {
    const f = measure({ ...old, ...(old.id === 'north-pond' ? { x: 35, z: -47 } : {}) }, first);
    first += f.count;
    return f;
  }),
];
export const CELL_COUNT = first;
export const CULTIVATED_AREA = FIELD_DEFS.reduce((n, f) => n + f.width * f.depth, 0);

export const RENDER_FIELDS = [
  ...Array.from({ length: Math.ceil(main.rows / 6) }, (_, i) => {
    const row = i * 6, rows = Math.min(6, main.rows - row), start = row * main.cols;
    return measure({ ...main, id: `wheat-strip-${i}`, edge: main.dx, z: main.z + row * main.dz, rows, count: Math.min(rows * main.cols, main.count - start) }, start);
  }),
  ...FIELD_DEFS.slice(1),
];

export function renderTiles(fields = RENDER_FIELDS) {
  const tiles = [];
  for (const f of fields) {
    const tileWidth = f.kind === 'rice' ? 10 : 12;
    for (let row = 0; row < f.rows; row += 8) {
      for (let col = 0; col < f.cols; col += tileWidth) {
        const rows = Math.min(8, f.rows - row), cols = Math.min(tileWidth, f.cols - col), indices = [];
        for (let z = 0; z < rows; z++) {
          for (let x = 0; x < cols; x++) {
            const n = (row + z) * f.cols + col + x;
            if (n < f.count) indices.push(f.start + n);
          }
        }
        if (!indices.length) continue;
        tiles.push({
          ...f, id: `${f.id}:${row},${col}`, indices, count: indices.length,
          cx: f.x + (col + (cols - 1) / 2) * f.dx, cz: f.z + (row + (rows - 1) / 2) * f.dz,
          width: cols * f.dx, depth: rows * f.dz,
        });
      }
    }
  }
  return tiles;
}

export const STATIONS = [
  { id: 'granary', name: '千石交割仓 · 发酵坊', short: '交割仓', x: 20.0, z: -17.8, radius: 5.0, type: 'depot', color: '#e8c167' },
  { id: 'workshop', name: '百工农具改装台', short: '改装台', x: -1.2, z: -19.2, radius: 3.9, type: 'workshop', color: '#7de2d1' },
  { id: 'drone-bay', name: '司农飞鸢观星台', short: '飞鸢台', x: 16.5, z: -33.8, radius: 4.5, type: 'drones', color: '#6ad4f5' },
  { id: 'contract-board', name: '楠木岁时书案 · 货单榜', short: '岁时案', x: 8.5, z: -16.2, radius: 3.4, type: 'contracts', color: '#f3c98b' },
  { id: 'plum-table', name: '青梅煮酒茶席', short: '煮梅席', x: -12.5, z: 18.5, radius: 3.4, type: 'plum', color: '#b8d87e' },
  { id: 'west-depot', name: '西陌转运分仓', short: '西仓', x: -24.5, z: 15.8, radius: 4.3, type: 'depot', color: '#cba562' },
  { id: 'compost', name: '生态堆肥圃', short: '堆肥圃', x: 24.1, z: 44.8, radius: 4.6, type: 'compost', color: '#91aa6b' },
  { id: 'well', name: '古井汲水台', short: '古井', x: 3.25, z: -3.85, radius: 3.7, type: 'water', color: '#79b3c0' },
  { id: 'sluice', name: '溪边分水闸', short: '分水闸', x: 10.3, z: 1.35, radius: 2.3, type: 'sluice', color: '#77b7ae' },
  { id: 'rest', name: '青梅望稼亭', short: '望稼亭', x: -16.2, z: 22.4, radius: 2.6, type: 'rest', color: '#ad8c5b' },
  { id: 'east-well', name: '东渠泵水亭', short: '东井', x: 28.2, z: 15.8, radius: 4.0, type: 'water', color: '#79b3c0' },
  { id: 'sun-court', name: '丰穗晒场 · 晒谷提香', short: '晒场', x: 15.5, z: 16.8, radius: 3.8, type: 'drying', color: '#e6be6a' },
  { id: 'tea-craft', name: '梅竹茶寮 · 煮梅制礼', short: '茶寮', x: -3.5, z: 24.5, radius: 3.6, type: 'tea-craft', color: '#8db88a' },
  { id: 'solar-caravan', name: '江南节气商队', short: '节气商队', x: 1.6, z: -33.2, radius: 3.8, type: 'caravan', color: '#e2a35a' },
];

export const GARDEN_SITES = Object.freeze({
  moonGate: {
    x: 1.5, y: -.1, z: 11.2, width: 4.8, depth: 2.4, yaw: 0,
    viewPosition: { x: 1.5, z: 14.8 },
    visitView: { yaw: 0, phi: 1.08, distance: 12, height: 1.1 },
  },
  lotusPond: {
    x: 20.2, y: 0, z: 32.2, width: 7, depth: 6, yaw: 0,
    viewPosition: { x: 14.5, z: 36.3 },
    visitView: { yaw: Math.PI / 2, phi: 1.06, distance: 13, height: .1 },
  },
  harvestCourt: {
    x: 15.5, y: -.1, z: 16.8, width: 6.4, depth: 3.6, yaw: 0,
    viewPosition: { x: 15.5, z: 12.6 },
    visitView: { yaw: 0, phi: 1.06, distance: 12, height: .9 },
  },
  teaPavilion: {
    x: -3.5, y: -.1, z: 24.5, width: 5.0, depth: 4.2, yaw: 0,
    viewPosition: { x: -3.5, z: 20.5 },
    visitView: { yaw: .15, phi: 1.03, distance: 11, height: .9 },
  },
});

export function isGardenReserved(x, z, extra = 0) {
  return Object.values(GARDEN_SITES).some(s => Math.abs(x - s.x) < s.width * .5 + extra && Math.abs(z - s.z) < s.depth * .5 + extra);
}

export function createCells() {
  const cells = [];
  for (const f of FIELD_DEFS) {
    for (let row = 0; row < f.rows; row++) {
      for (let col = 0; col < f.cols; col++) {
        if (row * f.cols + col >= f.count) continue;
        let state = f.initial;
        let growth = state === 'ripe' ? 1 : state === 'empty' ? 0 : f.kind === 'rice' ? .24 + ((row + col) % 3) * .05 : .32 + ((row * 3 + col) % 5) * .07;
        if (f.id === 'south-wind') {
          // 芒种“连绵金麦海 × 东北隅青黄相接”分布：西/中/南整片追日走廊贯通为无垠熟麦海，东北近大院侧保留待播与青绿拔节区
          const testAnchor = row === 0 && col < 12;
          const neEmpty = col >= 29 && row >= 1 && row < 17;
          const neGrowing = (col >= 27 && row >= 17 && row < 32) || (row >= 1 && row < 11 && col >= 9 && col < 29);
          if (testAnchor || (!neEmpty && !neGrowing)) {
            state = 'ripe';
            growth = 1;
          } else if (neEmpty) {
            state = 'empty';
            growth = 0;
          } else {
            state = 'growing';
            growth = .42 + (((row * 3 + col * 5) % 11) / 10) * .44;
          }
        } else if (f.id === 'brook' && row >= 3) {
          state = 'empty';
          growth = 0;
        }
        cells.push({
          x: f.x + col * f.dx, z: f.z + row * f.dz, kind: f.kind, field: f.id, state,
          growth, wet: f.kind === 'rice' ? 1 : state === 'growing' ? .42 : 0, playerSown: false, tended: f.kind === 'rice',
          rainFed: state === 'ripe',
          cutProgress: 0, seedProgress: 0, dropGrain: 0, dropStraw: 0, fertility: 0,
        });
      }
    }
  }
  return cells;
}

export function fieldAt(x, z, margin = 1) {
  return FIELD_DEFS.find(f => Math.abs(x - f.cx) <= f.width / 2 + margin && Math.abs(z - f.cz) <= f.depth / 2 + margin) || null;
}

const smooth01 = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 南风金麦海内部缓坡起伏（舒缓长波 + 边界 8–10m 平滑归零，确保起步平顺且与道路、大院、站点与水田零接缝）
export function wheatHillY(x, z) {
  const ex = smooth01(-56.2, -48.2, x) * (1 - smooth01(-18.2, -8.2, x));
  const ez = smooth01(-41.6, -33.6, z) * (1 - smooth01(-1.2, 8.8, z));
  const edge = ex * ez;
  if (edge <= 0) return 0;
  const w = 0.28 * Math.sin((x + 30) * 0.072 + 0.3) * Math.cos((z + 16) * 0.062)
    + 0.22 * Math.cos((x + 42) * 0.052 - (z + 18) * 0.048) + 0.28;
  return Math.max(0, w) * edge;
}

export function nearestStation(x, z, type) {
  let found = null, best = Infinity;
  for (const s of STATIONS) {
    if (type && s.type !== type) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < best) { found = s; best = d; }
  }
  return found ? { ...found, distance: best } : null;
}

export function inBounds(x, z, margin = 0) {
  return x > MAP_BOUNDS.minX + margin && x < MAP_BOUNDS.maxX - margin && z > MAP_BOUNDS.minZ + margin && z < MAP_BOUNDS.maxZ - margin;
}
