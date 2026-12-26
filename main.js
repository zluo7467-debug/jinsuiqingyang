import { carvedTree, bindFengwuBook, computeAlmanac, shichenForPhase } from './stele.js';
import { FARM_TIMING_SPEC, farmingStampReady, rushWindowAt } from './farm-timing.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { createFieldLight, createCropTrail, createSky, createSoftGlowTexture, createVolumetricBeamMaterial } from './field-shaders.js';
import * as THREE from 'three';
import { createWorld } from './world.js';
import { createFarm } from './farm.js';
import { loadPolyfork, ASSET_DEFINITIONS } from './assets.js';
import { GardenAudio } from './audio.js';
import { normalizeSave, makeSaveEnvelope, RELEASE } from './save.js';
import { FIELD_DEFS, STATIONS, MAP_BOUNDS, BASE_HUB_BOUNDS, SPAWN, PARK, WHEAT_START, createCells, fieldAt, nearestStation, inBounds, wheatHillY } from './map.js';
import {
  makeDefaults, GARDEN_CATALOG, GRAND_GATHER_SPEC, sweepAllDrops,
  farmerRank, plumBuffActive, TOOL_NAMES, createWorkEngine, toolRadius,
  cargoFor, cargoTotal, cargoCapacity, workLabel, stationAction, finishCompost, cellSnapshot, stepCellGrowth, tractorFieldBlocked,
  waterCostFor,
  CRAFT_GOODS, SPECIAL_ORDERS, CRAFT_VISITORS,
  ensureCraftState, finishCraftBatches, getSolarCaravan, visitorBondInfo, giftToVisitor,
} from './rules.js';
import { createFieldProps } from './field-props.js';
import { createWorkEffects } from './work-effects.js';
import { createGrade } from './grade.js';
import { createDroneFleet } from './drones.js';
import { createWildlife } from './wildlife.js';
import { createCraftScene } from './craft-scene.js';
import { createGlobalGarden } from './global-garden.js';
import { createCircularMinimap } from './minimap.js';
import {
  PENTAD_CHAPTERS, advancePentad, advanceOrders, orderDef, orderProgress,
  ensureActiveContract, advanceContract, contractDef, contractProgress, rewardText, resolveTaskGuidance,
} from './orders.js';
import {
  SKILLS, MILESTONES, skillPoints, skillStatus, spendSkill, unlockedMilestones,
  currentSolarStage, sampleWeatherAt, dayPeriodLabel, FENGWU_ENTRIES, FENGWU_STAMPS,
} from './progression.js';
import { buildHandheldTool, createBambooBackpack, createWorkshopShowcase } from './tools-3d.js';
import { createAtmosphere } from './atmosphere.js';
import { createCraftModals } from './modal-craft.js';
import { createWorkshopModal } from './modal-workshop.js';
import { createStationDock } from './station-dock.js';
import { icon } from './icons.js';

const $ = id => document.getElementById(id);
const compactRender = () => innerWidth < 800 || matchMedia('(pointer: coarse)').matches;
function icons(root = document) { root.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon)); }
icons();

const STORAGE_KEY = 'fenghe-field-v1';
const BACKUP_RING_KEY = 'fenghe-field-backups-v1';
const CORRUPT_KEY = 'fenghe-field-corrupt-v1';
const RESET_BACKUP_KEY = 'fenghe-field-reset-backup-v1';
const UI_SCALE_KEY = 'fenghe-ui-scale-v1';
let uiScale = 'normal';
try {
  const savedScale = localStorage.getItem(UI_SCALE_KEY);
  if (savedScale === 'compact' || savedScale === 'normal' || savedScale === 'large') uiScale = savedScale;
} catch {}
function applyUiScale(next = uiScale) {
  uiScale = next;
  if (next === 'normal') delete document.documentElement.dataset.uiScale;
  else document.documentElement.dataset.uiScale = next;
  try { localStorage.setItem(UI_SCALE_KEY, next); } catch {}
}
function uiScaleLabel() { return uiScale === 'compact' ? '紧凑 88%' : uiScale === 'large' ? '舒展 112%' : '标准 100%'; }
applyUiScale(uiScale);
const HUD_MODE_KEY = 'fenghe-hud-mode-v1';
let hudMinimal = true;
try { if (localStorage.getItem(HUD_MODE_KEY) === 'full') hudMinimal = false; } catch {}
function applyHudMode() { document.body.classList.toggle('hud-minimal', hudMinimal); }
function hudModeLabel() { return hudMinimal ? '留白' : '完整'; }
applyHudMode();
const defaults = makeDefaults;
let data = defaults(), savedCells = null, saveLoadIssue = false, saveProtectedUntilReset = false, recoveredFromBackup = false;
try {
  const rawSaved = localStorage.getItem(STORAGE_KEY);
  const saved = JSON.parse(rawSaved || 'null');
  if (saved) { data = normalizeSave(saved, defaults()); savedCells = data.cells; }
} catch {
  saveLoadIssue = true;
  try {
    const rawSaved = localStorage.getItem(STORAGE_KEY);
    if (rawSaved) localStorage.setItem(CORRUPT_KEY, rawSaved);
    const ring = JSON.parse(localStorage.getItem(BACKUP_RING_KEY) || '[]');
    if (Array.isArray(ring)) {
      for (const item of ring) {
        try {
          const rec = normalizeSave(JSON.parse(item), defaults());
          data = rec; savedCells = data.cells;
          recoveredFromBackup = true; saveLoadIssue = false;
          break;
        } catch {}
      }
    }
    if (!recoveredFromBackup) saveProtectedUntilReset = true;
  } catch {}
}
delete data.cells;
ensureActiveContract(data);

const cells = createCells();
if (savedCells) cells.forEach((cell, i) => Object.assign(cell, savedCells[i]));
const workEngine = createWorkEngine(cells);

let playing = false, ready = false, resetting = false, modalKind = '', mode = 'orbit', tool = 'harvest', cockpit = false;
let driveCamMode = 'cinematic', driveCamDist = 5.8, driveCamYaw = 0, driveCamLateral = 0, driveOrbitYaw = 0, driveOrbitPitch = 0, driveOrbitIdle = 0, driveLookDrag = false;
let debugCamTween = null, debugDriveOrbitLock = false;
let modalNeedsFrame = false, photoMode = false, photoPrevious = null, photoLight = 'current';
let timelapse = null;
const TIMELAPSE_CYCLE = 24;
let cinematicOrbit = false, activeCamPreset = '';
const CAMERA_PRESETS = {
  courtyard: { name: '云禾大院', target: [8.5, 1.4, -14.2], yaw: -.58, phi: 1.12, distance: 32 },
  wheat: { name: '南风麦海', target: [WHEAT_START.x, .6, WHEAT_START.z + 2], yaw: .68, phi: 1.04, distance: 31 },
  brook: { name: '溪畔青秧', target: [21.5, .4, 6.5], yaw: -.92, phi: 1.06, distance: 28 },
  tea: { name: '晒场茶寮', target: [7.2, .8, 20.5], yaw: .42, phi: 1.08, distance: 30 },
};
const CAM_KEYS = { F1: 'courtyard', F2: 'wheat', F3: 'brook', F4: 'tea' };
let directorReel = null;
let scrollTour = null, tourStarting = false;
const DIRECTOR_SHOTS = [
  {
    name: '云禾大院 · 晚照定场',
    duration: 5.5,
    mode: 'orbit',
    from: { target: [8.5, 1.5, -14.2], yaw: -.78, phi: 1.18, distance: 34 },
    to:   { target: [8.5, 1.8, -14.2], yaw: -.34, phi: 1.06, distance: 29 },
  },
  {
    name: '南风麦海 · 逆光贴地推镜',
    duration: 7.0,
    mode: 'orbit',
    from: { target: [WHEAT_START.x - 2, .55, WHEAT_START.z + 3], yaw: .48, phi: 1.24, distance: 25 },
    to:   { target: [WHEAT_START.x + 4, .75, WHEAT_START.z - 1], yaw: .88, phi: 1.14, distance: 21 },
  },
  {
    name: '田间实景 · 越肩巡麦挥镰',
    duration: 6.0,
    mode: 'third',
    liveHarvest: true,
    spawn: [WHEAT_START.x - 1.2, WHEAT_START.z + 4.2],
    yawFrom: .22,
    yawTo: -.18,
    pitch: -.16,
  },
  {
    name: '溪畔青秧 · 水光倒影',
    duration: 5.5,
    mode: 'orbit',
    from: { target: [21.2, .45, 8.2], yaw: -1.12, phi: 1.16, distance: 26 },
    to:   { target: [21.8, .55, 4.5], yaw: -.68, phi: 1.05, distance: 23 },
  },
  {
    name: '晒场茶寮 · 暮色全景拉远',
    duration: 6.0,
    mode: 'orbit',
    from: { target: [7.2, .8, 19.5], yaw: .34, phi: 1.14, distance: 25 },
    to:   { target: [8.0, 1.4, 2.0], yaw: .62, phi: .94, distance: 58 },
  },
];
const DIRECTOR_TOTAL = DIRECTOR_SHOTS.reduce((s, x) => s + x.duration, 0);
let recordingMode = false, introFlight = null, farmAlertKey = '', farmAlertTimer = 0, farmAlertHideTimer = 0;
let lastTimingFloatAt = -Infinity;
let autoRatio = Math.min(devicePixelRatio, compactRender() ? 1.35 : 2.0), perfTime = 0, perfFrames = 0, slowSamples = 0, fastSamples = 0, autoQualityStage = 0, qualitySwitchCooldown = 0;
let forcedWork = false, weather = 'sun', elapsed = 0, saveClock = 0, backupClock = 60, growClock = 0, uiClock = 0, toastTimer = 0, saveDirty = false;
let actionCooldown = 0, noActionCooldown = 0, swingPhase = 0, swingActive = false, thirdDist = 2.65, walkBouncePhase = 0, prevStepIndex = 0, isSprinting = false, isMovingFrame = false, cameraSnap = true, shakeTimer = 0, comboCount = 0, comboTimer = 0, autoDepotTimer = 0;
let tractor = null, wheels = [], steering = [], gears = [], tractorSpeed = 0, tractorThrottle = 0, tractorSteer = 0, boardedFrom = 'orbit', boardingTime = 0, driveDust = 0, seenMilestones = unlockedMilestones(data);
let chenLineIdx = 0;
let farmerYaw = 0, farmerTurnLean = 0, farmerWorkLean = 0, pettingTimer = 0, rainWarnCooldown = 0;
let interactKind = '', interactTimer = 0, interactDur = 1.4;
function playInteractAnim(kind, dur = 1.45, facePos = null) {
  if (!playing || mode === 'drive') return;
  interactKind = kind; interactDur = dur; interactTimer = dur; swingActive = false;
  if (facePos && (mode === 'walk' || mode === 'third')) {
    farmerYaw = Math.atan2(player.position.x - facePos.x, player.position.z - facePos.z);
  }
}
function performSocialGesture(kind = 'greet') {
  if (!playing || mode === 'drive') return;
  const dur = kind === 'greet' ? 1.55 : 1.4;
  const p = actorPosition();
  const chenPos = assetScene?.neighbor?.root?.position;
  if (chenPos && Math.hypot(p.x - chenPos.x, p.z - chenPos.z) < 7.5) {
    playInteractAnim(kind, dur, chenPos);
    assetScene?.reactNeighbor?.(kind, p, dur + .15);
    audio.play('plum');
    toast(kind === 'greet'
      ? '老陈拱手回礼：「芒种时节，见礼了！麦田风色正好。」'
      : '老陈笑着扬手致意：「今日好精神，去田间看看麦穗吧！」', 'book', 3400);
    return;
  }
  const reacted = craftScene.reactNearby?.(p, kind, 7.5, dur + .15);
  if (reacted) {
    playInteractAnim(kind, dur, reacted.pos);
    audio.play('plum');
    toast(reacted.reply, kind === 'greet' ? 'book' : 'wind', 3600);
    return;
  }
  const dogPos = wildlife.getDogPosition?.();
  if (dogPos && Math.hypot(p.x - dogPos.x, p.z - dogPos.z) < 6.5) {
    playInteractAnim(kind, dur, dogPos);
    wildlife.callDog(player.position);
    audio.play('plum');
    toast(kind === 'greet' ? '阿禾摇着尾巴跑来嗅了嗅你的手！' : '向阿禾招了招手，它欢快地小跑过来！', 'wind', 2800);
    return;
  }
  playInteractAnim(kind, dur);
  toast(kind === 'greet' ? '抱拳揖礼 · 宋式见礼' : '扬手致意 · 清风相迎', kind === 'greet' ? 'book' : 'wind', 2200);
}
const punchOffset = new THREE.Vector3();
const seatOffset = new THREE.Vector3();
const petTargetPos = new THREE.Vector3();
const rayDir = new THREE.Vector3();
const tmpCamShoulder = new THREE.Vector3();
const tractorSeatAnchor = new THREE.Group();
const tmpDest = new THREE.Vector3();
const tmpUnitY = new THREE.Vector3(0, 1, 0);
let vehiclePointerActive = false, assetScene = null, waypoint = null, stationHold = 0, stationHoldId = '', activeStation = null, facilityHeld = false;
let workFeedback = { progress: 0, label: '', active: 0 }, workSoundTimer = 0, walkDistanceFrame = 0;
let vistaWheatAcc = 0, vistaRiceAcc = 0, vistaRiceCoinAcc = 0;
let lastFocus = null, lastPointer = { x: 0, y: 0 }, pointerDown = false, orbitDrag = false, touchLook = false, hovered = null;
const keys = new Set(), vehicleBox = new THREE.Box3(), worldLabel = new THREE.Vector3();
const workshopShowcase = createWorkshopShowcase();

const audio = new GardenAudio();
audio.setMuted(data.muted);
audio.setVolume(data.volume);
window.__fengheGetAudioStream = () => audio.getStream();
window.__fengheStartDirectorOnly = () => startDirectorReel(false);

const canvas = $('scene');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); }
catch (e) { $('fatal').hidden = false; throw e; }
renderer.setPixelRatio(data.quality === 'auto' ? autoRatio : Math.min(devicePixelRatio, data.quality === 'high' ? 2.0 : 1));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = data.quality !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const grade = createGrade(renderer);
grade.setQuality(data.quality);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#d1dec0');
scene.fog = new THREE.FogExp2('#d1dec0', .0048);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .08, 380);
const hemi = new THREE.HemisphereLight('#eef4e2', '#526542', 1.45);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffedc3', 2.8);
sun.position.set(-28, 42, 24);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(data.quality === 'high' || !compactRender() ? 2048 : 1024);
Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 45, bottom: -45, near: 12, far: 140 });
sun.shadow.bias = -.00035;
sun.shadow.normalBias = .025;
sun.shadow.radius = 2.2;
sun.target.position.set(0, 0, -2);
scene.add(sun, sun.target);

const light = createFieldLight();
light.fhDetail.value = data.quality === 'low' ? 0 : 1;
const cropTrail = createCropTrail(renderer, light);
cropTrail.setEnabled(data.quality !== 'low');
const trailStamps = Array.from({ length: 8 }, () => ({ x: 0, z: 0, r: 0, strength: 0, dx: 0, dz: 0 }));
const trailTrailerPos = new THREE.Vector3();
const prevPlayerXZ = new THREE.Vector2(SPAWN.x, SPAWN.z);
const prevDogXZ = new THREE.Vector2(0, 0);
let prevDogValid = false;
createSky(scene, light);



const world = createWorld(scene, light);
const farm = createFarm(scene, cells, light, world.terrainHeight, world.vistaPaddies);
farm.setQuality?.(data.quality);
const fieldProps = createFieldProps(scene, cells, light);
const workEffects = createWorkEffects(scene, light);
const drones = createDroneFleet({ scene, cells, farm, fieldProps, workEffects, audio });
const wildlife = createWildlife(scene, { groundHeight: world.groundHeight, audio, colliders: world.colliders });
const craftScene = createCraftScene(scene, light);
const globalGarden = createGlobalGarden(scene, light);
function createPhenologyFx(scene) {
  const dummy = new THREE.Object3D();
  const merge = parts => { const g = mergeGeometries(parts, false); parts.forEach(p => p.dispose()); return g; };
  const mantisGeo = merge([
    new THREE.CylinderGeometry(.0055, .008, .072, 6).rotateX(Math.PI / 2),
    new THREE.ConeGeometry(.009, .024, 5).rotateX(-Math.PI / 2).translate(0, .006, -.048),
    new THREE.BoxGeometry(.004, .004, .048).rotateX(.85).translate(.009, .015, -.042),
    new THREE.BoxGeometry(.004, .004, .048).rotateX(.85).translate(-.009, .015, -.042),
    new THREE.BoxGeometry(.003, .003, .044).rotateX(-.48).translate(.01, -.005, .044),
    new THREE.BoxGeometry(.003, .003, .044).rotateX(-.48).translate(-.01, -.005, .044),
  ]);
  const MANTIS_MAX = 36;
  const mantises = new THREE.InstancedMesh(mantisGeo, new THREE.MeshStandardMaterial({ color: '#739148', roughness: .78, flatShading: false }), MANTIS_MAX);
  mantises.name = 'Pentad one mantis nymphs';
  mantises.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mantises.frustumCulled = false; mantises.visible = false;
  scene.add(mantises);
  const mantisSlots = Array.from({ length: MANTIS_MAX }, () => ({ x: 0, y: 0, z: 0, yaw: 0, phase: 0, on: false }));
  let mantisClock = 99, mantisActive = 0, mantisDirty = true;
  function placeMantises(actor, wanted) {
    mantisClock = 0; mantisActive = 0; mantisDirty = true;
    if (!wanted) { mantises.visible = false; return; }
    const found = [];
    for (const c of cells) {
      if (c.kind !== 'wheat' || c.state !== 'ripe' || c.lodged) continue;
      const d = Math.hypot(c.x - actor.x, c.z - actor.z);
      if (d > 24 || d < 3.2) continue;
      const pick = Math.abs(Math.sin(c.x * 12.9898 + c.z * 78.233) * 43758.5453) % 1;
      if (pick > .3) continue;
      found.push({ c, d });
    }
    found.sort((a, b) => a.d - b.d);
    for (const { c } of found.slice(0, MANTIS_MAX)) {
      const s = mantisSlots[mantisActive++];
      s.x = c.x + ((c.x * 13.7) % 1 - .5) * .6; s.z = c.z + ((c.z * 9.1) % 1 - .5) * .6;
      s.y = .03 + wheatHillY(s.x, s.z) + .78; s.yaw = (c.x * 3.3 + c.z) % 6.283; s.phase = (c.x * 1.7 + c.z * 2.9) % 6.283; s.on = true;
    }
    for (let i = mantisActive; i < MANTIS_MAX; i++) mantisSlots[i].on = false;
    mantises.visible = mantisActive > 0;
  }
  function updateMantises(dt, time, actor, wanted) {
    mantisClock += dt;
    if (mantisClock > 1.5) placeMantises(actor, wanted);
    if (!mantises.visible) return;
    let near = false;
    for (let i = 0; i < mantisActive; i++) if (Math.hypot(mantisSlots[i].x - actor.x, mantisSlots[i].z - actor.z) < 7.5) { near = true; break; }
    if (!near && !mantisDirty) return;
    mantisDirty = false;
    for (let i = 0; i < MANTIS_MAX; i++) {
      const s = mantisSlots[i];
      if (!s.on) { dummy.position.set(0, -60, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(.0001); dummy.updateMatrix(); mantises.setMatrixAt(i, dummy.matrix); continue; }
      const close = near && Math.hypot(s.x - actor.x, s.z - actor.z) < 7.5;
      const sway = close ? Math.sin(time * 2.6 + s.phase) * .28 : 0;
      const hop = close ? Math.max(0, Math.sin(time * 3.8 + s.phase * 2)) * .018 : 0;
      dummy.position.set(s.x, s.y + hop, s.z);
      dummy.rotation.set(close ? -.22 + sway * .12 : -.22, s.yaw + sway, 0);
      dummy.scale.setScalar(close ? .78 : .65);
      dummy.updateMatrix();
      mantises.setMatrixAt(i, dummy.matrix);
    }
    mantises.instanceMatrix.needsUpdate = true;
  }

  const shrikeGeo = merge([
    new THREE.ConeGeometry(.05, .36, 5).rotateX(-Math.PI / 2),
    new THREE.BoxGeometry(.66, .012, .17),
    new THREE.BoxGeometry(.03, .02, .2).translate(0, 0, .2),
  ]);
  const SHRIKE_MAX = 5;
  const shrikes = new THREE.InstancedMesh(shrikeGeo, new THREE.MeshStandardMaterial({ color: '#5a5048', roughness: .85, flatShading: true }), SHRIKE_MAX);
  shrikes.name = 'Pentad two shrikes';
  shrikes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shrikes.frustumCulled = false; shrikes.visible = false;
  scene.add(shrikes);
  let shrikeFlight = null;
  function startShrikeFlyby(actor) {
    const yaw = Math.random() * Math.PI * 2, dx = Math.cos(yaw), dz = Math.sin(yaw);
    shrikeFlight = { t: 0, dur: 9, x: actor.x - dx * 52, z: actor.z - dz * 52, dx, dz, y: 8.5 + Math.random() * 2.5 };
    shrikes.visible = true;
  }
  function updateShrikes(dt, time) {
    const f = shrikeFlight;
    if (!f) return;
    f.t += dt;
    if (f.t >= f.dur) { shrikeFlight = null; shrikes.visible = false; return; }
    for (let i = 0; i < SHRIKE_MAX; i++) {
      const along = f.t * 12 - i * 3.4, side = (i - 2) * 1.7;
      dummy.position.set(f.x + f.dx * along - f.dz * side, f.y + Math.sin(time * 1.3 + i) * .7 + i * .35, f.z + f.dz * along + f.dx * side);
      dummy.rotation.set(0, Math.atan2(-f.dx, -f.dz), Math.sin(time * 9 + i * 1.3) * .22);
      dummy.scale.set(.55 + .45 * Math.abs(Math.sin(time * 9 + i * 1.3)), 1, 1);
      dummy.updateMatrix();
      shrikes.setMatrixAt(i, dummy.matrix);
    }
    shrikes.instanceMatrix.needsUpdate = true;
  }

  const FLY_MAX = 42;
  const flies = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.05, 0), new THREE.MeshBasicMaterial({ color: '#eaff9e', transparent: true, opacity: .92, blending: THREE.AdditiveBlending, depthWrite: false }), FLY_MAX);
  flies.name = 'Pentad three fireflies';
  flies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flies.frustumCulled = false; flies.visible = false;
  scene.add(flies);
  const flyCenter = new THREE.Vector3();
  let flyPrimed = false;
  function updateFlies(dt, time, actor, night, weather, stage) {
    const on = stage >= 2 && night > .5 && weather !== 'rain';
    flies.visible = on;
    if (!on) { flyPrimed = false; return; }
    if (!flyPrimed) { flyCenter.copy(actor); flyPrimed = true; }
    flyCenter.lerp(actor, 1 - Math.exp(-dt * .6));
    for (let i = 0; i < FLY_MAX; i++) {
      const a = i * 2.399 + time * (.05 + (i % 5) * .012), r = 4 + (i * 7.31) % 22;
      const x = flyCenter.x + Math.cos(a) * r, z = flyCenter.z + Math.sin(a) * r;
      dummy.position.set(x, world.groundHeight(x, z) + .45 + (i % 7) * .3 + Math.sin(time * .9 + i) * .25, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(.35 + .65 * Math.max(0, Math.sin(time * 2.3 + i * 1.7)));
      dummy.updateMatrix();
      flies.setMatrixAt(i, dummy.matrix);
    }
    flies.instanceMatrix.needsUpdate = true;
  }

  function update(dt, time, actor, night, weather, stage) {
    updateMantises(dt, time, actor, stage === 0 || Boolean(scrollTour));
    updateShrikes(dt, time);
    updateFlies(dt, time, actor, night, weather, stage);
  }
  return { update, startShrikeFlyby };
}
const phenology = createPhenologyFx(scene);

// 3D 体积引路光柱（菲涅尔柔边消融 + 升腾丝缕流光）
const beaconGroup = new THREE.Group();
const beaconBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(.18, .54, 18, 20, 1, true),
  createVolumetricBeamMaterial('#8ff2db', {
    opacity: .42, speed: 1.45, fresnelPow: 1.4, bottomFade: .08, topFade: .46, streakScale: 7.0, streakStrength: .40,
  }),
);
beaconBeam.position.y = 9;
beaconGroup.add(beaconBeam);
beaconGroup.visible = false;
scene.add(beaconGroup);

const player = { position: new THREE.Vector3(SPAWN.x, world.groundHeight(SPAWN.x, SPAWN.z), SPAWN.z), yaw: 0, pitch: -.2 };
const orbit = { target: new THREE.Vector3(), yaw: 0, phi: 0, distance: 0 };
function titleCamera() {
  // 东向斜望宋风「观稼阁」飞檐、古井青石庭院与绿秧水田，彻底避开西南车棚现代农车
  orbit.target.set(10.8, 2.45, -15.6);
  orbit.yaw = .78;
  orbit.phi = 1.42;
  orbit.distance = 22.8;
}
titleCamera();
window.__fengheDebug = {
  orbit, camera, player, CAMERA_PRESETS,
  get playing() { return playing; },
  get mode() { return mode; },
  get photoMode() { return photoMode; },
  get data() { return data; },
  get audio() { return audio; },
  setCam(target, yaw, phi, distance) {
    if (!playing) return false;
    if (introFlight) finishIntroFlight();
    if (mode !== 'orbit') setView('orbit', false);
    orbit.target.set(target[0], target[1], target[2]);
    orbit.yaw = yaw; orbit.phi = phi; orbit.distance = distance;
    cameraSnap = true;
    return true;
  },
  setPhotoLight(name) { document.querySelector(`[data-light="${name}"]`)?.click(); },
  enterPhoto() { if (playing && !photoMode) togglePhoto(); },
  exitPhoto() { if (photoMode) togglePhoto(); },
  farmerPose(opts) { return assetScene?.farmer?.setWorkPose?.({ tool: 'harvest', swingActive: false, swingPhase: 0, working: false, mode: 'third', dt: 0, elapsed: 0, ...opts }) === true; },
  tourSeek(sec) { if (!scrollTour) return false; scrollTour.elapsed = sec; stepScrollTour(0); return true; },
  tourInfo() {
    if (!scrollTour) return null;
    return { beat: TOUR_BEATS[scrollTour.beat]?.id, elapsed: scrollTour.elapsed, weather, time: data.time, mode, tool, pos: [player.position.x, player.position.z], stats: data.stats };
  },
  setTourClean(on) {
    const clean = Boolean(on);
    document.body.classList.toggle('tour-clean', clean);
    audio.suppressVoice = clean;
    if (clean) beaconGroup.visible = false;
    return clean;
  },
  setCinemaClean(on) {
    const clean = Boolean(on);
    document.body.classList.toggle('cinema-clean', clean);
    if (clean) beaconGroup.visible = false;
    return clean;
  },
  setHudMode(full, expandOrders = false) {
    hudMinimal = !full;
    applyHudMode();
    const box = $('orders'), toggle = $('orders-toggle');
    if (box) box.classList.toggle('focused', !expandOrders);
    if (toggle) {
      toggle.textContent = expandOrders ? '收起' : '展开';
      toggle.setAttribute('aria-expanded', String(Boolean(expandOrders)));
    }
    return { hudMinimal, expandOrders: Boolean(expandOrders) };
  },
  setView(next, announce = false) { if (playing) setView(next, announce); return mode; },
  selectTool(t) { selectTool(t); return tool; },
  setPlayer(x, z, yaw, pitch = -.16) {
    const y = Math.max(0, world.groundHeight(x, z));
    player.position.set(x, y, z);
    if (typeof yaw === 'number') { player.yaw = yaw; farmerYaw = yaw; }
    if (typeof pitch === 'number') player.pitch = pitch;
    farmer.position.copy(player.position);
    farmer.rotation.set(0, farmerYaw, 0);
    cameraSnap = true;
    return [x, y, z];
  },
  setTime(t) { data.time = Number(t) || 0; updateHUD(); return data.time; },
  primeAtmosphere() {
    for (let k = 0; k < 24; k++) atmosphere.update(0.25);
    return true;
  },
  setInput({ w, s, a, d, work } = {}) {
    const map = [['KeyW', w], ['KeyS', s], ['KeyA', a], ['KeyD', d]];
    for (const [code, on] of map) {
      if (on === true) keys.add(code);
      else if (on === false) keys.delete(code);
    }
    if (typeof work === 'boolean') forcedWork = work;
    return { keys: [...keys], forcedWork };
  },
  animateCam(from, to, durationSec = 4) {
    if (introFlight) finishIntroFlight();
    if (playing && mode !== 'orbit') setView('orbit', false);
    debugCamTween = {
      t: 0,
      dur: Math.max(.05, Number(durationSec) || 4),
      from: { target: [...from.target], yaw: from.yaw, phi: from.phi, distance: from.distance },
      to: { target: [...to.target], yaw: to.yaw, phi: to.phi, distance: to.distance },
    };
    orbit.target.set(from.target[0], from.target[1], from.target[2]);
    orbit.yaw = from.yaw; orbit.phi = from.phi; orbit.distance = from.distance;
    cameraSnap = true;
    return true;
  },
  stopCamTween() { debugCamTween = null; return true; },
  resetTitleCam() { debugCamTween = null; titleCamera(); cameraSnap = true; return true; },
  setDriveOrbit(yaw, pitch, dist, lock = true) {
    if (typeof yaw === 'number') driveOrbitYaw = yaw;
    if (typeof pitch === 'number') driveOrbitPitch = pitch;
    if (typeof dist === 'number') driveCamDist = dist;
    driveOrbitIdle = 0;
    debugDriveOrbitLock = Boolean(lock);
    return { driveOrbitYaw, driveOrbitPitch, driveCamDist, debugDriveOrbitLock };
  },
  clearPack() { data.pack.grain = 0; data.pack.straw = 0; updateHUD(); return true; },
  prepShowcaseState({ keepNotStarted = false } = {}) {
    const raw = defaults();
    raw.started = !keepNotStarted;
    raw.time = 18;
    raw.grain = 160; raw.coins = 260; raw.seeds = 80; raw.compost = 24; raw.straw = 30; raw.water = 100;
    raw.equipment = { sickle: 2, magnet: 2, planter: 2, waterer: 2, tractor: 3 };
    raw.drones = { seeder: 2, nectar: 2, harvester: 2 };
    raw.estate = { archway: false, lanterns: true, aqueduct: true, spiritVat: true };
    raw.garden = Object.fromEntries(Object.entries(GARDEN_CATALOG).map(([id, item]) => [id, item.levels.length]));
    const cs = ensureCraftState(raw);
    for (const key of Object.keys(CRAFT_GOODS)) cs[key] = 3;
    for (const visitor of CRAFT_VISITORS) cs.affinity[visitor.id] = 40;
    raw.upgrades = SKILLS.map(s => s.id);
    raw.stamps = FENGWU_STAMPS.slice(0, 4).map(s => s.id);
    raw.visitedFields = FIELD_DEFS.map(f => f.id);
    raw.tractorUnlocked = true;
    raw.pentadStage = 1;
    raw.contractsDone = 4;
    for (const key of ['muted', 'volume', 'quality', 'lookSensitivity', 'reduceShake']) raw[key] = data[key];
    const freshCells = createCells();
    raw.cells = freshCells.map(cellSnapshot);
    data = normalizeSave(raw, defaults());
    const restoredCells = data.cells;
    delete data.cells;
    cells.forEach((c, i) => { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, freshCells[i], restoredCells?.[i]); });
    resetLodgedTracking();
    seenMilestones = unlockedMilestones(data);
    farmAlertKey = ''; hideFarmAlert(); atmosphere.resetWarnings(); lastTimingFloatAt = -Infinity;
    ensureActiveContract(data);
    farm.refreshAll();
    farm.resetVistaHarvest?.();
    fieldProps.refreshAll();
    workEngine.reset();
    cropTrail.reset();
    refreshHandEquipment();
    updateHUD();
    return true;
  },
  openStation(id, subTab = '') {
    const st = STATIONS.find(s => s.id === id || s.type === id);
    if (!st) return false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    keys.clear(); pointerDown = false; forcedWork = false; facilityHeld = false;
    return stationDock.open(st, subTab);
  },
  triggerStationById(id) {
    const st = STATIONS.find(s => s.id === id || s.type === id);
    if (!st) return false;
    return triggerStation(st);
  },
  npcPos(id) {
    const p = npcWorldPos(id);
    return p ? [p.x, world.groundHeight(p.x, p.z), p.z] : null;
  },
  openNpc(id) {
    const p = npcWorldPos(id);
    if (!p) return false;
    const tx = p.x, tz = p.z;
    // Frame NPC cleanly away from the drying shed/tea pavilion roof pillars
    let px = tx - 1.55, pz = tz - 1.25;
    if (id === 'painter') { px = tx - 2.0; pz = tz + 0.35; }
    else if (id === 'chen') { px = tx + 1.15; pz = tz + 1.65; }
    const py = Math.max(0, world.groundHeight(px, pz));
    setView('third', false);
    player.position.set(px, py, pz);
    const yaw = Math.atan2(px - tx, pz - tz);
    player.yaw = yaw; farmerYaw = yaw; player.pitch = -.06;
    farmer.position.copy(player.position); farmer.rotation.set(0, farmerYaw, 0);
    cameraSnap = true;
    openNpcDialog(id);
    return true;
  },
  closeOverlays() {
    if (modalKind) closeModal();
    stationDock.close();
    if (typeof closeNpcDialog === 'function') closeNpcDialog();
    return true;
  },
  whistle() { $('whistle-btn')?.click(); return true; },
  grandGather() { triggerGrandGather(); return true; },
  openWorkshopTab(tab = 'equipment') { if (!playing) return false; openWorkshop(tab); return true; },
  openCraftTab(tab = 'drying') { if (!playing) return false; openCraftModal(tab); return true; },
  openAlbum() { if (!playing) return false; openAlbum(); return true; },
  getHarvestCount() { return window.__harvestSfxCount || 0; },
  state() { return { grain: data.grain, coins: data.coins, time: data.time, mode, tool, started: data.started, pentadStage: data.pentadStage, saved: JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')?.grain }; },
  openDial() { if (!playing) return false; openDialBox(); return true; },
  lodge(count = 60, x = null, z = null) {
    let n = 0;
    const order = cells.map((c, i) => i).filter(i => cells[i].kind === 'wheat' && cells[i].state === 'ripe' && !cells[i].lodged);
    if (x !== null && z !== null) order.sort((a, b) => Math.hypot(cells[a].x - x, cells[a].z - z) - Math.hypot(cells[b].x - x, cells[b].z - z));
    for (const i of order.slice(0, count)) { cells[i].lodged = true; cells[i].cutProgress = 0; n++; }
    const timing = data.farmTiming || (data.farmTiming = {});
    timing.lodgedCells = (timing.lodgedCells || 0) + n;
    timing.lodgedGrainLost = (timing.lodgedGrainLost || 0) + n * 2;
    syncLodgedSet(true);
    return n;
  },
  openFinale() { openSeasonFinale(); return true; },
  placeCart(x, z, yaw = 0) { if (!tractor) return false; tractor.position.set(x, 0, z); tractor.rotation.y = yaw; tractorSpeed = 0; tractorThrottle = 0; driveCamYaw = yaw; cameraSnap = true; return true; },
  setQuality(q) {
    if (!['low', 'auto', 'high'].includes(q)) return data.quality;
    data.quality = q;
    applyQuality();
    return data.quality;
  },
  resetFreshFields() {
    const freshCells = createCells();
    cells.forEach((c, i) => {
      for (const k of Object.keys(c)) delete c[k];
      Object.assign(c, freshCells[i]);
    });
    if (data.farmTiming) {
      data.farmTiming.lodgedCells = 0;
      data.farmTiming.lodgedGrainLost = 0;
    }
    data.rainMoldActive = false;
    data.rainLodgeActive = false;
    resetLodgedTracking();
    farm.refreshAll();
    farm.resetVistaHarvest?.();
    fieldProps.refreshAll();
    workEngine.reset();
    cropTrail.reset();
    updateHUD();
    return true;
  },
  setEquipment(eqObj = {}) {
    data.equipment = { ...(data.equipment || { sickle: 0, magnet: 0, planter: 0, waterer: 0, tractor: 0 }), ...eqObj };
    refreshHandEquipment();
    updateHUD();
    return { ...data.equipment };
  },
  setUpgrades(list = []) {
    data.upgrades = Array.isArray(list) ? [...list] : [];
    updateHUD();
    return [...data.upgrades];
  },
  setDrones(dObj = {}) {
    data.drones = { ...(data.drones || { seeder: 0, nectar: 0, harvester: 0 }), ...dObj };
    updateHUD();
    return { ...data.drones };
  },
  setDriveCamMode(m) {
    if (!['cinematic', 'overhead', 'cockpit'].includes(m)) return driveCamMode;
    driveCamMode = m;
    cockpit = driveCamMode === 'cockpit';
    farmer.visible = mode === 'orbit' || mode === 'third' || (mode === 'drive' && !cockpit);
    camera.fov = mode === 'drive' ? (driveCamMode === 'cockpit' ? 62 : driveCamMode === 'overhead' ? 46 : 56) : camera.fov;
    camera.updateProjectionMatrix();
    cameraSnap = true;
    return driveCamMode;
  },
  dronePositions() {
    return typeof drones?.getStates === 'function' ? drones.getStates() : [];
  },
  clearStorage() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(BACKUP_RING_KEY);
      localStorage.removeItem(RESET_BACKUP_KEY);
    } catch {}
    return true;
  },
};

const raycaster = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9), aim = new THREE.Vector2();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const workPoint = new THREE.Vector3(), desiredPosition = new THREE.Vector3(), desiredTarget = new THREE.Vector3();
const atmosphere = createAtmosphere({
  renderer, scene, sun, hemi, light, grade, cells, fieldProps, audio, orbit, compactRender, $,
  getState: () => ({ data, playing, mode, photoMode, photoLight, autoQualityStage, elapsed, timelapse: timelapse ? sampleTimelapse((timelapse.t % TIMELAPSE_CYCLE) / TIMELAPSE_CYCLE) : null }),
  getWeather: () => weather,
  setWeather: next => { weather = next; },
  markDirty: () => { saveDirty = true; },
  actorPosition, burst, toast, updateFarmAlert, updateHUD,
});
function isInCourtyard() {
  const p = actorPosition();
  return p.x >= -4.5 && p.x <= 24.8 && p.z >= -37.2 && p.z <= -9.5;
}
function guideToStation(stationId, label) {
  const st = STATIONS.find(s => s.id === stationId || s.type === stationId);
  if (!st) return false;
  navigateTo(st);
  toast(`已立起引路光柱 · ${label || st.name}`, 'compass', 3000);
  return true;
}
function guideToNpc(npcId) {
  const pos = npcWorldPos(npcId);
  const vis = CRAFT_VISITORS.find(v => v.id === npcId);
  const name = vis?.name || '田间故友';
  if (!pos) {
    toast(`暂未寻见${name}的身影。`, 'compass', 2400);
    return false;
  }
  navigateTo({ x: pos.x, z: pos.z, name, id: `npc-${npcId}` });
  toast(`已立起引路光柱 · 寻访 ${name}`, 'compass', 3000);
  return true;
}
const workshopModal = createWorkshopModal({
  $, cells, drones, audio, orbit, workshopShowcase,
  getData: () => data,
  getMode: () => mode,
  getAssetScene: () => assetScene,
  getTractor: () => tractor,
  isInCourtyard, guideToStation,
  markDirty: () => { saveDirty = true; },
  snapCamera: () => { cameraSnap = true; },
  openModal, closeModal, toast, updateHUD, saveGame, checkProgress,
  refreshHandEquipment, triggerGrandGather, setView, navigateTo, guideWhere,
  openHelp, returnHome,
});
const craftModals = createCraftModals({
  $, cells, farm, fieldProps, audio, orbit,
  getData: () => data,
  getWeather: () => weather,
  markDirty: () => { saveDirty = true; },
  openModal, closeModal, toast, updateHUD, saveGame,
  tickProgression, grantStamp, checkFarmStamps, togglePhoto, playInteractAnim,
  guideToStation, guideToNpc,
  openWorkshop: (tab, opts) => workshopModal.openWorkshop(tab, opts),
  setSelectedWorkshopItem: item => workshopModal.setSelectedItem(item),
});
const openWorkshop = (tab, opts) => workshopModal.openWorkshop(tab, opts);
const openRestModal = () => craftModals.openRestModal();
const openCraftModal = (tab, opts) => craftModals.openCraftModal(tab ?? 'drying', opts);
const stationDock = createStationDock({
  $, cells, farm, fieldProps, audio, orbit, icons,
  getData: () => data,
  getWeather: () => weather,
  getActorPos: actorPosition,
  getMode: () => mode,
  markDirty: () => { saveDirty = true; },
  snapCamera: () => { cameraSnap = true; },
  toast, updateHUD, saveGame, checkProgress, tickProgression,
  grantStamp, checkFarmStamps, refreshHandEquipment, triggerGrandGather,
  setView, navigateTo, guideToStation, playInteractAnim, togglePhoto,
  openWorkshop, openCraftModal, closeNpcDialog,
  burstAt: (st, kind, count) => burst(new THREE.Vector3(st.x, .35, st.z), kind, count),
  triggerTeaSteam: () => world.baseHub?.triggerTeaSteam?.(),
});

const centerDotMat = new THREE.MeshBasicMaterial({ map: createSoftGlowTexture(), color: '#fff3bb', transparent: true, opacity: .78, depthWrite: false, side: THREE.DoubleSide });
const centerDot = new THREE.Mesh(new THREE.PlaneGeometry(.18, .18), centerDotMat);
centerDot.rotation.x = -Math.PI / 2; scene.add(centerDot); centerDot.visible = false;

// 俯瞰模式替身农人
const farmer = new THREE.Group();
farmer.rotation.order = 'YXZ';
scene.add(farmer);
const cloth = new THREE.MeshStandardMaterial({ color: '#6e8d91', roughness: 1 });
const skin = new THREE.MeshStandardMaterial({ color: '#cfa779', roughness: 1 });
const hatMat = new THREE.MeshStandardMaterial({ color: '#ceb36f', roughness: 1 });
const dark = new THREE.MeshStandardMaterial({ color: '#514e3a', roughness: 1 });
function part(geo, mat, x, y, z) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; farmer.add(m); return m; }
part(new THREE.CapsuleGeometry(.29, .57, 3, 7), cloth, 0, .83, 0);
part(new THREE.SphereGeometry(.23, 10, 7), skin, 0, 1.48, 0);
part(new THREE.ConeGeometry(.57, .25, 16), hatMat, 0, 1.72, 0);
part(new THREE.CylinderGeometry(.43, .55, .035, 16), hatMat, 0, 1.61, 0);
const leftLeg = part(new THREE.CapsuleGeometry(.09, .36, 3, 6), dark, -.14, .29, 0);
const rightLeg = part(new THREE.CapsuleGeometry(.09, .36, 3, 6), dark, .14, .29, 0);
const leftArm = part(new THREE.CapsuleGeometry(.08, .38, 3, 6), cloth, -.35, .86, 0);
const rightArm = part(new THREE.CapsuleGeometry(.08, .38, 3, 6), cloth, .35, .86, 0);
farmer.position.copy(player.position);

// --- 三级关节串联第一人称持具（右肩 -> 小臂 -> 手腕 -> 5阶独立3D农具） + 第三人称/竹编背篓挂点 ---
const fpRig = new THREE.Group(); camera.add(fpRig); scene.add(camera);
fpRig.visible = false;
const fpShoulder = new THREE.Group();
fpShoulder.position.set(.34, -.29, -.52);
fpRig.add(fpShoulder);
const fpForearm = new THREE.Group();
fpForearm.position.set(0, -.03, -.04);
fpShoulder.add(fpForearm);

const sleeveMat = new THREE.MeshStandardMaterial({ color: '#456065', roughness: .9 });
const cuffMat = new THREE.MeshStandardMaterial({ color: '#7a5d3b', roughness: .85 });
const fpSleeve = new THREE.Mesh(new THREE.CylinderGeometry(.042, .052, .34, 8), sleeveMat);
fpSleeve.position.set(.05, -.07, .16);
fpSleeve.rotation.set(1.18, -.16, 0);
const fpCuff = new THREE.Mesh(new THREE.CylinderGeometry(.045, .046, .075, 8), cuffMat);
fpCuff.position.set(.02, -.02, .05);
fpCuff.rotation.set(1.18, -.16, 0);
fpForearm.add(fpSleeve, fpCuff);

const fpWrist = new THREE.Group();
fpWrist.position.set(0, .01, -.08);
fpForearm.add(fpWrist);
const fpToolSocket = new THREE.Group();
fpWrist.add(fpToolSocket);

const tpToolSocket = new THREE.Group();
let bambooBackpack = null;
let fpToolObj = null;
let tpToolObj = null;
const toolCache = { fp: new Map(), tp: new Map() };

function getCachedTool(slot, kind, level) {
  const key = `${kind}:${level}`;
  if (!toolCache[slot].has(key)) toolCache[slot].set(key, buildHandheldTool(kind, level));
  return toolCache[slot].get(key);
}

function refreshHandEquipment() {
  const eq = data.equipment || { sickle: 0, magnet: 0, planter: 0, waterer: 0, tractor: 0 };
  const lv = tool === 'harvest' ? (eq.sickle || 0) : tool === 'seed' ? (eq.planter || 0) : (eq.waterer || 0);

  for (const child of fpToolSocket.children) child.visible = false;
  fpToolObj = getCachedTool('fp', tool, lv);
  if (fpToolObj.group.parent !== fpToolSocket) fpToolSocket.add(fpToolObj.group);
  fpToolObj.group.visible = true;

  for (const child of tpToolSocket.children) child.visible = false;
  tpToolObj = getCachedTool('tp', tool, lv);
  if (tpToolObj.group.parent !== tpToolSocket) tpToolSocket.add(tpToolObj.group);
  tpToolObj.group.visible = true;
}
refreshHandEquipment();

// 自然农事粒子系统（0=细麦屑, 1=暖土烟尘, 2=清透水滴, 3=微细叶土屑；无发光彩色电火花圆球）
const particleCount = 720;
const particlePositions = new Float32Array(particleCount * 3);
const particleColors = new Float32Array(particleCount * 3);
const particleLife = new Float32Array(particleCount);
const particleSize = new Float32Array(particleCount);
const particleKind = new Float32Array(particleCount);
const particleRot = new Float32Array(particleCount);
const particleInfo = Array.from({ length: particleCount }, () => ({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, drag: 2.0, grav: 4.5, spin: 0 }));
let nextParticle = 0;
particlePositions.fill(-1000);
const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
particleGeo.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));
particleGeo.setAttribute('aLife', new THREE.BufferAttribute(particleLife, 1));
particleGeo.setAttribute('aSize', new THREE.BufferAttribute(particleSize, 1));
particleGeo.setAttribute('aKind', new THREE.BufferAttribute(particleKind, 1));
particleGeo.setAttribute('aRot', new THREE.BufferAttribute(particleRot, 1));
const particleMat = new THREE.ShaderMaterial({
  uniforms: {
    uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
    uSunDir: light.fhSun,
    uSunColor: light.fhSunColor,
    uNight: light.fhNight,
    uRain: light.fhRain,
  },
  transparent: true,
  depthWrite: false,
  vertexShader: `attribute vec3 color; attribute float aLife, aSize, aKind, aRot;
  uniform float uPixelRatio;
  varying vec3 vColor, vWorldPos; varying float vLife, vKind, vRot;
  void main() {
    vColor = color; vLife = aLife; vKind = aKind; vRot = aRot;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    bool isDust = aKind > 0.5 && aKind < 1.5;
    float grow = isDust
      ? (0.76 + 1.48 * (1.0 - aLife))
      : (0.72 + 0.28 * smoothstep(0.0, 0.35, aLife));
    float maxPx = isDust ? 98.0 : 42.0;
    gl_PointSize = clamp(aSize * grow * uPixelRatio * (195.0 / max(1.0, -mvPos.z)), 1.5, maxPx);
    gl_Position = projectionMatrix * mvPos;
  }`,
  fragmentShader: `uniform vec3 uSunDir, uSunColor; uniform float uNight, uRain;
  varying vec3 vColor, vWorldPos; varying float vLife, vKind, vRot;
  void main() {
    if (vLife <= 0.005) discard;
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float fadeIn = smoothstep(1.0, 0.86, vLife);
    float fadeOut = pow(vLife, 1.25);
    vec3 col = vColor;
    float alpha = 0.0;
    if (vKind < 0.5) {
      // 0: 翻飞细麦屑/草梗（旋转细长片，哑光无发光芯）
      float c = cos(vRot), s = sin(vRot);
      vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
      float w = mix(0.24, 0.06, abs(q.y));
      float blade = (1.0 - smoothstep(w * 0.55, w, abs(q.x))) * (1.0 - smoothstep(0.68, 0.96, abs(q.y)));
      alpha = blade * fadeIn * fadeOut * 0.88;
    } else if (vKind < 1.5) {
      // 1: 逆光柔和轮尘烟团（三瓣柔云廓形 + 太阳前向 Mie 散射辉光）
      float r2 = dot(p, p);
      if (r2 > 1.0) discard;
      float c = cos(vRot), s = sin(vRot);
      vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
      float l0 = exp(-dot(q - vec2(-0.18, 0.06), q - vec2(-0.18, 0.06)) * 3.8);
      float l1 = exp(-dot(q - vec2(0.20, -0.05), q - vec2(0.20, -0.05)) * 4.2);
      float l2 = exp(-dot(q - vec2(0.02, -0.20), q - vec2(0.02, -0.20)) * 4.5);
      float puff = clamp((l0 * 0.55 + l1 * 0.48 + l2 * 0.38) * (1.0 - r2 * r2), 0.0, 1.0);
      vec3 viewDir = normalize(vWorldPos - cameraPosition);
      float sunCos = max(dot(viewDir, normalize(uSunDir)), 0.0);
      float lowSun = smoothstep(0.58, 0.10, uSunDir.y) * (1.0 - uNight * 0.92) * (1.0 - uRain * 0.82);
      float mie = pow(sunCos, 2.8) * 0.52 + pow(sunCos, 9.0) * 0.88;
      float topShade = 0.82 + 0.22 * (-p.y);
      vec3 baseDust = vColor * topShade * mix(1.0, 0.42, uNight);
      vec3 sunlit = uSunColor * (0.24 + 0.58 * lowSun) * (0.35 + 0.65 * mie) * (0.55 + 0.45 * puff);
      col = baseDust + sunlit;
      alpha = puff * fadeIn * pow(vLife, 1.35) * 0.36 * (1.0 - uRain * 0.65);
    } else if (vKind < 2.5) {
      // 2: 自然水滴/水雾（纵向微拉水珠，清透柔和）
      vec2 q = vec2(p.x * 1.95, p.y * 0.92 + 0.08);
      float r2 = dot(q, q);
      if (r2 > 1.0) discard;
      alpha = (1.0 - smoothstep(0.35, 1.0, r2)) * fadeIn * fadeOut * 0.56;
    } else {
      // 3: 播种微细谷粒/泥土叶屑（哑光小菱片）
      float c = cos(vRot), s = sin(vRot);
      vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
      float d = abs(q.x) * 1.85 + abs(q.y) * 1.15;
      if (d > 0.88) discard;
      alpha = (1.0 - smoothstep(0.45, 0.88, d)) * fadeIn * fadeOut * 0.78;
    }
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }`,
});
const particles = new THREE.Points(particleGeo, particleMat);
particles.frustumCulled = false; scene.add(particles);

function burst(point, type, n = 8) {
  const isDust = type === 'dust';
  const isWater = type === 'water';
  const isSeed = type === 'seed';
  const kind = isDust ? 1 : isWater ? 2 : isSeed ? 3 : 0;
  const baseHex = isWater ? '#d6edf0' : isSeed ? '#8ca664' : isDust ? '#bfa982' : '#e4be5c';
  const altHex = isWater ? '#c2e2e8' : isSeed ? '#a3895d' : isDust ? '#b29872' : '#cfa346';
  const colorA = new THREE.Color(baseHex);
  const colorB = new THREE.Color(altHex);
  for (let j = 0; j < n; j++) {
    const i = nextParticle++ % particleCount, p = particleInfo[i];
    const col = j % 2 === 0 ? colorA : colorB;
    p.maxLife = isDust ? (.72 + Math.random() * .48) : isWater ? (.38 + Math.random() * .28) : (.44 + Math.random() * .34);
    p.life = p.maxLife;
    p.drag = isDust ? 2.8 : isWater ? 1.8 : 2.3;
    p.grav = isDust ? .95 : isWater ? 6.6 : isSeed ? 5.2 : 3.4;
    p.spin = isDust ? (Math.random() - .5) * 2.2 : (Math.random() - .5) * 9.0;
    const spread = isDust ? 1.35 : isWater ? 1.45 : isSeed ? 1.45 : 1.75;
    p.vx = (Math.random() - .5) * spread;
    p.vz = (Math.random() - .5) * spread;
    p.vy = isDust ? (.42 + Math.random() * .68) : isWater ? (.85 + Math.random() * 1.15) : isSeed ? (.65 + Math.random() * .85) : (.80 + Math.random() * 1.05);
    const tint = .92 + Math.random() * .14;
    particlePositions.set([
      point.x + (Math.random() - .5) * .55,
      type === 'harvest' ? (.55 + Math.random() * .25) : isWater ? (.16 + Math.random() * .16) : .20,
      point.z + (Math.random() - .5) * .55,
    ], i * 3);
    particleColors.set([Math.min(1, col.r * tint), Math.min(1, col.g * tint), Math.min(1, col.b * tint)], i * 3);
    particleLife[i] = 1;
    particleSize[i] = isDust ? (.30 + Math.random() * .22) : isWater ? (.10 + Math.random() * .08) : isSeed ? (.09 + Math.random() * .07) : (.14 + Math.random() * .10);
    particleKind[i] = kind;
    particleRot[i] = Math.random() * Math.PI * 2;
  }
  particleGeo.attributes.color.needsUpdate = true;
  particleGeo.attributes.aLife.needsUpdate = true;
  particleGeo.attributes.aSize.needsUpdate = true;
  particleGeo.attributes.aKind.needsUpdate = true;
  particleGeo.attributes.aRot.needsUpdate = true;
}

const tireDustColA = new THREE.Color('#d2bb90');
const tireDustColB = new THREE.Color('#c3a77a');
function emitTireDust(x, y, z, kickX, kickZ, speedRatio, count = 1) {
  for (let j = 0; j < count; j++) {
    const i = nextParticle++ % particleCount, p = particleInfo[i];
    const col = j % 2 === 0 ? tireDustColA : tireDustColB;
    p.maxLife = 1.25 + Math.random() * .85;
    p.life = p.maxLife;
    p.drag = 1.85;
    p.grav = -.14;
    p.spin = (Math.random() - .5) * 1.6;
    p.vx = kickX + (Math.random() - .5) * (.65 + speedRatio * .45);
    p.vz = kickZ + (Math.random() - .5) * (.65 + speedRatio * .45);
    p.vy = .24 + Math.random() * .34 + speedRatio * .22;
    const tint = .92 + Math.random() * .14;
    particlePositions.set([x + (Math.random() - .5) * .28, y + Math.random() * .14, z + (Math.random() - .5) * .28], i * 3);
    particleColors.set([Math.min(1, col.r * tint), Math.min(1, col.g * tint), Math.min(1, col.b * tint)], i * 3);
    particleLife[i] = 1;
    particleSize[i] = .58 + Math.random() * .36 + speedRatio * .34;
    particleKind[i] = 1;
    particleRot[i] = Math.random() * Math.PI * 2;
  }
  particleGeo.attributes.color.needsUpdate = true;
  particleGeo.attributes.aLife.needsUpdate = true;
  particleGeo.attributes.aSize.needsUpdate = true;
  particleGeo.attributes.aKind.needsUpdate = true;
  particleGeo.attributes.aRot.needsUpdate = true;
}



const circularMinimap = createCircularMinimap({
  canvas: $('circular-minimap'),
  zoneEl: $('minimap-zone'),
  zoomBtn: $('minimap-zoom'),
  roadSegments: world.roadSegments,
  vistaPaddies: world.vistaPaddies,
  onSetWaypoint(pt) {
    const x = THREE.MathUtils.clamp(pt.x, MAP_BOUNDS.minX + 2, MAP_BOUNDS.maxX - 2);
    const z = THREE.MathUtils.clamp(pt.z, MAP_BOUNDS.minZ + 2, MAP_BOUNDS.maxZ - 2);
    const f = fieldAt(x, z, 3);
    const st = nearestStation(x, z);
    const gardenItem = pt.kind === 'garden' && Object.hasOwn(GARDEN_CATALOG, pt.id) ? GARDEN_CATALOG[pt.id] : null;
    const dest = gardenItem ? { ...gardenItem.viewPosition, name: gardenItem.name, id: gardenItem.id } : st && st.distance < 6 ? st : { x, z, name: f ? f.name : '自设路标', id: 'custom-pin' };
    navigateTo(dest);
    toast(`已立起引路光柱 · ${dest.name}`, 'compass', 2600);
  },
  onClearWaypoint() {
    if (!waypoint) return;
    waypoint = null;
    updateHUD();
    toast('已收起引路光柱', 'compass', 1800);
  },
});

function toast(message, type = 'leaf', duration = 3800) {
  clearTimeout(toastTimer);
  $('toast').innerHTML = icon(type) + message;
  $('toast').classList.add('show');
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), duration);
}
function floating(point, text, className = '') {
  if (recordingMode || introFlight || directorReel) return;
  const p = point.clone(); p.y = 1.65; p.project(camera);
  if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return;
  const el = document.createElement('span');
  el.className = `float-label ${className}`; el.textContent = text;
  el.style.left = ((p.x + 1) * innerWidth / 2) + 'px';
  el.style.top = ((-p.y + 1) * innerHeight / 2) + 'px';
  $('floating-labels').append(el);
  setTimeout(() => el.remove(), 1350);
}
function hideFarmAlert() {
  clearTimeout(farmAlertTimer); clearTimeout(farmAlertHideTimer);
  $('farm-alert').classList.remove('visible');
  $('farm-alert').hidden = true;
}
function updateFarmAlert(sample, force = false) {
  if (!playing || introFlight || photoMode || modalKind) return;
  const kind = sample.weather === 'rain' ? 'rain' : sample.preRain ? 'pre-rain' : '';
  const key = kind ? `${sample.day}:${kind}` : '';
  if (!force && key === farmAlertKey) return;
  farmAlertKey = key;
  hideFarmAlert();
  if (!kind) return;
  const banner = $('farm-alert');
  banner.dataset.kind = kind;
  $('farm-alert-title').textContent = kind === 'pre-rain' ? '云聚将雨 · 龙口夺粮' : '时雨及芒种 · 四野皆插秧';
  $('farm-alert-note').textContent = kind === 'pre-rain'
    ? '麦熟怕淋，速割归仓；水田备秧，静候时雨'
    : '湿麦暂歇，水田插青正当时';
  banner.hidden = false;
  requestAnimationFrame(() => { if (!banner.hidden) banner.classList.add('visible'); });
  farmAlertTimer = setTimeout(() => {
    banner.classList.remove('visible');
    farmAlertHideTimer = setTimeout(() => { banner.hidden = true; }, 450);
  }, 7000);
}
function showRushReward(result, point) {
  if (!(result?.rushGrain > 0)) return;
  const paid = result.rushBonusCoins > 0 ? ` · 通宝 +${result.rushBonusCoins}` : '';
  audio.play('timingChime');
  floating(point, `抢收 +${FARM_TIMING_SPEC.rushBonusPercent}%${paid}`, 'is-harvest-bonus');
}
let lodgedSeen = 0, lodgedLostSeen = 0;
const lodgedSet = new Set();
function syncLodgedSet(refresh = true) {
  lodgedSet.clear();
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (!c.lodged || c.state !== 'ripe') continue;
    lodgedSet.add(i);
    if (refresh) { farm.refreshCell(i); fieldProps.refreshCell(i); }
  }
  lodgedSeen = data.farmTiming?.lodgedCells || 0;
  lodgedLostSeen = data.farmTiming?.lodgedGrainLost || 0;
}
function resetLodgedTracking() { lodgedSet.clear(); lodgedSeen = data.farmTiming?.lodgedCells || 0; lodgedLostSeen = data.farmTiming?.lodgedGrainLost || 0; }
function showFarmBanner(kind, title, note, hold = 7000) {
  if (!playing || photoMode || modalKind || scrollTour) return;
  hideFarmAlert();
  const now = sampleWeatherAt(data.time, data.rainUntil);
  farmAlertKey = now.weather === 'rain' ? `${now.day}:rain` : now.preRain ? `${now.day}:pre-rain` : '';
  const banner = $('farm-alert');
  banner.dataset.kind = kind;
  $('farm-alert-title').textContent = title;
  $('farm-alert-note').textContent = note;
  banner.hidden = false;
  requestAnimationFrame(() => { if (!banner.hidden) banner.classList.add('visible'); });
  farmAlertTimer = setTimeout(() => {
    banner.classList.remove('visible');
    farmAlertHideTimer = setTimeout(() => { banner.hidden = true; }, 450);
  }, hold);
}
function announceLodging(count, lost) {
  if (count <= 0 || scrollTour) return;
  showFarmBanner('lodge', '时雨落田 · 熟麦倒伏', `${count} 格熟麦淋雨伏倒 · 约少收 ${lost} 份 · 雨停亦难复立`, 9000);
  toast(`龙口夺麦迟了一步：${count} 格熟麦倒伏，只剩四成收成（约少收 ${lost} 份）。`, 'rain', 6200);
  audio.playVoice?.('maishu')?.catch?.(() => {});
}
function watchLodging() {
  const total = data.farmTiming?.lodgedCells || 0, lost = data.farmTiming?.lodgedGrainLost || 0;
  if (total === lodgedSeen && lost === lodgedLostSeen) return;
  const count = total - lodgedSeen, lostDelta = lost - lodgedLostSeen;
  syncLodgedSet(true);
  announceLodging(count, lostDelta);
}
function withDronesBlindToLodged(run) {
  if (!lodgedSet.size) return run();
  for (const i of lodgedSet) if (cells[i].state === 'ripe') cells[i].state = 'lodged';
  try { return run(); } finally {
    for (const i of lodgedSet) {
      const c = cells[i];
      if (c.state === 'lodged') c.state = 'ripe';
      else if (c.state !== 'ripe') lodgedSet.delete(i);
    }
  }
}
function updateTimingWindow(wSample) {
  const box = $('timing-window');
  if (!box) return;
  if (!playing || introFlight || photoMode || modalKind || (typeof timelapse !== 'undefined' && timelapse) || (typeof directorReel !== 'undefined' && directorReel)) {
    box.hidden = true;
    return;
  }
  const seal = $('tw-seal'), title = $('tw-title'), timer = $('tw-timer'), note = $('tw-note'), fill = $('tw-fill');
  if (wSample.weather === 'rain') {
    const rem = wSample.forecast.hasRain && wSample.phase < wSample.forecast.end ? wSample.forecast.end - wSample.phase : 0;
    const total = Math.max(1, wSample.forecast.end - wSample.forecast.start);
    box.dataset.state = 'rain';
    seal.textContent = '时雨';
    title.textContent = '时雨润禾 · 宜插青秧';
    timer.textContent = rem > 0 ? `余 ${Math.ceil(rem)}s` : '细雨中';
    note.textContent = `湿麦暂歇，溪田亲手插秧长势 +${Math.round((FARM_TIMING_SPEC.rainRiceGrowthMultiplier - 1) * 100)}%（点此引路）`;
    fill.style.width = `${Math.max(4, Math.min(100, rem > 0 ? (rem / total) * 100 : 50)).toFixed(1)}%`;
    box.hidden = false;
    return;
  }
  if (wSample.preRain) {
    const lead = Math.max(1, Math.ceil(wSample.forecast.start - wSample.phase));
    const carriedRush = (data.farmTiming?.packGrain || 0) + (data.farmTiming?.trailerGrain || 0);
    box.dataset.state = 'pre-rain';
    seal.textContent = '赶刻';
    title.textContent = carriedRush > 0 ? `篓载 ${carriedRush} 束抢麦 · 速归仓！` : '云聚将雨 · 龙口夺麦';
    timer.textContent = `${lead}s 落雨`;
    note.textContent = carriedRush > 0
      ? `雨前归仓通宝 +${FARM_TIMING_SPEC.rushBonusPercent}%，点此直奔交割仓`
      : `赶刻割熟麦并雨前归仓，通宝 +${FARM_TIMING_SPEC.rushBonusPercent}%（点此引路）`;
    fill.style.width = `${Math.max(4, Math.min(100, (lead / 18) * 100)).toFixed(1)}%`;
    box.hidden = false;
    return;
  }
  const rainLead = wSample.forecast.hasRain ? wSample.forecast.start - wSample.phase : -1;
  if (rainLead > 18 && rainLead <= 45) {
    box.dataset.state = 'upcoming';
    seal.textContent = '观云';
    title.textContent = '西南云起 · 阵雨将至';
    timer.textContent = `约 ${Math.ceil(rainLead)}s`;
    note.textContent = '先收露地麦穗，留出雨前归仓脚程';
    fill.style.width = `${Math.max(4, Math.min(100, ((45 - rainLead) / 27) * 100)).toFixed(1)}%`;
    box.hidden = false;
    return;
  }
  box.hidden = true;
}
function radius() { return toolRadius(data, tool, mode); }
function findCell(point, maxDist = 1.15) {
  if (!point) return null;
  const first = workEngine.nearby(point.x, point.z, maxDist)[0];
  return first ? { cell: cells[first.index], index: first.index } : null;
}
function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (event.clientX - rect.left) / rect.width * 2 - 1;
  mouse.y = -(event.clientY - rect.top) / rect.height * 2 + 1;
  lastPointer.x = event.clientX; lastPointer.y = event.clientY;
}
function targetPoint() {
  if (mode === 'drive' && tractor) {
    workPoint.set(0, 0, -2.8).applyAxisAngle(THREE.Object3D.DEFAULT_UP, tractor.rotation.y).add(tractor.position);
    workPoint.y = 0; return workPoint;
  }
  if (mode === 'third') {
    workPoint.set(-Math.sin(farmerYaw) * 1.65, 0, -Math.cos(farmerYaw) * 1.65).add(player.position);
    workPoint.y = 0; return workPoint;
  }
  raycaster.setFromCamera(mode === 'walk' ? aim : mouse, camera);
  if (!raycaster.ray.intersectPlane(ground, hit)) return null;
  if (mode === 'walk' && hit.distanceTo(player.position) > 5.8) {
    workPoint.set(-Math.sin(player.yaw) * 2.8, 0, -Math.cos(player.yaw) * 2.8).add(player.position);
    return workPoint;
  }
  return hit;
}

function navigateTo(destination) {
  $('garden-viewbar').hidden = true;
  const p = destination.cx !== undefined
    ? { x: destination.cx, z: destination.cz, name: destination.name, id: destination.id, kind: 'field' }
    : { x: destination.x, z: destination.z, name: destination.name, id: destination.id, kind: 'station' };
  waypoint = p;
  if (mode === 'orbit') { orbit.target.set(p.x, 0, p.z); orbit.distance = p.kind === 'field' ? 46 : 30; cameraSnap = false; }
  updateHUD();
}

function guideTask(taskDef) {
  const p = actorPosition();
  const res = resolveTaskGuidance(taskDef, cells, data, { weather, pos: p });
  if (res.tool && ['harvest', 'seed', 'water'].includes(res.tool)) selectTool(res.tool);
  if (res.stationId) {
    const st = STATIONS.find(s => s.id === res.stationId);
    if (st) navigateTo(st);
  } else if (res.cell) {
    const field = FIELD_DEFS.find(f => f.id === res.cell.field);
    navigateTo({ x: res.cell.x, z: res.cell.z, name: field?.name || taskDef?.title || '农事目标', id: 'guide-spot' });
  }
  if (res.message) toast(res.message, res.ok ? (res.tool === 'water' ? 'water' : 'compass') : 'leaf', 3800);
}
function guideWhere(where, preferTool, title) {
  guideTask({ where, tool: preferTool, title });
}

function guidePentad() {
  const ch = PENTAD_CHAPTERS[data.pentadStage || 0];
  if (!ch) return openSeasonFinale();
  if (ch.id === 'mantis') {
    if (data.stats.delivered < 9) {
      const cargo = cargoTotal(cargoFor(data, mode));
      if (cargo >= 9 || data.pack.grain >= 9) return guideWhere('granary', null, '千石交割仓');
      return guideWhere('ripe', 'harvest', '熟麦');
    }
    return guideTask({ where: 'emptyRice', tool: 'seed', title: '溪田插青' });
  }
  const timing = data.farmTiming || {};
  if (ch.id === 'shrike') {
    if ((timing.dialTurns || 0) < 1) return guideWhere('dial', null, '楠木岁时书案 · 日晷');
    if ((timing.rushDelivered || 0) < 8) {
      if (rushWindowAt(data) && cargoTotal(cargoFor(data, mode)) > 0) return guideWhere('granary', null, '千石交割仓 · 雨前归仓');
      return guideWhere('ripe', 'harvest', '云聚将雨 · 抢割熟麦');
    }
    return guideTask({ where: 'emptyRice', tool: 'seed', title: '趁雨插青' });
  }
  if (ch.id === 'mockingbird') {
    if ((timing.sunDriedBatches || 0) < 1) return guideWhere('drying', null, '丰穗晒场 · 雨霁晒谷');
    if (data.stats.regrown < 6) return guideTask({ where: 'regrowTarget', tool: 'harvest', title: '亲手种下的新禾' });
    return guideTask({ where: 'emptyRice', tool: 'seed', title: '亲手插秧' });
  }
  if (data.stats.delivered < 150) return guideWhere('granary', null, '千石交割仓');
  if ((timing.sunDriedBatches || 0) < 3) return guideWhere('drying', null, '丰穗晒场 · 晴晒香谷');
  return guideWhere('drones', null, '司农飞鸢观星台');
}

let prevHudGrain = null, prevHudCoins = null, activeCraftTabHint = 'drying';
function pulseHudValue(el) {
  if (!el) return;
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}
function updateHUD() {
  const rank = farmerRank(data);
  const cargo = cargoFor(data, mode), total = cargoTotal(cargo), capacity = cargoCapacity(data, mode);
  const packRatio = capacity > 0 ? Math.min(1, total / capacity) : 0;
  $('hud-rank').textContent = rank.title;
  const curGrain = data.grain || 0, curCoins = data.coins || 0;
  $('hud-grain').textContent = curGrain;
  $('hud-coins').textContent = curCoins;
  if (prevHudGrain !== null && curGrain > prevHudGrain) pulseHudValue($('hud-grain'));
  if (prevHudCoins !== null && curCoins > prevHudCoins) pulseHudValue($('hud-coins'));
  prevHudGrain = curGrain; prevHudCoins = curCoins;
  $('hud-pack').textContent = `${total}/${capacity}`;
  if ($('hud-pack-fill')) $('hud-pack-fill').style.width = `${(packRatio * 100).toFixed(1)}%`;
  if ($('hud-pack-wrap')) {
    $('hud-pack-wrap').classList.toggle('is-near', packRatio >= .8 && packRatio < 1);
    $('hud-pack-wrap').classList.toggle('is-full', packRatio >= 1);
  }

  const eq = data.equipment || {};
  const toolLevels = { harvest: eq.sickle || 0, seed: eq.planter || 0, water: eq.waterer || 0 };
  for (const [key, lv] of Object.entries(toolLevels)) {
    const badge = document.querySelector(`[data-tool-lv="${key}"]`);
    if (badge) { badge.hidden = lv <= 0; if (lv > 0) badge.textContent = `Lv.${lv}`; }
  }
  const waterBtn = document.querySelector('[data-tool="water"]');
  const waterPct = Math.max(0, Math.min(100, Math.round(data.water ?? 100)));
  if ($('hud-water-fill')) $('hud-water-fill').style.width = `${waterPct}%`;
  if (waterBtn) {
    const isEmpty = (data.water ?? 0) < waterCostFor(data);
    waterBtn.classList.toggle('is-empty', isEmpty);
    waterBtn.classList.toggle('is-low', !isEmpty && waterPct <= 20);
    waterBtn.title = `甘露水肥润苗 · 水量 ${waterPct}% · 3`;
  }

  const plumLeft = Math.max(0, Math.ceil((data.plumBuffUntil || 0) - data.time));
  $('hud-plum').hidden = plumLeft <= 0;
  if (plumLeft > 0) $('hud-plum-time').textContent = `${plumLeft}s`;

  const bagButton = $('workshop-btn');
  bagButton.classList.toggle('loaded', total > 0);
  bagButton.classList.toggle('at-limit', total >= capacity);
  bagButton.style.setProperty('--load', Math.min(1, total / capacity) * 100 + '%');
  bagButton.title = `云禾司农工坊 · 随身 ${total}/${capacity}`;
  $('album-new').hidden = !SKILLS.some(k => skillStatus(data, k.id) === 'available');
  if ($('craft-btn')) {
    const cs = ensureCraftState(data);
    const today = Math.floor((data.time || 0) / 420);
    const specialDone = cs.specialDay === today ? cs.specialDone : [];
    const giftedIds = cs.giftedDay === today ? cs.giftedIds : [];
    const hasDeliverableOrder = SPECIAL_ORDERS.some(ord => !specialDone.includes(ord.id) && Object.entries(ord.need).every(([gid, qty]) => (cs[gid] || 0) >= qty));
    const hasAnyGood = Object.keys(CRAFT_GOODS).some(k => (cs[k] || 0) > 0);
    const hasGiftableVisitor = hasAnyGood && CRAFT_VISITORS.some(v => !giftedIds.includes(v.id));
    const activeCaravan = getSolarCaravan(data, weather);
    const isFairDay = activeCaravan.id === 'mangzhongFair' && [...activeCaravan.offers, ...activeCaravan.deals].some(x => (cs.caravanDeals[x.id] || 0) < x.limit);
    const dLeft = cs.dryingBatch.output > 0 ? Math.max(0, Math.ceil(cs.dryingBatch.readyAt - (data.time || 0))) : 0;
    const bLeft = cs.brewingBatch.output > 0 ? Math.max(0, Math.ceil(cs.brewingBatch.readyAt - (data.time || 0))) : 0;
    if ($('craft-badge')) $('craft-badge').hidden = !(hasDeliverableOrder || hasGiftableVisitor || isFairDay);
    const statusParts = [activeCaravan.name];
    const liveTimers = [];
    if (dLeft > 0) { statusParts.push(`晒制剩 ${dLeft}s`); liveTimers.push(`晒谷 ${dLeft}s`); }
    if (bLeft > 0) { statusParts.push(`炉灶剩 ${bLeft}s`); liveTimers.push(`煮梅 ${bLeft}s`); }
    $('craft-btn').title = `风物手作与商队 · ${statusParts.join(' · ')} (K)`;
    const craftPill = $('hud-craft-pill');
    if (craftPill) {
      craftPill.hidden = liveTimers.length === 0;
      if (liveTimers.length) {
        craftPill.textContent = liveTimers.join(' · ');
        activeCraftTabHint = dLeft > 0 ? 'drying' : 'tea-craft';
      }
    }
  }

  const phase = data.time % 420;
  const period = dayPeriodLabel(phase);
  const shichen = shichenForPhase(phase);
  const wSample = sampleWeatherAt(data.time, data.rainUntil);
  const timeTxt = `第${wSample.day + 1}日 · ${shichen.branch}${shichen.poetic}`;
  const { stage: solarStage } = currentSolarStage(data);
  if ($('solar-dial-stage')) $('solar-dial-stage').textContent = wSample.stageTag || solarStage.title;
  if ($('solar-dial-time')) $('solar-dial-time').textContent = timeTxt;
  if ($('solar-dial-wheel')) $('solar-dial-wheel').style.setProperty('--dial-deg', `${(phase / 420 * 360).toFixed(1)}deg`);
  if ($('day-label')) $('day-label').textContent = timeTxt;
  const alm = computeAlmanac(data, cells, weather);
  if ($('alm-yi-text')) $('alm-yi-text').textContent = alm.yiShort;
  if ($('alm-ji-text')) $('alm-ji-text').textContent = alm.jiShort;
  if ($('almanac-strip')) {
    $('almanac-strip').dataset.tone = alm.tone;
    $('almanac-strip').title = `今日宜：${alm.yi} ｜ 忌：${alm.ji}（点击引路）`;
  }
  const isNightIcon = period === '星夜' && wSample.weather !== 'rain' && wSample.cloudiness < .5;
  const isCloudIcon = wSample.weather !== 'rain' && (wSample.preRain || wSample.cloudiness >= .42);
  const weatherLabel = wSample.weather === 'rain' ? (wSample.rainIntensity < .52 ? '微雨' : '阵雨') : isCloudIcon ? '多云' : isNightIcon ? '晴夜' : '晴朗';
  if ($('solar-dial')) $('solar-dial').dataset.weather = wSample.weather === 'rain' ? 'rain' : wSample.preRain ? 'pre-rain' : isNightIcon ? 'night' : isCloudIcon ? 'cloud' : 'sun';
  updateTimingWindow(wSample);
  $('weather-icon').title = weatherLabel;
  $('weather-icon').setAttribute('aria-label', weatherLabel);
  $('weather-icon').innerHTML = icon(wSample.weather === 'rain' ? 'rain' : isCloudIcon ? 'cloud' : isNightIcon ? 'moon' : 'sun');

  const dialBtn = $('dial-btn');
  if (dialBtn) dialBtn.classList.toggle('is-urgent', wSample.weather === 'rain' || wSample.preRain);
  if ($('gather-btn')) {
    const hasGather = data.upgrades.includes('grandGather');
    $('gather-btn').classList.toggle('locked', !hasGather);
    $('gather-btn').title = hasGather
      ? '万穗归仓 · 一键收尽全田散落麦穗（F）'
      : `在工坊或风物帖购习「万穗归仓」（${GRAND_GATHER_SPEC.grain}粮 + ${GRAND_GATHER_SPEC.coins}通宝）后可一键收尽全田落穗`;
  }
  $('speed-label').textContent = Math.round(Math.abs(tractorSpeed) * 3.6);

  // Pentad card
  const ch = PENTAD_CHAPTERS[data.pentadStage || 0];
  if (ch) {
    $('pentad-kicker').textContent = ch.kicker;
    $('pentad-title').textContent = ch.title;
    $('pentad-progress-text').textContent = ch.goalLabel(data);
    $('pentad-bar').style.width = Math.min(100, ch.progress(data)) + '%';
  } else {
    $('pentad-kicker').textContent = '芒种三候 · 礼成';
    $('pentad-title').textContent = '观候知时，顺岁稼穑';
    $('pentad-progress-text').textContent = '展卷';
    $('pentad-bar').style.width = '100%';
  }

  // Urgent Contract card
  const c = ensureActiveContract(data), cDef = contractDef(c.id), cProg = Math.min(c.goal, contractProgress(data, c));
  $('contract-seq').textContent = `#${c.seq}`;
  $('contract-title').textContent = cDef.title;
  $('contract-count').textContent = `${cProg} / ${c.goal}`;
  const rw = [`通宝 +${c.coins}`];
  if (c.grain) rw.push(`仓粮 +${c.grain}`);
  if (c.compost) rw.push(`甘露肥 +${c.compost}`);
  if (c.seeds) rw.push(`种子 +${c.seeds}`);
  $('contract-reward').innerHTML = rw.map(text => `<span>${text}</span>`).join('');
  $('contract-bar').style.width = Math.min(100, cProg / c.goal * 100) + '%';

  updateOrders();

  const position = actorPosition();
  if (waypoint) {
    const d = Math.hypot(waypoint.x - position.x, waypoint.z - position.z);
    if (d < 2.2) { waypoint = null; $('nav-hint').hidden = true; }
    else {
      $('nav-hint').hidden = false;
      const bearing = Math.atan2(-(waypoint.x - position.x), -(waypoint.z - position.z)) - (mode === 'drive' ? tractor.rotation.y : player.yaw);
      $('nav-hint').innerHTML = `<i style="transform:rotate(${-bearing}rad)">↑</i> ${waypoint.name} · ${Math.round(d)} m`;
    }
  } else {
    $('nav-hint').hidden = true;
  }
}

let ordersMarkup = '';
function updateOrders() {
  const box = $('orders'), o = data.orders;
  box.hidden = !o;
  if (!o) return;
  $('orders-title').textContent = '今日委托';
  $('orders-day').textContent = `第${o.day + 1}日`;
  const current = o.list.find(x => !o.done.includes(x.id))?.id;
  const html = o.list.map(x => {
    const def = orderDef(x.id), done = o.done.includes(x.id), n = Math.min(x.goal, orderProgress(data, x));
    const rewards = [def.who, ...rewardText(def.reward).split(' · ')].map(text => `<span>${text}</span>`).join('');
    return `<li tabindex="0" role="button" data-order="${x.id}" class="${done ? 'done' : ''}${x.id === current ? ' current' : ''}" style="--p:${n / x.goal * 100}%"><strong>${def.title}</strong><span>${done ? '已完成' : n + ' / ' + x.goal}</span><em>${rewards}</em><i></i></li>`;
  }).join('');
  if (html === ordersMarkup) return;
  ordersMarkup = html;
  const list = $('orders-list');
  list.innerHTML = html;
  list.querySelectorAll('[data-order]').forEach(li => {
    li.onclick = () => {
      const def = orderDef(li.dataset.order);
      if (def) guideTask(def);
    };
    li.onkeydown = e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); li.click(); } };
  });
}

const PENTAD_EVENTS = [
  { stamp: 'pentadMantis', voice: 'hou1', title: '一候 · 螳螂生', short: '幼螳登穗', note: '幼螳登穗 · 开镰入仓，溪田插青' },
  { stamp: 'pentadShrike', voice: 'hou2', title: '二候 · 鵙始鸣', short: '伯劳鸣枝', note: '伯劳鸣枝 · 雨至停镰，趁雨插青' },
  { stamp: 'pentadMockingbird', voice: 'hou3', title: '三候 · 反舌无声', short: '林禽静歇', note: '林禽静歇 · 夜有流萤，新秧拔节' },
];
function announcePentad(stage, { quiet = false } = {}) {
  const ev = PENTAD_EVENTS[stage];
  if (!ev) return false;
  if (!grantStamp(ev.stamp, { quiet: true })) return false;
  if (quiet || !playing || scrollTour) return true;
  showFarmBanner('pentad', ev.title, ev.note, 8500);
  audio.playVoice?.(ev.voice)?.catch?.(() => {});
  if (stage === 1) {
    audio.play('shrike');
    setTimeout(() => audio.play('shrike', 1.12, .4), 900);
    phenology.startShrikeFlyby(actorPosition());
  }
  return true;
}
function syncPentadStamps() {
  const stage = data.pentadStage || 0;
  for (let s = 0; s <= Math.min(stage, PENTAD_EVENTS.length - 1); s++) announcePentad(s, { quiet: s < stage });
}
function tickProgression() {
  const pentadDone = advancePentad(data);
  if (pentadDone && playing) {
    audio.play('card');
    playInteractAnim('celebrate', 1.4);
    toast(`${pentadDone.kicker}达成 · ${rewardText(pentadDone.reward)}`, 'wheat', 5200);
  }
  if (pentadDone) {
    if (announcePentad(data.pentadStage) && playing && !scrollTour) saveDirty = true;
    if (data.pentadStage >= PENTAD_CHAPTERS.length && playing && !scrollTour) openSeasonFinale();
  }
  const cDone = advanceContract(data);
  if (cDone && playing) {
    audio.play('coin');
    playInteractAnim('celebrate', 1.4);
    toast(`加急货单 #${cDone.seq} 完成 · 通宝 +${cDone.coins}`, 'check', 4200);
  }
  const { rolled, finished } = advanceOrders(data);
  if (rolled) {
    farm.resetVistaHarvest?.();
    setTimeout(() => { if (playing) toast(`第${rolled.day + 1}日落幕 · 委托完成 ${rolled.done}/${rolled.total}`, 'sun', 5000); }, 1000);
  }
  for (const f of finished) {
    audio.play('card');
    toast(`${f.def.who}委托完成 · ${rewardText(f.def.reward)}`, 'check', 4200);
  }
}

function collect(id) { if (!data.cards.includes(id)) data.cards.push(id); }
function grantStamp(id, { quiet = false } = {}) {
  data.stamps = data.stamps || [];
  if (data.stamps.includes(id)) return false;
  data.stamps.push(id);
  const def = FENGWU_STAMPS.find(s => s.id === id);
  if (playing && def && !quiet) {
    audio.play('plum');
    toast(`风物入帖 · 盖印【${def.title}】`, 'leaf', 4200);
  }
  return true;
}
function checkFarmStamps() {
  for (const id of ['rushHarvest', 'anmiao']) {
    if (farmingStampReady(data, id) && grantStamp(id)) saveDirty = true;
  }
}
audio.onCicada = () => { if (playing) grantStamp('firstCicada'); };

function checkProgress() {
  const s = data.stats;
  if (s.harvested >= 12) collect('wheatWind');
  if (s.delivered >= 9 && !data.tractorUnlocked) {
    data.tractorUnlocked = true;
    setTimeout(() => { if (playing) toast('「小满号」农车已就绪 · 在大院南侧车棚按 G 驾驶！', 'tractor', 4500); }, 600);
  }
  if (s.sown >= 12) collect('firstFurrow');
  if (s.regrown >= 8) collect('greenReturn');
  if (s.driven >= 12) collect('smallTractor');
  if (s.walked >= 60) collect('sharedShade');
  if (data.time >= 420) collect('eveningLight');
  if (s.work >= 60) collect('fieldCycle');
  if (s.delivered >= 24) collect('returnToBarn');
  if (s.fertilized >= 4) collect('circleOfSoil');
  if (data.visitedFields.length >= FIELD_DEFS.length) collect('manyFields');
  // 田间偶遇顺时身法自动盖印入帖
  for (const sk of SKILLS) {
    if (!sk.cost && skillStatus(data, sk.id) === 'available' && spendSkill(data, sk.id)) {
      const fw = FENGWU_ENTRIES[sk.id];
      if (playing) {
        audio.play('card');
        toast(`岁时风物入帖 · 领悟身法【${fw?.method || sk.title}】`, 'book', 4400);
      }
    }
  }
  checkFarmStamps();
  tickProgression();
  const milestones = unlockedMilestones(data);
  if (milestones > seenMilestones) {
    seenMilestones = milestones;
    $('album-btn').animate?.([{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }], { duration: 460 });
  }
  updateHUD();
}

function pickupDestination() {
  if (mode === 'drive' && tractor) return fieldProps.getTrailerWorldPos(new THREE.Vector3()).add(new THREE.Vector3(0, 1.0, 0));
  if (mode === 'third' && bambooBackpack) return bambooBackpack.mouthAnchor.getWorldPosition(new THREE.Vector3());
  if (mode === 'walk') return new THREE.Vector3(.32, -.45, -.7).applyQuaternion(camera.quaternion).add(camera.position);
  return farmer.position.clone().add(new THREE.Vector3(0, 1, 0));
}

function visitAt(point) { const f = fieldAt(point.x, point.z); if (f && !data.visitedFields.includes(f.id)) data.visitedFields.push(f.id); }

let deferredWork = null;
function workHitSynced() {
  return tool === 'harvest' && mode === 'third' && (assetScene?.farmer?.workHitPhase || 0) > 0;
}
function flushDeferredWork() {
  if (!deferredWork) return;
  const pending = deferredWork;
  deferredWork = null;
  applyEvents(pending.events, pending.changed);
}
function footfall() {
  const onHub = world.baseHub?.floorElevation(player.position.x, player.position.z) !== null;
  const inRice = !onHub && (fieldAt(player.position.x, player.position.z, 0)?.kind === 'rice' || world.inVistaPaddy?.(player.position.x, player.position.z));
  audio.play(onHub ? 'stepStone' : inRice ? 'stepWater' : 'step');
  if (inRice) {
    tmpDest.set(player.position.x, .12, player.position.z);
    burst(tmpDest, 'water', 3);
  }
}
function applyEvents(events, changed) {
  for (const i of changed) { farm.refreshCell(i); fieldProps.refreshCell(i); }
  if (!events.length) return;
  saveDirty = true;
  const totals = { riceCoins: 0, lodged: 0 }, pointMean = new THREE.Vector3();
  const sickleLv = data.equipment?.sickle || 0;
  for (const event of events) {
    const c = cells[event.index], p = new THREE.Vector3(c.x, 0, c.z);
    pointMean.add(p);
    totals[event.type] = (totals[event.type] || 0) + (event.type === 'collect' ? event.amount : 1);
    if (event.coins) totals.riceCoins += event.coins;
    if (event.lodged) totals.lodged++;
    if (event.type === 'collect') fieldProps.pickup(c, event.kind, event.amount, pickupDestination());
    else {
      burst(p, event.type, mode === 'drive' ? 3 : event.type === 'harvest' ? 4 : 6);
      const actorYaw = mode === 'drive' ? tractor.rotation.y : (mode === 'walk' || mode === 'third') ? farmerYaw : orbit.yaw;
      workEffects.play(c, event.type, actorYaw, sickleLv);
    }
    if (workSoundTimer <= 0) {
      const pitch = event.type === 'harvest' ? 1 + Math.min(.32, comboCount * .025) : 1;
      audio.play(event.type === 'seed' ? 'plant' : event.type, pitch);
      workSoundTimer = .078;
    }
  }
  pointMean.multiplyScalar(1 / events.length);
  if (totals.harvest) {
    comboTimer = 1.8; comboCount += totals.harvest;
    shakeTimer = .11;
    punchOffset.set(-Math.cos(player.yaw) * .045, -.028, Math.sin(player.yaw) * .045);
    const coinTag = totals.riceCoins ? ` · 精稻通宝+${totals.riceCoins}` : '';
    floating(pointMean, totals.lodged ? `倒伏麦 ×${totals.lodged}（仅四成）` : comboCount > 2 ? `金穗 ×${totals.harvest} · ${comboCount}连斩${coinTag}` : `麦束 ×${totals.harvest}${coinTag}`, totals.lodged ? 'is-lodged' : '');
  } else if (totals.seed) {
    const timelyRice = events.some(e => e.type === 'seed' && e.timelyRice);
    if (timelyRice) { grantStamp('rainPlanting'); audio.play('timingChime'); }
    floating(pointMean, timelyRice ? `时雨丰秧 · 生长 +${Math.round((FARM_TIMING_SPEC.rainRiceGrowthMultiplier - 1) * 100)}%` : events.some(e => cells[e.index]?.kind === 'rice') ? '青秧入水' : '带肥播青', timelyRice ? 'is-rain-bonus' : '');
  } else if (totals.water) {
    floating(pointMean, '甘露催熟');
  } else if (totals.collect) {
    floating(pointMean, `聚穗 +${totals.collect}`);
  }
  if (totals.collect && cargoTotal(cargoFor(data, mode)) >= cargoCapacity(data, mode) && noActionCooldown <= 0) {
    toast('背篓装满了！回中央「千石交割仓」自动卸货换通宝。', 'basket', 4200);
    noActionCooldown = 4.5;
  }
  checkProgress();
}

function work(point, silent = false, dt = 0) {
  if (!playing || modalKind || photoMode || !point) { workFeedback = { progress: 0, label: '对准田地', active: 0 }; flushDeferredWork(); return; }
  if (!workHitSynced()) flushDeferredWork();
  if (mode === 'orbit' && !inBounds(point.x, point.z)) return;
  if (mode === 'drive' && weather === 'rain' && tractor && fieldAt(tractor.position.x, tractor.position.z, .15)) {
    workFeedback = { progress: 0, label: '雨天陷轮 · 田内不可作业', active: 0 };
    return;
  }
  if (tool === 'water' && (data.water ?? 0) < waterCostFor(data)) {
    workFeedback = { progress: 0, label: '水壶空了 · 到古井或溪闸补水', active: 0 };
    if ((!silent || noActionCooldown <= 0) && hovered?.cell?.state === 'growing') {
      toast('水壶空了！前往古井、东渠泵亭或溪边分水闸按 R 补水。', 'water', 3000);
      noActionCooldown = 3;
    }
    return;
  }
  const comboMul = tool === 'harvest' ? 1 + Math.min(.22, comboCount * .02) : 1;
  workFeedback = workEngine.advance(data, point, { tool, mode, dt: dt * comboMul, weather });
  if (workFeedback.active) {
    visitAt(point);
    if (!swingActive) { swingActive = true; swingPhase = 0; }
    audio.setWorking?.(tool, .45);
    if (mode === 'orbit') {
      player.position.x = point.x; player.position.z = point.z;
      player.position.y = world.groundHeight(point.x, point.z);
      const tx = point.x, tz = point.z + 1.1, ty = world.groundHeight(tx, tz);
      const prevX = farmer.position.x, prevZ = farmer.position.z;
      // Reuse the frame scratch vector; orbit work can run for minutes and
      // should not allocate a Vector3 on every pointer/keyboard tick.
      tmpDest.set(tx, ty, tz);
      farmer.position.lerp(tmpDest, 1 - Math.exp(-dt * 8));
      farmer.position.y = world.groundHeight(farmer.position.x, farmer.position.z);
      const stepD = Math.hypot(farmer.position.x - prevX, farmer.position.z - prevZ);
      walkDistanceFrame = stepD;
      if (stepD > .002) {
        farmerYaw = Math.atan2(-(farmer.position.x - prevX), -(farmer.position.z - prevZ));
        farmer.rotation.y = farmerYaw;
      } else {
        farmer.rotation.y = .15;
      }
    }
  } else if (weather === 'rain' && tool === 'harvest' && hovered?.cell?.kind === 'wheat' && hovered.cell.state === 'ripe') {
    if (rainWarnCooldown <= 0) {
      toast('雨天麦穗湿重易霉，待雨歇天晴再开镰抢收！', 'rain', 3400);
      rainWarnCooldown = 2.8;
    }
  } else if (tool === 'harvest' && farm.harvestVista) {
    const vh = farm.harvestVista(point, Math.max(1.35, radius()), { weather });
    if (vh.harvested > 0) {
      if (!swingActive) { swingActive = true; swingPhase = 0; }
      audio.setWorking?.('harvest', .45);
      workFeedback = { progress: 1, label: vh.riceCount > 0 ? '梯田野收' : '远景野收', active: 1, events: [], changed: [] };
      vistaWheatAcc += vh.wheatCount;
      vistaRiceAcc += vh.riceCount;
      const wGain = Math.floor(vistaWheatAcc / 6);
      vistaWheatAcc -= wGain * 6;
      const rGain = Math.floor(vistaRiceAcc / 4);
      vistaRiceAcc -= rGain * 4;
      const grainGain = wGain + rGain;
      let coinGain = 0;
      if (rGain > 0) {
        vistaRiceCoinAcc += rGain;
        coinGain = Math.floor(vistaRiceCoinAcc / 2);
        vistaRiceCoinAcc -= coinGain * 2;
      }
      if (grainGain > 0) {
        const cargo = cargoFor(data, mode);
        const space = Math.max(0, cargoCapacity(data, mode) - cargo.grain);
        const toCargo = Math.min(space, grainGain);
        cargo.grain += toCargo;
        if (grainGain > toCargo) data.grain += (grainGain - toCargo);
        if (coinGain > 0) data.coins += coinGain;
        data.stats.harvested += grainGain;
        data.stats.work += grainGain;
        saveDirty = true;
      }
      const sp = vh.samplePoint || { x: point.x, y: world.groundHeight(point.x, point.z) + .4, z: point.z };
      tmpDest.set(sp.x, sp.y, sp.z);
      burst(tmpDest, 'harvest', mode === 'drive' ? 3 : 4);
      const actorYaw = mode === 'drive' ? tractor.rotation.y : (mode === 'walk' || mode === 'third') ? farmerYaw : orbit.yaw;
      workEffects.play({ x: sp.x, z: sp.z, kind: vh.riceCount > 0 ? 'rice' : 'wheat' }, 'harvest', actorYaw, data.equipment?.sickle || 0);
      if (workSoundTimer <= 0) {
        const pitch = 1 + Math.min(.32, comboCount * .025);
        audio.play('harvest', pitch);
        workSoundTimer = .078;
      }
      comboTimer = 1.8;
      comboCount += Math.max(1, grainGain);
      if (grainGain > 0) {
        const coinTag = coinGain ? ` · 通宝+${coinGain}` : '';
        floating(tmpDest, `${vh.riceCount > 0 ? '梯田野稻' : '远景金麦'} +${grainGain}${coinTag}`);
        checkProgress();
      }
    } else if (vh.rainBlocked && rainWarnCooldown <= 0) {
      toast('雨天麦穗湿重易霉，待雨歇天晴再开镰抢收！', 'rain', 3400);
      rainWarnCooldown = 2.8;
    } else if ((mode === 'walk' || mode === 'third') && !swingActive) {
      // 无目标时亦支持单一不中断顺势空挥与破风声
      swingActive = true;
      swingPhase = 0;
      audio.play('whoosh');
    }
  } else if ((mode === 'walk' || mode === 'third') && tool === 'harvest' && !swingActive) {
    // 无目标时亦支持单一不中断顺势空挥与破风声
    swingActive = true;
    swingPhase = 0;
    audio.play('whoosh');
  }
  if (workHitSynced() && (workFeedback.events.length || workFeedback.changed.length)) {
    const pending = deferredWork || { events: [], changed: [] };
    pending.events.push(...workFeedback.events);
    for (const i of workFeedback.changed) if (!pending.changed.includes(i)) pending.changed.push(i);
    deferredWork = pending;
  } else {
    applyEvents(workFeedback.events, workFeedback.changed);
  }
  if (!workFeedback.events.length && !workFeedback.active && !silent && noActionCooldown <= 0) {
    toast(workFeedback.label, tool === 'water' ? 'water' : 'leaf', 2800);
    noActionCooldown = 3;
  }
}

function actorPosition() { return mode === 'drive' && tractor ? tractor.position : mode === 'orbit' ? orbit.target : player.position; }

function findStation() {
  if (mode === 'orbit') {
    const point = targetPoint(), aimed = point ? nearestStation(point.x, point.z) : null;
    if (aimed && aimed.distance < 3.0) return aimed;
    const near = nearestStation(orbit.target.x, orbit.target.z);
    return near && near.distance < near.radius ? near : null;
  }
  const p = actorPosition(), s = nearestStation(p.x, p.z);
  if (s && s.distance < s.radius) return s;
  if (mode === 'walk' || mode === 'third') {
    // 若角色紧邻设施外沿，仍优先保留设施交互，不被阿禾顶掉卸货或改装入口
    if (!s || s.distance >= s.radius + .6) {
      const dogPos = wildlife.getDogPosition();
      if (dogPos && Math.hypot(p.x - dogPos.x, p.z - dogPos.z) < 2.35) {
        return { id: 'pet-dog', name: '田犬 · 阿禾', type: 'pet', x: dogPos.x, z: dogPos.z, radius: 2.35 };
      }
      const chenPos = assetScene?.neighbor?.root?.position;
      if (chenPos && Math.hypot(p.x - chenPos.x, p.z - chenPos.z) < 2.6) {
        return { id: 'talk-chen', name: '司农巡检 · 老陈', type: 'chen', x: chenPos.x, z: chenPos.z, radius: 2.6 };
      }
      const nearVis = craftScene.nearestVisitor(p, 3.0);
      if (nearVis) {
        return { id: `visitor-${nearVis.id}`, name: `${nearVis.title} · ${nearVis.name}`, type: 'visitor', visitorId: nearVis.id, x: p.x, z: p.z, radius: 3.0 };
      }
    }
  }
  return null;
}

const CHEN_PROVERBS = [
  '老陈笑道：「芒种忙种，麦黄莫待风。先割熟麦入仓，再借青苗号补绿北坡！」',
  '老陈指点：「溪边水田插下精稻，不仅单株多粮，割完更立赏丰年通宝。」',
  '老陈捻须：「东南堆肥圃可把秸秆 1:1 精制为甘露肥，每三份还添通宝与良种！」',
  '老陈望天：「二候鵙鸣、三候静谧。想等雨落雨霁，去大院书案日晷拨晷候时。」',
  '老陈提醒：「北坪观星台可给司农飞鸢划定防区——缺秧选水田，缺粮选麦海！」',
];
const PLUM_COUPLETS = [
  '「一盏青梅酿夏风，金穗翻波入梦长」',
  '「煮梅趁雨听鸠鸣，半日忙闲自生风」',
  '「青梅生津步履轻，十里麦浪一镰清」',
  '「梅林微醺望稼亭，岁时丰稔万家宁」',
];



const NPC_SEALS = { chen: '陈', swordsman: '剑', painter: '画', merchant: '商', herbalist: '药' };
const VISITOR_CHAT_LINES = {
  swordsman: [
    '「芒种风紧，麦浪翻金。行走江湖多年，还是这田间的青梅酒最解乏。」',
    '「方才在茶寮听雨，忽觉剑意亦如农时——该收则收，该放则放。」',
    '「若备有煮梅佳酿或青梅干，不妨唤我共饮一盏。」',
  ],
  painter: [
    '「南风吹过金麦海时，光影最难描摹，我已画废了三张宣纸呢。」',
    '「晒场竹席铺开的金谷，配着远处青瓦飞檐，真像宋人的田家卷轴。」',
    '「若能尝到新焙的清茗麦香匣，兴许这一笔便落成了。」',
  ],
  merchant: [
    '「今年芒种新谷成色极佳，沿途茶肆书院都在打听你这边的风物特单。」',
    '「晴天晒谷、雨天煮梅，顺着天时出货，商队给的价钱自然公道。」',
    '「每逢三日便是芒种大集，记得来商队篷前逛逛，我有稀有礼帖相留。」',
  ],
  herbalist: [
    '「芒种湿热渐起，青梅生津、麦茶清润，皆是顺应节候的良方。」',
    '「细雨最宜水田插秧，也最宜采梅入药，农事与医理原是一脉相通。」',
    '「待我俩成了知交，我便将控火收湿的古法相授，晒制封坛能省不少功夫。」',
  ],
};
const visitorChatIdx = {};
let npcDialog = null;

function npcWorldPos(id) {
  if (id === 'chen') return assetScene?.neighbor?.root?.position || null;
  const list = craftScene.getVisitorPositions?.() || [];
  const found = list.find(v => v.id === id);
  return found ? { x: found.x, z: found.z } : null;
}
function chenChatPool() {
  const drTotal = Object.values(data.drones || {}).reduce((a, b) => a + b, 0);
  const esBuilt = Object.values(data.estate || {}).filter(Boolean).length;
  const contextLines = [];
  if (weather === 'rain') contextLines.push('「细雨正宜水田插青、开闸放水，湿麦莫强割，且进大院工坊整备农具！」');
  if (drTotal > 0) contextLines.push('「机库已飞起三色巡航机，粮多可在书案将余粮兑作通宝，给大院再添雅景设施！」');
  if (esBuilt > 0) contextLines.push('「院门灯火、青石粮垛愈发齐整，真是芒种好光景！」');
  if (data.stats.delivered >= 45) contextLines.push('「千石仓外都堆出新粮垛了，多亏你辛勤耕作！」');
  return contextLines.length ? [...contextLines, ...CHEN_PROVERBS] : CHEN_PROVERBS;
}
function nextNpcLine(id) {
  if (id === 'chen') {
    const pool = chenChatPool();
    return pool[chenLineIdx++ % pool.length];
  }
  const pool = VISITOR_CHAT_LINES[id] || ['「芒种时节，田园风物正好。」'];
  const idx = visitorChatIdx[id] || 0;
  visitorChatIdx[id] = idx + 1;
  return pool[idx % pool.length];
}
function closeNpcDialog() {
  if (!npcDialog) return;
  npcDialog = null;
  document.body.classList.remove('npc-talking');
  if ($('npc-dialog')) $('npc-dialog').hidden = true;
}
function renderNpcDialog() {
  if (!npcDialog || !$('npc-dialog')) return;
  const visitor = CRAFT_VISITORS.find(v => v.id === npcDialog.id);
  if (!visitor) { closeNpcDialog(); return; }
  const cs = ensureCraftState(data);
  const bond = visitorBondInfo(data, visitor.id);
  const giftedToday = cs.giftedIds.includes(visitor.id);
  const ownedGoods = Object.entries(CRAFT_GOODS).filter(([gid]) => (cs[gid] || 0) > 0);

  $('npc-dialog-seal').textContent = NPC_SEALS[visitor.id] || '客';
  $('npc-dialog-name').textContent = visitor.name;
  $('npc-dialog-role').textContent = visitor.role;
  $('npc-dialog-bond').innerHTML = `<span class="npc-dialog-bond-tag">Lv.${bond.level} ${bond.title}</span><span>${bond.nextMin !== null ? `羁绊 ${bond.points}/${bond.nextMin}` : '已成知交'}</span>`;
  $('npc-dialog-text').textContent = npcDialog.line;

  const giftsEl = $('npc-dialog-gifts');
  if (npcDialog.giftOpen) {
    giftsEl.hidden = false;
    if (giftedToday) {
      giftsEl.innerHTML = `<div class="npc-gift-empty">今日已向${visitor.name}赠礼，明日再叙。</div>`;
    } else if (!ownedGoods.length) {
      giftsEl.innerHTML = `<div class="npc-gift-empty">行囊暂无风物手作，可亲赴晒场或茶寮现场制作：<button type="button" class="npc-gift-chip" data-guide="harvestCourt">引路 · 丰穗晒场</button><button type="button" class="npc-gift-chip" data-guide="teaPavilion">引路 · 梅竹茶寮</button></div>`;
    } else {
      giftsEl.innerHTML = ownedGoods.map(([gid, g]) => {
        const isLiked = visitor.likes.includes(gid) || gid === 'seasonalBanquet';
        return `<button type="button" class="npc-gift-chip ${isLiked ? 'is-liked' : ''}" data-gift="${gid}">${g.name} ×${cs[gid]}${isLiked ? ' · 心仪' : ''}</button>`;
      }).join('');
    }
    giftsEl.querySelectorAll('[data-gift]').forEach(btn => {
      btn.onclick = () => {
        const res = giftToVisitor(data, visitor.id, btn.dataset.gift);
        if (!res.ok) { toast(res.reason, 'leaf', 2800); return; }
        const pos = npcWorldPos(visitor.id);
        playInteractAnim('greet', 1.45, pos);
        if (visitor.id === 'chen') assetScene?.reactNeighbor?.('greet', actorPosition(), 1.6);
        else craftScene.reactVisitor?.(visitor.id, 'greet', 1.6);
        audio.play(res.liked ? 'card' : 'plum');
        if (res.bond.level >= 3) grantStamp('visitorBond');
        checkFarmStamps();
        const rw = [];
        if (res.reward.coins) rw.push(`通宝 +${res.reward.coins}`);
        if (res.reward.seeds) rw.push(`良种 +${res.reward.seeds}`);
        if (res.reward.compost) rw.push(`甘露肥 +${res.reward.compost}`);
        if (res.reward.plumBuffBonus) rw.push(`青梅提效 +${res.reward.plumBuffBonus}s`);
        const bondNote = res.bondUp ? ` · 羁绊升至 Lv.${res.bond.level} ${res.bond.title}！` : '';
        npcDialog.line = `${res.quote}（回礼：${rw.join(' · ')}${bondNote}）`;
        npcDialog.giftOpen = false;
        npcDialog.perkOpen = false;
        tickProgression();
        updateHUD();
        saveDirty = true;
        saveGame(true);
        renderNpcDialog();
      };
    });
    giftsEl.querySelectorAll('[data-guide]').forEach(btn => {
      btn.onclick = () => {
        closeNpcDialog();
        guideToStation(btn.dataset.guide);
      };
    });
  } else if (npcDialog.perkOpen) {
    giftsEl.hidden = false;
    const likeNames = visitor.likes.map(id => CRAFT_GOODS[id]?.name || id).join('、');
    giftsEl.innerHTML = `<div class="npc-gift-empty">心仪风物：<b>${likeNames}</b> ｜ ${visitor.perkDesc}</div>`;
  } else {
    giftsEl.hidden = true;
    giftsEl.innerHTML = '';
  }

  const choicesEl = $('npc-dialog-choices');
  choicesEl.innerHTML = `
    <button type="button" class="npc-choice-btn is-primary" data-npc-act="chat"><kbd>1</kbd> 寒暄叙话</button>
    <button type="button" class="npc-choice-btn" data-npc-act="gift" ${giftedToday ? 'disabled' : ''}><kbd>2</kbd> ${giftedToday ? '今日已赠礼' : npcDialog.giftOpen ? '收起礼匣' : '赠予风物'}</button>
    <button type="button" class="npc-choice-btn" data-npc-act="perk"><kbd>3</kbd> ${npcDialog.perkOpen ? '收起所好' : '心仪与知交'}</button>
    <button type="button" class="npc-choice-btn is-quiet" data-npc-act="close"><kbd>Esc</kbd> 告辞</button>
  `;
  choicesEl.querySelector('[data-npc-act="chat"]').onclick = () => {
    const pos = npcWorldPos(visitor.id);
    playInteractAnim('wave', 1.3, pos);
    if (visitor.id === 'chen') assetScene?.reactNeighbor?.('wave', actorPosition(), 1.45);
    else craftScene.reactVisitor?.(visitor.id, 'wave', 1.45);
    audio.play('plum');
    npcDialog.line = nextNpcLine(visitor.id);
    npcDialog.giftOpen = false;
    npcDialog.perkOpen = false;
    renderNpcDialog();
  };
  choicesEl.querySelector('[data-npc-act="gift"]').onclick = () => {
    npcDialog.giftOpen = !npcDialog.giftOpen;
    npcDialog.perkOpen = false;
    renderNpcDialog();
  };
  choicesEl.querySelector('[data-npc-act="perk"]').onclick = () => {
    npcDialog.perkOpen = !npcDialog.perkOpen;
    npcDialog.giftOpen = false;
    renderNpcDialog();
  };
  choicesEl.querySelector('[data-npc-act="close"]').onclick = closeNpcDialog;
}
function openNpcDialog(npcId) {
  if (!playing || modalKind || photoMode || mode === 'drive') return;
  if (typeof stationDock !== 'undefined') stationDock.close();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  keys.clear(); pointerDown = false; forcedWork = false; facilityHeld = false;
  const pos = npcWorldPos(npcId);
  playInteractAnim('greet', 1.5, pos);
  if (npcId === 'chen') assetScene?.reactNeighbor?.('greet', actorPosition(), 1.65);
  else craftScene.reactVisitor?.(npcId, 'greet', 1.65);
  let line = nextNpcLine(npcId);
  if (npcId === 'chen') {
    const today = Math.floor(data.time / 420);
    if ((data.chenGreetDay ?? -1) !== today) {
      data.chenGreetDay = today;
      data.seeds += 4;
      data.compost += 2;
      line += '（今日首晤赠良种 +4 · 甘露肥 +2）';
      audio.play('coin');
      updateHUD();
      saveDirty = true;
      saveGame(true);
    } else audio.play('plum');
  } else {
    audio.play('plum');
  }
  npcDialog = { id: npcId, line, giftOpen: false, perkOpen: false };
  document.body.classList.add('npc-talking');
  $('npc-dialog').hidden = false;
  renderNpcDialog();
}

function triggerStation(station) {
  if (station.type === 'rest' && mode === 'drive') {
    toast('先下车，再到望稼亭坐一坐。', 'leaf');
    return true;
  }
  if (stationDock.isDockStation(station)) {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    keys.clear(); pointerDown = false; forcedWork = false; facilityHeld = false;
    stationDock.open(station);
    return true;
  }
  if (station.type === 'visitor') {
    openNpcDialog(station.visitorId || 'painter');
    return true;
  }
  if (station.type === 'pet') {
    const dp = wildlife.getDogPosition();
    if (dp) petTargetPos.copy(dp);
    wildlife.petDog(player.position);
    pettingTimer = 2.1;
    if (mode === 'walk' || mode === 'third') {
      farmerYaw = Math.atan2(player.position.x - petTargetPos.x, player.position.z - petTargetPos.z);
      player.yaw = farmerYaw;
    }
    swingActive = false;
    toast('半蹲下来轻抚阿禾的头顶，它乖巧地仰起脸蹭了蹭你！', 'wind', 3200);
    return true;
  }
  if (station.type === 'chen') {
    openNpcDialog('chen');
    return true;
  }
  if (station.type === 'sluice') {
    if (data.time < data.sluiceReady) { toast(`水渠蓄水中 · ${Math.ceil(data.sluiceReady - data.time)}s`, 'water'); return true; }
    let count = 0;
    for (const [i, c] of cells.entries()) {
      if (c.field === 'brook' && c.state === 'growing' && c.wet < .99) {
        c.wet = 1; count++;
        if (c.playerSown && !c.tended) { c.tended = true; data.stats.watered++; }
        farm.refreshCell(i);
        if (count < 9) workEffects.play(c, 'water');
      }
    }
    if (count) { world.openSluice?.(); data.sluiceReady = data.time + 30; audio.play('water'); playInteractAnim('craft', 1.45, station); saveDirty = true; saveGame(true); }
    toast(count ? `水闸开启 · ${count} 格新秧得水` : '溪边水田已经润透了。', 'water');
    return true;
  }
  const result = stationAction(data, station, mode);
  showRushReward(result, new THREE.Vector3(station.x, .3, station.z));
  audio.play(result.type === 'unload' && result.coins > 0 ? 'coin' : result.type);
  if (station.type === 'plum' && result.amount > 0) {
    world.baseHub?.triggerTeaSteam?.();
    playInteractAnim('drink', 1.55, station);
    grantStamp('plumBrew');
    const verse = PLUM_COUPLETS[Math.floor(Math.random() * PLUM_COUPLETS.length)];
    toast(`${verse} · ${result.message}`, 'leaf', 4800);
  } else {
    if (result.amount > 0) playInteractAnim('craft', 1.45, station);
    toast(result.message, station.type === 'water' ? 'water' : station.type === 'plum' ? 'leaf' : 'barn', 4200);
  }
  if (result.amount) burst(new THREE.Vector3(station.x, .32, station.z), station.type === 'water' ? 'water' : station.type === 'depot' ? 'harvest' : 'dust', 7);
  checkProgress();
  saveDirty = true;
  saveGame(true);
  return true;
}

function updateStation(dt) {
  activeStation = playing && !modalKind && !photoMode ? findStation() : null;
  $('station-prompt').hidden = !activeStation || mode === 'drive' || Boolean(npcDialog) || stationDock.isOpen();
  if (!activeStation) { stationHold = 0; stationHoldId = ''; autoDepotTimer = 0; return false; }

  $('station-title').textContent = activeStation.name;
  $('station-desc').textContent =
    activeStation.type === 'depot' ? '按 R 立即交割入仓 · 秸秆自动发酵'
    : activeStation.type === 'workshop' ? '按 R 原地锻造进阶农具'
    : activeStation.type === 'drones' ? '按 R 原地调配宋风飞鸢'
    : activeStation.type === 'contracts' ? '按 R 拨晷知时 · 营造院景与兑币'
    : activeStation.type === 'plum' ? '按 R 品饮青梅煮酒（+30%效率）'
    : activeStation.type === 'water' ? '按 R 补满甘露水壶'
    : activeStation.type === 'sluice' ? '按 R 开闸润泽溪边水田'
    : activeStation.type === 'rest' ? '按 R 原地候时观景'
    : activeStation.type === 'pet' ? '按 R 抚摸阿禾'
    : activeStation.type === 'chen' ? '按 R 与司农老陈叙话'
    : activeStation.type === 'drying' ? '按 R 原地晒新谷提香'
    : activeStation.type === 'tea-craft' ? '按 R 原地焙制茶点与煮梅礼盒'
    : activeStation.type === 'caravan' ? '按 R 原地交割特单与商队行市'
    : activeStation.type === 'visitor' ? '按 R 与江湖访客叙话或赠礼'
    : '按 R 1:1 精制甘露肥（奖通宝）';
  if (document.body.classList.contains('touch-input')) $('station-desc').textContent = $('station-desc').textContent.replace('按 R', '轻点');

  if (activeStation.type === 'depot' && cargoTotal(cargoFor(data, mode)) > 0) {
    autoDepotTimer += dt;
    if (autoDepotTimer >= .45) {
      autoDepotTimer = -2;
      triggerStation(activeStation);
      return true;
    }
  } else {
    autoDepotTimer = 0;
  }

  const point = targetPoint();
  const clickOnFacility = mode === 'orbit' && pointerDown && point && Math.hypot(point.x - activeStation.x, point.z - activeStation.z) < 2.8;
  const held = facilityHeld || clickOnFacility;
  if (stationHoldId !== activeStation.id) { stationHold = 0; stationHoldId = activeStation.id; }
  if (!held) stationHold = 0;
  else if (stationHold >= 0) {
    stationHold = -1;
    facilityHeld = false;
    triggerStation(activeStation);
  }
  $('station-progress').style.width = '0%';
  return held;
}

function saveGame(force = false) {
  if (resetting) return;
  if (scrollTour) return;
  if (saveProtectedUntilReset && !force) return;
  if (!force && !saveDirty) return;
  saveProtectedUntilReset = false;
  try {
    const serialized = JSON.stringify(snapshot());
    localStorage.setItem(STORAGE_KEY, serialized);
    saveDirty = false;
    if (force || backupClock <= 0) {
      backupClock = 60;
      try {
        const ring = JSON.parse(localStorage.getItem(BACKUP_RING_KEY) || '[]');
        const nextRing = Array.isArray(ring) ? [serialized, ...ring.filter(s => s !== serialized)].slice(0, 3) : [serialized];
        localStorage.setItem(BACKUP_RING_KEY, JSON.stringify(nextRing));
      } catch {}
    }
    $('save-status').hidden = true;
  } catch {
    $('save-status').textContent = '自动保存不可用，请在设置中导出存档';
    $('save-status').hidden = false;
  }
}
function snapshot() { return { ...data, cells: cells.map(cellSnapshot) }; }
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
function exportSave() {
  saveGame();
  downloadBlob(new Blob([JSON.stringify(makeSaveEnvelope(snapshot()), null, 2)], { type: 'application/json' }), `Mangzhong-save-${new Date().toISOString().slice(0, 10)}.json`);
  toast('已导出本季存档文件。', 'download');
}
async function importSave(file) {
  if (!file) return;
  let candidate;
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('存档文件应小于 2 MB。');
    candidate = normalizeSave(JSON.parse(await file.text()), defaults());
  } catch (error) {
    const message = error instanceof SyntaxError ? '文件不是完整的 JSON 存档。' : error.message;
    openModal('save-error', `<h2 id="modal-title">存档无法读取</h2><p class="modal-subtitle">${message}</p><button class="primary-button" id="import-back">返回设置</button>`);
    $('import-back').onclick = openSettings;
    return;
  }
  const restored = candidate.cells; delete candidate.cells;
  data = candidate; seenMilestones = unlockedMilestones(data);
  farmAlertKey = ''; hideFarmAlert(); lastTimingFloatAt = -Infinity;
  atmosphere.resetWarnings();
  saveProtectedUntilReset = false;
  ensureActiveContract(data);
  workEffects.reset();
  cells.forEach((c, i) => Object.assign(c, restored[i]));
  resetLodgedTracking();
  farm.refreshAll(); farm.resetVistaHarvest?.(); fieldProps.refreshAll(); workEngine.reset(); cropTrail.reset();
  refreshHandEquipment();
  audio.start(); audio.setMuted(data.muted); audio.setVolume(data.volume);
  applyQuality(); enterField(); selectTool('harvest'); updateHUD(); saveDirty = true; saveGame(true);
  toast('存档已恢复', 'book', 4200);
}

function qualityLabel() { return data.quality === 'auto' ? '自适应' : data.quality === 'high' ? '精致' : '轻盈'; }
function updateShadowQuality() {
  const maxTex = renderer.capabilities?.maxTextureSize || 2048;
  const size = data.quality === 'high'
    ? (maxTex >= 4096 ? 4096 : 2048)
    : (!compactRender() && autoQualityStage < 2 ? 2048 : 1024);
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    sun.shadow.mapSize.setScalar(size);
    sun.shadow.needsUpdate = true;
  }
}
function applyAutoQualityStage(stage) {
  autoQualityStage = THREE.MathUtils.clamp(stage, 0, 3);
  const maxDpr = Math.min(devicePixelRatio, compactRender() ? 1.35 : 2.0);
  const dprTable = [maxDpr, Math.min(maxDpr, Math.max(1.0, maxDpr * .82)), Math.min(maxDpr, Math.max(.88, maxDpr * .70)), Math.min(maxDpr, .82)];
  autoRatio = dprTable[autoQualityStage];
  renderer.setPixelRatio(autoRatio);
  const prevSh = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = autoQualityStage < 3;
  light.fhDetail.value = autoQualityStage >= 3 ? 0 : 1;
  cropTrail.setEnabled(autoQualityStage < 3);
  farm.setQuality?.(autoQualityStage >= 3 ? 'low' : 'auto');
  grade.setQuality(autoQualityStage >= 3 ? 'low' : 'auto');
  grade.setPerformanceStage(autoQualityStage);
  updateShadowQuality();
  atmosphere.updateIBL(false);
  if (prevSh !== renderer.shadowMap.enabled) {
    scene.traverse(o => { if (o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) m.needsUpdate = true; });
  }
}
function applyQuality() {
  autoRatio = Math.min(devicePixelRatio, compactRender() ? 1.35 : 2.0);
  perfTime = perfFrames = slowSamples = fastSamples = autoQualityStage = 0;
  const prevShadows = renderer.shadowMap.enabled;
  renderer.setPixelRatio(data.quality === 'auto' ? autoRatio : Math.min(devicePixelRatio, data.quality === 'high' ? 2.0 : 1));
  renderer.shadowMap.enabled = data.quality !== 'low';
  light.fhDetail.value = data.quality === 'low' ? 0 : 1;
  cropTrail.setEnabled(data.quality !== 'low');
  farm.setQuality?.(data.quality);
  grade.setQuality(data.quality);
  grade.setPerformanceStage(0);
  updateShadowQuality();
  atmosphere.updateIBL(true);
  if (prevShadows !== renderer.shadowMap.enabled) {
    scene.traverse(o => { if (o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) m.needsUpdate = true; });
  }
}
function adaptQuality(frameTime) {
  if (qualitySwitchCooldown > 0) qualitySwitchCooldown = Math.max(0, qualitySwitchCooldown - Math.min(frameTime, .22));
  if (data.quality !== 'auto' || !playing || modalKind || document.hidden) return;
  frameTime = Math.min(frameTime, .22); perfTime += frameTime; perfFrames++;
  if (perfTime < 3) return;
  const fps = perfFrames / perfTime; perfTime = perfFrames = 0;
  const narrow = compactRender();
  if (fps < (narrow ? 32 : 38)) {
    slowSamples++; fastSamples = 0;
    if (slowSamples >= 3 && qualitySwitchCooldown <= 0 && autoQualityStage < 3) {
      applyAutoQualityStage(autoQualityStage + 1);
      qualitySwitchCooldown = 12;
      slowSamples = 0;
    }
  } else if (fps > (narrow ? 48 : 54)) {
    fastSamples++; slowSamples = Math.max(0, slowSamples - 1);
    if (fastSamples >= 4 && qualitySwitchCooldown <= 0 && autoQualityStage > 0) {
      applyAutoQualityStage(autoQualityStage - 1);
      qualitySwitchCooldown = 15;
      fastSamples = 0;
    }
  } else {
    slowSamples = Math.max(0, slowSamples - 1);
    fastSamples = Math.max(0, fastSamples - 1);
  }
}

function focusField(announce = true) {
  releasePointer(); keys.clear();
  if (mode === 'walk' || mode === 'third') faceField();
  else if (mode === 'drive' && tractor) { tractor.position.set(PARK.x, 0, PARK.z); tractor.rotation.y = 0; tractorSpeed = 0; driveCamYaw = 0; driveCamLateral = 0; driveOrbitYaw = 0; driveOrbitPitch = 0; driveOrbitIdle = 0; }
  else { orbit.target.set(WHEAT_START.x, 0, WHEAT_START.z); orbit.yaw = .65; orbit.phi = .98; orbit.distance = 33; }
  cameraSnap = true;
  if (announce && !photoMode) toast('回到南风金麦海边。', 'compass', 2500);
}

function syncPhotoControls() {
  const orbitBtn = $('photo-orbit');
  if (orbitBtn) {
    orbitBtn.classList.toggle('active', cinematicOrbit);
    orbitBtn.setAttribute('aria-pressed', String(cinematicOrbit));
    orbitBtn.textContent = cinematicOrbit ? '环绕中 · O' : '缓行运镜 · O';
  }
  document.querySelectorAll('[data-cam]').forEach(b => {
    const active = b.dataset.cam === activeCamPreset;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}
function toggleCinematicOrbit(force) {
  if (!playing || modalKind) return;
  if (introFlight) finishIntroFlight();
  const next = typeof force === 'boolean' ? force : !cinematicOrbit;
  if (next && mode !== 'orbit') setView('orbit', false);
  cinematicOrbit = next;
  syncPhotoControls();
  if (!recordingMode) toast(cinematicOrbit ? '已开启缓行环绕运镜（拖动或按 O 暂停）' : '已暂停缓行环绕运镜', 'compass', 2400);
}
function applyCameraPreset(id) {
  const preset = CAMERA_PRESETS[id];
  if (!playing || modalKind || !preset) return;
  if (introFlight) finishIntroFlight();
  if (mode !== 'orbit') setView('orbit', false);
  orbit.target.set(preset.target[0], preset.target[1], preset.target[2]);
  orbit.yaw = preset.yaw;
  orbit.phi = preset.phi;
  orbit.distance = preset.distance;
  cameraSnap = false;
  activeCamPreset = id;
  syncPhotoControls();
  if (!recordingMode) toast(`机位切换 · ${preset.name}`, 'compass', 2200);
}
function loadShowcaseDemoSave() {
  try {
    const prev = localStorage.getItem(STORAGE_KEY) || JSON.stringify(snapshot());
    localStorage.setItem(RESET_BACKUP_KEY, prev);
  } catch {}
  const raw = defaults();
  raw.started = true;
  raw.time = 420 * 2 + 148;
  raw.grain = 680;
  raw.coins = 1280;
  raw.seeds = 80;
  raw.compost = 45;
  raw.straw = 60;
  raw.water = 100;
  raw.equipment = { sickle: 4, magnet: 4, planter: 4, waterer: 4, tractor: 4 };
  raw.drones = { seeder: 3, nectar: 3, harvester: 3 };
  raw.estate = { archway: false, lanterns: false, aqueduct: true, spiritVat: true };
  raw.garden = Object.fromEntries(Object.entries(GARDEN_CATALOG).map(([id, item]) => [id, item.levels.length]));
  const cs = ensureCraftState(raw);
  for (const key of Object.keys(CRAFT_GOODS)) cs[key] = 6;
  for (const visitor of CRAFT_VISITORS) cs.affinity[visitor.id] = 120;
  raw.upgrades = SKILLS.map(s => s.id);
  raw.stamps = FENGWU_STAMPS.map(s => s.id);
  raw.visitedFields = FIELD_DEFS.map(f => f.id);
  raw.cards = ['wheatWind', 'firstFurrow', 'greenReturn', 'smallTractor', 'sharedShade', 'eveningLight', 'fieldCycle', 'returnToBarn', 'circleOfSoil', 'manyFields', 'rainArrival'];
  raw.tractorUnlocked = true;
  raw.pentadStage = 3;
  raw.contractsDone = 14;
  raw.stats = { ...raw.stats, harvested: 360, delivered: 280, sown: 160, watered: 90, regrown: 64, driven: 42, walked: 420, fertilized: 24, work: 480 };
  raw.muted = data.muted;
  raw.volume = data.volume;
  raw.quality = data.quality;
  raw.lookSensitivity = data.lookSensitivity;
  raw.reduceShake = data.reduceShake;
  const demoCells = createCells();
  demoCells.forEach((c, i) => {
    if (c.kind === 'rice') {
      c.wet = 1;
      c.state = i % 5 === 0 ? 'growing' : 'ripe';
      c.growth = c.state === 'ripe' ? 1 : .78;
    } else {
      c.state = i % 9 === 0 ? 'growing' : 'ripe';
      c.growth = c.state === 'ripe' ? 1 : .82;
      c.wet = .65;
    }
    c.cutProgress = 0;
    c.seedProgress = 0;
    c.drops = 0;
    c.strawDrops = 0;
  });
  raw.cells = demoCells.map(cellSnapshot);
  const candidate = normalizeSave(raw, defaults());
  const restored = candidate.cells;
  delete candidate.cells;
  data = candidate;
  seenMilestones = unlockedMilestones(data);
  farmAlertKey = '';
  hideFarmAlert();
  lastTimingFloatAt = -Infinity;
  atmosphere.resetWarnings();
  saveProtectedUntilReset = false;
  ensureActiveContract(data);
  workEffects.reset();
  cells.forEach((c, i) => Object.assign(c, restored[i]));
  resetLodgedTracking();
  farm.refreshAll();
  farm.resetVistaHarvest?.();
  fieldProps.refreshAll();
  workEngine.reset();
  cropTrail.reset();
  refreshHandEquipment();
  cinematicOrbit = false;
  activeCamPreset = '';
  syncPhotoControls();
  closeModal();
  audio.start();
  audio.setMuted(data.muted);
  audio.setVolume(data.volume);
  applyQuality();
  if (!playing && ready) start();
  else if (playing) enterField();
  selectTool('harvest');
  updateHUD();
  saveDirty = true;
  saveGame(true);
  toast('已载入录影演示满景档（原进度已自动备份，可在设置中一键恢复）', 'sunset', 4800);
}

function pickRecorderMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=h264,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try { if (MediaRecorder.isTypeSupported(c.mimeType)) return c; } catch {}
  }
  return { mimeType: '', ext: 'webm' };
}
function startDirectorReel(record = true) {
  if (directorReel) return;
  if (typeof closeNpcDialog === 'function') closeNpcDialog();
  if (typeof stationDock !== 'undefined') stationDock.close();
  if (modalKind) closeModal();
  if (!playing) {
    if (!ready) return;
    start();
    if (introFlight) finishIntroFlight();
  }
  if (introFlight) finishIntroFlight();
  if (photoMode) togglePhoto();
  if (recordingMode) setRecordingMode(false, false);
  audio.start();
  const previous = {
    mode, cockpit, driveCamMode, tool,
    pitch: player.pitch,
    playerPos: player.position.clone(),
    playerYaw: player.yaw,
    target: orbit.target.clone(),
    yaw: orbit.yaw, phi: orbit.phi, distance: orbit.distance,
  };
  cinematicOrbit = false; activeCamPreset = ''; syncPhotoControls();
  releasePointer(); keys.clear(); hideFarmAlert();
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  $('floating-labels').replaceChildren();
  let recorder = null, stream = null, videoStream = null, canRecord = false, ext = 'webm';
  const chunks = [];
  const shouldRecord = record !== false;
  const fmt = shouldRecord ? pickRecorderMime() : null;
  if (shouldRecord && fmt && typeof canvas.captureStream === 'function') {
    try {
      videoStream = canvas.captureStream(60);
      const audioStream = audio.getStream?.();
      const tracks = [...videoStream.getVideoTracks()];
      if (audioStream) tracks.push(...audioStream.getAudioTracks());
      stream = new MediaStream(tracks);
      const opts = { videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 };
      if (fmt.mimeType) opts.mimeType = fmt.mimeType;
      recorder = new MediaRecorder(stream, opts);
      ext = fmt.ext;
      recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      recorder.start(250);
      canRecord = true;
    } catch {
      videoStream?.getTracks?.().forEach(t => t.stop());
      recorder = null; stream = null; videoStream = null; canRecord = false;
    }
  }
  directorReel = { elapsed: 0, shotIdx: -1, previous, recorder, stream, videoStream, chunks, ext, canRecord };
  document.body.classList.add('director-mode');
  $('director-hud').hidden = false;
  stepDirectorReel(0);
}
function stopDirectorReel(save = true) {
  const reel = directorReel;
  if (!reel) return;
  directorReel = null;
  keys.delete('KeyW'); forcedWork = false; releasePointer(); keys.clear();
  document.body.classList.remove('director-mode');
  $('director-hud').hidden = true;
  const prev = reel.previous;
  if (prev && playing) {
    setView(prev.mode, false);
    driveCamMode = prev.driveCamMode || (prev.cockpit ? 'cockpit' : 'cinematic');
    cockpit = driveCamMode === 'cockpit';
    farmer.visible = mode === 'orbit' || mode === 'third' || (mode === 'drive' && !cockpit);
    player.pitch = prev.pitch;
    player.position.copy(prev.playerPos); player.yaw = prev.playerYaw; farmerYaw = prev.playerYaw;
    farmer.position.copy(player.position); farmer.rotation.set(0, farmerYaw, 0);
    orbit.target.copy(prev.target); orbit.yaw = prev.yaw; orbit.phi = prev.phi; orbit.distance = prev.distance;
    selectTool(prev.tool);
    cameraSnap = true;
  }
  if (reel.recorder) {
    const rec = reel.recorder;
    rec.onstop = () => {
      // 仅停止视频轨，保留持久 audio.mediaDest 供后续再次录屏使用
      reel.videoStream?.getTracks?.().forEach(t => t.stop());
      if (save && reel.chunks.length) {
        const blob = new Blob(reel.chunks, { type: rec.mimeType || `video/${reel.ext}` });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        downloadBlob(blob, `Mangzhong-30s-reel-${stamp}.${reel.ext}`);
        toast('30 秒导拍实录已导出，请查看浏览器下载目录！', 'check', 4600);
      }
    };
    try { if (rec.state !== 'inactive') rec.stop(); } catch { reel.stream?.getTracks?.().forEach(t => t.stop()); }
  } else if (save) {
    toast('30 秒分镜运镜已播完（当前浏览器不支持画布直录，可配合系统录屏截取）', 'compass', 4400);
  }
}
function stepDirectorReel(dt) {
  if (!directorReel) return;
  directorReel.elapsed += dt;
  if (directorReel.elapsed >= DIRECTOR_TOTAL) { stopDirectorReel(true); return; }
  let acc = 0, idx = 0;
  for (let i = 0; i < DIRECTOR_SHOTS.length; i++) {
    if (directorReel.elapsed < acc + DIRECTOR_SHOTS[i].duration || i === DIRECTOR_SHOTS.length - 1) { idx = i; break; }
    acc += DIRECTOR_SHOTS[i].duration;
  }
  const shot = DIRECTOR_SHOTS[idx];
  const u = THREE.MathUtils.clamp((directorReel.elapsed - acc) / shot.duration, 0, 1);
  const e = u * u * (3 - 2 * u);
  if (idx !== directorReel.shotIdx) {
    directorReel.shotIdx = idx;
    keys.delete('KeyW'); forcedWork = false;
    if (shot.mode === 'orbit') {
      if (mode !== 'orbit') setView('orbit', false);
    } else if (shot.mode === 'third') {
      if (mode !== 'third') setView('third', false);
      selectTool('harvest');
      player.position.copy(safeSpawnAround(shot.spawn[0], shot.spawn[1]));
      player.yaw = shot.yawFrom; farmerYaw = shot.yawFrom; player.pitch = shot.pitch;
      farmer.position.copy(player.position); farmer.rotation.set(0, farmerYaw, 0);
    }
    cameraSnap = true;
  }
  if (shot.mode === 'orbit') {
    orbit.target.set(
      THREE.MathUtils.lerp(shot.from.target[0], shot.to.target[0], e),
      THREE.MathUtils.lerp(shot.from.target[1], shot.to.target[1], e),
      THREE.MathUtils.lerp(shot.from.target[2], shot.to.target[2], e),
    );
    orbit.yaw = THREE.MathUtils.lerp(shot.from.yaw, shot.to.yaw, e);
    orbit.phi = THREE.MathUtils.lerp(shot.from.phi, shot.to.phi, e);
    orbit.distance = THREE.MathUtils.lerp(shot.from.distance, shot.to.distance, e);
    cameraSnap = true;
  } else if (shot.mode === 'third' && shot.liveHarvest) {
    keys.add('KeyW');
    forcedWork = true;
    player.yaw = THREE.MathUtils.lerp(shot.yawFrom, shot.yawTo, e);
    player.pitch = shot.pitch;
  }
  const left = Math.max(1, Math.ceil(DIRECTOR_TOTAL - directorReel.elapsed));
  if ($('director-status')) $('director-status').textContent = `镜 ${idx + 1}/${DIRECTOR_SHOTS.length} · ${shot.name}${directorReel.canRecord ? '' : '（仅运镜）'}`;
  if ($('director-timer')) $('director-timer').textContent = `${left}s`;
}

// 入卷 · 三分钟赛评叙事：沙盒进度 + 自动运镜与劳作，退出时原样还原玩家进度
const TOUR_BEATS = [
  { id: 'preface', dur: 14, seal: '卷首', title: '芒种', line: '有芒之种谷可稼种矣', voice: 'mangzhong', time: 16 },
  { id: 'mantis', dur: 36, seal: '一候', title: '螳螂生', line: '开镰入仓，溪田插青', voice: 'hou1', time: 30 },
  { id: 'rush', dur: 18, seal: '云聚', title: '龙口夺麦', line: '麦熟一晌，抢在雨前归仓', line2: '淋雨即倒伏', voice: 'maishu', time: 104 },
  { id: 'shrike', dur: 44, seal: '二候', title: '鵙始鸣', line: '雨至停镰', line2: '时雨不待人，插秧趁水浑', voice: 'shiyu' },
  { id: 'sunset', dur: 28, seal: '晚照', title: '晒谷安居', line: '雨霁天晴，归仓趁暮', voice: 'luyou1', time: 164 },
  { id: 'night', dur: 28, seal: '三候', title: '反舌无声', line: '林禽静歇，新秧正拔节', voice: 'hou3', time: 236 },
  { id: 'finale', dur: 12, seal: '终章', title: '观候知时', line: '顺岁稼穑', voice: 'luyou2' },
];
const TOUR_TOTAL = TOUR_BEATS.reduce((s, b) => s + b.dur, 0);
const tourYaw = (dx, dz) => Math.atan2(-dx, -dz);

function buildTourData() {
  const raw = defaults();
  raw.started = true;
  raw.time = TOUR_BEATS[0].time;
  raw.grain = 40; raw.coins = 60; raw.seeds = 60; raw.compost = 12; raw.straw = 20; raw.water = 100;
  raw.equipment = { sickle: 0, magnet: 0, planter: 1, waterer: 1, tractor: 1 };
  raw.drones = { seeder: 1, nectar: 1, harvester: 1 };
  raw.estate = { archway: true, lanterns: true, aqueduct: false, spiritVat: false };
  raw.garden = Object.fromEntries(Object.entries(GARDEN_CATALOG).map(([id, item]) => [id, Math.min(1, item.levels.length)]));
  raw.upgrades = SKILLS.map(s => s.id);
  raw.visitedFields = FIELD_DEFS.map(f => f.id);
  raw.tractorUnlocked = true;
  raw.pentadStage = 1;
  for (const key of ['muted', 'volume', 'quality', 'lookSensitivity', 'reduceShake']) raw[key] = data[key];
  return raw;
}

function pickTourTarget(kind, state, near, minD = 6, maxD = 15) {
  let best = null, bestScore = Infinity;
  for (const c of cells) {
    if (c.kind !== kind || c.state !== state) continue;
    const d = Math.hypot(c.x - near.x, c.z - near.z);
    if (d < minD || d > maxD) continue;
    const score = Math.abs(d - (minD + maxD) / 2) + Math.random() * 5;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}

function startScrollTour() {
  if (!ready || scrollTour) return;
  if (typeof closeNpcDialog === 'function') closeNpcDialog();
  if (typeof stationDock !== 'undefined') stationDock.close();
  if (modalKind) closeModal();
  if (timelapse) stopTimelapse();
  if (directorReel) stopDirectorReel(false);
  if (recordingMode) setRecordingMode(false, false);
  if (photoMode) togglePhoto();
  tourStarting = true;
  if (!playing) start();
  tourStarting = false;
  if (introFlight) finishIntroFlight();
  const snapshot = {
    data: JSON.parse(JSON.stringify(data)),
    cells: cells.map(cellSnapshot),
    mode, tool, pitch: player.pitch,
    playerPos: player.position.clone(), playerYaw: player.yaw,
    target: orbit.target.clone(), yaw: orbit.yaw, phi: orbit.phi, distance: orbit.distance,
  };
  const tourCells = createCells();
  data = buildTourData();
  cells.forEach((c, i) => { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, tourCells[i]); });
  resetLodgedTracking();
  seenMilestones = unlockedMilestones(data);
  farmAlertKey = ''; hideFarmAlert(); atmosphere.resetWarnings();
  ensureActiveContract(data);
  farm.refreshAll(); fieldProps.refreshAll(); workEngine.reset(); cropTrail.reset(); refreshHandEquipment();
  cinematicOrbit = false; activeCamPreset = ''; syncPhotoControls();
  releasePointer(); keys.clear();
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  scrollTour = { elapsed: 0, beat: -1, snapshot, base: { ...data.stats }, target: null, finished: false };
  document.body.classList.add('tour-mode');
  $('tour-hud').hidden = false; $('tour-finale').hidden = true;
  stepScrollTour(0);
}

function stopScrollTour(announce = true) {
  const tour = scrollTour;
  if (!tour) return;
  scrollTour = null;
  keys.delete('KeyW'); forcedWork = false; releasePointer(); keys.clear();
  data = tour.snapshot.data;
  const fresh = createCells();
  cells.forEach((c, i) => { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, fresh[i], tour.snapshot.cells[i]); });
  resetLodgedTracking();
  seenMilestones = unlockedMilestones(data);
  farmAlertKey = ''; hideFarmAlert(); atmosphere.resetWarnings(); lastTimingFloatAt = -Infinity;
  ensureActiveContract(data);
  syncPentadStamps(); announcePentad(data.pentadStage || 0);
  farm.refreshAll(); fieldProps.refreshAll(); workEngine.reset(); cropTrail.reset(); refreshHandEquipment();
  setView(tour.snapshot.mode, false);
  player.pitch = tour.snapshot.pitch;
  player.position.copy(tour.snapshot.playerPos); player.yaw = tour.snapshot.playerYaw; farmerYaw = tour.snapshot.playerYaw;
  farmer.position.copy(player.position); farmer.rotation.set(0, farmerYaw, 0);
  orbit.target.copy(tour.snapshot.target); orbit.yaw = tour.snapshot.yaw; orbit.phi = tour.snapshot.phi; orbit.distance = tour.snapshot.distance;
  selectTool(tour.snapshot.tool);
  cameraSnap = true; saveDirty = false;
  document.body.classList.remove('tour-mode');
  $('tour-hud').hidden = true; $('tour-finale').hidden = true;
  updateHUD();
  if (announce) toast('已出卷 · 你的田野进度未改动', 'book', 3600);
}

function openSeasonFinale() {
  if (scrollTour || !playing) return;
  if (modalKind) closeModal();
  if (typeof closeNpcDialog === 'function') closeNpcDialog();
  stationDock.close();
  if (recordingMode) setRecordingMode(false, false);
  if (photoMode) togglePhoto();
  const t = data.farmTiming || {}, s = data.stats;
  $('finale-pentads').innerHTML = PENTAD_EVENTS.map(ev => {
    const got = (data.stamps || []).includes(ev.stamp);
    return `<li><b>${ev.title.slice(0, 2)}</b>${ev.title.slice(5)}<small>${got ? '已印' : '未印'} · ${ev.short}</small></li>`;
  }).join('');
  $('finale-stats').innerHTML = `<span>归仓 ${s.delivered} 份 · 挥镰 ${s.harvested} 格 · 插青 ${s.transplanted} 格</span><span>雨前抢收 ${t.rushDelivered || 0} 束 · 趁雨插秧 ${t.rainTransplanted || 0} 格 · 晴晒香谷 ${t.sunDriedBatches || 0} 批 · 拨晷 ${t.dialTurns || 0} 次</span>`;
  $('finale-loss').textContent = `淋雨倒伏 ${t.lodgedCells || 0} 格 · 约少收 ${t.lodgedGrainLost || 0} 份`;
  $('season-finale').hidden = false;
  document.body.classList.add('season-finale-open');
  releasePointer(); keys.clear();
  audio.play('card'); audio.playVoice?.('luyou2')?.catch?.(() => {});
}
function closeSeasonFinale() {
  $('season-finale').hidden = true;
  document.body.classList.remove('season-finale-open');
  saveDirty = true; saveGame();
}

function showTourFinale() {
  const tour = scrollTour;
  if (!tour || tour.finished) return;
  tour.finished = true;
  keys.delete('KeyW'); forcedWork = false; releasePointer(); keys.clear();
  const s = data.stats, b = tour.base;
  const delta = key => Math.max(0, (s[key] || 0) - (b[key] || 0));
  $('tour-stats').textContent = `入卷一遭 · 挥镰 ${delta('harvested')} 格 · 插青 ${delta('transplanted')} 格 · 归拢 ${delta('collected')} 束`;
  $('tour-hud').hidden = true; $('tour-finale').hidden = false;
}

function enterTourBeat(beat) {
  const tour = scrollTour;
  tour.target = null;
  if (beat.id === 'preface' || beat.id === 'night') {
    setView('orbit', false);
  } else if (beat.id === 'sunset') {
    const st = STATIONS.find(s => s.id === 'granary');
    player.position.copy(safeSpawnAround(st.x - 3.2, st.z + 1.4));
    farmer.position.copy(player.position);
    setView('orbit', false);
  } else if (beat.id === 'mantis') {
    setView('third', false); selectTool('harvest');
    player.position.copy(safeSpawnAround(WHEAT_START.x - 1.2, WHEAT_START.z + 4.2));
    player.yaw = .24; farmerYaw = .24; player.pitch = -.16;
    farmer.position.copy(player.position); farmer.rotation.set(0, farmerYaw, 0);
  } else if (beat.id === 'shrike') {
    const swept = sweepAllDrops(data, cells, 'third');
    if (swept.ok) { for (const idx of swept.changed) fieldProps.refreshCell(idx); audio.play('collect'); }
    setView('third', false); selectTool('seed');
    let best = null, bestD = Infinity;
    for (const c of cells) {
      if (c.kind !== 'rice' || c.state !== 'empty') continue;
      const d = Math.hypot(c.x - 21.5, c.z - 6.5);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (best) player.position.set(best.x, world.groundHeight(best.x, best.z), best.z);
    player.yaw = 0; farmerYaw = 0; player.pitch = -.2;
    farmer.position.copy(player.position); farmer.rotation.set(0, farmerYaw, 0);
  }
}

function driveTourBeat(beat, u, e, dt) {
  const tour = scrollTour;
  if (beat.id === 'preface') {
    orbit.target.set(10.8, 2.45, -15.6);
    orbit.yaw = THREE.MathUtils.lerp(.86, .62, e); orbit.phi = THREE.MathUtils.lerp(1.44, 1.36, e); orbit.distance = THREE.MathUtils.lerp(24.5, 19.5, e);
    cameraSnap = true;
  } else if (beat.id === 'mantis' || beat.id === 'rush' || beat.id === 'shrike') {
    const planting = beat.id === 'shrike';
    keys.add('KeyW'); forcedWork = true;
    if (!tour.target || Math.hypot(tour.target.x - player.position.x, tour.target.z - player.position.z) < 2.2) {
      const t = pickTourTarget(planting ? 'rice' : 'wheat', planting ? 'empty' : 'ripe', player.position, planting ? 3 : 6, planting ? 9 : 15);
      if (t) tour.target = { x: t.x, z: t.z };
    }
    if (tour.target) {
      const want = tourYaw(tour.target.x - player.position.x, tour.target.z - player.position.z);
      const diff = Math.atan2(Math.sin(want - player.yaw), Math.cos(want - player.yaw));
      player.yaw += diff * (1 - Math.exp(-dt * 3.2));
    }
    player.pitch = planting ? -.22 : -.16;
  } else if (beat.id === 'sunset') {
    const st = STATIONS.find(s => s.id === 'granary');
    orbit.target.set(st.x, .6, st.z);
    orbit.yaw = THREE.MathUtils.lerp(-.5, -.12, e); orbit.phi = THREE.MathUtils.lerp(.96, 1.06, e); orbit.distance = THREE.MathUtils.lerp(15, 21, e);
    cameraSnap = true;
  } else if (beat.id === 'night') {
    orbit.target.set(8.5, 1.6, -14.2);
    orbit.yaw = THREE.MathUtils.lerp(-.2, .3, e); orbit.phi = THREE.MathUtils.lerp(1.2, 1.1, e); orbit.distance = THREE.MathUtils.lerp(25, 20, e);
    cameraSnap = true;
  }
}

function stepScrollTour(dt) {
  const tour = scrollTour;
  if (!tour) return;
  tour.elapsed += dt;
  if (tour.elapsed >= TOUR_TOTAL) { showTourFinale(); return; }
  let acc = 0, idx = 0;
  for (let i = 0; i < TOUR_BEATS.length; i++) {
    if (tour.elapsed < acc + TOUR_BEATS[i].dur || i === TOUR_BEATS.length - 1) { idx = i; break; }
    acc += TOUR_BEATS[i].dur;
  }
  const beat = TOUR_BEATS[idx];
  const u = THREE.MathUtils.clamp((tour.elapsed - acc) / beat.dur, 0, 1);
  const e = u * u * (3 - 2 * u);
  if (idx !== tour.beat) {
    tour.beat = idx;
    keys.delete('KeyW'); forcedWork = false;
    if (typeof beat.time === 'number') data.time = beat.time;
    enterTourBeat(beat);
    const cap = $('tour-caption');
    $('tour-seal').textContent = beat.seal; $('tour-title').textContent = beat.title; $('tour-line').innerHTML = beat.line + (beat.line2 ? '<br>' + beat.line2 : '');
    cap.classList.remove('swap'); void cap.offsetWidth; cap.classList.add('swap');
    if (beat.voice) audio.playVoice?.(beat.voice)?.catch?.(() => {});
    cameraSnap = true;
  }
  driveTourBeat(beat, u, e, dt);
  const sec = Math.min(TOUR_TOTAL, Math.floor(tour.elapsed));
  $('tour-fill').style.width = (tour.elapsed / TOUR_TOTAL * 100).toFixed(1) + '%';
  $('tour-clock').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} / 3:00`;
}

function sampleTimelapse(u) {
  const x = ((u % 1) + 1) % 1;
  const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
  if (x < .15) return { visualTime: lerp(360, 420, x / .15), cloud: .22, rain: 0, shichen: '卯时 · 晓露晨光', desc: '天光破晓，南风初起' };
  if (x < .32) return { visualTime: lerp(0, 92, (x - .15) / .17), cloud: lerp(.22, .28, (x - .15) / .17), rain: 0, shichen: '巳午 · 晴耕南风', desc: '朗日金穗，宜收麦晒谷' };
  if (x < .44) {
    const k = (x - .32) / .12;
    return { visualTime: lerp(92, 120, k), cloud: lerp(.28, .90, k), rain: lerp(0, .12, k), shichen: '未时 · 云聚将雨', desc: '山雨欲来，龙口夺粮' };
  }
  if (x < .62) {
    const k = (x - .44) / .18;
    const arch = Math.sin(k * Math.PI);
    return { visualTime: lerp(120, 146, k), cloud: .94, rain: .12 + .80 * arch, shichen: '申时 · 时雨润禾', desc: '梅天落雨，四野皆插秧' };
  }
  if (x < .80) {
    const k = (x - .62) / .18;
    return { visualTime: lerp(146, 184, k), cloud: lerp(.45, .18, k), rain: 0, shichen: '酉时 · 雨霁晚照', desc: '霞染金浪，归仓趁暮' };
  }
  if (x < .94) return { visualTime: lerp(184, 280, (x - .80) / .14), cloud: .16, rain: 0, shichen: '亥时 · 繁星灯火', desc: '万籁虫鸣，荷汀灯暖' };
  return { visualTime: lerp(280, 360, (x - .94) / .06), cloud: .20, rain: 0, shichen: '子卯 · 破晓回环', desc: '岁时轮转，生生不息' };
}
function startTimelapse() {
  if (!playing || timelapse) return;
  if (modalKind) closeModal();
  if (typeof closeNpcDialog === 'function') closeNpcDialog();
  if (typeof stationDock !== 'undefined') stationDock.close();
  if (recordingMode) setRecordingMode(false, false);
  if (directorReel) stopDirectorReel(false);
  if (introFlight) finishIntroFlight();
  const fromPhoto = photoMode;
  const previous = {
    fromPhoto, mode, cockpit, driveCamMode, pitch: player.pitch,
    playerPos: player.position.clone(), playerYaw: player.yaw,
    target: orbit.target.clone(), yaw: orbit.yaw, phi: orbit.phi, distance: orbit.distance,
    cinematicOrbit, activeCamPreset,
  };
  if (fromPhoto) {
    photoMode = false;
    document.body.classList.remove('photo-mode');
    $('photo-panel').hidden = true;
  } else {
    setView('orbit', false);
    orbit.target.set(WHEAT_START.x + 6, .8, WHEAT_START.z - 2);
    orbit.yaw = .62; orbit.phi = 1.16; orbit.distance = 34;
    cameraSnap = true;
  }
  cinematicOrbit = true;
  timelapse = { t: 0, paused: false, clean: false, previous };
  hideFarmAlert();
  if ($('timing-window')) $('timing-window').hidden = true;
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  document.body.classList.add('timelapse-mode');
  document.body.classList.remove('tl-clean');
  $('timelapse-hud').hidden = false;
  if ($('tl-pause')) $('tl-pause').textContent = '暂停';
  if ($('photo-timelapse')) { $('photo-timelapse').classList.add('active'); $('photo-timelapse').setAttribute('aria-pressed', 'true'); }
  stepTimelapse(0);
  syncPhotoControls();
  releasePointer(); keys.clear();
}
function stopTimelapse() {
  const tl = timelapse;
  if (!tl) return;
  timelapse = null;
  document.body.classList.remove('timelapse-mode', 'tl-clean');
  $('timelapse-hud').hidden = true;
  if ($('photo-timelapse')) { $('photo-timelapse').classList.remove('active'); $('photo-timelapse').setAttribute('aria-pressed', 'false'); }
  const prev = tl.previous;
  if (prev && playing) {
    cinematicOrbit = prev.cinematicOrbit;
    activeCamPreset = prev.activeCamPreset;
    if (prev.fromPhoto) {
      photoMode = true;
      document.body.classList.add('photo-mode');
      $('photo-panel').hidden = false;
    } else {
      setView(prev.mode, false);
      driveCamMode = prev.driveCamMode || (prev.cockpit ? 'cockpit' : 'cinematic');
      cockpit = driveCamMode === 'cockpit';
      farmer.visible = mode === 'orbit' || mode === 'third' || (mode === 'drive' && !cockpit);
      player.pitch = prev.pitch;
      player.position.copy(prev.playerPos); player.yaw = prev.playerYaw;
      farmer.position.copy(player.position);
      orbit.target.copy(prev.target); orbit.yaw = prev.yaw; orbit.phi = prev.phi; orbit.distance = prev.distance;
    }
    cameraSnap = true;
  }
  syncPhotoControls();
  updateHUD();
  updateFarmAlert(sampleWeatherAt(data.time, data.rainUntil), true);
}
function stepTimelapse(dt) {
  if (!timelapse) return;
  if (!timelapse.paused) timelapse.t = (timelapse.t + dt) % TIMELAPSE_CYCLE;
  const s = sampleTimelapse(timelapse.t / TIMELAPSE_CYCLE);
  if ($('tl-shichen')) $('tl-shichen').textContent = s.shichen;
  if ($('tl-desc')) $('tl-desc').textContent = `${s.desc} · F1–F4 切机位 · O 环绕 · H 隐标`;
}
function togglePhoto() {
  if (!playing || modalKind) return;
  if (typeof closeNpcDialog === 'function') closeNpcDialog();
  if (typeof stationDock !== 'undefined') stationDock.close();
  if (recordingMode) setRecordingMode(false, false);
  if (introFlight) finishIntroFlight();
  if (!photoMode) {
    photoPrevious = { mode, cockpit, driveCamMode, pitch: player.pitch, playerPos: player.position.clone(), playerYaw: player.yaw, target: orbit.target.clone(), yaw: orbit.yaw, phi: orbit.phi, distance: orbit.distance };
    const point = mode === 'drive' && tractor ? tractor.position.clone() : (mode === 'walk' || mode === 'third') ? player.position.clone() : orbit.target.clone();
    setView('orbit', false); orbit.target.copy(point); orbit.distance = photoPrevious.mode === 'orbit' ? photoPrevious.distance : 30;
    photoMode = true; photoLight = 'current'; cinematicOrbit = false; activeCamPreset = '';
    hideFarmAlert();
    document.body.classList.add('photo-mode'); $('photo-panel').hidden = false;
  } else {
    photoMode = false; cinematicOrbit = false; activeCamPreset = ''; document.body.classList.remove('photo-mode'); $('photo-panel').hidden = true;
    if (photoPrevious) {
      setView(photoPrevious.mode, false);
      driveCamMode = photoPrevious.driveCamMode || (photoPrevious.cockpit ? 'cockpit' : 'cinematic');
      cockpit = driveCamMode === 'cockpit';
      farmer.visible = mode === 'orbit' || mode === 'third' || (mode === 'drive' && !cockpit);
      player.pitch = photoPrevious.pitch;
      player.position.copy(photoPrevious.playerPos); player.yaw = photoPrevious.playerYaw;
      farmer.position.copy(player.position); orbit.target.copy(photoPrevious.target);
      orbit.yaw = photoPrevious.yaw; orbit.phi = photoPrevious.phi; orbit.distance = photoPrevious.distance;
    }
    cameraSnap = true;
    updateFarmAlert(sampleWeatherAt(data.time, data.rainUntil), true);
  }
  document.querySelectorAll('[data-light]').forEach(b => {
    const active = b.dataset.light === photoLight;
    b.classList.toggle('active', active); b.setAttribute('aria-pressed', active);
  });
  syncPhotoControls();
  releasePointer(); keys.clear();
}

function setRecordingMode(enabled, announce = true) {
  if (!playing) return;
  if (introFlight) finishIntroFlight();
  if (enabled && typeof timelapse !== 'undefined' && timelapse) stopTimelapse();
  if (enabled && typeof closeNpcDialog === 'function') closeNpcDialog();
  if (enabled && typeof stationDock !== 'undefined') stationDock.close();
  if (enabled && modalKind) closeModal();
  if (enabled && photoMode) togglePhoto();
  recordingMode = enabled;
  document.body.classList.toggle('recording-mode', enabled);
  releasePointer(); keys.clear();
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  $('floating-labels').replaceChildren();
  $('solar-dial').title = enabled ? '点击退出净屏录影 · F9 / Alt+H / Esc' : '点击翻阅《岁时风物帖》';
  $('solar-dial').setAttribute('aria-label', enabled ? '节气流转盘，点击退出净屏录影' : '节气流转盘，翻阅岁时风物帖');
  if (enabled) updateFarmAlert(sampleWeatherAt(data.time, data.rainUntil), true);
  else if (announce) toast('已恢复农事界面', 'leaf', 2000);
}

function savePhoto() {
  if (!photoMode) return;
  const button = $('photo-save'); button.disabled = true;
  const dotVisible = centerDot.visible; centerDot.visible = false;
  grade.render(scene, camera, elapsed, light.fhSun.value);
  canvas.toBlob(blob => {
    button.disabled = false;
    if (blob) {
      downloadBlob(blob, `Mangzhong-shot-${new Date().toISOString().replace(/[:.]/g, '-')}.png`);
      button.innerHTML = icon('check') + '已保存';
      setTimeout(() => button.innerHTML = '保存 PNG', 2000);
    }
  }, 'image/png');
  centerDot.visible = dotVisible;
}

function openModal(kind, html) {
  if (introFlight) finishIntroFlight();
  if (typeof closeNpcDialog === 'function') closeNpcDialog();
  if (typeof stationDock !== 'undefined') stationDock.close();
  if (recordingMode) setRecordingMode(false, false);
  pointerDown = false; keys.clear(); forcedWork = false; orbitDrag = false;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  if (!modalKind) lastFocus = document.activeElement;
  modalKind = kind; $('modal').dataset.kind = kind; modalNeedsFrame = true;
  $('game').inert = true; $('modal-body').innerHTML = html; $('modal-backdrop').hidden = false;
  $('modal').scrollTop = 0; $('modal-body').scrollTop = 0;
  icons($('modal')); $('modal-close').focus({ preventScroll: true });
}
function closeModal() {
  modalKind = ''; $('modal-backdrop').hidden = true; $('game').inert = false;
  keys.clear(); lastFocus?.focus?.(); saveGame();
}



function openAlbum(selectedId) {
  let selected = SKILLS.find(k => k.id === selectedId) || SKILLS.find(k => skillStatus(data, k.id) === 'available') || SKILLS[0];
  const captions = { available: '可盖印领悟', learned: '已入风物帖', prerequisite: '待承前章', achievement: '待田间偶遇', 'no-points': '尚缺风物点' };
  openModal('skills', `<header class="tablet-header"><div><small>二十四节气 · 顺时应物</small><h2 id="modal-title">岁时风物帖</h2></div><span class="skill-points">风物点 <b id="skill-point-total">${skillPoints(data)}</b></span></header>
  ${carvedTree(data, icon, { cells, weather })}`);
  bindFengwuBook($('modal-body'));
  if (selectedId) $('book-skills').open = true;
  function refreshDetail(focus = false) {
    const status = skillStatus(data, selected.id), fw = FENGWU_ENTRIES[selected.id], detail = $('skill-detail');
    $('modal-body').querySelectorAll('[data-skill]').forEach(el => el.setAttribute('aria-pressed', el.dataset.skill === selected.id));
    const btnLabel = selected.cost
      ? (status === 'learned' ? '已购习秘技' : status === 'available' ? `购习秘技（${selected.cost.grain}粮+${selected.cost.coins}通宝）` : `需 ${selected.cost.grain}粮+${selected.cost.coins}通宝`)
      : (status === 'available' ? '盖下风物印' : captions[status]);
    detail.innerHTML = `<div><h3>${fw ? `${fw.scene} · ${fw.method}` : selected.title}</h3><p>${selected.description}</p><small>${selected.cost ? '购习条件' : '偶遇契机'}：${selected.condition}</small></div><button type="button" id="learn-skill" ${status === 'available' ? '' : 'disabled'}>${btnLabel}</button>`;
    $('learn-skill').onclick = () => {
      if (!spendSkill(data, selected.id)) return;
      audio.play('card'); updateHUD(); saveGame();
      const activeId = selected.id, originalFocus = lastFocus;
      openAlbum(activeId); lastFocus = originalFocus;
      $('modal-body').querySelector(`[data-skill="${activeId}"]`)?.focus();
    };
    if (focus) $('learn-skill').focus();
  }
  $('modal-body').querySelectorAll('[data-skill]').forEach(el => el.onclick = () => {
    selected = SKILLS.find(k => k.id === el.dataset.skill); refreshDetail();
    $('skill-detail').scrollIntoView({ block: 'nearest', behavior: 'auto' });
  });
  refreshDetail();
}

function openHelp() {
  openModal('help', `<div class="section-label"><span>二十四节气 · 田野指引</span><span>按键与农时</span></div>
    <h2 id="modal-title">芒种农耕指南</h2>
    <p class="modal-subtitle">观候知时，收种有序。先收一把麦，再跟随天时往前走。</p>
    <div class="help-section"><h3>先记住这三步</h3><p><kbd>WASD</kbd> 走到田边，按住 <kbd>E</kbd> 或左键劳作；按住右键拖动可环视。</p><p><kbd>1</kbd> 收熟麦　<kbd>2</kbd> 播麦 / 插秧　<kbd>3</kbd> 甘露润苗</p><p>麦束自动收进背篓，走近粮仓自动交割；点右侧农事签可引路。触屏用方向键移动、滑动环视，按住「劳作」。</p></div>
    <details class="help-section help-disclosure"><summary>看天做事 · 顺时奖励</summary><p><b>云聚将雨：</b>在同一雨前窗口内新割熟麦并归仓，归仓通宝增加 ${FARM_TIMING_SPEC.rushBonusPercent}%。零散奖励会累计，旧存货与稻谷不计入抢收。</p><p><b>细雨润禾：</b>雨中插下水田青秧，本轮生长速度提高 ${Math.round((FARM_TIMING_SPEC.rainRiceGrowthMultiplier - 1) * 100)}%；旱地播麦不享此奖励。田间未收起的落穗仍可能受潮。</p><p><b>麦熟怕淋：</b>起雨那一刻还在田里的熟麦，约三四成会成片倒伏——产量只剩四成，也不再有抢收加成，雨停也不会自己站起来。时辰只能在书案日晷上拨过：观候看清今日云雨，候时拨到云聚、雨落或雨霁。</p><p>以上数值为游戏平衡设定。按 <kbd>B</kbd> 翻阅候应、诗谚与农俗出处。</p></details>
    <details class="help-section help-disclosure"><summary>更多农具与去处</summary><p><kbd>U</kbd> 院内分工坊 / 田间查田簿　<kbd>K</kbd> 风物手账（晒制、煮梅与商队需亲赴现场按 <kbd>R</kbd>）　<kbd>B</kbd> 岁时风物帖</p><p><kbd>Q</kbd> 唤阿禾拾穗　<kbd>F</kbd> 一键收穗（需购习）　<kbd>T</kbd> 拨晷知时（走近大院书案日晷）</p><p>靠近老陈或江湖访客按 <kbd>R</kbd> 开启底部叙话与当面赠礼；归仓 9 粮后在车棚按 <kbd>G</kbd> 驾驶小满号。点舆图可引路，按 <kbd>Home</kbd> 回到麦海。</p></details>
    <details class="help-section help-disclosure"><summary>镜头与录影</summary><p><kbd>V</kbd> 切换越肩 / 近景 / 俯瞰，<kbd>Shift</kbd> 奔跑，<kbd>X</kbd> 揖礼，<kbd>Z</kbd> 致意。</p><p>驾驶小满号时按 <kbd>L</kbd> 脱挂/挂接拖斗进入单车巡航，按 <kbd>C</kbd> 切换低机位斜侧追拍 / 高机位俯视 / 座舱视角，按住右键拖动可自由环视，滚轮调距。</p><p><kbd>P</kbd> 观景拍照，暂停农时；<kbd>F9</kbd> 或 <kbd>Alt+H</kbd> 净屏录影，保留节气盘与农时急令，劳作与天气继续运行。</p><p><kbd>O</kbd> 缓行环绕运镜，<kbd>F1</kbd>–<kbd>F4</kbd> 一键切换四大机位（大院 / 麦海 / 溪田 / 茶寮）。</p><p>观景中按 <kbd>T</kbd> 或点「昼夜延时」开启 24 秒昼夜晴雨延时循环，延时中按 <kbd>H</kbd> 隐去浮标供纯净录屏。</p><p>净屏时再按同一快捷键、<kbd>Esc</kbd> 或点左上节气盘即可返回。入场序笺可按 <kbd>Space</kbd> / <kbd>Esc</kbd> 跳过。</p></details>
    <button class="primary-button" id="help-done">明白，走进田野</button>`);
  $('help-done').onclick = closeModal;
}

function openSettings() {
  const assets = ASSET_DEFINITIONS.filter(a => a.source === 'polyfork').map(a => a.id);
  const providers = [...new Set(ASSET_DEFINITIONS.map(a => a.source))];
  const providerLinks = [
    providers.includes('polyfork') ? '<a href="https://polyfork.dev" target="_blank" rel="noopener noreferrer">Polyfork / Lucas Martinic</a>' : '',
    providers.includes('simready') ? '<a href="https://huggingface.co/datasets/nvidia/simready-assets" target="_blank" rel="noopener noreferrer">NVIDIA SimReady</a>（CodePawl GLB）' : '',
  ].filter(Boolean).join(' 与 ');
  let hasResetBackup = false, hasCorrupt = false;
  try { hasResetBackup = Boolean(localStorage.getItem(RESET_BACKUP_KEY)); hasCorrupt = Boolean(localStorage.getItem(CORRUPT_KEY)); } catch {}
  const sensVal = Math.round((data.lookSensitivity || 1) * 100);
  openModal('settings', `<div class="section-label"><span>系统与存档</span><span>v${RELEASE}</span></div>
  <h2 id="modal-title">系统设置</h2><div class="settings-list">
    <div class="setting-group-label">影音与手感</div>
    <div class="setting-row"><span>游戏声音</span><button class="setting-toggle" id="setting-sound">${data.muted ? '已关闭' : '已开启'}</button></div>
    <div class="setting-row"><label for="setting-volume">音量</label><div class="volume-control"><input id="setting-volume" type="range" min="0" max="100" value="${Math.round(data.volume * 100)}"><output id="volume-value">${Math.round(data.volume * 100)}%</output></div></div>
    <div class="setting-row"><label for="setting-sens">镜头灵敏度</label><div class="volume-control"><input id="setting-sens" type="range" min="40" max="220" value="${sensVal}"><output id="sens-value">${sensVal}%</output></div></div>
    <div class="setting-row"><span>减弱镜头震动<small>同时跳过入场推镜</small></span><button class="setting-toggle" id="setting-reduce-shake">${data.reduceShake ? '已开启' : '已关闭'}</button></div>
    <div class="setting-group-label">画面与界面</div>
    <div class="setting-row"><span>界面缩放<small>桌面端 HUD 大小（紧凑 / 标准 / 舒展）</small></span><button class="setting-toggle" id="setting-ui-scale">${uiScaleLabel()}</button></div>
    <div class="setting-row"><span>界面留白<small>只留节气盘、当前候应与农具，其余随悬停或按住 Tab 展卷</small></span><button class="setting-toggle" id="setting-hud-mode">${hudModeLabel()}</button></div>
    <div class="setting-row"><span>画面精细度<small>自适应按帧率调节，精致启用全效光影</small></span><button class="setting-toggle" id="setting-quality">${qualityLabel()}</button></div>
    <div class="setting-row"><span>全屏</span><button class="setting-toggle" id="setting-fullscreen">${document.fullscreenElement ? '退出全屏' : '进入全屏'}</button></div>
    ${playing ? '<div class="setting-row"><span>净屏录影<small>农时照常流转 · F9 / Alt+H 切换</small></span><button class="setting-toggle" id="setting-recording">进入净屏</button></div>' : ''}
    <div class="setting-group-label">存档与重置</div>
    <div class="setting-row"><span>录影演示满景档<small>一键载入满阶农具、三架司农飞鸢、满级院景与晚照田野（自动备份当前进度）</small></span><button class="setting-toggle" id="setting-showcase">载入满景档</button></div>
    <div class="setting-row"><span>昼夜晴雨延时演示<small>24 秒无缝循环晓露、晴耕、云聚、时雨、晚照与星夜（不改动存档）</small></span><button class="setting-toggle" id="setting-timelapse">开始延时</button></div>
    <div class="setting-row"><span>自动导拍 30 秒实录<small>建议先载入满景档，自动按 5 镜分镜运镜并导出纯净 3D 视频</small></span><button class="setting-toggle" id="setting-director-reel">开始导拍 30s</button></div>
    <div class="setting-row"><span>备份进度</span><button class="setting-toggle" id="setting-export">导出存档</button></div>
    <div class="setting-row"><span>恢复进度</span><button class="setting-toggle" id="setting-import">导入存档</button></div>
    ${hasResetBackup ? '<div class="setting-row"><span>误操作撤回<small>还原最近一次清空重开前的旧档</small></span><button class="setting-toggle" id="setting-restore-reset">恢复重开前备份</button></div>' : ''}
    ${hasCorrupt ? '<div class="setting-row"><span>受损存档隔离<small>已保留加载失败时的原始存档内容</small></span><button class="setting-toggle" id="setting-export-corrupt">下载受损原档</button></div>' : ''}
    <div class="setting-row"><span>清空重开<small>清空全部进度回到第 1 日（操作前自动备份）</small></span><button class="setting-toggle" id="setting-reset">清空重开</button></div>
    <div class="setting-row" id="reset-confirm-row" hidden><span>确认清空全部进度？</span><div class="ws-actions"><button class="setting-toggle" id="setting-reset-export">先导出再决定</button><button class="setting-toggle" id="setting-reset-confirm">确认清空重开</button><button class="setting-toggle" id="setting-reset-cancel">取消</button></div></div>
  </div><button class="primary-button" id="settings-done">回到田野</button>
  <div class="credits">《芒种：金穗青秧》 v${RELEASE}<details><summary>3D 资产署名与许可</summary>以 Three.js 构筑。${providerLinks ? `当前场景模型来自 ${providerLinks}，遵循 CC BY 4.0 许可。` : ''}<p>包含模型：${assets.join(', ')}。</p></details></div>`);
  $('setting-sound').onclick = () => { toggleSound(); $('setting-sound').textContent = data.muted ? '已关闭' : '已开启'; };
  $('setting-volume').oninput = e => { data.volume = Number(e.target.value) / 100; audio.setVolume(data.volume); $('volume-value').textContent = e.target.value + '%'; saveDirty = true; };
  $('setting-volume').onchange = () => saveGame(true);
  $('setting-sens').oninput = e => { data.lookSensitivity = Number(e.target.value) / 100; $('sens-value').textContent = e.target.value + '%'; saveDirty = true; };
  $('setting-sens').onchange = () => saveGame(true);
  $('setting-reduce-shake').onclick = () => { data.reduceShake = !data.reduceShake; $('setting-reduce-shake').textContent = data.reduceShake ? '已开启' : '已关闭'; saveDirty = true; saveGame(true); };
  $('setting-ui-scale').onclick = () => { const next = uiScale === 'normal' ? 'large' : uiScale === 'large' ? 'compact' : 'normal'; applyUiScale(next); $('setting-ui-scale').textContent = uiScaleLabel(); };
  $('setting-hud-mode').onclick = () => { hudMinimal = !hudMinimal; applyHudMode(); try { localStorage.setItem(HUD_MODE_KEY, hudMinimal ? 'minimal' : 'full'); } catch {} $('setting-hud-mode').textContent = hudModeLabel(); };
  $('setting-quality').onclick = () => { data.quality = data.quality === 'auto' ? 'high' : data.quality === 'high' ? 'low' : 'auto'; applyQuality(); $('setting-quality').textContent = qualityLabel(); saveDirty = true; saveGame(true); };
  $('setting-fullscreen').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); $('setting-fullscreen').textContent = document.fullscreenElement ? '退出全屏' : '进入全屏'; } catch {} };
  if ($('setting-recording')) $('setting-recording').onclick = () => setRecordingMode(true);
  if ($('setting-showcase')) $('setting-showcase').onclick = loadShowcaseDemoSave;
  if ($('setting-timelapse')) $('setting-timelapse').onclick = startTimelapse;
  if ($('setting-director-reel')) $('setting-director-reel').onclick = () => startDirectorReel(true);
  $('setting-export').onclick = exportSave;
  $('setting-import').onclick = () => $('save-file').click();
  if ($('setting-restore-reset')) $('setting-restore-reset').onclick = async () => {
    try {
      const raw = localStorage.getItem(RESET_BACKUP_KEY);
      if (raw) await importSave(new Blob([raw], { type: 'application/json' }));
    } catch {}
  };
  if ($('setting-export-corrupt')) $('setting-export-corrupt').onclick = () => {
    try {
      const raw = localStorage.getItem(CORRUPT_KEY) || '';
      downloadBlob(new Blob([raw], { type: 'text/plain;charset=utf-8' }), `Mangzhong-corrupt-${new Date().toISOString().slice(0, 10)}.txt`);
    } catch {}
  };
  $('setting-reset').onclick = () => { $('reset-confirm-row').hidden = false; };
  $('setting-reset-cancel').onclick = () => { $('reset-confirm-row').hidden = true; };
  $('setting-reset-export').onclick = exportSave;
  $('setting-reset-confirm').onclick = () => {
    resetting = true;
    try {
      const prev = localStorage.getItem(STORAGE_KEY) || JSON.stringify(snapshot());
      localStorage.setItem(RESET_BACKUP_KEY, prev);
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    location.reload();
  };
  $('settings-done').onclick = closeModal;
}

function selectTool(next) {
  tool = next;
  workFeedback = { progress: 0, label: '', active: 0 };
  document.querySelectorAll('[data-tool]').forEach(button => {
    const active = button.dataset.tool === tool;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active);
  });
  refreshHandEquipment();
}

function attachFarmerToSeat() {
  if (!tractor) return;
  if (tractorSeatAnchor.parent !== tractor) tractor.add(tractorSeatAnchor);
  const invS = 1 / (tractor.scale.x || 1.35);
  tractorSeatAnchor.scale.setScalar(invS);
  tractorSeatAnchor.position.set(0, .46 * invS, .66 * invS);
  tractorSeatAnchor.rotation.set(0, 0, 0);
  if (farmer.parent !== tractorSeatAnchor) tractorSeatAnchor.add(farmer);
  farmer.position.set(0, 0, 0);
  farmer.quaternion.set(0, 0, 0, 1);
  farmer.rotation.set(0, 0, 0);
  if (bambooBackpack) bambooBackpack.root.visible = false;
}
function detachFarmerFromSeat() {
  if (farmer.parent !== scene) scene.add(farmer);
  farmer.scale.setScalar(1);
  farmer.quaternion.set(0, 0, 0, 1);
  farmer.rotation.set(0, farmerYaw, 0);
  if (bambooBackpack) { bambooBackpack.root.visible = true; bambooBackpack.root.scale.setScalar(bambooBackpack.baseScale || 1); }
}

function setView(next, announce = true) {
  if (!playing) return;
  if (next === 'drive' && !data.tractorUnlocked) { toast('先归仓 9 份谷物，即可借用小满号农车！', 'tractor'); return; }
  if (next === 'drive' && !tractor) return;
  if (next === 'drive' && typeof closeNpcDialog === 'function') closeNpcDialog();
  if (next === 'drive' && typeof stationDock !== 'undefined') stationDock.close();
  const gardenLanding = mode === 'orbit' && !$('garden-viewbar').hidden ? GARDEN_CATALOG[$('garden-viewbar').dataset.gardenId]?.viewPosition : null;
  $('garden-viewbar').hidden = true;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  keys.clear(); pointerDown = false; forcedWork = false; orbitDrag = false; driveLookDrag = false; facilityHeld = false; stationHold = 0; pettingTimer = 0; interactTimer = 0; interactKind = '';
  if (mode === 'drive' && next !== 'drive' && tractor) {
    const exit = tractor.position.clone().add(new THREE.Vector3(2.1, 0, 0).applyAxisAngle(tmpUnitY, tractor.rotation.y));
    player.position.copy(safeSpawnAround(exit.x, exit.z)); player.yaw = tractor.rotation.y;
    farmerYaw = player.yaw; farmerTurnLean = 0;
    detachFarmerFromSeat();
    farmer.position.copy(player.position);
    audio.play('engineStop');
  } else if (mode !== 'drive' && next === 'drive') {
    driveCamYaw = tractor.rotation.y; driveCamLateral = 0; driveOrbitYaw = 0; driveOrbitPitch = 0; driveOrbitIdle = 0; driveLookDrag = false;
    cockpit = driveCamMode === 'cockpit';
    audio.play('engineStart');
  } else if (mode === 'orbit' && (next === 'walk' || next === 'third')) {
    const landing = gardenLanding || orbit.target;
    player.position.copy(safeSpawnAround(landing.x, landing.z));
    farmerYaw = player.yaw; farmerTurnLean = 0;
    farmer.position.copy(player.position);
    farmer.rotation.set(0, farmerYaw, 0);
  }
  if (next !== 'orbit') { cinematicOrbit = false; activeCamPreset = ''; syncPhotoControls(); }
  mode = next;
  camera.fov = mode === 'walk' ? 63 : mode === 'third' ? 54 : mode === 'drive' ? (driveCamMode === 'cockpit' ? 62 : driveCamMode === 'overhead' ? 46 : 56) : 45;
  camera.updateProjectionMatrix(); cameraSnap = true; tractorSpeed = 0; tractorThrottle = 0; tractorSteer = 0;
  document.body.classList.remove('view-orbit', 'view-walk', 'view-third', 'view-drive');
  document.body.classList.add('view-' + mode);
  $('crosshair').hidden = mode !== 'walk';
  $('vehicle-hud').hidden = true;
  fpRig.visible = mode === 'walk' && pettingTimer <= 0 && interactTimer <= 0;
  tpToolSocket.visible = mode !== 'drive' && pettingTimer <= 0 && interactTimer <= 0;
  farmer.visible = mode === 'orbit' || mode === 'third' || (mode === 'drive' && !cockpit);
  if (mode === 'drive' && tractor) syncTractorSeat();
  if (mode === 'third' && announce) toast('越肩第三人称 · 左键/E 长按收割，V 切视角', 'walk', 3600);
  if (mode === 'walk' && announce) toast('第一人称近景 · 左键/E 长按劳作，V 切俯瞰', 'walk', 3600);
  if (mode === 'orbit' && announce) toast('远景俯瞰 · V 切回越肩伴行', 'compass', 3200);
  if (mode === 'drive' && announce) toast('WASD 驾驶「小满号」机关木牛车，L 脱挂拖斗单车巡航，C 切斜侧追拍·俯视·驭位，右键环视 / 滚轮调距', 'tractor', 4600);
  if (mode === 'orbit') { orbit.target.copy(player.position); orbit.target.y = 0; orbit.distance = 52; }
  updateHUD();
}

function vehicleHit(point = targetPoint()) {
  if (!tractor || !point) return false;
  if (mode === 'walk' || mode === 'third') return Math.hypot(player.position.x - tractor.position.x, player.position.z - tractor.position.z) < 4;
  if (mode !== 'orbit') return false;
  vehicleBox.setFromObject(tractor).expandByScalar(.22);
  return raycaster.ray.intersectsBox(vehicleBox) || Math.hypot(point.x - tractor.position.x, point.z - tractor.position.z) < 1.5;
}
function interactVehicle() {
  if (!playing || modalKind || photoMode || !tractor) return;
  if (mode === 'drive') {
    if (Math.abs(tractorSpeed) > .6) { tractorSpeed = 0; tractorThrottle = 0; toast('小满号已停稳 · 再按 G 下车。', 'tractor', 2200); return; }
    const from = boardedFrom; setView(from, false); if (from === 'orbit') orbit.distance = 29;
    toast('已下车。', 'tractor', 2200); return;
  }
  if ((mode === 'walk' || mode === 'third') && Math.hypot(player.position.x - tractor.position.x, player.position.z - tractor.position.z) >= 4) { toast('走近小满号再上车。', 'tractor'); return; }
  if (mode === 'orbit' && !vehicleNearScreen()) return;
  if (!data.tractorUnlocked) { toast('先把 9 份谷物送入交割仓，就能开小满号！', 'tractor'); return; }
  boardedFrom = mode; boardingTime = .78; setView('drive', true); waypoint = null;
}
function vehicleNearScreen() {
  worldLabel.copy(tractor.position); worldLabel.y += 2.65; worldLabel.project(camera);
  return Math.abs(worldLabel.x) < .94 && Math.abs(worldLabel.y) < .88 && worldLabel.z < 1 && camera.position.distanceTo(tractor.position) < 55;
}
function updateVehiclePrompt() {
  const el = $('vehicle-action');
  if (!playing || modalKind || photoMode || !tractor) { el.hidden = true; return; }
  if (mode === 'drive') {
    el.hidden = false; el.classList.add('dismount');
    el.querySelector('b').textContent = Math.abs(tractorSpeed) > .6 ? `停车 · ${Math.round(Math.abs(tractorSpeed) * 3.6)} km/h` : '下车 · 小满号';
    return;
  }
  const visible = vehiclePointerActive || vehicleNearScreen() && (waypoint?.id === 'tractor' || el.matches(':hover') || vehicleHit());
  el.hidden = !visible; el.classList.remove('dismount'); if (!visible) return;
  if (!vehiclePointerActive) {
    el.style.left = THREE.MathUtils.clamp((worldLabel.x * .5 + .5) * innerWidth, 97, innerWidth - 97) + 'px';
    el.style.top = THREE.MathUtils.clamp((-worldLabel.y * .5 + .5) * innerHeight, 104, innerHeight - 123) + 'px';
  }
  el.querySelector('b').textContent = data.tractorUnlocked ? '小满号 · 上车' : '小满号 · 归仓 9 粮解锁';
}

function toggleSound() { data.muted = !data.muted; audio.setMuted(data.muted); if (!data.muted) audio.start(); saveGame(); }
function openDialBox() {
  if (!playing || modalKind || photoMode || scrollTour) return;
  const st = STATIONS.find(s => s.id === 'contract-board');
  const p = actorPosition();
  if (mode !== 'drive' && Math.hypot(p.x - st.x, p.z - st.z) < st.radius + 1.5) {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    keys.clear(); pointerDown = false; forcedWork = false; facilityHeld = false;
    stationDock.open(st, 'dial');
    return;
  }
  navigateTo(st);
  toast('日晷在大院「楠木岁时书案」上 · 走近按 R 拨晷知时', 'compass', 3400);
}

function triggerGrandGather() {
  if (!data.upgrades.includes('grandGather')) {
    toast(`在工坊或风物帖购习【万穗归仓】（${GRAND_GATHER_SPEC.grain}粮 + ${GRAND_GATHER_SPEC.coins}通宝）后，即可一键收尽全田落穗！`, 'wheat', 4200);
    openWorkshop('equipment');
    return;
  }
  const res = sweepAllDrops(data, cells, mode);
  if (!res.ok) {
    toast(res.reason, 'wheat', 3200);
    return;
  }
  const dest = pickupDestination();
  showRushReward(res, actorPosition());
  const sampleStep = Math.max(1, Math.floor(res.changed.length / 18));
  for (let i = 0; i < res.changed.length; i++) {
    const idx = res.changed[i];
    fieldProps.refreshCell(idx);
    if (i % sampleStep === 0) fieldProps.pickup(cells[idx], 'grain', 3, dest);
  }
  audio.play('collect');
  playInteractAnim('celebrate', 1.4);
  if (res.coinsEarned > 0) audio.play('coin');
  const extra = res.depotGrain > 0 ? `（满篓直入粮仓 +${res.depotGrain} 粮 · 通宝 +${res.coinsEarned}${res.compostMade ? ` · 发酵 +${res.compostMade} 肥` : ''}）` : '';
  toast(`万穗归仓 · 一键收尽全田 ${res.totalGrain} 份金穗与 ${res.totalStraw} 份麦秸！${extra}`, 'wheat', 4500);
  checkProgress();
  updateHUD();
  saveDirty = true;
  saveGame();
}

function faceField() {
  player.position.copy(safeSpawnAround(SPAWN.x - .4, SPAWN.z + .6));
  player.yaw = Math.atan2(player.position.x - WHEAT_START.x, player.position.z - WHEAT_START.z);
  player.pitch = -.14;
  farmerYaw = player.yaw;
  farmerTurnLean = 0;
  farmer.position.copy(player.position);
  farmer.rotation.set(0, farmerYaw, 0);
  cameraSnap = true;
}
function enterField() { setView('third', false); faceField(); waypoint = null; }
function finishIntroFlight() {
  introFlight = null;
  document.body.classList.remove('intro-transition');
  $('seasonal-preface').hidden = true;
  camera.fov = mode === 'third' ? 54 : mode === 'walk' ? 63 : 45;
  camera.updateProjectionMatrix(); cameraSnap = true;
}
function start() {
  if (!ready || playing) return;
  const animateEntry = !matchMedia('(prefers-reduced-motion: reduce)').matches && !data.reduceShake;
  const fromPosition = camera.position.clone(), fromTarget = lookTarget.clone(), fromFov = camera.fov;
  document.activeElement?.blur?.(); playing = true; data.started = true;
  document.body.classList.add('playing'); enterField(); audio.start();
  if (animateEntry) {
    introFlight = { startedAt: performance.now(), fromPosition, fromTarget, fromFov };
    $('seasonal-preface').hidden = false;
    document.body.classList.add('intro-transition');
  }
  farmAlertKey = '';
  audio.setMuted(data.muted); audio.setVolume(data.volume);
  cameraSnap = true; updateHUD(); saveDirty = true; saveGame();
  resetLodgedTracking();
  if (!tourStarting) { syncPentadStamps(); announcePentad(data.pentadStage || 0); }
  if (recoveredFromBackup) {
    recoveredFromBackup = false;
    setTimeout(() => toast('检测到主存档受损，已自动从最近有效备份恢复！', 'book', 5200), 1200);
  } else if (saveLoadIssue) {
    saveLoadIssue = false;
    setTimeout(() => toast('旧存档受损且已原样隔离，可在设置中下载受损原档或导入备份。', 'book', 5400), 1400);
  }
}
function returnHome() {
  if (typeof closeNpcDialog === 'function') closeNpcDialog();
  if (typeof stationDock !== 'undefined') stationDock.close();
  closeModal();
  if (!playing) return;
  if (typeof timelapse !== 'undefined' && timelapse) stopTimelapse();
  if (directorReel) stopDirectorReel(false);
  if (recordingMode) setRecordingMode(false, false);
  if (photoMode) togglePhoto();
  cinematicOrbit = false; activeCamPreset = ''; syncPhotoControls();
  finishIntroFlight(); hideFarmAlert(); farmAlertKey = '';
  playing = false; pointerDown = false; keys.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  document.body.classList.remove('playing'); saveGame();
  $('start-label').textContent = '继续芒种';
  mode = 'orbit'; farmer.visible = true; camera.fov = 45; camera.updateProjectionMatrix();
  fpRig.visible = false; $('crosshair').hidden = true; $('vehicle-hud').hidden = true;
  titleCamera(); cameraSnap = true;
}

$('start-btn').disabled = true;
if (data.started) $('start-label').textContent = '继续芒种';
$('start-btn').onclick = start;
$('intro-tour').onclick = startScrollTour;
$('tour-exit').onclick = () => stopScrollTour();
$('tour-leave').onclick = () => stopScrollTour();
$('finale-close').onclick = closeSeasonFinale;
$('tour-replay').onclick = () => { stopScrollTour(false); startScrollTour(); };
$('settings-btn').onclick = openSettings;
$('intro-help').onclick = openHelp;
$('album-btn').onclick = () => openAlbum();
if ($('solar-dial')) $('solar-dial').onclick = () => recordingMode ? setRecordingMode(false) : openAlbum();
$('workshop-btn').onclick = () => openWorkshop();
if ($('craft-btn')) $('craft-btn').onclick = () => openCraftModal(craftModals.getCraftTab() || 'drying', { scope: 'ledger' });
$('garden-view-near').onclick = () => setView('third', false);
$('garden-view-workshop').onclick = () => openWorkshop('estate');
$('resource-chip').onclick = () => openWorkshop('overview');
if ($('hud-craft-pill')) $('hud-craft-pill').onclick = () => openCraftModal(activeCraftTabHint, { scope: 'ledger' });
$('dial-btn').onclick = openDialBox;
if ($('gather-btn')) $('gather-btn').onclick = triggerGrandGather;
$('whistle-btn').onclick = () => {
  wildlife.callDog(player.position);
  playInteractAnim('wave', 1.35);
  toast('吹哨唤来阿禾 · 90 秒内伴行助拾金穗！', 'wind', 3200);
};
let ordersUserToggled = false;
function fitOrdersToViewport() {
  if (ordersUserToggled) return;
  $('orders').classList.add('focused');
  $('orders').classList.remove('collapsed');
  $('orders-toggle').textContent = '展开';
  $('orders-toggle').setAttribute('aria-expanded', 'false');
}
$('orders-toggle').onclick = () => {
  ordersUserToggled = true;
  const box = $('orders');
  box.classList.remove('collapsed');
  const focused = box.classList.toggle('focused');
  $('orders-toggle').textContent = focused ? '展开' : '收起';
  $('orders-toggle').setAttribute('aria-expanded', String(!focused));
  $('orders-toggle').setAttribute('aria-label', focused ? '展开全部农事' : '只看当前目标');
  $('orders-toggle').title = focused ? '展开全部农事' : '只看当前目标';
};
const initialTouch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch-input', initialTouch);
fitOrdersToViewport();
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') document.body.classList.add('touch-input');
  else if (e.pointerType === 'mouse' && !initialTouch) document.body.classList.remove('touch-input');
}, { passive: true, capture: true });
if ($('almanac-strip')) $('almanac-strip').onclick = () => {
  const alm = computeAlmanac(data, cells, weather);
  if (alm.guide) guideWhere(alm.guide.where, alm.guide.tool, alm.guide.title);
};
if ($('timing-window')) $('timing-window').onclick = () => {
  const wSample = sampleWeatherAt(data.time, data.rainUntil);
  if (wSample.weather === 'rain') return guideWhere('emptyRice', 'seed', '溪边水田 · 趁雨插青');
  if (wSample.preRain) {
    const carriedRush = (data.farmTiming?.packGrain || 0) + (data.farmTiming?.trailerGrain || 0);
    const hasDrops = cells.some(c => c.dropGrain > 0);
    if (carriedRush > 0 || hasDrops) return guideWhere('granary', null, '千石交割仓 · 雨前归仓');
    return guideWhere('ripe', 'harvest', '南风金麦海 · 龙口夺麦');
  }
  const hasDrops = cells.some(c => c.dropGrain > 0);
  return hasDrops ? guideWhere('sheaf', null, '待拾麦束') : guideWhere('ripe', 'harvest', '南风金麦海');
};
$('pentad-card').onclick = guidePentad;
$('contract-card').onclick = () => {
  const c = ensureActiveContract(data), def = contractDef(c.id);
  if (def) guideTask(def);
};
for (const id of ['pentad-card', 'contract-card']) $(id).addEventListener('keydown', e => {
  if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); $(id).click(); }
});

const vehicleButton = $('vehicle-action');
vehicleButton.onclick = interactVehicle;
vehicleButton.addEventListener('pointerdown', e => { vehiclePointerActive = true; vehicleButton.setPointerCapture(e.pointerId); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) vehicleButton.addEventListener(type, () => vehiclePointerActive = false);

$('station-prompt').onclick = e => {
  e.preventDefault();
  if (activeStation && mode !== 'drive') triggerStation(activeStation);
};

$('photo-btn').onclick = togglePhoto;
$('photo-exit').onclick = togglePhoto;
$('photo-save').onclick = savePhoto;
if ($('photo-orbit')) $('photo-orbit').onclick = () => toggleCinematicOrbit();
if ($('photo-timelapse')) $('photo-timelapse').onclick = () => timelapse ? stopTimelapse() : startTimelapse();
if ($('tl-pause')) $('tl-pause').onclick = () => { if (!timelapse) return; timelapse.paused = !timelapse.paused; $('tl-pause').textContent = timelapse.paused ? '继续' : '暂停'; };
if ($('tl-hide')) $('tl-hide').onclick = () => { if (!timelapse) return; timelapse.clean = !timelapse.clean; document.body.classList.toggle('tl-clean', timelapse.clean); };
if ($('tl-stop')) $('tl-stop').onclick = stopTimelapse;
if ($('photo-reel')) $('photo-reel').onclick = () => startDirectorReel(true);
if ($('director-stop')) $('director-stop').onclick = () => stopDirectorReel(true);
document.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => applyCameraPreset(b.dataset.cam));
$('save-file').onchange = async e => { await importSave(e.target.files?.[0]); e.target.value = ''; };
document.querySelectorAll('[data-light]').forEach(b => b.onclick = () => {
  photoLight = b.dataset.light;
  document.querySelectorAll('[data-light]').forEach(x => { const a = x.dataset.light === photoLight; x.classList.toggle('active', a); x.setAttribute('aria-pressed', a); });
});
$('modal-close').onclick = closeModal;
$('modal-backdrop').onclick = e => { if (e.target === $('modal-backdrop')) closeModal(); };
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => selectTool(b.dataset.tool));

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (introFlight) { finishIntroFlight(); return; }
  if (!playing || modalKind) return;
  updatePointer(e); audio.start();
  if (mode === 'orbit') {
    if (e.button === 0 && !photoMode && vehicleHit()) { interactVehicle(); return; }
    if (e.button === 2 || photoMode) { orbitDrag = true; canvas.setPointerCapture(e.pointerId); }
    else if (e.button === 0) { pointerDown = true; canvas.setPointerCapture(e.pointerId); }
  } else if (mode === 'walk' || mode === 'third') {
    if (e.pointerType === 'touch' || e.button === 2) { touchLook = true; canvas.setPointerCapture(e.pointerId); }
    else if (document.pointerLockElement !== canvas) {
      if (!canvas.requestPointerLock) { touchLook = true; canvas.setPointerCapture(e.pointerId); return; }
      try { const r = canvas.requestPointerLock(); r?.catch?.(() => toast('按住右键拖动，也可以环视田野。', 'walk')); }
      catch { touchLook = true; }
    } else pointerDown = true;
  } else if (mode === 'drive') {
    if ((e.button === 2 || e.pointerType === 'touch') && driveCamMode !== 'cockpit') { driveLookDrag = true; canvas.setPointerCapture(e.pointerId); }
    else if (e.button === 0) pointerDown = true;
  }
});
canvas.addEventListener('pointermove', e => {
  if (orbitDrag) {
    orbit.yaw -= (e.clientX - lastPointer.x) * .006;
    orbit.phi = THREE.MathUtils.clamp(orbit.phi + (e.clientY - lastPointer.y) * .004, .32, 1.32);
    if (activeCamPreset) { activeCamPreset = ''; syncPhotoControls(); }
  }
  if ((mode === 'walk' || mode === 'third') && (document.pointerLockElement === canvas || touchLook)) {
    const sens = data.lookSensitivity || 1;
    player.yaw -= (document.pointerLockElement === canvas ? e.movementX : e.clientX - lastPointer.x) * .003 * sens;
    player.pitch = THREE.MathUtils.clamp(player.pitch - (document.pointerLockElement === canvas ? e.movementY : e.clientY - lastPointer.y) * .0025 * sens, -1.25, .65);
  }
  if (mode === 'drive' && driveLookDrag && driveCamMode !== 'cockpit') {
    const sens = data.lookSensitivity || 1;
    driveOrbitYaw -= (e.clientX - lastPointer.x) * .0055 * sens;
    driveOrbitPitch = THREE.MathUtils.clamp(driveOrbitPitch + (e.clientY - lastPointer.y) * .004 * sens, -.18, .54);
    driveOrbitIdle = 0;
  }
  updatePointer(e);
});
function releasePointer() { pointerDown = false; orbitDrag = false; touchLook = false; driveLookDrag = false; forcedWork = false; facilityHeld = false; }
window.addEventListener('pointerup', e => { if (e.pointerType !== 'touch' || e.target === canvas) { pointerDown = false; orbitDrag = false; touchLook = false; driveLookDrag = false; } });
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);
canvas.addEventListener('pointerleave', () => { if (!pointerDown && !orbitDrag && !driveLookDrag) { mouse.set(9, 9); $('hover-label').hidden = true; } });
canvas.addEventListener('wheel', e => {
  if (!playing) return;
  if (mode === 'third') { e.preventDefault(); thirdDist = THREE.MathUtils.clamp(thirdDist + e.deltaY * .003, 2.2, 5.2); return; }
  if (mode === 'drive' && driveCamMode !== 'cockpit') { e.preventDefault(); driveCamDist = THREE.MathUtils.clamp(driveCamDist + e.deltaY * .004, 3.8, 8.5); return; }
  if (mode !== 'orbit') return;
  e.preventDefault(); orbit.distance = THREE.MathUtils.clamp(orbit.distance + e.deltaY * .055, 8, 195);
}, { passive: false });
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas) { pointerDown = false; keys.clear(); } });

window.addEventListener('keydown', e => {
  if (playing && (e.code === 'F9' || e.altKey && e.code === 'KeyH')) {
    e.preventDefault();
    if (!e.repeat) setRecordingMode(!recordingMode);
    return;
  }
  if (introFlight) {
    if (e.code === 'Escape' || e.code === 'Space') { e.preventDefault(); finishIntroFlight(); }
    return;
  }
  if (typeof directorReel !== 'undefined' && directorReel) { if (e.code === 'Escape') { e.preventDefault(); stopDirectorReel(true); } return; }
  if (typeof scrollTour !== 'undefined' && scrollTour) { if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) stopScrollTour(); } return; }
  if (typeof timelapse !== 'undefined' && timelapse) {
    if (e.code === 'Escape') { e.preventDefault(); stopTimelapse(); return; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { timelapse.paused = !timelapse.paused; if ($('tl-pause')) $('tl-pause').textContent = timelapse.paused ? '继续' : '暂停'; } return; }
    if (e.code === 'KeyH') { e.preventDefault(); if (!e.repeat) { timelapse.clean = !timelapse.clean; document.body.classList.toggle('tl-clean', timelapse.clean); } return; }
    if (e.code === 'KeyO') { e.preventDefault(); if (!e.repeat) toggleCinematicOrbit(); return; }
    if (CAM_KEYS[e.code]) { e.preventDefault(); if (!e.repeat) applyCameraPreset(CAM_KEYS[e.code]); return; }
    return;
  }
  if (recordingMode && e.code === 'Escape') { e.preventDefault(); setRecordingMode(false); return; }
  if (!$('season-finale').hidden) { if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); closeSeasonFinale(); } return; }
  if (modalKind) { if (e.code === 'Escape') { e.preventDefault(); closeModal(); } return; }
  if (typeof stationDock !== 'undefined' && stationDock.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyR') { e.preventDefault(); if (!e.repeat) stationDock.close(); return; }
    if (!e.repeat && /^Digit[1-6]$/.test(e.code)) {
      e.preventDefault();
      stationDock.handleDigit(Number(e.code.slice(5)) - 1);
      return;
    }
  }
  if (typeof npcDialog !== 'undefined' && npcDialog) {
    if (e.code === 'Escape' || e.code === 'KeyR') { e.preventDefault(); if (!e.repeat && typeof closeNpcDialog === 'function') closeNpcDialog(); return; }
    if (!e.repeat && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
      e.preventDefault();
      const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2;
      const btn = $('npc-dialog-choices')?.querySelectorAll('.npc-choice-btn')[idx];
      if (btn && !btn.disabled) btn.click();
      return;
    }
  }
  if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  if (!playing) { if (e.code === 'Enter' && document.activeElement === document.body) start(); return; }
  if (e.code === 'Tab') { e.preventDefault(); document.body.classList.add('hud-reveal'); return; }
  if ((e.code === 'Enter' || e.code === 'Space') && e.target.closest?.('button')) return;
  if (photoMode) {
    if (['KeyP', 'Escape'].includes(e.code)) { e.preventDefault(); if (!e.repeat) togglePhoto(); return; }
    if (e.code === 'KeyO') { e.preventDefault(); if (!e.repeat) toggleCinematicOrbit(); return; }
    if (e.code === 'KeyT' && typeof startTimelapse === 'function') { e.preventDefault(); if (!e.repeat) startTimelapse(); return; }
    if (CAM_KEYS[e.code]) { e.preventDefault(); if (!e.repeat) applyCameraPreset(CAM_KEYS[e.code]); return; }
    if (e.code === 'Home') { e.preventDefault(); focusField(false); return; }
    if (!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
  }
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyP') togglePhoto();
  if (e.code === 'KeyO' && (mode === 'orbit' || recordingMode)) { e.preventDefault(); toggleCinematicOrbit(); }
  if (CAM_KEYS[e.code] && (mode === 'orbit' || recordingMode)) { e.preventDefault(); applyCameraPreset(CAM_KEYS[e.code]); }
  if (e.code === 'Home') { e.preventDefault(); focusField(); }
  if (e.code === 'Digit1') selectTool('harvest');
  if (e.code === 'Digit2') selectTool('seed');
  if (e.code === 'Digit3') selectTool('water');
  if (e.code === 'KeyQ') { wildlife.callDog(player.position); playInteractAnim('wave', 1.35); toast('阿禾正飞奔向你！', 'wind', 2800); }
  if (e.code === 'KeyX') performSocialGesture('greet');
  if (e.code === 'KeyZ') performSocialGesture('wave');
  if (e.code === 'KeyU' || e.code === 'KeyJ') openWorkshop();
  if (e.code === 'KeyH') openHelp();
  if (e.code === 'KeyB') openAlbum();
  if (e.code === 'KeyK') openCraftModal(craftModals.getCraftTab() || 'drying', { scope: 'ledger' });
  if (e.code === 'KeyT') openDialBox();
  if (e.code === 'KeyF') triggerGrandGather();
  if (e.code === 'KeyR') {
    if (typeof activeStation !== 'undefined' && activeStation && mode !== 'drive') {
      e.preventDefault();
      triggerStation(activeStation);
    } else if (typeof nearestStation === 'function') {
      const p = actorPosition();
      navigateTo(nearestStation(p.x, p.z, tool === 'water' ? 'water' : 'depot'));
    }
  }
  if (e.code === 'KeyG') interactVehicle();
  if (e.code === 'KeyL' && mode === 'drive') {
    const attached = fieldProps.toggleTrailerAttached();
    audio.play(attached ? 'engineStart' : 'whoosh');
    toast(attached ? '已挂接拖斗与割台 · 恢复联合作业' : '已脱挂拖斗进入单车巡航 · 再按 L 重新挂接', 'tractor', 3000);
  }
  if (e.code === 'KeyV' && mode !== 'drive') setView(mode === 'third' ? 'walk' : mode === 'walk' ? 'orbit' : 'third');
  if (e.code === 'KeyC' && mode === 'drive') {
    const prevCockpit = cockpit;
    driveCamMode = driveCamMode === 'cinematic' ? 'overhead' : driveCamMode === 'overhead' ? 'cockpit' : 'cinematic';
    cockpit = driveCamMode === 'cockpit';
    farmer.visible = !cockpit;
    driveOrbitYaw = 0; driveOrbitPitch = 0; driveOrbitIdle = 0; driveLookDrag = false;
    cameraSnap = cockpit || prevCockpit;
    toast(driveCamMode === 'cinematic'
      ? '低机位斜侧追拍 · 右键环视 / 滚轮调距'
      : driveCamMode === 'overhead'
        ? '高机位俯视作业视角 · 视野开阔便于对齐田垄'
        : '第一人称驭位视角', 'tractor', 2600);
  }
  if (e.code === 'Escape' && !document.pointerLockElement) openSettings();
});
window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Tab') document.body.classList.remove('hud-reveal'); });
window.addEventListener('blur', () => document.body.classList.remove('hud-reveal'));
window.addEventListener('blur', () => { vehiclePointerActive = false; keys.clear(); releasePointer(); saveGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { vehiclePointerActive = false; keys.clear(); releasePointer(); saveGame(); audio.setMuted(true); } else audio.setMuted(data.muted); });
window.addEventListener('beforeunload', saveGame);
document.querySelectorAll('[data-move]').forEach(button => {
  const key = 'Key' + button.dataset.move.toUpperCase();
  button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); keys.add(key); });
  const clear = () => keys.delete(key);
  button.addEventListener('pointerup', clear); button.addEventListener('pointercancel', clear); button.addEventListener('lostpointercapture', clear);
});
$('mobile-action').addEventListener('pointerdown', e => { e.preventDefault(); $('mobile-action').setPointerCapture(e.pointerId); forcedWork = true; });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => $('mobile-action').addEventListener(name, () => forcedWork = false));
window.addEventListener('resize', () => { modalNeedsFrame = true; renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); updateShadowQuality(); fitOrdersToViewport(); cameraSnap = true; });

selectTool('harvest');
updateHUD();

function blocked(x, z, extra = .3) { return !inBounds(x, z, extra) || world.colliders.some(c => Math.hypot(x - c.x, z - c.z) < c.r + extra); }
function syncTractorSeat() {
  attachFarmerToSeat();
}
function safeSpawnAround(x, z, extra = .4) {
  if (!blocked(x, z, extra)) return new THREE.Vector3(x, world.groundHeight(x, z), z);
  for (const r of [.75, 1.4, 2.2, 3.3, 4.8, 7, 10]) {
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!blocked(px, pz, extra)) return new THREE.Vector3(px, world.groundHeight(px, pz), pz);
    }
  }
  return new THREE.Vector3(SPAWN.x, world.groundHeight(SPAWN.x, SPAWN.z), SPAWN.z);
}

function movePlayer(dt) {
  const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const sideways = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  if (typeof npcDialog !== 'undefined' && npcDialog && (forward || sideways)) closeNpcDialog();
  if (typeof stationDock !== 'undefined' && stationDock.isOpen() && (forward || sideways)) stationDock.close();
  if (mode === 'orbit' && (forward || sideways)) {
    const speed = dt * (keys.has('ShiftLeft') ? 32 : 22);
    orbit.target.x += (-Math.sin(orbit.yaw) * forward + Math.cos(orbit.yaw) * sideways) * speed;
    orbit.target.z += (-Math.cos(orbit.yaw) * forward - Math.sin(orbit.yaw) * sideways) * speed;
    orbit.target.x = THREE.MathUtils.clamp(orbit.target.x, MAP_BOUNDS.minX + 2, MAP_BOUNDS.maxX - 2);
    orbit.target.z = THREE.MathUtils.clamp(orbit.target.z, MAP_BOUNDS.minZ + 2, MAP_BOUNDS.maxZ - 2);
  }
  if (mode === 'walk' || mode === 'third') {
    if ((pettingTimer > 0 || interactTimer > 0) && (forward || sideways)) { pettingTimer = 0; interactTimer = 0; interactKind = ''; }
    const norm = Math.max(1, Math.hypot(forward, sideways));
    const plumMul = plumBuffActive(data) ? 1.24 : 1;
    const lanternMul = (data.estate?.lanterns || (data.garden?.moonGate || 0) >= 3) ? 1.18 : 1;
    isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const speed = (isSprinting ? 5.4 : 3.05) * (data.upgrades.includes('fieldBoots') ? 1.22 : 1) * plumMul * lanternMul * dt / norm;
    const dx = (-Math.sin(player.yaw) * forward + Math.cos(player.yaw) * sideways) * speed;
    const dz = (-Math.cos(player.yaw) * forward - Math.sin(player.yaw) * sideways) * speed;
    const oldX = player.position.x, oldZ = player.position.z;
    if (!blocked(player.position.x + dx, player.position.z)) player.position.x += dx;
    if (!blocked(player.position.x, player.position.z + dz)) player.position.z += dz;
    const targetGroundY = world.groundHeight(player.position.x, player.position.z);
    player.position.y = dt > 0 ? THREE.MathUtils.damp(player.position.y, targetGroundY, 26, dt) : targetGroundY;
    const distance = Math.hypot(player.position.x - oldX, player.position.z - oldZ);
    isMovingFrame = distance > .001;
    if (isMovingFrame) {
      const moveSpeed = dt > 1e-5 ? distance / dt : 0;
      const stepRate = isSprinting
        ? THREE.MathUtils.clamp(moveSpeed / 3.15, .92, 1.92) * (Math.PI * 2 / .9333)
        : THREE.MathUtils.clamp(moveSpeed / 1.85, .62, 1.95) * (Math.PI * 2 / 1.3333);
      walkBouncePhase += dt * stepRate;
      const stepIdx = Math.floor(walkBouncePhase / Math.PI);
      const trackedSteps = mode === 'third' && typeof assetScene?.farmer?.onFootstep === 'function';
      if (!trackedSteps && stepIdx !== prevStepIndex) {
        prevStepIndex = stepIdx;
        footfall();
      }
    }
    data.stats.walked += distance; walkDistanceFrame = distance;

    if (mode === 'third') {
      const heldWork = playing && !modalKind && !photoMode && (pointerDown || keys.has('KeyE') || keys.has('Space') || forcedWork);
      if (isMovingFrame) {
        const moveYaw = Math.atan2(-dx, -dz);
        const diff = Math.atan2(Math.sin(moveYaw - farmerYaw), Math.cos(moveYaw - farmerYaw));
        farmerYaw += diff * (1 - Math.exp(-dt * (isSprinting ? 14 : 11.5)));
        farmerTurnLean = THREE.MathUtils.damp(farmerTurnLean, THREE.MathUtils.clamp(-diff * .18, -.12, .12), 10, dt);
      } else if (pettingTimer > 0) {
        const petYaw = Math.atan2(player.position.x - petTargetPos.x, player.position.z - petTargetPos.z);
        const diff = Math.atan2(Math.sin(petYaw - farmerYaw), Math.cos(petYaw - farmerYaw));
        farmerYaw += diff * (1 - Math.exp(-dt * 12));
        farmerTurnLean = THREE.MathUtils.damp(farmerTurnLean, 0, 10, dt);
      } else if (heldWork || swingActive) {
        const diff = Math.atan2(Math.sin(player.yaw - farmerYaw), Math.cos(player.yaw - farmerYaw));
        farmerYaw += diff * (1 - Math.exp(-dt * 14));
        farmerTurnLean = THREE.MathUtils.damp(farmerTurnLean, 0, 10, dt);
      } else {
        farmerTurnLean = THREE.MathUtils.damp(farmerTurnLean, 0, 10, dt);
      }
    } else {
      farmerYaw = player.yaw;
      farmerTurnLean = 0;
    }

    farmer.position.copy(player.position);
    farmer.rotation.y = farmerYaw;
    farmer.rotation.z = 0;
    if (!photoMode) visitAt(player.position);
  } else {
    isMovingFrame = false;
    isSprinting = false;
    if (mode !== 'orbit') walkDistanceFrame = 0;
  }
  if (mode === 'drive' && tractor) {
    const working = pointerDown || keys.has('KeyE') || keys.has('Space') || forcedWork;
    const eqTrk = data.equipment?.tractor || 0;
    const soloCruise = !fieldProps.isTrailerAttached();
    const maxSpeed = (working ? 3.5 + eqTrk * .45 : (9.0 + eqTrk * .8) * (soloCruise ? 1.12 : 1));
    const acceleration = forward * 6.2;
    tractorThrottle = forward;
    tractorSteer = sideways;
    if (forward) tractorSpeed = THREE.MathUtils.clamp(tractorSpeed + acceleration * dt, -3.5, maxSpeed);
    else tractorSpeed *= Math.exp(-dt * 2.5);
    if (Math.abs(tractorSpeed) < .03) tractorSpeed = 0;

    const preDx = -Math.sin(tractor.rotation.y) * tractorSpeed * dt;
    const preDz = -Math.cos(tractor.rotation.y) * tractorSpeed * dt;
    const preLock = tractorFieldBlocked(tractor.position.x, tractor.position.z, tractor.position.x + preDx, tractor.position.z + preDz, weather);

    if (preLock.mired) {
      tractorSpeed = 0;
      tractorThrottle = forward * .35;
      tractorSteer = sideways * .4;
      if (forward && rainWarnCooldown <= 0) {
        toast('雨天田土泥泞陷轮，小满号在田中无法开动，请下车或待天晴！', 'rain', 3600);
        rainWarnCooldown = 2.8;
      }
    } else {
      tractor.rotation.y -= sideways * Math.min(1.3, Math.abs(tractorSpeed) * .28) * Math.sign(tractorSpeed) * dt;
      const dx = -Math.sin(tractor.rotation.y) * tractorSpeed * dt, dz = -Math.cos(tractor.rotation.y) * tractorSpeed * dt;
      const stepLock = tractorFieldBlocked(tractor.position.x, tractor.position.z, tractor.position.x + dx, tractor.position.z + dz, weather);
      let moved = false;
      if (!stepLock.blockX && !blocked(tractor.position.x + dx, tractor.position.z, .85)) { tractor.position.x += dx; moved = true; }
      if (!stepLock.blockZ && !blocked(tractor.position.x, tractor.position.z + dz, .85)) { tractor.position.z += dz; moved = true; }
      if (stepLock.blockX || stepLock.blockZ) {
        tractorSpeed *= .25;
        if ((Math.abs(dx) > .001 || Math.abs(dz) > .001) && rainWarnCooldown <= 0) {
          toast('雨天田垄泥泞，机关车不能下地！', 'rain', 3400);
          rainWarnCooldown = 2.8;
        }
      } else if (!moved) {
        tractorSpeed *= .45;
      }
    }

    // 实时地形高度与前后/左右双轴坡度俯仰侧倾贴合
    const yaw = tractor.rotation.y;
    const fy = Math.max(0, world.groundHeight(tractor.position.x, tractor.position.z));
    const fx = -Math.sin(yaw) * 1.15, fz = -Math.cos(yaw) * 1.15;
    const rx = Math.cos(yaw) * .75, rz = -Math.sin(yaw) * .75;
    const hF = Math.max(0, world.groundHeight(tractor.position.x + fx, tractor.position.z + fz));
    const hB = Math.max(0, world.groundHeight(tractor.position.x - fx, tractor.position.z - fz));
    const hR = Math.max(0, world.groundHeight(tractor.position.x + rx, tractor.position.z + rz));
    const hL = Math.max(0, world.groundHeight(tractor.position.x - rx, tractor.position.z - rz));
    tractor.position.y = THREE.MathUtils.damp(tractor.position.y, fy, 12, dt);
    tractor.rotation.x = THREE.MathUtils.damp(tractor.rotation.x, Math.atan2(hF - hB, 2.3), 10, dt);
    tractor.rotation.z = THREE.MathUtils.damp(tractor.rotation.z, Math.atan2(hL - hR, 1.5), 10, dt);

    wheels.forEach(w => w.rotation.x += tractorSpeed * dt / .53);
    gears.forEach(g => { g.node.rotation.x += tractorSpeed * dt / .53 * g.ratio * g.dir * 2.4; });
    steering.forEach(s => s.rotation.y = THREE.MathUtils.damp(s.rotation.y, -sideways * .34, 10, dt));
    syncTractorSeat();
    if (!photoMode) visitAt(tractor.position);
    if (Math.abs(tractorSpeed) > .65 && weather !== 'rain') {
      const speedRatio = THREE.MathUtils.clamp(Math.abs(tractorSpeed) / 9.0, 0, 1);
      driveDust -= dt;
      if (driveDust <= 0) {
        driveDust = THREE.MathUtils.lerp(.14, .055, speedRatio);
        const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
        const spdSign = tractorSpeed >= 0 ? 1 : -1;
        const kick = (.85 + speedRatio * 1.35) * spdSign;
        const kickX = -fwdX * kick, kickZ = -fwdZ * kick;
        const rearX = tractor.position.x - fwdX * 1.05;
        const rearZ = tractor.position.z - fwdZ * 1.05;
        const dustY = tractor.position.y + .16;
        emitTireDust(rearX - rightX * .76, dustY, rearZ - rightZ * .76, kickX, kickZ, speedRatio, 1);
        emitTireDust(rearX + rightX * .76, dustY, rearZ + rightZ * .76, kickX, kickZ, speedRatio, 1);
        if (speedRatio > .35 && fieldProps.isTrailerAttached()) {
          fieldProps.getTrailerWorldPos(trailTrailerPos);
          emitTireDust(trailTrailerPos.x, Math.max(0, world.groundHeight(trailTrailerPos.x, trailTrailerPos.z)) + .14, trailTrailerPos.z, kickX * .7, kickZ * .7, speedRatio * .85, 1);
        }
      }
    }
  } else {
    tractorThrottle = 0;
    tractorSteer = 0;
  }
}

const lookTarget = new THREE.Vector3();
let bobAmp = 0, bobPhase = 0, lookPrimed = false;
function updateCamera(dt) {
  if (mode === 'orbit' || !playing) {
    if (debugCamTween) {
      debugCamTween.t += dt;
      const u = THREE.MathUtils.clamp(debugCamTween.t / Math.max(.001, debugCamTween.dur), 0, 1);
      const e = u * u * (3 - 2 * u);
      const f = debugCamTween.from, t = debugCamTween.to;
      orbit.target.set(
        THREE.MathUtils.lerp(f.target[0], t.target[0], e),
        THREE.MathUtils.lerp(f.target[1], t.target[1], e),
        THREE.MathUtils.lerp(f.target[2], t.target[2], e),
      );
      orbit.yaw = THREE.MathUtils.lerp(f.yaw, t.yaw, e);
      orbit.phi = THREE.MathUtils.lerp(f.phi, t.phi, e);
      orbit.distance = THREE.MathUtils.lerp(f.distance, t.distance, e);
      cameraSnap = true;
      if (u >= 1) debugCamTween = null;
    }
    const orbitPanning = keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD') || keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') || keys.has('ArrowRight');
    if (playing && mode === 'orbit' && cinematicOrbit && !orbitDrag && !modalKind && !introFlight && !orbitPanning && !debugCamTween) {
      orbit.yaw += dt * .14;
    }
    const yaw = orbit.yaw + (!playing && !debugCamTween ? Math.sin(elapsed * .055) * .04 : 0);
    desiredPosition.set(Math.sin(yaw) * Math.sin(orbit.phi) * orbit.distance, Math.cos(orbit.phi) * orbit.distance, Math.cos(yaw) * Math.sin(orbit.phi) * orbit.distance).add(orbit.target);
    desiredTarget.copy(orbit.target);
  } else if (mode === 'third') {
    const baseY = player.position.y;
    const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
    const fwdX = -Math.sin(player.yaw), fwdZ = -Math.cos(player.yaw);
    const cosP = Math.cos(player.pitch * .65);
    const sinP = Math.sin(player.pitch * .65);
    const narrow = camera.aspect < .88;
    const camDist = thirdDist + (narrow ? 1.15 : .15);
    const rightBias = narrow ? .22 : .48;
    const camH = narrow ? 1.80 : 1.60;
    desiredPosition.set(
      player.position.x + rightX * rightBias - fwdX * camDist * cosP,
      baseY + camH - camDist * sinP * .85,
      player.position.z + rightZ * rightBias - fwdZ * camDist * cosP,
    );
    // 柱/墙遮挡拉近 + 廊下檐高上限防穿出青瓦屋顶
    tmpCamShoulder.set(player.position.x, baseY + 1.48, player.position.z);
    rayDir.copy(desiredPosition).sub(tmpCamShoulder);
    const segLen = rayDir.length();
    if (segLen > .2) {
      rayDir.divideScalar(segLen);
      let safeLen = segLen;
      for (const col of world.colliders) {
        const ocx = col.x - tmpCamShoulder.x, ocz = col.z - tmpCamShoulder.z;
        const proj = ocx * rayDir.x + ocz * rayDir.z;
        const rayXZ2 = rayDir.x * rayDir.x + rayDir.z * rayDir.z;
        if (rayXZ2 < .01) continue;
        const t = THREE.MathUtils.clamp(proj / rayXZ2, 0, segLen);
        const cx = tmpCamShoulder.x + rayDir.x * t, cz = tmpCamShoulder.z + rayDir.z * t;
        const hitR = col.r + .38;
        if (Math.hypot(cx - col.x, cz - col.z) < hitR) {
          safeLen = Math.min(safeLen, Math.max(.65, t - .24));
        }
      }
      if (safeLen < segLen) desiredPosition.copy(tmpCamShoulder).addScaledVector(rayDir, safeLen);
    }
    const underHubRoof = player.position.x > 0.8 && player.position.x < 16.2 && player.position.z > -22.6 && player.position.z < -12.4;
    if (underHubRoof) desiredPosition.y = Math.min(desiredPosition.y, 2.72);
    const camGround = Math.max(0, world.groundHeight(desiredPosition.x, desiredPosition.z)) + .45;
    if (desiredPosition.y < camGround) desiredPosition.y = camGround;
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (!data.reduceShake && !recordingMode) desiredPosition.addScaledVector(punchOffset, (shakeTimer / .11) * .6);
    }
    desiredTarget.set(
      player.position.x + rightX * (narrow ? .10 : .22) + fwdX * 1.45,
      baseY + 1.35 + Math.sin(player.pitch) * .9,
      player.position.z + rightZ * (narrow ? .10 : .22) + fwdZ * 1.45,
    );
    farmer.visible = camera.position.distanceTo(tmpCamShoulder) >= 1.12;
  } else if (mode === 'walk') {
    const moving = keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD');
    bobAmp = THREE.MathUtils.damp(bobAmp, moving ? 1 : 0, 6, dt);
    bobPhase += dt * (1.8 + 8.6 * bobAmp);
    const bob = Math.sin(bobPhase) * (.008 + .028 * bobAmp);
    const petP = pettingTimer > 0 ? 1 - pettingTimer / 2.1 : 0;
    const petCrouch = petP > 0 ? (petP < .22 ? Math.sin((petP / .22) * Math.PI * .5) : petP > .78 ? Math.sin(((1 - petP) / .22) * Math.PI * .5) : 1) : 0;
    desiredPosition.copy(player.position);
    desiredPosition.y = player.position.y + 1.68 + bob - petCrouch * .34;
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (!data.reduceShake && !recordingMode) {
        desiredPosition.addScaledVector(punchOffset, shakeTimer / .11);
        desiredPosition.x += (Math.random() - .5) * .02;
        desiredPosition.y += (Math.random() - .5) * .018;
      }
    }
    desiredTarget.set(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch)).add(desiredPosition);
  } else if (tractor) {
    const yaw = tractor.rotation.y;
    const yawDiff = Math.atan2(Math.sin(yaw - driveCamYaw), Math.cos(yaw - driveCamYaw));
    const yawDamp = driveCamMode === 'cinematic' ? 3.8 : 6.0;
    driveCamYaw = cameraSnap ? yaw : driveCamYaw + yawDiff * (1 - Math.exp(-dt * yawDamp));
    if (!driveLookDrag && !debugDriveOrbitLock && (Math.abs(driveOrbitYaw) > .001 || Math.abs(driveOrbitPitch) > .001)) {
      driveOrbitIdle += dt;
      if (driveOrbitIdle > 1.6 && Math.abs(tractorSpeed) > .35) {
        const recenter = 1 - Math.exp(-dt * 2.8);
        driveOrbitYaw *= (1 - recenter);
        driveOrbitPitch *= (1 - recenter);
        if (Math.abs(driveOrbitYaw) < .002) driveOrbitYaw = 0;
        if (Math.abs(driveOrbitPitch) < .002) driveOrbitPitch = 0;
      }
    } else if (driveLookDrag) {
      driveOrbitIdle = 0;
    }
    const speedRatio = THREE.MathUtils.clamp(Math.abs(tractorSpeed) / 9.5, 0, 1);
    let targetFov = 56;
    if (driveCamMode === 'cockpit') {
      desiredPosition.set(0, 2.22, .18).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(tractor.position);
      desiredTarget.set(0, 1.35, -11).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(tractor.position);
      targetFov = 62;
    } else if (driveCamMode === 'cinematic') {
      // 低机位斜侧 3/4 追拍：微偏后右四分之三角度 + 三分线构图，同时呈现车头机盖、大后轮与金色麦海天际线
      const oblique = .42;
      const viewYaw = driveCamYaw + driveOrbitYaw + oblique;
      const targetLat = THREE.MathUtils.clamp(-tractorSteer * Math.min(1, Math.abs(tractorSpeed) / 3.2) * .68, -.68, .68);
      driveCamLateral = THREE.MathUtils.damp(driveCamLateral, targetLat, 4.5, dt);
      const sinV = Math.sin(viewYaw), cosV = Math.cos(viewYaw);
      const cosP = Math.cos(driveOrbitPitch), sinP = Math.sin(driveOrbitPitch);
      const bob = (!data.reduceShake && !recordingMode)
        ? Math.sin(elapsed * (6.5 + speedRatio * 5.5)) * (.014 + speedRatio * .024)
        : 0;
      const camDist = driveCamDist;
      const latBias = .9 + driveCamLateral;
      desiredPosition.set(
        tractor.position.x + sinV * camDist * cosP + cosV * latBias,
        tractor.position.y + 2.25 + sinP * 2.4 + bob,
        tractor.position.z + cosV * camDist * cosP - sinV * latBias,
      );
      tmpCamShoulder.set(tractor.position.x, tractor.position.y + 1.45, tractor.position.z);
      rayDir.copy(desiredPosition).sub(tmpCamShoulder);
      const segLen = rayDir.length();
      if (segLen > .25) {
        rayDir.divideScalar(segLen);
        let safeLen = segLen;
        for (const col of world.colliders) {
          if (col.r < .4) continue;
          const ocx = col.x - tmpCamShoulder.x, ocz = col.z - tmpCamShoulder.z;
          const proj = ocx * rayDir.x + ocz * rayDir.z;
          const rayXZ2 = rayDir.x * rayDir.x + rayDir.z * rayDir.z;
          if (rayXZ2 < .01) continue;
          const t = THREE.MathUtils.clamp(proj / rayXZ2, 0, segLen);
          const cx = tmpCamShoulder.x + rayDir.x * t, cz = tmpCamShoulder.z + rayDir.z * t;
          if (Math.hypot(cx - col.x, cz - col.z) < col.r + .42) {
            safeLen = Math.min(safeLen, Math.max(2.1, t - .28));
          }
        }
        if (safeLen < segLen) desiredPosition.copy(tmpCamShoulder).addScaledVector(rayDir, safeLen);
      }
      const camGround = Math.max(0, world.groundHeight(desiredPosition.x, desiredPosition.z)) + .52;
      if (desiredPosition.y < camGround) desiredPosition.y = camGround;
      desiredTarget.set(
        tractor.position.x - sinV * 10.5 + cosV * (.22 + driveCamLateral * .25),
        tractor.position.y + 1.38 - driveOrbitPitch * 1.5,
        tractor.position.z - cosV * 10.5 - sinV * (.22 + driveCamLateral * .25),
      );
      targetFov = 55 + speedRatio * 5.0;
    } else {
      const viewYaw = driveCamYaw + driveOrbitYaw;
      const sinV = Math.sin(viewYaw), cosV = Math.cos(viewYaw);
      const dist = driveCamDist * 1.65;
      desiredPosition.set(
        tractor.position.x + sinV * dist,
        tractor.position.y + 6.2 + driveOrbitPitch * 3.2,
        tractor.position.z + cosV * dist,
      );
      const camGround = Math.max(0, world.groundHeight(desiredPosition.x, desiredPosition.z)) + .8;
      if (desiredPosition.y < camGround) desiredPosition.y = camGround;
      desiredTarget.set(tractor.position.x - sinV * 4.2, tractor.position.y + .85, tractor.position.z - cosV * 4.2);
      targetFov = 46;
    }
    if (Math.abs(camera.fov - targetFov) > .02) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, dt);
      camera.updateProjectionMatrix();
    }
  }
  if (boardingTime > 0 && mode === 'drive') { boardingTime = Math.max(0, boardingTime - dt); desiredPosition.y += Math.sin(boardingTime / .78 * Math.PI) * 1.2; }
  if (introFlight) {
    const t = THREE.MathUtils.clamp((performance.now() - introFlight.startedAt) / 2500, 0, 1);
    const ease = t * t * (3 - 2 * t);
    camera.position.lerpVectors(introFlight.fromPosition, desiredPosition, ease);
    camera.position.y += Math.sin(t * Math.PI) * .65;
    lookTarget.lerpVectors(introFlight.fromTarget, desiredTarget, ease);
    camera.fov = THREE.MathUtils.lerp(introFlight.fromFov, 54, ease);
    camera.updateProjectionMatrix();
    if (t >= 1) finishIntroFlight();
  } else {
    const snap = cameraSnap || !lookPrimed;
    const posRate = mode === 'third' ? 11 : mode === 'drive' ? (driveCamMode === 'cinematic' ? 7.5 : 5.5) : 4.5;
    const tgtRate = mode === 'third' ? 14 : mode === 'drive' ? (driveCamMode === 'cinematic' ? 10.5 : 7.5) : 7;
    if (snap || mode === 'walk' || cockpit && mode === 'drive') { camera.position.copy(desiredPosition); cameraSnap = false; }
    else camera.position.lerp(desiredPosition, 1 - Math.exp(-dt * posRate));
    if (snap || mode === 'walk' || cockpit && mode === 'drive') lookTarget.copy(desiredTarget);
    else lookTarget.lerp(desiredTarget, 1 - Math.exp(-dt * tgtRate));
  }
  lookPrimed = true;
  camera.lookAt(lookTarget); camera.updateMatrixWorld();

  // 单一不中断挥动相位机：哪怕中途麦株割空或松开按键，也会丝滑走完这一整刀再收势，消灭抽搐
  const held = playing && !modalKind && !photoMode && (pointerDown || keys.has('KeyE') || keys.has('Space') || forcedWork);
  const working = held && workFeedback.active > 0;
  const comboRate = tool === 'harvest' ? (1 + Math.min(.22, comboCount * .02)) : 1;
  if (swingActive) {
    const rate = tool === 'harvest' ? 2.65 * comboRate : 1.95;
    const phaseBefore = swingPhase;
    swingPhase += dt * rate;
    if (deferredWork) {
      const hit = assetScene?.farmer?.workHitPhase || .42;
      if ((phaseBefore < hit && swingPhase >= hit) || swingPhase >= 1 || !workHitSynced()) flushDeferredWork();
    }
    if (swingPhase >= 1) {
      if (held && (workFeedback.active > 0 || ((mode === 'walk' || mode === 'third') && tool === 'harvest'))) {
        swingPhase -= 1;
        if (workFeedback.active <= 0 && tool === 'harvest') audio.play('whoosh');
      } else {
        swingPhase = 0;
        swingActive = false;
      }
    }
  }

  // 三段顺势揽割圆弧（0..0.22 右上蓄力 -> 0.22..0.62 由右上向左下顺势揽割 -> 0.62..1.0 回腕收势）
  let sweep = 0, lift = 0, wristCurl = 0;
  if (swingActive) {
    const p = swingPhase;
    if (p < .22) {
      const t = Math.sin((p / .22) * Math.PI * .5);
      sweep = -.34 * t;
      lift = .22 * t;
    } else if (p < .62) {
      const u = (p - .22) / .40;
      const e = u * u * (3 - 2 * u);
      sweep = -.34 + 1.46 * e;
      lift = .22 - .50 * e;
      wristCurl = .44 * e;
    } else {
      const r = (p - .62) / .38;
      const e = 1 - (1 - r) * (1 - r);
      sweep = 1.12 * (1 - e);
      lift = -.28 * (1 - e);
      wristCurl = .44 * (1 - e);
    }
  }

  // 严格三级骨骼串联驱动（Shoulder -> Forearm -> Wrist）
  const idleSway = Math.sin(elapsed * 1.9) * .012;
  const aspectScale = Math.min(1, .64 + camera.aspect * .24);
  fpShoulder.scale.setScalar(aspectScale);
  fpShoulder.position.set(Math.min(.48, camera.aspect * .24), -.30 + idleSway, -.52);
  if (tool === 'harvest') {
    fpShoulder.rotation.set(lift * .32, sweep * .78, 0);
    fpForearm.rotation.set(.05, .14 + Math.max(0, sweep) * .34, -.06 - sweep * .16);
    fpWrist.rotation.set(-.08, .08 + wristCurl * .44, -.06 - Math.max(0, sweep) * .22);
  } else if (tool === 'seed') {
    const toss = swingActive ? Math.sin(swingPhase * Math.PI * 2) * .22 : 0;
    fpShoulder.rotation.set(-Math.abs(toss) * .35, toss * .3, 0);
    fpForearm.rotation.set(.08, .22, -.08);
    fpWrist.rotation.set(-.12 + toss * .2, .12, 0);
  } else {
    const pour = swingActive ? Math.sin(Math.min(1, swingPhase * 1.4) * Math.PI) * .38 : 0;
    fpShoulder.rotation.set(-pour * .25, .12, 0);
    fpForearm.rotation.set(.06, .18, -.06);
    fpWrist.rotation.set(-.18 - pour * .45, .08, pour * .18);
  }

  if ((mode === 'walk' || mode === 'third') && working && tool === 'water' && Math.random() < .35) {
    const activeTool = mode === 'walk' ? fpToolObj : tpToolObj;
    const nozzle = activeTool
      ? activeTool.nozzleLocalPos.clone().applyMatrix4(activeTool.group.matrixWorld)
      : new THREE.Vector3(.26, -.22, -.92).applyQuaternion(camera.quaternion).add(camera.position);
    burst(nozzle, 'water', 2);
  }

  if (tool === 'seed') {
    const isRiceTarget = hovered?.cell?.kind === 'rice';
    fpToolObj?.setCropKind?.(isRiceTarget);
    tpToolObj?.setCropKind?.(isRiceTarget);
  }

  if (bambooBackpack) {
    const cap = Math.max(1, cargoCapacity(data, 'third'));
    const packLv = (data.equipment?.magnet || 0) + (data.upgrades.includes('wovenBasket') ? .45 : 0);
    bambooBackpack.setFill(cargoTotal(data.pack) / cap, walkBouncePhase, isSprinting, packLv);
  }

  fpRig.visible = mode === 'walk' && pettingTimer <= 0 && interactTimer <= 0;
  tpToolSocket.visible = mode !== 'drive' && pettingTimer <= 0 && interactTimer <= 0;

  const workPose = { tool, swingActive, swingPhase, working: working && pettingTimer <= 0 && interactTimer <= 0, mode, dt, elapsed };
  if (assetScene?.farmer?.setWorkPose?.(workPose) !== true) {
    const stroke = swingActive ? Math.sin(swingPhase * Math.PI * 2) : 0;
    rightArm.rotation.x = swingActive ? stroke * .85 - .38 : 0;
    leftArm.rotation.x = swingActive ? -.48 - stroke * .22 : 0;
    if (mode !== 'drive') {
      farmer.rotation.x = 0;
      farmerWorkLean = THREE.MathUtils.damp(farmerWorkLean, workPose.working ? (tool === 'seed' ? .26 : .14) : 0, 10, dt);
    } else {
      farmerWorkLean = 0;
    }
    const stride = swingActive ? Math.sin(elapsed * 10) * .14 : 0; leftLeg.rotation.x = stride; rightLeg.rotation.x = -stride;
  }
}

function updateCursor() {
  const point = targetPoint();
  const showAim = playing && !modalKind && !photoMode && !recordingMode && !introFlight && !directorReel && !!point;
  if (!showAim) { centerDot.visible = false; $('crosshair-label').textContent = ''; $('hover-label').hidden = true; $('action-feedback').hidden = true; return; }
  const gy = Math.max(0, world.groundHeight(point.x, point.z));
  hovered = findCell(point, 1.3);
  centerDot.visible = mode === 'orbit' && !!hovered;
  if (centerDot.visible) {
    centerDot.position.set(point.x, gy + .065, point.z);
    const cursorHex = tool === 'harvest' ? '#ffe58f' : tool === 'seed' ? '#a5f59c' : '#8aeff0';
    centerDotMat.color.set(cursorHex);
    centerDotMat.opacity = .68 + Math.sin(elapsed * 3.5) * .08;
  }

  const held = pointerDown || keys.has('KeyE') || keys.has('Space') || forcedWork;
  if (hovered) {
    const label = workLabel(hovered.cell, tool, data, mode, weather);
    $('crosshair-label').textContent = label;
    if (mode === 'orbit' && !pointerDown) {
      $('hover-label').hidden = false; $('hover-label').textContent = label;
      $('hover-label').style.left = Math.min(innerWidth - 180, lastPointer.x + 17) + 'px';
      $('hover-label').style.top = Math.min(innerHeight - 60, lastPointer.y + 18) + 'px';
    } else $('hover-label').hidden = true;
  } else {
    const vk = tool === 'harvest' && point ? farm.hasVistaAt?.(point, 1.5) : null;
    const vLabel = vk === 'wheat'
      ? (weather === 'rain' ? '西岭/北坡金麦 · 雨天禁割' : '西岭/北坡金麦 · 按住野收')
      : vk === 'rice' ? '东翼梯田青稻 · 按住野收' : '';
    $('crosshair-label').textContent = vLabel;
    if (vLabel && mode === 'orbit' && !pointerDown) {
      $('hover-label').hidden = false; $('hover-label').textContent = vLabel;
      $('hover-label').style.left = Math.min(innerWidth - 180, lastPointer.x + 17) + 'px';
      $('hover-label').style.top = Math.min(innerHeight - 60, lastPointer.y + 18) + 'px';
    } else $('hover-label').hidden = true;
  }

  const partial = hovered ? (tool === 'harvest' ? hovered.cell.cutProgress : tool === 'seed' ? hovered.cell.seedProgress : 0) : 0;
  const show = playing && !modalKind && !photoMode && !facilityHeld && !keys.has('KeyR') && (held || partial > 0);
  $('action-feedback').hidden = !show;
  if (show) {
    const p = held ? workFeedback.progress : partial;
    $('action-phase').textContent = held && workFeedback.active ? TOOL_NAMES[tool] : held ? workFeedback.label : '继续按住';
    $('action-fill').style.width = Math.max(0, Math.min(100, p * 100)) + '%';
  }
}

function grow(dt) {
  const planterLv = data.equipment?.planter || 0;
  const solarMul = currentSolarStage(data).stage.growthMul || 1;
  const speedBonus = (1 + (planterLv >= 4 ? .35 : 0)) * (data.estate?.aqueduct ? 1.2 : 1) * solarMul;
  const dryRate = data.estate?.aqueduct ? .0015 : .003;
  cells.forEach((c, i) => {
    if (c.state !== 'growing') return;
    const prevStep = Math.floor(c.growth * 48);
    if (weather === 'rain' && c.playerSown) {
      collect('rainArrival');
      if (!c.tended) { c.tended = true; data.stats.watered++; }
    }
    const changed = stepCellGrowth(c, dt, { weather, speedBonus, dryRate });
    // 仅跨过 48 级离散拔高档位或成熟瞬间才刷新实例缓冲
    if (changed || Math.floor(c.growth * 48) !== prevStep) farm.refreshCell(i);
    if (changed && c.playerSown && !grow.announced) { grow.announced = true; toast('得雨灌浆，亲手种下的新麦/新秧成熟了！', 'wheat', 4500); }
  });
}



loadPolyfork(scene, (done, total) => {
  $('load-status').innerHTML = `加载田野与司农基地 ${Math.round(done / total * 100)}%`;
}, { planting: world.planting, light, maxAnisotropy: renderer.capabilities?.getMaxAnisotropy?.() || 4, colliders: world.colliders, groundHeight: world.groundHeight }).then(assets => {
  assetScene = assets;
  tractor = assets.tractor; wheels = assets.wheels; steering = assets.steering;
  gears = [];
  tractor?.traverse(node => {
    const m = /^gear-(\d+)$/.exec(node.name);
    if (m) gears.push({ node, ratio: 1 / Math.max(6, Number(m[1])), dir: Number(m[1]) % 2 ? 1 : -1 });
  });
  if (!tractor) {
    tractor = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, .9, 2.4), new THREE.MeshStandardMaterial({ color: '#ac6042', roughness: 1 }));
    body.position.y = 1; tractor.add(body); tractor.position.set(PARK.x, 0, PARK.z); scene.add(tractor);
  }
  tractor.add(tractorSeatAnchor);
  if (assets.farmer) {
    if (assets.farmer.nativeRig) assets.farmer.onFootstep = () => { if (playing && mode === 'third') footfall(); };
    for (const old of [...farmer.children]) old.visible = false;
    // GLB 模型正面朝向 +Z，需翻转 Math.PI 与 player.yaw (-Z) 对齐
    assets.farmer.root.rotation.y = Math.PI;
    farmer.add(assets.farmer.root);
    if (assets.farmer.spine2) {
      bambooBackpack = createBambooBackpack({
        fitted: Boolean(assets.farmer.nativeRig),
        meshTemplate: assets.templates?.['song-bamboo-backpack'] || null,
      });
      assets.farmer.spine2.add(bambooBackpack.root);
    }
    if (assets.farmer.hand) {
      assets.farmer.hand.add(tpToolSocket);
      if (assets.farmer.nativeRig) {
        tpToolSocket.position.set(.012, .085, .026);
        tpToolSocket.rotation.set(Math.PI * .52, .12, -Math.PI * .42);
      } else {
        tpToolSocket.position.set(-.05, 0, .02);
        tpToolSocket.rotation.set(Math.PI / 2, .22, Math.PI / 2);
      }
    }
    refreshHandEquipment();
  }
  world.bindTemplates?.(assets.templates);
  drones.attachTemplates(assets.templates);
  wildlife.bindActors(assets);
  craftScene.attachAssets?.(assets);
  fieldProps.attachTractor(tractor, assets.templates?.['cargo-trailer-213847'] || null);
  ready = true; $('start-btn').disabled = false; $('intro-tour').disabled = false;
  $('load-status').textContent = assets.failures.length ? '田野就绪（部分装饰用备用造型）' : '';
}).catch(err => {
  console.error('Asset initialization error:', err);
  ready = true; $('start-btn').disabled = false; $('load-status').textContent = '田野已就绪';
  $('intro-tour').disabled = false;
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const frameTime = clock.getDelta(), dt = Math.min(frameTime, .08);
  if (document.hidden) return;
  if (modalKind && modalKind !== 'workshop' && modalKind !== 'craft' && !modalNeedsFrame) return;
  modalNeedsFrame = false;
  elapsed += dt;
  if (modalKind === 'workshop') {
    workshopShowcase.step(dt);
    return;
  }
  if (modalKind === 'craft') {
    if (playing) {
      data.time += dt;
      const previousWeather = weather;
      atmosphere.update(dt);
      craftModals.tickCraftModal(dt, weather !== previousWeather);
    }
    return;
  }
  adaptQuality(frameTime);

  const active = playing && !modalKind && !photoMode && !introFlight && !timelapse;
  rainWarnCooldown = Math.max(0, rainWarnCooldown - dt);
  if (pettingTimer > 0) pettingTimer = Math.max(0, pettingTimer - dt);
  if (interactTimer > 0) { interactTimer = Math.max(0, interactTimer - dt); if (interactTimer <= 0) interactKind = ''; }
  if (active) {
    data.time += dt; saveClock += dt; backupClock = Math.max(0, backupClock - dt); growClock += dt; uiClock += dt;
    atmosphere.update(dt);
    watchLodging();
    actionCooldown = Math.max(0, actionCooldown - dt); noActionCooldown = Math.max(0, noActionCooldown - dt); workSoundTimer = Math.max(0, workSoundTimer - dt);
    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) comboCount = 0; }
    movePlayer(dt);
    if (npcDialog) {
      const nPos = npcWorldPos(npcDialog.id), pPos = actorPosition();
      if (!nPos || Math.hypot(pPos.x - nPos.x, pPos.z - nPos.z) > 6.5) closeNpcDialog();
    }
    stationDock.tick(dt);

    const usingStation = updateStation(dt);
    const held = pointerDown || keys.has('KeyE') || keys.has('Space') || forcedWork;
    if (held && !usingStation) work(targetPoint(), true, dt);
    else if (!held) workFeedback = { progress: 0, label: '', active: 0 };

    // 常驻被动磁吸聚穗（玩家自身 + 阿禾随行时阿禾身边同步产生副拾穗圈）
    const magnetPt = mode === 'drive' && tractor ? tractor.position : (mode === 'walk' || mode === 'third') ? player.position : targetPoint();
    if (magnetPt) {
      const magRes = workEngine.magnetSweep(data, magnetPt, mode, dt);
      if (magRes.events.length) applyEvents(magRes.events, magRes.changed);
    }
    if (wildlife.dogFollowing()) {
      const dogPos = wildlife.getDogPosition();
      const dogRes = workEngine.magnetSweep(data, dogPos, mode, dt);
      if (dogRes.events.length) applyEvents(dogRes.events, dogRes.changed);
    }

    if (weather === 'rain') { data.water = Math.min(100, data.water + dt * 5); saveDirty = true; }
    const made = finishCompost(data);
    if (made) { audio.play('compost'); toast(`${made} 份草木甘露肥熟成！`, 'soil', 4200); saveDirty = true; }
    const craftDone = finishCraftBatches(data);
    if (craftDone.dried > 0) {
      grantStamp('sunDryFragrance');
      checkFarmStamps();
      audio.play('card');
      const dName = CRAFT_GOODS[craftDone.driedGood]?.name || '晴晒香谷';
      toast(`丰穗晒场出晒 · ${dName} +${craftDone.dried}！`, 'wheat', 4200);
      saveDirty = true;
      updateHUD();
    }
    if (craftDone.brewed > 0) {
      audio.play('plum');
      const bName = CRAFT_GOODS[craftDone.brewedGood]?.name || '煮梅酿酒礼盒';
      toast(`梅竹茶寮精制成礼 · ${bName} +${craftDone.brewed}！`, 'sunset', 4200);
      saveDirty = true;
      updateHUD();
    }
    if (growClock > .35) { grow(growClock); growClock = 0; }
    if (saveClock > 12) { saveGame(); saveClock = 0; }
    if (uiClock > .35) { checkProgress(); uiClock = 0; }

    withDronesBlindToLodged(() => drones.update(dt, elapsed, data, weather, player.position));
    phenology.update(dt, elapsed, actorPosition(), light.fhNight.value, weather, data.pentadStage || 0);
    const timingEvents = drones.popTimingEvents();
    if (timingEvents.length && data.time - lastTimingFloatAt >= 1.8) {
      const ev = timingEvents.find(e => e.type === 'rushHarvest') || timingEvents[0];
      const point = new THREE.Vector3(ev.x, 0, ev.z);
      if (ev.type === 'rushHarvest') {
        const total = timingEvents.filter(e => e.type === 'rushHarvest').reduce((r, e) => ({ rushGrain: r.rushGrain + e.rushGrain, rushBonusCoins: r.rushBonusCoins + e.rushBonusCoins }), { rushGrain: 0, rushBonusCoins: 0 });
        showRushReward(total, point);
      } else floating(point, `时雨丰秧 · 生长 +${Math.round((FARM_TIMING_SPEC.rainRiceGrowthMultiplier - 1) * 100)}%`, 'is-rain-bonus');
      lastTimingFloatAt = data.time;
    }
  } else {
    $('station-prompt').hidden = true; $('action-feedback').hidden = true;
  }

  if (playing && photoMode && !modalKind) movePlayer(dt);

  if (!active) atmosphere.update(dt);
  if (timelapse) stepTimelapse(dt);
  const droneStates = drones.getStates();
  world.update(dt, elapsed, atmosphere.getRainVisualAmt(), droneStates, data.estate, data);
  wildlife.update(dt, elapsed, { playerPos: actorPosition(), weather, playing, night: light.fhNight.value, pentadStage: data.pentadStage || 0 });
  const hideWorldLabels = recordingMode || Boolean(directorReel) || photoMode || Boolean(timelapse) || Boolean(scrollTour) || document.body.classList.contains('cinema-clean');
  craftScene.update(dt, elapsed, data, weather, actorPosition(), camera, hideWorldLabels);
  globalGarden.update(data.garden, elapsed, actorPosition());
  for (const ev of wildlife.popEvents()) {
    if (ev === 'egretStartle') grantStamp('egretStartle');
    if (ev === 'dogShake') {
      const dp = wildlife.getDogPosition();
      if (dp) { tmpDest.set(dp.x, dp.y + .45, dp.z); burst(tmpDest, 'water', 6); }
    }
  }

  if (directorReel) stepDirectorReel(dt);
  if (scrollTour) stepScrollTour(dt);
  if (waypoint && playing && !hideWorldLabels && !introFlight && !scrollTour) {
    beaconGroup.visible = true;
    beaconGroup.position.set(waypoint.x, Math.max(0, world.groundHeight(waypoint.x, waypoint.z)), waypoint.z);
    beaconBeam.material.uniforms.uTime.value = elapsed;
  } else {
    beaconGroup.visible = false;
  }

  updateCamera(dt);
  if (playing && !photoMode && !modalKind) {
    let sc = 0;
    const pushStamp = (x, z, r, strength, dx, dz) => {
      if (sc >= 8) return;
      const s = trailStamps[sc++];
      s.x = x; s.z = z; s.r = r; s.strength = strength; s.dx = dx; s.dz = dz;
    };
    if (mode === 'walk' || mode === 'third') {
      const pdx = player.position.x - prevPlayerXZ.x;
      const pdz = player.position.z - prevPlayerXZ.y;
      prevPlayerXZ.set(player.position.x, player.position.z);
      const movingP = Math.hypot(pdx, pdz) > .001;
      pushStamp(player.position.x, player.position.z, .74, movingP ? .84 : .62, pdx * 20, pdz * 20);
    } else {
      prevPlayerXZ.set(player.position.x, player.position.z);
    }
    if (tractor) {
      const tyaw = tractor.rotation.y;
      const fwdX = -Math.sin(tyaw), fwdZ = -Math.cos(tyaw);
      const rightX = Math.cos(tyaw), rightZ = -Math.sin(tyaw);
      const spdSign = tractorSpeed >= 0 ? 1 : -1;
      const movF = Math.min(1, Math.abs(tractorSpeed) / 1.4);
      const trkStr = .72 + .28 * movF;
      const dirX = fwdX * spdSign * movF, dirZ = fwdZ * spdSign * movF;
      // Left & right tractor wheels + undercarriage sweep
      pushStamp(tractor.position.x - rightX * .74, tractor.position.z - rightZ * .74, .60, trkStr, dirX, dirZ);
      pushStamp(tractor.position.x + rightX * .74, tractor.position.z + rightZ * .74, .60, trkStr, dirX, dirZ);
      pushStamp(tractor.position.x + fwdX * .35, tractor.position.z + fwdZ * .35, .72, .56 * trkStr, dirX, dirZ);
      // Articulated trailer left & right wheels (only while hitched)
      if (fieldProps.isTrailerAttached()) {
        fieldProps.getTrailerWorldPos(trailTrailerPos);
        const hdx = trailTrailerPos.x - tractor.position.x;
        const hdz = trailTrailerPos.z - tractor.position.z;
        const hLen = Math.hypot(hdx, hdz);
        if (hLen > .25) {
          const tFwdX = -hdx / hLen, tFwdZ = -hdz / hLen;
          const tRightX = -tFwdZ, tRightZ = tFwdX;
          const tDirX = tFwdX * spdSign * movF, tDirZ = tFwdZ * spdSign * movF;
          pushStamp(trailTrailerPos.x - tRightX * .66, trailTrailerPos.z - tRightZ * .66, .54, .92 * trkStr, tDirX, tDirZ);
          pushStamp(trailTrailerPos.x + tRightX * .66, trailTrailerPos.z + tRightZ * .66, .54, .92 * trkStr, tDirX, tDirZ);
        }
      }
    }
    const dogPos = wildlife.getDogPosition?.();
    if (dogPos) {
      const ddx = prevDogValid ? dogPos.x - prevDogXZ.x : 0;
      const ddz = prevDogValid ? dogPos.z - prevDogXZ.y : 0;
      prevDogXZ.set(dogPos.x, dogPos.z);
      prevDogValid = true;
      pushStamp(dogPos.x, dogPos.z, .44, .62, ddx * 24, ddz * 24);
    }
    cropTrail.update(dt, trailStamps, sc);
  }
  farm.update(elapsed, camera);
  updateCursor();
  updateVehiclePrompt();
  workEffects.step(dt);

  fieldProps.setGathering(null, null, false);
  fieldProps.update(dt, elapsed, {
    camera, data, tractorSpeed, tractorWorking: active && mode === 'drive' && (pointerDown || keys.has('KeyE') || keys.has('Space') || forcedWork),
    trailerCapacity: cargoCapacity(data, 'drive'), groundHeight: world.groundHeight,
    station: hideWorldLabels ? null : activeStation?.id, playing: playing && !hideWorldLabels, waypoint: !playing || hideWorldLabels ? null : waypoint,
  });

  const orbitMoving = mode === 'orbit' && workFeedback.active > 0 && farmer.position.distanceToSquared(player.position) > 1.3;
  assetScene?.update?.(dt, elapsed, {
    player: player.position, playerYaw: player.yaw,
    working: active && workFeedback.active > 0 && mode === 'orbit',
    farmerMoving: orbitMoving,
    farmerAction: (mode === 'third' || mode === 'walk') ? (isMovingFrame ? (isSprinting ? 'Run' : 'Walk') : 'Idle') : (orbitMoving ? 'Walk' : 'Idle'),
    farmerSpeed: dt > 1e-5 ? walkDistanceFrame / dt : 0,
    workLean: farmerWorkLean,
    turnLean: farmerTurnLean,
    mode, tool, swingPhase, swingActive, steerInput: tractorSteer, petPhase: pettingTimer > 0 ? 1 - pettingTimer / 2.1 : 0, interactKind: interactTimer > 0 ? interactKind : '', interactPhase: interactTimer > 0 ? 1 - interactTimer / interactDur : 0, carrying: cargoTotal(data.pack), camera,
    waterActive: active && ((tool === 'water' && workFeedback.active > 0) || (activeStation?.type === 'water' && stationHold > 0)),
    station: activeStation?.id, tractorSpeed, groundHeight: world.groundHeight,
    wildlifeActive: true,
  });

  if (playing && !photoMode && !modalKind && !recordingMode && !introFlight) {
    circularMinimap.render({
      cells, data, mode, player, orbit, tractor, waypoint,
      drones: droneStates, dogPos: wildlife.getDogPosition(),
      visitors: craftScene.getVisitorPositions(), caravanPos: craftScene.caravanPos, elapsed,
    });
  }

  if (playing && !modalKind) {
    const pos = actorPosition();
    const dx = 25.2 - pos.x, dz = 5.7 - pos.z;
    const dist = Math.hypot(dx, dz);
    const prox = Math.max(0, 1 - dist / 28);
    const yaw = mode === 'drive' && tractor ? tractor.rotation.y : player.yaw;
    const relX = Math.cos(yaw) * dx + Math.sin(yaw) * dz;
    const pan = THREE.MathUtils.clamp(relX / Math.max(4, dist), -1, 1);
    audio.setStreamProximity(prox * prox * .11, pan);
    audio.updateTractorEngine(dt, {
      active: mode === 'drive' && !photoMode,
      throttle: tractorThrottle,
      speed: tractorSpeed,
      maxSpeed: 9.0 + (data.equipment?.tractor || 0) * .8,
      working: active && mode === 'drive' && (pointerDown || keys.has('KeyE') || keys.has('Space') || forcedWork),
    });
    const wAudio = timelapse ? { preRain: false, cloudiness: light.fhCloud.value } : sampleWeatherAt(data.time, data.rainUntil);
    audio.update(dt, elapsed, { night: light.fhNight.value, solarStage: currentSolarStage(data).index, preRain: wAudio.preRain, cloudiness: wAudio.cloudiness });
  } else {
    audio.updateTractorEngine(dt, { active: false });
  }

  let anyParticles = false;
  for (let i = 0; i < particleCount; i++) {
    const p = particleInfo[i];
    if (p.life > 0) {
      anyParticles = true;
      p.life -= dt;
      const dragMul = Math.exp(-dt * p.drag);
      p.vx *= dragMul; p.vz *= dragMul;
      p.vy -= dt * p.grav;
      particlePositions[i * 3] += p.vx * dt;
      particlePositions[i * 3 + 1] += p.vy * dt;
      particlePositions[i * 3 + 2] += p.vz * dt;
      particleRot[i] += p.spin * dt;
      if (p.life <= 0) {
        particlePositions[i * 3 + 1] = -1000;
        particleLife[i] = 0;
      } else {
        particleLife[i] = p.life / p.maxLife;
      }
    }
  }
  if (anyParticles) {
    particleGeo.attributes.position.needsUpdate = true;
    particleGeo.attributes.aLife.needsUpdate = true;
    particleGeo.attributes.aRot.needsUpdate = true;
  }
  grade.render(scene, camera, elapsed, light.fhSun.value);
}
animate();
