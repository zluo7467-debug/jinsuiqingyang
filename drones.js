import * as THREE from 'three';
import { BASE_HUB_BOUNDS, DRONE_PADS, STATIONS } from './map.js';
import { farmerRank as getRank } from './rules.js';
import { markRicePlanting, rewardRushDelivery } from './farm-timing.js';
import { createVolumetricBeamMaterial, createSoftRingMaterial } from './field-shaders.js';

/**
 * 基地植保无人机编队系统：
 * - seeder    (青苗一号): 自动起飞播撒麦种与青秧
 * - nectar    (甘露二号): 自动水肥雾化巡航润泽催熟
 * - harvester (金穗三号): 自动采收成熟作物，满载返航倾卸入千石交割仓
 * 支持战术防区偏好 (auto / wheat / rice / near)、巡航节奏 (normal / turbo)、屋顶避障与侧倾飞行。
 */
export function createDroneFleet({ scene, cells, farm, fieldProps, workEffects, audio }) {
  const root = new THREE.Group();
  root.name = 'Agri Drone Fleet';
  scene.add(root);

  const granary = STATIONS.find(s => s.id === 'granary') || { x: 14.2, z: -16.5 };
  const granaryDrop = new THREE.Vector3(granary.x, 1.4, granary.z);
  const padMap = Object.fromEntries(DRONE_PADS.map(p => [p.id, p]));
  const beamColors = { seeder: '#7ef2c8', nectar: '#70d8ff', harvester: '#ffd56b' };
  const names = { seeder: '青苗一号', nectar: '甘露二号', harvester: '金穗三号' };

  const timingEvents = [];
  const tmpDir = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  function buildFallbackMesh(kind) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(.32, .36, .16, 8),
      new THREE.MeshStandardMaterial({ color: kind === 'harvester' ? '#d49d46' : kind === 'nectar' ? '#4d9db8' : '#539e7a', metalness: .35, roughness: .42 }),
    );
    hull.castShadow = true;
    g.add(hull);
    const rotMat = new THREE.MeshBasicMaterial({ color: '#eef7fa', transparent: true, opacity: .75, side: THREE.DoubleSide });
    for (const [rx, rz] of [[-.38, -.38], [.38, -.38], [-.38, .38], [.38, .38]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.06, .04, .54), new THREE.MeshStandardMaterial({ color: '#334047' }));
      arm.position.set(rx * .5, .02, rz * .5);
      arm.rotation.y = Math.atan2(rx, rz);
      g.add(arm);
      const rotor = new THREE.Mesh(new THREE.RingGeometry(.04, .22, 12), rotMat);
      rotor.name = `rotor-${rx < 0 ? 'l' : 'r'}`;
      rotor.rotation.x = -Math.PI / 2;
      rotor.position.set(rx, .1, rz);
      g.add(rotor);
    }
    return g;
  }

  function createUnit(kind) {
    const pad = padMap[kind];
    const wrapper = new THREE.Group();
    wrapper.position.set(pad.x, pad.y + .18, pad.z);
    wrapper.visible = false;
    root.add(wrapper);

    const beamGeo = new THREE.ConeGeometry(1.22, 3.9, 24, 1, true);
    beamGeo.translate(0, -1.95, 0);
    const beamMat = createVolumetricBeamMaterial(beamColors[kind], {
      opacity: .42, speed: -2.4, fresnelPow: 1.45, bottomFade: .24, topFade: .22, streakScale: 9.0, streakStrength: .42,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    const haloGeo = new THREE.PlaneGeometry(2.65, 2.65);
    haloGeo.rotateX(-Math.PI / 2);
    const beamHalo = new THREE.Mesh(haloGeo, createSoftRingMaterial(beamColors[kind], {
      opacity: .48, radius: .66, width: .14, innerRadius: .38, innerOpacity: .36, fillOpacity: .16, shimmer: .22, blending: THREE.AdditiveBlending,
    }));
    beamHalo.position.y = -3.72;
    beam.add(beamHalo);
    beam.visible = false;
    wrapper.add(beam);

    return {
      id: kind,
      name: names[kind],
      pad,
      wrapper,
      model: null,
      rotors: [],
      beam,
      beamHalo,
      mode: 'parked', // parked | charging | fly | work | deliver | return
      battery: 100,
      cargoBatch: 0,
      pendingAnchor: null,
      workTimer: 0,
      chargeTimer: 0,
      targetIdx: -1,
      targetPos: new THREE.Vector3(pad.x, pad.y + 4.2, pad.z),
      searchCooldown: 0,
    };
  }

  const units = [createUnit('seeder'), createUnit('nectar'), createUnit('harvester')];

  function attachTemplates(templates = {}) {
    for (const u of units) {
      if (u.model) continue;
      const tpl = u.id === 'nectar' ? templates.companionDrone : templates.surveyDrone;
      const mesh = tpl ? tpl.clone(true) : buildFallbackMesh(u.id);
      const scale = u.id === 'nectar' ? 1.55 : .92;
      mesh.scale.setScalar(scale);
      mesh.traverse(n => {
        if (/^rotor/i.test(n.name)) u.rotors.push(n);
      });
      u.model = mesh;
      u.wrapper.add(mesh);
    }
  }

  function overBaseRoof(x, z) {
    return x > BASE_HUB_BOUNDS.minX - 1.5 && x < BASE_HUB_BOUNDS.maxX + 1.5 &&
      z > BASE_HUB_BOUNDS.minZ - 1.5 && z < BASE_HUB_BOUNDS.maxZ + 1.5;
  }

  const candidateCache = new Map();
  let lastCacheTime = -99, lastCacheWeather = '';

  function refreshCandidateCache(time, weather) {
    if (time - lastCacheTime < .8 && weather === lastCacheWeather && candidateCache.size) return;
    lastCacheTime = time;
    lastCacheWeather = weather;
    const seeder = [], nectar = [], harvester = [];
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.state === 'empty') seeder.push(i);
      else if (c.state === 'growing' && (c.wet < .75 || c.fertility < .5)) nectar.push(i);
      else if (c.state === 'ripe' && !(weather === 'rain' && c.kind === 'wheat')) harvester.push(i);
    }
    candidateCache.set('seeder', seeder);
    candidateCache.set('nectar', nectar);
    candidateCache.set('harvester', harvester);
  }

  function pickCell(kind, policy = { target: 'auto' }, playerPos = null, reserved = new Set(), weather = 'sun') {
    const cached = candidateCache.get(kind) || [];
    const all = [], preferred = [];
    const targetMode = policy?.target || 'auto';
    for (const i of cached) {
      if (reserved.has(i)) continue;
      const c = cells[i];
      if (kind === 'harvester' && weather === 'rain' && c.kind === 'wheat') continue;
      const ok = (kind === 'seeder' && c.state === 'empty') ||
        (kind === 'nectar' && c.state === 'growing' && (c.wet < .75 || c.fertility < .5)) ||
        (kind === 'harvester' && c.state === 'ripe');
      if (!ok) continue;
      all.push(i);
      if (targetMode === 'wheat' && c.kind === 'wheat') preferred.push(i);
      else if (targetMode === 'rice' && c.kind === 'rice') preferred.push(i);
      else if (targetMode === 'near' && playerPos && Math.hypot(c.x - playerPos.x, c.z - playerPos.z) < 24) preferred.push(i);
    }
    const pool = preferred.length ? preferred : all;
    if (!pool.length) return -1;
    // 在全候选集均匀抽样，避免始终只扎堆在西北前几行
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function performWork(unit, level, data, weather) {
    const anchor = cells[unit.targetIdx];
    if (!anchor) return false;
    const radius = unit.id === 'seeder' ? (level >= 3 ? 2.1 : level >= 2 ? 1.6 : .8)
      : unit.id === 'nectar' ? (level >= 3 ? 2.5 : level >= 2 ? 1.85 : .9)
      : (level >= 3 ? 2.4 : level >= 2 ? 1.65 : .85);
    const maxBatch = unit.id === 'seeder' ? (level >= 3 ? 3 : level >= 2 ? 2 : 1)
      : unit.id === 'nectar' ? (level >= 3 ? 5 : level >= 2 ? 3 : 1)
      : (level >= 3 ? 4 : level >= 2 ? 2 : 1);

    let done = 0;
    for (let i = 0; i < cells.length && done < maxBatch; i++) {
      const c = cells[i];
      if (Math.hypot(c.x - anchor.x, c.z - anchor.z) > radius) continue;

      if (unit.id === 'seeder' && c.state === 'empty') {
        if (data.seeds <= 0) data.seeds += 12;
        c.state = 'growing';
        c.growth = .035;
        c.wet = c.kind === 'rice' ? .85 : weather === 'rain' ? 1 : .35;
        c.playerSown = true;
        c.tended = false;
        c.rainFed = weather === 'rain';
        markRicePlanting(c, data, weather, { manual: false });
        if (c.timelyRice) timingEvents.push({ type: 'rainPlanting', index: i, x: c.x, z: c.z });
        c.seedProgress = 0;
        if (level >= 3 || data.compost > 0) {
          c.fertility = 1;
          if (level < 3 && data.compost > 0 && ((i + data.stats.sown) % 3 === 0)) data.compost--;
          data.stats.fertilized++;
        }
        data.seeds = Math.max(0, data.seeds - 1);
        data.stats.sown++;
        data.stats.work++;
        if (c.kind === 'rice') { data.stats.transplanted++; if (c.field === 'brook') data.stats.brookPlanted++; }
        farm.refreshCell(i);
        workEffects.play(c, 'seed', 0);
        done++;
      } else if (unit.id === 'nectar' && c.state === 'growing' && (c.wet < .78 || c.fertility < .5)) {
        c.wet = 1;
        if (data.compost > 0 || level >= 2) {
          c.fertility = 1;
          if (level < 2 && data.compost > 0 && ((i + data.stats.watered) % 4 === 0)) data.compost--;
          data.stats.fertilized++;
        }
        if (!c.tended && c.playerSown) data.stats.watered++;
        c.tended = true;
        c.growth = Math.min(c.rainFed ? .95 : .86, c.growth + (level >= 3 ? .08 : .05));
        data.stats.work++;
        farm.refreshCell(i);
        workEffects.play(c, 'water', 0);
        done++;
      } else if (unit.id === 'harvester' && c.state === 'ripe' && !(weather === 'rain' && c.kind === 'wheat')) {
        const yieldGrain = (c.kind === 'rice' ? 4 : 3) + (c.fertility > .5 ? 1 : 0) + (level >= 3 ? 1 : 0);
        const price = getRank(data).price + ((data.estate?.archway || (data.garden?.harvestCourt || 0) >= 3) ? 1 : 0) + (c.kind === 'rice' ? 1 : 0);
        c.state = 'empty'; c.growth = 0; c.wet = 0; c.tended = false; c.rainFed = false;
        c.cutProgress = 0; c.seedProgress = 0; c.fertility = 0; c.dropGrain = 0; c.dropStraw = 0;
        c.timelyRice = false; c.rushHarvestDay = -1; c.rushGrain = 0;
        data.stats.harvested++;
        if (c.playerSown) data.stats.regrown++;
        c.playerSown = false;
        data.seeds += data.seeds < 48 ? 2 : 1;
        data.grain += yieldGrain;
        data.coins = (data.coins || 0) + yieldGrain * price;
        const rush = rewardRushDelivery(data, c.kind === 'wheat' ? yieldGrain : 0, price);
        if (rush.rushGrain > 0) timingEvents.push({ type: 'rushHarvest', index: i, x: c.x, z: c.z, ...rush });
        data.stats.delivered += yieldGrain;
        data.stats.collected += yieldGrain + 1;
        data.straw += 1;
        const ratio = (data.estate?.spiritVat || (data.garden?.teaPavilion || 0) >= 3) ? 1 : 2;
        if (data.straw >= ratio) {
          const comp = Math.floor(data.straw / ratio);
          data.straw -= comp * ratio;
          data.compost += comp;
          data.stats.composted += comp;
        }
        data.stats.work++;
        farm.refreshCell(i);
        fieldProps.refreshCell(i);
        workEffects.play(c, 'harvest', 0);
        unit.cargoBatch++;
        unit.pendingAnchor = c;
        done++;
      }
    }
    if (done > 0) audio.play?.('drone');
    return done > 0;
  }

  function steerTo(u, dest, speed, dt, cruiseLift = true) {
    tmpTarget.copy(dest);
    if (cruiseLift && overBaseRoof(u.wrapper.position.x, u.wrapper.position.z)) {
      tmpTarget.y = Math.max(tmpTarget.y, 7.1);
    }
    tmpDir.copy(tmpTarget).sub(u.wrapper.position);
    const dist = tmpDir.length();
    if (dist > .32) {
      tmpDir.divideScalar(dist);
      u.wrapper.position.addScaledVector(tmpDir, Math.min(dist, speed * dt));
      const targetYaw = Math.atan2(tmpDir.x, tmpDir.z);
      const diff = Math.atan2(Math.sin(targetYaw - u.wrapper.rotation.y), Math.cos(targetYaw - u.wrapper.rotation.y));
      u.wrapper.rotation.y += diff * (1 - Math.exp(-dt * 6.5));
      u.wrapper.rotation.z = THREE.MathUtils.clamp(-diff * .55, -.34, .34);
      u.wrapper.rotation.x = THREE.MathUtils.damp(u.wrapper.rotation.x, .16, 6, dt);
      return false;
    }
    u.wrapper.rotation.z = THREE.MathUtils.damp(u.wrapper.rotation.z, 0, 8, dt);
    return true;
  }

  function update(dt, time, data, weather = 'sun', playerPos = null) {
    refreshCandidateCache(time, weather);
    const levels = data.drones || { seeder: 0, nectar: 0, harvester: 0 };
    const policy = data.dronePolicy || { target: 'auto', pace: 'normal' };
    const turbo = policy.pace === 'turbo';
    const paceSpeed = turbo ? 1.35 : 1;
    const paceDrain = turbo ? 1.38 : 1;
    const reserved = new Set(units.map(u => u.targetIdx).filter(i => i >= 0));

    for (const u of units) {
      const level = levels[u.id] || 0;
      if (level <= 0) {
        u.wrapper.visible = false;
        u.mode = 'parked';
        u.targetIdx = -1;
        continue;
      }
      if (!u.model) attachTemplates();
      u.wrapper.visible = true;

      const spinning = u.mode !== 'charging';
      if (spinning) {
        for (const r of u.rotors) r.rotation.y += dt * (turbo ? 46 : 36);
      }

      const speed = (6.8 + level * 2.1) * (weather === 'rain' ? .85 : 1) * paceSpeed;
      const cruiseY = 4.2 + (u.id === 'nectar' ? .6 : u.id === 'harvester' ? 1.1 : 0);

      if (u.mode === 'parked') {
        u.mode = 'charging';
        u.chargeTimer = .8;
      } else if (u.mode === 'charging') {
        u.beam.visible = false;
        tmpTarget.set(u.pad.x, u.pad.y + .18, u.pad.z);
        u.wrapper.position.lerp(tmpTarget, 1 - Math.exp(-dt * 6));
        u.wrapper.rotation.x = THREE.MathUtils.damp(u.wrapper.rotation.x, 0, 6, dt);
        u.wrapper.rotation.z = THREE.MathUtils.damp(u.wrapper.rotation.z, 0, 6, dt);
        u.chargeTimer -= dt;
        u.battery = Math.min(100, u.battery + dt * 28);
        if (u.chargeTimer <= 0 && u.battery >= 98) {
          u.searchCooldown -= dt;
          if (u.searchCooldown <= 0) {
            const idx = pickCell(u.id, policy, playerPos, reserved, weather);
            if (idx >= 0) {
              u.targetIdx = idx;
              reserved.add(idx);
              const c = cells[idx];
              u.targetPos.set(c.x, cruiseY, c.z);
              u.mode = 'fly';
            } else {
              u.searchCooldown = 1.6;
            }
          }
        }
      } else if (u.mode === 'fly') {
        u.beam.visible = false;
        u.battery = Math.max(0, u.battery - dt * 2.2 * paceDrain);
        if (steerTo(u, u.targetPos, speed, dt, true)) {
          u.mode = 'work';
          u.workTimer = Math.max(.24, (.62 - level * .11) / paceSpeed);
        }
      } else if (u.mode === 'work') {
        u.beam.visible = true;
        u.beam.material.uniforms.uTime.value = time;
        u.beamHalo.material.uniforms.uTime.value = time;
        u.beam.scale.set(.92 + Math.sin(time * 7) * .06, 1, .92 + Math.sin(time * 7) * .06);
        u.wrapper.rotation.x = THREE.MathUtils.damp(u.wrapper.rotation.x, 0, 8, dt);
        u.wrapper.rotation.z = THREE.MathUtils.damp(u.wrapper.rotation.z, 0, 8, dt);
        u.wrapper.position.y = cruiseY + Math.sin(time * 4) * .08;
        u.workTimer -= dt;
        if (u.workTimer <= 0) {
          performWork(u, level, data, weather);
          u.beam.visible = false;
          u.battery = Math.max(0, u.battery - 9 * paceDrain);
          u.targetIdx = -1;
          if (u.id === 'harvester' && u.cargoBatch >= 3) {
            u.targetPos.set(granary.x, 3.8, granary.z);
            u.mode = 'deliver';
          } else if (u.battery <= 12) {
            u.mode = 'return';
            u.targetPos.set(u.pad.x, cruiseY, u.pad.z);
          } else {
            const nextIdx = pickCell(u.id, policy, playerPos, reserved, weather);
            if (nextIdx >= 0) {
              u.targetIdx = nextIdx;
              reserved.add(nextIdx);
              const c = cells[nextIdx];
              u.targetPos.set(c.x, cruiseY, c.z);
              u.mode = 'fly';
            } else if (u.id === 'harvester' && u.cargoBatch > 0) {
              u.targetPos.set(granary.x, 3.8, granary.z);
              u.mode = 'deliver';
            } else {
              u.mode = 'return';
              u.targetPos.set(u.pad.x, cruiseY, u.pad.z);
            }
          }
        }
      } else if (u.mode === 'deliver') {
        u.beam.visible = false;
        if (steerTo(u, u.targetPos, speed, dt, false)) {
          u.cargoBatch = 0;
          if (u.pendingAnchor) {
            fieldProps.pickup({ x: granary.x, z: granary.z - .4 }, 'grain', 4, granaryDrop);
          }
          audio.play?.('unload');
          if (u.battery <= 16) {
            u.mode = 'return';
            u.targetPos.set(u.pad.x, cruiseY, u.pad.z);
          } else {
            const nextIdx = pickCell(u.id, policy, playerPos, reserved, weather);
            if (nextIdx >= 0) {
              u.targetIdx = nextIdx;
              reserved.add(nextIdx);
              const c = cells[nextIdx];
              u.targetPos.set(c.x, cruiseY, c.z);
              u.mode = 'fly';
            } else {
              u.mode = 'return';
              u.targetPos.set(u.pad.x, cruiseY, u.pad.z);
            }
          }
        }
      } else if (u.mode === 'return') {
        u.beam.visible = false;
        tmpTarget.set(u.pad.x, u.pad.y + .22, u.pad.z);
        const nearPad = Math.hypot(u.wrapper.position.x - u.pad.x, u.wrapper.position.z - u.pad.z) < 2.2;
        if (steerTo(u, tmpTarget, speed, dt, !nearPad)) {
          u.mode = 'charging';
          u.chargeTimer = Math.max(2.0, 4.8 - level * .8);
        }
      }
    }
  }

  function getStates() {
    return units.map(u => ({
      id: u.id,
      name: u.name,
      active: u.wrapper.visible,
      mode: u.mode,
      battery: Math.round(u.battery),
      x: u.wrapper.position.x,
      y: u.wrapper.position.y,
      z: u.wrapper.position.z,
    }));
  }

  return { attachTemplates, update, getStates, popTimingEvents() { return timingEvents.splice(0); } };
}
