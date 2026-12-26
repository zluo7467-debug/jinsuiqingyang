import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { patchHeightFog } from './field-shaders.js';
import { GARDEN_SITES, isGardenReserved } from './map.js';

export { GARDEN_SITES, isGardenReserved };

const COLORS = {
  stone: '#9b9e8a', stoneLight: '#c6c5ae', stoneDark: '#6c7869', moss: '#6e8150',
  bamboo: '#a5945e', bambooDark: '#647951', joint: '#c1b680', wood: '#755a3b',
  plaster: '#e0ddca', tile: '#52625c', earth: '#7c7053', straw: '#c9af65',
  grain: '#d9b44f', foliage: '#688854', foliageLight: '#8eaa65', foliageDark: '#416d50',
  flower: '#eee7cd', pink: '#dca6a2', yellow: '#e2c675', blue: '#9aafbc',
  jade: '#8eb7a3', water: '#739b94', bronze: '#8b7149', ink: '#3b514a',
};

function createGardenMaterials(light = null) {
  const common = { vertexColors: true, color: '#ffffff', metalness: 0, envMapIntensity: .48 };
  const materials = {
    rough: new THREE.MeshStandardMaterial({ ...common, roughness: .88 }),
    leaf: new THREE.MeshStandardMaterial({ ...common, roughness: .94, side: THREE.DoubleSide }),
    ceramic: new THREE.MeshStandardMaterial({ ...common, roughness: .32, envMapIntensity: .72 }),
    water: new THREE.MeshStandardMaterial({ ...common, roughness: .28, metalness: .05, side: THREE.DoubleSide, envMapIntensity: .8 }),
    glow: new THREE.MeshStandardMaterial({ ...common, roughness: .6, emissive: '#ffc36e', emissiveIntensity: .12 }),
  };
  for (const [id, material] of Object.entries(materials)) {
    material.name = `Garden shared ${id}`;
    if (light) patchHeightFog(material, light, { rootAo: id !== 'water' && id !== 'glow', localAo: true, aoMin: .74, aoRange: .32 });
  }
  const time = light?.fhTime || { value: 0 };
  const water = materials.water;
  const previousCompile = water.onBeforeCompile;
  const previousKey = water.customProgramCacheKey;
  water.customProgramCacheKey = () => `${previousKey.call(water)}-garden-flow-1`;
  water.onBeforeCompile = (shader, renderer) => {
    previousCompile.call(water, shader, renderer);
    shader.uniforms.gardenTime = time;
    shader.vertexShader = 'varying vec3 gardenFlowP;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngardenFlowP = position;');
    shader.fragmentShader = 'varying vec3 gardenFlowP;\nuniform float gardenTime;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float gardenWave = sin(gardenFlowP.y * 32.0 + gardenFlowP.x * 12.0 + gardenFlowP.z * 7.0 + gardenTime * 2.3);
      diffuseColor.rgb *= 0.96 + gardenWave * 0.055;`);
  };
  materials.time = time;
  return materials;
}

function createBuilder(materials) {
  const batches = new Map();
  const collisions = [];
  const lanterns = [];
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const origin = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const colorCache = new Map();
  const getColor = color => {
    if (!colorCache.has(color)) colorCache.set(color, new THREE.Color(color));
    return colorCache.get(color);
  };
  function add(geometry, color, position = [0, 0, 0], size = [1, 1, 1], rotation = [0, 0, 0], category = 'rough', detail = false, shadow = true) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    if (!g.attributes.normal) g.computeVertexNormals();
    euler.set(...rotation);
    quaternion.setFromEuler(euler);
    origin.set(...position);
    scale.set(...size);
    matrix.compose(origin, quaternion, scale);
    g.applyMatrix4(matrix);
    const c = getColor(color);
    const data = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) { data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(data, 3));
    const key = `${category}:${detail ? 1 : 0}:${shadow ? 1 : 0}`;
    if (!batches.has(key)) batches.set(key, { category, detail, shadow, parts: [] });
    batches.get(key).parts.push(g);
  }
  function box(color, x, y, z, sx, sy, sz, ry = 0, detail = false, shadow = true, category = 'rough') {
    add(new THREE.BoxGeometry(1, 1, 1), color, [x, y, z], [sx, sy, sz], [0, ry, 0], category, detail, shadow);
  }
  function oval(color, x, y, z, sx, sy, sz, detail = false, category = 'rough', smooth = false) {
    const geometry = smooth ? new THREE.SphereGeometry(1, 10, 6) : new THREE.IcosahedronGeometry(1, detail || category === 'leaf' ? 0 : 1);
    if (!smooth && category === 'rough' && [COLORS.stone, COLORS.stoneLight, COLORS.stoneDark].includes(color)) geometry.computeVertexNormals();
    add(geometry, color, [x, y, z], [sx, sy, sz], [0, x * 2.4 + z, 0], category, detail, !detail && category === 'rough');
  }
  function cyl(color, x, y, z, rt, rb, h, segments = 10, category = 'rough', detail = false, shadow = true) {
    add(new THREE.CylinderGeometry(rt, rb, h, segments), color, [x, y, z], [1, 1, 1], [0, 0, 0], category, detail, shadow);
  }
  function rod(color, a, b, radius = .045, detail = false, category = 'rough') {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (length < .0001) return;
    const q = new THREE.Quaternion().setFromUnitVectors(up, direction.divideScalar(length));
    const r = new THREE.Euler().setFromQuaternion(q);
    const center = start.add(end).multiplyScalar(.5);
    add(new THREE.CylinderGeometry(radius * .9, radius, length, 7), color, center.toArray(), [1, 1, 1], [r.x, r.y, r.z], category, detail, !detail);
  }
  function torus(color, x, y, z, radius, tube, rx = 0, detail = false, category = 'rough') {
    add(new THREE.TorusGeometry(radius, tube, 6, 32), color, [x, y, z], [1, 1, 1], [rx, 0, 0], category, detail, !detail);
  }
  function leaf(color, x, y, z, length, width, yaw, tilt = .1, detail = false) {
    const p = new Float32Array([0, 0, 0, -.5 * width, .05 * length, .48 * length, 0, .12 * length, length, .5 * width, .05 * length, .48 * length]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    geometry.rotateX(tilt);
    geometry.rotateY(yaw);
    add(geometry, color, [x, y, z], [1, 1, 1], [0, 0, 0], 'leaf', detail, false);
  }
  function herb(x, z, height = .35, tone = COLORS.foliage, detail = false, y = .02) {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.399;
      leaf(i % 3 ? tone : COLORS.foliageLight, x, y, z, height * (1 + .18 * Math.sin(i * 3.1)), height * .22, a, -.6 - (i % 3) * .16, detail);
    }
  }
  function blossom(x, y, z, size = .10, color = COLORS.flower, detail = true) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      oval(color, x + Math.cos(a) * size * .55, y, z + Math.sin(a) * size * .55, size * .56, size * .22, size * .56, detail, 'leaf');
    }
    oval(COLORS.yellow, x, y + size * .19, z, size * .24, size * .2, size * .24, detail, 'leaf');
  }
  function flowerPlant(x, z, height, tone, detail = false) {
    rod(COLORS.foliageDark, [x, .03, z], [x + .05, height, z], .012, detail, 'leaf');
    leaf(COLORS.foliage, x, height * .38, z, height * .42, height * .14, x * 2 + z, -.32, detail);
    leaf(COLORS.foliageLight, x, height * .63, z, height * .3, height * .11, x * 2 + z + 2.5, -.4, detail);
    blossom(x + .05, height, z, .08 + height * .05, tone, detail);
  }
  function bamboo(x, z, height = 2.5, spread = .75) {
    for (let stalk = 0; stalk < 3; stalk++) {
      const bx = x + (stalk - 1) * .13, bz = z + (stalk % 2) * .16;
      const h = height * (1 - stalk * .13), lean = (stalk - 1) * .18;
      rod(stalk === 1 ? COLORS.bambooDark : '#859566', [bx, .03, bz], [bx + lean, h, bz + .07], .045, false);
      for (let n = 1; n < 6; n++) {
        const y = h * n / 6, nx = bx + lean * n / 6;
        cyl(COLORS.joint, nx, y, bz + .07 * n / 6, .05, .05, .025, 7, 'rough', true, false);
        if (n < 3) continue;
        const side = (n + stalk) % 2 ? 1 : -1;
        const tip = [nx + side * spread * .65, y + .17, bz + .15];
        rod(COLORS.bambooDark, [nx, y, bz], tip, .014, false, 'leaf');
        for (let k = 0; k < 6; k++) {
          const t = (k + 1) / 7;
          const lx = nx + (tip[0] - nx) * t;
          leaf(k % 2 ? COLORS.foliage : COLORS.foliageDark, lx, y + .17 * t, bz + .15 * t, .32 + .08 * (k % 2), .095, side * 1.1 + (k % 2 ? .7 : -.7), .12, k % 2 === 0);
        }
      }
    }
  }
  function planter(x, z, radius = .24, height = .32, color = COLORS.earth) {
    cyl(color, x, height * .5, z, radius, radius * .68, height, 10, 'rough');
    cyl(COLORS.earth, x, height + .002, z, radius * .84, radius * .84, .018, 10, 'rough', false, false);
    torus(COLORS.straw, x, height * .92, z, radius, .023, Math.PI / 2, true);
    herb(x, z, radius * 1.7, COLORS.foliage, false, height);
  }
  function lantern(x, z, height = 1.1, hanging = false, y = 0) {
    const headY = hanging ? y : height;
    lanterns.push({ x, y: headY, z, hanging });
    if (!hanging) {
      cyl(COLORS.stoneDark, x, .09, z, .2, .24, .18, 8);
      rod(COLORS.wood, [x, .13, z], [x, headY - .16, z], .045);
    } else rod(COLORS.bronze, [x, headY + .18, z], [x, headY + .48, z], .018, true);
    cyl('#fff0c8', x, headY, z, .135, .125, .32, 8, 'glow', false, false);
    cyl(COLORS.wood, x, headY - .18, z, .16, .16, .055, 8);
    add(new THREE.ConeGeometry(.21, .15, 4), COLORS.tile, [x, headY + .22, z], [1, 1, 1], [0, Math.PI / 4, 0]);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      rod(COLORS.wood, [x + Math.cos(a) * .125, headY - .15, z + Math.sin(a) * .125], [x + Math.cos(a) * .125, headY + .15, z + Math.sin(a) * .125], .012, true);
    }
  }
  function basket(x, z, radius = .36, height = .45, fill = true) {
    cyl(COLORS.bamboo, x, height * .5, z, radius, radius * .82, height, 12);
    cyl(COLORS.earth, x, height + .004, z, radius * .85, radius * .85, .015, 12, 'rough', false, false);
    for (let i = 0; i < 4; i++) torus(COLORS.wood, x, .06 + i * height * .27, z, radius * (.84 + .16 * i / 3), .012, Math.PI / 2, true);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * .2;
      rod(COLORS.joint, [x + Math.cos(a) * radius * .83, .025, z + Math.sin(a) * radius * .83], [x + Math.cos(a) * radius, height, z + Math.sin(a) * radius], .01, true);
    }
    if (fill) oval(COLORS.grain, x, height + .01, z, radius * .82, .08, radius * .82, false);
  }
  function collision(x, z, r) { collisions.push({ x, z, r }); }
  function finish(group) {
    for (const [key, batch] of batches) {
      const geometry = mergeGeometries(batch.parts, false);
      batch.parts.forEach(g => g.dispose());
      if (!geometry) throw new Error(`Garden geometry merge failed: ${key}`);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, materials[batch.category]);
      mesh.name = `Garden ${key}`;
      mesh.castShadow = batch.shadow;
      mesh.receiveShadow = batch.category !== 'glow';
      mesh.userData.gardenDetail = batch.detail;
      group.add(mesh);
    }
    group.userData.collisionShapes = collisions;
    group.userData.lanterns = lanterns;
  }
  return { add, box, oval, cyl, rod, torus, leaf, herb, blossom, flowerPlant, bamboo, planter, lantern, basket, collision, finish };
}

function buildMoonGate(b, level) {
  for (const x of [-1.7, 1.7]) b.oval(COLORS.stone, x, .045, 0, .28, .07, .28, false);
  b.herb(1.72, .35, .3);
  if (!level) return;
  b.torus(COLORS.bambooDark, 0, 1.3, -.09, 1.25, .075);
  b.torus(COLORS.bamboo, 0, 1.3, .09, 1.25, .075);
  for (const x of [-1.58, 1.58]) {
    b.cyl(COLORS.stoneLight, x, .11, 0, .24, .27, .22, 8);
    b.rod(COLORS.bamboo, [x, .18, 0], [x, 2.02, 0], .07);
    for (const y of [.55, 1.3, 1.88]) b.rod(COLORS.joint, [x - .31, y, 0], [x + .31, y, 0], .04);
    b.collision(x, 0, .32);
  }
  b.box(COLORS.stoneLight, 0, .028, 0, 2.15, .055, .6, 0, false, false);
  if (level >= 2) {
    const shape = new THREE.Shape();
    shape.moveTo(-1.42, .04); shape.lineTo(1.42, .04); shape.lineTo(1.42, 2.78); shape.lineTo(-1.42, 2.78); shape.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 1.3, 1.18, 0, Math.PI * 2, true); shape.holes.push(hole);
    const wall = new THREE.ExtrudeGeometry(shape, { depth: .24, bevelEnabled: false, curveSegments: 32 });
    b.add(wall, COLORS.plaster, [0, 0, -.12]);
    for (const x of [-1.7, 1.7]) {
      const wing = new THREE.Shape();
      wing.moveTo(-.275, 0); wing.lineTo(.275, 0); wing.lineTo(.275, 1.88); wing.lineTo(-.275, 1.88); wing.closePath();
      const opening = new THREE.Path(); opening.absellipse(0, 1.18, .16, .30, 0, Math.PI * 2, true, 0); wing.holes.push(opening);
      b.add(new THREE.ExtrudeGeometry(wing, { depth: .27, bevelEnabled: false, curveSegments: 12 }), COLORS.plaster, [x, 0, -.135]);
      for (const dx of [-.07, .07]) b.rod(COLORS.tile, [x + dx, .92, .005], [x + dx, 1.44, .005], .013, true);
      for (const y of [1.06, 1.28]) b.rod(COLORS.tile, [x - .14, y, .005], [x + .14, y, .005], .013, true);
      b.box(COLORS.tile, x, 1.93, 0, .66, .09, .42);
      b.box(COLORS.stoneLight, x, .15, .03, .58, .3, .34);
    }
    b.box(COLORS.tile, 0, 2.81, 0, 2.95, .09, .43);
    b.box(COLORS.stoneDark, 0, 2.91, 0, 3.12, .055, .48);
    b.torus(COLORS.stoneLight, 0, 1.3, .145, 1.2, .055);
  }
  if (level >= 3) {
    b.bamboo(1.7, -.5, 3.15, .75);
    b.planter(-1.72, .5, .22, .3, COLORS.stoneDark);
    b.blossom(-1.74, .59, .53, .085, COLORS.flower);
    b.blossom(-1.61, .51, .46, .07, COLORS.yellow);
    // 保持院门简洁，不额外悬挂小灯
    for (let i = 0; i < 5; i++) b.oval(i % 2 ? COLORS.moss : COLORS.stone, 1.3 + i * .14, .035, .62, .13, .04, .1, true);
  }
}

function buildFlowerPath(b, level) {
  for (let i = 0; i < 3; i++) b.oval(COLORS.stoneLight, -.24 + i * .19, .025, 2.4 - i * .12, .16, .04, .12, false);
  b.herb(1.08, 2.2, .27);
  if (!level) return;
  for (let i = 0; i < 9; i++) {
    const z = -2.32 + i * .58, x = Math.sin(i * .9) * .17;
    b.oval(i % 2 ? COLORS.stone : COLORS.stoneLight, x, .035, z, .44, .05, .31, false);
  }
  for (const side of [-1, 1]) {
    const border = new THREE.Shape();
    for (let i = 0; i < 16; i++) {
      const j = i < 8 ? i : 15 - i;
      const z = -2.64 + j * .76;
      const x = side * (1 + .13 * Math.sin(j * 1.4)) + (i < 8 ? -.32 : .32);
      if (!i) border.moveTo(x, -z); else border.lineTo(x, -z);
    }
    border.closePath();
    const bed = new THREE.ShapeGeometry(border);
    bed.rotateX(-Math.PI / 2);
    b.add(bed, COLORS.earth, [0, .02, 0], [1, 1, 1], [0, 0, 0], 'rough', false, false);
    for (let i = 0; i < 7; i++) {
      const z = -2.4 + i * .76, x = side * (1 + .13 * Math.sin(i * 1.4));
      b.oval(COLORS.stone, x + side * .28, .045, z, .13, .075, .18, false);
      b.herb(x, z, .28 + (i % 3) * .05);
      if (i % 3 === 1 || level >= 2) b.flowerPlant(x + .03, z + .06, .32 + (i % 3) * .09, [COLORS.flower, COLORS.yellow, COLORS.pink][i % 3]);
      if (level >= 2) {
        for (let n = 0; n < 3; n++) b.flowerPlant(x + Math.cos(n * 2.3 + i) * .17, z + Math.sin(n * 2.3 + i) * .25, .22 + n * .07, i % 2 ? COLORS.flower : COLORS.blue, true);
      }
    }
  }
  if (level >= 2) {
    for (const [x, z] of [[-1.05, -2.5], [1.05, 2.5]]) {
      b.planter(x, z, .19, .25, COLORS.stoneDark);
      b.blossom(x, .53, z, .08, COLORS.flower);
      b.collision(x, z, .22);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const z = -2.2 + i * .55;
        b.rod(COLORS.bamboo, [side * 1.42, .04, z], [side * 1.42, .28, z], .018, true);
      }
      b.rod(COLORS.bamboo, [side * 1.42, .19, -2.2], [side * 1.42, .19, 2.2], .018, true);
    }
  }
  // Lv.3 不再堆叠路旁小路灯
}

function lotusLeaf(b, x, z, radius, y, angle, detail = false) {
  const geometry = new THREE.CircleGeometry(radius, 14, .12, Math.PI * 1.91);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const xx = p.getX(i), yy = p.getY(i);
    p.setZ(i, i ? Math.sin(Math.atan2(yy, xx) * 3 + angle) * .025 + Math.hypot(xx, yy) * .075 : -.045);
  }
  geometry.computeVertexNormals();
  geometry.rotateX(-Math.PI / 2 + .05 * Math.sin(angle));
  geometry.rotateY(angle);
  b.add(geometry, angle % 2 > 1 ? COLORS.foliage : COLORS.foliageDark, [x, y, z], [1, 1, .9], [0, 0, 0], 'leaf', detail, false);
  if (y > .14) b.rod(COLORS.foliageDark, [x, .03, z], [x, y - .02, z], .019, detail, 'leaf');
  for (let n = 0; n < 6; n++) {
    const a = n * Math.PI / 3 + angle;
    b.rod('#91a76a', [x, y - .027, z], [x + Math.cos(a) * radius * .8, y + .018, z + Math.sin(a) * radius * .8], .005, true, 'leaf');
  }
}

function lotusFlower(b, x, z, height, size = .26) {
  b.rod(COLORS.foliageDark, [x, .03, z], [x, height, z], .019, false, 'leaf');
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7 + ring * .35;
      b.leaf(ring ? COLORS.flower : '#d6aaa3', x, height, z, size * (ring ? .78 : 1), size * .53, angle, ring ? -.74 : -.29, false);
    }
  }
  b.cyl(COLORS.yellow, x, height + .07, z, size * .21, size * .17, .08, 8, 'leaf', false, false);
}

function buildLotusPond(b, level, preview) {
  if (preview) {
    b.oval(COLORS.earth, 0, -.09, 0, 3.4, .1, 2.8, false);
    b.add(new THREE.CylinderGeometry(1, 1, .018, 48), COLORS.water, [0, .011, 0], [3.2, 1, 2.6], [0, 0, 0], 'water', false, false);
  }
  lotusLeaf(b, -.5, .7, .23, .07, .8);
  lotusLeaf(b, -.25, 1.02, .18, .085, 2.8);
  if (!level) return;
  const count = level === 1 ? 7 : level === 2 ? 14 : 21;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399, radius = .65 + Math.sqrt(i / count) * 1.9;
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius * .8;
    lotusLeaf(b, x, z, .33 + (i % 4) * .055, i % 4 === 0 ? .45 + .08 * (i % 3) : .075 + (i % 3) * .012, angle, i > 13);
    if (level >= 2 && i % 4 === 1) lotusFlower(b, x + .22, z - .04, .58 + (i % 3) * .14, .27);
  }
  if (level >= 3) {
    for (const [x, z] of [[-2.6, 1.6], [.35, 2.38], [2.55, -1.7]]) {
      b.box(COLORS.wood, x, .064, z, .44, .06, .44, Math.PI / 4, false, false);
      b.cyl('#f2d4a0', x, .17, z, .10, .15, .18, 8, 'glow', false, false);
      for (let i = 0; i < 5; i++) b.leaf('#cdbb83', x, .09, z, .21, .13, i * Math.PI * .4, -.4, true);
    }
    lotusFlower(b, -.28, .05, .98, .32);
  }
}

function buildRockGarden(b, level) {
  b.oval(COLORS.stone, -.55, .06, .5, .34, .09, .25, false);
  b.herb(.46, .65, .26);
  if (!level) return;
  b.oval(COLORS.stoneDark, -.28, .14, -.12, 1.02, .22, .68, false);
  b.oval(COLORS.stone, .34, .77, -.34, .50, .89, .44, false);
  b.oval(COLORS.stoneLight, -.46, .48, -.12, .43, .56, .36, false);
  b.oval(COLORS.stoneDark, .64, .27, .03, .42, .30, .40, false);
  b.oval(COLORS.moss, -.52, .52, .12, .23, .05, .21, true, 'leaf');
  b.collision(.12, -.18, .8);
  if (level >= 2) {
    b.oval(COLORS.stoneLight, .12, 1.48, -.19, .47, .17, .39, false);
    b.oval(COLORS.stone, -.18, .76, .25, .52, .12, .43, false);
    b.torus(COLORS.stoneDark, .05, .11, .85, .62, .14, Math.PI / 2);
    b.cyl(COLORS.water, .05, .095, .85, .58, .58, .028, 24, 'water', false, false);
    b.add(new THREE.PlaneGeometry(.18, .61, 1, 5), '#b0d0bf', [.12, 1.13, .27], [1, 1, 1], [0, 0, 0], 'water', false, false);
    b.add(new THREE.PlaneGeometry(.28, .67, 1, 5), '#8cb8ab', [-.17, .44, .63], [1, 1, 1], [-.1, 0, -.12], 'water', false, false);
    for (let i = 0; i < 4; i++) b.oval(COLORS.stoneLight, -.52 + i * .35, .04, 1.45, .17, .07, .13, false);
    b.collision(.05, .85, .73);
  }
  if (level >= 3) {
    b.bamboo(-.77, -.68, 2.85, .65);
    for (const [x, z] of [[-.95, .24], [.95, -.55], [.87, .82]]) b.herb(x, z, .42, COLORS.foliageDark);
    for (let i = 0; i < 8; i++) b.oval(COLORS.moss, -.6 + (i % 4) * .3, .035, -.7 + Math.floor(i / 4) * 1.25, .16, .03, .12, true, 'leaf');
    // 保持石景留白，移除小石灯
  }
}

function buildHarvestCourt(b, level) {
  b.oval(COLORS.stoneLight, -2.2, .035, .12, .25, .055, .2, false);
  b.oval(COLORS.stone, 2.2, .035, -.32, .2, .055, .2, false);
  b.herb(2.35, -.48, .23);
  if (!level) return;
  for (const x of [-.85, .85]) {
    b.add(new THREE.CylinderGeometry(1, 1, .035, 24), COLORS.bamboo, [x, .035, .12], [.78, 1, .58], [0, 0, 0], 'rough', false, false);
    b.oval(COLORS.grain, x, .067, .12, .64, .05, .46, false);
    for (let n = 0; n < 9; n++) b.rod(COLORS.joint, [x - .64, .059, -.3 + n * .1], [x + .64, .059, -.3 + n * .1], .009, true);
    for (let n = 0; n < 30; n++) {
      const a = n * 2.399, r = Math.sqrt((n + .5) / 30);
      b.oval(n % 3 ? COLORS.grain : COLORS.straw, x + Math.cos(a) * .6 * r, .108, .12 + Math.sin(a) * .43 * r, .025, .013, .019, true);
    }
  }
  b.basket(-2.1, -.08, .34, .46); b.collision(-2.1, -.08, .38);
  b.basket(2.12, .05, .28, .34); b.collision(2.12, .05, .32);
  if (level >= 2) {
    for (const x of [-2.3, 2.3]) {
      b.rod(COLORS.bamboo, [x, .02, -.68], [x, 1.9, -.68], .065);
      b.rod(COLORS.bamboo, [x, .02, -.1], [x, 1.35, -.68], .04);
      b.collision(x, -.58, .2);
    }
    b.rod(COLORS.bamboo, [-2.5, 1.78, -.68], [2.5, 1.78, -.68], .065);
    for (let n = 0; n < 5; n++) {
      const x = -1.75 + n * .86;
      for (let j = 0; j < 8; j++) {
        const dx = (j - 3.5) * .035;
        b.rod(COLORS.straw, [x, 1.73, -.68], [x + dx * 1.6, .92 - Math.abs(dx), -.64 + (j % 3) * .025], .012, false);
        b.oval(j % 2 ? COLORS.grain : COLORS.straw, x + dx * 1.6, .98, -.63 + (j % 3) * .025, .045, .18, .035, false);
      }
      b.box(COLORS.wood, x, 1.57, -.66, .13, .065, .09, 0, true);
    }
  }
  if (level >= 3) {
    b.basket(2.68, -.18, .22, .56);
    b.collision(2.68, -.18, .25);
    b.box(COLORS.wood, -2.55, .6, -.44, .1, 1.2, .1, -.12);
    b.rod(COLORS.bamboo, [-2.57, .18, -.39], [-2.35, 1.55, -.49], .026, true);
    b.rod(COLORS.wood, [-2.75, 1.56, -.49], [-1.97, 1.56, -.49], .025, true);
    for (let i = 0; i < 6; i++) b.rod(COLORS.wood, [-2.75 + i * .15, 1.56, -.49], [-2.75 + i * .15, 1.34, -.46], .013, true);
    // 移除晒厂挂灯
    b.planter(-2.75, .3, .18, .24, COLORS.stoneDark);
    b.box(COLORS.ink, 0, 1.93, -.68, .58, .24, .055);
    for (let i = 0; i < 3; i++) b.rod(COLORS.straw, [-.18 + i * .18, 1.86, -.642], [-.13 + i * .18, 2, -.642], .014, true);
  }
}

function buildTeaPavilion(b, level) {
  for (const x of [-1.3, 1.3]) b.oval(COLORS.stone, x, .035, -.9, .26, .055, .21, false);
  b.herb(1.48, .8, .32);
  if (!level) return;
  b.box(COLORS.stoneLight, 0, .023, 0, 3.5, .045, 2.6, 0, false, false);
  b.box(COLORS.bamboo, 0, .052, -.72, 1.8, .025, .7, 0, false, false);
  for (let i = 0; i < 12; i++) b.rod(COLORS.joint, [-.86, .069, -.99 + i * .05], [.86, .069, -.99 + i * .05], .008, true);
  b.oval(COLORS.stoneDark, -.5, .3, .1, .18, .29, .23, false);
  b.oval(COLORS.stoneDark, .5, .3, .1, .18, .29, .23, false);
  b.oval(COLORS.stone, 0, .63, .1, .91, .1, .49, false);
  b.collision(0, .1, .7);
  for (const x of [-1.3, 1.3]) {
    b.cyl(COLORS.stoneDark, x, .19, .05, .22, .26, .34, 7);
    b.cyl(COLORS.stoneLight, x, .38, .05, .3, .28, .07, 9);
    b.collision(x, .05, .32);
  }
  b.oval(COLORS.jade, -.2, .8, .1, .14, .12, .12, false, 'ceramic', true);
  b.cyl(COLORS.jade, -.2, .91, .1, .07, .09, .035, 10, 'ceramic');
  b.rod(COLORS.jade, [-.09, .82, .1], [.04, .87, .1], .035, false, 'ceramic');
  b.torus(COLORS.jade, -.33, .8, .1, .09, .019, 0, false, 'ceramic');
  for (const x of [.2, .45]) b.cyl(COLORS.jade, x, .77, .08, .06, .04, .09, 10, 'ceramic');
  if (level >= 2) {
    for (const x of [-1.6, 1.6]) for (const z of [-1.18, 1.18]) {
      b.cyl(COLORS.stoneDark, x, .12, z, .17, .2, .24, 8);
      b.rod(COLORS.bambooDark, [x, .2, z], [x, 2.7, z], .075);
      for (const y of [.6, 1.3, 2, 2.5]) b.cyl(COLORS.joint, x, y, z, .08, .08, .035, 8, 'rough', true, false);
      b.collision(x, z, .22);
    }
    for (const z of [-1.18, 1.18]) b.rod(COLORS.bamboo, [-1.95, 2.68, z], [1.95, 2.68, z], .075);
    for (const x of [-1.6, 1.6]) b.rod(COLORS.bamboo, [x, 2.73, -1.45], [x, 2.73, 1.45], .065);
    for (let i = 0; i < 12; i++) b.rod(COLORS.bamboo, [-1.83 + i * .33, 2.79, -1.5], [-1.83 + i * .33, 2.79, 1.5], .03);
    for (let i = 0; i < 10; i++) {
      const x = -1.8 + i * .36;
      b.leaf(i % 2 ? COLORS.foliage : COLORS.foliageDark, x, 2.81, 1.16 + .15 * Math.sin(i), .56, .3, i * 1.7, .15);
      b.leaf(COLORS.foliage, x, 2.77, -1.04, .42, .23, i * 2, .12, true);
    }
    for (const x of [-1.55, 1.55]) {
      b.rod(COLORS.bamboo, [x, .75, .5], [x, .75, 1.18], .035);
      for (let i = 0; i < 6; i++) b.rod(COLORS.bamboo, [x, .12, .5 + i * .13], [x, .75, .5 + i * .13], .024, true);
    }
    b.bamboo(1.76, .75, 3.05, .52);
    b.planter(-1.65, .92, .26, .39, COLORS.stoneDark);
    b.rod(COLORS.wood, [-1.65, .39, .92], [-1.58, 1.02, .92], .034);
    b.rod(COLORS.wood, [-1.58, 1.02, .92], [-1.76, 1.55, .92], .023);
    for (let i = 0; i < 4; i++) {
      const x = -1.58 + (i % 2 ? -.42 : .35), y = 1.03 + i * .12, z = .92 + (i % 2 ? .12 : -.15);
      b.rod(COLORS.wood, [-1.65, y - .07, .92], [x, y + .14, z], .013);
      for (let n = 0; n < 4; n++) b.leaf(COLORS.foliageDark, x + (n - 1.5) * .07, y + .12, z, .21, .11, n * 2.2, -.2, n % 2 === 0);
      b.oval('#9da565', x, y + .02, z, .055, .06, .055, true, 'leaf');
    }
  }
  if (level >= 3) {
    for (let i = 0; i < 16; i++) {
      const x = -1.75 + (i % 8) * .48, z = i < 8 ? 1.08 : -1.14;
      b.blossom(x, 2.83 + .035 * Math.sin(i), z, .11, i % 3 ? COLORS.flower : COLORS.blue, true);
      if (i % 3 === 0) {
        b.rod(COLORS.foliageDark, [x, 2.8, z], [x + .07, 2.33, z + .03], .013, true, 'leaf');
        for (let n = 0; n < 3; n++) b.leaf(COLORS.foliage, x + .04, 2.72 - n * .14, z, .19, .12, n * 2.3 + i, -.2, true);
      }
    }
    b.box('#d8cfb0', .31, .75, -.15, .39, .035, .22, .2, true);
    b.rod(COLORS.wood, [.14, .78, -.25], [.49, .78, -.18], .012, true);
    b.cyl(COLORS.earth, 1.07, .24, .82, .24, .28, .4, 10);
    b.cyl(COLORS.ink, 1.07, .5, .82, .18, .18, .2, 10, 'ceramic');
    b.torus(COLORS.ink, 1.07, .65, .82, .14, .019, 0, false, 'ceramic');
    b.collision(1.07, .82, .28);
  }
}

const GARDEN_GLB_SPECS = {
  moonGate: { templateId: 'camp-gate-2de13f', heights: [2.85, 3.15, 3.45], offset: [0, 0, 0], yaw: 0 },
  lotusPond: { templateId: 'chinese-zigzag-bridge-d8519e', heights: [1.55, 1.72, 1.88], offset: [0, 0.04, -0.35], yaw: 0.12 },
  harvestCourt: { templateId: 'market-stall-94937d', heights: [2.35, 2.55, 2.75], offset: [0, 0, -0.58], yaw: 0 },
  teaPavilion: { templateId: 'chinese-hexagonal-pavilion-09d04e', heights: [3.55, 3.85, 4.15], offset: [0, 0.03, 0], yaw: 0 },
};

function attachPolyforkLandmark(group, template, spec, level) {
  if (!template || !spec || level <= 0) return false;
  const clone = template.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (size.y <= 0.001) return false;
  const targetHeight = spec.heights[THREE.MathUtils.clamp(level - 1, 0, spec.heights.length - 1)];
  const scale = targetHeight / size.y;
  clone.scale.multiplyScalar(scale);
  clone.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -center.z * scale,
  );
  clone.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.userData.sharedAsset = true;
    }
  });
  const holder = new THREE.Group();
  holder.name = `Garden GLB ${spec.templateId}`;
  holder.position.set(...(spec.offset || [0, 0, 0]));
  holder.rotation.y = spec.yaw || 0;
  holder.add(clone);
  group.add(holder);
  return true;
}

function buildMoonGateAccents(b, level) {
  for (const x of [-1.7, 1.7]) b.oval(COLORS.stone, x, .045, 0, .28, .07, .28, false);
  b.herb(1.72, .35, .3);
  if (!level) return;
  b.box(COLORS.stoneLight, 0, .028, 0, 2.4, .055, .75, 0, false, false);
  for (const x of [-1.58, 1.58]) b.collision(x, 0, .36);
  if (level >= 2) {
    b.planter(-1.75, .52, .22, .3, COLORS.stoneDark);
    b.blossom(-1.76, .6, .54, .085, COLORS.flower);
  }
  if (level >= 3) {
    for (let i = 0; i < 5; i++) b.oval(i % 2 ? COLORS.moss : COLORS.stone, 1.3 + i * .14, .035, .62, .13, .04, .1, true);
  }
}

function buildHarvestCourtAccents(b, level) {
  b.oval(COLORS.stoneLight, -2.2, .035, .12, .25, .055, .2, false);
  b.oval(COLORS.stone, 2.2, .035, -.32, .2, .055, .2, false);
  b.herb(2.35, -.48, .23);
  if (!level) return;
  for (const x of [-.85, .85]) {
    b.add(new THREE.CylinderGeometry(1, 1, .035, 24), COLORS.bamboo, [x, .035, .55], [.74, 1, .52], [0, 0, 0], 'rough', false, false);
    b.oval(COLORS.grain, x, .067, .55, .60, .05, .42, false);
  }
  b.basket(-2.05, .15, .34, .46); b.collision(-2.05, .15, .38);
  b.basket(2.05, .18, .28, .34); b.collision(2.05, .18, .32);
  b.collision(-1.0, -.58, .72);
  b.collision(0, -.58, .78);
  b.collision(1.0, -.58, .72);
  if (level >= 3) {
    b.planter(-2.45, .38, .18, .24, COLORS.stoneDark);
  }
}

function buildTeaPavilionAccents(b, level) {
  for (const x of [-1.3, 1.3]) b.oval(COLORS.stone, x, .035, -.9, .26, .055, .21, false);
  b.herb(1.48, .8, .32);
  if (!level) return;
  b.box(COLORS.stoneLight, 0, .023, 0, 3.8, .045, 3.1, 0, false, false);
  b.oval(COLORS.stone, 0, .58, .05, .72, .09, .44, false);
  b.oval(COLORS.jade, -.18, .72, .05, .13, .11, .11, false, 'ceramic', true);
  for (const x of [.18, .4]) b.cyl(COLORS.jade, x, .7, .05, .055, .038, .085, 10, 'ceramic');
  b.collision(0, .05, .65);
  if (level >= 2) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.collision(Math.cos(a) * 1.95, Math.sin(a) * 1.95, .24);
    }
    b.planter(-1.88, .92, .25, .36, COLORS.stoneDark);
  }
  if (level >= 3) {
    b.cyl(COLORS.ink, 1.05, .42, .85, .18, .18, .22, 10, 'ceramic');
    b.collision(1.05, .85, .28);
  }
}

const builders = { moonGate: buildMoonGate, flowerPath: buildFlowerPath, lotusPond: buildLotusPond, rockGarden: buildRockGarden, harvestCourt: buildHarvestCourt, teaPavilion: buildTeaPavilion };
const glbAccentBuilders = { moonGate: buildMoonGateAccents, lotusPond: buildLotusPond, harvestCourt: buildHarvestCourtAccents, teaPavilion: buildTeaPavilionAccents };

export function buildGardenModel(id, level = 1, options = {}) {
  if (!builders[id]) throw new Error(`Unknown garden scenery: ${id}`);
  const safeLevel = THREE.MathUtils.clamp(Math.floor(Number(level) || 0), 0, 3);
  const materials = options.materials || createGardenMaterials(options.light || null);
  const group = new THREE.Group();
  group.name = `Garden ${id} level ${safeLevel}`;
  group.userData.gardenId = id;
  group.userData.gardenLevel = safeLevel;
  group.userData.preview = !!options.preview;
  const spec = GARDEN_GLB_SPECS[id];
  const tpl = spec && options.templates ? options.templates[spec.templateId] : null;
  const hasGlb = attachPolyforkLandmark(group, tpl, spec, safeLevel);
  const builder = createBuilder(materials);
  const activeBuilder = hasGlb && glbAccentBuilders[id] ? glbAccentBuilders[id] : builders[id];
  activeBuilder(builder, safeLevel, !!options.preview);
  builder.finish(group);
  const low = options.quality === 'low';
  group.traverse(object => { if (object.userData.gardenDetail) object.visible = !low; });
  if (options.preview) group.userData.collisionShapes = [];
  return group;
}

export function createGardenScenery(parent, light, colliders) {
  const group = new THREE.Group();
  group.name = 'Four seasons garden scenery';
  parent.add(group);
  const materials = createGardenMaterials(light);
  const models = new Map();
  const registered = new Map();
  const siteLanterns = new Map();
  let detail = (light?.fhDetail?.value ?? 1) > .5;
  let boundTemplates = null;

  // Shared warm radial light-pool & halo for courtyard garden lanterns
  let poolMat = null, haloMat = null, poolGeo = null, haloGeo = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 228, 162, 0.96)');
    g.addColorStop(0.35, 'rgba(255, 192, 98, 0.56)');
    g.addColorStop(0.7, 'rgba(255, 162, 68, 0.16)');
    g.addColorStop(1, 'rgba(255, 145, 50, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    poolMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    });
    haloMat = new THREE.MeshBasicMaterial({
      color: '#ffcf7a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    poolGeo = new THREE.PlaneGeometry(4.6, 4.6);
    poolGeo.rotateX(-Math.PI / 2);
    haloGeo = new THREE.SphereGeometry(0.29, 10, 8);
  }
  const gardenLights = Array.from({ length: 4 }, () => {
    const pl = new THREE.PointLight('#ffb960', 0, 7.2, 1.75);
    pl.visible = false;
    group.add(pl);
    return pl;
  });

  function rebuild(id, level) {
    const previous = models.get(id);
    if (previous) {
      group.remove(previous);
      previous.traverse(object => {
        if (object.isMesh && !object.userData.sharedGeo && !object.userData.sharedAsset) object.geometry.dispose();
      });
    }
    for (const collider of registered.get(id) || []) {
      const index = colliders.indexOf(collider);
      if (index >= 0) colliders.splice(index, 1);
    }
    const site = GARDEN_SITES[id];
    const model = buildGardenModel(id, level, { materials, quality: detail ? 'high' : 'low', templates: boundTemplates });
    model.position.set(site.x, site.y, site.z);
    model.rotation.y = site.yaw;
    const cosine = Math.cos(site.yaw), sine = Math.sin(site.yaw);
    const list = model.userData.collisionShapes.map(c => ({ x: site.x + c.x * cosine + c.z * sine, z: site.z - c.x * sine + c.z * cosine, r: c.r, gardenId: id }));
    colliders.push(...list);
    registered.set(id, list);
    const worldLanterns = [];
    for (const l of model.userData.lanterns || []) {
      if (poolMat && poolGeo && haloMat && haloGeo) {
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.position.set(l.x, 0.145, l.z);
        pool.userData.sharedGeo = true;
        model.add(pool);
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.position.set(l.x, l.y, l.z);
        halo.userData.sharedGeo = true;
        model.add(halo);
      }
      worldLanterns.push({
        x: site.x + l.x * cosine + l.z * sine,
        y: site.y + l.y + 0.12,
        z: site.z - l.x * sine + l.z * cosine,
        priority: 1,
      });
    }
    siteLanterns.set(id, worldLanterns);
    group.add(model);
    models.set(id, model);
  }
  for (const id of Object.keys(GARDEN_SITES)) rebuild(id, 0);
  function bindTemplates(templates) {
    if (!templates) return;
    boundTemplates = templates;
    for (const id of Object.keys(GARDEN_SITES)) {
      const lv = models.get(id)?.userData.gardenLevel ?? 0;
      rebuild(id, lv);
    }
  }
  function update(data = null, time = 0) {
    for (const id of Object.keys(GARDEN_SITES)) {
      const level = THREE.MathUtils.clamp(Math.floor(Number(data?.[id]) || 0), 0, 3);
      if (models.get(id).userData.gardenLevel !== level) rebuild(id, level);
    }
    const nextDetail = (light?.fhDetail?.value ?? 1) > .5;
    if (nextDetail !== detail) {
      detail = nextDetail;
      group.traverse(object => { if (object.userData.gardenDetail) object.visible = detail; });
    }
    materials.time.value = time;
    const night = light?.fhNight?.value ?? 0;
    const dusk = THREE.MathUtils.clamp((.36 - (light?.fhSun?.value?.y ?? 1)) * 2.1, 0, 1);
    const glowFactor = Math.max(night, dusk);
    materials.glow.emissiveIntensity = .18 + glowFactor * 3.0;
    if (poolMat) poolMat.opacity = glowFactor > .02 ? glowFactor * (.56 + Math.sin(time * 2.3) * .03) : 0;
    if (haloMat) haloMat.opacity = glowFactor > .02 ? glowFactor * .36 : 0;
    if (glowFactor > .03) {
      const active = [];
      for (const list of siteLanterns.values()) active.push(...list);
      active.sort((a, b) => b.priority - a.priority);
      for (let i = 0; i < gardenLights.length; i++) {
        const pl = gardenLights[i];
        if (i < active.length) {
          pl.visible = true;
          pl.position.set(active[i].x, active[i].y, active[i].z);
          pl.intensity = glowFactor * (2.5 + Math.sin(time * 3.0 + i * 1.6) * .12);
        } else {
          pl.visible = false;
          pl.intensity = 0;
        }
      }
    } else {
      for (const pl of gardenLights) { pl.visible = false; pl.intensity = 0; }
    }
  }
  function floorElevation(x, z) {
    if (models.get('teaPavilion')?.userData.gardenLevel > 0) {
      const site = GARDEN_SITES.teaPavilion;
      if (Math.abs(x - site.x) <= 1.9 && Math.abs(z - site.z) <= 1.55) return site.y + .05;
    }
    return null;
  }
  function getStats() {
    let calls = 0, triangles = 0, shadowCalls = 0;
    group.traverseVisible(object => {
      if (!object.isMesh) return;
      calls++;
      triangles += (object.geometry.index?.count || object.geometry.attributes.position.count) / 3;
      if (object.castShadow) shadowCalls++;
    });
    return { calls, shadowCalls, triangles, colliders: [...registered.values()].reduce((n, a) => n + a.length, 0), detail };
  }
  return { group, update, bindTemplates, floorElevation, getStats, models };
}
