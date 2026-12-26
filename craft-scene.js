import * as THREE from 'three';
import { GARDEN_SITES } from './map.js';
import { ensureCraftState, visitorBondInfo, getSolarCaravan } from './rules.js';

// 3D 晒场动态晾晒竹匾、茶寮热茶蒸汽与炭炉、4 位漫步访客立绘人物、节气天气商队

const VISITOR_ROUTES = [
  {
    id: 'swordsman', name: '沈青崖', title: '游方剑客',
    robe: '#495a63', trim: '#c7b897', sash: '#8a3d33', hat: '#bfa26b', prop: 'sword',
    waypoints: [[-9.2, 19.6], [-4.1, 18.2], [-6.8, 16.0], [-10.8, 17.4]],
    speed: 0.72,
  },
  {
    id: 'painter', name: '林溪月', title: '采风画师',
    robe: '#7da19c', trim: '#efe6d0', sash: '#c48367', hair: '#2c2725', prop: 'scroll',
    waypoints: [[12.8, 15.2], [18.2, 15.4], [17.8, 19.2], [12.4, 18.6]],
    speed: 0.64,
  },
  {
    id: 'merchant', name: '陆羽客', title: '南渡茶商',
    robe: '#7d533c', trim: '#e0c079', sash: '#3e5348', hat: '#3d3028', prop: 'fan',
    waypoints: [[5.2, -13.8], [9.8, -13.6], [11.2, -11.2], [6.4, -11.4]],
    speed: 0.68,
  },
  {
    id: 'herbalist', name: '顾青筠', title: '江南药师',
    robe: '#5e8466', trim: '#e7dec5', sash: '#a78d57', hair: '#2a2420', prop: 'basket',
    waypoints: [[-1.0, 22.8], [-5.8, 22.6], [-6.2, 26.2], [-1.2, 26.0]],
    speed: 0.62,
  },
];

export const CARAVAN_POS = { x: 1.6, z: -33.2 };

function makeSoftParticleTex(innerColor, outerColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.5, outerColor);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNameplateSprite(name, subtitle, badgeText = '', highlight = false, sealChar = '客') {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 148;
  const ctx = canvas.getContext('2d');
  const draw = (badge, star) => {
    ctx.clearRect(0, 0, 512, 148);
    // 宋式黑漆鎏金木牌底板
    const bg = ctx.createLinearGradient(0, 14, 0, 134);
    bg.addColorStop(0, 'rgba(31, 26, 20, 0.88)');
    bg.addColorStop(1, 'rgba(20, 17, 13, 0.90)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(18, 14, 476, 120, 10);
    ctx.fill();

    // 外框鎏金细线与内框回纹角饰
    const gold = star ? '#e2be76' : 'rgba(210, 184, 132, 0.72)';
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(18, 14, 476, 120, 10);
    ctx.stroke();

    ctx.strokeStyle = star ? 'rgba(226, 190, 118, 0.42)' : 'rgba(210, 184, 132, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(26, 22, 460, 104, 6);
    ctx.stroke();

    // 四角云纹短折饰
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2;
    for (const [cx, cy, sx, sy] of [[32, 28, 1, 1], [480, 28, -1, 1], [32, 120, 1, -1], [480, 120, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * 12);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * 12, cy);
      ctx.stroke();
    }

    // 左侧朱砂小印
    ctx.fillStyle = star ? '#b8422f' : '#963b2d';
    ctx.beginPath();
    ctx.roundRect(44, 44, 58, 58, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 234, 210, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#f8f0df';
    ctx.font = '700 32px "Songti SC","Noto Serif SC","PingFang SC",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sealChar, 73, 74);

    // 竖向淡金分隔线
    ctx.strokeStyle = 'rgba(216, 190, 136, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(118, 38);
    ctx.lineTo(118, 110);
    ctx.stroke();

    // 主名与副题
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f7efe0';
    ctx.font = '600 38px "Songti SC","Noto Serif SC","PingFang SC",serif';
    ctx.fillText(name, 136, 68);
    if (star) {
      ctx.fillStyle = '#ebc46e';
      ctx.font = '600 22px "PingFang SC","Noto Sans SC",sans-serif';
      ctx.fillText('◆ 可赠礼', 368, 64);
    }

    ctx.fillStyle = '#d3c19b';
    ctx.font = '500 24px "PingFang SC","Noto Sans SC",sans-serif';
    ctx.fillText(badge ? `${subtitle} · ${badge}` : subtitle, 136, 108);
  };
  draw(badgeText, highlight);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.72, 0.50, 1);
  sprite.userData.redraw = (badge, star) => {
    draw(badge, star);
    tex.needsUpdate = true;
  };
  return sprite;
}

function makeBannerTexture(charText, bgHex, borderHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 240);
  ctx.fillStyle = '#f8f2e2';
  ctx.font = '700 66px "Songti SC","PingFang SC",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...charText];
  if (chars.length === 1) {
    ctx.fillText(chars[0], 64, 128);
  } else {
    ctx.font = '700 48px "Songti SC","PingFang SC",serif';
    chars.slice(0, 2).forEach((ch, i) => ctx.fillText(ch, 64, 82 + i * 92));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStylizedVisitor(cfg) {
  const root = new THREE.Group();
  root.name = `Visitor_${cfg.id}`;

  const matRobe = new THREE.MeshStandardMaterial({ color: cfg.robe, roughness: 0.85 });
  const matTrim = new THREE.MeshStandardMaterial({ color: cfg.trim, roughness: 0.8 });
  const matSash = new THREE.MeshStandardMaterial({ color: cfg.sash, roughness: 0.78 });
  const matSkin = new THREE.MeshStandardMaterial({ color: '#efd2b5', roughness: 0.72 });
  const matHair = new THREE.MeshStandardMaterial({ color: cfg.hair || '#2a2523', roughness: 0.8 });
  const matBoot = new THREE.MeshStandardMaterial({ color: '#39322b', roughness: 0.9 });

  const body = new THREE.Group();
  root.add(body);

  // Lower robe skirt + legs
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.30, 0.72, 12), matRobe);
  skirt.position.y = 0.44;
  skirt.castShadow = true;
  body.add(skirt);

  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.312, 0.08, 12), matTrim);
  hem.position.y = 0.12;
  body.add(hem);

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.18, 4, 8), matBoot);
  leftLeg.position.set(-0.09, 0.12, 0);
  body.add(leftLeg);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.09;
  body.add(rightLeg);

  // Upper torso + collar + waist sash
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.50, 12), matRobe);
  torso.position.y = 1.02;
  torso.castShadow = true;
  body.add(torso);

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.10, 12), matSash);
  sash.position.y = 0.82;
  body.add(sash);

  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.02), matSash);
  ribbon.position.set(0.11, 0.62, 0.17);
  body.add(ribbon);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.032, 6, 12), matTrim);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.26;
  body.add(collar);

  // Sleeved arms
  const armGeo = new THREE.CylinderGeometry(0.055, 0.085, 0.44, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.22, 1.22, 0);
  const leftSleeve = new THREE.Mesh(armGeo, matRobe);
  leftSleeve.position.y = -0.20;
  leftSleeve.castShadow = true;
  leftArm.add(leftSleeve);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), matSkin);
  leftHand.position.y = -0.43;
  leftArm.add(leftHand);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.22, 1.22, 0);
  const rightSleeve = new THREE.Mesh(armGeo, matRobe);
  rightSleeve.position.y = -0.20;
  rightSleeve.castShadow = true;
  rightArm.add(rightSleeve);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), matSkin);
  rightHand.position.y = -0.43;
  rightArm.add(rightHand);
  body.add(rightArm);

  // Head + hair bun + optional hat
  const head = new THREE.Group();
  head.position.y = 1.44;
  body.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 12), matSkin);
  face.castShadow = true;
  head.add(face);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), matHair);
  hairCap.position.y = 0.02;
  head.add(hairCap);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), matHair);
  bun.position.set(0, 0.16, -0.04);
  head.add(bun);

  // Character signature props
  if (cfg.prop === 'sword') {
    const hatMat = new THREE.MeshStandardMaterial({ color: cfg.hat, roughness: 0.85 });
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.18, 16), hatMat);
    hat.position.y = 0.14;
    hat.castShadow = true;
    head.add(hat);
    const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.96, 8), new THREE.MeshStandardMaterial({ color: '#3b2d24', roughness: 0.7 }));
    scabbard.position.set(-0.04, 1.05, -0.21);
    scabbard.rotation.z = 0.48;
    body.add(scabbard);
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), new THREE.MeshStandardMaterial({ color: '#d7b56d', metalness: 0.4, roughness: 0.5 }));
    hilt.position.set(0.24, 1.51, -0.21);
    hilt.rotation.z = 0.48;
    body.add(hilt);
  } else if (cfg.prop === 'scroll') {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 6), new THREE.MeshStandardMaterial({ color: '#9ed2be', roughness: 0.4 }));
    pin.position.set(0, 0.17, -0.04);
    pin.rotation.z = Math.PI / 2;
    head.add(pin);
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 10), new THREE.MeshStandardMaterial({ color: '#f2e8cf', roughness: 0.8 }));
    scroll.rotation.x = Math.PI / 2;
    scroll.position.set(0, -0.43, 0.08);
    rightArm.add(scroll);
  } else if (cfg.prop === 'fan') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: cfg.hat, roughness: 0.8 }));
    cap.position.y = 0.13;
    head.add(cap);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.02, 0.015, 10, 1, false, 0, Math.PI * 0.72), new THREE.MeshStandardMaterial({ color: '#f3e5c2', roughness: 0.7 }));
    fan.rotation.x = Math.PI / 2;
    fan.position.set(0.02, -0.42, 0.12);
    rightArm.add(fan);
  } else if (cfg.prop === 'basket') {
    const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.38, 10), new THREE.MeshStandardMaterial({ color: '#b48d55', roughness: 0.9 }));
    pack.position.set(0, 1.04, -0.24);
    pack.castShadow = true;
    body.add(pack);
    const herb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), new THREE.MeshStandardMaterial({ color: '#6da165', roughness: 0.85 }));
    herb.position.set(0, 1.25, -0.24);
    body.add(herb);
  }

  const nameplate = makeNameplateSprite(cfg.name, cfg.title, '素昧', false, '客');
  nameplate.position.set(0, 2.08, 0);
  root.add(nameplate);

  return { root, body, leftArm, rightArm, leftLeg, rightLeg, ribbon, nameplate };
}

function buildCaravanCart() {
  const group = new THREE.Group();
  group.name = 'SolarWeatherCaravan';

  const woodMat = new THREE.MeshStandardMaterial({ color: '#6f4c30', roughness: 0.85 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#452e1d', roughness: 0.88 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#d8ceb4', roughness: 0.9, side: THREE.DoubleSide });
  const crateMat = new THREE.MeshStandardMaterial({ color: '#a87d4b', roughness: 0.85 });
  const jarMat = new THREE.MeshStandardMaterial({ color: '#5b8a7d', roughness: 0.45, metalness: 0.1 });

  // Cart bed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 1.05), woodMat);
  bed.position.y = 0.56;
  bed.castShadow = true;
  bed.receiveShadow = true;
  group.add(bed);

  // Side rails
  for (const z of [-0.48, 0.48]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 0.06), darkWood);
    rail.position.set(0, 0.74, z);
    rail.castShadow = true;
    group.add(rail);
  }

  // Spoked wooden wheels with bronze hubs
  const wheelGeo = new THREE.TorusGeometry(0.42, 0.045, 8, 20);
  const spokeGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.78, 6);
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#8f7245', metalness: 0.42, roughness: 0.48 });
  for (const x of [-0.52, 0.52]) {
    for (const z of [-0.58, 0.58]) {
      const wheel = new THREE.Group();
      wheel.position.set(x, 0.44, z);
      const rim = new THREE.Mesh(wheelGeo, darkWood);
      rim.castShadow = true;
      wheel.add(rim);
      for (let s = 0; s < 4; s++) {
        const spoke = new THREE.Mesh(spokeGeo, woodMat);
        spoke.rotation.z = (s * Math.PI) / 4;
        wheel.add(spoke);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.13, 10), bronzeMat);
      hub.rotation.x = Math.PI / 2;
      wheel.add(hub);
      group.add(wheel);
    }
  }

  // Arched canopy posts + bamboo ribs + cloth roof
  for (const x of [-0.76, 0.76]) {
    for (const z of [-0.46, 0.46]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 1.32, 8), darkWood);
      post.position.set(x, 1.22, z);
      post.castShadow = true;
      group.add(post);
    }
  }
  const ribGeo = new THREE.TorusGeometry(0.625, 0.016, 6, 16, Math.PI * 0.9);
  for (const rx of [-0.88, -0.30, 0.30, 0.88]) {
    const rib = new THREE.Mesh(ribGeo, darkWood);
    rib.position.set(rx, 1.62, 0);
    rib.rotation.y = Math.PI / 2;
    rib.rotation.z = Math.PI * 0.05;
    group.add(rib);
  }
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.82, 14, 1, true, -Math.PI * 0.45, Math.PI * 0.9), canopyMat);
  canopy.rotation.z = Math.PI / 2;
  canopy.position.y = 1.62;
  canopy.castShadow = true;
  group.add(canopy);

  // Primitive fallback cargo (replaced by real SimReady/Polyfork GLBs once loaded)
  const cargoFallback = new THREE.Group();
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.44), crateMat);
  c1.position.set(-0.36, 0.81, -0.14);
  c1.castShadow = true;
  cargoFallback.add(c1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.42), crateMat);
  c2.position.set(0.28, 0.79, 0.16);
  c2.castShadow = true;
  cargoFallback.add(c2);
  for (const [jx, jz] of [[0.34, -0.22], [-0.28, 0.24]]) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.30, 10), jarMat);
    jar.position.set(jx, 0.78, jz);
    cargoFallback.add(jar);
  }
  group.add(cargoFallback);

  // Tall bamboo pole + swaying calligraphy banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 2.85, 8), new THREE.MeshStandardMaterial({ color: '#8f9b5e', roughness: 0.8 }));
  pole.position.set(0.84, 1.42, -0.46);
  group.add(pole);
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), darkWood);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(1.12, 2.74, -0.46);
  group.add(crossbar);

  const bannerTextures = {
    sunTea: makeBannerTexture('茶商', '#8a5a36', '#e6c678'),
    rainHerb: makeBannerTexture('采药', '#456f5c', '#c6dec3'),
    mangzhongFair: makeBannerTexture('大集', '#9e352a', '#f2cf7e'),
  };
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTextures.sunTea, roughness: 0.85, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.92), bannerMat);
  banner.position.set(1.12, 2.26, -0.46);
  group.add(banner);

  // Hanging lantern (fallback replaced by real Polyfork farm-lantern GLB when ready)
  const lanternMat = new THREE.MeshStandardMaterial({ color: '#f6d48a', emissive: '#e59a3a', emissiveIntensity: 0.4, roughness: 0.6 });
  const lanternFallback = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), lanternMat);
  lanternFallback.scale.set(0.95, 1.2, 0.95);
  lanternFallback.position.set(-0.92, 1.72, 0.42);
  group.add(lanternFallback);

  const nameplate = makeNameplateSprite('江南茶商队', '晴日商队', '按 R 交易', true, '商');
  nameplate.position.set(0, 2.68, 0);
  group.add(nameplate);

  return { group, banner, bannerMat, bannerTextures, lanternMat, nameplate, cargoFallback, lanternFallback };
}

export function createCraftScene(parent, light) {
  const root = new THREE.Group();
  root.name = 'CraftDynamicScene';
  parent.add(root);

  const steamTex = makeSoftParticleTex('rgba(255,252,244,0.75)', 'rgba(244,240,228,0.22)');
  const sparkTex = makeSoftParticleTex('rgba(255,232,148,0.92)', 'rgba(235,190,92,0.26)');

  // 1. Harvest Court Dynamic Drying Trays & Sun-Aroma Particles
  const courtSite = GARDEN_SITES.harvestCourt;
  const courtFx = new THREE.Group();
  courtFx.position.set(courtSite.x, courtSite.y, courtSite.z);
  root.add(courtFx);

  const trayRimMat = new THREE.MeshStandardMaterial({ color: '#b48d4d', roughness: 0.86 });
  const moundMat = new THREE.MeshStandardMaterial({ color: '#e8bd56', roughness: 0.82 });
  const dryingTrays = new THREE.Group();
  courtFx.add(dryingTrays);

  const trayCenters = [[-0.85, 0.12], [0.85, 0.12], [0, 0.56]];
  const plumNuggets = [];
  for (const [tx, tz] of trayCenters) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 8, 22), trayRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(tx, 0.11, tz);
    dryingTrays.add(rim);

    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.49, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), moundMat);
    mound.scale.set(1, 0.24, 0.82);
    mound.position.set(tx, 0.08, tz);
    dryingTrays.add(mound);

    // Extra plum nuggets shown when drying candiedPlum
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const plum = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshStandardMaterial({ color: '#7ea85a', roughness: 0.45 }));
      plum.position.set(tx + Math.cos(a) * 0.25, 0.16, tz + Math.sin(a) * 0.20);
      dryingTrays.add(plum);
      plumNuggets.push(plum);
    }
  }

  const aromaSprites = [];
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, opacity: 0, depthWrite: false }));
    sp.scale.set(0.28, 0.28, 1);
    sp.userData = {
      baseX: (i % 2 === 0 ? -0.85 : 0.85) + (Math.sin(i * 3.1) * 0.45),
      baseZ: 0.12 + Math.cos(i * 2.4) * 0.35,
      phase: (i / 14) * Math.PI * 2,
      speed: 0.45 + (i % 4) * 0.12,
    };
    courtFx.add(sp);
    aromaSprites.push(sp);
  }

  // 2. Tea Pavilion Steam, Glowing Brazier & Table Gift/Banquet Props
  const teaSite = GARDEN_SITES.teaPavilion;
  const teaFx = new THREE.Group();
  teaFx.position.set(teaSite.x, teaSite.y, teaSite.z);
  root.add(teaFx);

  const emberMat = new THREE.MeshStandardMaterial({ color: '#ff6c2c', emissive: '#ff4f14', emissiveIntensity: 1.4, roughness: 0.4 });
  const emberBed = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10), emberMat);
  emberBed.position.set(1.07, 0.43, 0.82);
  teaFx.add(emberBed);

  // Lacquered Plum Gift Jar on stone table
  const giftBoxProp = new THREE.Group();
  const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.24, 12), new THREE.MeshStandardMaterial({ color: '#8f3028', roughness: 0.42 }));
  jarBody.position.set(0.04, 0.84, 0.22);
  giftBoxProp.add(jarBody);
  const jarCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.06, 10), new THREE.MeshStandardMaterial({ color: '#d7b46a', roughness: 0.5 }));
  jarCap.position.set(0.04, 0.98, 0.22);
  giftBoxProp.add(jarCap);
  teaFx.add(giftBoxProp);

  // Tiered Seasonal Banquet Box on stone table
  const banquetProp = new THREE.Group();
  const boxLower = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.28), new THREE.MeshStandardMaterial({ color: '#7a2620', roughness: 0.45 }));
  boxLower.position.set(0.02, 0.79, 0.14);
  banquetProp.add(boxLower);
  const boxUpper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.24), new THREE.MeshStandardMaterial({ color: '#c99f54', roughness: 0.42 }));
  boxUpper.position.set(0.02, 0.91, 0.14);
  banquetProp.add(boxUpper);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: '#3b2518', roughness: 0.7 }));
  handle.position.set(0.02, 0.96, 0.14);
  banquetProp.add(handle);
  teaFx.add(banquetProp);

  const steamSprites = [];
  for (let i = 0; i < 16; i++) {
    const isBrazier = i >= 9;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }));
    sp.userData = {
      originX: isBrazier ? 1.07 : -0.16,
      originY: isBrazier ? 0.66 : 0.92,
      originZ: isBrazier ? 0.82 : 0.10,
      phase: (i / 16) * Math.PI * 2,
      speed: 0.36 + (i % 4) * 0.09,
      isBrazier,
    };
    teaFx.add(sp);
    steamSprites.push(sp);
  }

  // 3. Strolling 3D Visitors (independent Polyfork character rigs + bespoke signature props)
  const VISITOR_PALETTES = {
    swordsman: {
      baseModel: 'npc-swordsman', nativeOutfit: true, scale: [0.98, 1.02, 0.98],
    },
    painter: {
      baseModel: 'npc-painter', nativeOutfit: true, scale: [0.92, 0.94, 0.92],
    },
    merchant: {
      baseModel: 'npc-merchant', nativeOutfit: true, scale: [1.02, 1.00, 1.02],
    },
    herbalist: {
      baseModel: 'npc-herbalist', nativeOutfit: true, scale: [0.95, 0.96, 0.95],
    },
  };

  function attachVisitorSignatureProps(actor, cfg, pal = {}) {
    if (cfg.prop === 'sword' && actor.spine2) {
      const scabbard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.018, 0.96, 8),
        new THREE.MeshStandardMaterial({ color: '#3b2d24', roughness: 0.7 })
      );
      scabbard.position.set(-0.04, 0.04, -0.17);
      scabbard.rotation.z = 0.52;
      actor.spine2.add(scabbard);
      const hilt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: '#d7b56d', metalness: 0.42, roughness: 0.48 })
      );
      hilt.position.set(0.24, 0.48, -0.17);
      hilt.rotation.z = 0.52;
      actor.spine2.add(hilt);
    } else if (cfg.prop === 'scroll') {
      if (actor.rightHand) {
        const scroll = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.028, 0.36, 10),
          new THREE.MeshStandardMaterial({ color: '#f2e8cf', roughness: 0.8 })
        );
        scroll.rotation.z = Math.PI / 2;
        scroll.position.set(0.04, 0.04, 0.05);
        actor.rightHand.add(scroll);
      }
    } else if (cfg.prop === 'fan') {
      if (actor.spine2) {
        const pouch = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 10, 8),
          new THREE.MeshStandardMaterial({ color: '#c99b4a', roughness: 0.55 })
        );
        pouch.scale.set(0.9, 1.15, 0.75);
        pouch.position.set(-0.18, -0.18, 0.08);
        actor.spine2.add(pouch);
      }
      if (actor.rightHand) {
        const fan = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.02, 0.014, 10, 1, false, 0, Math.PI * 0.72),
          new THREE.MeshStandardMaterial({ color: '#f3e5c2', roughness: 0.7 })
        );
        fan.rotation.x = Math.PI / 2;
        fan.position.set(0.04, 0.02, 0.08);
        actor.rightHand.add(fan);
      }
    } else if (cfg.prop === 'basket') {
      if (actor.spine2) {
        const pack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.11, 0.38, 10),
          new THREE.MeshStandardMaterial({ color: '#b48d55', roughness: 0.9 })
        );
        pack.position.set(0, 0.05, -0.20);
        pack.castShadow = true;
        actor.spine2.add(pack);
        const herb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.11, 0),
          new THREE.MeshStandardMaterial({ color: '#6da165', roughness: 0.85 })
        );
        herb.position.set(0, 0.25, -0.20);
        actor.spine2.add(herb);
        const gourd = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 8, 8),
          new THREE.MeshStandardMaterial({ color: '#cfa052', roughness: 0.5 })
        );
        gourd.scale.set(0.85, 1.35, 0.85);
        gourd.position.set(0.17, -0.16, 0.06);
        actor.spine2.add(gourd);
      }
      if (actor.leftHand) {
        const bundle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.025, 0.035, 0.24, 8),
          new THREE.MeshStandardMaterial({ color: '#5b8f54', roughness: 0.85 })
        );
        bundle.rotation.z = Math.PI / 2.4;
        bundle.position.set(-0.04, 0.03, 0.04);
        actor.leftHand.add(bundle);
      }
    }
  }

  const VISITOR_SOCIAL_LINES = {
    swordsman: {
      greet: '沈青崖抱拳回礼：「阁下风骨不俗，芒种麦香满野，正宜共饮一盏！」',
      wave: '沈青崖轻扶斗笠颔首：「南风劲起，田事辛劳，愿君丰岁无忧。」',
    },
    painter: {
      greet: '林溪月敛袖还礼：「见君于金麦之间，这般田园气象最宜入画。」',
      wave: '林溪月含笑举卷致意：「方才正摹得一幅晚照麦浪，多谢相迎！」',
    },
    merchant: {
      greet: '陆羽客折扇拱手：「贵庄风物精良，今日相逢，定当以厚礼相待！」',
      wave: '陆羽客摇扇朗笑：「好风好日，新麦新茶正当时节！」',
    },
    herbalist: {
      greet: '顾青筠浅福回礼：「芒种湿热渐起，劳作之余切记饮一盏青梅生津。」',
      wave: '顾青筠扬手轻笑：「溪畔药草长势正旺，愿君身安体健。」',
    },
  };

  const visitors = VISITOR_ROUTES.map((cfg, idx) => {
    const mesh = buildStylizedVisitor(cfg);
    const [sx, sz] = cfg.waypoints[0];
    mesh.root.position.set(sx, 0, sz);
    root.add(mesh.root);
    return {
      cfg,
      mesh,
      rigActor: null,
      wpIndex: 1 % cfg.waypoints.length,
      pauseTimer: idx * 1.4,
      yaw: 0,
      walkPhase: idx * 1.7,
      lastBadgeKey: '',
      reactKind: '',
      reactTimer: 0,
      reactDur: 1.55,
    };
  });

  // 4. Solar / Weather Caravan
  const caravan = buildCaravanCart();
  caravan.group.position.set(CARAVAN_POS.x, 0, CARAVAN_POS.z);
  caravan.group.rotation.y = 0.28;
  root.add(caravan.group);
  let lastCaravanId = '';
  let assetsAttached = false;

  async function attachAssets(assets) {
    if (assetsAttached || !assets) return;
    assetsAttached = true;
    const tpl = assets.templates || {};

    // Replace caravan cargo & lantern with real SimReady/Polyfork GLBs
    const cargoSpecs = [
      ['kete-reed-basket-6ca36c', [-0.42, 0.63, -0.14], 0.44, 0.35],
      ['wooden-barrel-6afab0', [0.32, 0.63, 0.16], 0.42, 0.2],
      ['hemp-grain-sack-f91edc', [-0.02, 0.63, -0.18], 0.44, 1.1],
      ['clay-wine-jar-8eea26', [0.34, 0.63, -0.22], 0.42, 0.4],
      ['clay-wine-jar-8eea26', [-0.30, 0.63, 0.24], 0.36, 1.8],
    ];
    let cargoCount = 0;
    for (const [id, [cx, cy, cz], sc, rotY] of cargoSpecs) {
      const src = tpl[id];
      if (!src) continue;
      const item = src.clone(true);
      item.position.set(cx, cy, cz);
      item.scale.setScalar(sc);
      item.rotation.y = rotY;
      item.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      caravan.group.add(item);
      cargoCount++;
    }
    if (cargoCount > 0 && caravan.cargoFallback) caravan.cargoFallback.visible = false;

    const lanternSrc = tpl['farm-lantern-747dc8'];
    if (lanternSrc) {
      const realLantern = lanternSrc.clone(true);
      realLantern.position.set(-0.92, 1.56, 0.42);
      realLantern.scale.setScalar(0.46);
      realLantern.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      caravan.group.add(realLantern);
      if (caravan.lanternFallback) caravan.lanternFallback.visible = false;
    }

    // Upgrade 4 strolling visitors to real skeletally rigged GLB characters in bespoke Song robes
    if (typeof assets.createVisitorActor === 'function') {
      await Promise.allSettled(visitors.map(async v => {
        const pal = VISITOR_PALETTES[v.cfg.id] || {};
        const actor = await assets.createVisitorActor(pal);
        if (!actor) return;
        const [sx, sy, sz] = pal.scale || [0.96, 0.96, 0.96];
        actor.root.scale.set(sx, sy, sz);
        v.mesh.root.add(actor.root);
        v.mesh.body.visible = false;
        v.mesh.nameplate.position.y = 2.02 * sy + 0.22;
        attachVisitorSignatureProps(actor, v.cfg, pal);
        v.rigActor = actor;
      }));
    }
  }

  const DRY_COLORS = {
    fragrantGrain: '#e8bd56',
    roastedWheatTea: '#9e6835',
    candiedPlum: '#7b9c54',
  };

  function update(dt, elapsed, data, weather, playerPos, camera, hideLabels = false) {
    const c = ensureCraftState(data);
    const today = Math.floor((data.time || 0) / 420);
    const courtLv = data?.garden?.harvestCourt || 0;
    const teaLv = data?.garden?.teaPavilion || 0;
    const camPos = camera?.position || playerPos;

    // --- A. Drying Court 3D Trays & Aroma (distance-culled beyond 42m) ---
    const isDrying = courtLv >= 1 && c.dryingBatch.output > 0;
    dryingTrays.visible = isDrying;
    if (isDrying) {
      const gId = c.dryingBatch.goodId || 'fragrantGrain';
      moundMat.color.set(DRY_COLORS[gId] || DRY_COLORS.fragrantGrain);
      const showPlums = gId === 'candiedPlum';
      for (const p of plumNuggets) p.visible = showPlums;
    }
    const courtDistSq = camPos
      ? (camPos.x - courtSite.x) ** 2 + (camPos.z - courtSite.z) ** 2
      : 0;
    const courtNear = isDrying && courtDistSq < 1764;
    for (const sp of aromaSprites) {
      if (!courtNear) { sp.material.opacity = 0; continue; }
      const t = ((elapsed * sp.userData.speed + sp.userData.phase) % 1);
      sp.position.set(
        sp.userData.baseX + Math.sin(elapsed * 1.6 + sp.userData.phase) * 0.14,
        0.16 + t * 0.95,
        sp.userData.baseZ + Math.cos(elapsed * 1.3 + sp.userData.phase) * 0.10,
      );
      sp.material.opacity = Math.sin(t * Math.PI) * 0.72;
      const sc = 0.18 + t * 0.20;
      sp.scale.set(sc, sc, 1);
    }

    // --- B. Tea Pavilion Steam, Brazier & Props (distance-culled beyond 42m) ---
    const isBrewing = teaLv >= 1 && c.brewingBatch.output > 0;
    const gatheredToday = teaLv >= 2 && c.gatheringDay === today;
    const teaDistSq = camPos
      ? (camPos.x - teaSite.x) ** 2 + (camPos.z - teaSite.z) ** 2
      : 0;
    const teaNear = teaDistSq < 1764;
    emberBed.visible = teaLv >= 1 && (isBrewing || gatheredToday);
    if (emberBed.visible && teaNear) {
      emberMat.emissiveIntensity = 1.1 + Math.sin(elapsed * 6.2) * 0.45;
    }
    giftBoxProp.visible = teaLv >= 1 && (isBrewing && c.brewingBatch.goodId === 'plumGiftBox' || c.plumGiftBox > 0);
    banquetProp.visible = teaLv >= 2 && (gatheredToday || (isBrewing && c.brewingBatch.goodId === 'seasonalBanquet') || c.seasonalBanquet > 0);

    for (const sp of steamSprites) {
      const active = teaNear && teaLv >= 1 && (!sp.userData.isBrazier || isBrewing || gatheredToday);
      if (!active) { sp.material.opacity = 0; continue; }
      const speedMul = (isBrewing || gatheredToday) ? 1.35 : 0.78;
      const t = ((elapsed * sp.userData.speed * speedMul + sp.userData.phase) % 1);
      sp.position.set(
        sp.userData.originX + Math.sin(elapsed * 1.4 + sp.userData.phase) * (0.06 + t * 0.16),
        sp.userData.originY + t * ((isBrewing || gatheredToday) ? 1.15 : 0.75),
        sp.userData.originZ + Math.cos(elapsed * 1.1 + sp.userData.phase) * (0.05 + t * 0.12),
      );
      const peak = (isBrewing || gatheredToday) ? 0.52 : 0.28;
      sp.material.opacity = Math.sin(t * Math.PI) * peak;
      const sc = 0.22 + t * 0.44;
      sp.scale.set(sc, sc, 1);
    }

    // --- C. Strolling 3D Visitors ---
    const giftedToday = c.giftedDay === today ? c.giftedIds : [];
    const hasAnyGood = (c.fragrantGrain + c.roastedWheatTea + c.candiedPlum + c.teaPastry + c.plumGiftBox + c.seasonalBanquet) > 0;
    for (const v of visitors) {
      const pos = v.mesh.root.position;
      const distPlayer = playerPos ? Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) : 99;
      const camDistSq = camPos ? (camPos.x - pos.x) ** 2 + (camPos.z - pos.z) ** 2 : 0;
      let moving = false;

      if (v.reactTimer > 0) {
        v.reactTimer = Math.max(0, v.reactTimer - dt);
        if (v.reactTimer <= 0) v.reactKind = '';
      }
      if ((distPlayer < 3.6 || v.reactTimer > 0) && playerPos) {
        // Politely pause & face the player
        const targetYaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
        let diff = targetYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.yaw += diff * Math.min(1, dt * (v.reactTimer > 0 ? 7.5 : 4.5));
      } else if (v.pauseTimer > 0) {
        v.pauseTimer -= dt;
      } else {
        const [tx, tz] = v.cfg.waypoints[v.wpIndex];
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.28) {
          v.wpIndex = (v.wpIndex + 1) % v.cfg.waypoints.length;
          v.pauseTimer = 2.6 + (v.wpIndex % 3) * 1.4;
        } else {
          moving = true;
          const step = Math.min(dist, v.cfg.speed * dt);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - v.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          v.yaw += diff * Math.min(1, dt * 5.0);
        }
      }
      v.mesh.root.rotation.y = v.yaw;

      const reactPayload = v.reactTimer > 0 && v.reactKind
        ? { kind: v.reactKind, phase: 1 - v.reactTimer / Math.max(0.01, v.reactDur) }
        : null;
      if (v.rigActor) {
        v.rigActor.step(dt, moving, v.cfg.speed, camDistSq, reactPayload);
      } else if (camDistSq < 3364) {
        if (reactPayload) {
          const env = Math.sin(reactPayload.phase * Math.PI);
          if (reactPayload.kind === 'greet') {
            v.mesh.leftArm.rotation.x = -1.1 * env;
            v.mesh.rightArm.rotation.x = -1.1 * env;
          } else {
            v.mesh.rightArm.rotation.x = -2.4 * env;
          }
        } else if (moving) {
          v.walkPhase += dt * 5.4;
          const swing = Math.sin(v.walkPhase);
          v.mesh.leftArm.rotation.x = swing * 0.34;
          v.mesh.rightArm.rotation.x = -swing * 0.34;
          v.mesh.leftLeg.position.z = swing * 0.08;
          v.mesh.rightLeg.position.z = -swing * 0.08;
          v.mesh.body.position.y = Math.abs(Math.sin(v.walkPhase)) * 0.035;
        } else {
          v.mesh.leftArm.rotation.x *= 0.85;
          v.mesh.rightArm.rotation.x *= 0.85;
          v.mesh.leftLeg.position.z *= 0.85;
          v.mesh.rightLeg.position.z *= 0.85;
          v.mesh.body.position.y = Math.sin(elapsed * 2.1 + v.walkPhase) * 0.015;
        }
        v.mesh.ribbon.rotation.x = 0.08 + Math.sin(elapsed * 3.1 + v.walkPhase) * 0.08;
      }

      // Update nameplate visibility & bond badge
      const bond = visitorBondInfo(data, v.cfg.id);
      const canGift = hasAnyGood && !giftedToday.includes(v.cfg.id);
      const badgeKey = `${bond.title}${bond.level}_${canGift ? 1 : 0}`;
      if (badgeKey !== v.lastBadgeKey) {
        v.lastBadgeKey = badgeKey;
        v.mesh.nameplate.userData.redraw(`${bond.title} Lv.${bond.level}`, canGift);
      }
      v.mesh.nameplate.visible = !hideLabels && distPlayer < 16;
      if (v.mesh.nameplate.visible) {
        v.mesh.nameplate.material.opacity = THREE.MathUtils.clamp((16 - distPlayer) / 4, 0, 0.96);
      }
    }

    // --- D. Solar / Weather Caravan (distance-culled animation beyond 45m) ---
    const ev = getSolarCaravan(data, weather);
    if (ev.id !== lastCaravanId) {
      lastCaravanId = ev.id;
      caravan.bannerMat.map = caravan.bannerTextures[ev.id] || caravan.bannerTextures.sunTea;
      caravan.bannerMat.needsUpdate = true;
      caravan.nameplate.userData.redraw(ev.tag, true);
    }
    const caravanDistSq = camPos
      ? (camPos.x - CARAVAN_POS.x) ** 2 + (camPos.z - CARAVAN_POS.z) ** 2
      : 0;
    if (caravanDistSq < 2025) {
      caravan.banner.rotation.y = Math.sin(elapsed * 2.2) * 0.18;
      const night = light?.fhNight?.value ?? 0;
      caravan.lanternMat.emissiveIntensity = 0.35 + night * 1.85;
    }
    const distCaravan = playerPos ? Math.hypot(playerPos.x - CARAVAN_POS.x, playerPos.z - CARAVAN_POS.z) : 99;
    caravan.nameplate.visible = !hideLabels && distCaravan < 18;
  }

  function reactVisitor(id, kind = 'greet', dur = 1.55) {
    const v = visitors.find(item => item.cfg.id === id);
    if (!v) return null;
    v.reactKind = kind;
    v.reactDur = dur;
    v.reactTimer = dur;
    v.pauseTimer = Math.max(v.pauseTimer, dur + 0.8);
    return {
      id: v.cfg.id,
      name: v.cfg.name,
      title: v.cfg.title,
      pos: v.mesh.root.position,
      reply: VISITOR_SOCIAL_LINES[v.cfg.id]?.[kind] || `${v.cfg.name}含笑向你回礼。`,
    };
  }

  function reactNearby(playerPos, kind = 'greet', maxDist = 7.5, dur = 1.55) {
    if (!playerPos) return null;
    let best = null, bestD = maxDist;
    for (const v of visitors) {
      const d = Math.hypot(playerPos.x - v.mesh.root.position.x, playerPos.z - v.mesh.root.position.z);
      if (d < bestD) { bestD = d; best = v; }
    }
    if (!best) return null;
    return reactVisitor(best.cfg.id, kind, dur);
  }

  function nearestVisitor(playerPos, maxDist = 3.2) {
    if (!playerPos) return null;
    let best = null, bestD = maxDist;
    for (const v of visitors) {
      const d = Math.hypot(playerPos.x - v.mesh.root.position.x, playerPos.z - v.mesh.root.position.z);
      if (d < bestD) { bestD = d; best = { id: v.cfg.id, name: v.cfg.name, title: v.cfg.title, dist: d, pos: v.mesh.root.position }; }
    }
    return best;
  }

  function getVisitorPositions() {
    return visitors.map(v => ({
      id: v.cfg.id,
      name: v.cfg.name,
      x: v.mesh.root.position.x,
      z: v.mesh.root.position.z,
      canGift: v.lastBadgeKey.endsWith('_1'),
    }));
  }

  return { root, update, attachAssets, nearestVisitor, getVisitorPositions, reactVisitor, reactNearby, caravanPos: CARAVAN_POS };
}
