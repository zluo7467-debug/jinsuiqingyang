import { createWater, dressEarth, createLane, createMountainRing, patchHeightFog, createSoftGlowTexture } from './field-shaders.js';
import { createBaseHub, YARD_WALL } from './base-hub.js';
import { isGardenReserved, wheatHillY, FIELD_DEFS, STATIONS, fieldAt } from './map.js';
import { ASSET_DEFINITIONS } from './asset-catalog.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import * as THREE from 'three';

// The cultivated centre stays level; the wider landscape gently rises around it.
export function createWorld(scene, light) {
  let seed = 519;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const rand = (a, b) => a + random() * (b - a);
  const group = new THREE.Group();
  group.name = 'The valley of Mangzhong';
  scene.add(group);
  const colliders = [];
  const planting = { oak: [], birch: [], tuft: [] };
  const pondCenter = { x: 20, z: 32 };
  const channelPoints = [[25.2, -52], [25.2, 24], [23, 27], [23.8, 32]];
  const roadSegments = [
    [[7.4, -46.5], [8.0, -38.0], [8.6, -28.5], [8.5, -24.5]],
    [[8.5, -10.8], [7.3, -2.5], [6.5, 5.4], [7.8, 13.4], [9.3, 24.5], [8.4, 36.2], [7.0, 44.5]],
    [[-33.0, 15.0], [-23.0, 13.4], [-11.5, 12.6], [-2.0, 13.8], [7.8, 13.4], [17.2, 14.3], [25.2, 14.0], [34.5, 14.6], [46.0, 13.3], [56.0, 14.4]],
    [[29.4, -46.0], [28.3, -34.0], [28.0, -22.2], [29.5, -10.5], [30.1, 2.8], [28.4, 14.2], [28.0, 18.0], [29.4, 30.2], [28.0, 44.2]],
    [[-4.8, -39.5], [-4.7, -30.0], [-5.9, -16.8], [-6.0, -4.0], [-5.6, 5.6], [-6.6, 13.0]],
    [[8.6, -28.5], [16.5, -28.7], [22.8, -25.8], [25.2, -22.0], [28.0, -22.2], [41.5, -20.5], [55.5, -21.2]],
  ];
  // 等高线月牙弧形梯田构造器：沿东山与东北山麓等高线自然弯曲收尖，统一供 3D 地形、水镜、插秧与小地图共享
  function makeCrescentPaddy({ ox, oz, rIn, rOut, a0, a1, y, seedDensity }) {
    const rMid = (rIn + rOut) * .5, halfW = (rOut - rIn) * .5, span = a1 - a0;
    const aMid = (a0 + a1) * .5, halfSpan = span * .5;
    const halfWidthAt = t => halfW * Math.pow(Math.max(0, Math.sin(THREE.MathUtils.clamp(t, 0, 1) * Math.PI)), .34);
    const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const outlinePoints = (steps = 30, inset = 0) => {
      const outer = [], inner = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, a = a0 + span * t;
        const hw = Math.max(.22, halfWidthAt(t) - inset);
        const ca = Math.cos(a), sa = Math.sin(a);
        outer.push([ox + ca * (rMid + hw), oz + sa * (rMid + hw)]);
        inner.push([ox + ca * (rMid - hw), oz + sa * (rMid - hw)]);
      }
      return outer.concat(inner.reverse());
    };
    const edgeDist = (x, z) => {
      const dx = x - ox, dz = z - oz, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
      const rel = angleDiff(a, aMid);
      const clampedRel = THREE.MathUtils.clamp(rel, -halfSpan, halfSpan);
      const t = (clampedRel + halfSpan) / Math.max(1e-4, span);
      const hw = halfWidthAt(t);
      const dAng = Math.max(0, Math.abs(rel) - halfSpan) * rMid;
      const dRad = Math.max(0, Math.abs(r - rMid) - hw);
      return Math.hypot(dAng, dRad);
    };
    const contains = (x, z, margin = 0) => {
      const dx = x - ox, dz = z - oz, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
      const rel = angleDiff(a, aMid);
      const angMargin = margin / Math.max(1, rMid);
      if (Math.abs(rel) > halfSpan - angMargin) return false;
      const t = (rel + halfSpan) / Math.max(1e-4, span);
      const hw = halfWidthAt(t) - margin;
      return hw > 0 && Math.abs(r - rMid) <= hw;
    };
    const pts = outlinePoints(24, 0);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of pts) {
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
    }
    return {
      ox, oz, rIn, rOut, rMid, a0, a1, y, seedDensity,
      cx: (minX + maxX) * .5, cz: (minZ + maxZ) * .5,
      w: maxX - minX, d: maxZ - minZ,
      edgeDist, contains, outlinePoints,
    };
  }
  const vistaPaddies = [
    // 东翼一层月牙弧形梯田（同心等高线围绕东山 (114, 2) 舒展铺开，田角保留清晰田埂间距零重叠）
    makeCrescentPaddy({ ox: 114, oz: 2,  rIn: 41.0, rOut: 51.6, a0: 2.34, a1: 2.86, y: .24, seedDensity: .84 }),
    makeCrescentPaddy({ ox: 114, oz: 2,  rIn: 41.0, rOut: 51.8, a0: 2.95, a1: 3.43, y: .24, seedDensity: .74 }),
    makeCrescentPaddy({ ox: 114, oz: 2,  rIn: 41.0, rOut: 51.4, a0: 3.52, a1: 3.98, y: .24, seedDensity: .80 }),
    // 东翼二层月牙弧形梯田（逐级抬升承接天光云影，与一层交错排布）
    makeCrescentPaddy({ ox: 114, oz: 2,  rIn: 28.0, rOut: 38.4, a0: 2.32, a1: 2.94, y: .58, seedDensity: .76 }),
    makeCrescentPaddy({ ox: 114, oz: 2,  rIn: 28.0, rOut: 38.4, a0: 3.04, a1: 3.60, y: .58, seedDensity: .66 }),
    makeCrescentPaddy({ ox: 114, oz: 2,  rIn: 28.0, rOut: 38.0, a0: 3.70, a1: 4.14, y: .58, seedDensity: .72 }),
    // 东翼顶层高镜月牙水田（长弧卧岭，映照黄昏晚霞）
    makeCrescentPaddy({ ox: 114, oz: 2,  rIn: 15.2, rOut: 25.4, a0: 2.52, a1: 3.68, y: .94, seedDensity: .56 }),
    // 东北双级山麓弧形梯田（接替删去的东北外框直路，弧线北望层峦）
    makeCrescentPaddy({ ox: 44,  oz: -96, rIn: 33.4, rOut: 43.0, a0: 1.22, a1: 1.94, y: .28, seedDensity: .76 }),
    makeCrescentPaddy({ ox: 44,  oz: -96, rIn: 21.4, rOut: 30.8, a0: 1.18, a1: 1.98, y: .64, seedDensity: .62 }),
  ];
  function inVistaPaddy(x, z, extra = 0) {
    return vistaPaddies.some(p => p.edgeDist(x, z) < extra);
  }

  function segmentDistance(x, z, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1], d = dx * dx + dz * dz;
    const t = d ? THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / d, 0, 1) : 0;
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
  }
  function lineDistance(x, z, points) {
    let d = Infinity;
    for (let i = 1; i < points.length; i++) d = Math.min(d, segmentDistance(x, z, points[i - 1], points[i]));
    return d;
  }
  function nearRoad(x, z, extra = 0) {
    return roadSegments.some(points => lineDistance(x, z, points) < 2.15 + extra);
  }
  function inBaseYard(x, z, extra = 0) {
    return (x > -4.2 - extra && x < 24.2 + extra && z > -26.2 - extra && z < -5.8 + extra)
      || (x > 9.6 - extra && x < 23.4 + extra && z > -36.8 - extra && z < -30.8 + extra)
      || (x > -2.6 - extra && x < 5.8 + extra && z > -36.6 - extra && z < -29.8 + extra);
  }
  const yardWallLines = [
    [YARD_WALL.westX, YARD_WALL.northZ, YARD_WALL.westX, -8.3],
    [YARD_WALL.westX, YARD_WALL.northZ, 16.6, YARD_WALL.northZ],
    [YARD_WALL.eastX, -20.0, YARD_WALL.eastX, YARD_WALL.southZ],
    [YARD_WALL.eastX, YARD_WALL.southZ, YARD_WALL.southGate.x1, YARD_WALL.southZ],
    [YARD_WALL.southGate.x0, YARD_WALL.southZ, .6, YARD_WALL.southZ],
  ];
  const yardGates = [
    [(YARD_WALL.northGate.x0 + YARD_WALL.northGate.x1) / 2, YARD_WALL.northZ, 2.3],
    [(YARD_WALL.southGate.x0 + YARD_WALL.southGate.x1) / 2, YARD_WALL.southZ, 2.3],
    [YARD_WALL.moonGate.x, YARD_WALL.moonGate.z, 2.2],
  ];
  function nearYardWall(x, z, extra = 0) {
    return yardWallLines.some(([ax, az, bx, bz]) => segmentDistance(x, z, [ax, az], [bx, bz]) < .6 + extra)
      || yardGates.some(([gx, gz, gr]) => Math.hypot(x - gx, z - gz) < gr + extra);
  }
  const staticAssetPts = ASSET_DEFINITIONS
    .filter(a => a.kind === 'static')
    .flatMap(a => (a.placements || []).filter(p => (p[1] ?? 0) <= .6).map(([px, , pz]) => [px, pz]));
  function reserved(x, z, extra = 0) {
    return !!fieldAt(x, z, extra) || nearRoad(x, z, extra) || inBaseYard(x, z, extra) || isGardenReserved(x, z, extra) ||
      nearYardWall(x, z, extra) ||
      inVistaPaddy(x, z, extra + 2.4) ||
      (x > 22.4 - extra && x < 24.8 + extra && z > 4.6 - extra && z < 10.2 + extra) ||
      STATIONS.some(s => Math.hypot(x - s.x, z - s.z) < s.radius + extra) ||
      Math.hypot((x - pondCenter.x) / 1.1, z - pondCenter.z) < 7 + extra ||
      lineDistance(x, z, channelPoints) < 1.4 + extra ||
      staticAssetPts.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.8 + extra);
  }

  const baseHub = createBaseHub(scene, light, colliders);

  const batches = new Map();
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler();
  const vector = new THREE.Vector3(), scale = new THREE.Vector3();
  const mats = {};
  const material = (name, color, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, envMapIntensity: .42, ...extra });
    m.name = name;
    mats[name] = m;
    return m;
  };
  const soil = material('soil', '#7a6f4c');
  const clay = material('clay', '#a78d5f');
  const path = material('path', '#d6bc84');
  const pathEdge = material('pathEdge', '#c5a86c');
  const stone = material('stone', '#9ca090', { flatShading: true });
  const stoneLight = material('stoneLight', '#c4c2aa', { flatShading: true });
  const wood = material('wood', '#84704d');
  const woodDark = material('woodDark', '#5a4e3a');
  const joinery = material('weathered joinery', '#735c46');
  const fern = material('wild bank fern', '#567e41', { side: THREE.DoubleSide });
  const grass = material('grass', '#739347', { side: THREE.DoubleSide });
  const grassWarm = material('grassWarm', '#8c9e52', { side: THREE.DoubleSide });
  const flowerYellow = material('yellow', '#f2da7d');
  const flowerWhite = material('white', '#f8f2d8');
  const flowerPink = material('pink', '#dfa9a2');

  const grassUniforms = { time: { value: 0 }, wind: { value: 1 } };
  for (const gm of [grass, grassWarm]) {
    gm.onBeforeCompile = shader => {
      shader.uniforms.uTime = grassUniforms.time;
      shader.uniforms.uWind = grassUniforms.wind;
      shader.vertexShader = 'uniform float uTime; uniform float uWind; attribute float aWindWeight;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float bend = aWindWeight;
        transformed.x += sin(uTime * 1.25 + position.x * .19 + position.z * .25) * .12 * bend * uWind;
        transformed.z += cos(uTime * .82 + position.x * .18) * .065 * bend * uWind;`);
    };
    gm.customProgramCacheKey = () => `fenghe-grass-v4-${gm.name}`;
  }

  dressEarth(path, light);
  for (const m of [soil, clay, pathEdge]) patchHeightFog(m, light, { rootAo: false });
  for (const m of [stone, stoneLight, wood, woodDark, joinery, fern, flowerYellow, flowerWhite, flowerPink]) {
    patchHeightFog(m, light, { rootAo: true, aoBase: -.05, aoMin: .64, aoRange: .32 });
  }
  patchHeightFog(grass, light, { rootAo: false });
  patchHeightFog(grassWarm, light, { rootAo: false });

  function add(geometry, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (mat === grass || mat === grassWarm) {
      const p = g.attributes.position, weights = new Float32Array(p.count);
      if (geometry.type !== 'BoxGeometry') {
        let root = Infinity;
        for (let i = 0; i < p.count; i++) root = Math.min(root, p.getY(i));
        for (let i = 0; i < p.count; i++) { const h = Math.max(0, (p.getY(i) - root) * sy); weights[i] = Math.min(h * h, 2.5); }
      }
      g.setAttribute('aWindWeight', new THREE.BufferAttribute(weights, 1));
    }
    euler.set(rx, ry, rz); quat.setFromEuler(euler); vector.set(x, y, z); scale.set(sx, sy, sz);
    matrix.compose(vector, quat, scale); g.applyMatrix4(matrix);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(g);
  }

  const cube = new THREE.BoxGeometry(1, 1, 1);
  const ico = new THREE.IcosahedronGeometry(1, 1);
  const sphere = new THREE.IcosahedronGeometry(1, 2);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
  const cone = new THREE.ConeGeometry(1, 1, 8);
  function box(mat, x, y, z, sx, sy, sz, ry = 0, rz = 0, rx = 0) { add(cube, mat, x, y, z, sx, sy, sz, rx, ry, rz); }
  function ball(mat, x, y, z, sx, sy, sz = sx) { add(sphere, mat, x, y, z, sx, sy, sz, 0, rand(0, 6.28)); }
  function pole(mat, x, y, z, r, h, rx = 0, rz = 0) { add(cylinder, mat, x, y, z, r, h, r, rx, 0, rz); }

  const pathRibbons = [
    [[[-6.2, 2], [-2.4, 1.1], [3.2, .4], [8, -2.3]], 1.8, .028],
    [[[8.5, -10.8], [3.5, -10.8], [-1.6, -10.8]], 2.6, .033],
    [[[-7.2, 8.8], [-10.5, 13.5], [-12.5, 18.5], [-16.2, 22.4]], 1.75, .038],
    [[[4.7, 13], [4.7, 10], [4.6, 7.9], [4.25, 5.7], [3.15, 2.8]], 2.05, .043],
    [[[15.8, -18.5], [17.4, -18.5]], 2.4, .034],
    [[[0.4, -18.5], [1.2, -18.5]], 2.2, .034],
    [[[16.5, -28.5], [16.5, -31.5]], 2.4, .035],
    [[[8.0, -33.2], [3.6, -33.2]], 2.4, .035],
  ];
  const yardStations = STATIONS.filter(st => ['water', 'compost'].includes(st.type) || st.id === 'west-depot');

  const branchChannels = [
    [[25.2, -38], [7.4, -38], [5.7, -38]],
    [[25.2, -4], [22.1, -4]],
    [[25.2, 4], [15, 4], [11.4, 3.0], [10.3, 1.35], [11.15, -1.52]],
    [[25.2, 18], [32, 18], [32, 23], [33.1, 23]],
  ];
  function openGrassMask(x, z) {
    if (x < -64 || x > 66 || z < -54 || z > 58) return 0;
    if (x < -5 && z < 11) return 0; // 西/北麦海已有独立缓坡系统
    if (inBaseYard(x, z, 1.8)) return 0; // 云禾分院大院、北坪与商队广场保持平整
    if (isGardenReserved(x, z, 2.2) || inVistaPaddy(x, z, 2.2)) return 0;
    let mask = 1;
    const pondD = Math.hypot((x - pondCenter.x) / 1.1, z - pondCenter.z);
    if (pondD < 10.5) mask *= THREE.MathUtils.smoothstep(pondD, 7.6, 10.5);
    if (mask <= .001) return 0;
    const chD = lineDistance(x, z, channelPoints);
    if (chD < 4.0) mask *= THREE.MathUtils.smoothstep(chD, 1.8, 4.0);
    if (mask <= .001) return 0;
    for (let i = 0; i < branchChannels.length; i++) {
      const bd = lineDistance(x, z, branchChannels[i]);
      if (bd < 3.4) mask *= THREE.MathUtils.smoothstep(bd, 1.4, 3.4);
      if (mask <= .001) return 0;
    }
    for (let i = 0; i < roadSegments.length; i++) {
      const rd = lineDistance(x, z, roadSegments[i]);
      if (rd < 5.0) mask *= THREE.MathUtils.smoothstep(rd, 2.4, 5.0);
      if (mask <= .001) return 0;
    }
    for (let i = 0; i < pathRibbons.length; i++) {
      const pd = lineDistance(x, z, pathRibbons[i][0]);
      if (pd < 3.6) mask *= THREE.MathUtils.smoothstep(pd, 1.6, 3.6);
      if (mask <= .001) return 0;
    }
    for (let i = 0; i < FIELD_DEFS.length; i++) {
      const f = FIELD_DEFS[i];
      const fd = Math.hypot(Math.max(0, Math.abs(x - f.cx) - f.width * .5), Math.max(0, Math.abs(z - f.cz) - f.depth * .5));
      if (fd < 3.8) mask *= THREE.MathUtils.smoothstep(fd, 1.0, 3.8);
      if (mask <= .001) return 0;
    }
    for (let i = 0; i < STATIONS.length; i++) {
      const st = STATIONS[i];
      const sd = Math.hypot(x - st.x, z - st.z);
      const r0 = st.radius + .8;
      if (sd < r0 + 2.8) mask *= THREE.MathUtils.smoothstep(sd, r0, r0 + 2.8);
      if (mask <= .001) return 0;
    }
    for (let i = 0; i < staticAssetPts.length; i++) {
      const pt = staticAssetPts[i];
      const ad = Math.hypot(x - pt[0], z - pt[1]);
      if (ad < 3.4) mask *= THREE.MathUtils.smoothstep(ad, 1.8, 3.4);
      if (mask <= .001) return 0;
    }
    return mask;
  }

  function terrainHeight(x, z) {
    const outside = Math.max(Math.abs(x) - 69, Math.abs(z) - 61, 0);
    const fade = THREE.MathUtils.smoothstep(outside, 0, 32);
    // 西向与北向统一打开为舒缓宽广的金麦缓坡平野（起步平缓、40m 渐进抬升，无突兀陡坎）
    const openSector = (1 - THREE.MathUtils.smoothstep(x, -2, 20)) * (1 - THREE.MathUtils.smoothstep(z, 12, 34));
    const westOut = 1 - THREE.MathUtils.smoothstep(x, -96, -56);
    const northOut = 1 - THREE.MathUtils.smoothstep(z, -86, -42);
    const nwOut = Math.max(westOut, northOut) * openSector;
    const nwSwell = nwOut * (1.45 + .52 * Math.sin(x * .055 + .6) * Math.cos(z * .052) + .34 * Math.cos(z * .068 - x * .04));
    const westKnoll = .85 * Math.exp(-(((x + 78.5) / 16) ** 2 + ((z + 31.0) / 16) ** 2));
    // 东翼与东北镜面梯田缓阶基床：压低外圈高坡避免地皮穿透镜面水田
    const eastCorridor = THREE.MathUtils.smoothstep(x, 56, 63) * (1 - THREE.MathUtils.smoothstep(x, 97, 112))
      * THREE.MathUtils.smoothstep(z, -58, -46) * (1 - THREE.MathUtils.smoothstep(z, 38, 52));
    const neCorridor = THREE.MathUtils.smoothstep(x, 22, 32) * (1 - THREE.MathUtils.smoothstep(x, 60, 74))
      * THREE.MathUtils.smoothstep(z, -82, -73) * (1 - THREE.MathUtils.smoothstep(z, -52, -46));
    const terraceMask = Math.max(eastCorridor, neCorridor);
    const terraceShelf = .12 + THREE.MathUtils.smoothstep(x, 62, 100) * .56 + THREE.MathUtils.smoothstep(-z, 52, 78) * .42;
    const rimHills = 4.2 + Math.sin(x * .065 + 1) * 2.1 + Math.cos(z * .071 - 2) * 1.8 + Math.sin(x * .035 + z * .09) * 1.2;
    const gentlePlain = .75 + Math.sin(x * .042 + 1) * .32 + Math.cos(z * .048 - 1.4) * .28;
    const rimTarget = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rimHills, gentlePlain, openSector), terraceShelf, terraceMask);
    // 全图开阔草地自然微起伏（严格避让建筑、田块、道路、水域与静态资产，零浮空零穿模）
    const gm = openGrassMask(x, z);
    const microRelief = gm > 0 ? gm * (
      .26 + .16 * Math.sin(x * .085 + .4) * Math.cos(z * .078 - .7) + .11 * Math.cos(x * .048 - z * .062)
      + .58 * THREE.MathUtils.smoothstep(z, 36, 54) * THREE.MathUtils.smoothstep(x, 16, 46)
    ) : 0;
    return fade * rimTarget + nwSwell + westKnoll + wheatHillY(x, z) + microRelief - .1;
  }

  function groundHeight(x, z) {
    const hubY = baseHub.floorElevation(x, z);
    if (hubY !== null) return hubY;
    let h = terrainHeight(x, z);
    // 东渠亲水木栈台面抬升
    if (x > 22.9 && x < 24.6 && z > 4.95 && z < 9.65) {
      const dx = Math.max(0, Math.abs(x - 23.75) - .68);
      const dz = Math.max(0, Math.abs(z - 7.3) - 2.2);
      const ed = Math.hypot(dx, dz);
      if (ed < .35) h = Math.max(h, THREE.MathUtils.lerp(.285, h, THREE.MathUtils.smoothstep(ed, 0, .35)));
    }
    for (let segIdx = 0; segIdx < roadSegments.length; segIdx++) {
      const d = lineDistance(x, z, roadSegments[segIdx]);
      if (d < 2.2) h = Math.max(h, THREE.MathUtils.lerp(terrainHeight(x, z), h, THREE.MathUtils.smoothstep(d, 1.65, 2.2)));
    }
    for (const [pts, w, py] of pathRibbons) {
      const d = lineDistance(x, z, pts);
      const half = w * .5;
      if (d < half + .35) {
        const ribY = Math.max(terrainHeight(x, z), -.03) + py;
        h = Math.max(h, THREE.MathUtils.lerp(ribY, h, THREE.MathUtils.smoothstep(d, half * .85, half + .35)));
      }
    }
    for (const f of FIELD_DEFS) {
      const dx = Math.max(0, Math.abs(x - f.cx) - f.width * .5);
      const dz = Math.max(0, Math.abs(z - f.cz) - f.depth * .5);
      const edgeD = Math.hypot(dx, dz);
      if (edgeD < .45) {
        const bedY = f.kind === 'rice' ? .042 : (.010 + wheatHillY(x, z));
        h = Math.max(h, THREE.MathUtils.lerp(bedY, h, THREE.MathUtils.smoothstep(edgeD, 0, .45)));
      }
    }
    for (const p of vistaPaddies) {
      const edgeD = p.edgeDist(x, z);
      if (edgeD < .55) {
        h = Math.max(h, THREE.MathUtils.lerp(p.y + .042, h, THREE.MathUtils.smoothstep(edgeD, 0, .55)));
      }
    }
    for (const st of yardStations) {
      const r = st.radius * .68, d = Math.hypot(x - st.x, z - st.z);
      if (d < r + .35) h = Math.max(h, THREE.MathUtils.lerp(.039, h, THREE.MathUtils.smoothstep(d, r * .88, r + .35)));
    }
    return h;
  }

  // 生成 1024×1024 地形四通道权重贴图（R=夯土农机道, G=双辙车印, B=宋风青石板礼仪道, A=自然接地泥苔）
  function buildTerrainSplatMap() {
    if (typeof document === 'undefined') return null;
    const W = 1024, H = 1024;
    const toX = x => ((x + 120) / 240) * W;
    const toY = z => ((z + 110) / 220) * H;
    const pxW = W / 240;
    const makeLayer = () => {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      return [c, c.getContext('2d')];
    };
    const [cDirt, gDirt] = makeLayer();
    const [cRut, gRut] = makeLayer();
    const [cStone, gStone] = makeLayer();
    const [cSkirt, gSkirt] = makeLayer();

    const strokeCurve = (ctx, pts, widthM, alpha, fadeEnds = true, offsetSide = 0) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const len = curve.getLength();
      const steps = Math.max(24, Math.ceil(len * 2.2));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps, tm = (t0 + t1) * .5;
        const p0 = curve.getPointAt(t0), p1 = curve.getPointAt(t1);
        const d0 = curve.getTangentAt(t0), d1 = curve.getTangentAt(t1);
        const endFade = fadeEnds ? Math.min(THREE.MathUtils.smoothstep(tm * len, 0, 5.2), THREE.MathUtils.smoothstep((1 - tm) * len, 0, 5.2)) : 1;
        const w = widthM * (.78 + .22 * endFade) * pxW;
        const a = alpha * (.35 + .65 * endFade);
        ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, w);
        ctx.beginPath();
        ctx.moveTo(toX(p0.x - d0.z * offsetSide), toY(p0.z + d0.x * offsetSide));
        ctx.lineTo(toX(p1.x - d1.z * offsetSide), toY(p1.z + d1.x * offsetSide));
        ctx.stroke();
      }
    };
    const radialDisc = (ctx, x, z, rM, alpha) => {
      const cx = toX(x), cy = toY(z), rr = rM * pxW;
      const gr = ctx.createRadialGradient(cx, cy, rr * .15, cx, cy, rr);
      gr.addColorStop(0, `rgba(255,255,255,${alpha})`);
      gr.addColorStop(.72, `rgba(255,255,255,${(alpha * .55).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
    };

    // R & G: 二级有机微曲夯土农机道 + 柔和双车辙（尾端自然收窄渐隐）
    for (let idx = 0; idx < roadSegments.length; idx++) {
      const pts = roadSegments[idx];
      const fadeEnds = idx !== 0 && idx !== 4;
      strokeCurve(gDirt, pts, 3.85, .32, fadeEnds);
      strokeCurve(gDirt, pts, 3.05, .62, fadeEnds);
      strokeCurve(gDirt, pts, 2.35, .92, fadeEnds);
      for (const side of [-.72, .72]) {
        strokeCurve(gRut, pts, .56, .58, true, side);
      }
    }
    // 站点土坪与路口柔和圆弧过渡
    for (const st of yardStations) radialDisc(gDirt, st.x, st.z, st.id === 'west-depot' ? st.radius * 1.1 : st.radius * .86, .88);
    for (const [ix, iz, ir] of [[7.8, 13.4, 3.0], [28.4, 14.2, 2.9], [28.0, -22.2, 2.8], [8.6, -28.5, 2.9], [-6.4, 12.9, 2.7]]) {
      radialDisc(gDirt, ix, iz, ir, .78);
    }

    // B: 一级宋风青石板礼仪院道（大院前庭、分院连廊、车棚、北坪、商队坪、月门至井亭）
    const stonePaths = [
      [[8.5, -10.8], [3.5, -10.8], [-1.6, -10.8]],
      [[8.5, -10.8], [8.5, -12.6]],
      [[15.8, -18.5], [17.8, -18.5]],
      [[-.2, -18.5], [1.4, -18.5]],
      [[16.5, -28.2], [16.5, -31.8]],
      [[8.4, -33.2], [3.2, -33.2]],
      [[1.5, 13.4], [1.5, 11.2], [1.8, 7.6], [3.0, 2.8], [3.25, -3.85]],
      [[3.25, -3.85], [5.8, -6.5], [8.5, -10.8]],
    ];
    for (const sp of stonePaths) {
      strokeCurve(gStone, sp, 2.35, .42, false);
      strokeCurve(gStone, sp, 1.85, .96, false);
    }
    radialDisc(gStone, 8.5, -10.8, 3.2, .92);
    radialDisc(gStone, 3.25, -3.85, 2.6, .90);
    radialDisc(gStone, 1.5, 11.2, 2.2, .82);
    radialDisc(gStone, 1.6, -33.2, 3.4, .78);
    // 院墙内根夯土带、门道铺地：后门通北墙、月洞门通西陌、正门通前庭
    strokeCurve(gDirt, [[-3.1, -25.5], [-3.1, -22.4]], 1.5, .5, false);
    strokeCurve(gDirt, [[-3.0, -25.5], [16.4, -25.5]], 2.3, .5, false);
    strokeCurve(gDirt, [[.9, -9.1], [6.4, -9.1]], 1.0, .42, false);
    strokeCurve(gDirt, [[10.5, -9.15], [23.4, -9.15]], .9, .42, false);
    strokeCurve(gStone, [[8.5, -23.2], [8.5, -27.4]], 1.85, .96, false);
    strokeCurve(gStone, [[-7.2, -19.6], [-3.0, -19.6]], 1.6, .9, false);
    radialDisc(gStone, 8.4, -9.9, 2.3, .84);

    // A: 建筑台基、荷塘、东渠、孤立景石、树群接地泥苔过渡带
    radialDisc(gSkirt, pondCenter.x, pondCenter.z, 8.8, .92);
    strokeCurve(gSkirt, channelPoints, 3.4, .76, false);
    for (const bc of branchChannels) strokeCurve(gSkirt, bc, 2.5, .64, false);
    for (const [px, pz] of staticAssetPts) radialDisc(gSkirt, px, pz, 2.1, .65);
    for (const [fx, fz] of [[-24.5, 18.4], [8.5, -17.4], [-3.5, 24.5], [-16.2, 22.4], [15.5, 16.8]]) {
      radialDisc(gSkirt, fx, fz, 5.2, .55);
    }

    const dDirt = gDirt.getImageData(0, 0, W, H).data;
    const dRut = gRut.getImageData(0, 0, W, H).data;
    const dStone = gStone.getImageData(0, 0, W, H).data;
    const dSkirt = gSkirt.getImageData(0, 0, W, H).data;
    const raw = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const k = i * 4;
      raw[k] = dDirt[k + 3];
      raw[k + 1] = dRut[k + 3];
      raw[k + 2] = dStone[k + 3];
      raw[k + 3] = dSkirt[k + 3];
    }
    const tex = new THREE.DataTexture(raw, W, H, THREE.RGBAFormat);
    tex.flipY = true;
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  const terrain = new THREE.PlaneGeometry(240, 220, 128, 120);
  terrain.rotateX(-Math.PI / 2);
  const terrainP = terrain.attributes.position;
  const colors = new Float32Array(terrainP.count * 3);
  const green = new THREE.Color('#7f9058'), lightGreen = new THREE.Color('#b6a76c'), darkGreen = new THREE.Color('#5a7556');
  const wheatGold = new THREE.Color('#c99c42'), wheatShade = new THREE.Color('#9c742e');
  for (let i = 0; i < terrainP.count; i++) {
    const x = terrainP.getX(i), z = terrainP.getZ(i);
    terrainP.setY(i, terrainHeight(x, z));
    const mix = (Math.sin(x * .18 + z * .24) + Math.cos(x * .28 - z * .08) + 2) / 4;
    const c = green.clone().lerp(lightGreen, mix * .4).lerp(darkGreen, (1 - mix) * .35);
    // 西向与北向远景延展金麦丘陵：无缝覆盖西岭、西北与北坡，延续东西向 0.59m 麦垄条纹
    const inWestZone = (1 - THREE.MathUtils.smoothstep(x, -60, -54)) * THREE.MathUtils.smoothstep(x, -118, -104)
      * THREE.MathUtils.smoothstep(z, -98, -86) * (1 - THREE.MathUtils.smoothstep(z, 12, 24));
    const inNorthZone = THREE.MathUtils.smoothstep(x, -118, -104) * (1 - THREE.MathUtils.smoothstep(x, -9, -2))
      * THREE.MathUtils.smoothstep(z, -98, -86) * (1 - THREE.MathUtils.smoothstep(z, -46, -40));
    const farWheatMask = Math.max(inWestZone, inNorthZone);
    if (farWheatMask > .001) {
      const stripe = .5 + .5 * Math.cos(z * 10.65 + Math.sin(x * .06) * .8);
      const wCol = wheatShade.clone().lerp(wheatGold, .28 + stripe * .72);
      c.lerp(wCol, farWheatMask * .96);
    }
    c.multiplyScalar(rand(.97, 1.03)); c.toArray(colors, i * 3);
  }
  terrain.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrain.computeVertexNormals();
  const splatMap = buildTerrainSplatMap();
  const ground = new THREE.Mesh(terrain, dressEarth(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), light, false, splatMap));
  ground.receiveShadow = true;
  group.add(ground);

  // Three atmospheric mountain rings with open low-profile western sunset plain
  for (const [radius, base, tint, phase] of [[165, 9, '#637d75', .7], [208, 18, '#788e88', 2.4], [255, 28, '#93a39e', 4.1]]) {
    group.add(createMountainRing(radius, base, tint, phase, light));
  }

  const waterMaterial = createWater(light);
  function ribbon(points, width, mat, y = .012) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const vertices = [], indices = [];
    for (let i = 0; i <= 70; i++) {
      const t = i / 70, p = curve.getPoint(t), dir = curve.getTangent(t), n = new THREE.Vector3(-dir.z, 0, dir.x);
      const w = width * (.96 + .04 * Math.sin(i * 2.14));
      for (const side of [-1, 1]) {
        const x = p.x + n.x * w * .5 * side, z = p.z + n.z * w * .5 * side;
        vertices.push(x, Math.max(terrainHeight(x, z), -.03) + y, z);
      }
      if (i < 70) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    if (mat === waterMaterial) { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; group.add(m); }
    else { add(geo, mat); geo.dispose(); }
  }

  // 三级园林青石步汀小径（错落石步串联月门、茶寮、青梅席、古井与东渠木栈，零额外 Draw Call）
  const steppingRoutes = [
    [[1.5, 14.8], [-.4, 18.2], [-2.2, 21.4], [-3.5, 24.0]],
    [[-6.8, 13.6], [-9.4, 15.8], [-11.8, 18.0], [-14.8, 21.2]],
    [[3.6, -2.2], [6.4, -.5], [9.6, .8]],
    [[16.8, 12.6], [19.8, 10.2], [22.4, 8.2]],
    [[11.8, 25.8], [13.2, 27.6], [14.2, 29.2]],
    [[-2.75, -15.75], [-2.1, -14.7], [-1.7, -13.6]],
    [[11.0, -25.3], [13.2, -25.2], [15.6, -25.1], [17.8, -24.5], [19.6, -24.0]],
  ];
  for (const pts of steppingRoutes) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const count = Math.max(4, Math.floor(curve.getLength() / .92));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const p = curve.getPointAt(t), d = curve.getTangentAt(t);
      const jitter = ((i % 2) * 2 - 1) * .11;
      const sx = p.x - d.z * jitter, sz = p.z + d.x * jitter;
      const sy = terrainHeight(sx, sz) + .022;
      box(i % 3 === 0 ? stone : stoneLight, sx, sy, sz, rand(.56, .78), .055, rand(.42, .58), -Math.atan2(d.z, d.x) + rand(-.18, .18));
    }
  }
  // 道路弯道少量散落路肩碎石点缀（替代旧版密集灰色圆豆子）
  for (let segIdx = 0; segIdx < roadSegments.length; segIdx++) {
    const curve = new THREE.CatmullRomCurve3(roadSegments[segIdx].map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const len = curve.getLength();
    const count = Math.floor(len / 4.2);
    for (let j = 1; j < count; j++) {
      const p = curve.getPointAt(j / count), d = curve.getTangentAt(j / count);
      const side = j % 2 ? 1 : -1;
      const f = rand(1.62, 2.08);
      const px = p.x - d.z * side * f, pz = p.z + d.x * side * f;
      add(ico, j % 3 ? stone : stoneLight, px, terrainHeight(px, pz) + .018, pz, rand(.07, .16), rand(.035, .075), rand(.08, .18), .1, rand(0, 6.28));
    }
  }

  // 水田田埂与水面
  // 自然曲岸田埂：不规则土埂 + 缓坡草岸 + 进出水口（格位与水面不变，仅替换直角埂框）
  const bundDress = [];
  const notchWater = [];
  const bundPos = [], bundCol = [], bundIdx = [];
  const tone = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
  const toneWet = tone('#86724c'), toneClay = tone('#a78d5f'), toneEarth = tone('#8a7a50'), toneMeadow = tone('#7f9058'), toneMeadowDark = tone('#748650');
  function organicBund(f, opt = {}) {
    const hw = f.width / 2 - .17, hd = f.depth / 2 - .17, rc = 1.5;
    const pts = [];
    const edge = (x0, z0, x1, z1, nx, nz) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / .5));
      for (let i = 1; i < n; i++) pts.push({ x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n, nx, nz, corner: 0 });
    };
    const corner = (cx, cz, a0) => {
      for (let i = 0; i <= 6; i++) {
        const a = a0 + i / 6 * Math.PI / 2;
        pts.push({ x: f.cx + cx + Math.cos(a) * rc, z: f.cz + cz + Math.sin(a) * rc, nx: Math.cos(a), nz: Math.sin(a), corner: Math.sin(i / 6 * Math.PI) });
      }
    };
    edge(f.cx + hw, f.cz - hd + rc, f.cx + hw, f.cz + hd - rc, 1, 0);
    corner(hw - rc, hd - rc, 0);
    edge(f.cx + hw - rc, f.cz + hd, f.cx - hw + rc, f.cz + hd, 0, 1);
    corner(-(hw - rc), hd - rc, Math.PI / 2);
    edge(f.cx - hw, f.cz + hd - rc, f.cx - hw, f.cz - hd + rc, -1, 0);
    corner(-(hw - rc), -(hd - rc), Math.PI);
    edge(f.cx - hw + rc, f.cz - hd, f.cx + hw - rc, f.cz - hd, 0, -1);
    corner(hw - rc, -(hd - rc), Math.PI * 1.5);
    const N = pts.length;
    let L = 0;
    for (let i = 0; i < N; i++) {
      const a = pts[i], b = pts[(i + 1) % N];
      a.s = L; L += Math.hypot(b.x - a.x, b.z - a.z);
    }
    const ph = Array.from({ length: 8 }, () => rand(0, 6.28));
    const wave = (s, freq, p) => Math.sin(Math.max(1, Math.round(freq * L / 6.283)) * 6.283 * s / L + p);
    const notches = (opt.notches || []).map(n => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < N; i++) {
        const d = Math.hypot(pts[i].x - n.x, pts[i].z - n.z);
        if (d < bd) { bd = d; best = i; }
      }
      return { ...n, s: pts[best].s, i: best };
    });
    const rows = [];
    for (let i = 0; i < N; i++) {
      const p = pts[i], side = p.nz < -.5 ? 'n' : p.nz > .5 ? 's' : p.nx > .5 ? 'e' : 'w';
      let dip = 0;
      for (const n of notches) {
        const ds = Math.min(Math.abs(p.s - n.s), L - Math.abs(p.s - n.s));
        dip = Math.max(dip, Math.exp(-((ds / .42) ** 2)));
      }
      const topW = .27 + .06 * wave(p.s, .9, ph[0]) + .03 * wave(p.s, 2.3, ph[1]);
      let ext = .9 + .65 * wave(p.s, .55, ph[2]) + .3 * wave(p.s, 1.7, ph[3]) + p.corner * .8;
      ext = Math.min(ext, (opt.max && opt.max[side]) ?? 2.4);
      const inw = THREE.MathUtils.clamp(.24 + .2 * wave(p.s, .75, ph[6]) + .08 * wave(p.s, 2.1, ph[7]), 0, .46) * (1 - dip);
      ext = Math.max(ext, inw + topW + .12);
      const fx = p.x + p.nx * ext, fz = p.z + p.nz * ext;
      if (nearRoad(fx, fz, -.5) || STATIONS.some(st => Math.hypot(fx - st.x, fz - st.z) < st.radius * .8)) ext = inw + topW + .14;
      const mid = inw + topW + (ext - inw - topW) * .42;
      const gx = p.x + p.nx * mid, gz = p.z + p.nz * mid;
      const footY = terrainHeight(fx, fz) - .03;
      const midY = Math.max(footY, THREE.MathUtils.lerp(.2, terrainHeight(gx, gz), .6));
      const h = THREE.MathUtils.lerp(.2 + .022 * wave(p.s, 1.3, ph[4]), .04, dip);
      rows.push({ p, topW, ext, h, footY, midY, inw, jit: .95 + .08 * wave(p.s, 2.9, ph[5]) });
      bundDress.push({ x: fx, z: fz, nx: p.nx, nz: p.nz, corner: p.corner, dip, field: f.id });
    }
    const m = 6, base = bundPos.length / 3;
    for (let i = 0; i < N; i++) {
      const r = rows[i], p = r.p, mid = r.inw + r.topW + (r.ext - r.inw - r.topW) * .42;
      const section = [
        [r.inw, .03, toneWet], [r.inw + .015, r.h, toneClay], [r.inw + r.topW * .62, r.h + .014, toneClay],
        [r.inw + r.topW + .03, r.h + .01, toneEarth], [mid, r.midY, toneMeadow], [r.ext, r.footY, toneMeadowDark],
      ];
      for (const [o, y, c] of section) {
        bundPos.push(p.x + p.nx * o, y, p.z + p.nz * o);
        bundCol.push(c[0] * r.jit, c[1] * r.jit, c[2] * r.jit);
      }
      const a = base + i * m, b = base + ((i + 1) % N) * m;
      for (let k = 0; k < m - 1; k++) bundIdx.push(a + k, b + k + 1, a + k + 1, a + k, b + k, b + k + 1);
    }
    for (const n of notches) {
      const p = rows[n.i].p, tx = -p.nz, tz = p.nx, ry = Math.atan2(-tz, tx);
      box(woodDark, p.x + p.nx * .12, .2, p.z + p.nz * .12, .07, .34, .07, ry);
      box(wood, p.x + p.nx * .12, .15, p.z + p.nz * .12, .62, .2, .04, ry);
      for (const s of [-1, 1]) {
        const sx = p.x + p.nx * .16 + tx * s * .52, sz = p.z + p.nz * .16 + tz * s * .52;
        box(stoneLight, sx, .15, sz, .34, .1, .46, ry + rand(-.2, .2));
        const rx = p.x + p.nx * .64 + tx * s * .48, rz = p.z + p.nz * .64 + tz * s * .48;
        add(ico, s > 0 ? stone : stoneLight, rx, terrainHeight(rx, rz) + .06, rz, rand(.16, .26), rand(.08, .13), rand(.16, .26), .06, rand(0, 6.28));
      }
      if (n.wet !== false) notchWater.push([p.x, p.z, p.nx, p.nz]);
    }
  }
  const organicFields = {
    'north-pond': { notches: [{ x: 33.95, z: -40.5 }, { x: 51.5, z: -26.35 }] },
    'lotus-wind': { notches: [{ x: 33.1, z: 23, wet: false }, { x: 40.5, z: 41.3 }] },
    brook: { max: { n: .3, s: .34, e: .7, w: .7 }, notches: [{ x: 21.85, z: -4, wet: false }, { x: 11.15, z: -.05, wet: false }] },
  };
  for (const f of FIELD_DEFS.filter(f => f.kind === 'rice')) {
    box(soil, f.cx, -.08, f.cz, f.width + .22, .24, f.depth + .22);
    if (organicFields[f.id]) { organicBund(f, organicFields[f.id]); continue; }
    for (const side of [-1, 1]) {
      box(clay, f.cx + side * f.width * .5, .055, f.cz, .34, .30, f.depth + .34);
      box(clay, f.cx, .055, f.cz + side * f.depth * .5, f.width + .34, .30, .34);
      box(grass, f.cx + side * f.width * .5, .214, f.cz, .34, .025, f.depth + .34);
      box(grass, f.cx, .214, f.cz + side * f.depth * .5, f.width + .34, .025, .34);
    }
  }
  const waterSurface = geo => { const m = new THREE.Mesh(geo, waterMaterial); m.receiveShadow = true; return m; };
  for (const f of FIELD_DEFS.filter(f => f.kind === 'rice')) {
    const paddy = waterSurface(new THREE.PlaneGeometry(f.width - .34, f.depth - .34));
    paddy.rotation.x = -Math.PI / 2;
    paddy.position.set(f.cx, .066, f.cz);
    paddy.name = f.name + ' water';
    group.add(paddy);
  }
  if (notchWater.length) {
    const pos = [], idx = [];
    for (const [px, pz, nx, nz] of notchWater) {
      const tx = -nz, tz = nx, base = pos.length / 3;
      const far = [px + nx * 1.75, pz + nz * 1.75];
      const farY = terrainHeight(far[0], far[1]) - .05;
      for (const [o, hw, y] of [[-.12, .27, .066], [.9, .22, .066], [1.75, .15, farY]]) {
        for (const s of [-1, 1]) pos.push(px + nx * o + tx * hw * s, y, pz + nz * o + tz * hw * s);
      }
      for (let k = 0; k < 2; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const ditch = waterSurface(geo);
    ditch.name = 'Paddy inlet and outlet water';
    group.add(ditch);
  }
  if (bundPos.length) {
    const bankGeo = new THREE.BufferGeometry();
    bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(bundPos, 3));
    bankGeo.setAttribute('color', new THREE.Float32BufferAttribute(bundCol, 3));
    bankGeo.setIndex(bundIdx);
    bankGeo.computeVertexNormals();
    const bank = new THREE.Mesh(bankGeo, patchHeightFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: .42 }), light, { rootAo: false }));
    bank.name = 'Organic paddy banks';
    bank.receiveShadow = true;
    group.add(bank);
  }
  // 东翼与东北等高线月牙弧形梯田：逐级抬升的弧形土坡护墙、弧形青草埂顶与曲水明镜
  function makeShapeFromPts(pts) {
    const sh = new THREE.Shape();
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      if (i === 0) sh.moveTo(px, -pz); else sh.lineTo(px, -pz);
    }
    sh.closePath();
    return sh;
  }
  for (const p of vistaPaddies) {
    const wallH = p.y + .72;
    // 1. 弧形梯田湿土护坡台座
    const wallShape = makeShapeFromPts(p.outlinePoints(30, -.36));
    const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: wallH, bevelEnabled: false, curveSegments: 1 });
    wallGeo.rotateX(-Math.PI / 2);
    const wallMesh = new THREE.Mesh(wallGeo, soil);
    wallMesh.position.y = p.y - wallH - .01;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);

    // 2. 弧形田埂土坝（环形中空挤出，完整包绕月牙水田）+ 青草埂顶
    const bundShape = makeShapeFromPts(p.outlinePoints(30, -.18));
    const holePts = p.outlinePoints(30, .28).reverse();
    const holePath = new THREE.Path();
    for (let i = 0; i < holePts.length; i++) {
      if (i === 0) holePath.moveTo(holePts[i][0], -holePts[i][1]);
      else holePath.lineTo(holePts[i][0], -holePts[i][1]);
    }
    holePath.closePath();
    bundShape.holes.push(holePath);

    const bundGeo = new THREE.ExtrudeGeometry(bundShape, { depth: .34, bevelEnabled: false, curveSegments: 1 });
    bundGeo.rotateX(-Math.PI / 2);
    const bundMesh = new THREE.Mesh(bundGeo, clay);
    bundMesh.position.y = p.y - .15;
    bundMesh.receiveShadow = true; bundMesh.castShadow = true;
    group.add(bundMesh);

    const capGeo = new THREE.ShapeGeometry(bundShape, 1);
    capGeo.rotateX(-Math.PI / 2);
    const capMesh = new THREE.Mesh(capGeo, grass);
    capMesh.position.y = p.y + .202;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    // 3. 弧形月牙水镜（共享 waterMaterial 映照天光晚霞）
    const waterShape = makeShapeFromPts(p.outlinePoints(30, .24));
    const waterGeo = new THREE.ShapeGeometry(waterShape, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const mirror = waterSurface(waterGeo);
    mirror.position.y = p.y + .065;
    mirror.name = 'Vista crescent terraced paddy water';
    group.add(mirror);
  }
  const pondShape = new THREE.Shape();
  for (let i = 0; i <= 50; i++) {
    const a = i / 50 * Math.PI * 2, r = 6.6 + Math.sin(a * 3) * .6 + Math.cos(a * 5) * .3;
    const x = Math.cos(a) * r * .82, z = Math.sin(a) * r * .82;
    if (i === 0) pondShape.moveTo(x, -z); else pondShape.lineTo(x, -z);
  }
  const pondGeo = new THREE.ShapeGeometry(pondShape, 40);
  pondGeo.rotateX(-Math.PI / 2);
  const pond = waterSurface(pondGeo);
  pond.position.set(pondCenter.x, .025, pondCenter.z);
  group.add(pond);
  const pondBase = new THREE.Mesh(pondGeo.clone(), soil);
  pondBase.position.set(pondCenter.x, -.01, pondCenter.z);
  pondBase.scale.set(1.06, 1, 1.06);
  pondBase.receiveShadow = true;
  group.add(pondBase);
  // 非对称江南理水石岸：4 组大小错落的假山叠石 + 大段自然芦苇泥岸（告别等距珍珠项链石圈）
  const pondRockGroups = [
    { a: .42, main: [.88, .56, .76], subs: 5 },
    { a: 1.92, main: [.78, .48, .72], subs: 4 },
    { a: 3.78, main: [.95, .62, .82], subs: 5 },
    { a: 5.24, main: [.72, .44, .66], subs: 4 },
  ];
  for (const grp of pondRockGroups) {
    const r0 = 6.6 + Math.sin(grp.a * 3) * .6 + Math.cos(grp.a * 5) * .3;
    const bx = pondCenter.x + Math.cos(grp.a) * (r0 + .12) * .82;
    const bz = pondCenter.z + Math.sin(grp.a) * (r0 * .82 + .10);
    add(ico, stone, bx, .18, bz, ...grp.main, .08, rand(0, 6.28));
    for (let k = 0; k < grp.subs; k++) {
      const da = grp.a + rand(-.32, .32);
      const rr = 6.6 + Math.sin(da * 3) * .6 + Math.cos(da * 5) * .3;
      const sx = pondCenter.x + Math.cos(da) * (rr + rand(-.15, .55)) * .82;
      const sz = pondCenter.z + Math.sin(da) * (rr * .82 + rand(-.15, .55));
      add(ico, k % 2 ? stoneLight : stone, sx, .10, sz, rand(.24, .56), rand(.14, .34), rand(.24, .52), rand(-.1, .15), rand(0, 6.28));
    }
  }
  for (let i = 0; i < 13; i++) { const z = 29.4 + i * .39; box(wood, 14.35, .5 + Math.sin(i / 12 * Math.PI) * .3, z, 2.65, .19, .34); }
  for (const x of [13.05, 15.65]) {
    for (const z of [29.4, 31.7, 34.1]) { pole(woodDark, x, .95, z, .075, 1.3); ball(wood, x, 1.65, z, .11, .1); }
    box(wood, x, 1.35, 31.8, .1, .1, 5.1); box(wood, x, .95, 31.8, .08, .08, 5.1);
  }
  colliders.push({ x: pondCenter.x, z: pondCenter.z, r: 5.15 });

  // 灌溉水渠与分水闸
  function channel(points, width = 1.1) {
    ribbon(points, width + .7, soil, .006); ribbon(points, width, waterMaterial, .065);
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1], b = points[j], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), ry = -Math.atan2(dz, dx), nx = -dz / length, nz = dx / length;
      for (const side of [-1, 1]) box(clay, (a[0] + b[0]) * .5 + nx * (width * .5 + .18) * side, .045, (a[1] + b[1]) * .5 + nz * (width * .5 + .18) * side, length, .23, .22, ry);
    }
  }
  channel(channelPoints);
  channel([[25.2, -38], [7.4, -38], [5.7, -38]], .8);
  channel([[25.2, -4], [22.1, -4]], .8);
  channel([[25.2, 4], [15, 4], [11.4, 3.0], [10.3, 1.35], [11.15, -1.52]], .72);
  for (const x of [9.78, 10.82]) box(woodDark, x, .47, 1.35, .13, .94, .15);
  box(wood, 10.30, .88, 1.35, 1.24, .14, .16);
  const gate = new THREE.Mesh(new THREE.BoxGeometry(.89, .52, .095), joinery);
  gate.position.set(10.3, .28, 1.35); gate.castShadow = true; gate.receiveShadow = true;
  group.add(gate);
  const gateHandle = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .4, 6), woodDark);
  gateHandle.position.y = .34; gate.add(gateHandle);
  let gateTime = 0;
  const fall = new THREE.Mesh(new THREE.BoxGeometry(.72, .06, .77), new THREE.MeshBasicMaterial({ color: '#a2d5bd', transparent: true, opacity: 0, depthWrite: false }));
  fall.position.set(10.48, .112, .94); group.add(fall);
  channel([[25.2, 18], [32, 18], [32, 23], [33.1, 23]], .8);
  for (const p of [[8, -38, 3.8, 1.65], [25.2, 14, 1.9, 3.8], [28, 18, 3.8, 1.6], [25.2, -22, 1.9, 5.1], [28, 46, 3.8, 1.6]]) {
    box(stoneLight, p[0], .06, p[1], p[2], .22, p[3]);
  }
  // 东渠水车旁亲水木栈台（临水观水车、青石踏步、低矮木桩与缆柱）
  for (const bx of [23.32, 24.18]) {
    box(woodDark, bx, .18, 7.3, .11, .12, 4.35);
    for (const bz of [5.35, 6.65, 7.95, 9.25]) pole(woodDark, bx, .02, bz, .075, .52);
  }
  for (let i = 0; i < 14; i++) {
    const pz = 5.18 + i * .325;
    box(i % 3 === 0 ? joinery : wood, 23.75, .265, pz, 1.34 + (i % 2) * .04, .055, .275, (i % 3 - 1) * .006);
  }
  for (const bz of [5.15, 9.45]) {
    pole(woodDark, 24.36, .48, bz, .085, .64);
    ball(wood, 24.36, .82, bz, .095, .075);
  }
  box(stoneLight, 23.75, .07, 9.95, 1.15, .14, .58, .03);
  box(stone, 22.82, .05, 7.3, .62, .12, 1.05, -.04);
  // 软化东渠直岸：沿水渠两岸点缀溪畔卵石（避开路口石桥与亲水木栈）
  for (let cz = -20; cz <= 22; cz += 2.35) {
    if (Math.abs(cz - 14) < 2.6 || Math.abs(cz + 22) < 3.0) continue;
    for (const side of [-1, 1]) {
      if (side === -1 && cz > 4.2 && cz < 10.6) continue;
      const rx = 25.2 + side * rand(.72, 1.04);
      const rz = cz + rand(-.7, .7);
      add(ico, Math.abs(Math.round(cz)) % 2 ? stone : stoneLight, rx, .09, rz, rand(.16, .34), rand(.09, .18), rand(.18, .36), .08, rand(0, 6.28));
    }
  }

  // 树木林带
  const treeSpots = [
    [-59, -42, 1.2], [-60, -7, 1.1], [-60, 28, 1.15], [-54, 45, .95], [-31, 44, 1.1], [-16, 49, .85],
    [3, 49, .75], [15, 48, .9], [47, 48, 1.1], [64, 34, 1.1], [64, 1, 1.15], [65, -35, 1.1],
    [-27, -13, .65], [-12, -29, .75], [22, -31, .95], [16, 4, .8], [17, -34, 1.05], [14, 21, .8], [14, 41, .75],
  ];
  function plantTree(x, z, size, type) {
    const yaw = rand(0, Math.PI * 2);
    planting[type].push([x, terrainHeight(x, z) + .015, z, size, yaw]);
    if (Math.abs(x) < 69 && Math.abs(z) < 61) colliders.push({ x, z, r: (type === 'oak' ? .38 : .19) * size });
  }
  treeSpots.forEach(([x, z, s], i) => {
    if (x < -45 && z > -46 && z < 26) return; // 西向金麦海视野走廊保持纯净通透
    if (!reserved(x, z, 1.3) && i % 3 === 0) plantTree(x, z, s, 'oak');
  });
  for (const [x, z, s, t] of [[-7.4, -29.8, 1.19, 'oak']]) plantTree(x, z, s, t);
  for (const [x, z] of [[13.1, 25.2]]) colliders.push({ x, z, r: .33 });
  // 西岭黄昏孤树地标：矗立于金麦缓坡脊顶，独树阔冠剪影承接落日余晖与丁达尔光柱
  planting.oak.push([-78.5, terrainHeight(-78.5, -31.0) + .015, -31.0, 2.35, .42]);
  // 3 组高低错落的非对称远景林团（打破等距排队感，正西落日与正北麦海保留开阔呼吸留白）
  const distantWestOaks = [
    // 西南翼密林团
    [-95, 29, 1.55], [-101, 26, .92], [-105, 32, 1.18], [-90, 35, .82], [-112, 22, 1.25],
    // 远西山脊小聚落（避开正西日落走廊）
    [-116, -8, 1.38], [-112, -13, .76],
    // 西北—正北两簇疏朗远岭林团
    [-108, -82, 1.48], [-102, -87, .88], [-94, -89, 1.05],
    [-46, -96, 1.62], [-39, -99, .95], [-18, -94, 1.34],
  ];
  for (const [ox, oz, os] of distantWestOaks) {
    planting.oak.push([ox, terrainHeight(ox, oz) + .015, oz, os, rand(0, Math.PI * 2)]);
  }
  // 远山林带：西向与北向大开阔走廊打开成连绵金麦缓坡，东/东北镜面梯田走廊外推林线至梯田后山
  for (let i = 0; i < 128; i++) {
    const baseA = (i / 128) * 6.283;
    const dWest = Math.atan2(Math.sin(baseA - 3.85), Math.cos(baseA - 3.85));
    if (Math.abs(dWest) < 1.42) continue; // 西向 + 西北 + 北向大开阔麦海视野走廊
    if (Math.abs(dWest) < 1.65 && i % 2 === 0) continue; // 走廊两侧自然稀疏过渡
    const clusterWave = Math.sin(baseA * 7 + .8) * .5 + Math.cos(baseA * 11 - .4) * .5;
    if (clusterWave < -.58 && i % 2 === 0) continue;
    const a = baseA + rand(-.042, .042) + clusterWave * .018;
    const dEast = Math.atan2(Math.sin(a + .28), Math.cos(a + .28));
    const inEastVista = Math.abs(dEast) < .92;
    const depthMix = random();
    const rx = inEastVista ? rand(103, 124) : (depthMix < .35 ? rand(72, 84) : depthMix < .78 ? rand(84, 104) : rand(104, 122));
    const rz = inEastVista ? rand(78, 104) : (depthMix < .35 ? rand(65, 76) : depthMix < .78 ? rand(76, 92) : rand(92, 106));
    const tx = Math.cos(a) * rx, tz = Math.sin(a) * rz;
    if (inVistaPaddy(tx, tz, 3.0)) continue;
    const s = depthMix < .3 ? rand(.62, 1.15) : rand(.88, 1.92);
    plantTree(tx, tz, s, 'oak');
    if (clusterWave > .32 && random() < .55) {
      const ca = a + rand(-.022, .022);
      const cx = Math.cos(ca) * (rx + rand(-4.5, 4.5)), cz = Math.sin(ca) * (rz + rand(-4.5, 4.5));
      if (!inVistaPaddy(cx, cz, 3.0)) plantTree(cx, cz, rand(.54, 1.08), 'oak');
    }
  }

  // 古井与东渠水亭（硬边大圆盘交由地形 Splat Map 柔化融合，仅留紧贴井口的石台垫圈）
  const yardGeo = new THREE.CircleGeometry(1, 20); yardGeo.rotateX(-Math.PI / 2);
  for (const station of STATIONS.filter(st => st.type === 'water')) {
    const rScale = station.radius * .34;
    add(yardGeo, stone, station.x, .016, station.z, rScale, 1, rScale);
  }

  // 西陌田畔大粮仓：三面封闭、一面开口（朝北面向金麦海与大路）的茅草棚屋 + 随粮递增堆高的粮草垛
  const westDepotGroup = new THREE.Group();
  westDepotGroup.name = 'WestFieldThatchedGranary';
  const wdX = -24.5, wdZ = 18.4;
  westDepotGroup.position.set(wdX, 0, wdZ);
  group.add(westDepotGroup);

  function makeThatchTexture() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c4a456';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      const len = 28 + (i % 44);
      ctx.strokeStyle = i % 3 === 0 ? '#dfc578' : i % 3 === 1 ? '#9d7f3e' : '#b8964a';
      ctx.lineWidth = 1.6 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 5) - 2) * 1.4, y + len);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
  }
  function makeGranaryPlaqueTexture() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#43301f';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#c7a45e';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 140);
    ctx.fillStyle = '#f2d99b';
    ctx.font = 'bold 74px "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('西 陌 粮 仓', 256, 84);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const wdThatchMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#cfb162', map: makeThatchTexture(), roughness: .96 }), light, { rootAo: true, aoMin: .7, aoRange: .35 });
  const wdThatchDarkMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#b49246', map: makeThatchTexture(), roughness: .98 }), light, { rootAo: true, aoMin: .66, aoRange: .35 });
  const wdPlankMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#846644', roughness: .92 }), light, { rootAo: true, aoMin: .68, aoRange: .35 });
  const wdTimberMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#523e2a', roughness: .9 }), light, { rootAo: true, aoMin: .66, aoRange: .35 });
  const wdWallBaseMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#b29b6e', roughness: .95 }), light, { rootAo: true, aoMin: .72, aoRange: .32 });
  const wdPlinthMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#a8a594', roughness: .94 }), light, { rootAo: true, aoMin: .74, aoRange: .3 });
  const wdSackMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#c8ab74', roughness: .94 }), light, { rootAo: true, aoMin: .7, aoRange: .32 });
  const wdSackAltMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#b7975e', roughness: .95 }), light, { rootAo: true, aoMin: .7, aoRange: .32 });
  const wdStrawBaleMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#dfbe5c', roughness: .95 }), light, { rootAo: true, aoMin: .72, aoRange: .32 });
  const wdRibbonMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#b83c2c', roughness: .75 }), light, { rootAo: false });
  const wdLanternGlowMat = new THREE.MeshStandardMaterial({ color: '#fff0c4', emissive: '#ffba52', emissiveIntensity: .3, roughness: .35 });

  const wdAdd = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true, recv = true, parentObj = westDepotGroup) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parentObj.add(m);
    return m;
  };

  // 1) 石砌防潮台基与北面敞口坡道 (宽 6.8m × 深 4.8m，敞口朝 -Z)
  wdAdd(new THREE.BoxGeometry(7.2, .26, 5.2), wdPlinthMat, 0, .13, 0, 0, 0, 0, true, true);
  wdAdd(new THREE.BoxGeometry(6.4, .10, .85), wdPlankMat, 0, .06, -2.82, .12, 0, 0, false, true);

  // 2) 粗木立柱与梁架结构
  const postGeo = new THREE.BoxGeometry(.24, 3.18, .24);
  for (const px of [-3.32, 3.32]) {
    for (const pz of [-2.28, 0, 2.28]) wdAdd(postGeo, wdTimberMat, px, 1.82, pz);
  }
  for (const px of [-1.15, 1.15]) wdAdd(postGeo, wdTimberMat, px, 1.82, 2.28);
  wdAdd(new THREE.BoxGeometry(7.1, .22, .24), wdTimberMat, 0, 3.36, -2.28);
  wdAdd(new THREE.BoxGeometry(7.1, .22, .24), wdTimberMat, 0, 3.36, 2.28);
  wdAdd(new THREE.BoxGeometry(.22, .22, 4.95), wdTimberMat, -3.32, 3.36, 0);
  wdAdd(new THREE.BoxGeometry(.22, .22, 4.95), wdTimberMat, 3.32, 3.36, 0);
  wdAdd(new THREE.BoxGeometry(7.4, .24, .24), wdTimberMat, 0, 4.86, 0);
  for (const side of [-1, 1]) {
    wdAdd(new THREE.BoxGeometry(.14, .82, .14), wdTimberMat, side * 2.95, 3.04, -2.28, 0, 0, side * .78);
  }
  for (const px of [-2.2, 0, 2.2]) {
    wdAdd(new THREE.BoxGeometry(.16, .16, 4.6), wdTimberMat, px, 3.44, 0);
    wdAdd(new THREE.BoxGeometry(.16, 1.42, .16), wdTimberMat, px, 4.15, 0);
  }

  // 3) 三面封闭围墙（东、西、南三面封闭，北面 -Z 完全开口）
  wdAdd(new THREE.BoxGeometry(6.72, 1.12, .22), wdWallBaseMat, 0, .82, 2.30);
  wdAdd(new THREE.BoxGeometry(.22, 1.12, 4.62), wdWallBaseMat, -3.34, .82, 0);
  wdAdd(new THREE.BoxGeometry(.22, 1.12, 4.62), wdWallBaseMat, 3.34, .82, 0);
  wdAdd(new THREE.BoxGeometry(6.68, 1.94, .14), wdPlankMat, 0, 2.34, 2.30);
  wdAdd(new THREE.BoxGeometry(.14, 1.94, 4.58), wdPlankMat, -3.34, 2.34, 0);
  wdAdd(new THREE.BoxGeometry(.14, 1.94, 4.58), wdPlankMat, 3.34, 2.34, 0);
  for (const hy of [1.40, 2.34, 3.16]) {
    wdAdd(new THREE.BoxGeometry(6.78, .10, .18), wdTimberMat, 0, hy, 2.36);
    wdAdd(new THREE.BoxGeometry(.18, .10, 4.66), wdTimberMat, -3.40, hy, 0);
    wdAdd(new THREE.BoxGeometry(.18, .10, 4.66), wdTimberMat, 3.40, hy, 0);
  }
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.34, 0); gableShape.lineTo(2.34, 0); gableShape.lineTo(0, 1.56); gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: .16, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  wdAdd(gableGeo, wdPlankMat, -3.42, 3.32, 0);
  wdAdd(gableGeo, wdPlankMat, 3.26, 3.32, 0);

  // 4) 厚实双坡分层茅草屋顶 + 屋脊草束 + 压顶竹竿
  const slopeAngle = Math.atan2(1.75, 2.75);
  const slopeLen = Math.hypot(1.75, 2.75) + .42;
  for (const side of [-1, 1]) {
    wdAdd(new THREE.BoxGeometry(7.9, .34, slopeLen), wdThatchMat, 0, 4.10, side * 1.44, side * slopeAngle, 0, 0);
    wdAdd(new THREE.BoxGeometry(8.05, .22, slopeLen * .62), wdThatchDarkMat, 0, 3.66, side * 2.12, side * slopeAngle, 0, 0);
    wdAdd(new THREE.CylinderGeometry(.045, .045, 7.95, 7), wdTimberMat, 0, 4.46, side * .95, 0, 0, Math.PI / 2);
    wdAdd(new THREE.CylinderGeometry(.045, .045, 8.05, 7), wdTimberMat, 0, 3.82, side * 2.02, 0, 0, Math.PI / 2);
  }
  wdAdd(new THREE.CylinderGeometry(.34, .38, 8.12, 10), wdThatchDarkMat, 0, 5.04, 0, 0, 0, Math.PI / 2);

  // 5) 敞口前檐匾额「西陌粮仓」与夜间檐灯
  const plaqueTex = makeGranaryPlaqueTexture();
  if (plaqueTex) {
    const plaqueMats = [
      wdTimberMat, wdTimberMat, wdTimberMat, wdTimberMat,
      wdTimberMat,
      patchHeightFog(new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: .62 }), light, { rootAo: false }),
    ];
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.92, .56, .09), plaqueMats);
    plaque.position.set(0, 3.16, -2.42);
    plaque.castShadow = true;
    westDepotGroup.add(plaque);
  }
  wdAdd(new THREE.CylinderGeometry(.02, .02, .38, 6), wdTimberMat, 0, 3.02, -2.02, 0, 0, 0, false, false);
  wdAdd(new THREE.CylinderGeometry(.14, .12, .30, 8), wdLanternGlowMat, 0, 2.74, -2.02, 0, 0, 0, false, false);
  const westDepotLight = new THREE.PointLight('#ffbb60', 0, 9.2, 1.7);
  westDepotLight.position.set(0, 2.65, -1.85);
  westDepotGroup.add(westDepotLight);

  // 6) 动态堆高的粮草垛（8 阶随仓粮/交割总量逐步增高至屋梁）
  const granaryStackRoot = new THREE.Group();
  granaryStackRoot.position.set(0, .26, .18);
  westDepotGroup.add(granaryStackRoot);

  for (const px of [-2.05, 0, 2.05]) {
    wdAdd(new THREE.BoxGeometry(1.85, .12, 3.45), wdTimberMat, px, .06, .12, 0, 0, 0, true, true, granaryStackRoot);
  }

  const sackNodes = [];
  const baleNodes = [];
  const sheafNodes = [];
  const sackSlots = [];
  const baleSlots = [];
  const sheafSlots = [];
  const addSack = (tierIdx, x, layer, z, ry = 0, s = 1, tiltX = 0, tiltZ = 0) => {
    sackSlots.push({ tierIdx, x, layer, z, ry, s, tiltX, tiltZ });
  };
  const addBale = (tierIdx, x, layer, z, ry = 0, s = 1) => {
    baleSlots.push({ tierIdx, x, layer, z, ry, s });
  };
  const addSheaf = (tierIdx, x, z, ry = 0, s = 1) => {
    sheafSlots.push({ tierIdx, x, z, ry, s });
  };

  function populateGranaryProps(templates = {}) {
    const palletTop = .12;
    const sackTemplate = templates['hemp-grain-sack-f91edc'] || templates.grainSack || null;
    const baleTemplate = templates['straw-bale-56facd'] || null;
    const sheafTemplate = templates['grain-sheaf-stack-808486'] || null;

    // 1) 竖放麻袋金字塔（严格下层承托，逐袋递增，轻微错落倾角，零悬空）
    if (sackTemplate) {
      const standProbe = sackTemplate.clone(true);
      standProbe.updateMatrixWorld(true);
      const standBox = new THREE.Box3().setFromObject(standProbe);
      const baseScale = .74;
      const standH = (standBox.max.y - standBox.min.y) * baseScale;
      const stepY = standH * .72;
      for (const slot of sackSlots) {
        const holder = new THREE.Group();
        const clone = sackTemplate.clone(true);
        clone.position.set(0, -standBox.min.y, 0);
        clone.traverse(child => {
          if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
        });
        holder.add(clone);
        const targetSy = baseScale * slot.s;
        holder.scale.set(targetSy, .001, targetSy);
        holder.visible = false;
        holder.position.set(slot.x, palletTop + slot.layer * stepY, slot.z);
        holder.rotation.set(slot.tiltX, slot.ry, slot.tiltZ);
        granaryStackRoot.add(holder);
        sackNodes.push({ obj: holder, targetSy });
      }
    } else {
      const fallbackGeo = new THREE.CylinderGeometry(.22, .26, .74, 9);
      for (const slot of sackSlots) {
        const m = wdAdd(fallbackGeo, (slot.tierIdx + Math.round(slot.x * 3)) % 2 ? wdSackMat : wdSackAltMat, slot.x, palletTop + .37 + slot.layer * .54, slot.z, slot.tiltX, slot.ry, slot.tiltZ, true, true, granaryStackRoot);
        m.scale.set(slot.s, .001, slot.s);
        m.visible = false;
        sackNodes.push({ obj: m, targetSy: slot.s });
      }
    }

    // 2) 左侧麦秸草垛（使用 Polyfork 开源 straw-bale-56facd 模型，逐捆坐实）
    if (baleTemplate) {
      const baleProbe = baleTemplate.clone(true);
      baleProbe.updateMatrixWorld(true);
      const baleBox = new THREE.Box3().setFromObject(baleProbe);
      const baleScale = .62;
      const baleH = (baleBox.max.y - baleBox.min.y) * baleScale;
      const baleStepY = baleH * .90;
      for (const slot of baleSlots) {
        const holder = new THREE.Group();
        const clone = baleTemplate.clone(true);
        clone.position.set(0, -baleBox.min.y, 0);
        clone.traverse(child => {
          if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
        });
        holder.add(clone);
        const targetSy = baleScale * slot.s;
        holder.scale.set(targetSy, .001, targetSy);
        holder.visible = false;
        holder.position.set(slot.x, palletTop + slot.layer * baleStepY, slot.z);
        holder.rotation.y = slot.ry;
        granaryStackRoot.add(holder);
        baleNodes.push({ obj: holder, targetSy });
      }
    } else {
      const baleGeo = new THREE.CylinderGeometry(.38, .42, .80, 10);
      baleGeo.rotateZ(Math.PI / 2);
      for (const slot of baleSlots) {
        const m = wdAdd(baleGeo, wdStrawBaleMat, slot.x, palletTop + .38 + slot.layer * .56, slot.z, 0, slot.ry, 0, true, true, granaryStackRoot);
        m.scale.set(slot.s, .001, slot.s);
        m.visible = false;
        baleNodes.push({ obj: m, targetSy: slot.s });
      }
    }

    // 3) 站立麦捆堆（使用 Polyfork 开源 grain-sheaf-stack-808486 模型）
    if (sheafTemplate) {
      const sheafProbe = sheafTemplate.clone(true);
      sheafProbe.updateMatrixWorld(true);
      const sheafBox = new THREE.Box3().setFromObject(sheafProbe);
      for (const slot of sheafSlots) {
        const holder = new THREE.Group();
        const clone = sheafTemplate.clone(true);
        clone.position.set(0, -sheafBox.min.y, 0);
        clone.traverse(child => {
          if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
        });
        holder.add(clone);
        const targetSy = .54 * slot.s;
        holder.scale.set(targetSy, .001, targetSy);
        holder.visible = false;
        holder.position.set(slot.x, palletTop, slot.z);
        holder.rotation.y = slot.ry;
        granaryStackRoot.add(holder);
        sheafNodes.push({ obj: holder, targetSy });
      }
    }
  }

  // Tier 0 (≥15 粮：竖放麻袋起步小垛 + 左侧草垛基底)
  addSack(0, -2.42, 0, 1.28, .22, 1.02, .03, -.04);
  addSack(0, -1.86, 0, 1.25, -.35, .98, -.02, .03);
  addSack(0, -1.30, 0, 1.30, .48, 1.0, .04, .02);
  addSack(0, -2.14, 0, .82, -.18, .97, -.03, -.02);
  addSack(0, -1.56, 0, .85, .31, 1.01, .02, .04);
  addBale(0, 1.62, 0, 1.22, .06, 1.0);
  addBale(0, 2.42, 0, 1.20, -.08, .98);
  addSheaf(0, 2.45, -1.28, .35, .96);

  // Tier 1 (≥60 粮：后排底层铺满 + 首批二层竖叠麻袋 + 左侧中排草垛)
  addSack(1, -.74, 0, 1.27, .15, 1.0, -.02, .03);
  addSack(1, -.18, 0, 1.30, -.42, .98, .03, -.02);
  addSack(1, .38, 0, 1.24, .28, 1.02, -.03, .04);
  addSack(1, -1.00, 0, .84, -.26, .99, .02, -.03);
  addSack(1, -.44, 0, .82, .38, 1.0, -.02, .02);
  addSack(1, .12, 0, .86, -.15, .97, .04, -.02);
  addSack(1, -2.15, 1, 1.06, .34, .98, -.04, .05);
  addSack(1, -1.58, 1, 1.08, -.28, 1.0, .03, -.04);
  addBale(1, 1.62, 0, .36, -.05, 1.0);
  addBale(1, 2.42, 0, .38, .09, .99);

  // Tier 2 (≥130 粮：中排底层扩宽 + 二层麻袋延展 + 左侧草垛二层叠起)
  addSack(2, -2.38, 0, .38, -.31, 1.0, .02, .03);
  addSack(2, -1.82, 0, .40, .44, .98, -.03, -.02);
  addSack(2, -1.26, 0, .36, -.12, 1.01, .03, .02);
  addSack(2, -.70, 0, .40, .25, .99, -.02, -.04);
  addSack(2, -.14, 0, .37, -.38, 1.0, .04, .02);
  addSack(2, .42, 0, .41, .19, .97, -.02, .03);
  addSack(2, -1.02, 1, 1.05, -.41, .99, .04, -.03);
  addSack(2, -.46, 1, 1.08, .22, 1.0, -.03, .04);
  addSack(2, .10, 1, 1.04, -.19, .97, .02, -.04);
  addSack(2, -2.10, 1, .60, .36, .99, -.03, .02);
  addSack(2, -1.54, 1, .62, -.24, 1.0, .03, -.03);
  addBale(2, 1.62, 0, -.50, .07, .99);
  addBale(2, 2.42, 0, -.48, -.06, 1.0);
  addBale(2, 1.64, 1, .80, -.04, .97);
  addBale(2, 2.42, 1, .78, .08, .96);
  addSheaf(2, -2.60, -1.38, -.45, 1.0);

  // Tier 3 (≥240 粮：三层麻袋拔高 + 前中排扩充 + 左侧草垛加厚)
  addSack(3, -2.35, 0, -.08, .28, 1.01, -.02, .04);
  addSack(3, -1.78, 0, -.10, -.36, .98, .03, -.02);
  addSack(3, -1.22, 0, -.06, .16, 1.0, -.03, .02);
  addSack(3, -.66, 0, -.09, -.28, .99, .02, -.03);
  addSack(3, -.10, 0, -.05, .41, 1.0, -.02, .03);
  addSack(3, .46, 0, -.08, -.14, .97, .03, -.02);
  addSack(3, -.98, 1, .60, .29, .99, -.04, .03);
  addSack(3, -.42, 1, .63, -.33, 1.0, .03, -.02);
  addSack(3, .14, 1, .59, .18, .98, -.02, .04);
  addSack(3, -2.06, 1, .14, -.25, .99, .03, -.03);
  addSack(3, -1.50, 1, .16, .37, 1.0, -.03, .02);
  addSack(3, -.94, 1, .14, -.19, .98, .02, -.04);
  addSack(3, -1.86, 2, .84, .42, .98, -.04, .04);
  addSack(3, -1.28, 2, .86, -.31, 1.0, .04, -.03);
  addSack(3, -.72, 2, .83, .19, .98, -.03, .03);
  addBale(3, 1.64, 1, -.06, .05, .97);
  addBale(3, 2.42, 1, -.08, -.07, .96);

  // Tier 4 (≥400 粮：前排底层就位 + 三层麻袋齐肩 + 左侧草垛三层)
  addSack(4, -2.32, 0, -.56, -.22, 1.0, .03, -.02);
  addSack(4, -1.76, 0, -.54, .35, .99, -.02, .03);
  addSack(4, -1.20, 0, -.58, -.18, 1.01, .02, -.03);
  addSack(4, -.64, 0, -.54, .29, .98, -.03, .02);
  addSack(4, -.08, 0, -.56, -.34, 1.0, .03, .02);
  addSack(4, -.38, 1, .16, .24, .99, -.02, .03);
  addSack(4, .18, 1, .14, -.29, .97, .03, -.03);
  addSack(4, -2.04, 1, -.32, .38, .99, -.03, .04);
  addSack(4, -1.48, 1, -.30, -.21, 1.0, .02, -.02);
  addSack(4, -.92, 1, -.33, .16, .98, -.03, .03);
  addSack(4, -.16, 2, .85, -.38, .98, .03, -.04);
  addSack(4, -1.80, 2, .38, .27, .99, -.03, .03);
  addSack(4, -1.24, 2, .40, -.19, 1.0, .04, -.02);
  addSack(4, -.68, 2, .37, .33, .98, -.02, .04);
  addBale(4, 2.02, 2, .78, .04, .95);

  // Tier 5 (≥620 粮：四层麻袋稳步堆高 + 敞口前排满仓)
  addSack(5, -2.28, 0, -1.04, .31, 1.01, -.02, .03);
  addSack(5, -1.72, 0, -1.02, -.27, .99, .03, -.02);
  addSack(5, -1.16, 0, -1.05, .18, 1.0, -.02, .02);
  addSack(5, -.60, 0, -1.02, -.35, .98, .02, -.03);
  addSack(5, -.36, 1, -.30, -.26, .99, .03, -.02);
  addSack(5, -2.00, 1, -.78, .22, .99, -.03, .03);
  addSack(5, -1.44, 1, -.80, -.31, 1.0, .03, -.03);
  addSack(5, -.88, 1, -.76, .17, .98, -.02, .04);
  addSack(5, -.14, 2, .39, -.24, .98, .03, -.03);
  addSack(5, -1.74, 2, -.08, .35, .99, -.03, .02);
  addSack(5, -1.18, 2, -.06, -.28, 1.0, .02, -.04);
  addSack(5, -.62, 2, -.09, .21, .98, -.03, .03);
  addSack(5, -1.54, 3, .62, -.33, .98, .04, -.03);
  addSack(5, -.96, 3, .60, .28, .99, -.03, .04);
  addSack(5, -.42, 3, .63, -.19, .97, .03, -.03);
  addBale(5, 2.02, 2, -.06, -.05, .95);

  // Tier 6 (≥900 粮：五层麻袋直逼檐梁 + 左侧草垛四层收顶)
  addSack(6, -1.68, 2, -.54, .29, .98, -.03, .03);
  addSack(6, -1.12, 2, -.52, -.24, .99, .03, -.02);
  addSack(6, -1.50, 3, .16, .34, .98, -.03, .03);
  addSack(6, -.92, 3, .14, -.27, .99, .03, -.04);
  addSack(6, -.38, 3, .18, .21, .97, -.02, .03);
  addSack(6, -1.22, 4, .38, -.29, .98, .03, -.03);
  addSack(6, -.66, 4, .40, .24, .98, -.03, .03);
  addBale(6, 2.02, 3, .36, .03, .93);

  // Tier 7 (≥1250 粮：丰年满仓封顶 + 门前麦捆添彩)
  addSack(7, -1.40, 3, -.30, -.22, .98, .03, -.02);
  addSack(7, -.94, 4, -.06, .18, .99, -.02, .03);
  addSheaf(7, 1.72, -1.26, -.28, 1.02);

  // 棚屋三面墙体碰撞（北面敞口留白，便于走近交割与观赏粮草垛）
  for (const cz of [-1.8, 0, 1.9]) {
    colliders.push({ x: wdX - 3.35, z: wdZ + cz, r: .55 });
    colliders.push({ x: wdX + 3.35, z: wdZ + cz, r: .55 });
  }
  for (const cx of [-2.1, 0, 2.1]) colliders.push({ x: wdX + cx, z: wdZ + 2.35, r: .65 });
  colliders.push({ x: wdX, z: wdZ + .45, r: 1.75 });
  const well = STATIONS.find(s => s.id === 'well');
  if (well) {
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; box(i % 3 ? stoneLight : stone, well.x + Math.cos(a) * .72, .42, well.z + Math.sin(a) * .72, .35, .72, .35, -a); }
    const wellWater = waterSurface(new THREE.CircleGeometry(.59, 20)); wellWater.rotation.x = -Math.PI / 2; wellWater.position.set(well.x, .18, well.z); group.add(wellWater);
    for (const side of [-1, 1]) pole(woodDark, well.x + side * .98, 1.35, well.z, .08, 2.7);
    box(wood, well.x, 2.22, well.z, 2.25, .12, .12); box(woodDark, well.x, 2.82, well.z, 2.85, .14, 1.8, 0, 0, -.07);
    pole(wood, well.x, 2.03, well.z, .12, 1.9, 0, Math.PI / 2); pole(woodDark, well.x, 1.55, well.z, .016, .95);
    colliders.push({ x: well.x, z: well.z, r: .88 });
  }
  box(stone, 30.9, .18, 18, 1.65, .36, 1.7);
  box(stoneLight, 30.9, .48, 18.78, 1.8, .22, .18); box(stoneLight, 30.9, .48, 17.22, 1.8, .22, .18);
  box(stoneLight, 30.08, .48, 18, .18, .22, 1.55); box(stoneLight, 31.72, .48, 18, .18, .22, 1.55);
  const troughWater = waterSurface(new THREE.PlaneGeometry(1.45, 1.35)); troughWater.rotation.x = -Math.PI / 2; troughWater.position.set(30.9, .39, 18); group.add(troughWater);
  colliders.push({ x: 30.9, z: 18, r: .76 });

  // 东南堆肥发酵区已替换为开源 compost-heap-dfec38 模型（保留碰撞体）
  colliders.push({ x: 21.1, z: 46.9, r: 1.2 });


  for (let i = 0; i < 75; i++) {
    const x = rand(-65, 67), z = rand(-57, 55);
    if (x < -4 && z > -58 && z < 14) continue;
    if (reserved(x, z, .45)) continue;
    add(ico, i % 2 ? stone : stoneLight, x, terrainHeight(x, z) + .12, z, rand(.24, .68), rand(.18, .44), rand(.24, .58), rand(0, .3), rand(0, 6.28));
  }

  // 柔弯拱弧六叶草簇几何（告别生硬尖刺塑料草片）
  const blade = new THREE.BufferGeometry();
  const tuft = [];
  for (let j = 0; j < 6; j++) {
    const a = j * 1.047 + (j % 2) * .28;
    const h = .22 + (j % 3) * .065;
    const w = .038 - (j % 3) * .004;
    const dx = Math.cos(a), dz = Math.sin(a);
    const r0 = .028, r1 = .115 + (j % 3) * .022, r2 = .245 + (j % 3) * .035;
    const rootL = [dx * r0 - w * dz, 0, dz * r0 + w * dx];
    const rootR = [dx * r0 + w * dz, 0, dz * r0 - w * dx];
    const midL = [dx * r1 - w * .58 * dz, h * .76, dz * r1 + w * .58 * dx];
    const midR = [dx * r1 + w * .58 * dz, h * .76, dz * r1 - w * .58 * dx];
    const tip = [dx * r2, h * .86, dz * r2];
    tuft.push(...rootL, ...rootR, ...midL, ...rootR, ...midR, ...midL, ...midL, ...midR, ...tip);
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(tuft, 3));
  blade.computeVertexNormals();

  function bushCluster(x, z, s = .8) {
    const y = terrainHeight(x, z) + .01;
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + rand(-.3, .3);
      add(blade, k % 3 === 0 ? fern : (k % 2 ? grass : grassWarm), x + Math.cos(a) * .24 * s, y, z + Math.sin(a) * .24 * s, s * 1.35, s * rand(1.15, 1.85), s * 1.35, 0, a);
    }
  }
  // 1) 生态锚点聚簇：树根、孤立景石、建筑转角与水岸自然生出蕨类与柔草（消除“空降摆件”感）
  for (const [px, pz] of staticAssetPts) {
    if (px < -4 && pz > -58 && pz < 14) continue;
    for (let k = 0; k < 5; k++) {
      const a = rand(0, 6.28), rr = rand(.65, 1.75);
      const gx = px + Math.cos(a) * rr, gz = pz + Math.sin(a) * rr;
      if (fieldAt(gx, gz, .3) || nearRoad(gx, gz, -.35) || inBaseYard(gx, gz, -.4)) continue;
      const gy = terrainHeight(gx, gz) + .015, gs = rand(.65, 1.22);
      add(blade, k % 2 ? grass : (k === 0 ? fern : grassWarm), gx, gy, gz, gs, gs * rand(.85, 1.35), gs, 0, rand(0, 6.28));
    }
  }
  for (const [tx, , tz, ts] of planting.oak) {
    if (Math.abs(tx) > 74 || Math.abs(tz) > 64) continue;
    for (let k = 0; k < 7; k++) {
      const a = rand(0, 6.28), rr = rand(.6, 1.9 * Math.min(1.4, ts));
      const gx = tx + Math.cos(a) * rr, gz = tz + Math.sin(a) * rr;
      if (fieldAt(gx, gz, .3) || nearRoad(gx, gz, -.25)) continue;
      const gy = terrainHeight(gx, gz) + .015, gs = rand(.75, 1.35);
      add(blade, k % 3 === 0 ? fern : (k % 2 ? grass : grassWarm), gx, gy, gz, gs, gs * rand(.9, 1.4), gs, 0, rand(0, 6.28));
    }
  }
  // 2) 道路两侧自然路肩草带（紧贴路缘 1.75–3.2m 断续聚簇，柔化路草交界）
  for (let segIdx = 0; segIdx < roadSegments.length; segIdx++) {
    const curve = new THREE.CatmullRomCurve3(roadSegments[segIdx].map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const len = curve.getLength();
    const clumps = Math.floor(len * .95);
    for (let i = 0; i < clumps; i++) {
      const t = (i + rand(.1, .9)) / clumps;
      const p = curve.getPointAt(t), d = curve.getTangentAt(t);
      const wave = Math.sin(t * len * .38 + segIdx * 2.1);
      if (wave < -.25) continue;
      const side = i % 2 ? 1 : -1;
      const dist = rand(1.78, 3.15);
      const bx = p.x - d.z * side * dist, bz = p.z + d.x * side * dist;
      if (fieldAt(bx, bz, .4) || inBaseYard(bx, bz, .4) || isGardenReserved(bx, bz, .4) || inVistaPaddy(bx, bz, 1.2)) continue;
      for (let m = 0; m < 3; m++) {
        const gx = bx + rand(-.45, .45), gz = bz + rand(-.45, .45);
        if (nearRoad(gx, gz, -.45) || fieldAt(gx, gz, .25)) continue;
        const gy = terrainHeight(gx, gz) + .015, gs = rand(.62, 1.15);
        add(blade, m === 0 ? grassWarm : grass, gx, gy, gz, gs, gs * rand(.82, 1.28), gs, 0, rand(0, 6.28));
      }
      if (i % 6 === 0 && Math.abs(bx) < 52 && Math.abs(bz) < 46) {
        planting.tuft.push([bx, terrainHeight(bx, bz) + .005, bz, rand(.85, 1.35), rand(0, 6.28)]);
      }
    }
  }
  // 3) 少量自然聚簇灌木丛（收束于林缘与开阔草坡高点）
  for (let i = 0; i < 42; i++) {
    const x = rand(-60, 62), z = rand(-52, 52);
    if (x < -4 && z > -58 && z < 14) continue;
    if (reserved(x, z, 1.4)) continue;
    bushCluster(x, z, rand(.62, 1.12));
  }
  // 4) 丰润自然的宋画草甸生态层次（彻底告别光秃高尔夫球场绿平地）
  function safeGrass(x, z) {
    if (reserved(x, z, .35)) return false;
    return true;
  }
  for (let i = 0; i < 680; i++) {
    const cx = rand(-64, 66), cz = rand(-56, 54);
    if (cx < -4 && cz > -58 && cz < 14) continue;
    if (!safeGrass(cx, cz)) continue;
    const clusterN = Math.floor(rand(3, 8));
    const useWarm = i % 3 === 0;
    for (let k = 0; k < clusterN; k++) {
      const gx = cx + rand(-1.45, 1.45), gz = cz + rand(-1.45, 1.45);
      if (!safeGrass(gx, gz)) continue;
      const y = terrainHeight(gx, gz) + .015, s = rand(.68, 1.32);
      add(blade, k % 4 === 0 ? fern : (useWarm ? grassWarm : grass), gx, y, gz, s, s * rand(.88, 1.38), s, 0, rand(0, 6.28));
    }
    if (i % 4 === 0 && Math.abs(cx) < 50 && Math.abs(cz) < 44) {
      for (let j = 0; j < 2; j++) planting.tuft.push([cx + rand(-.38, .38), terrainHeight(cx, cz) + .005, cz + rand(-.32, .32), rand(.92, 1.48), rand(0, 6.28)]);
    }
  }
  // 软化溪边秧田（brook）直角边框：沿四周外缘点缀不规则青石与野草低苇，消除塑料泳池框感
  const brookDef = FIELD_DEFS.find(f => f.id === 'brook');
  if (brookDef) {
    const bx0 = brookDef.cx - brookDef.width * .5, bx1 = brookDef.cx + brookDef.width * .5;
    const bz0 = brookDef.cz - brookDef.depth * .5, bz1 = brookDef.cz + brookDef.depth * .5;
    for (let i = 0; i < 28; i++) {
      const side = i % 4;
      const px = side < 2 ? rand(bx0 - .2, bx1 + .2) : (side === 2 ? bx0 - rand(.22, .68) : bx1 + rand(.22, .68));
      const pz = side >= 2 ? rand(bz0 - .2, bz1 + .2) : (side === 0 ? bz0 - rand(.22, .68) : bz1 + rand(.22, .68));
      if (nearRoad(px, pz, -.2)) continue;
      const gy = terrainHeight(px, pz);
      if (i % 3 === 0) add(ico, i % 2 ? stone : stoneLight, px, gy + .08, pz, rand(.18, .42), rand(.12, .22), rand(.18, .38), .06, rand(0, 6.28));
      for (let k = 0; k < 3; k++) {
        add(blade, k === 0 ? fern : grass, px + rand(-.32, .32), gy + .01, pz + rand(-.32, .32), rand(.82, 1.28), rand(1.05, 1.75), rand(.82, 1.28), 0, rand(0, 6.28));
      }
    }
  }


  const flowerCenters = [[-56, 28], [-11, 16], [-15, 20], [-6, 19], [2, 22], [7, 25], [16, 7], [12, 24], [12, 40], [17, -30], [23, -10], [61, -13], [61, 42], [12, -49]];
  const flowerPetal = new THREE.OctahedronGeometry(1, 0);
  for (let c = 0; c < flowerCenters.length; c++) {
    for (let i = 0; i < 24; i++) {
      const x = flowerCenters[c][0] + rand(-1.7, 1.7), z = flowerCenters[c][1] + rand(-1.5, 1.5);
      if (reserved(x, z, .1)) continue;
      const base = terrainHeight(x, z) + .02, h = rand(.25, .55), y = base + h;
      pole(grass, x, base + h * .5, z, .015, h);
      const fm = c % 3 === 0 ? flowerWhite : c % 3 === 1 ? flowerYellow : flowerPink;
      add(flowerPetal, fm, x, y, z, .095, .05, .095, 0, rand(0, 6.28));
      add(flowerPetal, flowerYellow, x, y + .026, z, .03, .03, .03);
    }
  }

  for (let i = 0; i < 36; i++) {
    const a = i < 24 ? rand(.1, 2.95) : rand(3.55, 6.05);
    const x = pondCenter.x + Math.cos(a) * 5.45, z = pondCenter.z + Math.sin(a) * 5.45;
    const h = rand(.65, 1.35); pole(grass, x, h * .5, z, .025, h); pole(woodDark, x, h, z, .042, .24);
    add(blade, i % 3 === 0 ? fern : grass, x - .1, .03, z, .95, rand(1.6, 2.2), .95, 0, rand(0, 6.28));
  }
  // 东渠与支渠水岸芦苇、香蒲与莎草群落（营造江南水乡临水生态带）
  const canalReedClusters = [
    [24.15, -18.5, 5], [26.25, -14.0, 5], [24.2, -9.5, 4], [26.2, -5.2, 5],
    [24.2, .8, 5], [26.2, 3.2, 6], [26.25, 7.6, 6], [24.3, 11.2, 5],
    [26.2, 16.5, 5], [24.25, 20.4, 6], [26.1, 22.8, 5], [22.1, 26.2, 5],
    [19.2, 4.75, 4], [14.2, 3.25, 4],
  ];
  for (const [cx, cz, cnt] of canalReedClusters) {
    for (let k = 0; k < cnt; k++) {
      const rx = cx + rand(-.45, .45), rz = cz + rand(-.75, .75);
      const by = terrainHeight(rx, rz) + .04;
      const h = rand(.72, 1.48);
      if (k % 2 === 0) {
        pole(grass, rx, by + h * .5, rz, .022, h, rand(-.08, .08), rand(-.08, .08));
        pole(woodDark, rx, by + h - .06, rz, .038, .22);
      }
      add(blade, k % 3 === 0 ? fern : grass, rx, by, rz, rand(.85, 1.25), rand(1.5, 2.3), rand(.85, 1.25), 0, rand(0, 6.28));
    }
  }
  const lilyMat = patchHeightFog(material('lily', '#6d9155', { side: THREE.DoubleSide }), light, { rootAo: false });
  // 自然曲岸外缘：卵石滩、苇丛与香蒲（角部与进出水口更密，避开道路、站点与院墙；溪边秧田只缀卵石）
  for (const d of bundDress) {
    const calm = d.field === 'brook';
    if (random() > (calm ? .3 : d.corner ? .62 : d.dip > .2 ? .7 : .22)) continue;
    const px = d.x + d.nx * rand(-.15, .3), pz = d.z + d.nz * rand(-.15, .3);
    if (d.dip > .55 || nearRoad(px, pz, -.45) || nearYardWall(px, pz, -.1) || STATIONS.some(st => Math.hypot(px - st.x, pz - st.z) < st.radius * .86)) continue;
    const gy = terrainHeight(px, pz);
    if (calm || random() < .5) {
      const n = d.corner ? 3 : 2;
      for (let k = 0; k < n; k++) {
        add(ico, k % 2 ? stone : stoneLight, px + rand(-.3, .3), gy + rand(.04, .09), pz + rand(-.3, .3), rand(.14, .34), rand(.08, .17), rand(.14, .32), .06, rand(0, 6.28));
      }
      continue;
    }
    const n = d.corner ? 5 : 3;
    for (let k = 0; k < n; k++) {
      const rx = px + rand(-.4, .4), rz = pz + rand(-.4, .4), by = terrainHeight(rx, rz) + .03, h = rand(.7, 1.45);
      if (k % 2 === 0) {
        pole(grass, rx, by + h * .5, rz, .022, h, rand(-.08, .08), rand(-.08, .08));
        pole(woodDark, rx, by + h - .06, rz, .038, .22);
      }
      add(blade, k % 3 === 0 ? fern : grass, rx, by, rz, rand(.85, 1.25), rand(1.5, 2.3), rand(.85, 1.25), 0, rand(0, 6.28));
    }
  }
  // 院墙沿线花径与墙根湖石（非对称聚簇）
  const yardFlowerSpots = [[1.5, -9.1], [3.5, -9.1], [5.5, -9.1], [11.3, -9.32], [14.6, -9.32], [18.4, -9.32], [22.9, -9.15], [2.7, -25.75], [11.0, -25.8], [13.5, -25.8]];
  for (let c = 0; c < yardFlowerSpots.length; c++) {
    const [fx, fz] = yardFlowerSpots[c];
    for (let i = 0; i < 9; i++) {
      const x = fx + rand(-.7, .7), z = fz + rand(-.16, .16);
      if (nearYardWall(x, z, -.12)) continue;
      const base = terrainHeight(x, z) + .02, h = rand(.2, .46), y = base + h;
      pole(grass, x, base + h * .5, z, .015, h);
      add(flowerPetal, (c + i) % 3 === 0 ? flowerWhite : (c + i) % 3 === 1 ? flowerYellow : flowerPink, x, y, z, .095, .05, .095, 0, rand(0, 6.28));
      add(flowerPetal, flowerYellow, x, y + .026, z, .03, .03, .03);
    }
    for (let k = 0; k < 4; k++) {
      const x = fx + rand(-.8, .8), z = fz + rand(-.14, .14);
      if (!nearYardWall(x, z, -.1)) add(blade, k % 2 ? grass : fern, x, terrainHeight(x, z) + .015, z, rand(.7, 1.05), rand(.8, 1.2), rand(.7, 1.05), 0, rand(0, 6.28));
    }
  }
  for (const [gx, gz, n] of [[23.2, -9.3, 3], [5.3, -8.45, 2], [-2.7, -25.7, 2], [14.0, -25.9, 2]]) {
    for (let k = 0; k < n; k++) {
      const x = gx + rand(-.32, .32), z = gz + rand(-.2, .2);
      if (nearYardWall(x, z, -.16)) continue;
      add(ico, k % 2 ? stone : stoneLight, x, terrainHeight(x, z) + .09, z, rand(.2, .42), rand(.14, .3), rand(.2, .36), rand(-.1, .1), rand(0, 6.28));
    }
  }
  const lilyGeo = new THREE.CircleGeometry(.34, 9, 0, Math.PI * 1.83); lilyGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const x = pondCenter.x + rand(-1.5, 3.1), z = pondCenter.z + rand(-2, 3);
    add(lilyGeo, lilyMat, x, .053, z, rand(.8, 1.2), 1, rand(.8, 1.2), 0, rand(0, 6.28));
    if (i % 4 === 0) ball(flowerWhite, x, .11, z, .12, .08, .12);
  }

  for (const [mat, geometries] of batches) {
    const count = geometries.reduce((n, g) => n + g.attributes.position.count, 0);
    const pos = new Float32Array(count * 3), norm = new Float32Array(count * 3);
    const windWeights = (mat === grass || mat === grassWarm) ? new Float32Array(count) : null;
    let offset = 0;
    for (const g of geometries) {
      pos.set(g.attributes.position.array, offset); norm.set(g.attributes.normal.array, offset);
      if (windWeights) windWeights.set(g.attributes.aWindWeight.array, offset / 3);
      offset += g.attributes.position.array.length; g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    geo.computeBoundingSphere();
    if (windWeights) geo.setAttribute('aWindWeight', new THREE.BufferAttribute(windWeights, 1));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mat !== grass && mat !== grassWarm; mesh.receiveShadow = true;
    mesh.name = 'Landscape ' + (mat.name || mat.uuid.slice(0, 6));
    group.add(mesh);
  }
  batches.clear(); cube.dispose(); ico.dispose(); sphere.dispose(); cylinder.dispose(); cone.dispose(); blade.dispose(); lilyGeo.dispose(); flowerPetal.dispose(); yardGeo.dispose();

  // 白天飘浮麦芒花粉微尘（柔光圆形粒子贴图）
  const glowTex = createSoftGlowTexture();
  // 夜间暖光：石灯灯焰光晕 + 地面柔光斑（加色贴片，不增阴影光源）+ 两盏无阴影补光
  const lanternSpots = [
    [4.8, 0, -10.8, 1.05], [12.2, 0, -10.8, 1.05], [10.4, .24, -31.8, .92], [22.6, .24, -31.8, .92], [12.2, 0, 28.4, 1], [22.6, 0, 4.9, .95],
    [6.1, 0, -25.5, .9], [23.2, .14, -17.6, .9], [-3.25, 0, -23.0, .85],
  ];
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(lanternSpots.flatMap(([x, y, z, s]) => [x, y + .93 * s, z]), 3));
  const haloMat = new THREE.PointsMaterial({ map: glowTex, color: '#ffc470', size: 1.5, transparent: true, opacity: 0, alphaTest: .01, depthWrite: false, blending: THREE.AdditiveBlending });
  const halos = new THREE.Points(haloGeo, haloMat);
  halos.visible = false;
  group.add(halos);
  const poolSpecs = [
    ...lanternSpots.map(([x, y, z, s]) => [x, z, 2.6 * s, y]),
    [8.5, -15.4, 4.8, .24], [8.5, -11.0, 3.4, null], [8.5, -24.3, 3.2, null], [-1.4, -15.2, 2.8, null], [20.4, -12.4, 3.0, null], [20.4, -24.7, 2.6, null],
    [4.3, -14.7, 2.0, .24], [12.7, -14.7, 2.0, .24], [4.3, -20.1, 2.0, .24], [12.7, -20.1, 2.0, .24],
  ];
  const poolPos = [], poolUv = [], poolIdx = [];
  for (const [x, z, r, y] of poolSpecs) {
    const py = (y === null ? terrainHeight(x, z) : Math.max(y, terrainHeight(x, z))) + .04, b = poolPos.length / 3;
    poolPos.push(x - r, py, z - r, x + r, py, z - r, x + r, py, z + r, x - r, py, z + r);
    poolUv.push(0, 0, 1, 0, 1, 1, 0, 1);
    poolIdx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const poolGeo = new THREE.BufferGeometry();
  poolGeo.setAttribute('position', new THREE.Float32BufferAttribute(poolPos, 3));
  poolGeo.setAttribute('uv', new THREE.Float32BufferAttribute(poolUv, 2));
  poolGeo.setIndex(poolIdx);
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex, color: '#ffae58', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const pools = new THREE.Mesh(poolGeo, poolMat);
  pools.name = 'Warm lantern ground pools';
  pools.visible = false;
  group.add(pools);
  const yardLights = [new THREE.PointLight('#ffb866', 0, 17, 1.6), new THREE.PointLight('#ffb866', 0, 15, 1.6)];
  yardLights[0].position.set(8.5, 2.2, -11.0);
  yardLights[1].position.set(20.4, 2.6, -17.4);
  for (const l of yardLights) group.add(l);

  // 院墙沿线植栽：合并 GLB 几何（竹丛、梅、湖石、石灯）以压低 Draw Call
  function placeYardScenery(templates) {
    const merged = (tpl, placements, name) => {
      if (!tpl) return;
      const byMat = new Map(), meshes = [];
      tpl.updateMatrixWorld(true);
      tpl.traverse(o => { if (o.isMesh) meshes.push(o); });
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), w = new THREE.Matrix4();
      for (const [x, y, z, s, yaw] of placements) {
        m.compose(v.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), sc.set(s, s, s));
        for (const mesh of meshes) {
          const g = mesh.geometry.clone();
          g.applyMatrix4(w.multiplyMatrices(m, mesh.matrixWorld));
          for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(key)) g.deleteAttribute(key);
          const sig = [mesh.material.type, mesh.material.color?.getHexString(), mesh.material.vertexColors, mesh.material.map?.uuid || '', mesh.material.alphaTest, mesh.material.side, mesh.material.transparent].join('|');
          if (!byMat.has(sig)) byMat.set(sig, { mat: mesh.material, geos: [] });
          byMat.get(sig).geos.push(g);
        }
      }
      for (const { mat, geos } of byMat.values()) {
        const names = Object.keys(geos[0].attributes).filter(k => geos.every(g => g.attributes[k]));
        for (const g of geos) for (const k of Object.keys(g.attributes)) if (!names.includes(k)) g.deleteAttribute(k);
        const geo = mergeGeometries(geos, false);
        geos.forEach(g => g.dispose());
        if (!geo) continue;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = name;
        group.add(mesh);
      }
    };
    const at = (x, z, s, yaw = 0, y = terrainHeight(x, z)) => [x, y, z, s, yaw];
    merged(templates['weeping-willow-55e38c'], [at(12.3, -25.55, .5, .8)], 'Yard bamboo');
    merged(templates['plum-tree-565179'], [at(18.6, -23.9, .8, .4), at(-2.45, -25.5, .55, 2.2)], 'Yard plum');
    merged(templates['taihu-scholar-rock-ccc7d3'], [at(10.9, -25.65, .46, 2.1), at(23.2, -9.4, .38, 1.2), at(5.7, -8.5, .4, 4.0)], 'Yard scholar rocks');
    merged(templates['stone-lantern-d56d0a'], [at(6.1, -25.5, .9), at(23.2, -17.6, .9, 0, .14), at(-3.25, -23.0, .85)], 'Yard stone lanterns');
    for (const [x, z, r] of [[12.3, -25.55, .45], [18.6, -23.9, .3], [-2.45, -25.5, .22], [10.9, -25.65, .3], [23.2, -9.4, .26], [5.7, -8.5, .26], [6.1, -25.5, .26], [23.2, -17.6, .26], [-3.25, -23.0, .24]]) {
      colliders.push({ x, z, r });
    }
  }

  const pollenGeo = new THREE.BufferGeometry(); const pollenPos = new Float32Array(96 * 3);
  for (let i = 0; i < 96; i++) { pollenPos[i * 3] = rand(-28, 28); pollenPos[i * 3 + 1] = rand(.5, 7); pollenPos[i * 3 + 2] = rand(-26, 26); }
  pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
  const pollen = new THREE.Points(pollenGeo, new THREE.PointsMaterial({ map: glowTex, color: '#fff2b8', size: .14, transparent: true, opacity: .62, alphaTest: .01, depthWrite: false, blending: THREE.AdditiveBlending }));
  group.add(pollen);

  // 夏夜流萤（黄昏与入夜后在溪畔与青梅林悄然飞舞）
  const fireflyCount = 48;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  const fireflySeeds = Array.from({ length: fireflyCount }, (_, i) => ({
    bx: i < 24 ? rand(10, 26) : rand(-18, -8),
    by: rand(.6, 2.6),
    bz: i < 24 ? rand(24, 38) : rand(14, 24),
    ph: rand(0, 6.28),
  }));
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    map: glowTex, color: '#e2ff94', size: .28, transparent: true, opacity: 0, alphaTest: .01, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  group.add(fireflies);

  let rainfall = 0;
  let templatesBound = false;
  let granaryInitialized = false;
  let lastGrainScore = 0;
  let pendingSackGrain = 0;
  let shownSackCount = 0;
  return {
    group, colliders, groundHeight, terrainHeight, planting, baseHub, vistaPaddies, roadSegments, inVistaPaddy,
    bindTemplates(templates = {}) {
      if (!templatesBound) {
        templatesBound = true;
        populateGranaryProps(templates);
        placeYardScenery(templates);
      }
      baseHub.bindTemplates?.(templates);
    },
    openSluice() { gateTime = 5.5; },
    update(dt, time, weather, droneStates = [], estate = null, data = null) {
      gateTime = Math.max(0, gateTime - dt);
      gate.position.y = THREE.MathUtils.damp(gate.position.y, gateTime > 0 ? .70 : .28, 6, dt);
      fall.material.opacity = THREE.MathUtils.damp(fall.material.opacity, gateTime > 0 ? .48 + Math.sin(time * 15) * .11 : 0, 6, dt);
      const targetRain = typeof weather === 'number' ? THREE.MathUtils.clamp(weather, 0, 1) : (weather === 'rain' ? 1 : 0);
      rainfall = THREE.MathUtils.damp(rainfall, targetRain, 1.6, dt);
      const cloudAmt = light.fhCloud?.value ?? rainfall;

      grassUniforms.time.value = time;
      grassUniforms.wind.value = 1 + rainfall * .85 + Math.max(0, cloudAmt - .35) * .42;
      const nightAmt = light.fhNight?.value ?? 0;
      pollen.material.opacity = .52 * (1 - rainfall) * (1 - cloudAmt * .35) * (1 - nightAmt * .75);
      pollen.visible = pollen.material.opacity > .02;
      if (pollen.visible) {
        const p = pollenGeo.attributes.position;
        for (let i = 0; i < 96; i++) {
          let x = p.getX(i) + dt * (.16 + Math.sin(time * .15 + i) * .07), z = p.getZ(i) + dt * .06;
          if (x > 29) x = -29; if (z > 27) z = -27; p.setX(i, x); p.setZ(i, z);
        }
        p.needsUpdate = true;
      }

      const duskGlow = THREE.MathUtils.clamp(nightAmt * 1.15 + (.32 - light.fhSun.value.y) * 1.8, 0, 1);
      const nightVis = duskGlow * (1 - rainfall);
      const flicker = 1 + Math.sin(time * 2.6) * .04 + Math.sin(time * 7.1) * .02;
      haloMat.opacity = duskGlow * .8 * (1 - rainfall * .5);
      halos.visible = haloMat.opacity > .02;
      poolMat.opacity = duskGlow * .3 * (1 - rainfall * .55);
      pools.visible = poolMat.opacity > .01;
      yardLights[0].intensity = duskGlow * 9 * flicker;
      yardLights[1].intensity = duskGlow * 7 * flicker;
      fireflyMat.opacity = nightVis * (.55 + .45 * Math.sin(time * 3.2));
      fireflies.visible = fireflyMat.opacity > .02;
      if (fireflies.visible) {
        const fp = fireflyGeo.attributes.position;
        for (let i = 0; i < fireflyCount; i++) {
          const s = fireflySeeds[i];
          fp.setXYZ(i, s.bx + Math.sin(time * .7 + s.ph) * 1.8, s.by + Math.sin(time * 1.3 + s.ph * 2) * .45, s.bz + Math.cos(time * .6 + s.ph) * 1.8);
        }
        fp.needsUpdate = true;
      }

      // 西陌茅草粮仓檐灯照明 & 逐袋递增堆高（单次交仓最多新增 1-2 袋，草垛同步逐捆堆起）
      wdLanternGlowMat.emissiveIntensity = .25 + duskGlow * 2.8;
      westDepotLight.intensity = duskGlow * (2.2 + Math.sin(time * 2.8) * .08);
      if (data) {
        const grainScore = Math.max(Number(data.grain) || 0, Number(data.stats?.delivered) || 0);
        if (!granaryInitialized) {
          granaryInitialized = true;
          lastGrainScore = grainScore;
          shownSackCount = Math.min(sackSlots.length, Math.floor(grainScore / 20));
        } else if (grainScore > lastGrainScore) {
          pendingSackGrain += grainScore - lastGrainScore;
          lastGrainScore = grainScore;
          if (pendingSackGrain >= 18) {
            const addNow = Math.min(2, Math.floor(pendingSackGrain / 18));
            shownSackCount = Math.min(sackSlots.length, shownSackCount + addNow);
            pendingSackGrain = addNow >= 2 ? 0 : pendingSackGrain - addNow * 18;
          }
        } else if (grainScore < lastGrainScore) {
          lastGrainScore = grainScore;
          pendingSackGrain = 0;
          shownSackCount = Math.min(sackSlots.length, Math.floor(grainScore / 20));
        }
      }
      const shownBales = Math.min(baleNodes.length, Math.floor((shownSackCount + 2) / 5));
      const shownSheaves = shownSackCount >= 1 ? Math.min(sheafNodes.length, 1 + Math.floor(shownSackCount / 28)) : 0;
      const animList = (list, count) => {
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const targetSy = i < count ? item.targetSy : .001;
          item.obj.scale.y = dt > 0 ? THREE.MathUtils.damp(item.obj.scale.y, targetSy, 4.5, dt) : targetSy;
          item.obj.visible = item.obj.scale.y > .015;
        }
      };
      animList(sackNodes, shownSackCount);
      animList(baleNodes, shownBales);
      animList(sheafNodes, shownSheaves);

      baseHub.update(dt, time, droneStates, rainfall > .34 ? 'rain' : 'sun', estate, data);
    },
  };
}
