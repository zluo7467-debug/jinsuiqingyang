import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { createStonePaving, patchHeightFog, createSoftGlowTexture, createSoftSmokeTexture, createSoftRingMaterial, createSunShaftMaterial } from './field-shaders.js';
import { BASE_HUB_BOUNDS, DRONE_PADS, PARK } from './map.js';
import { createGardenScenery } from './garden-scenery.js';
import { createArchTextures } from './arch-textures.js';

// 云禾大院院墙轴线（world.js 的铺地、花径与植栽避让共用）
export const YARD_WALL = {
  westX: -3.75, northZ: -26.45, eastX: 24.0, southZ: -9.62,
  moonGate: { x: -3.75, z: -19.6 },
  northGate: { x0: 6.8, x1: 10.2 },
  southGate: { x0: 6.7, x1: 10.1 },
  groundY: -.1,
};

/**
 * 可步入式新中式生态农研大基地「云禾司农研习院」
 * 包含青石错缝铺装、描金匾额与耕织水墨屏风、百工展架、发酵气泡罐、
 * 可解锁院景营造（岁时牌坊/十里宫灯/活水灵渠）、青梅煮酒席与望稼亭。
 */
export function createBaseHub(scene, light, colliders) {
  const group = new THREE.Group();
  group.name = 'Cloud-Grain Neo-Chinese Eco Agri-Base';
  scene.add(group);
  const garden = createGardenScenery(group, light, colliders);

  const archTex = createArchTextures(4);
  const stoneBase = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#9c9888', roughness: .91, metalness: 0, envMapIntensity: .24 }), light, { rootAo: false });
  const stoneTrim = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#c2bcab', roughness: .88, metalness: 0, envMapIntensity: .26 }), light, { rootAo: true, aoHub: true, aoMin: .62, aoRange: .32 });
  const stonePaving = createStonePaving(light);
  const timber = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#a88a70', map: archTex.wood, roughness: .82, metalness: .03, envMapIntensity: .38 }), light, { rootAo: true, aoHub: true, aoMin: .60, aoRange: .34 });
  const timberWarm = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#c9a684', map: archTex.wood, roughness: .78, metalness: .03, envMapIntensity: .42 }), light, { rootAo: true, aoHub: true, aoMin: .60, aoRange: .34 });
  const tileRoof = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#8f9ea3', map: archTex.tile, roughness: .74, metalness: .10, envMapIntensity: .68 }), light, { rootAo: true, aoHub: true, aoMin: .58, aoRange: .36 });
  const tileRidge = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#4c5c61', roughness: .64, metalness: .16, envMapIntensity: .78 }), light, { rootAo: true, aoHub: true, aoMin: .60, aoRange: .34 });
  const goldTrim = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#d7a955', roughness: .35, metalness: .65, envMapIntensity: 1.1 }), light, { rootAo: true, aoHub: true, aoMin: .62, aoRange: .32 });
  const copperMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#b87b4b', roughness: .42, metalness: .55, envMapIntensity: 1.05 }), light, { rootAo: true, aoHub: true, aoMin: .62, aoRange: .32 });
  const porcelainMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#9cd6cd', roughness: .22, metalness: .08, envMapIntensity: 1.05 }), light, { rootAo: true, aoHub: true, aoMin: .62, aoRange: .32 });
  const glassSkylight = new THREE.MeshStandardMaterial({
    color: '#9ad0d6', roughness: .12, metalness: .18, envMapIntensity: 1.0, transparent: true, opacity: .36, side: THREE.DoubleSide,
  });
  const warmLantern = new THREE.MeshStandardMaterial({
    color: '#ffe0a3', emissive: '#ffaa44', emissiveIntensity: .25, roughness: .4, envMapIntensity: .5,
  });
  const jadeGlow = new THREE.MeshStandardMaterial({
    color: '#9bf5e3', emissive: '#3cc7af', emissiveIntensity: .52, roughness: .3, envMapIntensity: .7,
  });
  const padMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#7a7566', roughness: .88, metalness: .04, envMapIntensity: .28 }), light, { rootAo: false });
  const plasterWall = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#f2ecde', map: archTex.plaster, roughness: .93, metalness: 0, envMapIntensity: .20 }), light, { rootAo: true, aoHub: true, aoMin: .64, aoRange: .30 });
  const yardPlaster = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#f4efe3', map: archTex.plaster, emissive: '#f4efe3', emissiveIntensity: .13, roughness: .92, metalness: 0, envMapIntensity: .85 }), light, { rootAo: true, aoMin: .66, aoRange: .3 });
  const lacquerBeam = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#7a3428', roughness: .68, metalness: .06, envMapIntensity: .42 }), light, { rootAo: true, aoHub: true, aoMin: .62, aoRange: .32 });
  const windowPaper = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#f3e5c2', emissive: '#e8a245', emissiveIntensity: .26, roughness: .72, envMapIntensity: .35 }), light, { rootAo: false });
  const redSilk = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#a83428', emissive: '#942818', emissiveIntensity: .28, roughness: .62, envMapIntensity: .35 }), light, { rootAo: false });

  // 静态建筑几何体按材质合批以压低 Draw Calls
  const staticBatches = new Map();
  const tmpMatrix = new THREE.Matrix4();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpVec = new THREE.Vector3();
  const tmpScale = new THREE.Vector3(1, 1, 1);

  const tmpQuat2 = new THREE.Quaternion();
  const tmpQuat3 = new THREE.Quaternion();
  const axisX = new THREE.Vector3(1, 0, 0), axisY = new THREE.Vector3(0, 1, 0);
  function addStaticQ(geo, mat, x, y, z, quat, sx = 1, sy = 1, sz = 1, castShadow = true) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    tmpVec.set(x, y, z);
    tmpScale.set(sx, sy, sz);
    tmpMatrix.compose(tmpVec, quat, tmpScale);
    g.applyMatrix4(tmpMatrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    // 世界空间等比例盒式 UV，让青瓦、斑驳粉墙、老木纹理自然贴合且维持单批次零额外 Draw Call
    const pos = g.attributes.position, nrm = g.attributes.normal;
    const uvScale = mat === tileRoof ? .55 : mat === plasterWall ? .28 : .45;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
      if (ny >= nx && ny >= nz) { uvs[i * 2] = px * uvScale; uvs[i * 2 + 1] = pz * uvScale; }
      else if (nx >= ny && nx >= nz) { uvs[i * 2] = pz * uvScale; uvs[i * 2 + 1] = py * uvScale; }
      else { uvs[i * 2] = px * uvScale; uvs[i * 2 + 1] = py * uvScale; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const key = `${mat.uuid}:${castShadow ? 1 : 0}`;
    if (!staticBatches.has(key)) staticBatches.set(key, { mat, castShadow, geos: [] });
    staticBatches.get(key).geos.push(g);
  }
  function addStatic(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, castShadow = true) {
    tmpEuler.set(rx, ry, rz);
    tmpQuat.setFromEuler(tmpEuler);
    addStaticQ(geo, mat, x, y, z, tmpQuat, sx, sy, sz, castShadow);
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  function meshBox(mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shadow = true) {
    addStatic(unitBox, mat, x, y, z, rx, ry, rz, sx, sy, sz, shadow);
  }

  function pillar(x, z, h = 3.6, r = .16) {
    const base = new THREE.CylinderGeometry(r * 1.35, r * 1.48, .22, 10);
    addStatic(base, stoneTrim, x, .35, z, 0, 0, 0, 1, 1, 1, true);
    base.dispose();
    const col = new THREE.CylinderGeometry(r * .9, r, h, 10);
    addStatic(col, timber, x, .35 + h / 2, z, 0, 0, 0, 1, 1, 1, true);
    col.dispose();
    colliders.push({ x, z, r: r + .16 });
  }

  function makePlaqueTexture(title, subtitle) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = '#182428';
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = '#d7a955';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 492, 140);
    g.strokeStyle = 'rgba(215,169,85,0.45)';
    g.lineWidth = 2;
    g.strokeRect(20, 20, 472, 120);
    g.fillStyle = '#f8dfa6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 62px "Songti SC", "Noto Serif CJK SC", serif';
    g.fillText(title, 256, subtitle ? 68 : 82);
    if (subtitle) {
      g.fillStyle = '#dfd0a8';
      g.font = '20px "Songti SC", "Noto Serif CJK SC", serif';
      g.fillText(subtitle, 256, 118);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeScrollTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 384;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 384);
    bg.addColorStop(0, '#efe3c6');
    bg.addColorStop(1, '#decba1');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 384);
    // 远山青绿水墨
    g.fillStyle = 'rgba(72, 106, 98, 0.35)';
    g.beginPath(); g.moveTo(0, 185); g.quadraticCurveTo(130, 110, 260, 168); g.quadraticCurveTo(390, 95, 512, 175); g.lineTo(512, 230); g.lineTo(0, 230); g.closePath(); g.fill();
    g.fillStyle = 'rgba(54, 84, 78, 0.45)';
    g.beginPath(); g.moveTo(0, 215); g.quadraticCurveTo(180, 165, 340, 205); g.quadraticCurveTo(440, 170, 512, 210); g.lineTo(512, 250); g.lineTo(0, 250); g.closePath(); g.fill();
    // 金黄麦浪与水田纵横线
    g.fillStyle = 'rgba(205, 160, 72, 0.48)';
    g.fillRect(28, 250, 220, 88);
    g.fillStyle = 'rgba(98, 152, 118, 0.48)';
    g.fillRect(264, 250, 220, 88);
    g.strokeStyle = 'rgba(65, 52, 34, 0.45)';
    g.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.moveTo(36, 264 + i * 13); g.lineTo(240, 264 + i * 13); g.stroke();
    }
    // 题字与朱红闲章
    g.fillStyle = '#332920';
    g.font = 'bold 28px "Songti SC", "Noto Serif CJK SC", serif';
    g.fillText('芒种耕织岁时图', 36, 56);
    g.font = '18px "Songti SC", serif';
    g.fillStyle = '#5a4938';
    g.fillText('一候螳螂生 · 二候鵙始鸣 · 三候反舌无声', 36, 92);
    g.fillStyle = '#a8362a';
    g.fillRect(434, 40, 34, 34);
    g.fillStyle = '#f8efe0';
    g.font = 'bold 16px serif';
    g.fillText('云禾', 435, 62);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 古风节气星宿罗盘铜纹贴图（取代现代工业停机坪 H 标）
  function makeSongCompassTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#aba391';
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#9e9684';
    g.beginPath(); g.arc(256, 256, 240, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#6f5c3e';
    g.lineWidth = 6;
    g.beginPath(); g.arc(256, 256, 230, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#b48f4d';
    g.lineWidth = 5;
    for (const r of [206, 152, 86]) {
      g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.strokeStyle = i % 2 === 0 ? '#a88446' : 'rgba(110,92,62,0.55)';
      g.lineWidth = i % 2 === 0 ? 4 : 2;
      g.beginPath();
      g.moveTo(256 + Math.cos(a) * (i % 2 === 0 ? 86 : 152), 256 + Math.sin(a) * (i % 2 === 0 ? 86 : 152));
      g.lineTo(256 + Math.cos(a) * 206, 256 + Math.sin(a) * 206);
      g.stroke();
    }
    g.fillStyle = '#755732';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 64px "Songti SC", "Noto Serif CJK SC", serif';
    g.fillText('鸢', 256, 258);
    g.font = 'bold 26px "Songti SC", serif';
    for (const [ch, dx, dy] of [['东', 178, 0], ['西', -178, 0], ['南', 0, 178], ['北', 0, -178]]) {
      g.fillText(ch, 256 + dx, 256 + dy);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 1. 疏朗分院青石台基：中堂主台基 + 西翼百工工坊台 + 东翼千石交割院
  const cx = 8.5, cz = -17.4;
  meshBox(stoneBase, cx, .11, cz, 14.6, .22, 10.8, 0, 0, 0, false);
  meshBox(stonePaving, cx, .225, cz, 14.2, .03, 10.4, 0, 0, 0, false);
  // 南向主坡道与东西分院连接缓坡
  meshBox(stoneTrim, cx, .11, -11.3, 6.2, .12, 1.8, .13, 0, 0, false);
  meshBox(stoneTrim, .8, .17, -18.5, 1.0, .12, 3.6, 0, 0, -.08, false);
  meshBox(stoneTrim, 16.6, .17, -18.5, 1.8, .12, 3.8, 0, 0, .06, false);
  // 西翼百工农具工坊台
  meshBox(stoneBase, -1.4, .06, -19.2, 3.6, .12, 6.0, 0, 0, 0, false);
  meshBox(stonePaving, -1.4, .125, -19.2, 3.3, .03, 5.7, 0, 0, 0, false);
  // 东翼千石交割与发酵院
  meshBox(stoneBase, 20.5, .06, -18.3, 6.2, .12, 10.2, 0, 0, 0, false);
  meshBox(stonePaving, 20.5, .125, -18.3, 5.8, .03, 9.8, 0, 0, 0, false);

  // 2. 主体开放步入式新中式农研大厅
  const colPositions = [
    [1.2, -13.2], [5.4, -13.2], [11.6, -13.2], [15.8, -13.2],
    [1.2, -21.8], [5.4, -21.8], [11.6, -21.8], [15.8, -21.8],
    [1.2, -17.5], [15.8, -17.5],
  ];
  for (const [px, pz] of colPositions) pillar(px, pz, 3.65, .15);

  // 飞檐额枋梁架、宋式斗拱与雀替托木
  meshBox(timber, cx, 3.85, -13.2, 15.8, .22, .24);
  meshBox(timber, cx, 3.85, -21.8, 15.8, .22, .24);
  meshBox(timber, 1.2, 3.85, -17.5, .24, .22, 9.4);
  meshBox(timber, 15.8, 3.85, -17.5, .24, .22, 9.4);
  meshBox(lacquerBeam, cx, 3.60, -13.2, 14.8, .13, .17);
  meshBox(lacquerBeam, cx, 3.60, -21.8, 14.8, .13, .17);
  for (const [px, pz] of colPositions) {
    // 三层宋式斗拱（栌斗 + 华拱 + 令拱）
    meshBox(timberWarm, px, 3.46, pz, .38, .14, .34);
    meshBox(lacquerBeam, px, 3.62, pz, .54, .12, .48);
    meshBox(timberWarm, px, 3.74, pz, .68, .10, .60);
  }
  for (const side of [-1, 1]) {
    meshBox(timberWarm, cx + side * 5.2, 3.18, -21.8, 3.6, .52, .08, 0, 0, 0, false);
    for (let k = -3; k <= 3; k++) {
      meshBox(timber, cx + side * 5.2 + k * .46, 3.18, -21.78, .05, .48, .10, 0, 0, 0, false);
    }
  }

  // 南门正檐「云禾司农」描金匾额
  const mainPlaque = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, .78, .12),
    [timber, timber, timber, timber, patchHeightFog(new THREE.MeshStandardMaterial({ map: makePlaqueTexture('云禾司农', '观候知时 · 顺岁稼穑'), roughness: .42, metalness: .25, envMapIntensity: .85 }), light, { rootAo: false }), timber],
  );
  mainPlaque.position.set(cx, 3.48, -12.96);
  mainPlaque.castShadow = true;
  group.add(mainPlaque);

  // 中堂水墨耕织屏风（镂空木格框 + 《芒种耕织岁时图》画轴 + 条案青瓷瓶）
  meshBox(timber, cx, 1.55, -21.6, 3.8, 2.55, .14);
  for (let i = -3; i <= 3; i++) {
    meshBox(timberWarm, cx + i * .52, 1.55, -21.56, .06, 2.35, .16, 0, 0, 0, false);
  }
  const scrollMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 1.75),
    patchHeightFog(new THREE.MeshStandardMaterial({ map: makeScrollTexture(), roughness: .76, envMapIntensity: .42 }), light, { rootAo: false }),
  );
  scrollMesh.position.set(cx, 1.75, -21.47);
  group.add(scrollMesh);
  // 中堂案几与青瓷瓶
  meshBox(timberWarm, cx, .82, -20.85, 2.4, .1, .56);
  meshBox(timber, cx - 1.0, .52, -20.85, .12, .56, .48);
  meshBox(timber, cx + 1.0, .52, -20.85, .12, .56, .48);
  addStatic(unitCyl, porcelainMat, cx + .75, 1.06, -20.85, 0, 0, 0, .12, .38, .12);
  addStatic(unitCyl, copperMat, cx - .75, .96, -20.85, 0, 0, 0, .14, .18, .14);

  // 2B. 一层重檐腰檐（四面出挑飞檐翘角，承托二层观稼阁平座回廊）
  const roofY = 4.18;
  meshBox(tileRoof, cx, roofY + .28, -13.65, 17.6, .16, 2.75, .26, 0, 0);
  meshBox(tileRoof, cx, roofY + .28, -21.35, 17.6, .16, 2.75, -.26, 0, 0);
  meshBox(tileRoof, 1.65, roofY + .28, -17.5, 3.6, .16, 8.6, 0, 0, .24);
  meshBox(tileRoof, 15.35, roofY + .28, -17.5, 3.6, .16, 8.6, 0, 0, -.24);
  for (let i = 0; i < 19; i++) {
    const rx = .3 + i * .91;
    meshBox(tileRidge, rx, roofY + .38, -13.65, .07, .06, 2.82, .26, 0, 0, false);
    meshBox(tileRidge, rx, roofY + .38, -21.35, .07, .06, 2.82, -.26, 0, 0, false);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    meshBox(tileRidge, cx + sx * 7.2, roofY + .38, -17.5 + sz * 4.05, 3.6, .14, .16, -sz * .18, sx * sz * .58, sx * .16);
    meshBox(tileRidge, cx + sx * 8.95, roofY + .18, -17.5 + sz * 5.02, 1.45, .12, 1.05, -sz * .22, 0, sx * .22);
    meshBox(goldTrim, cx + sx * 9.48, roofY + .30, -17.5 + sz * 5.32, .16, .20, .16);
  }

  // 2C. 二层宋风「观稼阁」主体：平座观景回廊 + 寻杖栏杆 + 粉墙花窗 + 悬垂宫灯 + 歇山顶
  const f2Y = 4.92;
  meshBox(timber, cx, f2Y - .16, cz, 12.2, .32, 6.8);
  meshBox(timberWarm, cx, f2Y + .02, cz, 11.8, .08, 6.4, 0, 0, 0, false);

  const balH = .76;
  const balN = cz - 3.05, balS = cz + 3.05, balW = cx - 5.75, balE = cx + 5.75;
  meshBox(lacquerBeam, cx, f2Y + balH, balS, 11.6, .08, .10);
  meshBox(lacquerBeam, cx, f2Y + balH, balN, 11.6, .08, .10);
  meshBox(lacquerBeam, balW, f2Y + balH, cz, .10, .08, 6.2);
  meshBox(lacquerBeam, balE, f2Y + balH, cz, .10, .08, 6.2);
  meshBox(timberWarm, cx, f2Y + .24, balS, 11.5, .07, .07, 0, 0, 0, false);
  meshBox(timberWarm, cx, f2Y + .24, balN, 11.5, .07, .07, 0, 0, 0, false);
  meshBox(timberWarm, balW, f2Y + .24, cz, .07, .07, 6.1, 0, 0, 0, false);
  meshBox(timberWarm, balE, f2Y + .24, cz, .07, .07, 6.1, 0, 0, 0, false);
  for (let i = -5; i <= 5; i++) {
    const bx = cx + i * 1.15;
    meshBox(timber, bx, f2Y + balH * .52, balS, .09, balH + .10, .09, 0, 0, 0, false);
    meshBox(timber, bx, f2Y + balH * .52, balN, .09, balH + .10, .09, 0, 0, 0, false);
    if (i % 2 === 0) {
      meshBox(goldTrim, bx, f2Y + balH + .11, balS, .11, .10, .11, 0, 0, 0, false);
      meshBox(goldTrim, bx, f2Y + balH + .11, balN, .11, .10, .11, 0, 0, 0, false);
    }
  }
  for (let j = -2; j <= 2; j++) {
    const bz = cz + j * 1.2;
    meshBox(timber, balW, f2Y + balH * .52, bz, .09, balH + .10, .09, 0, 0, 0, false);
    meshBox(timber, balE, f2Y + balH * .52, bz, .09, balH + .10, .09, 0, 0, 0, false);
  }

  // 二层内收阁身：粉墙黛木、暖光格子糊纸窗与 8 根朱红立柱
  const uH = 2.48;
  meshBox(plasterWall, cx, f2Y + uH * .5, cz, 9.2, uH, 4.4);
  for (const wx of [cx - 3.0, cx, cx + 3.0]) {
    const wWidth = wx === cx ? 2.15 : 1.75;
    for (const wz of [cz + 2.22, cz - 2.22]) {
      meshBox(timber, wx, f2Y + 1.32, wz, wWidth + .18, 1.56, .08);
      meshBox(windowPaper, wx, f2Y + 1.32, wz + (wz > cz ? .03 : -.03), wWidth, 1.38, .04, 0, 0, 0, false);
      meshBox(timberWarm, wx, f2Y + 1.32, wz + (wz > cz ? .05 : -.05), .06, 1.38, .05, 0, 0, 0, false);
      meshBox(timberWarm, wx, f2Y + 1.32, wz + (wz > cz ? .05 : -.05), wWidth, .06, .05, 0, 0, 0, false);
    }
  }
  for (const sx of [-1, 1]) {
    meshBox(timber, cx + sx * 4.62, f2Y + 1.35, cz, .08, 1.48, 2.05);
    meshBox(windowPaper, cx + sx * 4.65, f2Y + 1.35, cz, .04, 1.32, 1.85, 0, 0, 0, false);
    meshBox(timberWarm, cx + sx * 4.67, f2Y + 1.35, cz, .05, 1.32, .06, 0, 0, 0, false);
  }
  const uCols = [
    [cx - 4.75, cz + 2.35], [cx - 1.65, cz + 2.35], [cx + 1.65, cz + 2.35], [cx + 4.75, cz + 2.35],
    [cx - 4.75, cz - 2.35], [cx - 1.65, cz - 2.35], [cx + 1.65, cz - 2.35], [cx + 4.75, cz - 2.35],
  ];
  for (const [ux, uz] of uCols) {
    addStatic(unitCyl, lacquerBeam, ux, f2Y + uH * .5, uz, 0, 0, 0, .12, uH, .12, true);
    meshBox(timberWarm, ux, f2Y + uH - .04, uz, .38, .12, .36);
    meshBox(lacquerBeam, ux, f2Y + uH + .09, uz, .52, .11, .48);
  }
  const uTopY = f2Y + uH + .14;
  meshBox(timber, cx, uTopY, cz + 2.35, 10.2, .18, .20);
  meshBox(timber, cx, uTopY, cz - 2.35, 10.2, .18, .20);
  meshBox(timber, cx - 4.75, uTopY, cz, .20, .18, 5.1);
  meshBox(timber, cx + 4.75, uTopY, cz, .20, .18, 5.1);

  // 二层正南「观稼阁」描金匾额 + 四角红绸宫灯
  const upperPlaque = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, .68, .10),
    [timber, timber, timber, timber, patchHeightFog(new THREE.MeshStandardMaterial({ map: makePlaqueTexture('观稼阁', '仲夏芒种 · 登阁观禾'), roughness: .42, metalness: .25, envMapIntensity: .85 }), light, { rootAo: false }), timber],
  );
  upperPlaque.position.set(cx, uTopY - .26, cz + 2.50);
  upperPlaque.castShadow = true;
  group.add(upperPlaque);
  for (const [lx, lz] of [[cx - 4.2, cz + 2.68], [cx + 4.2, cz + 2.68], [cx - 4.2, cz - 2.68], [cx + 4.2, cz - 2.68]]) {
    addStatic(unitCyl, timber, lx, uTopY - .14, lz, 0, 0, 0, .025, .28, .025, false);
    addStatic(unitCyl, redSilk, lx, uTopY - .44, lz, 0, 0, 0, .16, .34, .16, false);
    addStatic(unitCyl, goldTrim, lx, uTopY - .26, lz, 0, 0, 0, .12, .05, .12, false);
    addStatic(unitCyl, goldTrim, lx, uTopY - .62, lz, 0, 0, 0, .11, .05, .11, false);
  }

  // 2D. 宋式重檐歇山顶（九脊殿：主坡双坡 + 东西内收山花白墙/博风板/悬鱼 + 四面出挑飞檐戗脊 + 鸱吻正脊 + 宝瓶刹顶）
  const r2Y = uTopY + .18;
  meshBox(tileRoof, cx, r2Y + 1.05, cz + 1.72, 12.6, .16, 4.15, .52, 0, 0);
  meshBox(tileRoof, cx, r2Y + 1.05, cz - 1.72, 12.6, .16, 4.15, -.52, 0, 0);
  for (let i = 0; i < 15; i++) {
    const rx = cx - 5.95 + i * .85;
    meshBox(tileRidge, rx, r2Y + 1.15, cz + 1.72, .07, .06, 4.22, .52, 0, 0, false);
    meshBox(tileRidge, rx, r2Y + 1.15, cz - 1.72, .07, .06, 4.22, -.52, 0, 0, false);
  }
  for (const sx of [-1, 1]) {
    meshBox(plasterWall, cx + sx * 4.55, r2Y + .52, cz, .22, .88, 3.65);
    meshBox(plasterWall, cx + sx * 4.55, r2Y + 1.24, cz, .22, .62, 2.25);
    meshBox(plasterWall, cx + sx * 4.55, r2Y + 1.74, cz, .22, .42, .98);
    meshBox(timber, cx + sx * 4.70, r2Y + 1.18, cz + .98, .12, .14, 2.65, .64, 0, 0);
    meshBox(timber, cx + sx * 4.70, r2Y + 1.18, cz - .98, .12, .14, 2.65, -.64, 0, 0);
    meshBox(goldTrim, cx + sx * 4.74, r2Y + 1.62, cz, .10, .44, .18);
    meshBox(tileRoof, cx + sx * 5.65, r2Y + .30, cz, 2.65, .15, 6.25, 0, 0, -sx * .34);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    meshBox(tileRidge, cx + sx * 5.75, r2Y + .55, cz + sz * 2.55, 2.85, .14, .16, -sz * .22, sx * sz * .52, sx * .22);
    meshBox(tileRidge, cx + sx * 6.72, r2Y + .22, cz + sz * 3.45, 1.25, .12, .95, -sz * .26, 0, sx * .26);
    meshBox(goldTrim, cx + sx * 7.22, r2Y + .36, cz + sz * 3.75, .16, .22, .16);
  }
  const ridgeY = r2Y + 2.15;
  meshBox(tileRidge, cx, ridgeY, cz, 9.5, .24, .30);
  meshBox(goldTrim, cx, ridgeY + .16, cz, 9.2, .06, .16);
  for (const sx of [-1, 1]) {
    meshBox(tileRidge, cx + sx * 4.72, ridgeY + .36, cz, .36, .64, .30, 0, 0, -sx * .18);
    meshBox(goldTrim, cx + sx * 4.82, ridgeY + .66, cz, .22, .24, .22);
  }
  addStatic(unitCyl, goldTrim, cx, ridgeY + .32, cz, 0, 0, 0, .20, .38, .20);
  addStatic(unitCyl, goldTrim, cx, ridgeY + .62, cz, 0, 0, 0, .09, .32, .09);

  // 3. 东翼千石交割院：宋式龙泉青釉大陶瓮发酵池（替换现代玻璃发光筒，保留青石台基与气泡特效）
  const bioGroup = new THREE.Group();
  bioGroup.position.set(21.8, .14, -20.6);
  group.add(bioGroup);
  const vatBase = new THREE.Mesh(new THREE.CylinderGeometry(.92, 1.05, .45, 16), stoneTrim);
  vatBase.position.y = .22; vatBase.castShadow = vatBase.receiveShadow = true;
  bioGroup.add(vatBase);
  const proceduralVatGroup = new THREE.Group();
  bioGroup.add(proceduralVatGroup);
  const celadonMat = patchHeightFog(new THREE.MeshStandardMaterial({
    color: '#4e786a', roughness: .32, metalness: .06, envMapIntensity: .68,
  }), light, { rootAo: true, aoMin: .66, aoRange: .38 });
  const bambooLidMat = patchHeightFog(new THREE.MeshStandardMaterial({
    color: '#a88c52', roughness: .78, metalness: .02, envMapIntensity: .38,
  }), light, { rootAo: false });
  const jarPts = [
    [0.01, 0.44], [0.54, 0.44], [0.76, 0.72], [0.88, 1.16], [0.84, 1.60],
    [0.64, 1.88], [0.56, 2.02], [0.62, 2.10], [0.52, 2.12], [0.46, 1.98],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const mainJar = new THREE.Mesh(new THREE.LatheGeometry(jarPts, 20), celadonMat);
  mainJar.castShadow = mainJar.receiveShadow = true;
  proceduralVatGroup.add(mainJar);
  for (const [hy, hr] of [[.95, .855], [1.48, .865]]) {
    const cordHoop = new THREE.Mesh(new THREE.TorusGeometry(hr, .032, 6, 24), timberWarm);
    cordHoop.rotation.x = Math.PI / 2;
    cordHoop.position.y = hy;
    proceduralVatGroup.add(cordHoop);
  }
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(.56, .64, .14, 18), bambooLidMat);
  lid.position.y = 2.16; lid.castShadow = true;
  proceduralVatGroup.add(lid);
  const sealKnob = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, .12, 12), lacquerBeam);
  sealKnob.position.y = 2.27;
  proceduralVatGroup.add(sealKnob);
  const sideJarPts = [
    [0.01, 0.0], [0.24, 0.0], [0.36, 0.20], [0.38, 0.48], [0.28, 0.68], [0.22, 0.78], [0.26, 0.82],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const sideJarGeo = new THREE.LatheGeometry(sideJarPts, 14);
  for (const [jx, jz, js] of [[-.92, .56, 1.0], [.88, .62, .82]]) {
    const sj = new THREE.Mesh(sideJarGeo, celadonMat);
    sj.position.set(jx, 0, jz); sj.scale.setScalar(js);
    sj.castShadow = sj.receiveShadow = true;
    proceduralVatGroup.add(sj);
    const sjLid = new THREE.Mesh(new THREE.CylinderGeometry(.22 * js, .26 * js, .07 * js, 12), bambooLidMat);
    sjLid.position.set(jx, .84 * js, jz);
    proceduralVatGroup.add(sjLid);
  }
  colliders.push({ x: 21.8, z: -20.6, r: 1.15 });

  // 4. 西翼百工农具改装台背展架（立柱木框 + 悬挂古镰与图纸卷筒）
  meshBox(timberWarm, -1.6, 1.45, -21.2, 3.2, 2.2, .14);
  meshBox(timber, -1.6, 2.58, -21.2, 3.45, .14, .22);
  meshBox(goldTrim, -1.6, 2.35, -21.1, 2.5, .07, .04);
  meshBox(copperMat, -2.5, 1.58, -21.08, .62, .08, .06, 0, 0, .45);
  meshBox(copperMat, -2.2, 1.85, -21.08, .12, .65, .06, 0, 0, -.15);
  addStatic(unitCyl, porcelainMat, -0.8, 1.28, -21.02, 0, 0, Math.PI / 2, .09, .55, .09);
  addStatic(unitCyl, goldTrim, -0.8, 1.50, -21.02, 0, 0, Math.PI / 2, .08, .48, .08);
  colliders.push({ x: -1.6, z: -19.8, r: 1.05 });

  // 5. 正中「楠木岁时风物书案与赤道黄铜日晷」
  const steleGroup = new THREE.Group();
  steleGroup.position.set(8.5, .24, -16.2);
  group.add(steleGroup);
  const stelePlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.22, .16, 8), stoneTrim);
  stelePlinth.position.y = .08; stelePlinth.receiveShadow = true;
  steleGroup.add(stelePlinth);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, .10, .86), timberWarm);
  deskTop.position.y = .92; deskTop.castShadow = deskTop.receiveShadow = true;
  steleGroup.add(deskTop);
  for (const lx of [-.56, .56]) {
    for (const lz of [-.30, .30]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(.09, .78, .09), timber);
      leg.position.set(lx, .51, lz); leg.castShadow = true;
      steleGroup.add(leg);
    }
  }
  const folioOpen = new THREE.Mesh(new THREE.BoxGeometry(.66, .035, .44), patchHeightFog(new THREE.MeshStandardMaterial({ color: '#f4ecd8', roughness: .85, envMapIntensity: .42 }), light, { rootAo: false }));
  folioOpen.position.set(-.28, .99, .04);
  folioOpen.rotation.y = .12;
  steleGroup.add(folioOpen);
  const sundialPedestal = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, .22, 10), copperMat);
  sundialPedestal.position.set(.38, 1.08, -.02);
  steleGroup.add(sundialPedestal);
  const steleHalo = new THREE.Mesh(new THREE.TorusGeometry(.24, .022, 8, 28), goldTrim);
  steleHalo.position.set(.38, 1.32, -.02);
  steleHalo.rotation.x = .68;
  steleGroup.add(steleHalo);
  colliders.push({ x: 8.5, z: -16.2, r: .95 });

  // 6. 北坪古风「司农飞鸢观星台」：八角青石须弥台 + 节气星宿铜纹罗盘 + 望柱石灯与候风幡杆
  meshBox(stoneBase, 16.5, .12, -33.8, 13.0, .24, 5.0, 0, 0, 0, false);
  meshBox(stonePaving, 16.5, .245, -33.8, 12.4, .03, 4.4, 0, 0, 0, false);
  for (const [px, pz] of [[10.3, -36.0], [16.5, -36.0], [22.7, -36.0], [10.3, -31.6], [22.7, -31.6]]) {
    meshBox(stoneTrim, px, .54, pz, .26, .62, .26);
    meshBox(stoneBase, px, .90, pz, .32, .10, .32);
  }
  meshBox(stoneTrim, 16.5, .48, -36.0, 12.2, .12, .16);
  addStatic(unitCyl, timber, 10.6, 1.95, -35.4, 0, 0, 0, .065, 3.4, .065, true);
  meshBox(goldTrim, 10.6, 3.70, -35.4, .14, .18, .14);
  meshBox(timberWarm, 11.15, 3.45, -35.4, 1.05, .05, .05);
  meshBox(redSilk, 11.25, 2.88, -35.4, .42, 1.08, .03, 0, .14, .08);

  const compassMat = patchHeightFog(new THREE.MeshStandardMaterial({
    map: makeSongCompassTexture(), roughness: .78, metalness: .16, envMapIntensity: .42,
  }), light, { rootAo: false });
  const compassTopGeo = new THREE.CylinderGeometry(1.12, 1.12, .016, 8);
  const padLights = [];
  const padRingGeo = new THREE.PlaneGeometry(2.38, 2.38); padRingGeo.rotateX(-Math.PI / 2);
  for (const pad of DRONE_PADS) {
    const baseOct = new THREE.Mesh(new THREE.CylinderGeometry(1.20, 1.34, .09, 8), stoneTrim);
    baseOct.position.set(pad.x, pad.y, pad.z);
    baseOct.rotation.y = Math.PI / 8;
    baseOct.receiveShadow = true; baseOct.castShadow = true;
    group.add(baseOct);
    const compassDisc = new THREE.Mesh(compassTopGeo, compassMat);
    compassDisc.position.set(pad.x, pad.y + .048, pad.z);
    compassDisc.rotation.y = Math.PI / 8;
    compassDisc.receiveShadow = true;
    group.add(compassDisc);
    const ringMat = createSoftRingMaterial('#d8b263', {
      opacity: .56, radius: .88, width: .065, innerRadius: .72, innerOpacity: .22, fillOpacity: .03, shimmer: .14, blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(padRingGeo, ringMat);
    ring.position.set(pad.x, pad.y + .062, pad.z);
    group.add(ring);
    const lx = pad.x + 1.12, lz = pad.z + .98;
    meshBox(stoneTrim, lx, pad.y + .18, lz, .20, .36, .20);
    meshBox(tileRoof, lx, pad.y + .54, lz, .34, .09, .34);
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(.13, .16, .13), new THREE.MeshBasicMaterial({ color: '#f0c46c' }));
    beacon.position.set(lx, pad.y + .42, lz);
    group.add(beacon);
    padLights.push({ id: pad.id, ringMat, beaconMat: beacon.material });
  }

  // 7. 西南侧小满号机巧停靠车棚（双坡青瓦飞檐木亭，让出中堂前庭视野）
  for (const dx of [-1.85, 1.85]) {
    for (const dz of [-1.85, 1.85]) {
      addStatic(unitCyl, timber, PARK.x + dx, 1.35, PARK.z + dz, 0, 0, 0, .1, 2.7, .1);
      colliders.push({ x: PARK.x + dx, z: PARK.z + dz, r: .26 });
    }
  }
  meshBox(timber, PARK.x, 2.68, PARK.z, 4.0, .14, 3.9);
  meshBox(tileRoof, PARK.x - 1.02, 2.95, PARK.z, 2.3, .12, 4.4, 0, 0, .24);
  meshBox(tileRoof, PARK.x + 1.02, 2.95, PARK.z, 2.3, .12, 4.4, 0, 0, -.24);
  meshBox(tileRidge, PARK.x, 3.24, PARK.z, .22, .16, 4.55);
  meshBox(stoneTrim, PARK.x, .03, PARK.z, 3.5, .05, 3.9, 0, 0, 0, false);

  // 8. 西陌转运分仓已移至独立开源木仓模型（asset-catalog.js），避免与仓库重影

  // 9. 西南「青梅煮酒席」（实体木案改由 song-tea-table.glb 承托）与四角翘檐「望稼亭」
  const teaStove = new THREE.Mesh(new THREE.CylinderGeometry(.16, .19, .18, 10), timberWarm);
  teaStove.position.set(-12.5, .83, 18.5); group.add(teaStove);
  // 桌案温酒青瓷壶与两只青玉盏
  addStatic(unitCyl, porcelainMat, -12.22, .82, 18.35, 0, 0, 0, .07, .16, .07);
  addStatic(unitCyl, porcelainMat, -12.78, .78, 18.68, 0, 0, 0, .045, .07, .045);
  addStatic(unitCyl, porcelainMat, -12.32, .78, 18.78, 0, 0, 0, .045, .07, .045);
  colliders.push({ x: -12.5, z: 18.5, r: .95 });

  // 双层翘檐宋式「望稼亭」 (-16.2, 22.4)
  const gx = -16.2, gz = 22.4;
  meshBox(stoneBase, gx, .12, gz, 4.0, .24, 4.0, 0, 0, 0, false);
  meshBox(stoneTrim, gx, .25, gz, 3.65, .06, 3.65, 0, 0, 0, false);
  for (const dx of [-1.42, 1.42]) for (const dz of [-1.42, 1.42]) {
    addStatic(unitCyl, timber, gx + dx, 1.48, gz + dz, 0, 0, 0, .095, 2.75, .095);
    addStatic(unitCyl, stoneTrim, gx + dx, .36, gz + dz, 0, 0, 0, .14, .18, .14);
    colliders.push({ x: gx + dx, z: gz + dz, r: .24 });
  }
  meshBox(lacquerBeam, gx, 2.66, gz - 1.42, 3.05, .14, .14);
  meshBox(lacquerBeam, gx, 2.66, gz + 1.42, 3.05, .14, .14);
  meshBox(lacquerBeam, gx - 1.42, 2.66, gz, .14, .14, 3.05);
  meshBox(lacquerBeam, gx + 1.42, 2.66, gz, .14, .14, 3.05);
  // 下层出挑飞檐 + 四角翘角 + 上层青瓦攒尖顶
  const lowerEaveGeo = new THREE.ConeGeometry(3.25, .62, 4);
  addStatic(lowerEaveGeo, tileRoof, gx, 3.12, gz, 0, Math.PI / 4, 0);
  lowerEaveGeo.dispose();
  const upperRoofGeo = new THREE.ConeGeometry(2.15, 1.12, 4);
  addStatic(upperRoofGeo, tileRoof, gx, 3.92, gz, 0, Math.PI / 4, 0);
  upperRoofGeo.dispose();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    meshBox(tileRidge, gx + sx * 1.98, 2.94, gz + sz * 1.98, .58, .09, .14, 0, sx * sz * -Math.PI / 4, sx * -.26);
  }
  const gazeboFinial = new THREE.Mesh(new THREE.SphereGeometry(.15, 10, 8), goldTrim);
  gazeboFinial.position.set(gx, 4.58, gz); group.add(gazeboFinial);

  // 9B. 宋式粉墙黛瓦院墙：西、北、东三面围合（北门通后路、西墙月洞门通麦海），南面矮垣借景水田
  const WALL_Y = YARD_WALL.groundY;
  const wallBox = (mat, ax, az, bx, bz, y0, y1, thick, shadow = true) => {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < .02 || y1 - y0 < .02) return;
    meshBox(mat, (ax + bx) * .5, (y0 + y1) * .5, (az + bz) * .5, len, y1 - y0, thick, 0, -Math.atan2(dz, dx), 0, shadow);
  };
  function wallCoping(ax, az, bx, bz, top, k = 1) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const mx = (ax + bx) * .5, mz = (az + bz) * .5, lx = -uz, lz = ux;
    const yaw = -Math.atan2(dz, dx), tilt = .5;
    const depth = .36 * k, off = .158 * k, rise = depth * .5 * Math.sin(tilt);
    wallBox(tileRidge, ax, az, bx, bz, top, top + .07 * k, .42 * k, false);
    tmpQuat2.setFromAxisAngle(axisY, yaw);
    for (const side of [1, -1]) {
      tmpQuat3.setFromAxisAngle(axisX, side * tilt).premultiply(tmpQuat2);
      addStaticQ(unitBox, tileRoof, mx + lx * off * side, top + .07 * k + rise, mz + lz * off * side, tmpQuat3, len + .08, .06, depth, true);
    }
    wallBox(tileRidge, ax, az, bx, bz, top + .07 * k + rise * 2 - .02, top + .07 * k + rise * 2 + .11, .15 * k, false);
  }
  function wallLattice(ax, az, bx, bz, s, yc, hw = .55, hh = .4) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const px = ax + ux * s, pz = az + uz * s, t = .06, d = .27;
    wallBox(tileRidge, px - ux * hw, pz - uz * hw, px + ux * hw, pz + uz * hw, yc + hh - t, yc + hh, d, false);
    wallBox(tileRidge, px - ux * hw, pz - uz * hw, px + ux * hw, pz + uz * hw, yc - hh, yc - hh + t, d, false);
    for (const o of [-hw + t * .5, -hw * .34, 0, hw * .34, hw - t * .5]) {
      wallBox(tileRidge, px + ux * (o - t * .5), pz + uz * (o - t * .5), px + ux * (o + t * .5), pz + uz * (o + t * .5), yc - hh, yc + hh, d, false);
    }
    for (const o of [-hh * .34, hh * .34]) {
      wallBox(tileRidge, px - ux * hw, pz - uz * hw, px + ux * hw, pz + uz * hw, yc + o - t * .5, yc + o + t * .5, d * .86, false);
    }
  }
  function wallRun(ax, az, bx, bz, h, opts = {}) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const y0 = WALL_Y, top = y0 + h, k = h < 1 ? .78 : 1;
    const pt = s => [ax + ux * s, az + uz * s];
    wallBox(stoneBase, ax, az, bx, bz, y0 - .12, y0 + .3, .38, false);
    let cursor = 0;
    for (const w of (opts.windows || []).slice().sort((a, b) => a - b)) {
      const s0 = w - .55, s1 = w + .55, [p0x, p0z] = pt(s0), [p1x, p1z] = pt(s1);
      wallBox(yardPlaster, ...pt(cursor), ...pt(s0), y0 + .3, top, .24);
      wallBox(yardPlaster, p0x, p0z, p1x, p1z, y0 + .3, y0 + 1.0, .24);
      wallBox(yardPlaster, p0x, p0z, p1x, p1z, y0 + 1.8, top, .24);
      wallLattice(ax, az, bx, bz, w, y0 + 1.4);
      cursor = s1;
    }
    wallBox(yardPlaster, ...pt(cursor), bx, bz, y0 + .3, top, .24);
    wallCoping(ax, az, bx, bz, top, k);
    const r = h < 1 ? .26 : .3, step = .52;
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= n; i++) { const [cx, cz] = pt(i / n * len); colliders.push({ x: cx, z: cz, r }); }
  }
  function wallPier(x, z, h, size = .46) {
    meshBox(stoneBase, x, WALL_Y + .15, z, size + .1, .3, size + .1, 0, 0, 0, false);
    meshBox(yardPlaster, x, WALL_Y + .3 + (h - .3) * .5, z, size, h - .3, size);
    meshBox(tileRidge, x, WALL_Y + h + .04, z, size + .18, .08, size + .18, 0, 0, 0, false);
    const cap = new THREE.ConeGeometry((size + .34) * Math.SQRT1_2, .3, 4);
    addStatic(cap, tileRoof, x, WALL_Y + h + .23, z, 0, Math.PI / 4, 0);
    cap.dispose();
    meshBox(tileRidge, x, WALL_Y + h + .41, z, .12, .12, .12, 0, 0, 0, false);
    colliders.push({ x, z, r: size * .5 + .15 });
  }
  function moonGate(x, z, alongZ, w = 4.4, h = 3.05, R = 1.5) {
    const cy = 1.25;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -.4); shape.lineTo(w / 2, -.4); shape.lineTo(w / 2, h); shape.lineTo(-w / 2, h); shape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, cy, R, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const panel = new THREE.ExtrudeGeometry(shape, { depth: .3, bevelEnabled: false, curveSegments: 30 });
    panel.translate(0, 0, -.15);
    const ry = alongZ ? -Math.PI / 2 : 0;
    addStatic(panel, yardPlaster, x, WALL_Y, z, 0, ry, 0);
    panel.dispose();
    const rim = new THREE.TorusGeometry(R, .17, 6, 40);
    addStatic(rim, stoneTrim, x, WALL_Y + cy, z, 0, ry, 0);
    rim.dispose();
    meshBox(stoneTrim, x, WALL_Y + .02, z, alongZ ? .62 : 1.3, .1, alongZ ? 1.3 : .62, 0, 0, 0, false);
    const [ax, az, bx, bz] = alongZ ? [x, z - w / 2, x, z + w / 2] : [x - w / 2, z, x + w / 2, z];
    wallBox(stoneBase, ax, az, bx, bz, WALL_Y - .12, WALL_Y + .12, .4, false);
    wallCoping(ax, az, bx, bz, WALL_Y + h, 1.1);
    const ux = (bx - ax) / w, uz = (bz - az) / w;
    for (const side of [-1, 1]) {
      for (const d of [1.32, 1.82]) colliders.push({ x: x + ux * d * side, z: z + uz * d * side, r: .3 });
    }
  }
  {
    const { westX: WX, northZ: NZ, eastX: EX, southZ: SZ } = YARD_WALL;
    const T = 2.3, M = 1.5, L = .8, P = .5;
    const mg = YARD_WALL.moonGate;
    // 西墙：北段粉墙（漏窗）— 月洞门 — 粉墙 — 逐级跌落至矮墙
    wallRun(WX, NZ, WX, mg.z - 2.2, T, { windows: [1.6] });
    moonGate(mg.x, mg.z, true);
    wallRun(WX, mg.z + 2.2, WX, -16.0, T);
    wallRun(WX, -16.0, WX, -13.2, M);
    wallRun(WX, -13.2, WX, -8.3, L);
    wallPier(WX, NZ, T + .3); wallPier(WX, mg.z - 2.2, T + .5); wallPier(WX, mg.z + 2.2, T + .5);
    wallPier(WX, -16.0, T + .25); wallPier(WX, -13.2, M + .3); wallPier(WX, -8.3, L + .3);
    // 北墙：后门通北路
    const ng = YARD_WALL.northGate;
    wallRun(WX, NZ, ng.x0, NZ, T, { windows: [3.0, 8.9] });
    wallRun(ng.x1, NZ, 16.6, NZ, T, { windows: [3.2] });
    wallPier(ng.x0, NZ, T + .6, .52); wallPier(ng.x1, NZ, T + .6, .52); wallPier(16.6, NZ, T + .3);
    // 东墙：贴东渠，南段逐级跌落
    wallRun(EX, -20.0, EX, -16.2, T, { windows: [1.9] });
    wallRun(EX, -16.2, EX, -13.4, M);
    wallRun(EX, -13.4, EX, SZ, L);
    wallPier(EX, -20.0, T + .3); wallPier(EX, -16.2, T + .25); wallPier(EX, -13.4, M + .3); wallPier(EX, SZ, L + .3);
    // 南面矮垣：留出正门敞口，西端止于车棚东南角（车棚南向敞口，机巧车可直出）
    const sg = YARD_WALL.southGate;
    wallRun(EX, SZ, sg.x1, SZ, P);
    wallRun(sg.x0, SZ, .6, SZ, P);
    wallPier(sg.x1, SZ, .95, .4); wallPier(sg.x0, SZ, .95, .4); wallPier(.6, SZ, .72, .36);
  }

  // 合并所有静态建筑几何体
  for (const { mat, castShadow, geos } of staticBatches.values()) {
    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.name = 'BaseHub static batch';
    group.add(mesh);
  }
  staticBatches.clear();
  unitBox.dispose();
  unitCyl.dispose();

  // 10. 基地室内暖光、发酵罐气泡、茶烟粒子 & 动态丁达尔斜射光束
  const hubPointLight = new THREE.PointLight('#ffbe73', 0, 30, 1.5);
  hubPointLight.position.set(8.5, 3.8, -17.5);
  group.add(hubPointLight);

  // 发酵罐内部柔光气泡（带径向羽化贴图，告别方块像素）
  const bubbleCount = 18;
  const bubblePos = new Float32Array(bubbleCount * 3);
  const bubbleInfo = Array.from({ length: bubbleCount }, (_, i) => ({ phase: i / bubbleCount, a: i * 1.9, r: .18 + (i % 4) * .12 }));
  const bubbleGeo = new THREE.BufferGeometry();
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
  const vatBubbles = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({
    map: createSoftGlowTexture(), color: '#b5ffda', size: .16, transparent: true, opacity: .82, alphaTest: .01, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  bioGroup.add(vatBubbles);

  // 青梅煮酒袅袅茶烟（柔雾贴图）
  const steamCount = 24;
  const steamPos = new Float32Array(steamCount * 3);
  const steamInfo = Array.from({ length: steamCount }, (_, i) => ({ phase: i / steamCount }));
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({
    map: createSoftSmokeTexture(), color: '#f2f7f0', size: .44, transparent: true, opacity: .34, alphaTest: .01, depthWrite: false,
  }));
  group.add(steam);
  let steamBurst = 0;

  // 丁达尔柔边体积光束（随太阳角度微调）
  const rayMat = createSunShaftMaterial('#ffefc2');
  const rays = [];
  for (const [rx, ry, rz, rw, rh] of [[8.5, 3.2, -17.5, 4.4, 6.4], [4.5, 3.0, -16.0, 2.6, 5.8], [-11.5, 3.2, 18.2, 3.0, 6.0]]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), rayMat);
    plane.position.set(rx, ry, rz);
    group.add(plane);
    rays.push(plane);
  }

  // 11. 可解锁「农院设施」群组（活水灵渠石桥；丰年牌坊已移除）

  const aqueductGroup = new THREE.Group();
  aqueductGroup.visible = false;
  group.add(aqueductGroup);
  for (const [qx, qz] of [[10.3, 2.2], [25.2, 10.5]]) {
    const bambooPipe = new THREE.Mesh(new THREE.CylinderGeometry(.09, .1, 1.2, 8), timberWarm);
    bambooPipe.rotation.z = .35;
    bambooPipe.position.set(qx, .58, qz);
    const splashRing = new THREE.Mesh(new THREE.RingGeometry(.22, .38, 16), jadeGlow);
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(qx - .45, .09, qz);
    aqueductGroup.add(bambooPipe, splashRing);
  }

  function floorElevation(x, z) {
    if (x >= BASE_HUB_BOUNDS.minX && x <= BASE_HUB_BOUNDS.maxX && z >= BASE_HUB_BOUNDS.minZ && z <= BASE_HUB_BOUNDS.maxZ) {
      return BASE_HUB_BOUNDS.floorY;
    }
    if (x >= 5.2 && x <= 11.8 && z > -12.0 && z <= -10.4) {
      const t = THREE.MathUtils.clamp((-10.4 - z) / 1.6, 0, 1);
      return BASE_HUB_BOUNDS.floorY * t;
    }
    if (z >= -20.5 && z <= -16.5 && x >= .4 && x < 1.2) {
      const t = THREE.MathUtils.clamp((x - .4) / .8, 0, 1);
      return .14 + (BASE_HUB_BOUNDS.floorY - .14) * t;
    }
    if (x >= -3.2 && x <= .4 && z >= -22.2 && z <= -16.2) {
      return .14;
    }
    if (z >= -20.5 && z <= -16.5 && x > 15.8 && x <= 17.4) {
      const t = THREE.MathUtils.clamp((17.4 - x) / 1.6, 0, 1);
      return .14 + (BASE_HUB_BOUNDS.floorY - .14) * t;
    }
    if (x >= 17.4 && x <= 23.6 && z >= -23.4 && z <= -13.2) {
      return .14;
    }
    if (x >= 10.2 && x <= 22.8 && z >= -36.1 && z <= -31.5) {
      return .26;
    }
    return garden.floorElevation(x, z);
  }

  function triggerTeaSteam() {
    steamBurst = 3.5;
  }

  // 随经营进展渐进显现的院落成果：东翼交割院麻袋垛（使用已有麻袋 GLB 模型）与西翼百工备件架
  const sackMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#cbb179', roughness: .88, envMapIntensity: .4 }), light, { rootAo: true, aoHub: true, aoMin: .64, aoRange: .28 });
  const sackTieMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#8a5c38', roughness: .85, envMapIntensity: .4 }), light, { rootAo: true, aoHub: true, aoMin: .64, aoRange: .28 });
  const harvestSackNodes = [];
  // [x, layer, z, ry, scaleMul, tiltX, tiltZ] — 全部竖放且严格金字塔自下而上顺序，逐袋递增无悬空
  const sackSlots = [
    [19.75, 0, -14.72, .24, 1.02, .03, -.03],
    [20.32, 0, -14.66, -.31, .98, -.02, .04],
    [20.04, 0, -15.08, .42, 1.0, .02, .03],
    [20.04, 1, -14.82, -.18, .96, -.03, -.02],
    [20.88, 0, -14.70, .18, 1.0, -.02, .03],
    [20.62, 0, -15.12, -.45, .98, .03, -.02],
    [20.60, 1, -14.84, .32, .96, -.02, .04],
    [20.32, 2, -14.83, -.12, .95, .03, -.03],
    [19.82, 0, -16.82, -.28, 1.01, .02, .03],
    [20.38, 0, -16.88, .36, .98, -.03, -.02],
    [20.10, 0, -16.42, -.16, 1.0, .03, .02],
    [20.10, 1, -16.70, .27, .96, -.02, .03],
    [20.94, 0, -16.80, .22, 1.0, -.03, .02],
    [20.66, 0, -16.38, -.39, .99, .02, -.03],
    [20.66, 1, -16.66, .14, .96, -.03, .02],
    [20.38, 2, -16.68, -.21, .95, .02, -.03],
  ];
  let sacksBound = false;
  function bindTemplates(templates = {}) {
    garden.bindTemplates?.(templates);
    if (sacksBound) return;
    sacksBound = true;

    const placeGroundedGlb = (parentGroup, tpl, { x, y = 0, z, maxW, maxH, maxD = maxW, yaw = 0 }) => {
      if (!tpl) return false;
      const clone = tpl.clone(true);
      clone.position.set(0, 0, 0);
      clone.rotation.set(0, 0, 0);
      clone.scale.setScalar(1);
      clone.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(clone);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const s = Math.min(maxW / Math.max(.1, size.x), maxH / Math.max(.1, size.y), maxD / Math.max(.1, size.z));
      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.rotation.y = yaw;
      clone.scale.setScalar(s);
      clone.position.set(-center.x * s, -box.min.y * s, -center.z * s);
      clone.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      holder.add(clone);
      parentGroup.add(holder);
      return true;
    };

    // 0) 用 Polyfork 建筑精模替换农院设施（活水灵渠石桥）
    if (templates['arched-stone-bridge-9474cf']) {
      aqueductGroup.children.forEach(ch => { ch.visible = false; });
      placeGroundedGlb(aqueductGroup, templates['arched-stone-bridge-9474cf'], { x: 25.2, y: -.12, z: 10.5, maxW: 5.6, maxH: 2.4, maxD: 3.2, yaw: 0 });
      placeGroundedGlb(aqueductGroup, templates['arched-stone-bridge-9474cf'], { x: 10.3, y: -.08, z: 2.2, maxW: 3.6, maxH: 1.55, maxD: 2.2, yaw: Math.PI / 2 });
    }

    // 1) 用真实开源木桶 + 发酵陶缸替换东翼发酵罐
    const barrelTemplate = templates['wooden-barrel-6afab0'] || null;
    const jarTemplate = templates['clay-wine-jar-8eea26'] || null;
    if (barrelTemplate) {
      proceduralVatGroup.visible = false;
      const bProbe = barrelTemplate.clone(true);
      bProbe.updateMatrixWorld(true);
      const bBox = new THREE.Box3().setFromObject(bProbe);
      const mainVat = new THREE.Group();
      const bClone = barrelTemplate.clone(true);
      bClone.position.set(0, -bBox.min.y, 0);
      bClone.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      mainVat.add(bClone);
      mainVat.scale.setScalar(1.58);
      mainVat.position.set(0, .44, 0);
      mainVat.rotation.y = .35;
      bioGroup.add(mainVat);
      if (jarTemplate) {
        const jProbe = jarTemplate.clone(true);
        jProbe.updateMatrixWorld(true);
        const jBox = new THREE.Box3().setFromObject(jProbe);
        for (const [jx, jz, js, jry] of [[-1.02, .52, .96, .4], [.98, .56, .82, -1.1]]) {
          const jHolder = new THREE.Group();
          const jClone = jarTemplate.clone(true);
          jClone.position.set(0, -jBox.min.y, 0);
          jClone.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
          jHolder.add(jClone);
          jHolder.scale.setScalar(js);
          jHolder.position.set(jx, 0, jz);
          jHolder.rotation.y = jry;
          bioGroup.add(jHolder);
        }
      }
    }

    // 2) 东翼交割台竖放麻袋金字塔（严格下层承托，逐袋递增，零悬空）
    const sackTemplate = templates['hemp-grain-sack-f91edc'] || templates.grainSack || null;
    if (sackTemplate) {
      const standProbe = sackTemplate.clone(true);
      standProbe.updateMatrixWorld(true);
      const standBox = new THREE.Box3().setFromObject(standProbe);
      const baseScale = .68;
      const standH = (standBox.max.y - standBox.min.y) * baseScale;
      const stepY = standH * .72;
      const floorY = .14;

      for (const [sx, layer, sz, ry, scMul, tiltX, tiltZ] of sackSlots) {
        const holder = new THREE.Group();
        const clone = sackTemplate.clone(true);
        clone.position.set(0, -standBox.min.y, 0);
        clone.traverse(child => {
          if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
        });
        holder.add(clone);
        const targetSy = baseScale * scMul;
        holder.scale.set(targetSy, .001, targetSy);
        holder.visible = false;
        holder.position.set(sx, floorY + layer * stepY, sz);
        holder.rotation.set(tiltX, ry, tiltZ);
        group.add(holder);
        harvestSackNodes.push({ obj: holder, targetSy });
      }
      return;
    }
    for (const [sx, layer, sz, ry] of sackSlots) {
      const sack = new THREE.Mesh(new THREE.CylinderGeometry(.20, .24, .68, 9), sackMat);
      sack.position.set(sx, .14 + .34 + layer * .50, sz); sack.rotation.y = ry; sack.castShadow = true; sack.receiveShadow = true;
      sack.scale.set(1, .001, 1);
      sack.visible = false;
      group.add(sack);
      harvestSackNodes.push({ obj: sack, targetSy: 1 });
    }
  }
  const workshopPartsTiers = [];
  const partCoords = [
    [-2.4, .58, -21.0], [-0.7, .58, -21.0], [-0.2, .58, -19.8],
  ];
  for (let i = 0; i < partCoords.length; i++) {
    const [px, py, pz] = partCoords[i];
    const pg = new THREE.Group(); pg.visible = false;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(.42, .34, .34), timberWarm);
    crate.position.set(px, py - .28, pz); crate.castShadow = true;
    const ingot = new THREE.Mesh(new THREE.BoxGeometry(.26, .10, .18), i === 2 ? goldTrim : copperMat);
    ingot.position.set(px, py - .06, pz);
    pg.add(crate, ingot);
    group.add(pg); workshopPartsTiers.push(pg);
  }

  let hubSacksInitialized = false;
  let lastDeliv = 0;
  let pendingHubGrain = 0;
  let shownHubSacks = 0;

  function update(dt, time, droneStates = [], weather = 'sun', estate = null, data = null) {
    garden.update(data?.garden, time);
    const nightAmt = light.fhNight?.value ?? 0;
    const nightGlow = THREE.MathUtils.clamp(nightAmt * 1.15 + (.52 - light.fhSun.value.y) * 1.4, 0, 1);
    warmLantern.emissiveIntensity = .15 + nightGlow * 3.0;
    windowPaper.emissiveIntensity = .26 + nightGlow * 1.25;
    redSilk.emissiveIntensity = .28 + nightGlow * 1.1;
    hubPointLight.intensity = nightGlow * 8.5;
    yardPlaster.emissiveIntensity = .13 * (1 - nightGlow);

    if (estate) {
      aqueductGroup.visible = Boolean(estate.aqueduct);
    }
    if (data) {
      const deliv = Number(data.stats?.delivered) || 0;
      if (!hubSacksInitialized) {
        hubSacksInitialized = true;
        lastDeliv = deliv;
        shownHubSacks = Math.min(sackSlots.length, Math.floor(deliv / 40));
      } else if (deliv > lastDeliv) {
        pendingHubGrain += deliv - lastDeliv;
        lastDeliv = deliv;
        if (pendingHubGrain >= 24) {
          const addNow = Math.min(2, Math.floor(pendingHubGrain / 24));
          shownHubSacks = Math.min(sackSlots.length, shownHubSacks + addNow);
          pendingHubGrain = addNow >= 2 ? 0 : pendingHubGrain - addNow * 24;
        }
      } else if (deliv < lastDeliv) {
        lastDeliv = deliv;
        pendingHubGrain = 0;
        shownHubSacks = Math.min(sackSlots.length, Math.floor(deliv / 40));
      }
      for (let i = 0; i < harvestSackNodes.length; i++) {
        const item = harvestSackNodes[i];
        const targetSy = i < shownHubSacks ? item.targetSy : .001;
        item.obj.scale.y = dt > 0 ? THREE.MathUtils.damp(item.obj.scale.y, targetSy, 4.5, dt) : targetSy;
        item.obj.visible = item.obj.scale.y > .015;
      }
      const eqTotal = Object.values(data.equipment || {}).reduce((a, b) => a + b, 0);
      const eqThresholds = [1, 4, 8];
      workshopPartsTiers.forEach((pg, i) => { pg.visible = eqTotal >= eqThresholds[i]; });
    }

    steleHalo.rotation.y = time * .45;
    steleHalo.position.y = 1.32 + Math.sin(time * 1.4) * .02;
    const bubbleBaseY = proceduralVatGroup.visible ? 2.15 : 1.72;
    const bubbleSpanY = proceduralVatGroup.visible ? .92 : .88;
    for (let i = 0; i < bubbleCount; i++) {
      const b = bubbleInfo[i];
      b.phase = (b.phase + dt * .48) % 1;
      const ang = b.a + time * .9;
      bubblePos[i * 3] = Math.cos(ang) * b.r;
      bubblePos[i * 3 + 1] = bubbleBaseY + b.phase * bubbleSpanY;
      bubblePos[i * 3 + 2] = Math.sin(ang) * b.r;
    }
    bubbleGeo.attributes.position.needsUpdate = true;

    const cloudAmt = light.fhCloud?.value ?? 0;
    const rainAmt = light.fhRain?.value ?? (weather === 'rain' ? 1 : 0);
    const targetRay = light.fhDetail.value > .5
      ? .16 * THREE.MathUtils.smoothstep(light.fhSun.value.y, .12, .58) * (1 - THREE.MathUtils.clamp(nightAmt * 2.1, 0, 1)) * (1 - rainAmt) * (1 - cloudAmt * .72)
      : 0;
    rayMat.uniforms.uOpacity.value = THREE.MathUtils.damp(rayMat.uniforms.uOpacity.value, targetRay, 3.2, dt);
    rayMat.uniforms.uTime.value = time;
    const sunAzimuth = Math.atan2(light.fhSun.value.x, light.fhSun.value.z);
    for (const r of rays) {
      r.visible = rayMat.uniforms.uOpacity.value > .004;
      if (r.visible) {
        r.rotation.set(.22, sunAzimuth, -.36);
      }
    }

    steamBurst = Math.max(0, steamBurst - dt);
    const steamRate = steamBurst > 0 ? .68 : .32;
    steam.material.opacity = steamBurst > 0 ? .52 : .32;
    for (let i = 0; i < steamCount; i++) {
      const s = steamInfo[i];
      s.phase = (s.phase + dt * steamRate) % 1;
      const a = s.phase * 6.283 + i;
      steamPos[i * 3] = -12.5 + Math.sin(a) * (.04 + s.phase * .28);
      steamPos[i * 3 + 1] = .96 + s.phase * (steamBurst > 0 ? 2.2 : 1.55);
      steamPos[i * 3 + 2] = 18.5 + Math.cos(a) * (.04 + s.phase * .22);
    }
    steamGeo.attributes.position.needsUpdate = true;

    for (const pl of padLights) {
      pl.ringMat.uniforms.uTime.value = time;
      const st = droneStates.find(d => d.id === pl.id);
      if (!st || !st.active) {
        pl.ringMat.uniforms.uColor.value.set('#b89b66');
        pl.ringMat.uniforms.uOpacity.value = .22;
        pl.beaconMat.color.set('#d49e5e');
      } else if (st.mode === 'charging') {
        pl.ringMat.uniforms.uColor.value.set('#ecc066');
        pl.ringMat.uniforms.uOpacity.value = .52 + Math.sin(time * 3.2) * .18;
        pl.beaconMat.color.set('#f5c96e');
      } else {
        pl.ringMat.uniforms.uColor.value.set('#75d4b6');
        pl.ringMat.uniforms.uOpacity.value = .68;
        pl.beaconMat.color.set('#84dec2');
      }
    }
  }

  return { group, floorElevation, triggerTeaSteam, update, garden, bindTemplates };
}
