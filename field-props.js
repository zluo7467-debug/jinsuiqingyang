import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { STATIONS, wheatHillY } from './map.js';
import { patchHeightFog, createContactShadowTexture, createSoftGlowTexture, createVolumetricBeamMaterial, createSoftRingMaterial } from './field-shaders.js';

/** 农田掉落物、流光收集、贴地站点阵纹以及「小满号」铰接拖斗与改装农具部件。 */
export function createFieldProps(scene, cells, light = null) {
  const group = new THREE.Group();
  group.name = 'Sheaves, straw and working facilities';
  scene.add(group);
  const tmp = new THREE.Object3D(), color = new THREE.Color();
  const patchProp = (m, opts = { rootAo: true, localAo: true, aoMin: .64, aoRange: .24 }) => (light ? patchHeightFog(m, light, opts) : m);
  const strawMat = patchProp(new THREE.MeshStandardMaterial({ color: '#d0ad69', roughness: 1, envMapIntensity: .42 }));
  const ropeMat = patchProp(new THREE.MeshStandardMaterial({ color: '#77724b', roughness: 1, envMapIntensity: .42 }));
  const parts = [];
  for (let n = 0; n < 11; n++) {
    const a = n * 2.399, r = n === 0 ? 0 : .097, y = Math.sin(a) * r, z = Math.cos(a) * r, length = .84 + .08 * Math.sin(n * 8.1);
    const g = new THREE.CylinderGeometry(.019, .028, length, 5);
    g.rotateZ(Math.PI / 2); g.rotateY(z * .9); g.translate(0, y, z); parts.push(g);
    const head = new THREE.SphereGeometry(1, 5, 3);
    head.scale(.142, .042, .042); head.translate(length * .5, y * 1.15, z * .7); parts.push(head);
  }
  const sheafGeo = mergeGeometries(parts, false); parts.forEach(g => g.dispose());
  const loop = new THREE.TorusGeometry(.115, .015, 5, 14); loop.rotateY(Math.PI / 2); loop.rotateZ(.12);
  const twin = loop.clone().translate(-.07, 0, 0);
  const tieGeo = mergeGeometries([loop, twin], false); loop.dispose(); twin.dispose();
  const looseParts = [];
  for (let n = 0; n < 10; n++) {
    const g = new THREE.BoxGeometry(.34 + n % 3 * .08, .018, .022);
    g.rotateY(n * 2.4); g.translate(Math.sin(n * 7) * .18, .018 + n * .009, Math.cos(n * 4) * .18);
    looseParts.push(g);
  }
  const looseGeo = mergeGeometries(looseParts, false); looseParts.forEach(g => g.dispose());
  function instanced(geo, mat, capacity, name) {
    const m = new THREE.InstancedMesh(geo, mat, capacity);
    m.name = name; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    group.add(m); return m;
  }
  const bundles = instanced(sheafGeo, strawMat, cells.length, 'Loose sheaves awaiting collection');
  const ties = instanced(tieGeo, ropeMat, cells.length, 'Sheaf ties');
  const residue = instanced(looseGeo, patchProp(new THREE.MeshStandardMaterial({ color: '#ad9b62', roughness: 1, envMapIntensity: .42 })), cells.length, 'Recoverable straw');
  let dirtyFull = true;
  const lastDrops = new Int16Array(cells.length * 2).fill(-1);
  const grainSlot = new Int32Array(cells.length).fill(-1);
  const grainOwner = new Int32Array(cells.length).fill(-1);
  const strawSlot = new Int32Array(cells.length).fill(-1);
  const strawOwner = new Int32Array(cells.length).fill(-1);
  const swapMat = new THREE.Matrix4();

  function applyGrainMatrix(slot, c) {
    const hy = c.kind === 'wheat' ? wheatHillY(c.x - .15, c.z + .1) : 0;
    tmp.position.set(c.x - .15, .17 + hy, c.z + .1);
    tmp.rotation.set(.10, (c.x * 7 + c.z * 3) % 6.28, 0);
    tmp.scale.setScalar(.77 + Math.min(c.dropGrain, 5) * .065);
    tmp.updateMatrix();
    bundles.setMatrixAt(slot, tmp.matrix);
    ties.setMatrixAt(slot, tmp.matrix);
  }
  function applyStrawMatrix(slot, c) {
    const hy = c.kind === 'wheat' ? wheatHillY(c.x + .32, c.z - .26) : 0;
    tmp.position.set(c.x + .32, .04 + hy, c.z - .26);
    tmp.rotation.set(0, c.x + c.z, 0); tmp.scale.setScalar(1.25);
    tmp.updateMatrix();
    residue.setMatrixAt(slot, tmp.matrix);
  }

  function refreshCell(index) {
    const c = cells[index];
    if (!c) return;
    if (dirtyFull) return;
    let grainMoved = false, strawMoved = false;
    if (lastDrops[index * 2] !== c.dropGrain) {
      lastDrops[index * 2] = c.dropGrain;
      const curSlot = grainSlot[index];
      if (c.dropGrain > 0) {
        const slot = curSlot >= 0 ? curSlot : bundles.count++;
        grainSlot[index] = slot;
        grainOwner[slot] = index;
        ties.count = bundles.count;
        applyGrainMatrix(slot, c);
        grainMoved = true;
      } else if (curSlot >= 0) {
        const last = --bundles.count;
        ties.count = bundles.count;
        if (curSlot !== last) {
          const movedCell = grainOwner[last];
          bundles.getMatrixAt(last, swapMat);
          bundles.setMatrixAt(curSlot, swapMat);
          ties.setMatrixAt(curSlot, swapMat);
          grainSlot[movedCell] = curSlot;
          grainOwner[curSlot] = movedCell;
        }
        grainOwner[last] = -1;
        grainSlot[index] = -1;
        grainMoved = true;
      }
    }
    if (lastDrops[index * 2 + 1] !== c.dropStraw) {
      lastDrops[index * 2 + 1] = c.dropStraw;
      const curSlot = strawSlot[index];
      if (c.dropStraw > 0) {
        const slot = curSlot >= 0 ? curSlot : residue.count++;
        strawSlot[index] = slot;
        strawOwner[slot] = index;
        applyStrawMatrix(slot, c);
        strawMoved = true;
      } else if (curSlot >= 0) {
        const last = --residue.count;
        if (curSlot !== last) {
          const movedCell = strawOwner[last];
          residue.getMatrixAt(last, swapMat);
          residue.setMatrixAt(curSlot, swapMat);
          strawSlot[movedCell] = curSlot;
          strawOwner[curSlot] = movedCell;
        }
        strawOwner[last] = -1;
        strawSlot[index] = -1;
        strawMoved = true;
      }
    }
    if (grainMoved) { bundles.instanceMatrix.needsUpdate = true; ties.instanceMatrix.needsUpdate = true; }
    if (strawMoved) residue.instanceMatrix.needsUpdate = true;
  }
  function refreshAll() { dirtyFull = true; }
  function rebuild() {
    grainSlot.fill(-1); grainOwner.fill(-1);
    strawSlot.fill(-1); strawOwner.fill(-1);
    let grains = 0, straw = 0;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i]; lastDrops[i * 2] = c.dropGrain; lastDrops[i * 2 + 1] = c.dropStraw;
      if (c.dropGrain > 0) {
        grainSlot[i] = grains; grainOwner[grains] = i;
        applyGrainMatrix(grains++, c);
      }
      if (c.dropStraw > 0) {
        strawSlot[i] = straw; strawOwner[straw] = i;
        applyStrawMatrix(straw++, c);
      }
    }
    bundles.count = ties.count = grains; residue.count = straw;
    for (const m of [bundles, ties, residue]) m.instanceMatrix.needsUpdate = true;
    dirtyFull = false;
  }

  const grainDropletGeo = new THREE.SphereGeometry(.032, 8, 6);
  grainDropletGeo.scale(.62, 1.65, .62);
  const flights = [], flying = instanced(grainDropletGeo, patchProp(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: '#b88628', emissiveIntensity: .26, roughness: .52, envMapIntensity: .55 }), { rootAo: false }), 160, 'Grains following the gathering flow');
  flying.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(160 * 3).fill(1), 3);
  flying.instanceColor.setUsage(THREE.DynamicDrawUsage); flying.castShadow = false;
  function pickup(c, kind, amount, destination) {
    const hy = c.kind === 'wheat' ? wheatHillY(c.x, c.z) : 0;
    for (let j = 0; j < Math.min(6, amount + 2); j++) {
      if (flights.length >= 160) flights.shift();
      flights.push({ from: new THREE.Vector3(c.x + (Math.random() - .5) * .5, .25 + hy, c.z + (Math.random() - .5) * .5), to: destination.clone(), age: -j * .035, duration: .43 + Math.random() * .15, kind });
    }
  }
  const beamPositions = new Float32Array(72 * 3), beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.BufferAttribute(beamPositions, 3));
  const beam = new THREE.Points(beamGeo, new THREE.PointsMaterial({ map: createSoftGlowTexture(), color: '#f5e2a8', size: .14, transparent: true, opacity: .68, alphaTest: .01, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.frustumCulled = false; beam.visible = false; group.add(beam);
  const beamFrom = new THREE.Vector3(), beamTo = new THREE.Vector3(); let beamStrength = 0;
  function setGathering(from, to, active) { beamStrength = active ? 1 : 0; if (from) beamFrom.copy(from); if (to) beamTo.copy(to); }

  // 贴地柔边羽化双环阵纹与菲涅尔丝缕微光柱
  const stations = [];
  const unitQuad = new THREE.PlaneGeometry(2, 2); unitQuad.rotateX(-Math.PI / 2);
  const spireGeo = new THREE.CylinderGeometry(.08, .28, 2.5, 18, 1, true);
  for (const station of STATIONS) {
    const root = new THREE.Group(); root.position.set(station.x, 0, station.z); group.add(root);
    const ringSize = Math.min(2.35, station.radius - .45);
    const ring = new THREE.Mesh(
      unitQuad,
      createSoftRingMaterial(station.color, {
        opacity: .45, radius: .84, width: .072, innerRadius: .66, innerOpacity: .44, fillOpacity: .045, shimmer: .15,
      }),
    );
    ring.scale.setScalar(ringSize * 1.12); ring.position.y = .065; root.add(ring);
    const spire = new THREE.Mesh(
      spireGeo,
      createVolumetricBeamMaterial(station.color, {
        opacity: .28, speed: 1.25, fresnelPow: 1.4, bottomFade: .18, topFade: .48, streakScale: 6.0, streakStrength: .38,
      }),
    );
    spire.position.y = 1.28; spire.visible = false; root.add(spire);
    stations.push({ definition: station, root, ring, spire });
  }

  const heap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6), patchProp(new THREE.MeshStandardMaterial({ color: '#807049', roughness: 1, envMapIntensity: .40, flatShading: true }), { rootAo: true, localAo: true, aoMin: .66, aoRange: .35 }));
  heap.position.set(24.1, .22, 46.5); heap.scale.set(1.3, .35, 1.0); heap.castShadow = true; heap.receiveShadow = true; group.add(heap);
  const csGeo = new THREE.PlaneGeometry(1, 1); csGeo.rotateX(-Math.PI / 2);
  const csMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(), color: '#182015', transparent: true, opacity: .38,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const contactShadows = new THREE.InstancedMesh(csGeo, csMat, cells.length + 2);
  contactShadows.name = 'Field props contact shadows';
  contactShadows.count = 0;
  contactShadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  contactShadows.frustumCulled = false;
  contactShadows.renderOrder = 1;
  group.add(contactShadows);
  const waypoint = new THREE.Group();
  const wayRing = new THREE.Mesh(
    unitQuad,
    createSoftRingMaterial('#f2efba', { opacity: .82, radius: .76, width: .09, innerRadius: .52, innerOpacity: .38, fillOpacity: .07, shimmer: .22, blending: THREE.AdditiveBlending }),
  );
  wayRing.scale.setScalar(.82); wayRing.position.y = .14; waypoint.add(wayRing); waypoint.visible = false; scene.add(waypoint);

  // 小满号铰接挂车 + 升级可视化农机部件（车头宽幅割台、侧翼、高栏、顶灯；支持 L 键脱挂单车巡航）
  let trailer = null, trailerWheels = [], trailerSteer = [], loadBales = [], trailerRails = [];
  let trailerHitchOffset = 1.45, trailerDrawbarDist = 1.68, trailerWheelRadius = .36, trailerIsGlb = false;
  let trailerAttached = true;
  let tractorRef = null, headerGroup = null, headerReel = null, sideWings = null, cabBeacon = null;
  const hitchPos = new THREE.Vector3(), trailerDir = new THREE.Vector3();

  function attachTractor(tractor, trailerTemplate = null) {
    tractorRef = tractor;
    const wood = patchProp(new THREE.MeshStandardMaterial({ color: '#8a966e', roughness: .9, envMapIntensity: .45 }), { rootAo: false });
    const metal = patchProp(new THREE.MeshStandardMaterial({ color: '#3a3a38', roughness: .7, metalness: .45, envMapIntensity: .70 }), { rootAo: false });
    const goldMat = patchProp(new THREE.MeshStandardMaterial({ color: '#b08a45', roughness: .42, metalness: .8, envMapIntensity: 1.0 }), { rootAo: false });
    const timber = patchProp(new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: .82, envMapIntensity: .45 }), { rootAo: false });

    // 车头青铜剪穗臂（Lv.1+ 解锁）：铁梁为骨、青铜剪齿、木轴拨禾
    headerGroup = new THREE.Group();
    headerGroup.position.set(0, .52, -2.05);
    headerGroup.visible = false;
    const cutterBar = new THREE.Mesh(new THREE.BoxGeometry(2.7, .14, .42), metal);
    for (let i = 0; i < 13; i++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(.05, .26, 4), goldMat);
      tooth.position.set(-1.26 + i * .21, -.02, -.27); tooth.rotation.x = -Math.PI / 2;
      headerGroup.add(tooth);
    }
    cutterBar.castShadow = true;
    headerGroup.add(cutterBar);
    headerReel = new THREE.Group();
    headerReel.position.set(0, .24, -.08);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.55, 8), timber);
    axle.rotation.z = Math.PI / 2; headerReel.add(axle);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.5, .04, .06), timber);
      bar.position.set(0, Math.cos(a) * .22, Math.sin(a) * .22);
      headerReel.add(bar);
    }
    headerGroup.add(headerReel);

    // Lv.3+ 双联侧展翼
    sideWings = new THREE.Group();
    sideWings.visible = false;
    for (const sx of [-1.62, 1.62]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(.75, .14, .38), goldMat);
      wing.position.set(sx, 0, .06);
      sideWings.add(wing);
    }
    headerGroup.add(sideWings);
    tractor.add(headerGroup);

    // Lv.4 车头暖光纸灯
    cabBeacon = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), new THREE.MeshStandardMaterial({ color: '#f3dcb0', emissive: '#ffc27a', emissiveIntensity: 1.1, roughness: .9 }));
    cabBeacon.scale.set(1, 1.25, 1); cabBeacon.position.set(-.62, 1.62, -1.18);
    cabBeacon.visible = false;
    tractor.add(cabBeacon);

    // 独立世界空间铰接拖斗（优先使用 Polyfork 高精度木板货车实模，缺失时回退程序化木斗）
    trailer = new THREE.Group();
    trailer.name = 'Articulated gathering trailer';
    trailerWheels = []; trailerSteer = []; loadBales = []; trailerRails = [];
    trailerIsGlb = Boolean(trailerTemplate);
    // 构建圆润束口麻袋几何体（替代生硬黄色方盒）
    const buildSackGeo = (sx, sy, sz) => {
      const body = new THREE.SphereGeometry(1, 10, 8);
      body.scale(sx * .52, sy * .62, sz * .50);
      const neck = new THREE.CylinderGeometry(sx * .11, sx * .20, sy * .30, 8);
      neck.rotateX(Math.PI / 2);
      neck.translate(0, sy * .08, sz * .44);
      const rope = new THREE.TorusGeometry(sx * .18, sx * .032, 6, 12);
      rope.translate(0, sy * .08, sz * .36);
      const g = mergeGeometries([body, neck, rope], false);
      body.dispose(); neck.dispose(); rope.dispose();
      return g;
    };
    const sackMat = patchProp(new THREE.MeshStandardMaterial({ color: '#b89c68', roughness: .92, envMapIntensity: .38 }));
    if (trailerTemplate) {
      const scale = .88;
      trailerHitchOffset = 1.78;
      trailerDrawbarDist = 2.26;
      trailerWheelRadius = .43 * scale;
      const model = trailerTemplate.clone(true);
      model.rotation.y = Math.PI;
      model.scale.setScalar(scale);
      model.traverse(node => {
        if (/^wheel-(fl|fr|rl|rr)$/.test(node.name)) trailerWheels.push(node);
        if (/^steer-(fl|fr)$/.test(node.name)) trailerSteer.push(node);
      });
      trailer.add(model);
      const sackGeo = buildSackGeo(.62, .32, .80);
      for (let i = 0; i < 12; i++) {
        const bale = new THREE.Mesh(sackGeo, sackMat);
        const col = i % 2 === 0 ? -.34 : .34;
        const row = Math.floor(i / 2) % 3;
        const layer = Math.floor(i / 6);
        bale.position.set(col + (i % 3 - 1) * .03, 1.04 + layer * .27, -.96 + row * .92);
        bale.rotation.set((i % 2 ? .05 : -.04), (i % 3 - 1) * .16 + (layer ? .14 : 0), (i % 2 ? -.04 : .05));
        bale.castShadow = true; bale.receiveShadow = true; bale.visible = false;
        trailer.add(bale); loadBales.push(bale);
      }
    } else {
      trailerHitchOffset = 1.45;
      trailerDrawbarDist = 1.68;
      trailerWheelRadius = .36;
      const box = (w, h, d, x, y, z, mat = wood) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
        trailer.add(mesh); return mesh;
      };
      box(.11, .09, 1.65, 0, .45, -1.05, metal);
      box(1.45, .13, 1.95, 0, .55, .3);
      box(.1, .6, 1.98, -.75, .87, .3);
      box(.1, .6, 1.98, .75, .87, .3);
      box(1.4, .6, .1, 0, .87, 1.3);
      box(1.4, .6, .1, 0, .87, -.67);
      for (const [rx, rz, rw, rd] of [[-.75, .3, .08, 1.96], [.75, .3, .08, 1.96], [0, 1.3, 1.42, .08]]) {
        const rail = box(rw, .34, rd, rx, 1.35, rz, goldMat);
        rail.visible = false;
        trailerRails.push(rail);
      }
      for (const x of [-.85, .85]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .19, 12), metal);
        w.rotation.z = Math.PI / 2; w.position.set(x, .36, .42); w.castShadow = true; trailer.add(w); trailerWheels.push(w);
      }
      const sackGeoSmall = buildSackGeo(.56, .29, .54);
      for (let i = 0; i < 10; i++) {
        const bale = new THREE.Mesh(sackGeoSmall, sackMat);
        bale.position.set(i % 2 === 0 ? -.33 : .33, .76 + Math.floor(i / 6) * .26, -.4 + (Math.floor(i / 2) % 3) * .58);
        bale.rotation.y = (i % 3 - .8) * .16; bale.castShadow = true; bale.receiveShadow = true; bale.visible = false; trailer.add(bale); loadBales.push(bale);
      }
    }
    const initOffset = new THREE.Vector3(0, 0, trailerHitchOffset + trailerDrawbarDist).applyAxisAngle(THREE.Object3D.DEFAULT_UP, tractor.rotation.y);
    trailer.position.copy(tractor.position).add(initOffset);
    trailer.rotation.y = tractor.rotation.y;
    group.add(trailer);
  }

  function getTrailerWorldPos(out = new THREE.Vector3()) {
    if (trailer) return out.copy(trailer.position);
    return out.set(0, 0, 0);
  }
  function isTrailerAttached() { return trailerAttached; }
  function setTrailerAttached(next) {
    const target = Boolean(next);
    if (target === trailerAttached) return trailerAttached;
    trailerAttached = target;
    if (trailerAttached && tractorRef && trailer) {
      const yaw = tractorRef.rotation.y;
      const snapDist = trailerHitchOffset + trailerDrawbarDist;
      trailer.position.set(
        tractorRef.position.x + Math.sin(yaw) * snapDist,
        tractorRef.position.y,
        tractorRef.position.z + Math.cos(yaw) * snapDist,
      );
      trailer.rotation.y = yaw;
    }
    return trailerAttached;
  }
  function toggleTrailerAttached() { return setTrailerAttached(!trailerAttached); }

  function update(dt, time, context) {
    if (dirtyFull) rebuild();
    let n = 0;
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]; f.age += dt;
      if (f.age >= f.duration) { flights.splice(i, 1); continue; }
      if (f.age < 0) continue;
      const t = f.age / f.duration, e = t * t * (3 - 2 * t);
      tmp.position.copy(f.from).lerp(f.to, e);
      tmp.position.y += Math.sin(t * Math.PI) * .55;
      tmp.rotation.set(t * 6, t * 3, 0);
      tmp.scale.setScalar((1 - t * .52) * (f.kind === 'grain' ? .96 : .72));
      tmp.updateMatrix();
      flying.setMatrixAt(n, tmp.matrix);
      color.set(f.kind === 'grain' ? '#f0cf72' : '#9ab06b');
      flying.setColorAt(n++, color);
    }
    flying.count = n;
    if (n > 0 || flights.length > 0) {
      flying.instanceMatrix.needsUpdate = true;
      flying.instanceColor.needsUpdate = true;
    }

    beam.visible = beamStrength > 0;
    if (beam.visible) {
      for (let i = 0; i < 72; i++) {
        const t = (time * 1.7 + i / 72) % 1, spin = t * 15 + i * .7, spread = (1 - t) * .4;
        const off = i * 3;
        beamPositions[off] = THREE.MathUtils.lerp(beamFrom.x, beamTo.x, t) + Math.sin(spin) * spread;
        beamPositions[off + 1] = THREE.MathUtils.lerp(.18, beamTo.y, t) + Math.sin(t * Math.PI) * .25 + Math.cos(spin) * spread * .3;
        beamPositions[off + 2] = THREE.MathUtils.lerp(beamFrom.z, beamTo.z, t) + Math.cos(spin) * spread;
      }
      beamGeo.attributes.position.needsUpdate = true;
    }

    for (const s of stations) {
      const d = context.camera.position.distanceTo(s.root.position);
      const highlighted = context.playing && (context.station === s.definition.id || context.waypoint?.id === s.definition.id);
      const near = context.playing && d < 22 && s.definition.type !== 'dog';
      const targetOp = highlighted ? .86 : near ? .26 : context.playing ? .10 : 0;
      s.ring.visible = targetOp > .01;
      if (s.ring.visible) {
        s.ring.material.uniforms.uOpacity.value = targetOp;
        s.ring.material.uniforms.uInnerOpacity.value = highlighted ? .54 + Math.sin(time * 3.2) * .12 : near ? .24 : 0;
        s.ring.material.uniforms.uTime.value = time;
      }
      s.spire.visible = highlighted;
      if (s.spire.visible) {
        s.spire.material.uniforms.uTime.value = time;
        s.spire.material.uniforms.uOpacity.value = .28 + Math.sin(time * 3.6) * .06;
      }
    }

    heap.scale.y = context.data.compostBatch.output > 0 ? .35 + .15 * Math.sin(time * .8) : .35;
    if (context.waypoint) {
      waypoint.visible = true;
      waypoint.position.set(context.waypoint.x, 0, context.waypoint.z);
      const pulse = 1 + Math.sin(time * 3) * .10;
      wayRing.scale.setScalar(.82 * pulse * (context.waypoint.id?.startsWith('opening-') ? 1.5 : 1));
      wayRing.material.uniforms.uTime.value = time;
    } else waypoint.visible = false;

    const trkLv = context.data?.equipment?.tractor || 0;
    if (headerGroup) {
      // 单车巡航模式收起前挂宽幅割台，呈现利落的复古单车轮廓；挂接拖斗时恢复联合作业外观
      headerGroup.visible = trkLv >= 1 && trailerAttached;
      if (headerGroup.visible && headerReel && (context.tractorWorking || Math.abs(context.tractorSpeed || 0) > .3)) {
        headerReel.rotation.x -= dt * (context.tractorWorking ? 9.5 : 3.2);
      }
    }
    if (sideWings) sideWings.visible = trkLv >= 3 && trailerAttached;
    if (cabBeacon) cabBeacon.visible = trkLv >= 4;
    trailerRails.forEach(r => { r.visible = trkLv >= 2; });

    // 真实铰接拖斗：挂接时阻尼跟随与随动转向，脱挂后稳稳停驻原位贴地
    let hitchArticulation = 0;
    if (tractorRef && trailer) {
      if (trailerAttached) {
        const yaw = tractorRef.rotation.y;
        hitchPos.set(Math.sin(yaw) * trailerHitchOffset, tractorRef.position.y, Math.cos(yaw) * trailerHitchOffset).add(tractorRef.position);
        trailerDir.copy(trailer.position).sub(hitchPos);
        trailerDir.y = 0;
        const dist = trailerDir.length();
        if (dist > .001) {
          trailerDir.divideScalar(dist);
          const targetYaw = Math.atan2(trailerDir.x, trailerDir.z);
          // 限制最大折角，防止倒车时穿模折死
          let diff = Math.atan2(Math.sin(targetYaw - yaw), Math.cos(targetYaw - yaw));
          diff = THREE.MathUtils.clamp(diff, -.82, .82);
          hitchArticulation = diff;
          const clampedYaw = yaw + diff;
          trailer.position.x = hitchPos.x + Math.sin(clampedYaw) * trailerDrawbarDist;
          trailer.position.z = hitchPos.z + Math.cos(clampedYaw) * trailerDrawbarDist;
          trailer.rotation.y = clampedYaw;
        }
        trailer.rotation.x = tractorRef.rotation.x * .65;
      } else {
        trailer.rotation.x = THREE.MathUtils.damp(trailer.rotation.x, 0, 8, dt);
      }
      const gy = typeof context.groundHeight === 'function' ? context.groundHeight(trailer.position.x, trailer.position.z) : 0;
      trailer.position.y = THREE.MathUtils.damp(trailer.position.y, Math.max(0, gy), 10, dt);
    }

    if (trailerAttached) {
      trailerWheels.forEach(w => w.rotation.x += (context.tractorSpeed || 0) * dt / trailerWheelRadius);
    }
    if (trailerSteer.length) {
      const steerTarget = trailerAttached ? THREE.MathUtils.clamp(-hitchArticulation * .55, -.45, .45) : 0;
      trailerSteer.forEach(s => { s.rotation.y = THREE.MathUtils.damp(s.rotation.y, steerTarget, 10, dt); });
    }
    const fill = (context.data.trailer.grain + context.data.trailer.straw) / context.trailerCapacity;
    loadBales.forEach((b, i) => b.visible = i < Math.ceil(fill * loadBales.length));

    const showCs = !light || light.fhDetail.value > .5;
    contactShadows.visible = showCs;
    if (showCs) {
      const nVal = light?.fhNight?.value || 0, rainVal = light?.fhRain?.value || 0;
      csMat.opacity = .38 * (1 - nVal * .55) * (1 - rainVal * .35);
      let ci = 0;
      tmp.position.set(24.1, .025, 46.5);
      tmp.rotation.set(0, 0, 0);
      tmp.scale.set(2.85, 1, 2.25);
      tmp.updateMatrix();
      contactShadows.setMatrixAt(ci++, tmp.matrix);
      if (trailer) {
        const tgy = typeof context.groundHeight === 'function' ? context.groundHeight(trailer.position.x, trailer.position.z) : 0;
        tmp.position.set(trailer.position.x, Math.max(.02, tgy + .022), trailer.position.z);
        tmp.rotation.set(0, trailer.rotation.y, 0);
        tmp.scale.set(trailerIsGlb ? 2.15 : 1.95, 1, trailerIsGlb ? 3.85 : 2.75);
        tmp.updateMatrix();
        contactShadows.setMatrixAt(ci++, tmp.matrix);
      }
      for (let i = 0; i < bundles.count; i++) {
        bundles.getMatrixAt(i, swapMat);
        const te = swapMat.elements;
        tmp.position.set(te[12], .022 + wheatHillY(te[12], te[14]), te[14]);
        tmp.rotation.set(0, Math.atan2(te[8], te[0]), 0);
        tmp.scale.set(1.05, 1, .56);
        tmp.updateMatrix();
        contactShadows.setMatrixAt(ci++, tmp.matrix);
      }
      contactShadows.count = ci;
      contactShadows.instanceMatrix.needsUpdate = true;
    }
  }

  return { refreshCell, refreshAll, pickup, setGathering, attachTractor, getTrailerWorldPos, isTrailerAttached, setTrailerAttached, toggleTrailerAttached, update, group };
}
