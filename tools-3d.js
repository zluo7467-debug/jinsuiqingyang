import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { buildGardenModel } from './garden-scenery.js';

/**
 * 三端同源 3D 农具工厂（第一人称手持 / 第三人称角色手持 / 工坊 360° 实物展台）
 * + 动态双肩麻绳竹编种篓 + 工坊实时旋览台
 */

export function createCrescentBladeGeo({
  radius = .26,
  arc = 2.05,
  baseWidth = .068,
  tipFactor = .14,
  thickness = .018,
  segments = 24,
} = {}) {
  const pos = [];
  const idx = [];
  for (let j = 0; j <= segments; j++) {
    const t = j / segments;
    const a = t * arc;
    const w = (baseWidth * (.35 + .65 * Math.sin(Math.PI * Math.min(.98, t * .88 + .1)))) * (1 - t * (1 - tipFactor));
    const rOut = radius;
    const rIn = Math.max(.02, radius - w);
    // 圆心在 (-radius, 0, 0)：t=0 从握持端 (0,0,0) 向 -Z 探出并向左前 (-X) 弯弧，凹侧刃口朝向左内侧 (-X / +Z)
    const cx = -radius;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const ox = cx + rOut * cos;
    const oz = -rOut * sin;
    const mx = cx + (rOut - w * .52) * cos;
    const mz = -(rOut - w * .52) * sin;
    const ix = cx + rIn * cos;
    const iz = -rIn * sin;
    const halfT = thickness * .5 * (1 - t * .78);
    // 5 点菱形断面：脊背上、脊背下、刃坡上、刃口、刃坡下
    pos.push(
      ox, halfT, oz,
      ox, -halfT, oz,
      mx, halfT * .62, mz,
      ix, 0, iz,
      mx, -halfT * .62, mz,
    );
    if (j < segments) {
      for (let k = 0; k < 5; k++) {
        const n = j * 5 + k;
        const m = j * 5 + ((k + 1) % 5);
        idx.push(n, m, n + 5, m, m + 5, n + 5);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const MATS = {
  woodDark: () => new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: .88 }),
  woodLight: () => new THREE.MeshStandardMaterial({ color: '#9c7246', roughness: .82 }),
  ebony: () => new THREE.MeshStandardMaterial({ color: '#241d19', roughness: .52, metalness: .1 }),
  lacquer: () => new THREE.MeshStandardMaterial({ color: '#8e3c2f', roughness: .46, metalness: 0 }),
  bamboo: () => new THREE.MeshStandardMaterial({ color: '#b79755', roughness: .75 }),
  bambooGreen: () => new THREE.MeshStandardMaterial({ color: '#799952', roughness: .72 }),
  rattan: () => new THREE.MeshStandardMaterial({ color: '#6b4d2b', roughness: .92 }),
  hemp: () => new THREE.MeshStandardMaterial({ color: '#b99f72', roughness: .95 }),
  iron: () => new THREE.MeshStandardMaterial({ color: '#657071', metalness: .92, roughness: .46, side: THREE.DoubleSide }),
  steel: () => new THREE.MeshStandardMaterial({ color: '#c6ced0', metalness: 1, roughness: .28, side: THREE.DoubleSide }),
  goldSteel: () => new THREE.MeshStandardMaterial({ color: '#f3dea2', metalness: .78, roughness: .19, side: THREE.DoubleSide }),
  phoenixGold: () => new THREE.MeshStandardMaterial({ color: '#f8cb57', metalness: .82, roughness: .16, emissive: '#613c07', emissiveIntensity: .42, side: THREE.DoubleSide }),
  brass: () => new THREE.MeshStandardMaterial({ color: '#cfa04c', metalness: .68, roughness: .28 }),
  clay: () => new THREE.MeshStandardMaterial({ color: '#a86444', roughness: .86, side: THREE.DoubleSide }),
  greenGlaze: () => new THREE.MeshStandardMaterial({ color: '#4a8373', roughness: .24, metalness: .08 }),
  celadon: () => new THREE.MeshStandardMaterial({ color: '#96cec3', roughness: .16, metalness: .08 }),
  jade: () => new THREE.MeshStandardMaterial({ color: '#7cc7b1', roughness: .22, metalness: .06, transparent: true, opacity: .88 }),
  wheatSeed: () => new THREE.MeshStandardMaterial({ color: '#ecc45e', roughness: .62 }),
  riceShoot: () => new THREE.MeshStandardMaterial({ color: '#5eb04a', roughness: .74 }),
  waterDisc: () => new THREE.MeshStandardMaterial({ color: '#7bc6c9', roughness: .12, metalness: .15 }),
};

function addGripWraps(parent, yStart, count, radius, mat) {
  for (let i = 0; i < count; i++) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(radius, .0055, 5, 12), mat);
    wrap.rotation.x = Math.PI * .48;
    wrap.position.y = yStart + i * .028;
    parent.add(wrap);
  }
}

function makeCropContents() {
  const wheatVis = new THREE.Group();
  const seedMat = MATS.wheatSeed();
  for (let i = 0; i < 9; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(.019, 6, 5), seedMat);
    sp.scale.set(1.35, .75, .9);
    sp.position.set(((i % 3) - 1) * .045, 0, (Math.floor(i / 3) - 1) * .04);
    wheatVis.add(sp);
  }
  const riceVis = new THREE.Group();
  const shootMat = MATS.riceShoot();
  for (let i = 0; i < 6; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(.018, .15, 5), shootMat);
    tuft.position.set(((i % 3) - 1) * .046, .06, (Math.floor(i / 3) - .5) * .048);
    tuft.rotation.z = (i % 2 ? .14 : -.14);
    riceVis.add(tuft);
  }
  riceVis.visible = false;
  return { wheatVis, riceVis };
}

/**
 * 生成 5 阶独立建模的手持农具。
 * 局部坐标约定：原点在手掌握持中心，-Z 为前方，-X 为左侧，+Y 为上方。
 */
export function buildHandheldTool(kind, level = 0) {
  const lv = Math.max(0, Math.min(4, Number(level) || 0));
  const group = new THREE.Group();
  const nozzleLocalPos = new THREE.Vector3(0, .02, -.32);
  let wheatVis = null;
  let riceVis = null;

  if (kind === 'harvest') {
    // 柄杆沿 -Z 前探并略向左上微倾，保证刀身接近水平微倾、刃口朝左前内侧
    const mount = new THREE.Group();
    mount.rotation.set(.18, .12, .22);
    group.add(mount);

    const handleLen = [.38, .50, .66, .74, .78][lv];
    const handleMat = [MATS.woodDark(), MATS.woodLight(), MATS.bamboo(), MATS.lacquer(), MATS.ebony()][lv];
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.016, .022, handleLen, 9), handleMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0, -handleLen * .38);
    shaft.castShadow = true;
    mount.add(shaft);

    const wrapHolder = new THREE.Group();
    wrapHolder.rotation.x = Math.PI / 2;
    wrapHolder.position.set(0, 0, .02);
    addGripWraps(wrapHolder, -.08, 4, .021, lv >= 3 ? MATS.brass() : MATS.hemp());
    mount.add(wrapHolder);

    const tipZ = -handleLen * .88;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(.023, .024, .065, 10), lv >= 3 ? MATS.phoenixGold() : MATS.brass());
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, tipZ + .03);
    mount.add(collar);

    // 刀刃材质与几何按阶梯明显区分
    const bladeSpecs = [
      { radius: .19, arc: 1.85, baseWidth: .052, tipFactor: .15, thickness: .015, mat: MATS.iron() },
      { radius: .28, arc: 2.05, baseWidth: .086, tipFactor: .12, thickness: .018, mat: MATS.steel() },
      { radius: .33, arc: 2.16, baseWidth: .092, tipFactor: .12, thickness: .020, mat: MATS.steel() },
      { radius: .36, arc: 2.22, baseWidth: .096, tipFactor: .11, thickness: .020, mat: MATS.goldSteel() },
      { radius: .40, arc: 2.30, baseWidth: .112, tipFactor: .10, thickness: .022, mat: MATS.phoenixGold() },
    ][lv];

    const blade = new THREE.Mesh(createCrescentBladeGeo(bladeSpecs), bladeSpecs.mat);
    blade.position.set(0, 0, tipZ);
    blade.castShadow = true;
    mount.add(blade);

    if (lv === 2) {
      // Lv.2 江南竹架大钐刀：弧形竹编揽穗架 + 副手木握柄
      const rackMat = MATS.bamboo();
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(.27 - i * .03, .007, 5, 14, 1.55), rackMat);
        rib.rotation.x = Math.PI / 2;
        rib.rotation.z = .35;
        rib.position.set(-.18, .03 + i * .032, tipZ - .04 + i * .018);
        mount.add(rib);
      }
      const subGrip = new THREE.Mesh(new THREE.CylinderGeometry(.013, .014, .11, 7), MATS.woodDark());
      subGrip.position.set(-.04, .06, -handleLen * .22);
      subGrip.rotation.z = .35;
      mount.add(subGrip);
    } else if (lv === 3) {
      // Lv.3 司农双月刈禾刀：内层副月金钢刃
      const subBlade = new THREE.Mesh(createCrescentBladeGeo({
        radius: .24, arc: 1.95, baseWidth: .064, tipFactor: .15, thickness: .015,
      }), MATS.phoenixGold());
      subBlade.position.set(-.01, .026, tipZ + .08);
      subBlade.rotation.y = .12;
      mount.add(subBlade);
    } else if (lv === 4) {
      // Lv.4 流金凤羽神农镰：乌木镶玉环 + 凤羽脊棱
      const jadeRing = new THREE.Mesh(new THREE.TorusGeometry(.026, .007, 8, 16), MATS.jade());
      jadeRing.position.set(0, 0, tipZ + .12);
      mount.add(jadeRing);
      const featherMat = MATS.phoenixGold();
      for (let i = 0; i < 5; i++) {
        const a = .28 + i * .34;
        const r = .40;
        const fx = -r + r * Math.cos(a);
        const fz = tipZ - r * Math.sin(a);
        const plume = new THREE.Mesh(new THREE.ConeGeometry(.014, .11 - i * .01, 4), featherMat);
        plume.position.set(fx + .02, .018, fz);
        plume.rotation.x = Math.PI / 2;
        plume.rotation.z = -a - .45;
        mount.add(plume);
      }
    }
  } else if (kind === 'seed') {
    const contents = makeCropContents();
    wheatVis = contents.wheatVis;
    riceVis = contents.riceVis;

    if (lv === 0) {
      // Lv.0 粗陶种钵
      const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(.09, .01), new THREE.Vector2(.14, .085), new THREE.Vector2(.128, .092), new THREE.Vector2(.078, .025), new THREE.Vector2(0, .02)];
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), MATS.clay());
      bowl.position.set(0, -.04, -.06);
      bowl.castShadow = true;
      group.add(bowl);
      wheatVis.position.set(0, .01, -.06);
      riceVis.position.set(0, -.01, -.06);
    } else if (lv === 1) {
      // Lv.1 分格竹编种篓
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(.15, .12, .09, 12), MATS.bamboo());
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.148, .014, 6, 16), MATS.rattan());
      rim.rotation.x = Math.PI / 2;
      rim.position.y = .046;
      const div = new THREE.Mesh(new THREE.BoxGeometry(.014, .07, .26), MATS.rattan());
      tray.position.set(0, 0, -.06);
      rim.position.z = -.06;
      div.position.set(0, .015, -.06);
      group.add(tray, rim, div);
      wheatVis.position.set(0, .048, -.06);
      riceVis.position.set(0, .035, -.06);
    } else if (lv === 2) {
      // Lv.2 双行竹节耧斗
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(.14, .08, .16, 4), MATS.woodLight());
      hopper.rotation.y = Math.PI / 4;
      hopper.position.set(0, .02, -.12);
      const bail = new THREE.Mesh(new THREE.TorusGeometry(.11, .011, 6, 14, Math.PI), MATS.bamboo());
      bail.position.set(0, .10, -.12);
      group.add(hopper, bail);
      for (const sx of [-.065, .065]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(.016, .014, .28, 7), MATS.bambooGreen());
        tube.position.set(sx, -.08, -.20);
        tube.rotation.x = .62;
        group.add(tube);
      }
      wheatVis.position.set(0, .09, -.12);
      riceVis.position.set(0, .08, -.12);
    } else if (lv === 3) {
      // Lv.3 水旱两用秧马匣
      const sled = new THREE.Mesh(new THREE.BoxGeometry(.22, .035, .36), MATS.woodDark());
      sled.position.set(0, -.04, -.12);
      const prow = new THREE.Mesh(new THREE.BoxGeometry(.22, .035, .12), MATS.woodDark());
      prow.position.set(0, -.01, -.33);
      prow.rotation.x = -.48;
      const box = new THREE.Mesh(new THREE.BoxGeometry(.19, .08, .24), MATS.lacquer());
      box.position.set(0, .01, -.11);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(.12, .011, 6, 14, Math.PI), MATS.bamboo());
      arch.position.set(0, .05, -.11);
      group.add(sled, prow, box, arch);
      wheatVis.position.set(0, .055, -.11);
      riceVis.position.set(0, .04, -.11);
    } else {
      // Lv.4 青玉灵泉神农耧
      const jadeHopper = new THREE.Mesh(new THREE.CylinderGeometry(.14, .085, .17, 6), MATS.jade());
      jadeHopper.position.set(0, .03, -.13);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(.155, .009, 6, 20), MATS.phoenixGold());
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, .10, -.13);
      group.add(jadeHopper, halo);
      for (const sx of [-.07, .07]) {
        const spout = new THREE.Mesh(new THREE.CylinderGeometry(.015, .012, .30, 8), MATS.phoenixGold());
        spout.position.set(sx, -.08, -.21);
        spout.rotation.x = .65;
        group.add(spout);
      }
      wheatVis.position.set(0, .105, -.13);
      riceVis.position.set(0, .09, -.13);
    }
    group.add(wheatVis, riceVis);
  } else {
    // water 5 阶独立建模
    if (lv === 0) {
      // Lv.0 竹筒水瓢
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.075, .07, .16, 10), MATS.bambooGreen());
      cup.position.set(0, 0, -.14);
      const water = new THREE.Mesh(new THREE.CircleGeometry(.068, 12), MATS.waterDisc());
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, .072, -.14);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(.014, .016, .34, 7), MATS.woodLight());
      handle.rotation.x = Math.PI / 2 - .18;
      handle.position.set(0, .03, 0);
      group.add(cup, water, handle);
      nozzleLocalPos.set(0, .06, -.22);
    } else if (lv === 1) {
      // Lv.1 绿釉陶壶
      const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(.07, 0), new THREE.Vector2(.115, .08), new THREE.Vector2(.095, .17), new THREE.Vector2(.048, .21), new THREE.Vector2(.062, .23)];
      const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), MATS.greenGlaze());
      body.position.set(0, -.10, -.10);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(.015, .026, .18, 8), MATS.greenGlaze());
      spout.rotation.x = -.78;
      spout.position.set(0, .02, -.22);
      const ear = new THREE.Mesh(new THREE.TorusGeometry(.065, .012, 6, 12, Math.PI), MATS.greenGlaze());
      ear.rotation.y = Math.PI / 2;
      ear.rotation.z = -Math.PI / 2;
      ear.position.set(0, .02, -.01);
      group.add(body, spout, ear);
      nozzleLocalPos.set(0, .08, -.30);
    } else if (lv === 2) {
      // Lv.2 长流黄铜莲蓬壶
      const brass = MATS.brass();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.095, .12, .20, 14), brass);
      body.position.set(0, -.02, -.08);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(.015, .026, .30, 8), brass);
      neck.rotation.x = -1.02;
      neck.position.set(0, .03, -.24);
      const rose = new THREE.Mesh(new THREE.CylinderGeometry(.045, .018, .04, 12), MATS.phoenixGold());
      rose.rotation.x = -Math.PI / 2 + .25;
      rose.position.set(0, .09, -.38);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(.095, .011, 6, 16, Math.PI * 1.15), brass);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(0, .08, -.05);
      group.add(body, neck, rose, arch);
      nozzleLocalPos.set(0, .08, -.41);
    } else if (lv === 3) {
      // Lv.3 背负竹压雾化筒（手持增压喷杆 + 竹筒气罐）
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(.075, .078, .26, 10), MATS.bambooGreen());
      tank.rotation.x = Math.PI / 2;
      tank.position.set(.04, -.04, -.04);
      const wand = new THREE.Mesh(new THREE.CylinderGeometry(.012, .014, .46, 8), MATS.brass());
      wand.rotation.x = Math.PI / 2;
      wand.position.set(0, .02, -.24);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .16, 6), MATS.phoenixGold());
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, .02, -.46);
      group.add(tank, wand, bar);
      nozzleLocalPos.set(0, .02, -.48);
    } else {
      // Lv.4 流云青瓷甘露瓶
      const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(.06, 0), new THREE.Vector2(.11, .08), new THREE.Vector2(.095, .17), new THREE.Vector2(.032, .24), new THREE.Vector2(.045, .28)];
      const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), MATS.celadon());
      vase.position.set(0, -.09, -.14);
      vase.rotation.x = -.32;
      const goldRing = new THREE.Mesh(new THREE.TorusGeometry(.044, .007, 6, 18), MATS.phoenixGold());
      goldRing.rotation.x = Math.PI / 2 - .32;
      goldRing.position.set(0, .10, -.21);
      const dewAura = new THREE.Mesh(new THREE.TorusGeometry(.11, .006, 6, 22), MATS.jade());
      dewAura.rotation.x = Math.PI / 2 - .32;
      dewAura.position.set(0, .02, -.18);
      group.add(vase, goldRing, dewAura);
      nozzleLocalPos.set(0, .14, -.26);
    }
  }

  return {
    group,
    kind,
    level: lv,
    nozzleLocalPos,
    setCropKind(isRice) {
      if (wheatVis) wheatVis.visible = !isRice;
      if (riceVis) riceVis.visible = Boolean(isRice);
    },
  };
}

/**
 * 主角 Spine2 背负式「双肩麻绳竹编种篓」
 * - 空篓可见底部粗布种袋与青绿秧苗
 * - 随背篓满度（0..1）真实堆起一束束金黄麦穗直至满篓冒尖
 */
export function createBambooBackpack({ fitted = false, meshTemplate = null } = {}) {
  const root = new THREE.Group();
  root.name = 'Farmer Bamboo Backpack';
  const baseScale = fitted ? .90 : 1;
  const baseY = fitted ? -.055 : -.14;
  root.scale.setScalar(baseScale);

  const bodyGroup = new THREE.Group();
  // 精准贴合实测完整披风外表面（外表面 z≈-0.228，背篓竹背架前壁坐落于 -0.232 紧实承托，零悬空且零穿披风）
  bodyGroup.position.set(0, baseY, fitted ? -.368 : -.4035);
  bodyGroup.rotation.x = fitted ? -.05 : -.34;
  root.add(bodyGroup);

  const basketMat = MATS.bamboo();
  if (!createBambooBackpack.weave) {
    const pixels = new Uint8Array(64 * 64 * 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const horizontal = ((x >> 3) + (y >> 3)) % 2 === 0;
      const across = (horizontal ? y : x) % 8;
      const along = (horizontal ? x : y) % 8;
      const shade = Math.round(221 + Math.sin(across / 7 * Math.PI) * 28 - (along === 0 ? 12 : 0));
      const offset = (y * 64 + x) * 4;
      pixels[offset] = shade; pixels[offset + 1] = shade; pixels[offset + 2] = shade; pixels[offset + 3] = 255;
    }
    const texture = new THREE.DataTexture(pixels, 64, 64);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(5, 4);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    createBambooBackpack.weave = texture;
  }
  basketMat.map = createBambooBackpack.weave;
  basketMat.roughness = .92;
  const hoopMat = MATS.rattan();
  const ropeMat = MATS.hemp();
  const brassMat = MATS.brass();
  const goldMat = MATS.phoenixGold();
  const bagMat = new THREE.MeshStandardMaterial({ color: '#d5c49e', roughness: .92 });
  const wheatMat = new THREE.MeshStandardMaterial({ color: '#dba642', roughness: .64 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#c99638', roughness: .72, side: THREE.DoubleSide });
  const earMat = new THREE.MeshStandardMaterial({ color: '#f7cc54', roughness: .48 });
  const awnMat = new THREE.MeshStandardMaterial({ color: '#fbe088', roughness: .45 });
  const shootMat = MATS.riceShoot();

  // 优先装配 Poly Haven CC0 精细手工竹编背篓模型；无模板时回退程序化竹篓
  const hasRealMesh = Boolean(meshTemplate);
  if (hasRealMesh) {
    const woven = meshTemplate.clone(true);
    woven.name = 'PolyHaven Woven Bamboo Basket';
    woven.traverse(n => {
      if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; }
    });
    bodyGroup.add(woven);
  } else {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(.175, .118, .42, 14, 1, false), basketMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    bodyGroup.add(shell);

    for (const [hy, r] of [[-.15, .132], [0, .152], [.14, .170]]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, .01, 5, 16), hoopMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      bodyGroup.add(hoop);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.178, .016, 6, 18), hoopMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = .21;
    bodyGroup.add(rim);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(.014, .42, .012), hoopMat);
      rib.position.set(Math.cos(a) * .148, 0, Math.sin(a) * .148);
      rib.rotation.y = -a;
      rib.rotation.z = Math.cos(a) * -.12;
      rib.rotation.x = Math.sin(a) * .12;
      bodyGroup.add(rib);
    }
  }

  // 升阶装饰环与双耳（随 magnet 等级提升逐层解锁显现）
  const rimR = hasRealMesh ? .148 : .178;
  const rimY = hasRealMesh ? .185 : .21;
  const tier1Hoop = new THREE.Mesh(new THREE.TorusGeometry(rimR * .94, .008, 5, 18), ropeMat);
  tier1Hoop.rotation.x = Math.PI / 2;
  tier1Hoop.position.y = rimY * .40;
  tier1Hoop.visible = false;
  bodyGroup.add(tier1Hoop);

  const tier2Handles = new THREE.Group();
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(.034, .008, 5, 12, Math.PI), hoopMat);
    ear.position.set(side * (rimR - .004), rimY * .72, 0);
    ear.rotation.z = -side * Math.PI * .5;
    tier2Handles.add(ear);
  }
  tier2Handles.visible = false;
  bodyGroup.add(tier2Handles);

  const tier3Ring = new THREE.Mesh(new THREE.TorusGeometry(rimR + .012, .008, 6, 20), brassMat);
  tier3Ring.rotation.x = Math.PI / 2;
  tier3Ring.position.y = rimY + .004;
  tier3Ring.visible = false;
  bodyGroup.add(tier3Ring);

  const tier4Halo = new THREE.Mesh(new THREE.TorusGeometry(rimR + .022, .009, 6, 24), goldMat);
  tier4Halo.rotation.x = Math.PI / 2;
  tier4Halo.position.y = rimY + .012;
  tier4Halo.visible = false;
  bodyGroup.add(tier4Halo);

  // 双肩皮麻背带（fitted 模式带竹背架双竖梁 + 粗实皮带清晰绕过锁骨与月白前胸，彻底消除悬空观感与胸甲穿模）
  const strapMat = fitted ? new THREE.MeshStandardMaterial({ color: '#5c3b24', roughness: .82 }) : ropeMat;
  if (fitted) {
    // 背篓前壁双根深竹背架立柱 + 上下横档，贴合后背提供真实承重支点
    for (const side of [-1, 1]) {
      const stay = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .34, 8), hoopMat);
      stay.position.set(side * .088, -.005, .106);
      stay.castShadow = true;
      bodyGroup.add(stay);
    }
    for (const cy of [-.12, .11]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.21, .016, .014), hoopMat);
      bar.position.set(0, cy, .104);
      bodyGroup.add(bar);
    }
  }
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3(fitted ? [
      new THREE.Vector3(side * .100, .085, -.255),
      new THREE.Vector3(side * .136, .172, -.085),
      new THREE.Vector3(side * .136, .118, .118),
      new THREE.Vector3(side * .132, -.008, .172),
      new THREE.Vector3(side * .148, -.112, .088),
      new THREE.Vector3(side * .146, -.162, -.078),
      new THREE.Vector3(side * .098, -.165, -.252),
    ] : [
      new THREE.Vector3(side * .115, .115, -.305),
      new THREE.Vector3(side * .18, .17, -.17),
      new THREE.Vector3(side * .205, .145, .08),
      new THREE.Vector3(side * .205, .02, .244),
      new THREE.Vector3(side * .17, -.17, .214),
      new THREE.Vector3(side * .235, -.235, -.04),
      new THREE.Vector3(side * .115, -.265, -.255),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, fitted ? .0115 : .009, 7, false), strapMat);
    strap.castShadow = true;
    root.add(strap);
    if (fitted) {
      // 前胸古铜带扣，强化真实负重感与宋风精致细节
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(.026, .022, .012), brassMat);
      buckle.position.set(side * .135, .038, .166);
      buckle.rotation.y = side * .18;
      root.add(buckle);
    }
  }

  // 空篓常驻内衬：粗布种袋 + 一簇探出篓边的青绿秧苗
  const sack = new THREE.Mesh(new THREE.SphereGeometry(hasRealMesh ? .082 : .095, 8, 6), bagMat);
  sack.scale.set(1.1, .82, .85);
  sack.position.set(-.03, hasRealMesh ? .12 : .17, .01);
  bodyGroup.add(sack);

  const greenTufts = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(.016, .16, 5), shootMat);
    blade.position.set(.04 + (i - 2) * .018, .22, -.02 + (i % 2) * .03);
    blade.rotation.z = -.25 - i * .06;
    blade.rotation.x = -.18;
    greenTufts.add(blade);
  }
  bodyGroup.add(greenTufts);

  // 精细单株麦穗几何（立体麦秆 + 弧形剑叶 + 5 层双侧交错饱满颖壳麦粒 + 纤长金色麦芒）
  const grainGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -1),
    new THREE.Vector2(.86, -.36),
    new THREE.Vector2(1, .08),
    new THREE.Vector2(.58, .66),
    new THREE.Vector2(0, 1),
  ], 5);
  const stalkGeo = new THREE.CylinderGeometry(.0065, .0095, .24, 5);
  const tieBandGeo = new THREE.TorusGeometry(.024, .0045, 4, 10);
  const leafGeo = new THREE.ConeGeometry(.012, .11, 3);
  const awnGeo = new THREE.ConeGeometry(.0022, .075, 3);

  let fineSheafGeometry = null;
  const fineSheafMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .83, side: THREE.DoubleSide });
  function buildFineSheaf() {
    if (fineSheafGeometry) return new THREE.Mesh(fineSheafGeometry, fineSheafMaterial);
    const bundle = new THREE.Group();
    const tie = new THREE.Mesh(tieBandGeo, ropeMat);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = .085;
    bundle.add(tie);

    for (let k = 0; k < 3; k++) {
      const stemUnit = new THREE.Group();
      const ang = (k / 3) * Math.PI * 2 + .3;
      stemUnit.position.set(Math.cos(ang) * .013, 0, Math.sin(ang) * .013);
      stemUnit.rotation.set(Math.sin(ang) * .09, ang, -Math.cos(ang) * .09);

      const stalk = new THREE.Mesh(stalkGeo, wheatMat);
      stalk.position.y = .06;
      stemUnit.add(stalk);

      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(.012, .11, 0);
      leaf.rotation.z = -.46;
      stemUnit.add(leaf);

      // 5 层双侧交错饱满金黄麦粒与顶端麦芒
      const earGroup = new THREE.Group();
      earGroup.position.y = .17;
      earGroup.rotation.z = -.12;
      for (let j = 0; j < 5; j++) {
        const t = j / 4;
        const yy = t * .085;
        for (const side of [-1, 1]) {
          const g = new THREE.Mesh(grainGeo, earMat);
          g.scale.set(.011 - t * .002, .022, .010);
          g.position.set(side * .0075, yy, (j % 2 - .5) * .005);
          g.rotation.z = -side * .38;
          g.rotation.y = j * 1.1;
          earGroup.add(g);

          if (j >= 1) {
            const awn = new THREE.Mesh(awnGeo, awnMat);
            awn.position.set(side * .016, yy + .036, (j % 2 - .5) * .006);
            awn.rotation.z = -side * .24;
            earGroup.add(awn);
          }
        }
      }
      const topAwn = new THREE.Mesh(awnGeo, awnMat);
      topAwn.position.set(0, .12, 0);
      earGroup.add(topAwn);

      stemUnit.add(earGroup);
      bundle.add(stemUnit);
    }
    bundle.updateMatrixWorld(true);
    const parts = [];
    bundle.traverse(node => {
      if (!node.isMesh) return;
      const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
      geometry.applyMatrix4(node.matrixWorld);
      geometry.deleteAttribute('uv');
      const tint = node.material.color;
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) { colors[i] = tint.r; colors[i + 1] = tint.g; colors[i + 2] = tint.b; }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(geometry);
    });
    fineSheafGeometry = mergeGeometries(parts, false);
    parts.forEach(geometry => geometry.dispose());
    return new THREE.Mesh(fineSheafGeometry, fineSheafMaterial);
  }

  // 12 束精细金黄麦穗（随背篓装满程度逐束堆起到满篓冒尖）
  const sheaves = [];
  const sheafLayout = [
    [-.065, .17, .02, .22, -.12],
    [.065, .17, .02, -.22, -.12],
    [0, .18, -.055, .04, -.26],
    [-.088, .19, -.03, .34, -.20],
    [.088, .19, -.03, -.32, -.20],
    [0, .21, .035, -.06, .16],
    [-.058, .23, -.025, .26, -.10],
    [.058, .23, -.025, -.26, -.10],
    [-.03, .25, .02, .15, .08],
    [.03, .25, -.02, -.15, -.14],
    [0, .27, -.01, .05, -.12],
    [0, .295, .01, -.06, .06],
  ];
  for (let i = 0; i < sheafLayout.length; i++) {
    const [sx, sy, sz, rz, rx] = sheafLayout[i];
    const bundle = buildFineSheaf();
    bundle.position.set(sx, sy, sz);
    bundle.rotation.set(rx, i * .55, rz);
    bundle.visible = false;
    bodyGroup.add(bundle);
    sheaves.push(bundle);
  }

  const mouthAnchor = new THREE.Object3D();
  mouthAnchor.position.set(0, .24, 0);
  bodyGroup.add(mouthAnchor);

  function setFill(ratio = 0, bouncePhase = 0, sprinting = false, level = 0) {
    const lv = Math.max(0, Math.min(4, Number(level) || 0));
    const sXZ = 1 + lv * .115;
    const sY = 1 + lv * .09;
    bodyGroup.scale.set(sXZ, sY, sXZ);
    bodyGroup.position.z = -.4035 - ((lv >= 4 ? .217 : lv >= 3 ? .201 : .194) * sXZ - .194) * Math.cos(.34) - .025 * (sY - 1);
    tier1Hoop.visible = lv >= 1;
    tier2Handles.visible = lv >= 2;
    tier3Ring.visible = lv >= 3;
    tier4Halo.visible = lv >= 4;

    const clamped = Math.max(0, Math.min(1, ratio));
    const activeCount = Math.ceil(clamped * sheaves.length);
    for (let i = 0; i < sheaves.length; i++) {
      const b = sheaves[i];
      b.visible = i < activeCount;
      if (b.visible) {
        const isTop = i === activeCount - 1;
        const frac = isTop ? Math.max(.48, (clamped * sheaves.length) - i) : 1;
        b.scale.setScalar(.88 + .22 * frac);
      }
    }
    greenTufts.visible = clamped < .85;
    const amp = sprinting ? .042 : .016;
    bodyGroup.rotation.z = Math.sin(bouncePhase) * amp;
    bodyGroup.position.y = baseY - (sY - 1) * .03 + Math.abs(Math.sin(bouncePhase)) * (sprinting ? .020 : .007);
  }

  return { root, mouthAnchor, setFill, baseScale };
}

/**
 * 构建工坊 360° 展台用的 3D 模型（装备 / 无人机 / 院景奇观微缩）
 */
export function buildShowcaseAsset(category, id, level = 0, templates = {}) {
  const root = new THREE.Group();
  if (category === 'equipment') {
    if (id === 'sickle' || id === 'planter' || id === 'waterer') {
      const kind = id === 'sickle' ? 'harvest' : id === 'planter' ? 'seed' : 'water';
      const tool = buildHandheldTool(kind, level);
      tool.group.position.set(0, 0, .14);
      if (id === 'sickle') tool.group.rotation.x = 1.02;
      root.add(tool.group);
    } else if (id === 'magnet') {
      const bp = createBambooBackpack({ meshTemplate: templates['song-bamboo-backpack'] || null });
      bp.setFill(Math.min(1, .25 + level * .2), 0, false, level);
      bp.root.position.set(0, .06, .18);
      if (level >= 1) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.24 + level * .02, .012, 6, 24), level >= 3 ? MATS.phoenixGold() : MATS.brass());
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, .1, -.2);
        bp.root.add(ring);
      }
      root.add(bp.root);
    } else if (id === 'tractor') {
      if (templates.tractor) {
        const clone = templates.tractor.clone(true);
        clone.traverse(n => { n.userData.sharedAsset = true; });
        clone.scale.setScalar(.24);
        clone.position.y = -.16;
        root.add(clone);
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(.42, .24, .62), new THREE.MeshStandardMaterial({ color: '#b55f42', roughness: .6 }));
        root.add(body);
      }
      if (level >= 1) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(.58 + level * .08, .08, .12), level >= 3 ? MATS.phoenixGold() : MATS.brass());
        bar.position.set(0, -.08, -.35);
        root.add(bar);
      }
    }
  } else if (category === 'drones') {
    const tpl = id === 'nectar' ? templates.companionDrone : templates.surveyDrone;
    if (tpl) {
      const clone = tpl.clone(true);
      clone.traverse(n => { n.userData.sharedAsset = true; });
      clone.scale.setScalar(id === 'nectar' ? .62 : .42);
      root.add(clone);
    } else {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, .1, 8), id === 'harvester' ? MATS.phoenixGold() : id === 'nectar' ? MATS.celadon() : MATS.bambooGreen());
      root.add(hull);
    }
  } else if (category === 'garden') {
    root.add(buildGardenModel(id, level, { preview: true, quality: 'high', templates }));
  } else if (category === 'estate') {
    const estateGlb = id === 'aqueduct' ? templates['arched-stone-bridge-9474cf'] : null;
    if (estateGlb) {
      const clone = estateGlb.clone(true);
      clone.traverse(n => { n.userData.sharedAsset = true; });
      root.add(clone);
    } else {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.06, .065, .64, 10), MATS.bambooGreen());
      pipe.rotation.z = .35;
      const splash = new THREE.Mesh(new THREE.TorusGeometry(.16, .02, 6, 18), MATS.waterDisc());
      splash.rotation.x = Math.PI / 2;
      splash.position.set(-.18, -.16, 0);
      root.add(pipe, splash);
    }
  }
  return root;
}

/**
 * 工坊内嵌「实时 3D 旋转实物展台」
 * - 复用单个轻量 WebGLRenderer 与单个离屏挂载 canvas，避免上下文泄漏
 * - 支持鼠标/触控横向 360° 自由拖拽检视与当前阶 vs 下一阶同台对比
 */
export function createWorkshopShowcase() {
  const canvas = document.createElement('canvas');
  canvas.id = 'ws-preview-canvas';
  canvas.width = 480;
  canvas.height = 300;
  canvas.setAttribute('aria-label', '农具实时 3D 实物展台');

  let renderer = null, environmentTarget = null;
  let glFailed = false;
  const sc = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(34, 480 / 300, .1, 25);
  cam.position.set(0, .75, 2.12);
  cam.lookAt(0, .02, 0);

  const hemi = new THREE.HemisphereLight('#fff8eb', '#8a806e', 1.05);
  const key = new THREE.DirectionalLight('#fff4df', 2.0);
  key.position.set(2.2, 3.4, 2.5);
  const rim = new THREE.DirectionalLight('#dce9ee', .85);
  rim.position.set(-2.4, 1.5, -1.8);
  sc.add(hemi, key, rim);

  const turntable = new THREE.Group();
  sc.add(turntable);

  // 温润胡桃木底座圆盘
  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(.64, .67, .06, 36),
    new THREE.MeshStandardMaterial({ color: '#796044', roughness: .76, metalness: 0 }),
  );
  baseDisc.position.y = -.24;
  const brassRim = new THREE.Mesh(
    new THREE.TorusGeometry(.645, .007, 6, 36),
    new THREE.MeshStandardMaterial({ color: '#d5a74e', metalness: .72, roughness: .26 }),
  );
  brassRim.rotation.x = Math.PI / 2;
  brassRim.position.y = -.21;
  turntable.add(baseDisc, brassRim);

  const stageGroup = new THREE.Group();
  turntable.add(stageGroup);

  const supportMaterial = new THREE.MeshStandardMaterial({ color: '#806746', roughness: .82 });
  const padMaterial = new THREE.MeshStandardMaterial({ color: '#3c4940', roughness: .96 });
  const supportGroups = [];
  for (let i = 0; i < 2; i++) {
    const support = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.BoxGeometry(.46, .024, .36), padMaterial);
    pad.position.y = -.193;
    support.add(pad);
    for (const x of [-.13, .13]) {
      const rest = new THREE.Mesh(new THREE.BoxGeometry(.044, .070, .24), supportMaterial);
      rest.position.set(x, -.146, 0);
      support.add(rest);
    }
    turntable.add(support);
    supportGroups.push(support);
  }
  let pivots = [];
  let rotY = -.48, dragging = false, lastX = 0, dirty = true, frameClock = 0;

  canvas.addEventListener('pointerdown', e => {
    dragging = true;
    lastX = e.clientX;
    dirty = true;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    rotY += (e.clientX - lastX) * .014;
    lastX = e.clientX;
    dirty = true;
  });
  const endDrag = () => { dragging = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  function ensureRenderer() {
    if (renderer || glFailed) return renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.innerWidth < 800 ? 1.25 : 1.5, window.devicePixelRatio || 1));
      renderer.setSize(480, 300, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      const studio = new THREE.Scene();
      studio.background = new THREE.Color('#b8b8ab');
      const room = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: '#b8b8ab', side: THREE.BackSide }));
      studio.add(room);
      for (const [x, y, z, width, height, strength] of [[-2.5, 2.8, 2.8, 3.5, 4.5, 3.2], [3.5, 1.2, 1.4, 2.3, 3.2, 1.8], [0, 2.5, -3, 3.5, 2, 1.6]]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(strength, strength * .97, strength * .89), side: THREE.DoubleSide }));
        panel.position.set(x, y, z);
        panel.lookAt(0, 0, 0);
        studio.add(panel);
      }
      const pmrem = new THREE.PMREMGenerator(renderer);
      environmentTarget = pmrem.fromScene(studio, .035, .1, 20);
      sc.environment = environmentTarget.texture;
      pmrem.dispose();
      studio.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
    } catch {
      glFailed = true;
    }
    return renderer;
  }

  const assetCache = new Map();
  const MAX_CACHE = 18;
  let builds = 0, disposals = 0;

  function disposeOwned(obj) {
    if (!obj) return;
    obj.traverse(node => {
      if (node.userData?.sharedAsset) return;
      if (node.geometry && typeof node.geometry.dispose === 'function') {
        node.geometry.dispose();
        disposals++;
      }
      const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      for (const m of mats) {
        if (m && typeof m.dispose === 'function') {
          m.dispose();
          disposals++;
        }
      }
    });
  }

  function getCachedAsset(category, id, level, templates) {
    const useTpl = (id === 'tractor' && templates.tractor)
      || (category === 'drones' && (templates.companionDrone || templates.surveyDrone))
      || (category === 'garden' && Boolean(templates['chinese-hexagonal-pavilion-09d04e'] || templates['camp-gate-2de13f'] || templates['chinese-zigzag-bridge-d8519e'] || templates['market-stall-94937d']))
      || (category === 'estate' && Boolean(templates['arched-stone-bridge-9474cf']));
    const key = `${category}:${id}:${level}:${useTpl ? 1 : 0}`;
    if (assetCache.has(key)) {
      const hit = assetCache.get(key);
      assetCache.delete(key);
      assetCache.set(key, hit);
      return hit;
    }
    const built = buildShowcaseAsset(category, id, level, templates);
    builds++;
    assetCache.set(key, built);
    if (assetCache.size > MAX_CACHE) {
      const oldestKey = assetCache.keys().next().value;
      const oldest = assetCache.get(oldestKey);
      assetCache.delete(oldestKey);
      if (oldest.parent !== stageGroup) disposeOwned(oldest);
    }
    return built;
  }

  function clearStage() {
    for (const pivot of pivots) {
      while (pivot.children.length) pivot.remove(pivot.children[0]);
      stageGroup.remove(pivot);
    }
    pivots = [];
  }

  function show({ category, id, currentLevel = 0, nextLevel = null, templates = {} }) {
    clearStage();
    rotY = -.48;
    dirty = true;
    const compare = nextLevel !== null && nextLevel !== undefined && ['equipment', 'garden'].includes(category);
    const models = compare
      ? [getCachedAsset(category, id, currentLevel, templates), getCachedAsset(category, id, nextLevel, templates)]
      : [getCachedAsset(category, id, currentLevel, templates)];
    const bounds = models.map(model => {
      model.scale.setScalar(1);
      model.position.set(0, 0, 0);
      model.rotation.set(0, 0, 0);
      model.updateMatrixWorld(true);
      const bound = new THREE.Box3(), part = new THREE.Box3();
      model.traverseVisible(node => {
        if (!node.isMesh || !node.geometry) return;
        if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
        part.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
        bound.union(part);
      });
      return bound;
    });
    const maximum = new THREE.Vector3();
    for (const bound of bounds) maximum.max(bound.getSize(new THREE.Vector3()));
    const footprint = compare ? .53 : .86;
    const fit = Math.min(footprint / Math.max(.1, Math.hypot(maximum.x, maximum.z)), .72 / Math.max(.1, maximum.y));
    supportGroups.forEach((support, i) => {
      support.visible = category !== 'garden' && i < models.length;
      support.position.x = compare ? (i === 0 ? -.31 : .31) : 0;
      support.scale.set(compare ? 1 : 1.55, 1, compare ? 1 : 1.4);
      support.rotation.y = rotY;
    });
    models.forEach((model, i) => {
      const center = bounds[i].getCenter(new THREE.Vector3());
      model.scale.setScalar(fit);
      model.position.set(-center.x * fit, (category === 'garden' ? -.20 : -.110) - bounds[i].min.y * fit, -center.z * fit);
      const pivot = new THREE.Group();
      pivot.position.x = compare ? (i === 0 ? -.31 : .31) : 0;
      pivot.rotation.y = rotY;
      pivot.add(model);
      stageGroup.add(pivot);
      pivots.push(pivot);
    });
  }

  function disposeAll() {
    clearStage();
    for (const entry of assetCache.values()) disposeOwned(entry);
    assetCache.clear();
    sc.environment = null;
    environmentTarget?.dispose();
    environmentTarget = null;
    renderer?.dispose();
    renderer = null;
  }

  function mount(hostEl) {
    if (!hostEl) return;
    if (canvas.parentElement !== hostEl) {
      hostEl.innerHTML = '';
      hostEl.appendChild(canvas);
    }
    ensureRenderer();
    dirty = true;
    if (glFailed) {
      hostEl.innerHTML = '<div class="ws-stage-fallback">实物展台已就绪 · 点击卡片切换检视</div>';
    }
  }

  function step(dt) {
    if (!canvas.isConnected || !canvas.getClientRects().length) return;
    frameClock += dt;
    if (frameClock < 1 / 30) return;
    frameClock %= 1 / 30;
    if (!dirty && !dragging) return;
    pivots.forEach(pivot => { pivot.rotation.y = rotY; });
    supportGroups.forEach(support => { support.rotation.y = rotY; });
    const r = ensureRenderer();
    if (r) r.render(sc, cam);
    dirty = false;
  }

  return { mount, show, step, disposeAll, getStats: () => ({ cacheSize: assetCache.size, builds, disposals }), canvas };
}
