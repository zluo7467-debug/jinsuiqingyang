import * as THREE from 'three';
import { fieldAt, STATIONS } from './map.js';

// 全域院景联动美化系统：六大「院景营造」升级不再局限于单点小景，
// 而是按 1~3 阶同步升级全谷道路、大院围墙、长渠水系、竹石节点、仓储丰景与全谷亭台。

const ROAD_SEGMENTS = [
  [[8, -56], [8, 54]],
  [[-58, 13], [-33, 14], [-12, 13], [4.3, 12.4], [17, 14], [39, 14.3], [58, 14]],
  [[-59, -46], [-59, -18], [-60, 7], [-58, 24], [-58, 46]],
  [[28, -46], [28, 48]],
  [[-5.5, -42], [-4.1, -31], [-5.6, -16], [-5.2, 1], [-6, 12.7]],
  [[8, -28.5], [22, -28.5], [28, -24], [58, -20]],
  [[-56, 51], [58, 51]],
  [[-56, -52], [58, -52]],
];

const PATH_RIBBONS = [
  [[-6.2, 2], [-2.4, 1.1], [3.2, 0.4], [8, -2.3]],
  [[-7.2, 8.8], [-10.5, 13.5], [-12.5, 18.5], [-16.2, 22.4]],
  [[4.7, 13], [4.7, 10], [4.6, 7.9], [4.25, 5.7], [3.15, 2.8]],
];

const CHANNEL_POINTS = [[25.2, -48], [25.2, 24], [23, 27], [23.8, 32]];
const POND_CENTER = { x: 20, z: 32 };

const ROCK_NODES = [
  [-2.8, -5.8], [18.5, -5.8], [-9.2, -12.5], [21.5, -24.5],
  [12.2, 2.2], [-10.2, 10.5], [26.8, 18.2], [-20.5, 17.5],
  [20.2, 42.5], [-15.5, 15.8], [11.5, -24.5], [3.5, 15.8],
];

const HARVEST_NODES = [
  { x: 19.2, z: 16.4, yaw: 0.1 },
  { x: -26.8, z: 14.4, yaw: -0.3 },
  { x: 22.2, z: 42.2, yaw: 0.8 },
];

const PAVILION_NODES = [
  { x: -3.5, z: 24.5 },
];

function samplePolyline(points, step) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [x1, z1] = points[i - 1];
    const [x2, z2] = points[i];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const count = Math.max(1, Math.floor(len / step));
    const yaw = Math.atan2(dx, dz);
    const nx = -dz / (len || 1);
    const nz = dx / (len || 1);
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count;
      out.push({ x: x1 + dx * t, z: z1 + dz * t, yaw, nx, nz });
    }
  }
  return out;
}

function makeInstanced(geo, mat, transforms, castShadow = false, receiveShadow = false) {
  if (!transforms.length) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < transforms.length; i++) {
    const tr = transforms[i];
    p.set(tr.x, tr.y, tr.z);
    e.set(tr.rx || 0, tr.ry || 0, tr.rz || 0);
    q.setFromEuler(e);
    s.set(tr.sx ?? 1, tr.sy ?? 1, tr.sz ?? 1);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function safeDecoPoint(x, z, extra = 0.7) {
  if (fieldAt(x, z, extra)) return false;
  if (STATIONS.some(s => Math.hypot(x - s.x, z - s.z) < s.radius * 0.72)) return false;
  return true;
}

export function createGlobalGarden(parent, light) {
  const root = new THREE.Group();
  root.name = 'GlobalGardenUpgrades';
  parent.add(root);

  // Shared materials
  const matStoneLight = new THREE.MeshStandardMaterial({ color: '#c8c0ad', roughness: 0.88 });
  const matStoneDark = new THREE.MeshStandardMaterial({ color: '#8a867c', roughness: 0.9 });
  const matWallWhite = new THREE.MeshStandardMaterial({ color: '#efe9d8', roughness: 0.9 });
  const matRoofTile = new THREE.MeshStandardMaterial({ color: '#4d575b', roughness: 0.82 });
  const matBamboo = new THREE.MeshStandardMaterial({ color: '#789457', roughness: 0.82 });
  const matWood = new THREE.MeshStandardMaterial({ color: '#6b4c32', roughness: 0.86 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: '#5d864c', roughness: 0.84 });
  const matLotusPad = new THREE.MeshStandardMaterial({ color: '#4d8252', roughness: 0.78 });
  const matFlowerPink = new THREE.MeshStandardMaterial({ color: '#e6979e', roughness: 0.7 });
  const matFlowerGold = new THREE.MeshStandardMaterial({ color: '#e8c25c', roughness: 0.7 });
  const matFlowerBlue = new THREE.MeshStandardMaterial({ color: '#8ab4cf', roughness: 0.7 });
  const matStraw = new THREE.MeshStandardMaterial({ color: '#d8b45a', roughness: 0.88 });
  const matBannerRed = new THREE.MeshStandardMaterial({ color: '#b44535', roughness: 0.8 });
  const matGlow = new THREE.MeshStandardMaterial({
    color: '#fff0c4',
    emissive: '#ffbe55',
    emissiveIntensity: 0.35,
    roughness: 0.32,
  });

  // Warm radial ground light-pool & soft lantern aura for night path illumination
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 128; poolCanvas.height = 128;
  const poolCtx = poolCanvas.getContext('2d');
  const poolGrad = poolCtx.createRadialGradient(64, 64, 3, 64, 64, 62);
  poolGrad.addColorStop(0, 'rgba(255, 228, 162, 0.96)');
  poolGrad.addColorStop(0.32, 'rgba(255, 192, 98, 0.58)');
  poolGrad.addColorStop(0.68, 'rgba(255, 162, 68, 0.18)');
  poolGrad.addColorStop(1, 'rgba(255, 145, 50, 0)');
  poolCtx.fillStyle = poolGrad;
  poolCtx.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  poolTex.colorSpace = THREE.SRGBColorSpace;

  const matLightPool = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matHalo = new THREE.MeshBasicMaterial({
    color: '#ffcf7a',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Shared geometries
  const geoSlab = new THREE.BoxGeometry(1.15, 0.045, 0.72);
  const geoCurb = new THREE.BoxGeometry(0.18, 0.08, 1.35);
  const geoBush = new THREE.DodecahedronGeometry(0.28, 0);
  const geoFlower = new THREE.DodecahedronGeometry(0.11, 0);
  const geoPost = new THREE.CylinderGeometry(0.055, 0.075, 1.05, 7);
  const geoGlobe = new THREE.SphereGeometry(0.15, 10, 8);
  const geoHalo = new THREE.SphereGeometry(0.32, 10, 8);
  const geoPool = new THREE.PlaneGeometry(5.2, 5.2);
  geoPool.rotateX(-Math.PI / 2);
  const geoCap = new THREE.ConeGeometry(0.24, 0.14, 6);
  const geoBamboo = new THREE.CylinderGeometry(0.045, 0.055, 2.3, 6);
  const geoRock = new THREE.DodecahedronGeometry(0.55, 1);
  const geoPad = new THREE.CylinderGeometry(0.36, 0.36, 0.03, 12);
  const geoReed = new THREE.CylinderGeometry(0.018, 0.026, 0.95, 5);
  const geoWall = new THREE.BoxGeometry(1, 0.95, 0.22);
  const geoRoof = new THREE.BoxGeometry(1.06, 0.14, 0.34);
  const geoFence = new THREE.BoxGeometry(1, 0.52, 0.08);
  const geoHay = new THREE.CylinderGeometry(0.42, 0.54, 0.72, 10);
  const geoFlag = new THREE.BoxGeometry(0.36, 0.62, 0.03);

  const groups = {
    flowerPath: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
    moonGate: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
    lotusPond: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
    rockGarden: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
    harvestCourt: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
    teaPavilion: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
  };
  for (const list of Object.values(groups)) {
    for (const g of list) { g.visible = false; root.add(g); }
  }

  // =========================================================================
  // 1. flowerPath — 全域道路美化（青石板汀步 → 全路花境，已移除冗余小路灯）
  // =========================================================================
  {
    const slabs = [], curbs = [], bushes = [], pinkFl = [], goldFl = [], blueFl = [];
    const allRoads = [...ROAD_SEGMENTS, ...PATH_RIBBONS];
    let idx = 0;
    for (let rIdx = 0; rIdx < allRoads.length; rIdx++) {
      const isMain = rIdx < ROAD_SEGMENTS.length;
      const pts = samplePolyline(allRoads[rIdx], isMain ? 2.6 : 1.75);
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        idx++;
        const offset = isMain ? 1.55 : 1.02;
        // Lv.1: 青石板汀步与路缘石
        slabs.push({
          x: pt.x + (i % 2 ? 0.12 : -0.12) * pt.nx,
          y: -0.055,
          z: pt.z + (i % 2 ? 0.12 : -0.12) * pt.nz,
          ry: pt.yaw,
          sx: isMain ? 1.15 : 0.85,
          sy: 1,
          sz: isMain ? 1.1 : 0.85,
        });
        if (i % 2 === 0) {
          for (const side of [-1, 1]) {
            const cx = pt.x + pt.nx * offset * side;
            const cz = pt.z + pt.nz * offset * side;
            if (safeDecoPoint(cx, cz, 0.35)) {
              curbs.push({ x: cx, y: -0.04, z: cz, ry: pt.yaw });
            }
          }
        }
        // Lv.2: 路侧四时草花与灌木花境
        if (i % 2 === 1) {
          for (const side of [-1, 1]) {
            const fx = pt.x + pt.nx * (offset + 0.38) * side;
            const fz = pt.z + pt.nz * (offset + 0.38) * side;
            if (!safeDecoPoint(fx, fz, 0.45)) continue;
            bushes.push({ x: fx, y: 0.08, z: fz, ry: idx * 1.1, sx: 1.0, sy: 0.62, sz: 1.0 });
            const bucket = (idx + (side > 0 ? 1 : 0)) % 3 === 0 ? pinkFl : (idx % 2 === 0 ? goldFl : blueFl);
            bucket.push({ x: fx + 0.12, y: 0.24, z: fz - 0.08, ry: idx });
            bucket.push({ x: fx - 0.14, y: 0.21, z: fz + 0.11, ry: idx * 2 });
          }
        }
      }
    }
    const g1 = groups.flowerPath[0];
    const mSlabs = makeInstanced(geoSlab, matStoneLight, slabs, false, true);
    const mCurbs = makeInstanced(geoCurb, matStoneDark, curbs, false, true);
    if (mSlabs) g1.add(mSlabs);
    if (mCurbs) g1.add(mCurbs);

    const g2 = groups.flowerPath[1];
    for (const m of [
      makeInstanced(geoBush, matLeaf, bushes, false, true),
      makeInstanced(geoFlower, matFlowerPink, pinkFl),
      makeInstanced(geoFlower, matFlowerGold, goldFl),
      makeInstanced(geoFlower, matFlowerBlue, blueFl),
    ]) if (m) g2.add(m);
  }

  // =========================================================================
  // 2. moonGate — 保持通透视野，仅由院景主体呈现
  // =========================================================================

  // =========================================================================
  // 3. lotusPond — 全谷长渠与池畔青荷、芦苇、河灯
  // =========================================================================
  {
    const bankStones = [], pads = [], blooms = [], reeds = [], waterLights = [], waterPools = [];
    const chPts = samplePolyline(CHANNEL_POINTS, 2.2);
    for (let i = 0; i < chPts.length; i++) {
      const pt = chPts[i];
      // Lv.1: 青石驳岸与浮水荷叶
      for (const side of [-1, 1]) {
        bankStones.push({
          x: pt.x + pt.nx * 1.05 * side,
          y: -0.06,
          z: pt.z + pt.nz * 1.05 * side,
          ry: i * 0.7,
          sx: 0.55,
          sy: 0.28,
          sz: 0.48,
        });
      }
      if (i % 2 === 0) {
        pads.push({ x: pt.x + (i % 4 === 0 ? 0.22 : -0.22), y: -0.08, z: pt.z, sx: 0.9, sy: 1, sz: 0.9 });
      }
      // Lv.2: 荷花与岸边芦苇
      if (i % 3 === 0) {
        blooms.push({ x: pt.x + (i % 6 === 0 ? 0.24 : -0.20), y: 0.02, z: pt.z, sx: 1.35, sy: 1.15, sz: 1.35 });
      }
      if (i % 2 === 1) {
        const rx = pt.x + pt.nx * 1.15 * (i % 4 === 1 ? 1 : -1);
        const rz = pt.z + pt.nz * 1.15 * (i % 4 === 1 ? 1 : -1);
        reeds.push({ x: rx, y: 0.34, z: rz, rx: 0.08, ry: i, rz: 0.06 });
        reeds.push({ x: rx + 0.14, y: 0.28, z: rz - 0.12, rx: -0.06, ry: i * 2, rz: 0.08 });
      }
      // Lv.3: 浮水河灯
      if (i % 4 === 2) {
        waterLights.push({ x: pt.x, y: 0.03, z: pt.z, sx: 0.95, sy: 0.75, sz: 0.95 });
        waterPools.push({ x: pt.x, y: 0.08, z: pt.z, sx: 0.48, sy: 1, sz: 0.48 });
      }
    }
    // 池塘外圈补充环塘荷叶与河灯
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const px = POND_CENTER.x + Math.cos(a) * 4.4;
      const pz = POND_CENTER.z + Math.sin(a) * 3.8;
      pads.push({ x: px, y: -0.08, z: pz, sx: 1.1, sy: 1, sz: 1.1 });
      if (k % 2 === 0) blooms.push({ x: px, y: 0.02, z: pz, sx: 1.4, sy: 1.2, sz: 1.4 });
      if (k % 3 === 0) {
        const wx = POND_CENTER.x + Math.cos(a) * 3.1;
        const wz = POND_CENTER.z + Math.sin(a) * 2.6;
        waterLights.push({ x: wx, y: 0.03, z: wz, sx: 1.05, sy: 0.8, sz: 1.05 });
        waterPools.push({ x: wx, y: 0.06, z: wz, sx: 0.56, sy: 1, sz: 0.56 });
      }
    }
    for (const m of [
      makeInstanced(geoRock, matStoneDark, bankStones, false, true),
      makeInstanced(geoPad, matLotusPad, pads),
    ]) if (m) groups.lotusPond[0].add(m);
    for (const m of [
      makeInstanced(geoFlower, matFlowerPink, blooms),
      makeInstanced(geoReed, matBamboo, reeds),
    ]) if (m) groups.lotusPond[1].add(m);
    for (const m of [
      makeInstanced(geoGlobe, matGlow, waterLights),
      makeInstanced(geoPool, matLightPool, waterPools),
    ]) if (m) groups.lotusPond[2].add(m);
  }

  // =========================================================================
  // 4. rockGarden — 全谷山水置石与修竹（已移除多余石灯）
  // =========================================================================
  {
    const rocks = [], bamboos = [];
    for (let i = 0; i < ROCK_NODES.length; i++) {
      const [rx, rz] = ROCK_NODES[i];
      if (!safeDecoPoint(rx, rz, 0.5)) continue;
      rocks.push({ x: rx, y: 0.25, z: rz, ry: i * 1.1, sx: 1.2, sy: 1.15, sz: 0.95 });
      rocks.push({ x: rx + 0.58, y: 0.14, z: rz - 0.32, ry: i * 2.3, sx: 0.72, sy: 0.65, sz: 0.68 });
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2 + i;
        bamboos.push({ x: rx + Math.cos(a) * 0.72, y: 1.05 + (b % 2) * 0.25, z: rz + Math.sin(a) * 0.72, sx: 0.95, sy: 1.0 + (b % 2) * 0.22, sz: 0.95 });
      }
    }
    const mRocks = makeInstanced(geoRock, matStoneDark, rocks, true, true);
    if (mRocks) groups.rockGarden[0].add(mRocks);
    const mBamboos = makeInstanced(geoBamboo, matBamboo, bamboos, true);
    if (mBamboos) groups.rockGarden[1].add(mBamboos);
  }

  // =========================================================================
  // 5. harvestCourt — 全谷仓储与丰收农景（麦垛与丰年锦旗，已移除灯柱）
  // =========================================================================
  {
    const hays1 = [], hays2 = [], poles = [], flags = [];
    for (const n of HARVEST_NODES) {
      hays1.push({ x: n.x, y: 0.28, z: n.z, ry: n.yaw, sx: 1.05, sy: 0.95, sz: 1.05 });
      hays2.push({ x: n.x + 0.78, y: 0.26, z: n.z + 0.35, ry: n.yaw + 0.4, sx: 0.85, sy: 0.85, sz: 0.85 });
      hays2.push({ x: n.x + 0.36, y: 0.86, z: n.z + 0.16, ry: n.yaw, sx: 0.75, sy: 0.75, sz: 0.75 });
      const lx = n.x - 0.72, lz = n.z - 0.42;
      poles.push({ x: lx, y: 1.08, z: lz, sx: 0.8, sy: 2.1, sz: 0.8 });
      flags.push({ x: n.x - 0.52, y: 1.78, z: lz, ry: n.yaw });
    }
    const mH1 = makeInstanced(geoHay, matStraw, hays1, true, true);
    if (mH1) groups.harvestCourt[0].add(mH1);
    const mH2 = makeInstanced(geoHay, matStraw, hays2, true, true);
    if (mH2) groups.harvestCourt[1].add(mH2);
    for (const m of [
      makeInstanced(geoPost, matWood, poles, true),
      makeInstanced(geoFlag, matBannerRed, flags, true),
    ]) if (m) groups.harvestCourt[2].add(m);
  }

  // =========================================================================
  // 6. teaPavilion — 亭台微风落英（移除杂乱石凳、程序化花树与茶灯）
  // =========================================================================

  // Soft falling petals for Lv.3 teaPavilion across all 3 pavilion areas
  const petalCanvas = document.createElement('canvas');
  petalCanvas.width = 32; petalCanvas.height = 32;
  const pCtx = petalCanvas.getContext('2d');
  pCtx.fillStyle = '#f6c2c8';
  pCtx.beginPath();
  pCtx.ellipse(16, 16, 10, 6, 0.5, 0, Math.PI * 2);
  pCtx.fill();
  const petalTex = new THREE.CanvasTexture(petalCanvas);
  petalTex.colorSpace = THREE.SRGBColorSpace;

  const petals = [];
  for (let i = 0; i < 24; i++) {
    const anchor = PAVILION_NODES[i % PAVILION_NODES.length];
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: petalTex, transparent: true, opacity: 0.85, depthWrite: false }));
    sp.scale.set(0.14, 0.14, 1);
    sp.userData = {
      ax: anchor.x + Math.sin(i * 2.1) * 2.6,
      az: anchor.z + Math.cos(i * 1.7) * 2.2,
      phase: (i / 24) * Math.PI * 2,
      speed: 0.16 + (i % 4) * 0.04,
    };
    groups.teaPavilion[2].add(sp);
    petals.push(sp);
  }

  function update(gardenData = null, elapsed = 0, _focusPos = null) {
    for (const [id, tierGroups] of Object.entries(groups)) {
      const lv = Math.max(0, Math.min(3, Math.floor(Number(gardenData?.[id]) || 0)));
      for (let i = 0; i < tierGroups.length; i++) {
        tierGroups[i].visible = lv >= i + 1;
      }
    }
    // Night / dusk water-lantern glow for lotusPond Lv.3
    const night = light?.fhNight?.value ?? 0;
    const dusk = THREE.MathUtils.clamp((0.36 - (light?.fhSun?.value?.y ?? 1)) * 2.1, 0, 1);
    const glowFactor = Math.max(night, dusk);
    matGlow.emissiveIntensity = 0.25 + glowFactor * 3.1;
    matLightPool.opacity = glowFactor > 0.02 ? glowFactor * (0.54 + Math.sin(elapsed * 2.1) * 0.03) : 0;

    // Gentle drifting blossom petals when teaPavilion >= 3
    if (groups.teaPavilion[2].visible) {
      for (const sp of petals) {
        const t = (elapsed * sp.userData.speed + sp.userData.phase) % 1;
        sp.position.set(
          sp.userData.ax + Math.sin(elapsed * 0.9 + sp.userData.phase) * 0.85,
          2.6 - t * 2.55,
          sp.userData.az + Math.cos(elapsed * 0.7 + sp.userData.phase) * 0.65,
        );
        sp.material.opacity = Math.sin(t * Math.PI) * 0.85;
      }
    }
  }

  function getGlobalStats() {
    const counts = {};
    for (const [id, tierGroups] of Object.entries(groups)) {
      let totalInstances = 0;
      for (const g of tierGroups) {
        g.traverse(obj => {
          if (obj.isInstancedMesh) totalInstances += obj.count;
        });
      }
      counts[id] = totalInstances;
    }
    return counts;
  }

  return { root, update, getGlobalStats };
}
