import { crownSprays } from './crown-sprays.js';
import * as THREE from 'three';
import { dressPlant, patchHeightFog, createContactShadowTexture } from './field-shaders.js';
import { PARK } from './map.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { ASSET_DEFINITIONS } from './asset-catalog.js';
export { ASSET_DEFINITIONS } from './asset-catalog.js';

const DEG = Math.PI / 180;

export const WORK_HIT_PHASE = .42;

const IK_A = new THREE.Vector3(), IK_B = new THREE.Vector3(), IK_C = new THREE.Vector3(), IK_D = new THREE.Vector3(), IK_POLE = new THREE.Vector3(), IK_DIR = new THREE.Vector3();
const IK_Q1 = new THREE.Quaternion(), IK_Q2 = new THREE.Quaternion(), IK_Q3 = new THREE.Quaternion(), IK_Q4 = new THREE.Quaternion(), IK_Q5 = new THREE.Quaternion();
const WP_T = new THREE.Vector3(), WP_U = new THREE.Vector3(), WP_X = new THREE.Vector3(), WP_V = new THREE.Vector3(), WP_M = new THREE.Matrix4(), WP_BOX = new THREE.Box3(), WP_INV = new THREE.Matrix4();
const WP_QT = new THREE.Quaternion(), WP_QE = new THREE.Quaternion(), WP_QS = new THREE.Quaternion(), WP_QF = new THREE.Quaternion(), WP_QH = new THREE.Quaternion(), WP_QP = new THREE.Quaternion();
const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0), Z_AXIS = new THREE.Vector3(0, 0, 1);
const WP_EULER = new THREE.Euler(0, 0, 0, 'YXZ');
const toolBoxes = new WeakMap();

function aimBone(bone, dir) {
  bone.parent.getWorldQuaternion(IK_Q1);
  IK_Q2.multiplyQuaternions(IK_Q1, bone.quaternion);
  IK_DIR.set(0, 1, 0).applyQuaternion(IK_Q2);
  IK_Q3.setFromUnitVectors(IK_DIR, dir);
  IK_Q2.premultiply(IK_Q3);
  bone.quaternion.copy(IK_Q1).invert().multiply(IK_Q2);
  bone.updateMatrixWorld(true);
}

function setBoneWorldQuaternion(bone, worldQuat) {
  bone.parent.getWorldQuaternion(IK_Q1);
  bone.quaternion.copy(IK_Q1).invert().multiply(worldQuat);
  bone.updateMatrixWorld(true);
}

export function solveLimb(upper, lower, end, target, pole) {
  upper.updateWorldMatrix(true, false);
  upper.getWorldPosition(IK_A);
  lower.getWorldPosition(IK_B);
  end.getWorldPosition(IK_C);
  const l1 = IK_A.distanceTo(IK_B), l2 = IK_B.distanceTo(IK_C);
  IK_D.subVectors(target, IK_A);
  const reach = THREE.MathUtils.clamp(IK_D.length(), Math.abs(l1 - l2) + .02, (l1 + l2) * .999);
  IK_D.normalize();
  const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
  const side = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  IK_POLE.copy(pole).addScaledVector(IK_D, -pole.dot(IK_D));
  if (IK_POLE.lengthSq() < 1e-8) IK_POLE.set(0, 0, 1).addScaledVector(IK_D, -IK_D.z);
  IK_POLE.normalize();
  IK_B.copy(IK_A).addScaledVector(IK_D, along).addScaledVector(IK_POLE, side);
  IK_C.copy(IK_A).addScaledVector(IK_D, reach);
  IK_D.subVectors(IK_B, IK_A).normalize();
  aimBone(upper, IK_D);
  IK_D.subVectors(IK_C, IK_B).normalize();
  aimBone(lower, IK_D);
}

export function cycleCurve(keys, phase) {
  const n = keys.length;
  const p = phase - Math.floor(phase);
  let i = n - 1;
  for (let k = 0; k < n; k++) if (keys[k][0] <= p) i = k;
  const at = k => { let x = keys[((k % n) + n) % n][0]; if (k < 0) x -= 1; if (k >= n) x += 1; return x; };
  const val = k => keys[((k % n) + n) % n][1];
  const t0 = at(i), t1 = at(i + 1), span = t1 - t0, u = ((p < t0 ? p + 1 : p) - t0) / span;
  const m0 = (val(i + 1) - val(i - 1)) / (at(i + 1) - at(i - 1));
  const m1 = (val(i + 2) - val(i)) / (at(i + 2) - at(i));
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * val(i) + (u3 - 2 * u2 + u) * span * m0 + (3 * u2 - 2 * u3) * val(i + 1) + (u3 - u2) * span * m1;
}

function makeWorkSpec() {
  return {
    hipsX: 0, hipsY: .96, hipsZ: 0, hipsPitch: 0, hipsYaw: 0, hipsRoll: 0,
    spineA: 0, spineB: 0, spineC: 0, twist: 0, neck: 0, head: 0,
    lfX: .16, lfY: .095, lfZ: .05, lfYaw: .1, lfPitch: 0, rfX: -.17, rfY: .095, rfZ: -.05, rfYaw: -.2, rfPitch: 0,
    rhX: -.3, rhY: .85, rhZ: .1, fx: 0, fy: -1, fz: 0, clear: 0, lhX: .3, lhY: .85, lhZ: .1, kneeOut: .22, elbowOut: .7, elbowDown: .35,
  };
}

const HARVEST_SWEEP = [[0, -.25], [.20, -1], [.42, 0], [.62, 1], [.84, .35]];
const HARVEST_LIFT = [[0, .04], [.20, .07], [.42, 0], [.62, .03], [.84, .07]];
const HARVEST_DEPTH = [[0, .2], [.20, 0], [.42, 1], [.62, .8], [.84, .3]];
const HARVEST_STEP = [[0, 0], [.60, 0], [.76, .05], [.92, 0]];
const HARVEST_PULL = [[0, 0], [.20, 0], [.62, 1], [.86, .3]];
const WATER_TILT = [[0, .08], [.22, .35], [.42, .85], [.60, .80], [.85, .25]];
const WATER_SWAY = [[0, 0], [.22, -.6], [.42, .4], [.62, 1], [.86, .3]];
const SEED_X = [[0, -.04], [.16, -.06], [.42, .08], [.58, .08], [.80, -.01]];
const SEED_Y = [[0, .50], [.16, .52], [.42, .32], [.50, .33], [.80, .50]];
const SEED_Z = [[0, .50], [.16, .52], [.42, .58], [.58, .58], [.80, .50]];
const SEED_YAW = [[0, -.05], [.16, -.16], [.42, .08], [.58, .08], [.80, -.02]];
const SEED_REACH = [[0, 0], [.16, .1], [.42, 1], [.58, .95], [.80, .1]];

export function workPoseSpec(spec, tool = 'harvest', phase = 0, elapsed = 0) {
  const p = phase - Math.floor(phase);
  const breath = Math.sin(elapsed * 2.1) * .004;
  if (tool === 'seed') {
    const reach = cycleCurve(SEED_REACH, p);
    spec.hipsX = -.01 + .02 * cycleCurve(SEED_X, p);
    spec.hipsY = .565 - .035 * reach + breath;
    spec.hipsZ = -.09 + .02 * reach;
    spec.hipsPitch = .50 + .04 * reach; spec.hipsYaw = cycleCurve(SEED_YAW, p); spec.hipsRoll = 0;
    spec.spineA = .34; spec.spineB = .30; spec.spineC = .26; spec.twist = spec.hipsYaw * .35;
    spec.neck = -.36; spec.head = -.48;
    spec.lfX = .16; spec.lfY = .095; spec.lfZ = .20; spec.lfYaw = .18; spec.lfPitch = 0;
    spec.rfX = -.17; spec.rfY = .125; spec.rfZ = -.16; spec.rfYaw = -.30; spec.rfPitch = .30;
    spec.rhX = -.25; spec.rhY = .50 - .02 * reach; spec.rhZ = .44;
    spec.fx = .05; spec.fy = -.10; spec.fz = 1; spec.clear = 0;
    spec.lhX = cycleCurve(SEED_X, p); spec.lhY = cycleCurve(SEED_Y, p) + breath; spec.lhZ = cycleCurve(SEED_Z, p);
    spec.kneeOut = .3; spec.elbowOut = .75; spec.elbowDown = .3;
  } else if (tool === 'water') {
    const tilt = cycleCurve(WATER_TILT, p), sway = cycleCurve(WATER_SWAY, p);
    spec.hipsX = -.01 + .02 * sway;
    spec.hipsY = .87 - .02 * tilt + breath;
    spec.hipsZ = -.03 + .03 * tilt;
    spec.hipsPitch = .14 + .05 * tilt; spec.hipsYaw = .10 + .06 * sway; spec.hipsRoll = 0;
    spec.spineA = .14 + .02 * tilt; spec.spineB = .12 + .02 * tilt; spec.spineC = .10; spec.twist = .05;
    spec.neck = -.10; spec.head = -.14;
    spec.lfX = .14; spec.lfY = .095; spec.lfZ = .07; spec.lfYaw = .15; spec.lfPitch = 0;
    spec.rfX = -.15; spec.rfY = .095; spec.rfZ = -.08; spec.rfYaw = -.22; spec.rfPitch = 0;
    spec.rhX = -.10; spec.rhY = 1.0 - .03 * tilt; spec.rhZ = .52 + .02 * tilt;
    const yaw = .28, cp = Math.cos(tilt);
    spec.fx = Math.sin(yaw) * cp; spec.fy = -Math.sin(tilt); spec.fz = Math.cos(yaw) * cp; spec.clear = 0;
    spec.lhX = .10; spec.lhY = .98 - .03 * tilt; spec.lhZ = .46;
    spec.kneeOut = .2; spec.elbowOut = .8; spec.elbowDown = .5;
  } else {
    const s = cycleCurve(HARVEST_SWEEP, p), lift = cycleCurve(HARVEST_LIFT, p), depth = cycleCurve(HARVEST_DEPTH, p);
    const step = cycleCurve(HARVEST_STEP, p), pull = cycleCurve(HARVEST_PULL, p);
    const th = s * .80, sn = Math.sin(th), cs = Math.cos(th);
    spec.hipsX = -.03 + .035 * s;
    spec.hipsY = .68 - .025 * depth + lift * .2 + breath;
    spec.hipsZ = -.05 + .03 * depth;
    spec.hipsPitch = .42 + .04 * depth; spec.hipsYaw = s * .27; spec.hipsRoll = 0;
    spec.spineA = .28 + .03 * depth; spec.spineB = .26 + .03 * depth; spec.spineC = .23; spec.twist = s * .10;
    spec.neck = -.34; spec.head = -.44;
    spec.lfX = .15; spec.lfY = .095; spec.lfZ = .21; spec.lfYaw = .12; spec.lfPitch = 0;
    spec.rfX = -.17; spec.rfY = .095 + step; spec.rfZ = -.19; spec.rfYaw = -.40; spec.rfPitch = step * 5;
    spec.rhX = -.03 + sn * .34; spec.rhY = .48 + lift; spec.rhZ = .24 + cs * .34;
    const pitch = .70, cp = Math.cos(pitch);
    spec.fx = sn * cp; spec.fy = -Math.sin(pitch); spec.fz = cs * cp; spec.clear = .06;
    spec.lhX = .25 + .04 * pull; spec.lhY = .56 - .02 * pull; spec.lhZ = .60 - .10 * pull;
    spec.kneeOut = .25; spec.elbowOut = .7; spec.elbowDown = .35;
  }
  return spec;
}

function toolLocalBox(socket) {
  const tool = socket.children[0];
  if (!tool) return null;
  let box = toolBoxes.get(tool);
  if (box) return box;
  socket.updateWorldMatrix(true, true);
  WP_INV.copy(socket.matrixWorld).invert();
  box = new THREE.Box3();
  socket.traverse(node => {
    if (!node.isMesh || !node.geometry?.attributes?.position) return;
    WP_M.multiplyMatrices(WP_INV, node.matrixWorld);
    const pos = node.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) box.expandByPoint(WP_V.fromBufferAttribute(pos, i).applyMatrix4(WP_M));
  });
  if (box.isEmpty()) return null;
  toolBoxes.set(tool, box);
  return box;
}

function bindWorldQuaternion(node, out) {
  out.identity();
  for (let n = node; n; n = n.parent) { IK_Q4.copy(out); out.multiplyQuaternions(n.quaternion, IK_Q4); }
  return out;
}

export function applyWorkPose(actor, spec, weight) {
  const list = actor.workBones, template = actor.template;
  if (!list || !template || weight <= 0) return;
  const saved = actor.workSaved;
  for (let i = 0; i < list.length; i++) saved[i].copy(list[i].quaternion);
  const hipsPos = actor.workHipsPos.copy(list[0].position);
  template.updateWorldMatrix(true, true);
  template.getWorldQuaternion(WP_QT);
  const [hips, spine, spine1, spine2, neck, head, arm, elbow, hand, leftArm, leftElbow, leftHand, leftUpLeg, leftLeg, leftFoot, rightUpLeg, rightLeg, rightFoot] = list;
  hips.position.set(spec.hipsX, spec.hipsY, spec.hipsZ);
  hips.quaternion.multiply(WP_QE.setFromEuler(WP_EULER.set(spec.hipsPitch, spec.hipsYaw, spec.hipsRoll)));
  spine.rotateX(spec.spineA);
  spine1.rotateX(spec.spineB); spine1.rotateY(spec.twist);
  spine2.rotateX(spec.spineC); spine2.rotateY(spec.twist);
  neck?.rotateX(spec.neck);
  head.rotateX(spec.head);
  template.updateMatrixWorld(true);
  const legs = [[leftUpLeg, leftLeg, leftFoot, spec.lfX, spec.lfY, spec.lfZ, spec.lfYaw, spec.lfPitch, 1, actor.footBindL], [rightUpLeg, rightLeg, rightFoot, spec.rfX, spec.rfY, spec.rfZ, spec.rfYaw, spec.rfPitch, -1, actor.footBindR]];
  for (const [up, low, foot, x, y, z, yaw, pitch, side, bind] of legs) {
    if (!up || !low || !foot) continue;
    WP_T.set(x, y, z).applyMatrix4(template.matrixWorld);
    WP_V.set(side * spec.kneeOut + Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(template.matrixWorld);
    solveLimb(up, low, foot, WP_T, WP_V);
    WP_QF.setFromEuler(WP_EULER.set(pitch, yaw, 0)).premultiply(WP_QT).multiply(bind);
    setBoneWorldQuaternion(foot, WP_QF);
  }
  const arms = [[arm, elbow, hand, spec.rhX, spec.rhY, spec.rhZ, -1], [leftArm, leftElbow, leftHand, spec.lhX, spec.lhY, spec.lhZ, 1]];
  for (const [up, low, end, x, y, z, side] of arms) {
    if (!up || !low || !end) continue;
    WP_T.set(x, y, z).applyMatrix4(template.matrixWorld);
    WP_V.set(side * spec.elbowOut, -spec.elbowDown, -.65).transformDirection(template.matrixWorld);
    solveLimb(up, low, end, WP_T, WP_V);
  }
  const socket = actor.toolSocket;
  if (socket && hand) {
    const box = spec.clear > 0 ? toolLocalBox(socket) : null;
    WP_T.set(spec.fx, spec.fy, spec.fz).normalize();
    for (let pass = 0; pass < 4; pass++) {
      WP_U.copy(Y_AXIS).addScaledVector(WP_T, -WP_T.y).normalize();
      WP_X.crossVectors(WP_T, WP_U);
      WP_QS.setFromRotationMatrix(WP_M.makeBasis(WP_X, WP_U, WP_V.copy(WP_T).negate()));
      WP_QH.copy(WP_QT).multiply(WP_QS).multiply(WP_QP.copy(socket.quaternion).invert());
      setBoneWorldQuaternion(hand, WP_QH);
      if (!box) break;
      WP_INV.copy(template.matrixWorld).invert();
      let lowest = Infinity;
      for (let i = 0; i < 8; i++) {
        WP_V.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(socket.matrixWorld).applyMatrix4(WP_INV);
        if (WP_V.y < lowest) lowest = WP_V.y;
      }
      if (lowest >= spec.clear - .002 || pass === 3) break;
      WP_T.y += (spec.clear - lowest) * 1.6;
      WP_T.normalize();
    }
  }
  for (let i = 0; i < list.length; i++) {
    WP_QE.copy(list[i].quaternion);
    list[i].quaternion.copy(saved[i]).slerp(WP_QE, weight);
  }
  hips.position.lerpVectors(hipsPos, WP_V.set(spec.hipsX, spec.hipsY, spec.hipsZ), weight);
  template.updateMatrixWorld(true);
}

export function scaleLegSwing(upLeg, restInverse, gain) {
  if (!upLeg || Math.abs(gain - 1) < 1e-3) return;
  IK_Q1.multiplyQuaternions(restInverse, upLeg.quaternion);
  const sign = IK_Q1.w < 0 ? -1 : 1;
  const pitch = 2 * Math.atan2(IK_Q1.x * sign, IK_Q1.w * sign);
  upLeg.quaternion.multiply(IK_Q2.setFromAxisAngle(X_AXIS, pitch * (gain - 1)));
}

export function bakeGait(actor, mixer, clips, walkDur, runDur) {
  const names = ['Idle', 'Walk', 'Run'].filter(n => clips[n]);
  const probe = new THREE.Vector3(), hips = new THREE.Vector3(), toLocal = new THREE.Matrix4();
  actor.template.updateWorldMatrix(true, false);
  toLocal.copy(actor.template.matrixWorld).invert();
  const measure = (name, gain) => {
    const dur = name === 'Walk' ? walkDur : runDur, steps = 32;
    for (const n of names) clips[n].setEffectiveWeight(n === name ? 1 : 0);
    const toeZ = [[], []], toeY = [[], []], footZ = [[], []], footY = [[], []];
    for (let i = 0; i < steps; i++) {
      clips[name].time = (i / steps) * dur;
      mixer.update(0);
      scaleLegSwing(actor.leftUpLeg, actor.legRestL, gain);
      scaleLegSwing(actor.rightUpLeg, actor.legRestR, gain);
      actor.template.updateMatrixWorld(true);
      actor.hips.getWorldPosition(hips).applyMatrix4(toLocal);
      [actor.leftToe, actor.rightToe].forEach((toe, k) => {
        if (!toe) return;
        toe.getWorldPosition(probe).applyMatrix4(toLocal);
        toeZ[k].push(probe.z - hips.z); toeY[k].push(probe.y);
      });
      [actor.leftFoot, actor.rightFoot].forEach((foot, k) => {
        if (!foot) return;
        foot.getWorldPosition(probe).applyMatrix4(toLocal);
        footZ[k].push(probe.z - hips.z); footY[k].push(probe.y);
      });
    }
    let best = 0;
    for (let k = 0; k < 2; k++) {
      if (!toeY[k].length || !footY[k].length) continue;
      const toeMin = Math.min(...toeY[k]), footMin = Math.min(...footY[k]);
      const flat = [], contact = [];
      for (let i = 0; i < steps; i++) {
        const a = (i + steps - 1) % steps, b = (i + 1) % steps;
        if (toeY[k][i] - toeMin < .03) contact.push(-(toeZ[k][b] - toeZ[k][a]) * steps / 2);
        if (toeY[k][i] - toeMin < .02 && footY[k][i] - footMin < .02) flat.push(-(footZ[k][b] - footZ[k][a]) * steps / 2);
      }
      const speeds = flat.length >= 3 ? flat : contact;
      if (speeds.length < 2) continue;
      speeds.sort((x, y) => x - y);
      best = Math.max(best, speeds[speeds.length >> 1]);
    }
    return best;
  };
  const out = {};
  for (const [name, dur] of [['Walk', walkDur], ['Run', runDur]]) {
    if (!clips[name]) continue;
    const base = measure(name, 1), wide = measure(name, 1.3);
    out[name.toLowerCase()] = { stride: base, slope: base > 0 ? (wide / base - 1) / .3 : 1 };
  }
  for (const n of names) { clips[n].setEffectiveWeight(n === 'Idle' ? 1 : 0); clips[n].time = 0; }
  mixer.update(0);
  return out;
}

const STATIC_COLLIDER_RADII = {
  'japanese-maple-d2fb29': .45,
  'plum-tree-565179': .42,
  'orchard-peach-tree-d20545': .42,
  'weeping-willow-55e38c': .52,
  'twisted-pine-on-a-525dc7': .50,
  'mulberry-tree-032f4e': .48,
  'taihu-scholar-rock-ccc7d3': .65,
  'tsukubai-stone-basin-677586': .52,
  'azalea-bush-7bb14d': .45,
  'split-log-bench-289780': .34,
  'song-tea-table': .74,
  'wooden-barrel-6afab0': .42,
  'straw-bale-56facd': .58,
  'wheelbarrow-0f8406': .58,
  'construction_wheelbarrow_metal_a01': .58,
  'hand-water-pump-448037': .36,
  'hemp-grain-sack-f91edc': .36,
  'grain-sheaf-stack-808486': .62,
  'open-woodshed-050a0a': 1.45,
  'stone-ring-campfire-8a0c6f': .72,
  'clay-wine-jar-8eea26': .34,
  'stone-guardian-beast-663ee9': .52,
  'silkworm-tray-rack-bf6067': .68,
  'kete-reed-basket-6ca36c': .36,
  'chinese-garden-wall-d2f1a1': 1.25,
  'chinese-scholar-tree-059fce': .65,
  'stone-lantern-d56d0a': .32,
  'ox-cart-c12bca': 1.15,
};

export async function loadPolyfork(scene, onProgress = () => {}, { planting, light, maxAnisotropy = 4, colliders = null, groundHeight = null } = {}) {
  const loader = new GLTFLoader();
  const decorations = new THREE.Group();
  decorations.name = 'Mangzhong sourced landscape details';
  scene.add(decorations);

  const neighborReact = { kind: '', timer: 0, dur: 1.55, facePos: null };
  function reactNeighbor(kind = 'greet', facePos = null, dur = 1.55) {
    neighborReact.kind = kind;
    neighborReact.dur = dur;
    neighborReact.timer = dur;
    neighborReact.facePos = facePos ? { x: facePos.x, z: facePos.z } : null;
  }
  // 按 Blender Euler('XYZ') 顺序（Rz→Ry→Rx）施加相对局部旋转，确保 Mixamo 骨骼与逆解结果 100% 一致
  function rotXYZ(bone, rx, ry, rz) {
    if (!bone) return;
    if (rz) bone.rotateZ(rz);
    if (ry) bone.rotateY(ry);
    if (rx) bone.rotateX(rx);
  }

  function applySocialGesture(actor, kind, p) {
    if (!actor?.arm) return;
    const env = p < .18 ? Math.sin((p / .18) * Math.PI * .5)
      : p > .78 ? Math.sin(((1 - p) / .22) * Math.PI * .5) : 1;
    if (actor.nativeRig) {
      if (kind === 'greet') {
        // 宋式抱拳揖礼（Blender 逆解校验：左掌右拳于胸前正中合抱 x=±0.05, y=-0.35, z=1.23，双肘自然内收，颔首躬身）
        const bow = Math.sin(p * Math.PI) * env;
        const hold = env * env * (3 - 2 * env);
        actor.spine?.rotateX(.13 * bow);
        actor.spine1?.rotateX(.11 * bow);
        actor.head?.rotateX(.10 * bow);
        rotXYZ(actor.leftArm, 0, .87 * hold, .96 * hold);
        actor.leftElbow?.rotateZ(1.57 * hold);
        rotXYZ(actor.arm, -.26 * hold, -1.31 * hold, -1.13 * hold);
        actor.elbow?.rotateZ(-1.40 * hold);
      } else if (kind === 'wave') {
        // 扬手致意（右臂高举于宽檐竹笠外侧 x=-0.45, z=1.68，绝不穿帽檐，小臂自然挥摆）
        const hold = env * env * (3 - 2 * env);
        const sway = Math.sin(p * Math.PI * 5.5) * hold;
        actor.spine?.rotateZ(.04 * hold);
        actor.head?.rotateZ(.05 * hold);
        actor.head?.rotateY(-.08 * hold);
        rotXYZ(actor.arm, -1.57 * hold, -.44 * hold, -1.13 * hold);
        actor.elbow?.rotateZ(-.35 * hold + .36 * sway);
        actor.hand?.rotateZ(.24 * sway);
      }
      return;
    }
    if (kind === 'greet') {
      // 宋式抱拳揖礼：双肩内扣、上臂收拢、双肘深屈于胸前正中合抱
      const bow = Math.sin(p * Math.PI) * env;
      actor.spine?.rotateX(.15 * bow);
      actor.spine1?.rotateX(.13 * bow);
      actor.head?.rotateX(.11 * bow);
      actor.leftShoulder?.rotateY(-.28 * env);
      actor.shoulder?.rotateY(.28 * env);
      actor.leftArm?.rotateZ(.68 * env);
      actor.leftArm?.rotateY(-1.28 * env);
      actor.leftArm?.rotateX(.26 * env);
      actor.leftElbow?.rotateY(-1.32 * env);
      actor.leftElbow?.rotateZ(.22 * env);
      actor.arm.rotateZ(-.64 * env);
      actor.arm.rotateY(1.26 * env);
      actor.arm.rotateX(.22 * env);
      actor.elbow?.rotateY(1.36 * env);
      actor.elbow?.rotateZ(-.18 * env);
    } else if (kind === 'wave') {
      // 扬手致意：右臂高举过肩，小臂与手腕自然轻摆挥手
      const sway = Math.sin(p * Math.PI * 5.5) * env;
      actor.spine?.rotateZ(.04 * env);
      actor.head?.rotateZ(.05 * env);
      actor.head?.rotateY(-.06 * env);
      actor.shoulder?.rotateZ(-.22 * env);
      actor.arm.rotateZ(-2.05 * env);
      actor.arm.rotateY(.24 * env);
      actor.elbow?.rotateZ(-.28 * env + .28 * sway);
      actor.hand?.rotateZ(.24 * sway);
    }
  }

  const result = {
    tractor: null, wheels: [], steering: [], loaded: [], failures: [],
    handModels: { water: null }, cart: null, nativeProperties: [], petDog, reactNeighbor,
    farmer: null, neighbor: null, dogActor: null,
    templates: {}, createVisitorActor, sourceCounts: { polyfork: 0, simready: 0 }, animationClips: [], update,
  };

  const materials = new Set(), mixers = [], pumps = [], buckets = [], waterWheels = [];
  const modelTemplates = new Map(), visitorGltfs = new Map();
  const temporary = new THREE.Vector3(), target = new THREE.Vector3(), solePt = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion(), desiredQuat = new THREE.Quaternion(), restKneeQuat = new THREE.Quaternion();
  const invTemplateMat = new THREE.Matrix4();
  const legEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  let settled = 0, carriedCan = null, carriedHandle = null, pourAmount = 0;
  let dogFallbackTimer = 0, driverSteer = 0;
  let cart = null, lastFollow = false, cartAngle = 0;
  const lastCartPosition = new THREE.Vector3();
  const aniso = Math.min(8, Math.max(1, Number(maxAnisotropy) || 4));

  function prepare(model, castShadow = true, skipFogPatch = false, tint = null) {
    const tintColor = tint ? new THREE.Color(tint) : null;
    model.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = castShadow;
      object.receiveShadow = true;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!material || materials.has(material)) continue;
        if (tintColor && material.color) material.color.multiply(tintColor);
        if ('roughness' in material) material.roughness = THREE.MathUtils.clamp(material.roughness, .34, .98);
        if ('metalness' in material) material.metalness = Math.min(.62, material.metalness);
        material.envMapIntensity = (material.metalness || 0) > .25 ? .88 : .45;
        if (material.normalScale) material.normalScale.multiplyScalar(.8);
        for (const tKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
          if (material[tKey]) material[tKey].anisotropy = aniso;
        }
        if (material.map && (/leaf|leaves|foliage/i.test(material.name || '') || material.alphaTest > 0 || material.transparent)) {
          material.alphaTest = .45;
          material.transparent = false;
          material.depthWrite = true;
          material.side = THREE.DoubleSide;
        }
        if (light && !skipFogPatch) patchHeightFog(material, light, { rootAo: true, localAo: true, aoMin: .62, aoRange: .32 });
        materials.add(material);
      }
    });
  }

  function wrapperFor(model, definition, placement, index = 0) {
    const [x, y, z, scale, yaw, station] = placement;
    const groundY = (y === 0 && typeof groundHeight === 'function') ? groundHeight(x, z) : y;
    const wrapper = new THREE.Group();
    wrapper.name = definition.id + ' placement ' + (index + 1);
    wrapper.position.set(x, groundY, z);
    wrapper.scale.setScalar(scale);
    wrapper.rotation.y = yaw;
    wrapper.userData.assetId = definition.id;
    wrapper.userData.source = definition.source;
    if (station) wrapper.userData.station = station;
    wrapper.add(model);
    decorations.add(wrapper);
    if (colliders && groundY <= .4) {
      if (definition.id === 'chinese-garden-wall-d2f1a1') {
        const sc = scale || 1, cx = Math.cos(yaw), sz = Math.sin(yaw);
        for (const off of [-1.05, 0, 1.05]) {
          colliders.push({ x: x + cx * off * sc, z: z - sz * off * sc, r: .46 * sc });
        }
      } else {
        const baseR = STATIC_COLLIDER_RADII[definition.id];
        if (baseR) colliders.push({ x, z, r: Math.max(.28, baseR * Math.min(1.25, scale || 1)) });
      }
    }
    return wrapper;
  }

  function authoredPivot(model, name, axis, min = -Infinity, max = Infinity) {
    const node = model.getObjectByName(name);
    if (!node) return null;
    return {
      node, axis: new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0),
      pivot: node.position.clone(), restPosition: node.position.clone(), restQuaternion: node.quaternion.clone(), min, max,
    };
  }

  function nativeJoint(model, node) {
    const joint = node.userData.joints?.find(j => j.type === 'revolute');
    if (!joint || !Array.isArray(joint.axis) || !Array.isArray(joint.pivot)) return null;
    model.updateWorldMatrix(true, true);
    const parentInModel = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(node.parent.matrixWorld);
    const modelToParent = parentInModel.invert();
    return {
      node, axis: new THREE.Vector3(...joint.axis).transformDirection(modelToParent),
      pivot: new THREE.Vector3(...joint.pivot).applyMatrix4(modelToParent),
      restPosition: node.position.clone(), restQuaternion: node.quaternion.clone(),
      min: Number.isFinite(joint.min) ? joint.min : -Infinity, max: Number.isFinite(joint.max) ? joint.max : Infinity,
    };
  }

  function pose(joint, degrees) {
    if (!joint) return;
    const angle = THREE.MathUtils.clamp(degrees, joint.min, joint.max);
    tempQuat.setFromAxisAngle(joint.axis, angle * DEG);
    joint.node.position.copy(joint.restPosition).sub(joint.pivot).applyQuaternion(tempQuat).add(joint.pivot);
    joint.node.quaternion.copy(joint.restQuaternion).premultiply(tempQuat);
  }

  function readNativeProperties(model, definition) {
    model.traverse(node => {
      if (node.userData.mass === undefined && !node.userData.joints) return;
      result.nativeProperties.push({
        assetId: definition.id, node: node.name,
        mass: node.userData.mass, density: node.userData.density, joints: node.userData.joints || [],
      });
    });
  }

  function petDog() {
    dogFallbackTimer = 2.4;
    if (result.dogActor) result.dogActor.setAction('Run');
  }

  function startClips(model, gltf, id, wrapper = null) {
    if (!gltf.animations?.length) return;
    const mixer = new THREE.AnimationMixer(model);
    if (id === 'farm-dog-723730') {
      const clips = Object.fromEntries(gltf.animations.map(c => [c.name, mixer.clipAction(c)]));
      let current = 'Idle';
      (clips.Idle || Object.values(clips)[0])?.play();
      result.dogActor = {
        root: wrapper || model,
        model,
        clips,
        head: model.getObjectByName('Head'),
        tail: model.getObjectByName('Tail'),
        setAction(name) {
          if (name === current || !clips[name]) return;
          clips[current]?.fadeOut(.26);
          clips[name].reset().fadeIn(.26).play();
          current = name;
        },
        get current() { return current; },
      };
    } else {
      mixer.clipAction(gltf.animations[0]).play();
    }
    mixers.push({ mixer, pos: wrapper?.position || null, clock: 0 });
    if (!result.animationClips.some(a => a.assetId === id)) {
      result.animationClips.push({ assetId: id, names: gltf.animations.map(clip => clip.name) });
    }
  }

  const leafBatches = [];
  function plant(template, definition) {
    if (definition.kind !== 'tuft') {
      for (const [x, y, z, scale] of planting[definition.kind]) {
        if (Math.abs(x) < 76 && Math.abs(z) < 68) contactSpots.push([x, y + .008, z, scale * (definition.kind === 'birch' ? .42 : .68), scale * .52, .48]);
      }
    }
    template.updateMatrixWorld(true);
    const patches = new Map(), poseObj = new THREE.Object3D(), m = new THREE.Matrix4();
    for (const v of planting[definition.kind]) {
      const key = `${Math.floor(v[0] / 30)},${Math.floor(v[2] / 30)}`;
      if (!patches.has(key)) patches.set(key, []);
      patches.get(key).push(v);
    }
    template.traverse(node => {
      if (!node.isMesh) return;
      const grass = definition.kind === 'tuft';
      const baseMat = node.material.clone();
      const isAlphaLeaf = !grass && Boolean(baseMat.map) && (/leaf|leaves|foliage/i.test(baseMat.name || '') || baseMat.alphaTest > 0 || baseMat.transparent);
      if (isAlphaLeaf) {
        baseMat.alphaTest = .45;
        baseMat.transparent = false;
        baseMat.depthWrite = true;
        baseMat.side = THREE.DoubleSide;
      }
      const material = dressPlant(baseMat, light, grass);
      const sprays = !grass && !baseMat.map && crownSprays(node.geometry);
      const sprayMat = sprays ? dressPlant(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .86 }), light, false) : null;
      for (const [key, list] of patches) {
        const inst = new THREE.InstancedMesh(node.geometry, material, list.length);
        inst.name = definition.id + ' ' + key;
        list.forEach(([x, y, z, scale, yaw], i) => {
          poseObj.position.set(x, y, z); poseObj.scale.setScalar(scale); poseObj.rotation.y = yaw; poseObj.updateMatrix();
          inst.setMatrixAt(i, m.multiplyMatrices(poseObj.matrix, node.matrixWorld));
        });
        inst.computeBoundingSphere(); inst.castShadow = !grass; inst.receiveShadow = true; decorations.add(inst);
        if (sprays && list.some(([x, , z]) => Math.abs(x) < 70 && Math.abs(z) < 60)) {
          const layer = new THREE.InstancedMesh(sprays, sprayMat, list.length);
          layer.instanceMatrix = inst.instanceMatrix; layer.computeBoundingSphere(); layer.receiveShadow = true;
          layer.name = definition.kind + ' leaflets'; decorations.add(layer); leafBatches.push(layer);
        }
      }
    });
  }

  function refineCharacterClips(animations, template) {
    const unwrapQuats = (vals, m) => {
      const arr = [];
      for (let i = 0; i < m; i++) {
        let x = vals[i * 4], y = vals[i * 4 + 1], z = vals[i * 4 + 2], w = vals[i * 4 + 3];
        if (i === 0 && w < 0) { x = -x; y = -y; z = -z; w = -w; }
        if (i > 0) {
          const p = arr[i - 1];
          if (p[0] * x + p[1] * y + p[2] * z + p[3] * w < 0) { x = -x; y = -y; z = -z; w = -w; }
        }
        arr.push([x, y, z, w]);
      }
      return arr;
    };
    const normQ = (x, y, z, w) => {
      const l = Math.hypot(x, y, z, w) || 1;
      return [x / l, y / l, z / l, w / l];
    };
    const alignQ = (ref, q) => (ref[0] * q[0] + ref[1] * q[1] + ref[2] * q[2] + ref[3] * q[3] < 0 ? [-q[0], -q[1], -q[2], -q[3]] : q);
    const smoothPeriodicQuats = (arr, passes = 1, wCenter = .56) => {
      let cur = arr;
      const wSide = (1 - wCenter) * .5, m = cur.length;
      for (let p = 0; p < passes; p++) {
        const next = [];
        for (let i = 0; i < m; i++) {
          const b = cur[i];
          const ca = alignQ(b, cur[(i - 1 + m) % m]);
          const cc = alignQ(b, cur[(i + 1) % m]);
          next.push(normQ(
            b[0] * wCenter + (ca[0] + cc[0]) * wSide,
            b[1] * wCenter + (ca[1] + cc[1]) * wSide,
            b[2] * wCenter + (ca[2] + cc[2]) * wSide,
            b[3] * wCenter + (ca[3] + cc[3]) * wSide,
          ));
        }
        cur = unwrapQuats(next.flat(), m);
      }
      return cur;
    };
    const scalePitchQ = (q, mulX, mulYZ = 1, minDeg = -180, maxDeg = 180) => {
      const s = q[3] < 0 ? -1 : 1;
      const deg = THREE.MathUtils.clamp((2 * Math.atan2(q[0] * s, q[3] * s) * 180 / Math.PI) * mulX, minDeg, maxDeg);
      const half = (deg * DEG) * .5;
      return normQ(Math.sin(half), q[1] * s * mulYZ, q[2] * s * mulYZ, Math.cos(half));
    };
    const catmull = (p0, p1, p2, p3, u) => {
      const u2 = u * u, u3 = u2 * u;
      return .5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
    };
    const upsampleQuatTrack = (trackName, ctrl, duration, outSteps) => {
      const m = ctrl.length;
      const times = new Float32Array(outSteps + 1);
      const values = new Float32Array((outSteps + 1) * 4);
      for (let k = 0; k <= outSteps; k++) {
        times[k] = (k / outSteps) * duration;
        if (k === outSteps) {
          values.set(values.subarray(0, 4), k * 4);
          continue;
        }
        const pos = (k / outSteps) * m, idx = Math.floor(pos), u = pos - idx;
        const q1 = ctrl[idx % m];
        const a0 = alignQ(q1, ctrl[(idx - 1 + m) % m]);
        const a2 = alignQ(q1, ctrl[(idx + 1) % m]);
        const a3 = alignQ(a2, ctrl[(idx + 2) % m]);
        const nq = normQ(
          catmull(a0[0], q1[0], a2[0], a3[0], u),
          catmull(a0[1], q1[1], a2[1], a3[1], u),
          catmull(a0[2], q1[2], a2[2], a3[2], u),
          catmull(a0[3], q1[3], a2[3], a3[3], u),
        );
        values.set(nq, k * 4);
      }
      for (let k = 1; k <= outSteps; k++) {
        const o = k * 4, p = o - 4;
        if (values[p] * values[o] + values[p + 1] * values[o + 1] + values[p + 2] * values[o + 2] + values[p + 3] * values[o + 3] < 0) {
          values[o] = -values[o]; values[o + 1] = -values[o + 1]; values[o + 2] = -values[o + 2]; values[o + 3] = -values[o + 3];
        }
      }
      return new THREE.QuaternionKeyframeTrack(trackName, times, values);
    };

    return (animations || []).map(clip => {
      const isWalk = clip.name === 'Walk', isRun = clip.name === 'Run', isIdle = clip.name === 'Idle';
      if (!isWalk && !isRun && !isIdle) return clip;
      const fps = isIdle ? 60 : 120;
      const outSteps = Math.max(36, Math.round(clip.duration * fps));
      const entries = clip.tracks.map(tr => {
        const dot = tr.name.lastIndexOf('.');
        const rawNode = tr.name.slice(0, dot), prop = tr.name.slice(dot + 1);
        const bone = template?.getObjectByProperty?.('uuid', rawNode)?.name || rawNode;
        return { tr, bone, prop, m: Math.max(2, tr.times.length - 1) };
      });
      const quatCtrl = new Map();
      for (const info of entries) {
        if (info.prop === 'quaternion') quatCtrl.set(info.bone, unwrapQuats(info.tr.values, info.m));
      }

      if (isWalk || isRun) {
        const halfSym = (leftBone, rightBone, wRight = .5) => {
          const L = quatCtrl.get(leftBone), R = quatCtrl.get(rightBone);
          if (!L || !R || L.length !== R.length) return;
          const m = L.length, half = Math.floor(m / 2);
          const nL = [], nR = [];
          for (let i = 0; i < m; i++) {
            const a = L[i], rRaw = R[(i + half) % m];
            const rMir = alignQ(a, [rRaw[0], -rRaw[1], -rRaw[2], rRaw[3]]);
            nL.push(normQ(
              a[0] * (1 - wRight) + rMir[0] * wRight,
              a[1] * (1 - wRight) + rMir[1] * wRight,
              a[2] * (1 - wRight) + rMir[2] * wRight,
              a[3] * (1 - wRight) + rMir[3] * wRight,
            ));
          }
          for (let i = 0; i < m; i++) {
            const s = nL[(i + half) % m];
            nR.push([s[0], -s[1], -s[2], s[3]]);
          }
          quatCtrl.set(leftBone, unwrapQuats(nL.flat(), m));
          quatCtrl.set(rightBone, unwrapQuats(nR.flat(), m));
        };
        const symBias = isWalk ? .78 : .5;
        halfSym('LeftUpLeg', 'RightUpLeg', symBias);
        halfSym('LeftLeg', 'RightLeg', symBias);
        halfSym('LeftFoot', 'RightFoot', symBias);
        halfSym('LeftToeBase', 'RightToeBase', symBias);
        halfSym('LeftArm', 'RightArm', .5);
        halfSym('LeftForeArm', 'RightForeArm', .5);

        for (const [bone, arr] of quatCtrl) {
          let s = smoothPeriodicQuats(arr, isRun ? 3 : 1, isRun ? .52 : .60);
          for (let i = 0; i < s.length; i++) {
            const q = s[i];
            if (isWalk) {
              if (bone === 'LeftUpLeg' || bone === 'RightUpLeg') s[i] = scalePitchQ(q, 1.18, 1, -62, 26);
              else if (bone === 'LeftFoot' || bone === 'RightFoot') s[i] = scalePitchQ(q, 1.10, 1, -22, 38);
              else if (bone === 'Spine2') s[i] = normQ(q[0], q[1] * 1.16, q[2] * 1.10, q[3]);
            } else if (isRun) {
              if (bone === 'LeftLeg' || bone === 'RightLeg') {
                const sgn = q[3] < 0 ? -1 : 1;
                const rawDeg = 2 * Math.atan2(q[0] * sgn, q[3] * sgn) * 180 / Math.PI;
                const kneeDeg = THREE.MathUtils.clamp(14 + Math.max(0, rawDeg + 6) * .70, 14, 88);
                const half = kneeDeg * DEG * .5;
                s[i] = normQ(Math.sin(half), q[1] * sgn * .22, q[2] * sgn * .22, Math.cos(half));
              } else if (bone === 'LeftUpLeg' || bone === 'RightUpLeg') {
                s[i] = scalePitchQ(q, .92, .85, -74, 34);
              } else if (bone === 'Spine2') {
                s[i] = normQ(q[0], q[1] * .38, q[2] * .55, q[3]);
              } else if (bone === 'Neck' || bone === 'Head') {
                s[i] = normQ(q[0], q[1] * .42, q[2] * .50, q[3]);
              }
            }
          }
          quatCtrl.set(bone, smoothPeriodicQuats(unwrapQuats(s.flat(), s.length), isRun ? 2 : 1, .62));
        }
      }

      const newTracks = [];
      for (const info of entries) {
        if (info.prop === 'quaternion') {
          let ctrl = quatCtrl.get(info.bone);
          if (isIdle) {
            ctrl = smoothPeriodicQuats(ctrl, 1, .66);
            for (let i = 0; i < ctrl.length; i++) {
              const ph = (i / ctrl.length) * Math.PI * 2;
              const q = ctrl[i];
              if (info.bone === 'Spine1' || info.bone === 'Spine2') ctrl[i] = normQ(q[0] + Math.sin(ph) * .009, q[1], q[2], q[3]);
              else if (info.bone === 'Head') ctrl[i] = normQ(q[0] - Math.sin(ph) * .007, q[1], q[2], q[3]);
              else if (info.bone === 'LeftArm') ctrl[i] = normQ(q[0], q[1], q[2] - Math.sin(ph) * .007 * Math.sign(q[3] || 1), q[3]);
              else if (info.bone === 'RightArm') ctrl[i] = normQ(q[0], q[1], q[2] + Math.sin(ph) * .007 * Math.sign(q[3] || 1), q[3]);
            }
          }
          newTracks.push(upsampleQuatTrack(info.tr.name, ctrl, clip.duration, outSteps));
        } else if (info.prop === 'position') {
          const m = info.m, raw = info.tr.values;
          const pts = [];
          for (let i = 0; i < m; i++) pts.push([raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]]);
          for (let p = 0; p < (isRun ? 2 : 1); p++) {
            const nxt = pts.map((v, i) => {
              const a = pts[(i - 1 + m) % m], c = pts[(i + 1) % m];
              return [v[0] * .6 + (a[0] + c[0]) * .2, v[1] * .56 + (a[1] + c[1]) * .22, v[2] * .6 + (a[2] + c[2]) * .2];
            });
            for (let i = 0; i < m; i++) pts[i] = nxt[i];
          }
          const times = new Float32Array(outSteps + 1), values = new Float32Array((outSteps + 1) * 3);
          for (let k = 0; k <= outSteps; k++) {
            times[k] = (k / outSteps) * clip.duration;
            if (k === outSteps) { values.set(values.subarray(0, 3), k * 3); continue; }
            const pos = (k / outSteps) * m, idx = Math.floor(pos), u = pos - idx;
            const p0 = pts[(idx - 1 + m) % m], p1 = pts[idx % m], p2 = pts[(idx + 1) % m], p3 = pts[(idx + 2) % m];
            let x = catmull(p0[0], p1[0], p2[0], p3[0], u);
            let y = catmull(p0[1], p1[1], p2[1], p3[1], u);
            const z = catmull(p0[2], p1[2], p2[2], p3[2], u);
            const ph = (k / outSteps) * Math.PI * 2;
            if (isRun) {
              y = .854 + (y - .868) * .34;
              x += Math.sin(ph) * .012;
            } else if (isWalk) {
              y = .904 + (y - .920) * .84;
              x += Math.sin(ph) * .009;
            } else if (isIdle) {
              y += Math.sin(ph) * .004;
            }
            values[k * 3] = x; values[k * 3 + 1] = y; values[k * 3 + 2] = z;
          }
          newTracks.push(new THREE.VectorKeyframeTrack(info.tr.name, times, values));
        } else {
          newTracks.push(info.tr);
        }
      }
      return new THREE.AnimationClip(clip.name, clip.duration, newTracks);
    });
  }

  function character(template, gltf, definition) {
    const cloakMesh = template.getObjectByName('SongWuxiaCloak') || null;
    const cloakSpeedU = { value: 0 }, cloakBendU = { value: 0 };
    if (cloakMesh?.isMesh && cloakMesh.material) {
      const mat = cloakMesh.material;
      mat.onBeforeCompile = shader => {
        shader.uniforms.uCloakTime = light?.fhTime || { value: 0 };
        shader.uniforms.uCloakSpeed = cloakSpeedU;
        shader.uniforms.uCloakBend = cloakBendU;
        shader.uniforms.uCloakNight = light?.fhNight || { value: 0 };
        shader.uniforms.uCloakSky = light?.fhSky || { value: new THREE.Color('#8cb4d8') };
        shader.uniforms.uCloakSun = light?.fhSunColor || { value: new THREE.Color('#ffe4b8') };
        shader.vertexShader = 'uniform float uCloakTime;\nuniform float uCloakSpeed;\nuniform float uCloakBend;\nvarying vec3 vCloakRest;\nvarying vec3 vCloakSide;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <skinnormal_vertex>',
            `#include <skinnormal_vertex>
            vec3 cloakSideObj = vec3(1.0, 0.0, 0.0);
            #ifdef USE_SKINNING
              cloakSideObj = vec4(skinMatrix * vec4(cloakSideObj, 0.0)).xyz;
            #endif
            vCloakSide = normalize((modelViewMatrix * vec4(cloakSideObj, 0.0)).xyz);`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vCloakRest = position;
            float cFlex = clamp((-0.04 - transformed.y) / 0.60, 0.0, 1.0);
            float cFlex2 = cFlex * cFlex;
            float cSpd = clamp(uCloakSpeed, 0.0, 2.0);
            float cPh = uCloakTime * (2.6 + cSpd * 3.1) - transformed.y * 4.4 + abs(transformed.x) * 3.2;
            float cWave = sin(cPh) * (0.018 + cSpd * 0.032) + sin(cPh * 1.9 + transformed.x * 5.0) * 0.009;
            transformed.z -= cFlex2 * (0.020 + cSpd * 0.145 + cWave);
            transformed.y += cFlex2 * (cSpd * 0.060);
            transformed.x += sign(transformed.x) * cFlex2 * (0.008 + cSpd * 0.036 + cWave * 0.35);
            float cDroop = uCloakBend * clamp((0.34 - transformed.y) / 0.62, 0.0, 1.0);
            vec2 cArm = transformed.yz - vec2(0.34, -0.10);
            transformed.yz = vec2(0.34, -0.10) + vec2(cArm.x * cos(cDroop) + cArm.y * sin(cDroop), -cArm.x * sin(cDroop) + cArm.y * cos(cDroop));`
          );
        shader.fragmentShader = 'uniform float uCloakNight;\nuniform vec3 uCloakSky;\nuniform vec3 uCloakSun;\nvarying vec3 vCloakRest;\nvarying vec3 vCloakSide;\n' + shader.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
          float cFoldPh = vCloakRest.x * 19.0 + sin(vCloakRest.y * 3.1) * 1.4;
          float cFold = sin(cFoldPh) * .5 + .5;
          float cFoldFine = sin(vCloakRest.x * 53.0 + vCloakRest.y * 2.2 + 1.9) * .5 + .5;
          float cFall = smoothstep(-.64, .32, vCloakRest.y);
          diffuseColor.rgb *= (.82 + .26 * cFold + .06 * cFoldFine) * (.84 + .18 * cFall);`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            float cDh = cos(cFoldPh) * .34 + cos(vCloakRest.x * 53.0 + vCloakRest.y * 2.2 + 1.9) * .12;
            normal = normalize(normal - normalize(vCloakSide) * (cDh * faceDirection));
          }`)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            float cRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);
            vec3 cRimTint = mix(uCloakSky, uCloakSun, .35) * (1.0 - uCloakNight * .82) + vec3(.14, .19, .30) * uCloakNight;
            reflectedLight.indirectDiffuse += diffuseColor.rgb * cRimTint * cRim * .55;
          }`);
      };
      mat.customProgramCacheKey = () => 'fh-wuxia-cloak-wind-v4';
      mat.needsUpdate = true;
    }
    const root = new THREE.Group(), mixer = new THREE.AnimationMixer(template);
    root.add(template); decorations.add(root); root.name = definition.id;
    const refinedClips = definition.nativeRig ? gltf.animations : refineCharacterClips(gltf.animations, template);
    const clips = Object.fromEntries(refinedClips.map(c => [c.name, mixer.clipAction(c)]));
    const walkDur = clips.Walk?.getClip()?.duration || 1.3333;
    const runDur = clips.Run?.getClip()?.duration || .9333;
    let current = 'Idle', desiredAction = 'Idle', desiredSpeed = 0, locoState = 0, gaitPhase = 0, gaitSpeed = 0;
    if (clips.Idle) { clips.Idle.enabled = true; clips.Idle.setEffectiveTimeScale(1); clips.Idle.setEffectiveWeight(1); clips.Idle.play(); }
    if (clips.Walk) { clips.Walk.enabled = true; clips.Walk.setEffectiveTimeScale(0); clips.Walk.setEffectiveWeight(0); clips.Walk.play(); }
    if (clips.Run) { clips.Run.enabled = true; clips.Run.setEffectiveTimeScale(0); clips.Run.setEffectiveWeight(0); clips.Run.play(); }
    mixers.push({ mixer, pos: null, clock: 0 });
    result.animationClips.push({ assetId: definition.id, names: Object.keys(clips) });
    const actor = {
      root,
      template,
      cloakMesh,
      cloakSpeedU,
      cloakBendU,
      clips,
      nativeRig: Boolean(definition.nativeRig),
      hips: template.getObjectByName('Hips'),
      spine: template.getObjectByName('Spine'),
      head: template.getObjectByName('Head'),
      shoulder: template.getObjectByName('RightShoulder'),
      arm: template.getObjectByName('RightArm'),
      elbow: template.getObjectByName('RightForeArm'),
      hand: template.getObjectByName('RightHand'),
      leftShoulder: template.getObjectByName('LeftShoulder'),
      leftArm: template.getObjectByName('LeftArm'),
      leftElbow: template.getObjectByName('LeftForeArm'),
      leftHand: template.getObjectByName('LeftHand'),
      leftUpLeg: template.getObjectByName('LeftUpLeg'),
      leftLeg: template.getObjectByName('LeftLeg'),
      leftFoot: template.getObjectByName('LeftFoot'),
      leftToe: template.getObjectByName('LeftToeBase'),
      rightUpLeg: template.getObjectByName('RightUpLeg'),
      rightLeg: template.getObjectByName('RightLeg'),
      rightFoot: template.getObjectByName('RightFoot'),
      rightToe: template.getObjectByName('RightToeBase'),
      spine1: template.getObjectByName('Spine1'),
      spine2: template.getObjectByName('Spine2'),
      hat: template.getObjectByName('attach-hat'),
      groundOffset: 0,
      workHitPhase: WORK_HIT_PHASE,
      gaitGain: 1,
      busy: false,
      workHipsPos: new THREE.Vector3(),
      get toolSocket() { for (const child of actor.hand?.children || []) if (!child.isBone) return child; return null; },
      get workWeight() { return work.weight; },
      get workSpec() { return work.spec; },
      get current() { return current; },
      get gaitPhase() { return gaitPhase; },
      get locoState() { return locoState; },
      move(name, moveSpeed = 0) {
        desiredAction = clips[name] ? name : 'Idle';
        desiredSpeed = Math.max(0, Number(moveSpeed) || 0);
        current = desiredAction;
      },
      stepLocomotion(dt, instantIdle = false) {
        if (instantIdle) {
          locoState = 0;
          gaitSpeed = 0;
          actor.gaitGain = 1;
          if (clips.Idle) clips.Idle.setEffectiveWeight(1);
          if (clips.Walk) clips.Walk.setEffectiveWeight(0);
          if (clips.Run) clips.Run.setEffectiveWeight(0);
          return;
        }
        let targetLoco = 0;
        if (desiredAction === 'Walk') {
          targetLoco = desiredSpeed > .03 ? THREE.MathUtils.clamp(.46 + (desiredSpeed / 3.1) * .54, .46, 1) : .85;
        } else if (desiredAction === 'Run') {
          targetLoco = 1 + (desiredSpeed > .05 ? THREE.MathUtils.clamp(.42 + ((desiredSpeed - 3.0) / 2.6) * .58, .42, 1) : .88);
        }
        const blendRate = targetLoco > locoState ? 10.5 : 8.2;
        locoState = dt > 0 ? THREE.MathUtils.damp(locoState, targetLoco, blendRate, dt) : targetLoco;
        if (locoState < .004 && targetLoco === 0) locoState = 0;

        const wIdle = THREE.MathUtils.clamp(1 - locoState, 0, 1);
        const wWalk = locoState <= 1 ? locoState : THREE.MathUtils.clamp(2 - locoState, 0, 1);
        const wRun = THREE.MathUtils.clamp(locoState - 1, 0, 1);
        if (clips.Idle) clips.Idle.setEffectiveWeight(wIdle);
        if (clips.Walk) clips.Walk.setEffectiveWeight(wWalk);
        if (clips.Run) clips.Run.setEffectiveWeight(wRun);

        gaitSpeed = dt > 0 ? THREE.MathUtils.damp(gaitSpeed, desiredSpeed, desiredSpeed > gaitSpeed ? 16 : 7, dt) : desiredSpeed;
        if (locoState > .005 && dt > 0) {
          const gainWalk = THREE.MathUtils.clamp(.92 + .33 * gaitSpeed / 3.05, .92, 1.30);
          const gainRun = THREE.MathUtils.clamp(1 + .085 * (gaitSpeed - 3.6), .96, 1.24);
          const strideWalk = actor.gait.walk ? actor.gait.walk.stride * (1 + actor.gait.walk.slope * (gainWalk - 1)) : 1.85;
          const strideRun = actor.gait.run ? actor.gait.run.stride * (1 + actor.gait.run.slope * (gainRun - 1)) : 3.15;
          const stride = THREE.MathUtils.lerp(strideWalk, strideRun, wRun);
          const cycleRate = THREE.MathUtils.clamp(gaitSpeed / Math.max(.4, stride), .2, wRun > .5 ? 2.5 : 2.1);
          actor.gaitGain = THREE.MathUtils.lerp(gainWalk, gainRun, wRun);
          gaitPhase = (gaitPhase + dt * cycleRate) % 1;
          if (clips.Walk) clips.Walk.time = gaitPhase * walkDur;
          if (clips.Run) clips.Run.time = gaitPhase * runDur;
        } else actor.gaitGain = 1;
      },
    };
    const poseBones = [
      actor.hips, actor.spine, actor.spine1, actor.spine2, actor.head,
      actor.shoulder, actor.arm, actor.elbow, actor.hand,
      actor.leftShoulder, actor.leftArm, actor.leftElbow, actor.leftHand,
      actor.leftUpLeg, actor.leftLeg, actor.leftFoot,
      actor.rightUpLeg, actor.rightLeg, actor.rightFoot,
    ].filter(Boolean).map(node => ({ node, pos: node.position.clone(), quat: node.quaternion.clone() }));
    actor.workBones = [
      actor.hips, actor.spine, actor.spine1, actor.spine2, actor.template.getObjectByName('Neck'), actor.head,
      actor.arm, actor.elbow, actor.hand, actor.leftArm, actor.leftElbow, actor.leftHand,
      actor.leftUpLeg, actor.leftLeg, actor.leftFoot, actor.rightUpLeg, actor.rightLeg, actor.rightFoot,
    ];
    actor.workSaved = actor.workBones.map(() => new THREE.Quaternion());
    actor.footBindL = actor.leftFoot ? bindWorldQuaternion(actor.leftFoot, new THREE.Quaternion()) : new THREE.Quaternion();
    actor.footBindR = actor.rightFoot ? bindWorldQuaternion(actor.rightFoot, new THREE.Quaternion()) : new THREE.Quaternion();
    actor.legRestL = actor.leftUpLeg ? actor.leftUpLeg.quaternion.clone().invert() : new THREE.Quaternion();
    actor.legRestR = actor.rightUpLeg ? actor.rightUpLeg.quaternion.clone().invert() : new THREE.Quaternion();
    actor.gait = bakeGait(actor, mixer, clips, walkDur, runDur);
    const work = { weight: 0, tool: 'harvest', phase: 0, hold: null, called: false, spec: makeWorkSpec() };
    actor.setWorkPose = (opts = {}) => {
      if (!actor.nativeRig) return false;
      work.called = true;
      const tool = opts.tool === 'seed' || opts.tool === 'water' ? opts.tool : 'harvest';
      const phase = Number(opts.swingPhase) || 0, dt = Math.max(0, Number(opts.dt) || 0);
      if (opts.release) work.hold = null;
      if (opts.hold || (dt === 0 && opts.swingActive)) work.hold = { tool, phase };
      if (work.hold) {
        work.tool = work.hold.tool; work.phase = work.hold.phase; work.weight = 1;
        workPoseSpec(work.spec, work.tool, work.phase, 0);
        return true;
      }
      const takeOver = (opts.mode === 'third' || opts.mode === 'orbit') && !actor.busy;
      const target = takeOver && (opts.swingActive || opts.working) ? 1 : 0;
      work.tool = tool; work.phase = phase;
      if (dt > 0) work.weight = THREE.MathUtils.damp(work.weight, target, target > work.weight ? 13 : 8, dt);
      else work.weight = target;
      if (work.weight < .002 && target === 0) work.weight = 0;
      if (work.weight > 0) workPoseSpec(work.spec, work.tool, work.phase, Number(opts.elapsed) || 0);
      return takeOver;
    };
    actor.stepWork = dt => {
      const called = work.called;
      work.called = false;
      if (!called && !work.hold && work.weight > 0) {
        work.weight = THREE.MathUtils.damp(work.weight, 0, 8, dt);
        if (work.weight < .002) work.weight = 0;
      }
    };
    root.userData.actor = actor;
    let hasPoseBackup = false;
    actor.restorePose = () => {
      if (!hasPoseBackup) return;
      for (const b of poseBones) {
        b.node.position.copy(b.pos);
        b.node.quaternion.copy(b.quat);
      }
      hasPoseBackup = false;
    };
    actor.capturePose = () => {
      for (const b of poseBones) {
        b.pos.copy(b.node.position);
        b.quat.copy(b.node.quaternion);
      }
      hasPoseBackup = true;
    };
    return actor;
  }

  const slopeQuat = new THREE.Quaternion(), slopeTarget = new THREE.Quaternion(), slopeAxis = new THREE.Vector3(), parentQuat = new THREE.Quaternion();
  const footL = new THREE.Vector3(), footR = new THREE.Vector3(), rootPos = new THREE.Vector3(), liftTmp = new THREE.Vector3();
  const footTrack = { L: { air: false, wait: 0 }, R: { air: false, wait: 0 } };

  function groundCharacterFeet(actor, dt, groundHeight = null) {
    if (!actor?.template || !actor.leftFoot || !actor.rightFoot) return;
    const offFoot = actor.nativeRig ? -.092 : -.09, offToe = actor.nativeRig ? -.012 : -.075;
    actor.template.position.y = 0;
    actor.template.quaternion.identity();
    actor.template.updateMatrixWorld(true);
    invTemplateMat.copy(actor.template.matrixWorld).invert();
    let minSoleY = Infinity;
    for (const [node, offY] of [[actor.leftFoot, offFoot], [actor.leftToe, offToe], [actor.rightFoot, offFoot], [actor.rightToe, offToe]]) {
      if (!node) continue;
      solePt.set(0, offY, 0).applyMatrix4(node.matrixWorld).applyMatrix4(invTemplateMat);
      if (solePt.y < minSoleY) minSoleY = solePt.y;
    }
    let targetOffset = Number.isFinite(minSoleY) ? -minSoleY : 0;
    let tilted = false;
    if (typeof groundHeight === 'function' && actor.root) {
      actor.root.getWorldPosition(rootPos);
      actor.leftFoot.getWorldPosition(footL); actor.rightFoot.getWorldPosition(footR);
      const groundL = groundHeight(footL.x, footL.z), groundR = groundHeight(footR.x, footR.z);
      if (Math.abs(groundL - rootPos.y) < .45 && Math.abs(groundR - rootPos.y) < .45) {
        const dx = footL.x - footR.x, dz = footL.z - footR.z, dist = Math.hypot(dx, dz), rise = groundL - groundR;
        const angle = dist > .08 && Math.abs(rise) < .6 ? THREE.MathUtils.clamp(Math.atan2(rise, dist), -.4, .4) : 0;
        if (!actor.slopeQuat) actor.slopeQuat = new THREE.Quaternion();
        if (angle !== 0) {
          slopeAxis.set(-dz / dist, 0, dx / dist);
          actor.template.parent.getWorldQuaternion(parentQuat);
          slopeTarget.setFromAxisAngle(slopeAxis.applyQuaternion(parentQuat.invert()), angle);
        } else slopeTarget.identity();
        if (dt > 0) actor.slopeQuat.slerp(slopeTarget, 1 - Math.exp(-dt * 9)); else actor.slopeQuat.copy(slopeTarget);
        actor.template.quaternion.copy(actor.slopeQuat);
        solePt.copy(footL).applyMatrix4(invTemplateMat);
        const liftL = liftTmp.copy(solePt).applyQuaternion(actor.slopeQuat).y - solePt.y;
        solePt.copy(footR).applyMatrix4(invTemplateMat);
        const liftR = liftTmp.copy(solePt).applyQuaternion(actor.slopeQuat).y - solePt.y;
        targetOffset = Math.max(groundL - (footL.y - .09) - liftL, groundR - (footR.y - .09) - liftR);
        tilted = true;
      }
    }
    if (!tilted) actor.template.quaternion.identity();
    targetOffset = THREE.MathUtils.clamp(targetOffset, -.25, .35);
    actor.groundOffset = dt > 0 ? THREE.MathUtils.damp(actor.groundOffset, targetOffset, 28, dt) : targetOffset;
    actor.template.position.y = actor.groundOffset;
  }

  function trackFootsteps(actor, speed, dt) {
    if (!actor?.leftToe || !actor.rightToe || !actor.leftFoot || !actor.rightFoot) return;
    invTemplateMat.copy(actor.template.matrixWorld).invert();
    for (const side of ['L', 'R']) {
      const toe = side === 'L' ? actor.leftToe : actor.rightToe, foot = side === 'L' ? actor.leftFoot : actor.rightFoot;
      solePt.set(0, 0, 0).applyMatrix4(toe.matrixWorld).applyMatrix4(invTemplateMat);
      const toeY = solePt.y;
      solePt.set(0, -.086, 0).applyMatrix4(foot.matrixWorld).applyMatrix4(invTemplateMat);
      const height = Math.min(toeY, solePt.y) - .009;
      const track = footTrack[side];
      track.wait = Math.max(0, track.wait - dt);
      if (!track.air) { if (height > .05) track.air = true; }
      else if (height < .02) {
        track.air = false;
        if (track.wait <= 0 && actor.locoState > .12 && speed > .25) { track.wait = .16; actor.onFootstep?.(side, speed); }
      }
    }
  }

  const contactSpots = [];
  for (const v of planting?.tuft || []) {
    contactSpots.push([v[0], v[1] + .012, v[2], v[3] * .54]);
  }
  const contactSpec = {
    'container_bottle_clay_a01': .16,
    'kete-reed-basket-6ca36c': .54,
    'grain-sack-401d96': .66,
    'hemp-grain-sack-f91edc': .62,
    'grain-sheaf-stack-808486': .74,
    'clay-wine-jar-8eea26': .34,
    'stone-guardian-beast-663ee9': .68,
    'silkworm-tray-rack-bf6067': .62,
    'stone-ring-campfire-8a0c6f': .72,
    'wooden-teoke-bucket-e65f35': .28,
    'watering-can-b22758': .46,
    'bucket_utility_gray_a01': .40,
    'japanese-maple-d2fb29': .68,
    'plum-tree-565179': .48,
    'mulberry-tree-032f4e': .66,
    'weeping-willow-55e38c': .85,
    'orchard-peach-tree-d20545': .62,
    'taihu-scholar-rock-ccc7d3': .58,
    'twisted-pine-on-a-525dc7': .72,
    'tsukubai-stone-basin-677586': .56,
    'azalea-bush-7bb14d': .48,
    'bronze-lamp-stand-59b9d2': .34,
  };
  await Promise.allSettled(ASSET_DEFINITIONS.map(async definition => {
    try {
      const embedded = typeof window !== 'undefined' ? window.__FENGHE_EMBEDDED_ASSETS__ : null;
      const gltf = await loader.loadAsync(embedded?.[definition.id] || definition.path);
      const template = gltf.scene;
      const isTree = /(?:tree|maple|birch|oak|willow|pine)/.test(definition.kind || definition.id);
      const skipShadow = ['tuft', 'bottle', 'basket', 'sack', 'can', 'wateringCan'].includes(definition.kind) || Boolean(contactSpec[definition.id] && !isTree);
      prepare(template, !skipShadow, Boolean(planting?.[definition.kind]), definition.tint);
      const csRadius = contactSpec[definition.id];
      if (csRadius && definition.placements) {
        for (const [px, py, pz, ps = 1] of definition.placements) {
          if ((definition.id === 'grain-sack-401d96' || definition.id === 'hemp-grain-sack-f91edc') && py > .35) continue;
          contactSpots.push([px, py + .012, pz, ps * csRadius, ps * csRadius, isTree ? .48 : 1]);
        }
      }
      modelTemplates.set(definition.id, template);
      result.templates[definition.id] = template;
      if (definition.kind) result.templates[definition.kind] = template;
      readNativeProperties(template, definition);

      if (definition.kind === 'surveyDrone') {
        result.templates.surveyDrone = template;
      } else if (definition.kind === 'companionDrone') {
        result.templates.companionDrone = template;
      } else if (definition.kind === 'visitorRig') {
        visitorGltfs.set(definition.id, gltf);
      } else if (definition.kind === 'sceneryTemplate') {
        // Cached in result.templates for scenery builders; do not place a static copy at origin.
      } else if (planting?.[definition.kind]) {
        plant(template, definition);
      } else if (['farmer', 'neighbor'].includes(definition.kind)) {
        const actor = character(template, gltf, definition);
        result[definition.kind] = actor;
        if (definition.kind === 'neighbor') actor.root.position.set(3.4, .24, -13.6);
      } else if (definition.kind === 'tractor') {
        const tractor = new THREE.Group();
        tractor.name = 'Mangzhong farm tractor';
        tractor.position.set(PARK.x, 0, PARK.z); tractor.scale.setScalar(1.35);
        template.rotation.y = Math.PI; tractor.add(template);
        tractor.userData.assetId = definition.id; tractor.userData.forward = '-Z'; tractor.userData.wheelSpinAxis = 'x';
        template.traverse(node => {
          if (/^wheel-(fl|fr|rl|rr)$/.test(node.name)) result.wheels.push(node);
          if (/^steer-(fl|fr)$/.test(node.name)) result.steering.push(node);
        });
        scene.add(tractor); result.tractor = tractor; startClips(template, gltf, definition.id);
      } else {
        for (const [index, placement] of (definition.placements || []).entries()) {
          const isSkinnedSingle = definition.kind === 'dog';
          const model = isSkinnedSingle ? template : template.clone(true);
          if (definition.kind === 'maple' && index === 0) {
            const crown = model.getObjectByName('japanese-maple-crown-mesh');
            if (crown?.isMesh) {
              crown.geometry = crown.geometry.clone();
              const colors = crown.geometry.attributes.color;
              if (colors) for (let i = 0; i < colors.count; i++) {
                const shade = colors.getY(i);
                colors.setXYZ(i, .16 + shade * 1.6, .055 + shade * .62, .027 + shade * .22);
              }
            }
          }
          const wrapper = wrapperFor(model, definition, placement, index);
          startClips(model, gltf, definition.id, wrapper);
          const procedural = !gltf.animations?.length;
          if (definition.kind === 'pump' && procedural) {
            pumps.push({ wrapper, joint: authoredPivot(model, 'handle', 'z', 0, 14), amount: 0 });
          }
          if (definition.kind === 'nativeBucket' && procedural) {
            const handle = model.getObjectByName('sm_handle_a01_obj_01');
            buckets.push({ wrapper, joint: handle ? nativeJoint(model, handle) : null, amount: 0 });
          }
          if (definition.kind === 'waterWheel' && procedural) {
            const sourceRoot = model.getObjectByName('stream-water-wheel');
            waterWheels.push({ joint: authoredPivot(model, 'wheel', 'z'), period: sourceRoot?.userData.tickLoop || 9 });
          }
          if (definition.kind === 'nativeCart') {
            const wheel = model.getObjectByName('wheel_01_obj_00');
            cart = { wrapper, high: model, low: null, load: null, joint: procedural && wheel ? nativeJoint(model, wheel) : null, lowJoint: null };
            result.cart = wrapper; lastCartPosition.copy(wrapper.position);
          }
        }
        if (definition.kind === 'wateringCan') {
          carriedCan = new THREE.Group();
          carriedCan.name = 'Polyfork first-person watering can';
          const hand = template.clone(true);
          hand.rotation.y = Math.PI; hand.position.y = -.15; hand.scale.setScalar(1.05);
          carriedCan.add(hand); carriedCan.userData.assetId = definition.id;
          carriedHandle = authoredPivot(hand, 'handle', 'x', 0, 62);
          result.handModels.water = carriedCan;
          startClips(hand, gltf, definition.id);
        }
      }
      result.loaded.push(definition.id); result.sourceCounts[definition.source]++;
    } catch (error) {
      result.failures.push({ id: definition.id, error: error?.message || String(error) });
      console.warn('Optional sourced model failed to load:', definition.id, error);
    } finally {
      settled++; onProgress(settled, ASSET_DEFINITIONS.length);
    }
  }));

  if (cart) {
    const wooden = modelTemplates.get('wheelbarrow-0f8406');
    if (wooden) {
      cart.low = wooden.clone(true); cart.low.rotation.y = Math.PI; cart.low.scale.setScalar(1.23);
      cart.low.visible = false; cart.wrapper.add(cart.low);
      cart.lowJoint = authoredPivot(cart.low, 'wheel', 'x');
    }
    const sack = modelTemplates.get('hemp-grain-sack-f91edc') || modelTemplates.get('grain-sack-401d96');
    if (sack) {
      cart.load = new THREE.Group(); cart.load.name = 'Carried harvest'; cart.wrapper.add(cart.load);
      for (const x of [-.13, .13]) {
        const load = sack.clone(true); load.scale.setScalar(.46); load.position.set(x, .42, .05); cart.load.add(load);
      }
      cart.load.visible = false;
    }
  }

  const csGeo = new THREE.PlaneGeometry(1, 1);
  csGeo.rotateX(-Math.PI / 2);
  const csMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(), color: '#253022', transparent: true, opacity: .30,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const csDynamic = 8, csTotal = contactSpots.length + csDynamic;
  const csOpacity = new THREE.InstancedBufferAttribute(new Float32Array(csTotal).fill(1), 1);
  csGeo.setAttribute('contactOpacity', csOpacity);
  csMat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float contactOpacity;varying float vContactOpacity;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvContactOpacity = contactOpacity;');
    shader.fragmentShader = 'varying float vContactOpacity;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vContactOpacity;');
  };
  csMat.customProgramCacheKey = () => 'fh-contact-opacity-v2';
  const contactShadows = new THREE.InstancedMesh(csGeo, csMat, csTotal);
  contactShadows.name = 'Props contact shadows';
  contactShadows.frustumCulled = false;
  contactShadows.renderOrder = 1;
  const csDummy = new THREE.Object3D();
  contactSpots.forEach(([x, y, z, r, rz = r, opacity = 1], i) => {
    csDummy.position.set(x, y, z);
    csDummy.scale.set(r, 1, rz);
    csDummy.updateMatrix();
    contactShadows.setMatrixAt(i + csDynamic, csDummy.matrix);
    csOpacity.setX(i + csDynamic, opacity);
  });
  for (let i = 0; i < csDynamic; i++) {
    csDummy.scale.setScalar(0);
    csDummy.updateMatrix();
    contactShadows.setMatrixAt(i, csDummy.matrix);
  }
  [.82, .82, .74, .60, .60, .60, .60, .25].forEach((alpha, i) => csOpacity.setX(i, alpha));
  contactShadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  contactShadows.instanceMatrix.needsUpdate = true;
  decorations.add(contactShadows);

  function update(dt, time, context = {}) {
    dt = Math.max(0, Math.min(.1, Number(dt) || 0)); time = Number(time) || 0;
    const detailedContacts = !light || light.fhDetail.value > .5;
    contactShadows.count = detailedContacts ? csTotal : csDynamic;
    contactShadows.visible = true;
    {
      const nVal = light?.fhNight?.value || 0, rainVal = light?.fhRain?.value || 0;
      csMat.opacity = .30 * (1 - nVal * .40) * (1 - rainVal * .25);
      const base = 0;
      csDummy.rotation.set(0, 0, 0);
      if (result.farmer && context.mode !== 'drive' && context.mode !== 'walk') {
        result.farmer.root.getWorldPosition(temporary);
        const py = typeof context.groundHeight === 'function' ? context.groundHeight(temporary.x, temporary.z) : temporary.y;
        csDummy.position.set(temporary.x, py + .014, temporary.z);
        csDummy.scale.set(.92, 1, .92);
      } else {
        csDummy.scale.setScalar(0);
      }
      csDummy.updateMatrix();
      contactShadows.setMatrixAt(base, csDummy.matrix);
      if (result.neighbor) {
        const np = result.neighbor.root.position;
        csDummy.position.set(np.x, np.y + .014, np.z);
        csDummy.scale.set(.92, 1, .92);
      } else {
        csDummy.scale.setScalar(0);
      }
      csDummy.updateMatrix();
      contactShadows.setMatrixAt(base + 1, csDummy.matrix);
      if (result.dogActor) {
        const dp = result.dogActor.root.position;
        csDummy.position.set(dp.x, dp.y + .014, dp.z);
        csDummy.scale.set(.82, 1, .82);
      } else {
        csDummy.scale.setScalar(0);
      }
      csDummy.updateMatrix();
      contactShadows.setMatrixAt(base + 2, csDummy.matrix);
      for (let i = 0; i < 4; i++) {
        const wheel = result.wheels[i];
        if (wheel && result.tractor?.visible) {
          wheel.getWorldPosition(temporary);
          const gy = typeof context.groundHeight === 'function' ? context.groundHeight(temporary.x, temporary.z) : 0;
          const rear = /wheel-r/.test(wheel.name);
          csDummy.position.set(temporary.x, gy + .013, temporary.z);
          csDummy.scale.set(rear ? .66 : .48, 1, rear ? .91 : .66);
          csDummy.rotation.y = result.tractor.rotation.y;
        } else csDummy.scale.setScalar(0);
        csDummy.updateMatrix(); contactShadows.setMatrixAt(base + 3 + i, csDummy.matrix);
      }
      if (result.tractor?.visible) {
        result.tractor.getWorldPosition(temporary);
        const gy = typeof context.groundHeight === 'function' ? context.groundHeight(temporary.x, temporary.z) : 0;
        csDummy.position.set(temporary.x, gy + .011, temporary.z);
        csDummy.scale.set(1.18, 1, 2.45); csDummy.rotation.y = result.tractor.rotation.y;
      } else csDummy.scale.setScalar(0);
      csDummy.updateMatrix(); contactShadows.setMatrixAt(base + 7, csDummy.matrix);
      contactShadows.instanceMatrix.clearUpdateRanges();
      contactShadows.instanceMatrix.addUpdateRange(0, csDynamic * 16);
      contactShadows.instanceMatrix.needsUpdate = true;
    }
    if (dogFallbackTimer > 0) {
      dogFallbackTimer -= dt;
      if (dogFallbackTimer <= 0 && !context.wildlifeActive) result.dogActor?.setAction('Idle');
    }
    if (context.camera) {
      for (const layer of leafBatches) {
        const b = layer.boundingSphere;
        layer.visible = light.fhDetail.value > .5 && context.camera.position.distanceTo(b.center) < b.radius + 34;
      }
    }
    const neighbor = result.neighbor;
    let neighborReacting = false;
    if (neighbor) {
      neighbor.restorePose?.();
      if (neighborReact.timer > 0) {
        neighborReact.timer = Math.max(0, neighborReact.timer - dt);
        neighborReacting = neighborReact.timer > 0;
        if (!neighborReacting) neighborReact.kind = '';
      }
      if (neighborReacting) {
        neighbor.move('Idle', 0);
        neighbor.stepLocomotion(dt, true);
        if (neighborReact.facePos) {
          const nyaw = Math.atan2(neighborReact.facePos.x - neighbor.root.position.x, neighborReact.facePos.z - neighbor.root.position.z);
          desiredQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, nyaw);
          neighbor.root.quaternion.slerp(desiredQuat, 1 - Math.exp(-dt * 9));
        }
      } else {
        // 司农巡检老陈在大院南廊与千石仓台基之间踱步巡视
        const phase = (time + 10) % 24, leg = phase < 9 ? phase : phase < 12 ? 9 : phase < 21 ? 21 - phase : 0, moving = phase < 9 || phase >= 12 && phase < 21;
        neighbor.move(moving ? 'Walk' : 'Idle', moving ? 1.18 : 0);
        neighbor.stepLocomotion(dt, false);
        const nx = 3.4 + .95 * leg, nz = -13.6 - .08 * leg;
        const ny = typeof context.groundHeight === 'function' ? context.groundHeight(nx, nz) : .24;
        neighbor.root.position.set(nx, ny, nz);
        desiredQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, phase < 10.5 ? 1.32 : phase < 21 ? -1.82 : .2);
        neighbor.root.quaternion.slerp(desiredQuat, 1 - Math.exp(-dt * 7));
      }
    }
    const farmerSpeed = Math.max(0, Number(context.farmerSpeed) || 0);
    const hasInteractAnim = Boolean(context.interactKind && Number(context.interactPhase) > 0);
    const forceIdlePose = context.mode === 'drive' || Number(context.petPhase) > 0 || hasInteractAnim;
    // 在 mixer.update 之前还原上一帧的程序化骨骼叠加，彻底杜绝静态轨道（如 Spine）逐帧累积翻转
    result.farmer?.restorePose?.();
    if (result.farmer) {
      result.farmer.move(
        forceIdlePose ? 'Idle' : (context.farmerAction || (context.farmerMoving ? 'Walk' : 'Idle')),
        farmerSpeed,
      );
      result.farmer.stepLocomotion(dt, forceIdlePose);
    }
    const camPos = context.camera?.position;
    for (const m of mixers) {
      if (m.pos && camPos && camPos.distanceToSquared(m.pos) > 4225) {
        m.clock += dt;
        if (m.clock < .1) continue;
        m.mixer.update(m.clock);
        m.clock = 0;
      } else {
        m.mixer.update(dt + m.clock);
        m.clock = 0;
      }
    }
    if (neighbor) {
      neighbor.capturePose?.();
      if (neighborReacting && neighborReact.kind) {
        applySocialGesture(neighbor, neighborReact.kind, 1 - neighborReact.timer / Math.max(.01, neighborReact.dur));
      }
      groundCharacterFeet(neighbor, dt);
    }
    const worker = result.farmer;
    // 记录本帧 mixer 结算后的纯净骨骼姿态，供下一帧还原
    worker?.capturePose?.();
    if (worker) {
      const gain = 1 + (worker.gaitGain - 1) * Math.min(1, worker.locoState * 2);
      scaleLegSwing(worker.leftUpLeg, worker.legRestL, gain);
      scaleLegSwing(worker.rightUpLeg, worker.legRestR, gain);
      worker.busy = context.mode === 'drive' || Number(context.petPhase) > 0 || hasInteractAnim;
      worker.stepWork?.(dt);
      const bend = worker.workWeight > 0 ? worker.workWeight * (worker.workSpec.hipsPitch + worker.workSpec.spineA + worker.workSpec.spineB + worker.workSpec.spineC) * .5 : 0;
      worker.cloakBendU.value = THREE.MathUtils.damp(worker.cloakBendU.value, bend, 10, dt);
    }
    if (worker?.cloakMesh) {
      worker.cloakMesh.visible = context.mode !== 'drive';
      if (worker.cloakSpeedU) {
        worker.cloakSpeedU.value = THREE.MathUtils.damp(worker.cloakSpeedU.value, worker.locoState, 7, dt);
      }
    }
    if (worker?.arm && context.mode === 'drive') {
      // 拖拉机驾驶坐姿：锁定 Hips 与腰背消除 Idle 浮动，平顺握持方向盘随转向联动
      worker.template.position.y = 0;
      worker.groundOffset = 0;
      worker.template.quaternion.identity();
      worker.slopeQuat?.identity();
      driverSteer = THREE.MathUtils.damp(driverSteer, Number(context.steerInput) || 0, 10, dt);
      if (worker.nativeRig) {
        if (worker.hips) worker.hips.position.y -= .15;
        worker.spine?.rotateX(.08);
        worker.spine1?.rotateX(.10);
        worker.leftUpLeg?.rotateX(1.18);
        worker.leftUpLeg?.rotateZ(-.10);
        worker.rightUpLeg?.rotateX(1.18);
        worker.rightUpLeg?.rotateZ(.10);
        worker.leftLeg?.rotateX(-1.26);
        worker.rightLeg?.rotateX(-1.26);
        worker.leftFoot?.rotateX(.22);
        worker.rightFoot?.rotateX(.22);
        worker.leftArm?.rotateX(-.92);
        worker.leftArm?.rotateZ(-.22 + driverSteer * .16);
        worker.leftElbow?.rotateX(-.36);
        worker.arm.rotateX(-.92);
        worker.arm.rotateZ(.22 + driverSteer * .16);
        worker.elbow?.rotateX(-.36);
        worker.head?.rotateY(-driverSteer * .22);
      } else {
        if (worker.hips) {
          worker.hips.position.set(0, .909, 0);
          worker.hips.rotation.set(0, 0, 0);
        }
        worker.spine?.rotation.set(.05, 0, 0);
        worker.spine1?.rotateX(.12);
        if (worker.leftUpLeg) { worker.leftUpLeg.rotation.set(-1.24, .14, .08); }
        if (worker.rightUpLeg) { worker.rightUpLeg.rotation.set(-1.24, -.14, -.08); }
        if (worker.leftLeg) { worker.leftLeg.rotation.set(1.20, 0, 0); }
        if (worker.rightLeg) { worker.rightLeg.rotation.set(1.20, 0, 0); }
        worker.leftFoot?.rotateX(-.18);
        worker.rightFoot?.rotateX(-.18);
        worker.leftArm?.rotateY(-.82);
        worker.leftArm?.rotateZ(.22 + driverSteer * .18);
        worker.leftElbow?.rotateY(-.52);
        worker.arm.rotateY(.82);
        worker.arm.rotateZ(-.22 + driverSteer * .18);
        worker.elbow?.rotateY(.52);
        worker.head?.rotateY(-driverSteer * .22);
      }
    } else if (worker?.arm && Number(context.petPhase) > 0) {
      // 互动摸狗：半蹲屈膝、俯腰低头、左手扶膝稳重心、右手前伸轻揉阿禾头顶
      const petP = THREE.MathUtils.clamp(Number(context.petPhase) || 0, 0, 1);
      const crouch = petP < .22 ? Math.sin((petP / .22) * Math.PI * .5)
        : petP > .78 ? Math.sin(((1 - petP) / .22) * Math.PI * .5) : 1;
      const rub = Math.sin(petP * Math.PI * 6) * crouch;
      if (worker.nativeRig) {
        if (worker.hips) worker.hips.position.y -= .22 * crouch;
        worker.leftUpLeg?.rotateX(.64 * crouch);
        worker.rightUpLeg?.rotateX(.70 * crouch);
        worker.leftLeg?.rotateX(-1.12 * crouch);
        worker.rightLeg?.rotateX(-1.18 * crouch);
        worker.leftFoot?.rotateX(.44 * crouch);
        worker.rightFoot?.rotateX(.44 * crouch);
        worker.spine?.rotateX(.18 * crouch);
        worker.spine1?.rotateX(.22 * crouch);
        worker.head?.rotateX(.20 * crouch);
        rotXYZ(worker.leftArm, 0, .35 * crouch, .72 * crouch);
        worker.leftElbow?.rotateZ(.62 * crouch);
        rotXYZ(worker.arm, -.12 * crouch, -.45 * crouch, -1.02 * crouch + rub * .10);
        worker.elbow?.rotateZ(-.52 * crouch + rub * .08);
        worker.hand?.rotateZ(.18 * rub);
      } else {
        if (worker.hips) {
          worker.hips.position.set(0, .909 - .24 * crouch, 0);
          worker.hips.rotation.set(0, 0, 0);
        }
        worker.leftUpLeg?.rotateX(-.68 * crouch);
        worker.rightUpLeg?.rotateX(-.74 * crouch);
        worker.leftLeg?.rotateX(1.18 * crouch);
        worker.rightLeg?.rotateX(1.24 * crouch);
        worker.leftFoot?.rotateX(-.48 * crouch);
        worker.rightFoot?.rotateX(-.48 * crouch);
        worker.spine?.rotateX(.18 * crouch);
        worker.spine1?.rotateX(.22 * crouch);
        worker.head?.rotateX(.24 * crouch);
        worker.leftArm?.rotateY(-.46 * crouch);
        worker.leftElbow?.rotateY(-.38 * crouch);
        worker.shoulder?.rotateY(.12 * crouch);
        worker.arm.rotateY(.98 * crouch);
        worker.arm.rotateZ(-.20 * crouch + rub * .08);
        worker.elbow?.rotateY(.28 * crouch);
        worker.hand?.rotateX(.20 * crouch + rub * .18);
      }
      groundCharacterFeet(worker, dt, context.groundHeight);
    } else if (worker?.arm && hasInteractAnim) {
      // 主角 5 种程序化骨骼互动动画（宋式揖礼、招手致意、举杯品茗、劳作翻晒、丰收欢呼）
      const p = THREE.MathUtils.clamp(Number(context.interactPhase) || 0, 0, 1);
      const env = p < .20 ? Math.sin((p / .20) * Math.PI * .5)
        : p > .78 ? Math.sin(((1 - p) / .22) * Math.PI * .5) : 1;
      const kind = context.interactKind;
      if (kind === 'greet' || kind === 'wave') {
        applySocialGesture(worker, kind, p);
      } else if (worker.nativeRig && kind === 'drink') {
        // 举杯品茗（Mixamo 逆解：右手平稳抬至唇前 x=-0.08, z=1.42，微仰首轻啜，左手轻抚腰际）
        const sip = p < .35 ? Math.sin((p / .35) * Math.PI * .5)
          : p < .70 ? 1 : Math.sin(((1 - p) / .30) * Math.PI * .5);
        const hold = env * env * (3 - 2 * env);
        worker.spine1?.rotateX(-.06 * sip);
        worker.head?.rotateX(-.12 * sip);
        rotXYZ(worker.arm, 0, -.44 * hold, -1.66 * hold);
        worker.elbow?.rotateZ(-1.66 * hold - .12 * sip);
        worker.hand?.rotateX(-.18 * sip);
        rotXYZ(worker.leftArm, 0, .28 * hold, .42 * hold);
        worker.leftElbow?.rotateZ(.52 * hold);
      } else if (worker.nativeRig && kind === 'craft') {
        // 劳作翻晒（Mixamo 逆解：微俯身，双手前伸至晒场高度交替轻拂翻晒）
        const hold = env * env * (3 - 2 * env);
        const workWave = Math.sin(p * Math.PI * 4) * hold;
        worker.spine?.rotateX(.14 * hold);
        worker.spine1?.rotateX(.12 * hold);
        worker.head?.rotateX(.14 * hold);
        rotXYZ(worker.leftArm, 0, .87 * hold, .70 * hold + workWave * .18);
        worker.leftElbow?.rotateZ(.70 * hold - workWave * .14);
        rotXYZ(worker.arm, 0, -.87 * hold, -1.05 * hold + workWave * .18);
        worker.elbow?.rotateZ(-.35 * hold - workWave * .14);
        worker.hand?.rotateZ(.18 * workWave);
        worker.leftHand?.rotateZ(-.18 * workWave);
      } else if (worker.nativeRig && kind === 'celebrate') {
        // 丰收欢呼（Mixamo 逆解：双臂高举于宽檐竹笠外侧 x=±0.48, z=1.71 零穿帽，轻盈跃步欢呼）
        const hold = env * env * (3 - 2 * env);
        const pulse = Math.sin(p * Math.PI * 4) * .12 * hold;
        if (worker.hips) worker.hips.position.y += .048 * Math.abs(Math.sin(p * Math.PI * 2)) * hold;
        worker.spine?.rotateX(-.07 * hold);
        worker.head?.rotateX(-.10 * hold);
        rotXYZ(worker.leftArm, -2.09 * hold, 0, -.08 * hold + pulse);
        worker.leftElbow?.rotateZ(.12 * hold + pulse);
        rotXYZ(worker.arm, -1.57 * hold, -.44 * hold, -1.40 * hold - pulse);
        worker.elbow?.rotateZ(-.10 * hold - pulse);
      } else if (kind === 'drink') {
        // 举杯品茗：右手抬至唇边轻啜，微微仰首
        const sip = p < .35 ? Math.sin((p / .35) * Math.PI * .5)
          : p < .70 ? 1 : Math.sin(((1 - p) / .30) * Math.PI * .5);
        worker.spine1?.rotateX(-.06 * sip);
        worker.head?.rotateX(-.14 * sip);
        worker.shoulder?.rotateY(.14 * env);
        worker.arm.rotateZ(-.78 * env);
        worker.arm.rotateY(.82 * env);
        worker.elbow?.rotateY(1.08 * env);
        worker.hand?.rotateX(-.20 * sip);
        worker.leftArm?.rotateY(-.32 * env);
        worker.leftElbow?.rotateY(-.28 * env);
      } else if (kind === 'craft') {
        // 劳作翻晒：俯身双手前伸交替轻拂翻晒
        const workWave = Math.sin(p * Math.PI * 4) * env;
        worker.spine?.rotateX(.14 * env);
        worker.spine1?.rotateX(.12 * env);
        worker.head?.rotateX(.16 * env);
        worker.leftArm?.rotateZ(.32 * env);
        worker.leftArm?.rotateY(-.72 * env + workWave * .16);
        worker.leftElbow?.rotateY(-.56 * env - workWave * .12);
        worker.arm.rotateZ(-.32 * env);
        worker.arm.rotateY(.72 * env + workWave * .16);
        worker.elbow?.rotateY(.56 * env - workWave * .12);
        worker.hand?.rotateX(.14 * workWave);
        worker.leftHand?.rotateX(-.14 * workWave);
      } else if (kind === 'celebrate') {
        // 丰收欢呼：双臂高举欢呼，轻盈跃步（RightArm 负 Z、LeftArm 正 Z 为向上抬臂）
        const pulse = Math.sin(p * Math.PI * 4) * .12 * env;
        if (worker.hips) worker.hips.position.y += .045 * Math.abs(Math.sin(p * Math.PI * 2)) * env;
        worker.spine?.rotateX(-.07 * env);
        worker.head?.rotateX(-.10 * env);
        worker.leftShoulder?.rotateZ(.18 * env);
        worker.shoulder?.rotateZ(-.18 * env);
        worker.leftArm?.rotateZ(2.05 * env + pulse);
        worker.leftArm?.rotateY(-.18 * env);
        worker.leftElbow?.rotateZ(.24 * env);
        worker.arm.rotateZ(-2.05 * env - pulse);
        worker.arm.rotateY(.18 * env);
        worker.elbow?.rotateZ(-.24 * env);
      }
      groundCharacterFeet(worker, dt, context.groundHeight);
    } else if (worker?.arm && (context.mode === 'third' || context.mode === 'orbit')) {
      const tool = context.tool || 'harvest';
      const p = Number(context.swingPhase) || 0;
      const swinging = Boolean(context.swingActive);
      const workLean = Number(context.workLean) || 0;
      const turnLean = Number(context.turnLean) || 0;
      const gaitSway = !swinging ? Math.sin(worker.gaitPhase * Math.PI * 2) * Math.min(1, worker.locoState) : 0;
      const runCarry = !swinging ? Math.max(0, worker.locoState - 1) : 0;
      const forwardLean = workLean * .22 + Math.min(1.5, worker.locoState) * .045;
      if (worker.nativeRig) {
        worker.spine?.rotateX(workLean * .16);
        worker.spine?.rotateZ(-turnLean * .26);
      } else {
        worker.spine?.rotation.set(forwardLean, 0, -turnLean * .35);
      }
      let sweep = 0, lift = 0, wristCurl = 0;
      if (swinging) {
        if (p < .22) {
          const t = Math.sin((p / .22) * Math.PI * .5);
          sweep = -.36 * t;
          lift = .24 * t;
        } else if (p < .62) {
          const u = (p - .22) / .40;
          const e = u * u * (3 - 2 * u);
          sweep = -.36 + 1.48 * e;
          lift = .24 - .52 * e;
          wristCurl = .46 * e;
        } else {
          const r = (p - .62) / .38;
          const e = 1 - (1 - r) * (1 - r);
          sweep = 1.12 * (1 - e);
          lift = -.28 * (1 - e);
          wristCurl = .46 * (1 - e);
        }
      }
      if (worker.nativeRig) {
        if (swinging) {
          worker.idleFlavorTime = 0;
          if (tool === 'harvest') {
            worker.arm.rotateX(-.65 - lift * .42);
            worker.arm.rotateY(sweep * .85);
            worker.elbow?.rotateX(-.35);
            worker.spine1?.rotateY(sweep * .18);
          } else {
            worker.arm.rotateX(-.48);
            worker.elbow?.rotateX(-.32);
          }
        } else if (worker.locoState < .06) {
          // 侠客待机丰富微动画轮播（每 6.8s 触发一次，3.0s 顺滑起落）：
          // 0=环顾麦海远眺、1=左手轻按斗笠檐、2=吐纳舒肩轻颠镰刀、3=垂目端详农镰
          worker.idleFlavorTime = (worker.idleFlavorTime || 0) + dt;
          const period = 6.8, activeDur = 3.0;
          const dbg = worker.debugIdleFlavor;
          let kind = -1, u = 0;
          if (dbg && typeof dbg.kind === 'number') {
            kind = dbg.kind;
            u = THREE.MathUtils.clamp(Number(dbg.u) || .5, 0, 1);
          } else {
            const cyc = worker.idleFlavorTime % period;
            if (cyc >= 2.2 && cyc < 2.2 + activeDur) {
              kind = Math.floor(worker.idleFlavorTime / period) % 4;
              u = (cyc - 2.2) / activeDur;
            }
          }
          // 常驻温和自然呼吸与轻微张望
          worker.spine1?.rotateX(Math.sin(time * 1.5) * .016);
          if (kind >= 0) {
            const env = Math.sin(u * Math.PI);
            const smooth = env * env * (3 - 2 * env);
            if (kind === 0) {
              // 环顾麦海：先左望、后右眺，微仰首看天光
              const look = Math.sin(u * Math.PI * 2) * env;
              worker.head?.rotateY(look * .38);
              worker.head?.rotateX(-.09 * smooth);
              worker.spine2?.rotateY(look * .12);
            } else if (kind === 1) {
              // 江湖大侠轻扶竹笠外檐：按 Blender XYZ 顺序（Rz→Ry→Rx）精确外抬左臂、指尖轻贴外侧帽边，零穿发零穿笠
              const tap = Math.sin(Math.min(1, Math.max(0, (u - .25) / .5)) * Math.PI);
              worker.head?.rotateX(.05 * smooth);
              worker.head?.rotateY(.10 * smooth);
              worker.leftArm?.rotateZ(1.12 * smooth + .04 * tap);
              worker.leftArm?.rotateY(.22 * smooth);
              worker.leftArm?.rotateX(-.72 * smooth);
              worker.leftElbow?.rotateZ(1.28 * smooth + .06 * tap);
            } else if (kind === 2) {
              // 吐纳舒肩轻转手腕颠镰
              const twirl = Math.sin(u * Math.PI * 3) * smooth;
              worker.spine1?.rotateX(-.06 * smooth);
              worker.spine2?.rotateX(-.05 * smooth);
              worker.head?.rotateX(-.08 * smooth);
              worker.arm?.rotateZ(-.22 * smooth);
              worker.elbow?.rotateZ(-.42 * smooth);
              worker.hand?.rotateZ(.26 * twirl);
            } else if (kind === 3) {
              // 垂目端详手中月牙农镰
              worker.head?.rotateY(-.28 * smooth);
              worker.head?.rotateX(.18 * smooth);
              worker.spine2?.rotateY(-.09 * smooth);
              worker.arm?.rotateX(-.18 * smooth);
              worker.arm?.rotateZ(-.52 * smooth);
              worker.elbow?.rotateZ(-.82 * smooth);
              worker.hand?.rotateY(.22 * Math.sin(u * Math.PI * 2) * smooth);
            }
          }
        } else {
          // 走路 / 疾步自然伴随微动作：眼神随转向提前眺望、行进间自然顾盼田野、持镰手腕微弛
          worker.idleFlavorTime = 0;
          const walkW = THREE.MathUtils.clamp(1.25 - worker.locoState, 0, 1);
          const scan = Math.sin(time * .62) * .13 * walkW;
          worker.head?.rotateY(scan - turnLean * .42);
          worker.head?.rotateX(Math.sin(time * 1.15) * .035 * walkW);
          worker.spine2?.rotateY(-turnLean * .22 + scan * .25);
          if (walkW > .1) {
            worker.hand?.rotateZ(Math.sin(worker.gaitPhase * Math.PI * 2) * .08 * walkW);
          }
        }
      } else if (tool === 'harvest') {
        worker.shoulder?.rotateY(sweep * .14 + gaitSway * .03);
        worker.arm.rotateY(.22 + sweep * .72 + gaitSway * .08 - runCarry * .06);
        worker.arm.rotateZ(-lift * .32 + runCarry * .05);
        worker.elbow?.rotateY(.26 + Math.max(0, sweep) * .36 + runCarry * .12 - gaitSway * .05);
        worker.hand?.rotateY(wristCurl * .42);
        worker.spine1?.rotateY(sweep * .16);
      } else if (tool === 'seed') {
        worker.arm.rotateY(.34 + (swinging ? Math.sin(p * Math.PI * 2) * .22 : gaitSway * .07));
        worker.elbow?.rotateY(.42 + runCarry * .08);
      } else {
        worker.arm.rotateY(.32 + gaitSway * .06);
        worker.arm.rotateZ(swinging ? -.18 : runCarry * .04);
        worker.elbow?.rotateY(.35 + (swinging ? .20 : runCarry * .08));
      }
      if (worker.workWeight > 0) {
        worker.capturePose?.();
        applyWorkPose(worker, worker.workSpec, worker.workWeight);
      }
      groundCharacterFeet(worker, dt, context.groundHeight);
    } else if (worker && context.mode !== 'drive') {
      groundCharacterFeet(worker, dt, context.groundHeight);
    }
    if (worker && context.mode !== 'drive') trackFootsteps(worker, farmerSpeed, dt);

    for (const wheel of waterWheels) pose(wheel.joint, -((time % wheel.period) / wheel.period) * 360);
    const station = typeof context.station === 'string' ? context.station : context.station?.id;
    for (const pump of pumps) {
      const active = Boolean(context.waterActive) && station === pump.wrapper.userData.station;
      pump.amount = THREE.MathUtils.damp(pump.amount, active ? 1 : 0, 8, dt);
      pose(pump.joint, pump.amount * (7 + 7 * Math.sin(time * 7.5)));
    }
    for (const bucket of buckets) {
      const active = Boolean(context.waterActive) && station === bucket.wrapper.userData.station;
      bucket.amount = THREE.MathUtils.damp(bucket.amount, active ? 1 : 0, 5, dt);
      pose(bucket.joint, bucket.amount * (65 + 8 * Math.sin(time * 5)));
    }
    pourAmount = THREE.MathUtils.damp(pourAmount, context.waterActive ? 1 : 0, 7, dt);
    if (carriedCan) carriedCan.rotation.x = -pourAmount * .42;
    pose(carriedHandle, pourAmount * (18 + 4 * Math.sin(time * 6)));

    if (!cart) return;
    const carrying = Math.max(0, Number(context.carrying) || 0);
    // 徒步农作改用背部竹编种篓承装金穗，小推车静候西陌分仓旁
    const follow = false;
    if (follow) {
      const yaw = Number(context.playerYaw) || 0;
      target.set(context.player.x + Math.sin(yaw) * 2, 0, context.player.z + Math.cos(yaw) * 2);
      target.y = (typeof context.groundHeight === 'function' ? context.groundHeight(target.x, target.z) : 0) - .00614;
      if (!lastFollow || cart.wrapper.position.distanceToSquared(target) > 144) {
        cart.wrapper.position.copy(target); lastCartPosition.copy(target); cart.wrapper.rotation.y = yaw + Math.PI;
      } else {
        cart.wrapper.position.lerp(target, 1 - Math.exp(-dt * 8));
        desiredQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw + Math.PI);
        cart.wrapper.quaternion.slerp(desiredQuat, 1 - Math.exp(-dt * 7));
      }
      temporary.copy(cart.wrapper.position).sub(lastCartPosition); temporary.y = 0;
      const distance = temporary.length();
      if (distance > 1e-5 && distance < 2) {
        target.set(0, 0, -1).applyQuaternion(cart.wrapper.quaternion);
        const direction = temporary.dot(target);
        cartAngle = (cartAngle - Math.sign(direction) * distance / .1923 / DEG) % 360;
      }
      pose(cart.joint, cartAngle); pose(cart.lowJoint, -cartAngle * .1923 / (.145 * 1.23));
    }
    lastFollow = Boolean(follow); lastCartPosition.copy(cart.wrapper.position);
    if (cart.load) cart.load.visible = carrying > 0 && Boolean(follow);
    const viewer = context.camera?.position || context.player;
    if (viewer) {
      const near = cart.wrapper.position.distanceToSquared(viewer) <= 40 * 40;
      cart.high.visible = near;
      if (cart.low) cart.low.visible = !near;
    }
  }

  async function createVisitorActor(palette = {}) {
    const baseId = palette.baseModel || 'farmer-363820';
    const def = ASSET_DEFINITIONS.find(d => d.id === baseId) || ASSET_DEFINITIONS.find(d => d.kind === 'farmer');
    if (!def) return null;
    const embedded = typeof window !== 'undefined' ? window.__FENGHE_EMBEDDED_ASSETS__ : null;
    const cachedGltf = visitorGltfs.get(def.id);
    if (cachedGltf) visitorGltfs.delete(def.id);
    const gltf = cachedGltf || await loader.loadAsync(embedded?.[def.id] || def.path);
    const template = gltf.scene;
    if (!cachedGltf) prepare(template, true, false);
    const root = new THREE.Group();
    root.add(template);
    const mixer = new THREE.AnimationMixer(template);
    const isNativeRig = Boolean(def.nativeRig);
    const refinedClips = isNativeRig ? gltf.animations : refineCharacterClips(gltf.animations, template);
    const clips = Object.fromEntries(refinedClips.map(c => [c.name, mixer.clipAction(c)]));
    const walkDur = clips.Walk?.getClip()?.duration || 1.3333;
    if (clips.Idle) { clips.Idle.enabled = true; clips.Idle.setEffectiveWeight(1); clips.Idle.play(); }
    if (clips.Walk) { clips.Walk.enabled = true; clips.Walk.setEffectiveTimeScale(0); clips.Walk.setEffectiveWeight(0); clips.Walk.play(); }
    let loco = 0, gait = 0, animClock = 0, shadowOn = true, hasPoseBackup = false;
    const actor = {
      root, template, mixer,
      nativeRig: isNativeRig,
      hips: template.getObjectByName('Hips'),
      spine: template.getObjectByName('Spine'),
      spine1: template.getObjectByName('Spine1'),
      spine2: template.getObjectByName('Spine2'),
      head: template.getObjectByName('Head'),
      shoulder: template.getObjectByName('RightShoulder'),
      arm: template.getObjectByName('RightArm'),
      elbow: template.getObjectByName('RightForeArm'),
      hand: template.getObjectByName('RightHand'),
      rightHand: template.getObjectByName('RightHand'),
      leftShoulder: template.getObjectByName('LeftShoulder'),
      leftArm: template.getObjectByName('LeftArm'),
      leftElbow: template.getObjectByName('LeftForeArm'),
      leftHand: template.getObjectByName('LeftHand'),
      leftFoot: template.getObjectByName('LeftFoot'),
      leftToe: template.getObjectByName('LeftToeBase'),
      rightFoot: template.getObjectByName('RightFoot'),
      rightToe: template.getObjectByName('RightToeBase'),
      groundOffset: 0,
    };
    const poseBones = [
      actor.spine, actor.spine1, actor.spine2, actor.head,
      actor.shoulder, actor.arm, actor.elbow, actor.hand,
      actor.leftShoulder, actor.leftArm, actor.leftElbow, actor.leftHand,
    ].filter(Boolean).map(node => ({ node, pos: node.position.clone(), quat: node.quaternion.clone() }));
    actor.step = (dt, moving, speed, camDistSq, interact = null) => {
      // 距离自适应动画降频与阴影开关，保证多角色同屏流畅
      const wantShadow = (!light || light.fhDetail.value > .5) && camDistSq < 1296;
      if (wantShadow !== shadowOn) {
        shadowOn = wantShadow;
        template.traverse(o => { if (o.isMesh) o.castShadow = wantShadow; });
      }
      if (camDistSq > 3364) return;
      const stepInterval = (!interact && camDistSq > 784) ? .066 : 0;
      animClock += dt;
      if (stepInterval > 0 && animClock < stepInterval) return;
      const effDt = animClock;
      animClock = 0;
      if (hasPoseBackup) {
        for (const b of poseBones) { b.node.position.copy(b.pos); b.node.quaternion.copy(b.quat); }
        hasPoseBackup = false;
      }
      const targetLoco = (moving && !interact) ? .85 : 0;
      loco = THREE.MathUtils.damp(loco, targetLoco, 8.5, effDt);
      if (loco < .004 && (!moving || interact)) loco = 0;
      if (clips.Idle) clips.Idle.setEffectiveWeight(1 - loco);
      if (clips.Walk) clips.Walk.setEffectiveWeight(loco);
      if (loco > .005) {
        const rate = THREE.MathUtils.clamp((speed || 0.68) / 1.45, .45, 1.35) / walkDur;
        gait = (gait + effDt * rate) % 1;
        if (clips.Walk) clips.Walk.time = gait * walkDur;
      }
      mixer.update(effDt);
      for (const b of poseBones) { b.pos.copy(b.node.position); b.quat.copy(b.node.quaternion); }
      hasPoseBackup = true;
      if (interact?.kind && interact.phase > 0) {
        applySocialGesture(actor, interact.kind, interact.phase);
      }
      groundCharacterFeet(actor, effDt);
    };
    return actor;
  }

  return result;
}
