// Game balance values, not real-world agronomic measurements.
import { sampleWeatherAt, forecastForDay } from './progression.js';

export const FARM_TIMING_SPEC = Object.freeze({
  rushBonusPercent: 15,
  rainRiceGrowthMultiplier: 1.2,
  rushStampGoal: 10,
  anmiaoPlantGoal: 9,
  lodgeRatioMin: .35,
  lodgeFirstDayRatio: .24,
  lodgeRatioMax: .45,
  lodgeYieldFactor: .4,
  lodgeRainShortest: 38,
  lodgeRainLongest: 51,
  dialHorizonDays: 3,
  shichenEnds: [55, 105, 148, 198, 355, 420],
});

export function defaultFarmTiming() {
  return {
    cargoDay: -1,
    packGrain: 0,
    trailerGrain: 0,
    bonusRemainder: 0,
    rushDelivered: 0,
    rushBonusCoins: 0,
    handTransplanted: 0,
    rainTransplanted: 0,
    sunDriedBatches: 0,
    lodgedCells: 0,
    lodgedGrainLost: 0,
    dialTurns: 0,
    dialSeconds: 0,
  };
}

export function ensureFarmTiming(data) {
  if (!data.farmTiming) data.farmTiming = defaultFarmTiming();
  return data.farmTiming;
}

// The rain bell must not produce a simultaneous dry-weather harvest bonus.
export function rushWindowAt(data, at = data.time || 0) {
  const sample = sampleWeatherAt(at, data.rainUntil || 0);
  return sample.preRain && sample.weather !== 'rain' ? sample : null;
}

export function markRushCut(cell, data, amount) {
  const window = cell.kind === 'wheat' && !cell.lodged ? rushWindowAt(data) : null;
  cell.rushHarvestDay = window ? window.day : -1;
  cell.rushGrain = window ? amount : 0;
}

// Take provenance with the actual transferred grains, including partial pickups.
export function takeRushDrops(cell, data, amount) {
  const tagged = Math.min(cell.dropGrain || 0, cell.rushGrain || 0);
  const taken = Math.min(amount, tagged);
  cell.rushGrain = Math.max(0, tagged - taken);
  const window = rushWindowAt(data);
  return window && cell.kind === 'wheat' && cell.rushHarvestDay === window.day ? taken : 0;
}

function cargoLedger(data) {
  const timing = ensureFarmTiming(data);
  const day = Math.floor(Math.max(0, data.time || 0) / 420);
  if (timing.cargoDay !== day) {
    timing.cargoDay = day;
    timing.packGrain = 0;
    timing.trailerGrain = 0;
  }
  return timing;
}

export function addRushCargo(data, mode, amount) {
  if (amount <= 0 || !rushWindowAt(data)) return;
  const timing = cargoLedger(data);
  const key = mode === 'drive' ? 'trailerGrain' : 'packGrain';
  timing[key] += amount;
}

export function takeRushCargo(data, mode, grainAmount) {
  const timing = cargoLedger(data);
  const key = mode === 'drive' ? 'trailerGrain' : 'packGrain';
  const eligible = rushWindowAt(data) ? Math.min(grainAmount, timing[key]) : 0;
  timing[key] = 0;
  return eligible;
}

// Pay only on delivery. Hundredths persist across small deliveries and saves.
export function rewardRushDelivery(data, grain, price, at = data.time || 0) {
  if (grain <= 0 || !rushWindowAt(data, at)) return { rushGrain: 0, rushBonusCoins: 0 };
  const timing = ensureFarmTiming(data);
  const hundredths = grain * price * FARM_TIMING_SPEC.rushBonusPercent + timing.bonusRemainder;
  const bonus = Math.floor(hundredths / 100);
  timing.bonusRemainder = hundredths % 100;
  timing.rushDelivered += grain;
  timing.rushBonusCoins += bonus;
  data.coins = (data.coins || 0) + bonus;
  return { rushGrain: grain, rushBonusCoins: bonus };
}

// A planting-time buff lasts for this crop cycle; later rain alone does not grant it.
export function markRicePlanting(cell, data, weather, { manual = true } = {}) {
  cell.timelyRice = cell.kind === 'rice' && weather === 'rain';
  if (cell.kind !== 'rice' || !manual) return;
  const timing = ensureFarmTiming(data);
  timing.handTransplanted++;
  if (cell.timelyRice) timing.rainTransplanted++;
}

export function recordSunDryBatch(data, goodId) {
  if (goodId === 'fragrantGrain') ensureFarmTiming(data).sunDriedBatches++;
}

export function farmingStampReady(data, id) {
  const timing = data.farmTiming || defaultFarmTiming();
  if (id === 'rushHarvest') return timing.rushDelivered >= FARM_TIMING_SPEC.rushStampGoal;
  if (id === 'anmiao') return timing.handTransplanted >= FARM_TIMING_SPEC.anmiaoPlantGoal && timing.sunDriedBatches >= 1;
  return false;
}

// 熟麦淋雨倒伏：雨势越久，倒伏比例越高（35%–45%）；首日开镰在即、雨短风轻，倒伏约 24%。倒伏成片发生，按田块网格取同一阵风。
export function lodgeRatioFor(forecast) {
  if (!forecast || !forecast.hasRain) return FARM_TIMING_SPEC.lodgeRatioMin;
  if (forecast.day === 0) return FARM_TIMING_SPEC.lodgeFirstDayRatio;
  const duration = Math.max(0, forecast.end - forecast.start);
  const span = FARM_TIMING_SPEC.lodgeRatioMax - FARM_TIMING_SPEC.lodgeRatioMin;
  const t = Math.max(0, Math.min(1, (duration - FARM_TIMING_SPEC.lodgeRainShortest) / Math.max(1, FARM_TIMING_SPEC.lodgeRainLongest - FARM_TIMING_SPEC.lodgeRainShortest)));
  return FARM_TIMING_SPEC.lodgeRatioMin + t * span;
}

export const lodgeRatioAt = time => lodgeRatioFor(forecastForDay(Math.floor(Math.max(0, Number(time) || 0) / 420)));

const hash01 = n => {
  let x = (Math.imul(Math.floor(n) | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
};

export function willLodge(cell, day, ratio = lodgeRatioAt(day * 420)) {
  const patch = hash01(Math.floor(cell.x / 3.4) * 7919 + Math.floor(cell.z / 3.4) * 104729 + day * 1299709);
  const jitter = hash01(Math.round(cell.x * 100) * 31 + Math.round(cell.z * 100) * 17 + day * 7 + 11);
  return patch < ratio + (jitter - .5) * .28;
}

export const fullWheatYield = cell => 3 + (cell.fertility > .5 ? 1 : 0);
export const lodgedYield = full => Math.max(1, Math.round(full * FARM_TIMING_SPEC.lodgeYieldFactor));

// 预估：若从 from 拨到 to，期间每场雨的起雨时刻仍在田里的熟麦会倒伏多少。
export function predictLodging(cells, from, to, slack = 0) {
  const result = { onsets: 0, ripe: 0, lodged: 0, lostGrain: 0 };
  const start = Math.max(0, Number(from) || 0), end = Math.max(start, Number(to) || start) + Math.max(0, slack);
  for (let day = Math.floor(start / 420); day <= Math.floor(end / 420); day++) {
    const fc = forecastForDay(day);
    if (!fc.hasRain) continue;
    const onset = day * 420 + fc.start;
    if (onset <= start || onset > end) continue;
    result.onsets++;
    const ratio = lodgeRatioFor(fc);
    for (const c of cells) {
      if (c.kind !== 'wheat' || c.state !== 'ripe' || c.lodged) continue;
      result.ripe++;
      if (!willLodge(c, day, ratio)) continue;
      result.lodged++;
      result.lostGrain += fullWheatYield(c) - lodgedYield(fullWheatYield(c));
    }
  }
  return result;
}

// 拨晷候时的落点：下一时辰、下一场雨的云聚 / 雨落 / 雨霁（最远看到三日之内）。
export function dialTargets(data) {
  const now = Math.max(0, Number(data?.time) || 0);
  const day = Math.floor(now / 420), phase = now - day * 420;
  const sample = sampleWeatherAt(now, data?.rainUntil || 0);
  const nextEnd = FARM_TIMING_SPEC.shichenEnds.find(p => p > phase + .5) ?? 420;
  let cloud = -1, rain = -1, clear = -1;
  for (let d = day; d <= day + FARM_TIMING_SPEC.dialHorizonDays; d++) {
    const fc = forecastForDay(d);
    if (!fc.hasRain) continue;
    const base = d * 420;
    if (cloud < 0 && !(d === day && (sample.preRain || phase >= fc.start - 18)) && base + fc.start - 18 > now + 1) cloud = base + fc.start - 18;
    if (rain < 0 && !(d === day && phase >= fc.start - 2) && base + fc.start > now + 1) rain = base + fc.start;
    if (clear < 0 && base + fc.end > now + 1) clear = base + fc.end;
  }
  const targets = [{ id: 'shichen', label: '候至下一时辰', time: day * 420 + nextEnd }];
  if (cloud > 0) targets.push({ id: 'cloud', label: '候至云聚', time: cloud });
  if (rain > 0) targets.push({ id: 'rain', label: '候至雨落', time: rain });
  if (clear > 0) targets.push({ id: 'clear', label: '候至雨霁', time: clear });
  return targets.map(t => ({ ...t, wait: t.time - now }));
}
