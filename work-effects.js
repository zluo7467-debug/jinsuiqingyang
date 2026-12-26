import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

/** 农事即时物理反馈池：凌厉双层金弧刀光、顺刀势金穗倒伏麦丛、翻飞麦芒草屑、双环柔波水纹 */
function buildTaperedSlashGeo(radius, halfWidth, sweepAngle, segs = 32) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * sweepAngle;
    const taper = Math.sin(u * Math.PI);
    const w = halfWidth * (0.16 + 0.84 * Math.pow(taper, 0.58));
    const rIn = Math.max(.05, radius - w * 0.95);
    const rOut = radius + w * 0.62;
    const c = Math.cos(a), s = Math.sin(a);
    positions.push(c * rIn, 0, s * rIn, c * rOut, 0, s * rOut);
    uvs.push(u, 0, u, 1);
    if (i < segs) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createSlashMaterial(color = '#ffe27a', opacity = .96) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uCore: { value: new THREE.Color('#fffef5') },
      uProgress: { value: 0 },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: `uniform vec3 uColor, uCore; uniform float uProgress, uOpacity;
    varying vec2 vUv;
    void main() {
      float head = clamp(uProgress * 2.85 + 0.28, 0.0, 1.45);
      float tail = clamp((uProgress - 0.24) * 1.48, 0.0, 1.08);
      float frontMask = 1.0 - smoothstep(head - 0.14, head + 0.03, vUv.x);
      float backMask = smoothstep(tail - 0.08, tail + 0.24, vUv.x);
      float arcEnds = pow(max(0.0, sin(vUv.x * 3.14159)), 0.36);
      float bladeEdge = smoothstep(0.06, 0.72, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
      float radialCore = exp(-pow((vUv.y - 0.74) / 0.20, 2.0));
      float lifeEnv = uProgress < 0.48 ? 1.0 : pow(max(0.0, 1.0 - (uProgress - 0.48) / 0.52), 1.35);
      float alpha = frontMask * backMask * arcEnds * (0.28 + 0.88 * bladeEdge) * lifeEnv * uOpacity;
      if (alpha < 0.005) discard;
      vec3 col = mix(uColor, uCore, clamp(radialCore * 0.85, 0.0, 0.90));
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }`,
  });
}

function createRippleMaterial(color = '#b8f5dc', opacity = .78) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uProgress: { value: 0 },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `varying vec2 vUv;
    void main() {
      vUv = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: `uniform vec3 uColor; uniform float uProgress, uOpacity;
    varying vec2 vUv;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float ease = 1.0 - (1.0 - uProgress) * (1.0 - uProgress);
      float r1 = 0.12 + 0.78 * ease;
      float r2 = max(0.04, r1 - 0.17);
      float w1 = mix(0.095, 0.055, ease);
      float ring1 = exp(-pow((r - r1) / w1, 2.0));
      float ring2 = exp(-pow((r - r2) / (w1 * 1.25), 2.0)) * 0.45 * smoothstep(0.08, 0.35, ease);
      float sheen = exp(-r * r * 5.0) * (1.0 - ease) * 0.22;
      float fade = pow(max(0.0, 1.0 - uProgress), 1.45) * (1.0 - smoothstep(0.86, 1.0, r));
      float alpha = (ring1 + ring2 + sheen) * fade * uOpacity;
      if (alpha < 0.003) discard;
      vec3 col = mix(uColor, vec3(0.96, 1.0, 0.98), clamp(ring1 * 0.34, 0.0, 0.38));
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }`,
  });
}

function buildChaffBladeGeo() {
  // 细长微弯麦秆/麦芒草屑片，告别发光圆球
  const pos = new Float32Array([
    0, -.12, 0,
    .024, -.02, .008,
    -.024, -.02, -.008,
    0, .13, .014,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  geo.computeVertexNormals();
  return geo;
}

export function createWorkEffects(scene, light = null) {
  const root = new THREE.Group();
  root.name = 'Field action animation';
  scene.add(root);

  const arcGeo = buildTaperedSlashGeo(1.06, .11, Math.PI * .92, 28);
  const innerArcGeo = buildTaperedSlashGeo(.98, .05, Math.PI * .78, 20);
  const rippleGeo = new THREE.PlaneGeometry(2, 2);
  rippleGeo.rotateX(-Math.PI / 2);
  const chaffGeo = buildChaffBladeGeo();

  // 构建以根部 y=0 为轴心的 5 株金穗麦丛（恢复 v2.9.8 之前的 unlit MeshBasicMaterial 加强色倒伏掉落特效）
  const clumpParts = [];
  for (let i = 0; i < 5; i++) {
    const ox = ((i % 3) - 1) * .11 + Math.sin(i * 2.1) * .04;
    const oz = (Math.floor(i / 3) - .4) * .12;
    const h = .84 + (i % 3) * .09;
    const stalk = new THREE.CylinderGeometry(.015, .023, h, 4);
    stalk.translate(ox, h * .5, oz);
    clumpParts.push(stalk);
    const ear = new THREE.SphereGeometry(.046, 5, 4);
    ear.scale(.65, 2.25, .65);
    ear.rotateZ(.18);
    ear.translate(ox + .03, h + .07, oz);
    clumpParts.push(ear);
  }
  const clumpGeo = mergeGeometries(clumpParts, false);
  clumpParts.forEach(g => g.dispose());

  const arc = Array.from({ length: 16 }, () => {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(arcGeo, createSlashMaterial('#e9d9a4', .38));
    const inner = new THREE.Mesh(innerArcGeo, createSlashMaterial('#f7f3df', .32));
    inner.position.y = .018;
    g.add(outer, inner);
    return g;
  });
  const ripple = Array.from({ length: 28 }, () => new THREE.Mesh(rippleGeo, createRippleMaterial('#b8f5dc', .76)));
  // 真实受光 PBR 倒伏麦丛与麦秆草屑（彻底去除夜间发白发光的廉价塑料感）
  const toppleClumps = Array.from({ length: 48 }, () => new THREE.Mesh(
    clumpGeo,
    new THREE.MeshStandardMaterial({
      color: '#d8af4e',
      roughness: .86,
      metalness: 0,
      transparent: true,
      opacity: 1,
    }),
  ));

  const chaffMat = new THREE.MeshStandardMaterial({
    color: '#d0a846',
    roughness: .88,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
  });
  const chaffs = Array.from({ length: 72 }, () => new THREE.Mesh(chaffGeo, chaffMat.clone()));

  const wheatFlashCol = new THREE.Color('#e4c15e');
  const wheatDropCol = new THREE.Color('#c89c40');
  const riceFlashCol = new THREE.Color('#cfcf68');
  const riceDropCol = new THREE.Color('#b4b04e');
  const tmpCol = new THREE.Color();

  [arc, ripple, toppleClumps, chaffs].flat().forEach(m => { m.visible = false; root.add(m); });
  let ia = 0, ir = 0, ic = 0, ip = 0;

  function play(cell, type, angle = 0, level = 0) {
    if (type === 'harvest') {
      const nightDim = 1 - (light?.fhNight?.value || 0) * .42;
      // 顺时针凌厉双层弯月刀弧（清晰利落、挥镰爽感）
      const a = arc[ia++ % arc.length];
      a.position.set(cell.x, .62, cell.z);
      a.rotation.order = 'YXZ';
      a.rotation.set(.16, angle + .38, .12);
      const baseOp = level >= 4 ? .42 : .34;
      a.userData = { t: 0, d: .18, baseScale: .66 + level * .07, baseOp };
      a.visible = true;
      a.scale.setScalar(a.userData.baseScale);
      const col = level >= 4 ? '#f2d98c' : level >= 3 ? '#e8dfad' : level >= 1 ? '#e2cfa0' : '#dce6c8';
      a.children[0].material.uniforms.uColor.value.set(col);
      a.children[0].material.uniforms.uProgress.value = 0;
      a.children[0].material.uniforms.uOpacity.value = baseOp;
      a.children[1].material.uniforms.uProgress.value = 0;
      a.children[1].material.uniforms.uOpacity.value = baseOp * .75;

      // 顺着刀势向左前方斜向倒伏散开的加强金穗麦丛
      const sweepYaw = angle + .92;
      const dx = -Math.sin(sweepYaw);
      const dz = -Math.cos(sweepYaw);
      const isRice = cell.kind === 'rice';
      for (let i = 0; i < 4; i++) {
        const b = toppleClumps[ic++ % toppleClumps.length];
        const jx = (i % 2 - .5) * .36;
        const jz = (Math.floor(i / 2) - .5) * .36;
        b.userData = {
          t: -i * .014,
          d: .42,
          x: cell.x + jx,
          z: cell.z + jz,
          dx,
          dz,
          yaw: sweepYaw + (i - 1.5) * .18,
          roll: (i % 2 ? 1 : -1) * .18,
          isRice,
        };
        b.visible = i === 0;
        b.position.set(b.userData.x, isRice ? .08 : .03, b.userData.z);
        b.rotation.set(0, b.userData.yaw, 0);
        b.scale.setScalar(.94 + (i % 2) * .15);
        b.material.color.copy(isRice ? riceFlashCol : wheatFlashCol);
        b.material.opacity = 1;
      }

      // 顺刀势飞散翻滚的实体金色麦秆草屑（高阶镰刀更丰盈）
      const chaffCount = level >= 4 ? 9 : level >= 2 ? 7 : 5;
      for (let i = 0; i < chaffCount; i++) {
        const s = chaffs[ip++ % chaffs.length];
        const spread = (i - (chaffCount - 1) * .5) * .28 + (Math.random() - .5) * .22;
        const theta = sweepYaw + spread;
        const spd = 1.35 + Math.random() * 1.45;
        s.userData = {
          t: 0,
          d: .46 + Math.random() * .22,
          x: cell.x + (Math.random() - .5) * .45,
          y: .48 + Math.random() * .34,
          z: cell.z + (Math.random() - .5) * .45,
          vx: -Math.sin(theta) * spd,
          vy: 1.05 + Math.random() * 1.15,
          vz: -Math.cos(theta) * spd,
          rx: (Math.random() - .5) * 14,
          ry: (Math.random() - .5) * 12,
          rz: (Math.random() - .5) * 14,
        };
        s.visible = true;
        s.position.set(s.userData.x, s.userData.y, s.userData.z);
        s.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        s.scale.set(.85 + Math.random() * .55, .85 + Math.random() * .75, 1);
        s.material.color.set(isRice ? '#c5c162' : (i % 2 ? '#d8b454' : '#c69a40'));
        s.material.opacity = 1;
      }
    }
    if (type === 'seed' || type === 'water') {
      const m = ripple[ir++ % ripple.length];
      m.position.set(cell.x, cell.kind === 'rice' ? .096 : .058, cell.z);
      m.material.uniforms.uColor.value.set(type === 'seed' ? '#9ef098' : '#8dece8');
      m.material.uniforms.uProgress.value = 0;
      m.material.uniforms.uOpacity.value = type === 'water' ? .76 : .68;
      m.userData = { t: 0, d: .84, water: cell.kind === 'rice' };
      m.visible = true;
      m.scale.setScalar(cell.kind === 'rice' ? 1.18 : .92);
    }
  }

  function step(dt) {
    const nightDim = 1 - (light?.fhNight?.value || 0) * .42;
    for (const m of arc) {
      const s = m.userData; if (!s.d) continue;
      s.t += dt; if (s.t < 0) continue;
      const p = s.t / s.d;
      if (p >= 1) { m.visible = false; s.d = 0; continue; }
      m.visible = true;
      const easeOut = 1 - (1 - p) * (1 - p);
      m.scale.setScalar((s.baseScale || .64) + .88 * easeOut);
      m.rotation.y += dt * 5.8;
      m.children[0].material.uniforms.uProgress.value = p;
      m.children[1].material.uniforms.uProgress.value = Math.min(1, p * 1.06);
    }
    for (const m of ripple) {
      const s = m.userData; if (!s.d) continue;
      s.t += dt; if (s.t < 0) continue;
      const p = s.t / s.d;
      if (p >= 1) { m.visible = false; s.d = 0; continue; }
      m.visible = true;
      m.material.uniforms.uProgress.value = p;
    }
    for (const m of toppleClumps) {
      const s = m.userData; if (!s.d) continue;
      s.t += dt; if (s.t < 0) continue;
      const p = s.t / s.d;
      if (p >= 1) { m.visible = false; s.d = 0; continue; }
      m.visible = true;
      const fallEase = 1 - (1 - p) * (1 - p);
      // 顺着刀势方向利落斜倒并前滑散开，同时保留割断瞬间的加强金穗高亮过渡
      m.position.set(
        s.x + s.dx * fallEase * .44,
        .03 + Math.sin(p * Math.PI) * .18,
        s.z + s.dz * fallEase * .44,
      );
      m.rotation.set(-fallEase * 1.48, s.yaw, fallEase * (s.roll || 0));
      tmpCol.copy(s.isRice ? riceFlashCol : wheatFlashCol).lerp(s.isRice ? riceDropCol : wheatDropCol, Math.min(1, p * 1.35));
      m.material.color.copy(tmpCol);
      m.material.opacity = p < .60 ? 1 : Math.max(0, 1 - (p - .60) / .40);
    }
    for (const m of chaffs) {
      const s = m.userData; if (!s.d) continue;
      s.t += dt;
      const p = s.t / s.d;
      if (p >= 1) { m.visible = false; s.d = 0; continue; }
      const drag = Math.exp(-dt * 2.6);
      s.vx *= drag; s.vz *= drag;
      s.vy -= dt * 4.6;
      s.x += s.vx * dt; s.y = Math.max(.04, s.y + s.vy * dt); s.z += s.vz * dt;
      m.position.set(s.x, s.y, s.z);
      m.rotation.x += s.rx * dt;
      m.rotation.y += s.ry * dt;
      m.rotation.z += s.rz * dt;
      m.material.opacity = p < .62 ? 1 : Math.max(0, 1 - (p - .62) / .38);
    }
  }

  function reset() {
    for (const m of [arc, ripple, toppleClumps, chaffs].flat()) {
      m.visible = false;
      m.userData = {};
    }
  }

  return { play, step, reset };
}
