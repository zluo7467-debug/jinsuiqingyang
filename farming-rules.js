// Core farming simulation, work engine, station actions, rain exposure, lodging, and dial fast-forward.
import { fieldAt } from './map.js';
import { FARM_TIMING_SPEC, markRushCut, takeRushDrops, addRushCargo, takeRushCargo, rewardRushDelivery, markRicePlanting, ensureFarmTiming, lodgeRatioAt, willLodge, fullWheatYield, lodgedYield } from './farm-timing.js';
import { sampleWeatherAt, currentSolarStage } from './progression.js';
import { WATERER_SPECS, watererSpec, waterCostFor, waterBoostFor, GRAND_GATHER_SPEC } from './catalogs.js';
import { cargoFor, cargoTotal, cargoCapacity, farmerRank, finishCraftBatches } from './craft-economy.js';

export function sweepAllDrops(data, cells, mode = 'third') {
  if (!data.upgrades?.includes('grandGather')) {
    return { ok: false, reason: `尚未购习秘技【万穗归仓】（需 ${GRAND_GATHER_SPEC.grain} 粮 + ${GRAND_GATHER_SPEC.coins} 通宝）`, changed: [] };
  }
  const cargo = cargoFor(data, mode);
  const cap = cargoCapacity(data, mode);
  let totalGrain = 0, totalStraw = 0, packAdded = 0, depotGrain = 0, depotStraw = 0, rushDepotGrain = 0;
  const changed = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if ((c.dropGrain || 0) <= 0 && (c.dropStraw || 0) <= 0) continue;
    const g = c.dropGrain || 0, s = c.dropStraw || 0;
    const rushGrain = takeRushDrops(c, data, g);
    c.dropGrain = 0;
    c.dropStraw = 0;
    totalGrain += g;
    totalStraw += s;
    const spaceG = Math.max(0, cap - cargoTotal(cargo));
    const toPackG = Math.min(spaceG, g);
    cargo.grain += toPackG;
    const rushToPack = Math.min(toPackG, rushGrain);
    addRushCargo(data, mode, rushToPack);
    rushDepotGrain += rushGrain - rushToPack;
    packAdded += toPackG;
    depotGrain += (g - toPackG);
    const spaceS = Math.max(0, cap - cargoTotal(cargo));
    const toPackS = Math.min(spaceS, s);
    cargo.straw += toPackS;
    packAdded += toPackS;
    depotStraw += (s - toPackS);
    changed.push(i);
  }
  if (!changed.length) {
    return { ok: false, empty: true, reason: '当前田间没有散落的麦穗或稻束。', changed: [] };
  }
  data.stats.collected = (data.stats.collected || 0) + totalGrain + totalStraw;
  let coinsEarned = 0, compostMade = 0;
  let rushReward = { rushGrain: 0, rushBonusCoins: 0 };
  if (depotGrain > 0 || depotStraw > 0) {
    const price = farmerRank(data).price + ((data.estate?.archway || (data.garden?.harvestCourt || 0) >= 3) ? 1 : 0);
    coinsEarned = depotGrain * price;
    data.grain += depotGrain;
    data.coins = (data.coins || 0) + coinsEarned;
    rushReward = rewardRushDelivery(data, rushDepotGrain, price);
    coinsEarned += rushReward.rushBonusCoins;
    data.straw = (data.straw || 0) + depotStraw;
    data.stats.delivered = (data.stats.delivered || 0) + depotGrain;
    const ratio = (data.estate?.spiritVat || (data.garden?.teaPavilion || 0) >= 3) ? 1 : 2;
    if (data.straw >= ratio) {
      compostMade = Math.floor(data.straw / ratio);
      data.straw -= compostMade * ratio;
      data.compost = (data.compost || 0) + compostMade;
      data.stats.composted = (data.stats.composted || 0) + compostMade;
    }
  }
  return {
    ok: true,
    totalGrain,
    totalStraw,
    packAdded,
    depotGrain,
    ...rushReward,
    coinsEarned,
    compostMade,
    changed,
  };
}

export function moldDropsOnRain(cells) {
  const withDrops = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if ((c.dropGrain || 0) > 0 || (c.dropStraw || 0) > 0) withDrops.push(i);
  }
  if (!withDrops.length) return { changed: [], lostGrain: 0, lostStraw: 0 };
  const changed = [];
  let lostGrain = 0, lostStraw = 0;
  if (withDrops.length === 1) {
    const idx = withDrops[0], c = cells[idx];
    const lg = Math.ceil((c.dropGrain || 0) * .5);
    const ls = Math.ceil((c.dropStraw || 0) * .5);
    c.dropGrain = Math.max(0, (c.dropGrain || 0) - lg);
    c.dropStraw = Math.max(0, (c.dropStraw || 0) - ls);
    lostGrain += lg;
    lostStraw += ls;
    changed.push(idx);
  } else {
    for (let k = 0; k < withDrops.length; k++) {
      const idx = withDrops[k], c = cells[idx];
      if (k % 2 === 0) {
        lostGrain += c.dropGrain || 0;
        lostStraw += c.dropStraw || 0;
        c.dropGrain = 0;
        c.dropStraw = 0;
        changed.push(idx);
      } else if (withDrops.length % 2 === 1 && k === withDrops.length - 1) {
        const lg = Math.floor((c.dropGrain || 0) * .5);
        if (lg > 0) {
          c.dropGrain -= lg;
          lostGrain += lg;
          changed.push(idx);
        }
      }
    }
  }
  for (const index of changed) cells[index].rushGrain = Math.min(cells[index].rushGrain || 0, cells[index].dropGrain || 0);
  return { changed, lostGrain, lostStraw };
}

export function settleRainExposure(data, cells, weather) {
  const active = weather === 'rain';
  const previous = data.rainMoldActive === true;
  const lodgePrevious = data.rainLodgeActive === true;
  data.rainMoldActive = active;
  data.rainLodgeActive = active;
  const mold = active && !previous ? moldDropsOnRain(cells) : { changed: [], lostGrain: 0, lostStraw: 0 };
  if (!active || lodgePrevious) return { ...mold, lodged: 0, lodgedLost: 0, ratio: 0 };
  const at = Math.max(0, Number(data.time) || 0);
  const ratio = lodgeRatioAt(at);
  const lodge = lodgeRipeWheat(cells, Math.floor(at / 420), ratio);
  const timing = ensureFarmTiming(data);
  timing.lodgedCells += lodge.lodged;
  timing.lodgedGrainLost += lodge.lostGrain;
  return { ...mold, changed: [...new Set([...mold.changed, ...lodge.changed])], lodged: lodge.lodged, lodgedLost: lodge.lostGrain, ratio };
}

// 起雨那一刻仍在田里的熟麦，按比例成片倒伏：产量降到约四成，且不再有抢收加成。
export function lodgeRipeWheat(cells, day, ratio = lodgeRatioAt(day * 420)) {
  const changed = [];
  let lodged = 0, lostGrain = 0;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.kind !== 'wheat' || c.state !== 'ripe' || c.lodged) continue;
    if (!willLodge(c, day, ratio)) continue;
    const full = fullWheatYield(c);
    c.lodged = true;
    c.cutProgress = 0;
    lodged++;
    lostGrain += full - lodgedYield(full);
    changed.push(i);
  }
  return { changed, lodged, lostGrain, ratio };
}

export function plumBuffActive(data) {
  return (data.plumBuffUntil || 0) > (data.time || 0);
}

const isFoot = mode => mode === 'walk' || mode === 'third';

export function trailSweep(data, mode, tool, distance) {
  return isFoot(mode) && tool === 'collect' && data.rakeLevel >= 1 && distance > .0001;
}

export function magnetRadius(data, mode) {
  const mag = Math.max(data.rakeLevel || 0, data.equipment?.magnet || 0);
  const plum = plumBuffActive(data) ? 1.5 : 0;
  const wind = data.upgrades.includes('windRake') ? 1.1 : 0;
  if (mode === 'drive') {
    const trk = data.equipment?.tractor || 0;
    return 4.2 + mag * .6 + (trk >= 3 ? 1.4 : 0) + wind + plum;
  }
  return 2.6 + mag * 1.05 + wind + plum;
}

export function toolRadius(data, tool, mode) {
  const eq = data.equipment || { sickle: 0, magnet: 0, planter: 0, waterer: 0, tractor: 0 };
  const plum = plumBuffActive(data) ? .25 : 0;
  if (mode === 'drive') {
    const base = tool === 'collect' ? 3.8 : tool === 'fertilize' ? 2.4 : 2.8;
    return base + eq.tractor * .42 + plum;
  }
  const foot = isFoot(mode);
  if (tool === 'collect') return (data.upgrades.includes('windRake') ? 3.9 : 2.35) + (data.rakeLevel >= 1 ? .75 : 0) + eq.magnet * .95 + plum;
  if (tool === 'harvest') return (foot ? 1.42 : 1.03) + (data.upgrades.includes('longSickle') ? .85 : 0) + eq.sickle * .34 + plum;
  if (tool === 'seed') return (foot ? 1.32 : 1.03) + (data.upgrades.includes('paddyLine') ? 1.2 : data.upgrades.includes('seedPouch') ? .78 : 0) + eq.planter * .32 + plum;
  if (tool === 'water') return WATERER_SPECS[Math.min(4, Math.max(0, eq.waterer || 0, eq.planter || 0))].radius + plum;
  return 1.03 + plum;
}

export function createSpatialIndex(cells) {
  const buckets = new Map(), size = 4;
  cells.forEach((c, i) => {
    const k = `${Math.floor(c.x / size)},${Math.floor(c.z / size)}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(i);
  });
  return (x, z, r) => {
    const found = [];
    for (let iz = Math.floor((z - r) / size); iz <= Math.floor((z + r) / size); iz++) {
      for (let ix = Math.floor((x - r) / size); ix <= Math.floor((x + r) / size); ix++) {
        for (const i of buckets.get(`${ix},${iz}`) || []) {
          const c = cells[i], d = Math.hypot(x - c.x, z - c.z);
          if (d <= r) found.push({ index: i, distance: d });
        }
      }
    }
    return found.sort((a, b) => a.distance - b.distance);
  };
}

export function tractorFieldBlocked(x, z, nextX, nextZ, weather = 'sun') {
  if (weather !== 'rain') return { mired: false, blockX: false, blockZ: false };
  if (fieldAt(x, z, .15)) return { mired: true, blockX: true, blockZ: true };
  return {
    mired: false,
    blockX: Boolean(fieldAt(nextX, z, .55)),
    blockZ: Boolean(fieldAt(x, nextZ, .55)),
  };
}

export function canWork(cell, tool, data, mode, weather = 'sun') {
  if (tool === 'harvest') {
    if (weather === 'rain' && cell.kind === 'wheat') return false;
    return cell.state === 'ripe';
  }
  if (tool === 'collect') return cell.dropGrain + cell.dropStraw > 0 && cargoTotal(cargoFor(data, mode)) < cargoCapacity(data, mode);
  // Seed tool works directly on empty plots even if sheaves have not been vacuumed yet.
  if (tool === 'seed') return cell.state === 'empty' && data.seeds > 0;
  if (tool === 'water') {
    if ((data.water ?? 0) < waterCostFor(data)) return false;
    return cell.state === 'growing' && (!cell.tended || cell.wet < .80 || (cell.fertility < .5 && data.compost > 0));
  }
  return cell.state === 'growing' && cell.fertility < .95 && data.compost > 0;
}

export function workLabel(cell, tool, data, mode, weather = 'sun') {
  if (tool === 'collect' && cargoTotal(cargoFor(data, mode)) >= cargoCapacity(data, mode)) return '背篓已满 · 进基地交割仓按 R 卸货';
  if (!cell) return '将准星对准麦田或秧田';
  if (tool === 'seed' && data.seeds <= 0) return '种袋空了 · 割麦留种或去基地补种';
  if (tool === 'water' && (data.water ?? 0) < waterCostFor(data) && cell.state === 'growing') return '水壶空了 · 到古井或溪闸按 R 补水';
  if (tool === 'fertilize' && data.compost <= 0) return '卸下麦秸自动发酵即得甘露肥';
  if (cell.state === 'ripe') {
    if (tool === 'harvest' && weather === 'rain' && cell.kind === 'wheat') return '雨停可收 · 麦穗湿重待晴开镰';
    if (cell.lodged) return tool === 'harvest' ? '倒伏 · 按住抢收（仅四成）' : '倒伏熟麦 · 按 1 抢收（仅四成）';
    return tool === 'harvest' ? (cell.kind === 'rice' ? '按住快割金稻' : '按住连斩熟麦') : '熟透了 · 按 1 挥镰收割';
  }
  if (cell.dropGrain + cell.dropStraw > 0 && tool === 'collect') return '麦束 · 自动聚拢中';
  if (cell.state === 'empty') return cell.kind === 'rice' ? '空水田 · 按 2 快插青秧' : '空田 · 按 2 带肥播麦';
  const pct = Math.floor(cell.growth * 100);
  const stageName = cell.growth < .35 ? '正在长苗'
    : !cell.rainFed ? '等待雨水滋养'
    : cell.growth < .95 ? '谷粒将熟'
    : '即将金熟';
  if (tool === 'water' && cell.tended && cell.wet >= .9 && (cell.fertility >= .5 || data.compost <= 0)) return `${stageName} ${pct}%（甘露已足）`;
  return `${stageName} ${pct}%${cell.fertility > .5 ? ' · 肥沃' : ''}${cell.wet > .4 ? ' · 湿润' : ''}`;
}

export function createWorkEngine(cells) {
  const nearby = createSpatialIndex(cells);
  const transient = new Map();

  function take(index, data, mode, dt, events, changed, fast = false) {
    const cell = cells[index], cargo = cargoFor(data, mode), space = cargoCapacity(data, mode) - cargoTotal(cargo);
    if (space <= 0 || cell.dropGrain + cell.dropStraw <= 0) return 0;
    const mag = Math.max(data.rakeLevel || 0, data.equipment?.magnet || 0);
    const speedFactor = fast ? .08 : data.upgrades.includes('windRake') ? .12 : (.24 - Math.min(.16, mag * .04));
    const key = `collect:${index}`, time = (transient.get(key) || 0) + dt / Math.max(.05, speedFactor);
    transient.set(key, time);
    if (time < 1) return time;
    const kind = cell.dropGrain > 0 ? 'grain' : 'straw';
    const amount = Math.min(space, kind === 'grain' ? cell.dropGrain : cell.dropStraw);
    if (kind === 'grain') addRushCargo(data, mode, takeRushDrops(cell, data, amount));
    cell[kind === 'grain' ? 'dropGrain' : 'dropStraw'] -= amount;
    cargo[kind] += amount;
    data.stats.collected += amount;
    transient.set(key, 0);
    changed.add(index);
    events.push({ type: 'collect', index, kind, amount });
    return 1;
  }

  // Passive magnetic sweep runs regardless of equipped tool.
  function magnetSweep(data, point, mode, dt) {
    const events = [], changed = new Set();
    if (!point || dt <= 0) return { events, changed: [] };
    const cargo = cargoFor(data, mode);
    if (cargoTotal(cargo) >= cargoCapacity(data, mode)) return { events, changed: [] };
    const r = magnetRadius(data, mode);
    const hits = nearby(point.x, point.z, r);
    let count = 0;
    for (const { index } of hits) {
      const c = cells[index];
      if (c.dropGrain + c.dropStraw <= 0) continue;
      take(index, data, mode, dt * 1.4, events, changed, true);
      if (++count >= 16) break;
    }
    return { events, changed: [...changed] };
  }

  function advance(data, point, options) {
    const { tool, mode, dt, weather = 'sun' } = options;
    const events = [], changed = new Set(), radius = toolRadius(data, tool, mode), near = point ? nearby(point.x, point.z, radius) : [];
    let progress = 0, label = workLabel(near.length ? cells[near[0].index] : null, tool, data, mode, weather), active = 0;
    if (!point || dt <= 0) return { events, changed: [], progress, label, active };

    const eq = data.equipment || { sickle: 0, magnet: 0, planter: 0, waterer: 0, tractor: 0 };
    const wlv = Math.max(eq.waterer || 0, eq.planter || 0);
    const vehicle = mode === 'drive';
    const plumMul = plumBuffActive(data) ? 1.3 : 1;
    const speed = (vehicle && data.upgrades.includes('steadyAxle') ? 1.7 : 1) * (vehicle ? 1 + eq.tractor * .18 : 1) * plumMul;
    const limit = vehicle ? 12 + eq.tractor * 3
      : tool === 'collect' ? 9
      : tool === 'harvest' ? (3 + eq.sickle + (data.upgrades.includes('longSickle') ? 1 : 0))
      : tool === 'seed' ? (3 + eq.planter + (data.upgrades.includes('seedPouch') ? 1 : 0))
      : tool === 'water' ? watererSpec(data).limit
      : 3;

    for (const { index, distance } of near) {
      const c = cells[index];
      if (active >= limit || (tool === 'seed' && !vehicle && c.kind !== 'rice' && distance > radius + .2) || !canWork(c, tool, data, mode, weather)) continue;
      active++;
      const power = dt * speed * (.85 + .15 * (1 - distance / Math.max(.1, radius)));

      if (tool === 'collect') {
        const p = take(index, data, mode, power, events, changed);
        progress = Math.max(progress, p);
        label = '聚拢麦束 · 吸入' + (vehicle ? '车斗' : '背篓');
        continue;
      }
      if (tool === 'harvest') {
        const cutDur = vehicle ? .16 : Math.max(.10, (data.upgrades.includes('quickSickle') ? .22 : .28) - eq.sickle * .045);
        c.cutProgress = Math.min(1, c.cutProgress + power / cutDur);
        changed.add(index);
        progress = Math.max(progress, c.cutProgress);
        label = c.kind === 'rice' ? '弯镰划过 · 稻束落田' : '金弧扫麦 · 穗落满地';
        if (c.cutProgress < 1) continue;
        let bonus = 0;
        if (eq.sickle >= 4 || (vehicle && eq.tractor >= 4)) bonus = 1;
        else if (eq.sickle >= 2 && ((index + data.stats.harvested) % (eq.sickle === 2 ? 5 : 2) === 0)) bonus = 1;
        const riceBonusCoin = c.kind === 'rice' ? 1 : 0;
        const wasLodged = Boolean(c.lodged);
        if (riceBonusCoin) data.coins = (data.coins || 0) + riceBonusCoin;
        const fullYield = (c.kind === 'rice' ? 4 : 3) + (c.fertility > .5 ? 1 : 0) + bonus;
        c.dropGrain = wasLodged ? lodgedYield(fullYield) : fullYield;
        c.dropStraw = 1;
        markRushCut(c, data, c.dropGrain);
        c.timelyRice = false; c.lodged = false;
        c.state = 'empty'; c.growth = 0; c.wet = 0; c.tended = false; c.rainFed = false;
        c.cutProgress = 0; c.seedProgress = 0; c.fertility = 0;
        data.stats.harvested++;
        if (c.playerSown) data.stats.regrown++;
        c.playerSown = false;
        data.seeds += data.seeds < 48 ? 2 : 1;
        events.push({ type: 'harvest', index, amount: c.dropGrain, coins: riceBonusCoin, lodged: wasLodged });
      } else if (tool === 'seed') {
        const seedDur = vehicle ? .22 : Math.max(.11, (c.kind === 'rice' ? (data.upgrades.includes('paddyLine') ? .20 : .26) : .26) - eq.planter * .035);
        c.seedProgress = Math.min(1, c.seedProgress + power / seedDur);
        changed.add(index);
        progress = Math.max(progress, c.seedProgress);
        label = c.kind === 'rice' ? '青秧入水 · 一线翠绿' : '带肥快播 · 覆土生青';
        if (c.seedProgress < 1) continue;
        c.state = 'growing';
        c.growth = .03 + eq.planter * .008;
        c.lodged = false;
        c.wet = c.kind === 'rice' ? .82 : weather === 'rain' ? 1 : .25;
        c.playerSown = true;
        c.tended = false;
        c.rainFed = weather === 'rain';
        markRicePlanting(c, data, weather);
        c.seedProgress = 0;
        // Auto-apply organic compost when sowing! 1 compost feeds 3 plots (4 at tier 3+).
        if (data.compost > 0) {
          c.fertility = 1;
          data.stats.fertilized++;
          data.fertCarry = (data.fertCarry || 0) + 1;
          const threshold = eq.planter >= 3 ? 4 : 3;
          if (data.fertCarry >= threshold) {
            data.compost = Math.max(0, data.compost - 1);
            data.fertCarry = 0;
          }
        }
        data.seeds--;
        data.stats.sown++;
        if (c.kind === 'rice') {
          data.stats.transplanted++;
          if (c.field === 'brook') data.stats.brookPlanted++;
        }
        events.push({ type: 'seed', index, amount: 1, timelyRice: c.timelyRice });
      } else if (tool === 'water') {
        const cost = waterCostFor(data);
        if ((data.water ?? 0) < cost) continue;
        const key = `water:${index}`, p = Math.min(1, (transient.get(key) || 0) + power / .20);
        transient.set(key, p);
        progress = Math.max(progress, p);
        label = '甘露喷洒 · 润苗催熟';
        if (p < 1) continue;
        transient.delete(key);
        c.wet = 1;
        if (c.playerSown && !c.tended) data.stats.watered++;
        c.tended = true;
        if (c.fertility < .95 && data.compost > 0) {
          c.fertility = 1;
          data.compost = Math.max(0, data.compost - 1);
          data.stats.fertilized++;
        }
        const boost = waterBoostFor(data);
        c.growth = Math.min(c.rainFed ? .95 : .86, c.growth + boost);
        data.water = Math.max(0, data.water - cost);
        changed.add(index);
        events.push({ type: 'water', index, amount: 1 });
      } else {
        const key = `fertilize:${index}`, p = Math.min(1, (transient.get(key) || 0) + power / .26);
        transient.set(key, p);
        progress = Math.max(progress, p);
        label = '草木还田 · 让泥土缓缓肥沃';
        if (p < 1) continue;
        transient.delete(key);
        c.fertility = 1;
        data.compost--;
        data.stats.fertilized++;
        changed.add(index);
        events.push({ type: 'fertilize', index, amount: 1 });
      }
      data.stats.work++;
      if (vehicle) data.stats.driven++;
    }

    if ((vehicle || data.rakeLevel >= 2) && tool === 'harvest') {
      for (const { index } of nearby(point.x, point.z, vehicle ? 3.85 : toolRadius(data, 'collect', mode))) {
        take(index, data, mode, dt * 1.4, events, changed);
      }
    }
    return { events, changed: [...changed], progress, label, active };
  }

  return { advance, magnetSweep, nearby, reset() { transient.clear(); } };
}

export function stationAction(data, station, mode) {
  const cargo = cargoFor(data, mode);
  if (station.type === 'water') {
    const needed = Math.max(0, 100 - data.water);
    data.water = 100;
    return { type: 'refill', amount: needed, message: needed ? '古井甘露已注满 · 100 / 100' : '水壶已经是满的了。' };
  }
  if (station.type === 'plum') {
    const freeFirst = (data.plumBuffUntil || 0) <= 0;
    const cost = freeFirst ? 0 : 6;
    if (data.grain < cost) return { type: 'plum', amount: 0, message: `青梅煮酒需 ${cost} 份仓粮配盏 · 目前 ${data.grain}` };
    data.grain -= cost;
    const dur = (data.estate?.spiritVat || (data.garden?.teaPavilion || 0) >= 3) ? 360 : 180;
    data.plumBuffUntil = (data.time || 0) + dur;
    return { type: 'plum', amount: 1, duration: dur, message: `青梅煮酒温盏下肚 · ${dur} 秒内步履生风、农作极速！` };
  }
  if (station.type === 'depot') {
    const grain = cargo.grain, straw = cargo.straw;
    const rank = farmerRank(data);
    const price = rank.price + ((data.estate?.archway || (data.garden?.harvestCourt || 0) >= 3) ? 1 : 0);
    const rushGrain = takeRushCargo(data, mode, grain);
    let coinsEarned = grain * price;
    data.grain += grain;
    data.coins = (data.coins || 0) + coinsEarned;
    const rushReward = rewardRushDelivery(data, rushGrain, price);
    coinsEarned += rushReward.rushBonusCoins;
    data.straw += straw;
    data.stats.delivered += grain;
    cargo.grain = cargo.straw = 0;

    // Immediate automatic straw fermentation into compost inside the modern depot!
    let compostMade = 0;
    const ratio = (data.estate?.spiritVat || (data.garden?.teaPavilion || 0) >= 3) ? 1 : 2;
    if (data.straw >= ratio) {
      compostMade = Math.floor(data.straw / ratio);
      data.straw -= compostMade * ratio;
      data.compost += compostMade;
      data.stats.composted += compostMade;
    }

    const borrowed = data.seeds < 16 ? 32 - data.seeds : 0;
    if (borrowed) data.seeds += borrowed;

    if (grain + straw > 0) {
      const parts = [`归仓 ${grain} 粮`];
      if (coinsEarned > 0) parts.push(`通宝 +${coinsEarned}`);
      if (rushReward.rushGrain > 0) parts.push(`抢收 +${FARM_TIMING_SPEC.rushBonusPercent}%${rushReward.rushBonusCoins ? `（额外 ${rushReward.rushBonusCoins} 通宝）` : '（零头累计）'}`);
      if (compostMade > 0) parts.push(`秸秆自动发酵 ${compostMade} 肥`);
      if (borrowed) parts.push('补满种袋');
      return { type: 'unload', amount: grain + straw, grain, straw, coins: coinsEarned, ...rushReward, compostMade, message: parts.join(' · ') };
    }
    return {
      type: 'unload', amount: 0, grain: 0, straw: 0,
      message: borrowed ? '司农仓免费补足了 32 份麦种与秧苗。' : '背篓空空 · 收割金麦后靠近交割台即可自动入仓。',
    };
  }
  // 生态堆肥圃：1:1 精制秸秆为甘露肥，满 3 份额外奖励通宝与良种；亦可应急以粮沤肥
  data.straw += cargo.straw;
  cargo.straw = 0;
  if (data.straw >= 1) {
    const refined = data.straw;
    data.straw = 0;
    data.compost += refined;
    data.stats.composted += refined;
    const bonusBatches = Math.floor(refined / 3);
    const bonusCoins = bonusBatches * 6;
    const bonusSeeds = bonusBatches * 4;
    if (bonusCoins) data.coins = (data.coins || 0) + bonusCoins;
    if (bonusSeeds) data.seeds += bonusSeeds;
    const extra = bonusBatches ? ` · 精制奖励 通宝+${bonusCoins} 良种+${bonusSeeds}` : '';
    return { type: 'compost', amount: refined, coins: bonusCoins, message: `生态堆肥圃 1:1 精制 ${refined} 份甘露肥${extra}` };
  }
  if (data.grain >= 6) {
    data.grain -= 6;
    data.compost += 4;
    data.coins = (data.coins || 0) + 4;
    data.stats.composted += 4;
    return { type: 'compost', amount: 4, coins: 4, message: '以 6 份仓粮沤制 4 份草木灵肥 · 通宝 +4' };
  }
  return { type: 'compost', amount: 0, message: '堆肥圃可 1:1 精制秸秆（每 3 份奖通宝）或以 6 粮沤制 4 肥。' };
}

export function finishCompost(data) {
  const batch = data.compostBatch;
  if (batch.output <= 0 || data.time < batch.readyAt) return 0;
  const amount = batch.output;
  data.compost += amount;
  data.stats.composted += amount;
  data.compostBatch = { input: 0, output: 0, readyAt: 0 };
  return amount;
}

export function stepCellGrowth(c, dt, { weather = 'sun', speedBonus = 1, dryRate = .003 } = {}) {
  if (c.state !== 'growing') return false;
  if (weather === 'rain') {
    c.wet = 1;
    c.rainFed = true;
  } else {
    c.wet = Math.max(c.kind === 'rice' ? .58 : 0, c.wet - dt * dryRate);
  }
  const cycleTime = c.playerSown ? 255 : 350;
  const timelyMultiplier = c.kind === 'rice' && c.timelyRice ? FARM_TIMING_SPEC.rainRiceGrowthMultiplier : 1;
  const rate = (1 + c.wet * .65 + (weather === 'rain' ? .28 : 0) + c.fertility * .35) * speedBonus * timelyMultiplier;
  const cap = c.rainFed ? 1 : .88;
  c.growth = Math.min(cap, c.growth + dt / cycleTime * rate);
  if (c.rainFed && c.growth >= 1) {
    c.state = 'ripe';
    c.lodged = false;
    return true;
  }
  return false;
}

export function fastForwardWorld(data, cells, targetTime, weatherAtFn, speedBonusFn) {
  const from = Number(data.time) || 0;
  const to = Math.max(from, Number(targetTime) || from);
  const totalDt = to - from;
  if (totalDt <= 0) return { rained: false, matured: 0, compostMade: 0, droneWork: 0, elapsed: 0, lodged: 0, lodgedLost: 0 };
  const step = 5;
  let t = from, rained = false, matured = 0, droneWork = 0, lostGrain = 0, lostStraw = 0;
  let lodged = 0, lodgedLost = 0;
  let rushGrain = 0, rushBonusCoins = 0;
  const dryRate = data.estate?.aqueduct ? .0015 : .003;
  const seederLv = data.drones?.seeder || 0;
  const nectarLv = data.drones?.nectar || 0;
  const harvLv = data.drones?.harvester || 0;
  const droneCycles = (seederLv || nectarLv || harvLv) ? Math.min(Math.floor(totalDt / 22), 18) : 0;
  let completedDroneCycles = 0, nextDroneAt = from + 22;
  const settleAt = time => {
    const w = typeof weatherAtFn === 'function' ? weatherAtFn(time, data) : 'sun';
    data.time = time;
    const loss = settleRainExposure(data, cells, w);
    lostGrain += loss.lostGrain;
    lostStraw += loss.lostStraw;
    lodged += loss.lodged;
    lodgedLost += loss.lodgedLost;
    if (w === 'rain') rained = true;
    return w;
  };

  // Resolve automatic work at the time it happens. Growing the whole field first
  // would let a future-ripe crop earn a past rain-window bonus, and leave freshly
  // planted crops without the growth time that follows their planting.
  const workDronesAt = w => {
    if (nectarLv > 0) {
      const gCell = cells.find(c => c.state === 'growing' && (c.wet < .8 || !c.tended));
      if (gCell) {
        gCell.wet = 1; gCell.tended = true;
        gCell.growth = Math.min(gCell.rainFed ? .95 : .86, gCell.growth + .06);
        droneWork++;
      }
    }
    if (harvLv > 0) {
      const rCell = cells.find(c => c.state === 'ripe' && !c.lodged && !(w === 'rain' && c.kind === 'wheat'));
      if (rCell) {
        const wasLodged = Boolean(rCell.lodged);
        const fullYield = (rCell.kind === 'rice' ? 4 : 3) + (rCell.fertility > .5 ? 1 : 0) + (harvLv >= 3 ? 1 : 0);
        const yg = wasLodged ? lodgedYield(fullYield) : fullYield;
        const price = farmerRank(data).price + ((data.estate?.archway || (data.garden?.harvestCourt || 0) >= 3) ? 1 : 0) + (rCell.kind === 'rice' ? 1 : 0);
        const prevSown = rCell.playerSown;
        rCell.state = 'empty'; rCell.growth = 0; rCell.wet = 0; rCell.tended = false; rCell.rainFed = false; rCell.playerSown = false; rCell.fertility = 0;
        rCell.timelyRice = false; rCell.rushHarvestDay = -1; rCell.rushGrain = 0; rCell.lodged = false;
        rCell.cutProgress = 0; rCell.seedProgress = 0; rCell.dropGrain = 0; rCell.dropStraw = 0;
        data.grain += yg; data.coins = (data.coins || 0) + yg * price;
        const rush = rewardRushDelivery(data, rCell.kind === 'wheat' && !wasLodged ? yg : 0, price);
        rushGrain += rush.rushGrain; rushBonusCoins += rush.rushBonusCoins;
        data.stats.harvested++; data.stats.delivered += yg; data.stats.work++;
        if (prevSown) data.stats.regrown++;
        data.seeds += 1;
        droneWork++;
      }
    }
    if (seederLv > 0) {
      const eCell = cells.find(c => c.state === 'empty');
      if (eCell && data.seeds > 0) {
        eCell.state = 'growing'; eCell.growth = .035; eCell.playerSown = true; eCell.rainFed = w === 'rain';
        eCell.wet = eCell.kind === 'rice' ? .85 : w === 'rain' ? 1 : .35;
        eCell.tended = false; eCell.seedProgress = 0;
        markRicePlanting(eCell, data, w, { manual: false });
        data.seeds--; data.stats.sown++;
        if (eCell.kind === 'rice') { data.stats.transplanted++; if (eCell.field === 'brook') data.stats.brookPlanted++; }
        droneWork++;
      }
    }
  };

  settleAt(from);
  while (t < to) {
    const untilDrone = completedDroneCycles < droneCycles ? nextDroneAt - t : Infinity;
    const dt = Math.min(step, to - t, untilDrone);
    const mid = t + dt * .5;
    data.time = mid;
    const w = settleAt(mid);
    if (w === 'rain') data.water = Math.min(100, (data.water ?? 0) + dt * 5);
    const bonus = typeof speedBonusFn === 'function' ? speedBonusFn(mid, data) : 1;
    for (const c of cells) {
      if (c.state !== 'growing') continue;
      if (w === 'rain' && c.playerSown && !c.tended) {
        c.tended = true;
        data.stats.watered = (data.stats.watered || 0) + 1;
      }
      if (stepCellGrowth(c, dt, { weather: w, speedBonus: bonus, dryRate })) matured++;
    }
    t += dt;
    data.time = t;
    if (completedDroneCycles < droneCycles && t >= nextDroneAt - 1e-9) {
      workDronesAt(settleAt(t));
      completedDroneCycles++;
      nextDroneAt = from + (completedDroneCycles + 1) * 22;
    }
  }
  data.time = to;
  settleAt(to);
  const compostMade = finishCompost(data);
  const craftDone = finishCraftBatches(data);
  return { rained, matured, compostMade, dried: craftDone.dried, brewed: craftDone.brewed, droneWork, elapsed: totalDt, lostGrain, lostStraw, rushGrain, rushBonusCoins, lodged, lodgedLost };
}

// 拨晷候时：把日晷拨到落点。时间真的流逝，作物按规则生长，没割的熟麦会被雨淋倒伏。
export function turnDial(data, cells, targetTime) {
  const from = Number(data.time) || 0;
  const weatherAt = (t, d) => sampleWeatherAt(t, d.rainUntil).weather;
  const speedBonusFn = (_t, d) => (((d.equipment?.planter || 0) >= 4 ? 1.35 : 1) * (d.estate?.aqueduct ? 1.2 : 1) * (currentSolarStage(d).stage.growthMul || 1));
  const result = fastForwardWorld(data, cells, targetTime, weatherAt, speedBonusFn);
  const timing = ensureFarmTiming(data);
  if (result.elapsed > 0) {
    timing.dialTurns++;
    timing.dialSeconds += Math.round(result.elapsed);
  }
  return { ...result, from, to: Math.max(from, Number(targetTime) || from) };
}

export function cellSnapshot(c) {
  return {
    state: c.state, growth: c.growth, wet: c.wet, playerSown: c.playerSown,
    tended: c.tended, rainFed: Boolean(c.rainFed), cutProgress: c.cutProgress, seedProgress: c.seedProgress,
    dropGrain: c.dropGrain, dropStraw: c.dropStraw, fertility: c.fertility,
    timelyRice: Boolean(c.timelyRice), rushHarvestDay: c.rushHarvestDay ?? -1, rushGrain: c.rushGrain || 0,
    lodged: Boolean(c.lodged),
  };
}
