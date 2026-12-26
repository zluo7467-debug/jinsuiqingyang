import { SEASON_CARDS } from './cards.js';
import { SKILLS, FENGWU_STAMPS, sampleWeatherAt } from './progression.js';
import { normalizeOrders, contractDef } from './orders.js';
import { CELL_COUNT, FIELD_DEFS, LEGACY_CELL_ORDER, createCells } from './map.js';
import { GARDEN_CATALOG, CRAFT_GOODS, SPECIAL_ORDERS, CRAFT_VISITORS, CARAVAN_DEAL_IDS, defaultCraftState } from './rules.js';

import { defaultFarmTiming } from './farm-timing.js';

export const RELEASE = '3.1.0';

const LEGACY_CELL_COUNT = 224;
const STAT_KEYS = ['harvested', 'sown', 'transplanted', 'brookPlanted', 'watered', 'regrown', 'driven', 'walked', 'work', 'collected', 'delivered', 'composted', 'fertilized', 'crafted', 'gifted'];

// Both browser saves and portable JSON backups pass through the same boundary.
// Only known fields survive; imported JSON is never copied onto live objects.
export function normalizeSave(input, fallback) {
  const raw = input?.format === 'fenghe-save' ? input.game : input;
  const legacy = raw?.version === 1;
  const expectedCount = legacy ? LEGACY_CELL_COUNT : CELL_COUNT;
  if (!raw || (raw.version !== 1 && raw.version !== 2 && raw.version !== 3) || !Array.isArray(raw.cells) || raw.cells.length !== expectedCount) {
    throw new Error(`这不是完整的游戏存档。旧版需要 ${LEGACY_CELL_COUNT} 片田地，新版需要 ${CELL_COUNT} 片田地；当前田野没有被改动。`);
  }
  const numeric = (value, otherwise, max = 1e9, integer = false) => {
    if (value === undefined) return otherwise;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max || (integer && !Number.isInteger(value))) {
      throw new Error('存档中的数值不完整或超出范围，当前田野没有被改动。');
    }
    return value;
  };
  const allowedIds = (items, catalogue) => Array.isArray(items)
    ? [...new Set(items.filter(id => typeof id === 'string' && catalogue.some(c => c.id === id)))] : [];
  const cargo = value => {
    if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value))) {
      throw new Error('存档中的背篓或货箱无法读取，当前田野没有被改动。');
    }
    return { grain: numeric(value?.grain, 0, 1e9, true), straw: numeric(value?.straw, 0, 1e9, true) };
  };
  const batch = legacy ? undefined : raw.compostBatch;
  if (batch !== undefined && (!batch || typeof batch !== 'object' || Array.isArray(batch))) {
    throw new Error('存档中的堆肥批次无法读取，当前田野没有被改动。');
  }
  const rakeLevel = numeric(raw.rakeLevel, 0, 2, true);
  const eqRaw = legacy ? undefined : raw.equipment;
  const drRaw = legacy ? undefined : raw.drones;
  const dpRaw = legacy ? undefined : raw.dronePolicy;
  const esRaw = legacy ? undefined : raw.estate;
  const gardenRaw = legacy ? undefined : raw.garden;
  if (gardenRaw !== undefined && (!gardenRaw || typeof gardenRaw !== 'object' || Array.isArray(gardenRaw))) {
    throw new Error('存档中的院景营造进度无法读取，当前田野没有被改动。');
  }
  const timingRaw = legacy ? undefined : raw.farmTiming;
  if (timingRaw !== undefined && (!timingRaw || typeof timingRaw !== 'object' || Array.isArray(timingRaw))) {
    throw new Error('存档中的农时记录无法读取，当前田野没有被改动。');
  }
  const craftRaw = legacy ? undefined : raw.craft;
  if (craftRaw !== undefined && (!craftRaw || typeof craftRaw !== 'object' || Array.isArray(craftRaw))) {
    throw new Error('存档中的风物加工进度无法读取，当前田野没有被改动。');
  }
  const cleanBatch = (b, defaultGood) => {
    if (b !== undefined && (!b || typeof b !== 'object' || Array.isArray(b))) {
      throw new Error('存档中的加工批次无法读取，当前田野没有被改动。');
    }
    const gid = b?.goodId === undefined ? defaultGood : (typeof b.goodId === 'string' && Object.hasOwn(CRAFT_GOODS, b.goodId) ? b.goodId : (() => { throw new Error('存档中的加工批次无法读取，当前田野没有被改动。'); })());
    return { goodId: gid, output: numeric(b?.output, 0, 1e6, true), readyAt: numeric(b?.readyAt, 0) };
  };
  const cleanAffinity = aff => {
    if (aff !== undefined && (!aff || typeof aff !== 'object' || Array.isArray(aff))) {
      throw new Error('存档中的访客羁绊无法读取，当前田野没有被改动。');
    }
    return Object.fromEntries(CRAFT_VISITORS.map(v => [v.id, numeric(aff?.[v.id], 0, 1e6, true)]));
  };
  const cleanCaravanDeals = deals => {
    if (deals === undefined) return {};
    if (!deals || typeof deals !== 'object' || Array.isArray(deals)) {
      throw new Error('存档中的商队记录无法读取，当前田野没有被改动。');
    }
    const out = {};
    for (const id of CARAVAN_DEAL_IDS) {
      if (deals[id] !== undefined) out[id] = numeric(deals[id], 0, 99, true);
    }
    return out;
  };
  const cleanDay = v => (v === undefined ? -1 : (typeof v === 'number' && Number.isInteger(v) && v >= -1 && v <= 1e9) ? v : (() => { throw new Error('存档中的数值不完整或超出范围，当前田野没有被改动。'); })());
  const acRaw = legacy ? undefined : raw.activeContract;
  const result = {
    version: 3,
    rakeLevel,
    grain: numeric(raw.grain, 0, 1e9, true),
    coins: numeric(raw.coins, 0, 1e9, true),
    seeds: numeric(raw.seeds, 36, 1e9, true),
    water: legacy ? (fallback?.water ?? 100) : numeric(raw.water, fallback?.water ?? 100, 100),
    compost: legacy ? (fallback?.compost ?? 6) : numeric(raw.compost, fallback?.compost ?? 6, 1e9, true),
    straw: legacy ? 0 : numeric(raw.straw, 0, 1e9, true),
    fertCarry: numeric(raw.fertCarry, 0, 10, true),
    time: numeric(raw.time, 0),
    pack: cargo(legacy ? undefined : raw.pack),
    trailer: cargo(legacy ? undefined : raw.trailer),
    compostBatch: {
      input: numeric(batch?.input, 0, 1e9, true),
      output: numeric(batch?.output, 0, 1e9, true),
      readyAt: numeric(batch?.readyAt, 0),
    },
    visitedFields: legacy ? [] : allowedIds(raw.visitedFields, FIELD_DEFS),
    stats: {},
    cards: allowedIds(raw.cards, SEASON_CARDS),
    stamps: legacy ? [] : allowedIds(raw.stamps, FENGWU_STAMPS),
    upgrades: allowedIds(raw.upgrades, SKILLS),
    equipment: {
      sickle: numeric(eqRaw?.sickle, 0, 4, true),
      magnet: numeric(eqRaw?.magnet, 0, 4, true),
      planter: numeric(eqRaw?.planter, 0, 4, true),
      waterer: numeric(eqRaw?.waterer, 0, 4, true),
      tractor: numeric(eqRaw?.tractor, 0, 4, true),
    },
    drones: {
      seeder: numeric(drRaw?.seeder, 0, 3, true),
      nectar: numeric(drRaw?.nectar, 0, 3, true),
      harvester: numeric(drRaw?.harvester, 0, 3, true),
    },
    dronePolicy: {
      target: ['auto', 'wheat', 'rice', 'near'].includes(dpRaw?.target) ? dpRaw.target : 'auto',
      pace: ['normal', 'turbo'].includes(dpRaw?.pace) ? dpRaw.pace : 'normal',
    },
    estate: {
      archway: esRaw?.archway === true,
      lanterns: esRaw?.lanterns === true,
      aqueduct: esRaw?.aqueduct === true,
      spiritVat: esRaw?.spiritVat === true,
    },
    garden: Object.fromEntries(Object.values(GARDEN_CATALOG).map(item => [item.id, numeric(gardenRaw?.[item.id], 0, item.levels.length, true)])),
    craft: craftRaw ? {
      ...Object.fromEntries(Object.keys(CRAFT_GOODS).map(gid => [gid, numeric(craftRaw[gid], 0, 1e9, true)])),
      dryingBatch: cleanBatch(craftRaw.dryingBatch, 'fragrantGrain'),
      brewingBatch: cleanBatch(craftRaw.brewingBatch, 'plumGiftBox'),
      giftedDay: cleanDay(craftRaw.giftedDay),
      giftedIds: allowedIds(craftRaw.giftedIds, CRAFT_VISITORS),
      specialDay: cleanDay(craftRaw.specialDay),
      specialDone: allowedIds(craftRaw.specialDone, SPECIAL_ORDERS),
      gatheringDay: cleanDay(craftRaw.gatheringDay),
      caravanDay: cleanDay(craftRaw.caravanDay),
      caravanDeals: cleanCaravanDeals(craftRaw.caravanDeals),
      affinity: cleanAffinity(craftRaw.affinity),
    } : defaultCraftState(),
    farmTiming: timingRaw ? {
      ...Object.fromEntries(Object.keys(defaultFarmTiming()).filter(k => k !== 'cargoDay' && k !== 'bonusRemainder').map(k => [k, numeric(timingRaw[k], 0, 1e9, true)])),
      cargoDay: cleanDay(timingRaw.cargoDay),
      bonusRemainder: numeric(timingRaw.bonusRemainder, 0, 99, true),
    } : defaultFarmTiming(),
    pentadStage: numeric(raw.pentadStage, 0, 4, true),
    contractsDone: numeric(raw.contractsDone, 0, 1e9, true),
    activeContract: (acRaw && typeof acRaw === 'object' && contractDef(acRaw.id))
      ? {
          id: acRaw.id,
          seq: numeric(acRaw.seq, 1, 1e9, true),
          goal: numeric(acRaw.goal, 1, 1e9, true),
          base: numeric(acRaw.base, 0, 1e9, true),
          coins: numeric(acRaw.coins, 20, 1e9, true),
          grain: numeric(acRaw.grain, 0, 1e9, true),
          compost: numeric(acRaw.compost, 0, 1e9, true),
          seeds: numeric(acRaw.seeds, 0, 1e9, true),
        }
      : null,
    plumBuffUntil: numeric(raw.plumBuffUntil, 0),
    legacySkillCount: 0,
    sluiceReady: numeric(raw.sluiceReady, 0),
    tractorUnlocked: false,
    rainUntil: numeric(raw.rainUntil, 0),
    rainReady: numeric(raw.rainReady, 0),
    rainMoldActive: raw.rainMoldActive === true,
    rainLodgeActive: raw.rainLodgeActive === undefined ? sampleWeatherAt(numeric(raw.time, 0), numeric(raw.rainUntil, 0)).weather === 'rain' : raw.rainLodgeActive === true,
    muted: raw.muted === true,
    volume: numeric(raw.volume, .75, 1),
    quality: ['auto', 'high', 'low'].includes(raw.quality) ? raw.quality : 'auto',
    started: raw.started === true,
    chenGreetDay: (typeof raw.chenGreetDay === 'number' && Number.isInteger(raw.chenGreetDay) && raw.chenGreetDay >= -1 && raw.chenGreetDay <= 1e9) ? raw.chenGreetDay : -1,
    lastContractId: (typeof raw.lastContractId === 'string' && contractDef(raw.lastContractId)) ? raw.lastContractId : '',
    lookSensitivity: (typeof raw.lookSensitivity === 'number' && Number.isFinite(raw.lookSensitivity) && raw.lookSensitivity >= .4 && raw.lookSensitivity <= 2.2) ? raw.lookSensitivity : 1,
    reduceShake: raw.reduceShake === true,
  };
  if (result.farmTiming.packGrain > result.pack.grain || result.farmTiming.trailerGrain > result.trailer.grain) {
    throw new Error('存档中的抢收记录超过实际携粮，当前田野没有被改动。');
  }
  if (raw.rainMoldActive === undefined) result.rainMoldActive = sampleWeatherAt(result.time, result.rainUntil).weather === 'rain';
  for (const key of STAT_KEYS) {
    result.stats[key] = numeric(raw.stats?.[key], 0, 1e9, key !== 'walked');
  }
  const orders = legacy ? undefined : normalizeOrders(raw.orders, result.stats);
  if (orders) result.orders = orders;
  result.legacySkillCount = raw.version === 3 ? Math.min(result.upgrades.length, numeric(raw.legacySkillCount, 0, SKILLS.length, true)) : result.upgrades.length;
  result.tractorUnlocked = raw.tractorUnlocked === true || result.stats.delivered >= 9;
  if (raw.version < 3 && result.stats.harvested >= 3 && result.stats.delivered >= 9 && result.stats.sown >= 3) {
    result.stats.brookPlanted = 3;
  }
  const cleanCell = (cell, old = false) => {
    if (!cell || typeof cell !== 'object' || Array.isArray(cell) || !['empty', 'ripe', 'growing'].includes(cell.state)) {
      throw new Error('部分田地的状态无法读取，当前田野没有被改动。');
    }
    const growth = numeric(cell.growth, .035, 1);
    const dropGrain = old ? 0 : numeric(cell.dropGrain, 0, 20, true);
    const rushGrain = old ? 0 : numeric(cell.rushGrain, 0, dropGrain, true);
    return {
      state: cell.state,
      growth: cell.state === 'ripe' ? 1 : cell.state === 'empty' ? 0 : growth,
      wet: numeric(cell.wet, 0, 1),
      playerSown: cell.playerSown === true,
      tended: cell.tended === true,
      rainFed: old ? cell.state === 'ripe' : Boolean(cell.rainFed),
      cutProgress: old ? 0 : numeric(cell.cutProgress, 0, 1),
      seedProgress: old ? 0 : numeric(cell.seedProgress, 0, 1),
      dropGrain,
      rushGrain,
      rushHarvestDay: old ? -1 : cleanDay(cell.rushHarvestDay),
      timelyRice: !old && cell.timelyRice === true,
      lodged: !old && cell.lodged === true,
      dropStraw: old ? 0 : numeric(cell.dropStraw, 0, 20, true),
      fertility: old ? 0 : numeric(cell.fertility, 0, 1),
    };
  };
  const restored = Array.from({ length: expectedCount }, (_, index) => cleanCell(raw.cells[index], legacy));
  if (raw.version < 3) {
    const initial = createCells();
    result.cells = LEGACY_CELL_ORDER.map((oldIndex, newIndex) => restored[oldIndex] ?? cleanCell(initial[newIndex]));
  } else {
    result.cells = restored;
  }
  return result;
}

export function makeSaveEnvelope(snapshot) {
  return { format: 'fenghe-save', release: RELEASE, savedAt: new Date().toISOString(), game: snapshot };
}
