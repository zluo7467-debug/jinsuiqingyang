import { dressCrop, dressVistaCrop, dressEarth, patchHeightFog } from './field-shaders.js';
import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { FIELD_DEFS, renderTiles, wheatHillY } from './map.js';

// Cells remain the gameplay source of truth.
// 近景与中景拆分为 3 层独立生长器官（嫩芽叶丛 / 拔节主茎 / 抽穗麦芒或稻穗），
// 呈现「破土小苗 -> 分蘖展叶 -> 拔节青穗 -> 得雨金熟」的真实四阶连续拔高形态。
export function createFarm(scene, cells, light, terrainHeight = null, vistaPaddies = null) {
  const group = new THREE.Group();
  group.name = 'Living wheat and paddies';
  scene.add(group);

  const tmp = new THREE.Object3D();
  const color = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  const sproutTint = new THREE.Color();
  const stemTint = new THREE.Color();
  const earTint = new THREE.Color();
  const lodgeTint = new THREE.Color('#8d8776');
  const palette = {
    sprout: new THREE.Color('#8fb368'),
    gold: new THREE.Color('#c8933c'),
    green: new THREE.Color('#6b914e'),
    greenEar: new THREE.Color('#a4c65e'),
    pale: new THREE.Color('#9ec066'),
    amber: new THREE.Color('#e6ad44'),
    riceSprout: new THREE.Color('#6ebe58'),
    riceGreen: new THREE.Color('#538f4b'),
    riceEarGreen: new THREE.Color('#80b55e'),
    riceGold: new THREE.Color('#d4c85c'),
    dry: new THREE.Color('#a38b61'),
    wet: new THREE.Color('#65573f'),
    fertile: new THREE.Color('#829555'),
  };

  const smooth = (a, b, x) => {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const randomFor = n => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };
  const maps = new Array(cells.length);
  const records = [];
  const patterns = new Map();
  const clamp01 = n => THREE.MathUtils.clamp(Number(n) || 0, 0, 1);

  function tinted(geo, value = 1) {
    geo.deleteAttribute('uv');
    const c = new Float32Array(geo.attributes.position.count * 3);
    c.fill(value);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return geo;
  }
  function combine(parts) {
    const g = mergeGeometries(parts, false);
    parts.forEach(p => p.dispose());
    return g;
  }
  function stemGeometry(height, radius, shade = 1, sides = 4, segs = 1) {
    const g = new THREE.CylinderGeometry(radius * .62, radius, height, sides, segs, true);
    g.translate(0, height * .5, 0);
    return tinted(g, shade);
  }
  function blade(baseY, angle, length, width, curve = .22, shade = .9, segments = 3) {
    const positions = [];
    const indices = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const reach = length * t;
      const y = baseY + length * (Math.sin(t * Math.PI * .8) * .65 - t * t * curve);
      const half = width * Math.sin(Math.PI * (.12 + t * .88)) * .5;
      const x = Math.cos(angle) * reach;
      const z = Math.sin(angle) * reach;
      const lanes = 3;
      for (let k = 0; k < lanes; k++) {
        const side = 2 * k / (lanes - 1) - 1;
        positions.push(x - Math.sin(angle) * half * side, y + (1 - Math.abs(side)) * .5 * half, z + Math.cos(angle) * half * side);
      }
      if (i < segments) {
        for (let k = 0; k < lanes - 1; k++) {
          const n = i * lanes + k;
          indices.push(n, n + 1, n + lanes, n + 1, n + lanes + 1, n + lanes);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return tinted(g, shade);
  }
  function needle(ax, ay, az, bx, by, bz, width = .0025, shade = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([ax - width, ay, az, ax + width, ay, az, bx, by, bz], 3));
    g.setIndex([0, 1, 2]);
    g.computeVertexNormals();
    return tinted(g, shade);
  }
  function grain(x, y, z, sx, sy, sz, rz = 0, shade = 1, husk = false) {
    const g = husk
      ? new THREE.LatheGeometry([new THREE.Vector2(0, -1), new THREE.Vector2(1, .06), new THREE.Vector2(0, 1)], 4)
      : new THREE.OctahedronGeometry(1, 0);
    if (!husk) {
      g.setAttribute('normal', g.attributes.position.clone());
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    }
    g.scale(sx, sy, sz);
    g.rotateZ(rz);
    g.translate(x, y, z);
    return tinted(g, shade);
  }

  function wheatGeometry() {
    // 1. 破土嫩芽与分蘖基叶（高度约 0.36m）
    const sprout = [
      needle(0, 0, 0, 0, .34, 0, .013, .92),
      blade(.02, .4, .34, .058, .12, .88, 3),
      blade(.03, 2.5, .36, .056, .14, .94, 3),
      blade(.04, 4.6, .32, .052, .12, .90, 3),
    ];
    // 2. 拔节主茎（3 段柔弯）+ 1 根微倾伴生分蘖副秆，增厚麦海密度而不增实例数
    const subStem = stemGeometry(.86, .0115, .82, 4, 3);
    subStem.rotateZ(-.085); subStem.rotateX(.065); subStem.translate(.048, 0, -.042);
    const subLeafA = blade(.34, 4.1, .31, .064, .14, .85, 2);
    subLeafA.translate(.07, 0, -.055);
    const subLeafB = blade(.58, 1.1, .27, .056, .12, .92, 2);
    subLeafB.translate(.09, 0, -.068);
    const culm = [
      stemGeometry(1.0, .0145, .85, 4, 3),
      blade(.29, .3, .36, .079, .12, .84, 3),
      blade(.50, 3.2, .39, .074, .12, .9, 3),
      blade(.72, 1.8, .30, .064, .1, .98, 3),
      subStem, subLeafA, subLeafB,
    ];

    // 3. 抽穗麦头（主穗 + 伴生微倾副穗，局部以主穗颈 y=0 为起点）
    const ears = [stemGeometry(.35, .009, .95)];
    const levels = 7;
    for (let j = 0; j < levels; j++) {
      const t = j / (levels - 1);
      const yy = .02 + t * .32;
      const lean = .077 * t * t;
      const spread = .025 * (1 - .38 * t);
      for (const side of [-1, 1]) {
        const a = j * 2.62;
        const dx = side * Math.cos(a);
        const dz = side * Math.sin(a);
        const g = grain(0, 0, 0, .026 - t * .006, .062, .025, -.42, .92 + t * .13, true);
        g.rotateY(-a + (side < 0 ? Math.PI : 0));
        g.translate(lean + dx * spread, yy, dz * spread);
        ears.push(g);
        ears.push(needle(lean + side * .039, yy + .035, 0, lean + side * (.105 - .025 * t) + .05 * t, yy + .22, .038 * side, .003, 1));
      }
    }
    ears.push(needle(.07, .34, 0, .13, .55, 0, .003, 1));
    // 伴生副穗（精准接在微倾副秆顶端）
    const subEarParts = [stemGeometry(.28, .0075, .93, 3, 1)];
    for (let j = 0; j < 5; j++) {
      const t = j / 4;
      const yy = .02 + t * .25;
      const lean = .055 * t * t;
      for (const side of [-1, 1]) {
        const a = j * 2.5 + 1.1;
        const g = grain(0, 0, 0, .021 - t * .004, .052, .021, -.38, .90 + t * .11, true);
        g.rotateY(-a + (side < 0 ? Math.PI : 0));
        g.translate(lean + side * Math.cos(a) * .018, yy, side * Math.sin(a) * .018);
        subEarParts.push(g);
      }
    }
    subEarParts.push(needle(.05, .27, 0, .10, .43, 0, .0026, .98));
    const subEar = combine(subEarParts);
    subEar.rotateZ(-.14); subEar.rotateX(.09); subEar.translate(.118, -.135, -.095);
    ears.push(subEar);
    return [combine(sprout), combine(culm), combine(ears)];
  }

  function riceGeometry() {
    // 1. 新插青秧与分蘖基叶
    const sprout = [needle(0, 0, 0, 0, .32, 0, .012, .90)];
    for (let i = 0; i < 3; i++) {
      sprout.push(blade(.02 + i * .02, i * 2.1, .34, .056, .34, .92, 3));
    }
    // 2. 拔节主茎与上叶（高度 0.83m，3 段柔弯）
    const culm = [stemGeometry(.83, .012, .82, 4, 3)];
    for (let i = 0; i < 4; i++) {
      culm.push(blade(.24 + i * .13, i * 2.38 + .8, .44 - i * .03, .062, .42, .92 + i * .015, 3));
    }
    culm.push(blade(.68, 1.6, .23, .033, .13, .98, 3));

    // 3. 垂弯稻穗（局部以穗颈 y=0 为起点）
    const ears = [];
    const count = 7;
    for (let j = 0; j < count; j++) {
      const t = j / (count - 1);
      const x = t * .36;
      const y = .05 + Math.sin(t * Math.PI) * .18 - t * .18;
      if (j < count - 1) {
        const next = t + 1 / (count - 1);
        ears.push(needle(x, y, 0, next * .36, .05 + Math.sin(next * Math.PI) * .18 - next * .18, 0, .009, .85));
      }
      for (const side of [-1, 1]) {
        ears.push(grain(x + .01, y - .025, side * .025, .019, .036, .018, .45 + side * .25, .97, true));
      }
    }
    return [combine(sprout), combine(culm), combine(ears)];
  }

  function reducedGeometry(isRice, far = false) {
    const segments = far ? 1 : 2;
    const sprout = [blade(.02, .4, .34, .062, .15, .91, segments), blade(.035, 3.2, .35, .058, .18, .96, segments)];
    const culm = [stemGeometry(isRice ? .83 : 1.0, isRice ? .013 : .015, .91, 3, far ? 1 : 2)];
    culm.push(blade(isRice ? .38 : .43, .3, isRice ? .41 : .36, .080, isRice ? .38 : .12, .94, segments));
    if (!far) {
      culm.push(blade(isRice ? .66 : .71, 3.1, .31, .067, .18, .98, 2));
      if (!isRice) {
        const sub = stemGeometry(.86, .011, .86, 3, 2);
        sub.rotateZ(-.085); sub.rotateX(.065); sub.translate(.048, 0, -.042);
        culm.push(sub);
      }
    }
    const ears = [];
    if (isRice) {
      const count = far ? 4 : 6;
      for (let j = 0; j < count; j++) {
        const t = j / (count - 1), x = t * .36, y = .05 + Math.sin(t * Math.PI) * .18 - t * .18;
        ears.push(grain(x, y - .018, 0, far ? .037 : .030, far ? .055 : .045, .032, .45, 1));
        if (j < count - 1) {
          const nt = (j + 1) / (count - 1);
          ears.push(needle(x, y, 0, nt * .36, .05 + Math.sin(nt * Math.PI) * .18 - nt * .18, 0, .008, .9));
        }
      }
    } else {
      ears.push(stemGeometry(.35, .010, .97, 3));
      const levels = far ? 4 : 5;
      for (let j = 0; j < levels; j++) {
        const t = j / (levels - 1), yy = .035 + t * .30, lean = .077 * t * t;
        if (far) ears.push(grain(lean, yy, 0, .038 - t * .010, .068, .036, -.22, .98 + t * .05));
        else for (const side of [-1, 1]) ears.push(grain(lean + side * .019, yy, 0, .025 - t * .004, .060, .025, -.32 * side, .98 + t * .05));
      }
      if (!far) {
        ears.push(needle(.07, .31, 0, .12, .49, 0, .0035, 1));
        for (let j = 0; j < 3; j++) {
          const t = j / 2;
          const g = grain(0, 0, 0, .024 - t * .004, .056, .024, -.26, .95 + t * .04);
          g.translate(.118 + .04 * t, -.12 + t * .22, -.095);
          ears.push(g);
        }
      }
    }
    return [combine(sprout), combine(culm), combine(ears)];
  }

  const wheatGeos = wheatGeometry();
  const riceGeos = riceGeometry();
  const wheatLods = [wheatGeos, reducedGeometry(false), reducedGeometry(false, true)];
  const riceLods = [riceGeos, reducedGeometry(true), reducedGeometry(true, true)];

  const cropMat = dressCrop(new THREE.MeshStandardMaterial({ name: 'Field crops', vertexColors: true, roughness: .86, side: THREE.DoubleSide }), light);
  const depthMat = dressCrop(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), light, true);
  function instances(geo, mat, count, name, shadow = false) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    m.count = count; m.name = name;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 3).fill(1), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
    if (mat === cropMat) m.customDepthMaterial = depthMat;
    return m;
  }

  const tiles = renderTiles();
  const extraMirrorMap = new Map();
  function boundToTile(mesh, f, extraW = 0) {
    mesh.boundingSphere ??= new THREE.Sphere();
    mesh.boundingSphere.center.set(f.cx + extraW * .5, .9, f.cz);
    mesh.boundingSphere.radius = Math.hypot((f.width + extraW) * .5 + 5.5, f.depth * .5 + 5.5, 4);
    mesh.frustumCulled = true;
  }
  for (const def of tiles) {
    let count = def.count;
    if (!count) continue;
    const isRice = def.kind === 'rice';
    const density = isRice ? 7 : 12;
    const geos = isRice ? riceGeos : wheatGeos;
    const extraSlots = [];
    if (def.id === 'wheat-strip-7:0,24') {
      for (let col = 35; col <= 40; col++) extraSlots.push({ mirrorIndex: 41 * 41 + col, dz: def.dz });
    }
    const totalSlots = count + extraSlots.length;
    const extraW = extraSlots.length * (def.dx || 1.18);
    const levelGroup = new THREE.Group();
    levelGroup.name = def.name + ' Spatial crop LOD';
    levelGroup.userData.field = def.id;
    const meshes = geos.map((geo, p) => {
      const mesh = instances(geo, cropMat, totalSlots * density, def.id + ' high ' + p, isRice && p === 1);
      boundToTile(mesh, def, extraW);
      levelGroup.add(mesh);
      return mesh;
    });
    group.add(levelGroup);
    const record = { def, count: totalSlots, density, meshes, lod: 0, lods: isRice ? riceLods : wheatLods };
    records.push(record);
    for (let local = 0; local < count; local++) maps[def.indices[local]] = { record, local };
    extraSlots.forEach((slot, idx) => {
      extraMirrorMap.set(slot.mirrorIndex, { record, local: count + idx, dz: slot.dz });
    });
  }

  function pattern(index, density, isRice) {
    const key = index * 20 + density;
    let p = patterns.get(key);
    if (p) return p;
    p = new Float32Array(density * 7);
    if (!isRice && density >= 12) {
      // 东西向双垄聚簇排布：每格聚成 2 条紧凑麦垄（间距 0.59m），中缝与格边自然留出深暗透视垄沟
      const cols = 6;
      for (let i = 0; i < density; i++) {
        const n = index * 137 + i * 17;
        const o = i * 7;
        const col = i % cols;
        const ridge = i < cols ? -.285 : .285;
        p[o] = ((col + .18 + randomFor(n + 1) * .64) / cols - .5) * 1.16;
        p[o + 1] = ridge + (randomFor(n + 2) - .5) * .20;
        p[o + 2] = randomFor(n + 3) * 6.283;
        p[o + 3] = .88 + randomFor(n + 4) * .26;
        p[o + 4] = .96 + randomFor(n + 5) * .22;
        p[o + 5] = .92 + randomFor(n + 6) * .14;
        p[o + 6] = .94 + randomFor(n + 7) * .12;
      }
    } else {
      const cols = density >= 12 ? 4 : 3;
      const rows = Math.ceil(density / cols);
      for (let i = 0; i < density; i++) {
        const n = index * 137 + i * 17;
        const o = i * 7;
        p[o] = ((i % cols + .2 + randomFor(n + 1) * .6) / cols - .5) * (isRice ? 1.12 : 1.13);
        p[o + 1] = ((Math.floor(i / cols) + .2 + randomFor(n + 2) * .6) / rows - .5) * (isRice ? 1.12 : 1.13);
        p[o + 2] = randomFor(n + 3) * 6.283;
        p[o + 3] = .86 + randomFor(n + 4) * .27;
        p[o + 4] = .92 + randomFor(n + 5) * .24;
        p[o + 5] = .92 + randomFor(n + 6) * .14;
        p[o + 6] = .94 + randomFor(n + 7) * .12;
      }
    }
    patterns.set(key, p);
    return p;
  }

  function hillPlane(w, d, cx, cz, baseY, segX = 36, segZ = 36) {
    const g = new THREE.PlaneGeometry(w, d, segX, segZ);
    g.rotateX(-Math.PI / 2);
    g.translate(cx, baseY, cz);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, baseY + wheatHillY(pos.getX(i), pos.getZ(i)));
    }
    g.computeVertexNormals();
    return g;
  }
  const beds = [], rims = [], furrowParts = [];
  for (const f of FIELD_DEFS) {
    if (f.kind === 'rice') continue;
    beds.push(hillPlane(f.width, f.depth, f.cx, f.cz, .006, 36, 36));
    rims.push(hillPlane(f.width + .5, f.depth + .5, f.cx, f.cz, -.015, 36, 36));
    for (let row = 0; row < f.rows; row++) {
      for (const offset of [-.59, 0]) {
        const g = new THREE.BoxGeometry(f.width - 1.0, .022, .062, 24, 1, 1);
        g.translate(f.cx, .016, f.z + row * f.dz + offset);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          pos.setY(i, pos.getY(i) + wheatHillY(pos.getX(i), pos.getZ(i)));
        }
        g.computeVertexNormals();
        furrowParts.push(g);
      }
    }
  }
  for (const [parts, tint, name] of [[rims, '#a89467', 'Earthen field edges'], [beds, '#a58c60', 'Worked earth'], [furrowParts, '#8c764f', 'Fine furrows']]) {
    if (!parts.length) continue;
    const geo = mergeGeometries(parts, false);
    parts.forEach(p => p.dispose());
    const mesh = new THREE.Mesh(geo, dressEarth(new THREE.MeshStandardMaterial({ color: tint, roughness: 1 }), light, name === 'Worked earth'));
    mesh.name = name; mesh.receiveShadow = true; group.add(mesh);
  }

  // Soil feedback, seed marks and pebbles are fixed to the cultivated area. Give
  // their shared instance buffers a conservative world bound so Three.js can skip
  // them when a modal/craft camera looks away from the fields.
  function boundToFields(mesh, padding = 3) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const f of FIELD_DEFS) {
      minX = Math.min(minX, f.cx - f.width * .5);
      maxX = Math.max(maxX, f.cx + f.width * .5);
      minZ = Math.min(minZ, f.cz - f.depth * .5);
      maxZ = Math.max(maxZ, f.cz + f.depth * .5);
    }
    const cx = (minX + maxX) * .5, cz = (minZ + maxZ) * .5;
    mesh.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(cx, .25, cz),
      Math.hypot(maxX - minX, maxZ - minZ) * .5 + padding,
    );
    mesh.frustumCulled = true;
  }

  const feedbackGeo = new THREE.CircleGeometry(.64, 8);
  feedbackGeo.rotateX(-Math.PI / 2);
  const feedbackMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .26, roughness: .85, envMapIntensity: .35, depthWrite: false }), light, { rootAo: false });
  const feedback = instances(feedbackGeo, feedbackMat, cells.length, 'Moisture and compost');
  boundToFields(feedback);
  group.add(feedback);

  const seedParts = [];
  for (const dz of [-.28, 0, .28]) {
    const g = new THREE.PlaneGeometry(.91, .025);
    g.rotateX(-Math.PI / 2); g.translate(0, 0, dz); seedParts.push(g);
  }
  const seedGeo = mergeGeometries(seedParts, false);
  seedParts.forEach(g => g.dispose());
  const seedMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#d7c491', transparent: true, opacity: .64, roughness: 1, envMapIntensity: .35, depthWrite: false }), light, { rootAo: false });
  const seedRows = instances(seedGeo, seedMat, cells.length, 'Sown furrow marks');
  boundToFields(seedRows);
  group.add(seedRows);

  const pebbleCount = Math.min(520, cells.length * 2);
  const pebbleGeo = new THREE.OctahedronGeometry(1, 0);
  const pebbleMat = patchHeightFog(new THREE.MeshStandardMaterial({ color: '#b8a57f', roughness: 1, envMapIntensity: .38, flatShading: true }), light, { rootAo: true, localAo: true, aoMin: .70, aoRange: .04 });
  const pebbles = instances(pebbleGeo, pebbleMat, pebbleCount, 'Field pebbles');
  boundToFields(pebbles, 1.5);
  group.add(pebbles);
  const wheatRecords = records.filter(r => r.def.kind === 'wheat');
  for (let i = 0; i < pebbleCount; i++) {
    const f = wheatRecords[i % wheatRecords.length]?.def;
    if (!f) break;
    const r = .018 + randomFor(i + 719) * .025;
    const px = f.cx + (randomFor(i + 18) - .5) * (f.width - .8);
    const pz = f.cz + (randomFor(i + 432) - .5) * (f.depth - .8);
    tmp.position.set(px, .035 + wheatHillY(px, pz), pz);
    tmp.rotation.set(0, randomFor(i + 91) * 6.283, 0);
    tmp.scale.set(r * 1.5, r * .7, r);
    tmp.updateMatrix();
    pebbles.setMatrixAt(i, tmp.matrix);
  }
  pebbles.instanceMatrix.needsUpdate = true;

  function mark(mesh, startElem = 0, elemCount = -1) {
    const matAttr = mesh.instanceMatrix;
    if (matAttr.addUpdateRange) {
      const fullLen = matAttr.array.length;
      if (elemCount > 0 && matAttr.updateRanges.length < 24 && !(matAttr.updateRanges.length === 1 && matAttr.updateRanges[0].count === fullLen)) {
        matAttr.addUpdateRange(startElem * 16, elemCount * 16);
      } else {
        matAttr.clearUpdateRanges?.();
        matAttr.addUpdateRange(0, fullLen);
      }
    }
    matAttr.needsUpdate = true;
    const colAttr = mesh.instanceColor;
    if (colAttr) {
      if (colAttr.addUpdateRange) {
        const fullColLen = colAttr.array.length;
        if (elemCount > 0 && colAttr.updateRanges.length < 24 && !(colAttr.updateRanges.length === 1 && colAttr.updateRanges[0].count === fullColLen)) {
          colAttr.addUpdateRange(startElem * 3, elemCount * 3);
        } else {
          colAttr.clearUpdateRanges?.();
          colAttr.addUpdateRange(0, fullColLen);
        }
      }
      colAttr.needsUpdate = true;
    }
  }
  function setPlant(mesh, index, x, y, z, rotation, sx, sy, sz, tint, bend = 0) {
    tmp.position.set(x, y, z);
    tmp.rotation.set(bend, rotation, -bend * .52);
    tmp.scale.set(Math.max(.00001, sx), Math.max(.00001, sy), Math.max(.00001, sz));
    tmp.updateMatrix();
    mesh.setMatrixAt(index, tmp.matrix);
    mesh.setColorAt(index, tint);
  }

  function renderSlot(c, seedIndex, record, local, cellX, cellZ) {
    const count = record.density;
    const meshes = record.meshes;
    const isRice = c.kind === 'rice';
    const empty = c.state === 'empty';
    const ripe = c.state === 'ripe';
    const lodged = ripe && Boolean(c.lodged);
    if (isRice && empty) {
      const startElem = local * count;
      for (const mesh of meshes) {
        for (let j = 0; j < count; j++) setPlant(mesh, startElem + j, cellX, 0, cellZ, 0, 0, 0, 0, white);
        mark(mesh, startElem, count);
      }
      return;
    }

    const growth = ripe ? 1 : clamp01(c.growth);
    const cut = ripe ? clamp01(c.cutProgress) : 0;
    const base = isRice ? .082 : .025;

    // 四阶形态连续拔高参数：
    // 0..0.28 嫩芽展叶 -> 0.16..0.88 拔节抽高 -> 0.28..0.86 青穗待雨 -> 0.84..1.00 得雨金熟
    const sproutAppear = empty ? 0 : smooth(0, .28, growth);
    const sproutScaleY = empty ? 0 : (.22 + sproutAppear * .92);
    const sproutScaleXZ = empty ? 0 : (.36 + sproutAppear * .72);
    const culmT = empty ? 0 : smooth(.16, .88, growth);
    const culmScaleY = empty ? .075 : (growth < .16 ? 0 : .16 + culmT * .84);
    const culmScaleXZ = empty ? 1 : (growth < .16 ? 0 : .54 + culmT * .48);
    const earT = empty ? 0 : smooth(.50, .86, growth);
    const earPlump = (ripe || c.rainFed) ? smooth(.84, .99, growth) : 0;
    const earScaleY = empty || growth < .50 ? 0 : (.28 + earT * .72) * (1 + earPlump * .14);
    const earScaleXZ = empty || growth < .50 ? 0 : (.26 + earT * .52) * (1 + earPlump * .34);

    // 色泽过渡：嫩芽鹅黄绿 -> 浓叶绿 -> 青穗待雨 -> 得雨转金熟
    sproutTint.copy(isRice ? palette.riceSprout : palette.sprout)
      .lerp(isRice ? palette.riceGreen : palette.green, smooth(.18, .55, growth))
      .lerp(isRice ? palette.riceGold : palette.gold, smooth(.72, .98, growth));
    stemTint.copy(empty ? palette.gold : (isRice ? palette.riceGreen : palette.green));
    if (empty) stemTint.multiplyScalar(.73);
    else stemTint.lerp(isRice ? palette.riceGold : palette.gold, smooth(.68, .98, growth));

    const goldTarget = isRice ? palette.riceGold : palette.amber;
    earTint.copy(isRice ? palette.riceEarGreen : palette.greenEar)
      .lerp(goldTarget, ripe ? 1 : Math.max(earPlump, smooth(.65, .88, growth) * .55));
    if (lodged) {
      sproutTint.lerp(lodgeTint, .52);
      stemTint.lerp(lodgeTint, .60);
      earTint.lerp(lodgeTint, .66);
    }

    const p = pattern(seedIndex, count, isRice);
    const culmUnitH = isRice ? .83 : 1.0;
    const earAnchorRatio = isRice ? .92 : .96;

    for (let i = 0; i < count; i++) {
      const o = i * 7;
      const ii = local * count + i;
      const x = cellX + p[o];
      const z = cellZ + p[o + 1];
      const groundBase = base + (isRice ? 0 : wheatHillY(x, z));
      const rot = p[o + 2];
      const natural = p[o + 3];
      const width = p[o + 4];
      const partial = cut > 0 && (i + .5) / count < cut;
      const bend = lodged ? 1.0 + (natural - .88) * 1.2 : ripe && !partial ? cut * .42 : (earPlump * .05);

      // 1. 破土嫩芽与分蘖叶丛
      if (empty || partial || sproutScaleY <= .001) {
        setPlant(meshes[0], ii, x, groundBase, z, rot, 0, 0, 0, sproutTint);
      } else {
        color.copy(sproutTint).multiplyScalar(p[o + 5]);
        setPlant(meshes[0], ii, x, groundBase, z, rot, width * sproutScaleXZ, sproutScaleY * natural, width * sproutScaleXZ, color, bend * .4);
      }

      // 2. 拔节主茎与剑叶（或留茬）
      const stalkH = (partial ? .075 : culmScaleY) * natural;
      if (stalkH <= .001) {
        setPlant(meshes[1], ii, x, groundBase, z, rot, 0, 0, 0, stemTint);
      } else {
        color.copy(partial ? palette.gold : stemTint).multiplyScalar(partial ? .73 : p[o + 5]);
        // 留茬同步收窄叶丛展开，避免整株压扁后变成贴地放射状碎片
        const sxz = partial ? width * .46 : width * culmScaleXZ;
        setPlant(meshes[1], ii, x, groundBase, z, rot, sxz, stalkH, sxz, color, bend);
      }

      // 3. 抽穗麦头 / 垂弯稻穗（紧贴拔高中的茎顶抽出）
      if (!empty && !partial && earScaleY > .001 && stalkH > .01) {
        color.copy(earTint).multiplyScalar(p[o + 6]);
        // 穗头跟着茎顶一起伏倒：按 Rx(bend)·Ry(rot)·Rz(-bend·.52) 把茎顶高度换算成世界偏移
        const h = stalkH * culmUnitH * earAnchorRatio;
        const x1 = -h * Math.sin(-bend * .52), y1 = h * Math.cos(-bend * .52);
        const x2 = x1 * Math.cos(rot), z2 = -x1 * Math.sin(rot);
        setPlant(meshes[2], ii, x + x2, groundBase + y1 * Math.cos(bend) - z2 * Math.sin(bend), z + y1 * Math.sin(bend) + z2 * Math.cos(bend), rot, width * earScaleXZ, earScaleY * natural, width * earScaleXZ, color, bend);
      } else {
        setPlant(meshes[2], ii, x, groundBase, z, rot, 0, 0, 0, earTint);
      }
    }
    const startElem = local * count;
    for (const mesh of meshes) mark(mesh, startElem, count);
  }

  function renderCell(index) {
    const c = cells[index];
    const map = maps[index];
    if (!c || !map) return;
    renderSlot(c, index, map.record, map.local, c.x, c.z);
    const mirror = extraMirrorMap.get(index);
    if (mirror) {
      renderSlot(c, index + 2400, mirror.record, mirror.local, c.x, c.z + mirror.dz);
    }
  }

  function refreshSoil(index) {
    const c = cells[index];
    const wet = clamp01(c.wet);
    const fertility = clamp01(c.fertility);
    const sown = clamp01(c.seedProgress);
    const isRice = c.kind === 'rice';
    const hy = isRice ? 0 : wheatHillY(c.x, c.z);
    color.copy(palette.dry).lerp(palette.wet, wet * .8).lerp(palette.fertile, fertility * .65);
    const show = (!isRice && wet > .02) || fertility > .02;
    setPlant(feedback, index, c.x, (isRice ? .076 : .029) + hy, c.z, randomFor(index + 712) * 6.283, show ? 1 : 0, 1, show ? .88 : 0, color);
    const seeds = c.state === 'empty' && sown > 0;
    setPlant(seedRows, index, c.x, (isRice ? .079 : .033) + hy, c.z, 0, seeds ? sown : 0, 1, seeds ? 1 : 0, white);
    mark(feedback, index, 1);
    mark(seedRows, index, 1);
  }

  function refreshCell(index) {
    const map = maps[index];
    if (!map) return;
    renderCell(index);
    refreshSoil(index);
  }
  function refreshAll() {
    for (let i = 0; i < cells.length; i++) refreshCell(i);
  }

  let quality = 'auto', nextLodCheck = -Infinity;
  function update(time = 0, camera) {
    if (!camera || time < nextLodCheck) return;
    nextLodCheck = time + .28;
    const near = quality === 'high' ? 30 : quality === 'low' ? 7 : 14;
    const far = quality === 'high' ? 68 : quality === 'low' ? 21 : 32;
    for (const record of records) {
      const f = record.def;
      const dx = Math.max(0, Math.abs(camera.position.x - f.cx) - f.width * .5);
      const dz = Math.max(0, Math.abs(camera.position.z - f.cz) - f.depth * .5);
      const dy = Math.max(0, camera.position.y - 2.3);
      const distance = Math.hypot(dx, dy, dz);
      let lod = record.lod;
      if (distance > far + 3) lod = 2;
      else if (distance < near - 2) lod = 0;
      else if ((lod === 0 && distance > near + 2) || (lod === 2 && distance < far - 3)) lod = 1;
      if (record.lod !== lod) {
        record.lod = lod;
        record.meshes.forEach((mesh, i) => { mesh.geometry = record.lods[lod][i]; });
      }
      record.meshes.forEach((mesh, i) => {
        mesh.castShadow = quality === 'high'
          ? (lod === 0 && i >= 1)
          : (quality !== 'low' && lod === 0 && record.def.kind === 'rice' && i === 1);
      });
    }
    if (vistaRiceMeshes) {
      const td = Math.hypot(Math.max(0, 62 - camera.position.x, camera.position.x - 99), Math.max(0, -74 - camera.position.z, camera.position.z - 40));
      const targetLod = quality === 'low' ? 1 : (td < 52 ? 0 : 1);
      if (vistaRiceLod !== targetLod) {
        vistaRiceLod = targetLod;
        vistaRiceMeshes.forEach((mesh, i) => { mesh.geometry = riceLods[targetLod][i]; });
      }
    }
  }
  function setQuality(value) {
    quality = ['low', 'auto', 'high'].includes(value) ? value : 'auto';
    nextLodCheck = -Infinity;
  }
  function getStats() {
    const lods = [0, 0, 0];
    let drawnTriangles = 0, fullTriangles = 0;
    for (const record of records) {
      lods[record.lod]++;
      record.meshes.forEach((mesh, i) => {
        drawnTriangles += (mesh.geometry.index?.count || mesh.geometry.attributes.position.count) / 3 * mesh.count;
        const geometry = record.lods[0][i];
        fullTriangles += (geometry.index?.count || geometry.attributes.position.count) / 3 * mesh.count;
      });
    }
    return { quality, blocks: records.length, lods, drawnTriangles, fullTriangles };
  }

  refreshAll();

  // 远景麦海与东翼梯田「野收模式」空间哈希与动态实例状态（不增可耕格数、不改存档与测试）
  let vistaCulmRef = null, vistaEarRef = null;
  const vistaGrid = new Map();
  const vistaEntries = [];
  const vistaKey = (x, z) => `${Math.floor(x * .5)},${Math.floor(z * .5)}`;
  function pushVistaEntry(entry) {
    vistaEntries.push(entry);
    const k = vistaKey(entry.x, entry.z);
    let bucket = vistaGrid.get(k);
    if (!bucket) { bucket = []; vistaGrid.set(k, bucket); }
    bucket.push(entry);
  }

  // 西岭与北坡观赏麦海真麦穗无缝外延（2 次合批 Draw Call：麦秆 + 金穗，复用 wheatLods[2] 实模，
  // 用多频等高线有机噪声彻底打破矩形裁边，近缘微叠缝合可耕麦垄，远缘 12m 羽化淡入山野草坡）
  if (typeof terrainHeight === 'function') {
    const vistaSlots = [];
    let vSeed = 9137;
    const vRand = () => { vSeed = (vSeed * 1664525 + 1013904223) >>> 0; return vSeed / 4294967296; };
    const edgeWave = (v, phase = 0) => Math.sin(v * .085 + phase) * 4.6 + Math.cos(v * .19 - phase * 1.4) * 2.4;
    for (let zRow = -88.5; zRow <= 13.4; zRow += .59) {
      const isNorth = zRow < -41.45;
      // 与可耕麦海边界做自然锯齿交错缝合（消除刀切直线接缝）
      const eastSeam = isNorth ? (-7.6 + Math.sin(zRow * .16) * 2.2) : (-55.9 + Math.sin(zRow * .23) * .55);
      const westLimit = -99.5 + edgeWave(zRow, .6);
      for (let x = eastSeam; x >= westLimit - 6.0;) {
        const distFromPlayable = Math.max(0, -56.2 - x, -41.6 - zRow);
        const stepX = distFromPlayable < 16 ? .36 : distFromPlayable < 32 ? .52 : .74;
        const sx = x + (vRand() - .5) * stepX * .72;
        const sz = zRow + (vRand() - .5) * .22;
        x -= stepX;
        // 多向有机噪声边界羽化（密度 + 株高同步渐变，彻底消除矩形外框！）
        const southLimit = 10.6 + Math.sin(sx * .13 + .4) * 2.1 + Math.cos(sx * .27) * .9;
        const northLimit = -80.8 + edgeWave(sx, 1.8);
        const westFade = THREE.MathUtils.clamp((sx - (westLimit - 5.5)) / 13.5, 0, 1);
        const northFade = THREE.MathUtils.clamp((sz - (northLimit - 5.5)) / 12.0, 0, 1);
        const southFade = sz > southLimit - 4.2 ? THREE.MathUtils.clamp((southLimit - sz) / 4.2, 0, 1) : 1;
        const eastFade = isNorth && sx > eastSeam - 4.5 ? THREE.MathUtils.clamp((eastSeam - sx) / 4.5, 0, 1) : 1;
        // 西北外角圆弧柔化（切掉直角尖角）
        const cornerD = Math.hypot(Math.max(0, -74 - sx), Math.max(0, -58 - sz));
        const cornerFade = cornerD > 20 ? THREE.MathUtils.clamp((35 - cornerD) / 15, 0, 1) : 1;
        const fringe = Math.min(westFade, northFade, southFade, eastFade, cornerFade);
        if (fringe <= .02) continue;
        if (fringe < 1 && vRand() > fringe * fringe * (3 - 2 * fringe)) continue;
        if (Math.hypot(sx + 78.5, sz + 31.0) < 5.2 + Math.sin(Math.atan2(sz + 31.0, sx + 78.5) * 3) * .8) continue;
        const hScale = .72 + .28 * Math.min(1, fringe * 1.4);
        const farBoost = distFromPlayable > 28 ? 1.15 : 1.0;
        vistaSlots.push(sx, sz, vRand() * 6.283, (.92 + vRand() * .24) * hScale, (1.10 + vRand() * .24) * farBoost, .97 + vRand() * .12, .98 + vRand() * .11);
      }
    }
    const vCount = vistaSlots.length / 7;
    if (vCount > 0) {
      const vistaCulmMat = dressVistaCrop(new THREE.MeshStandardMaterial({ name: 'Vista wheat culms', vertexColors: true, roughness: .86, side: THREE.DoubleSide }), light, false);
      const vistaEarMat = dressVistaCrop(new THREE.MeshStandardMaterial({ name: 'Vista wheat ears', vertexColors: true, roughness: .86, side: THREE.DoubleSide }), light, true);
      const vistaCulm = new THREE.InstancedMesh(wheatLods[2][1], vistaCulmMat, vCount);
      const vistaEar = new THREE.InstancedMesh(wheatLods[2][2], vistaEarMat, vCount);
      vistaCulmRef = vistaCulm;
      vistaEarRef = vistaEar;
      vistaCulm.name = 'Western and northern vista wheat culms';
      vistaEar.name = 'Western and northern vista wheat ears';
      for (const m of [vistaCulm, vistaEar]) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(vCount * 3).fill(1), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.castShadow = false;
        m.receiveShadow = true;
        m.boundingSphere = new THREE.Sphere(new THREE.Vector3(-56, 2.0, -38), 78);
        m.frustumCulled = true;
        group.add(m);
      }
      for (let i = 0; i < vCount; i++) {
        const o = i * 7;
        const x = vistaSlots[o], z = vistaSlots[o + 1], rot = vistaSlots[o + 2];
        const h = vistaSlots[o + 3], w = vistaSlots[o + 4], cMul = vistaSlots[o + 5], eMul = vistaSlots[o + 6];
        const groundY = terrainHeight(x, z) + .018;
        const bend = .05;
        color.copy(palette.gold).multiplyScalar(cMul);
        setPlant(vistaCulm, i, x, groundY, z, rot, w, h, w, color, bend);
        color.copy(palette.amber).multiplyScalar(eMul);
        setPlant(vistaEar, i, x, groundY + h * .96, z, rot, w * 1.05, h * 1.14, w * 1.05, color, bend);
        pushVistaEntry({ kind: 'wheat', idx: i, x, y: groundY, z, rot, w, h, cMul, eMul, cut: false });
      }
      vistaCulm.instanceMatrix.needsUpdate = true;
      vistaCulm.instanceColor.needsUpdate = true;
      vistaEar.instanceMatrix.needsUpdate = true;
      vistaEar.instanceColor.needsUpdate = true;
    }
  }

  // 东翼与东北镜面梯田真实水稻模型（完整三器官 riceGeos：基叶丛 + 多叶弯茎 + 垂弯稻穗，
  // 按真实手插秧兜成行排布并留出天光水镜，支持近景全精度/远景中模自动 LOD 切换）
  let vistaRiceMeshes = null, vistaRiceLod = 0;
  if (Array.isArray(vistaPaddies) && vistaPaddies.length > 0) {
    const riceSlots = [];
    let rSeed = 4219;
    const rRand = () => { rSeed = (rSeed * 1664525 + 1013904223) >>> 0; return rSeed / 4294967296; };
    for (const p of vistaPaddies) {
      const margin = .88;
      const density = p.seedDensity ?? .75;
      if (typeof p.contains === 'function' && Number.isFinite(p.rIn) && Number.isFinite(p.rOut)) {
        // 沿等高线月牙同心圆弧逐行手插青秧，形成流动的弧形梯田肌理并保留水镜呼吸带
        for (let r = p.rIn + margin; r <= p.rOut - margin; r += .90) {
          const da = .88 / Math.max(8, r);
          for (let a = p.a0 + da; a <= p.a1 - da; a += da) {
            const hx = p.ox + Math.cos(a) * r + (rRand() - .5) * .18;
            const hz = p.oz + Math.sin(a) * r + (rRand() - .5) * .18;
            if (!p.contains(hx, hz, margin)) continue;
            const mirrorPatch = .5 + .5 * Math.sin(r * .38 + a * 2.4) * Math.cos(a * 4.2 - p.rMid * .1);
            if (mirrorPatch > density + .18 && rRand() < .72) continue;
            if (rRand() > density + .16) continue;
            const hillStage = .52 + rRand() * .44;
            for (let k = 0; k < 2; k++) {
              const ang = rRand() * 6.283;
              const off = k === 0 ? .04 : .11;
              const sx = hx + Math.cos(ang) * off;
              const sz = hz + Math.sin(ang) * off;
              const h = (.68 + hillStage * .34) * (.92 + rRand() * .16);
              const w = .90 + rRand() * .26;
              const tone = rRand();
              riceSlots.push(sx, p.y + .068, sz, rRand() * 6.283, w, h, hillStage, tone);
            }
          }
        }
      } else {
        const x0 = p.cx - p.w * .5 + margin, x1 = p.cx + p.w * .5 - margin;
        const z0 = p.cz - p.d * .5 + margin, z1 = p.cz + p.d * .5 - margin;
        for (let z = z0; z <= z1; z += .88) {
          for (let x = x0; x <= x1; x += .85) {
            const mirrorPatch = .5 + .5 * Math.sin(x * .24 + p.cx * .1) * Math.cos(z * .22 - p.cz * .1);
            if (mirrorPatch > density + .18 && rRand() < .72) continue;
            if (rRand() > density + .16) continue;
            const hx = x + (rRand() - .5) * .18;
            const hz = z + (rRand() - .5) * .18;
            const hillStage = .52 + rRand() * .44;
            for (let k = 0; k < 2; k++) {
              const ang = rRand() * 6.283;
              const off = k === 0 ? .04 : .11;
              const sx = hx + Math.cos(ang) * off;
              const sz = hz + Math.sin(ang) * off;
              const h = (.68 + hillStage * .34) * (.92 + rRand() * .16);
              const w = .90 + rRand() * .26;
              const tone = rRand();
              riceSlots.push(sx, p.y + .068, sz, rRand() * 6.283, w, h, hillStage, tone);
            }
          }
        }
      }
    }
    const rCount = riceSlots.length / 8;
    if (rCount > 0) {
      const vistaRiceSproutMat = dressVistaCrop(new THREE.MeshStandardMaterial({ name: 'Vista terrace rice sprouts', vertexColors: true, roughness: .78, side: THREE.DoubleSide }), light, false);
      const vistaRiceCulmMat = dressVistaCrop(new THREE.MeshStandardMaterial({ name: 'Vista terrace rice culms', vertexColors: true, roughness: .78, side: THREE.DoubleSide }), light, false);
      const vistaRiceEarMat = dressVistaCrop(new THREE.MeshStandardMaterial({ name: 'Vista terrace rice ears', vertexColors: true, roughness: .76, side: THREE.DoubleSide }), light, true);
      const vistaSprout = new THREE.InstancedMesh(riceGeos[0], vistaRiceSproutMat, rCount);
      const vistaCulm = new THREE.InstancedMesh(riceGeos[1], vistaRiceCulmMat, rCount);
      const vistaEar = new THREE.InstancedMesh(riceGeos[2], vistaRiceEarMat, rCount);
      vistaSprout.name = 'Eastern terraced vista rice sprouts';
      vistaCulm.name = 'Eastern terraced vista rice culms';
      vistaEar.name = 'Eastern terraced vista rice ears';
      vistaRiceMeshes = [vistaSprout, vistaCulm, vistaEar];
      for (const m of vistaRiceMeshes) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(rCount * 3).fill(1), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.castShadow = false;
        m.receiveShadow = true;
        m.boundingSphere = new THREE.Sphere(new THREE.Vector3(68, 1.0, -16), 74);
        m.frustumCulled = true;
        group.add(m);
      }
      for (let i = 0; i < rCount; i++) {
        const o = i * 8;
        const x = riceSlots[o], y = riceSlots[o + 1], z = riceSlots[o + 2];
        const rot = riceSlots[o + 3], w = riceSlots[o + 4], h = riceSlots[o + 5], stage = riceSlots[o + 6], tone = riceSlots[o + 7];
        const bend = .03 + stage * .03;
        color.copy(palette.riceSprout).lerp(palette.riceGreen, .22 + stage * .55).multiplyScalar(.92 + tone * .14);
        setPlant(vistaSprout, i, x, y, z, rot, w * .95, h * .92, w * .95, color, bend * .4);
        color.copy(palette.riceGreen).lerp(palette.riceSprout, (1 - stage) * .35).multiplyScalar(.90 + tone * .15);
        setPlant(vistaCulm, i, x, y, z, rot, w, h, w, color, bend);
        if (stage > .64) {
          const earT = smooth(.64, .96, stage);
          const earY = y + h * .83 * .92;
          color.copy(palette.riceEarGreen).lerp(palette.riceGold, earT * .58).multiplyScalar(.94 + tone * .12);
          setPlant(vistaEar, i, x, earY, z, rot, w * (.55 + earT * .42), h * (.55 + earT * .45), w * (.55 + earT * .42), color, bend);
        } else {
          setPlant(vistaEar, i, x, y, z, rot, 0, 0, 0, palette.riceEarGreen, 0);
        }
        pushVistaEntry({ kind: 'rice', idx: i, x, y, z, rot, w, h, stage, tone, cut: false });
      }
      for (const m of vistaRiceMeshes) {
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor.needsUpdate = true;
      }
    }
  }

  function harvestVista(point, rad = 1.45, { weather = 'sun' } = {}) {
    const r = Math.max(.85, rad);
    const r2 = r * r;
    const gx0 = Math.floor((point.x - r) * .5), gx1 = Math.floor((point.x + r) * .5);
    const gz0 = Math.floor((point.z - r) * .5), gz1 = Math.floor((point.z + r) * .5);
    let harvested = 0, wheatCount = 0, riceCount = 0, rainBlocked = false;
    let minW = Infinity, maxW = -1, minR = Infinity, maxR = -1;
    let samplePoint = null;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = vistaGrid.get(`${gx},${gz}`);
        if (!bucket) continue;
        for (const e of bucket) {
          if (e.cut) continue;
          const dx = e.x - point.x, dz = e.z - point.z;
          if (dx * dx + dz * dz > r2) continue;
          if (weather === 'rain' && e.kind === 'wheat') {
            rainBlocked = true;
            continue;
          }
          e.cut = true;
          harvested++;
          if (!samplePoint) samplePoint = { x: e.x, y: e.y + .42, z: e.z };
          if (e.kind === 'wheat' && vistaCulmRef && vistaEarRef) {
            wheatCount++;
            color.copy(palette.gold).multiplyScalar(.73);
            setPlant(vistaCulmRef, e.idx, e.x, e.y, e.z, e.rot, e.w * .46, .075 * e.h, e.w * .46, color, 0);
            setPlant(vistaEarRef, e.idx, e.x, e.y, e.z, e.rot, 0, 0, 0, palette.amber, 0);
            if (e.idx < minW) minW = e.idx;
            if (e.idx > maxW) maxW = e.idx;
          } else if (e.kind === 'rice' && vistaRiceMeshes) {
            riceCount++;
            color.copy(palette.riceGreen).multiplyScalar(.70);
            setPlant(vistaRiceMeshes[0], e.idx, e.x, e.y, e.z, e.rot, 0, 0, 0, palette.riceSprout, 0);
            setPlant(vistaRiceMeshes[1], e.idx, e.x, e.y, e.z, e.rot, e.w * .46, .075 * e.h, e.w * .46, color, 0);
            setPlant(vistaRiceMeshes[2], e.idx, e.x, e.y, e.z, e.rot, 0, 0, 0, palette.riceEarGreen, 0);
            if (e.idx < minR) minR = e.idx;
            if (e.idx > maxR) maxR = e.idx;
          }
        }
      }
    }
    if (maxW >= minW && vistaCulmRef && vistaEarRef) {
      mark(vistaCulmRef, minW, maxW - minW + 1);
      mark(vistaEarRef, minW, maxW - minW + 1);
    }
    if (maxR >= minR && vistaRiceMeshes) {
      for (const m of vistaRiceMeshes) mark(m, minR, maxR - minR + 1);
    }
    return { harvested, wheatCount, riceCount, rainBlocked, samplePoint };
  }

  function hasVistaAt(point, rad = 1.5) {
    const r2 = rad * rad;
    const gx0 = Math.floor((point.x - rad) * .5), gx1 = Math.floor((point.x + rad) * .5);
    const gz0 = Math.floor((point.z - rad) * .5), gz1 = Math.floor((point.z + rad) * .5);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = vistaGrid.get(`${gx},${gz}`);
        if (!bucket) continue;
        for (const e of bucket) {
          if (e.cut) continue;
          const dx = e.x - point.x, dz = e.z - point.z;
          if (dx * dx + dz * dz <= r2) return e.kind;
        }
      }
    }
    return null;
  }

  function resetVistaHarvest() {
    let minW = Infinity, maxW = -1, minR = Infinity, maxR = -1;
    for (const e of vistaEntries) {
      if (!e.cut) continue;
      e.cut = false;
      if (e.kind === 'wheat' && vistaCulmRef && vistaEarRef) {
        const bend = .05;
        color.copy(palette.gold).multiplyScalar(e.cMul);
        setPlant(vistaCulmRef, e.idx, e.x, e.y, e.z, e.rot, e.w, e.h, e.w, color, bend);
        color.copy(palette.amber).multiplyScalar(e.eMul);
        setPlant(vistaEarRef, e.idx, e.x, e.y + e.h * .96, e.z, e.rot, e.w * 1.05, e.h * 1.14, e.w * 1.05, color, bend);
        if (e.idx < minW) minW = e.idx;
        if (e.idx > maxW) maxW = e.idx;
      } else if (e.kind === 'rice' && vistaRiceMeshes) {
        const bend = .03 + e.stage * .03;
        color.copy(palette.riceSprout).lerp(palette.riceGreen, .22 + e.stage * .55).multiplyScalar(.92 + e.tone * .14);
        setPlant(vistaRiceMeshes[0], e.idx, e.x, e.y, e.z, e.rot, e.w * .95, e.h * .92, e.w * .95, color, bend * .4);
        color.copy(palette.riceGreen).lerp(palette.riceSprout, (1 - e.stage) * .35).multiplyScalar(.90 + e.tone * .15);
        setPlant(vistaRiceMeshes[1], e.idx, e.x, e.y, e.z, e.rot, e.w, e.h, e.w, color, bend);
        if (e.stage > .64) {
          const earT = smooth(.64, .96, e.stage);
          const earY = e.y + e.h * .83 * .92;
          color.copy(palette.riceEarGreen).lerp(palette.riceGold, earT * .58).multiplyScalar(.94 + e.tone * .12);
          setPlant(vistaRiceMeshes[2], e.idx, e.x, earY, e.z, e.rot, e.w * (.55 + earT * .42), e.h * (.55 + earT * .45), e.w * (.55 + earT * .42), color, bend);
        } else {
          setPlant(vistaRiceMeshes[2], e.idx, e.x, e.y, e.z, e.rot, 0, 0, 0, palette.riceEarGreen, 0);
        }
        if (e.idx < minR) minR = e.idx;
        if (e.idx > maxR) maxR = e.idx;
      }
    }
    if (maxW >= minW && vistaCulmRef && vistaEarRef) {
      mark(vistaCulmRef, minW, maxW - minW + 1);
      mark(vistaEarRef, minW, maxW - minW + 1);
    }
    if (maxR >= minR && vistaRiceMeshes) {
      for (const m of vistaRiceMeshes) mark(m, minR, maxR - minR + 1);
    }
  }

  return { update, refreshCell, refreshAll, setQuality, getStats, harvestVista, hasVistaAt, resetVistaHarvest };
}
