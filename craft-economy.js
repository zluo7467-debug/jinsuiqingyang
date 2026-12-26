// Economy, upgrades, defaults, and craft/orders/visitors/caravan rules.
import { defaultFarmTiming, recordSunDryBatch } from './farm-timing.js';
import {
  EQUIPMENT_CATALOG, DRONE_CATALOG, ESTATE_CATALOG, GARDEN_CATALOG, GRAND_GATHER_SPEC,
  CRAFT_GOODS, CRAFT_RECIPES, SPECIAL_ORDER_STREAK_GOAL, SPECIAL_ORDER_STREAK_REWARD, SPECIAL_ORDERS,
  VISITOR_BOND_LEVELS, CRAFT_VISITORS, SOLAR_CARAVANS, RANK_TITLES, RAKE_FITTINGS,
} from './catalogs.js';

export function gardenLevel(data, id) {
  const item = Object.hasOwn(GARDEN_CATALOG, id) ? GARDEN_CATALOG[id] : null;
  if (!item) return 0;
  const value = data?.garden?.[id];
  return Number.isInteger(value) ? Math.max(0, Math.min(item.levels.length, value)) : 0;
}

export function gardenStatus(data) {
  const items = Object.values(GARDEN_CATALOG);
  const levels = items.map(item => gardenLevel(data, item.id));
  const score = levels.reduce((sum, value) => sum + value, 0);
  const maxScore = items.reduce((sum, item) => sum + item.levels.length, 0);
  return {
    score,
    maxScore,
    builtCount: levels.filter(value => value > 0).length,
    completedCount: levels.filter((value, index) => value === items[index].levels.length).length,
    totalProjects: items.length,
    title: score >= maxScore ? '耕读桃源' : score >= maxScore * 2 / 3 ? '山水入院' : score >= maxScore / 3 ? '花木成趣' : score > 0 ? '篱落有致' : '田园初居',
  };
}

export function buyGardenUpgrade(data, id) {
  const item = Object.hasOwn(GARDEN_CATALOG, id) ? GARDEN_CATALOG[id] : null;
  if (!item) return { ok: false, reason: '未知院景营造项目' };
  if (data.garden != null && (typeof data.garden !== 'object' || Array.isArray(data.garden))) return { ok: false, reason: '院景进度异常，请重新读取存档' };
  const current = data.garden?.[id] ?? 0;
  if (!Number.isInteger(current) || current < 0 || current > item.levels.length) return { ok: false, reason: '院景进度异常，请重新读取存档' };
  const tier = item.levels[current];
  if (!tier) return { ok: false, reason: '此景已臻三阶' };
  const grain = data.grain ?? 0, coins = data.coins ?? 0;
  if (!Number.isFinite(grain) || !Number.isFinite(coins) || grain < tier.grain || coins < tier.coins) {
    return { ok: false, reason: `需 ${tier.grain} 仓粮 + ${tier.coins} 通宝` };
  }
  data.garden ??= Object.fromEntries(Object.keys(GARDEN_CATALOG).map(key => [key, 0]));
  data.grain = grain - tier.grain;
  data.coins = coins - tier.coins;
  data.garden[id] = current + 1;
  return { ok: true, item, tier, level: current + 1, status: gardenStatus(data) };
}

export function defaultCraftState() {
  return {
    fragrantGrain: 0,
    roastedWheatTea: 0,
    candiedPlum: 0,
    teaPastry: 0,
    plumGiftBox: 0,
    seasonalBanquet: 0,
    dryingBatch: { goodId: 'fragrantGrain', output: 0, readyAt: 0 },
    brewingBatch: { goodId: 'plumGiftBox', output: 0, readyAt: 0 },
    giftedDay: -1,
    giftedIds: [],
    specialDay: -1,
    specialDone: [],
    gatheringDay: -1,
    caravanDay: -1,
    caravanDeals: {},
    affinity: Object.fromEntries(CRAFT_VISITORS.map(v => [v.id, 0])),
  };
}

export function ensureCraftState(data) {
  if (!data.craft || typeof data.craft !== 'object' || Array.isArray(data.craft)) {
    data.craft = defaultCraftState();
  }
  const c = data.craft;
  for (const goodId of Object.keys(CRAFT_GOODS)) {
    c[goodId] = Number.isInteger(c[goodId]) && c[goodId] >= 0 ? c[goodId] : 0;
  }
  c.dryingBatch = (c.dryingBatch && typeof c.dryingBatch === 'object')
    ? {
        goodId: Object.hasOwn(CRAFT_GOODS, c.dryingBatch.goodId) ? c.dryingBatch.goodId : 'fragrantGrain',
        output: c.dryingBatch.output || 0,
        readyAt: c.dryingBatch.readyAt || 0,
      }
    : { goodId: 'fragrantGrain', output: 0, readyAt: 0 };
  c.brewingBatch = (c.brewingBatch && typeof c.brewingBatch === 'object')
    ? {
        goodId: Object.hasOwn(CRAFT_GOODS, c.brewingBatch.goodId) ? c.brewingBatch.goodId : 'plumGiftBox',
        output: c.brewingBatch.output || 0,
        readyAt: c.brewingBatch.readyAt || 0,
      }
    : { goodId: 'plumGiftBox', output: 0, readyAt: 0 };
  if (!c.affinity || typeof c.affinity !== 'object' || Array.isArray(c.affinity)) {
    c.affinity = Object.fromEntries(CRAFT_VISITORS.map(v => [v.id, 0]));
  }
  for (const v of CRAFT_VISITORS) {
    c.affinity[v.id] = Number.isInteger(c.affinity[v.id]) && c.affinity[v.id] >= 0 ? c.affinity[v.id] : 0;
  }
  const day = Math.floor((data.time || 0) / 420);
  if (c.giftedDay !== day) { c.giftedDay = day; c.giftedIds = []; }
  if (!Array.isArray(c.giftedIds)) c.giftedIds = [];
  if (c.specialDay !== day) { c.specialDay = day; c.specialDone = []; }
  if (!Array.isArray(c.specialDone)) c.specialDone = [];
  if (!Number.isInteger(c.gatheringDay)) c.gatheringDay = -1;
  if (c.caravanDay !== day) { c.caravanDay = day; c.caravanDeals = {}; }
  if (!c.caravanDeals || typeof c.caravanDeals !== 'object' || Array.isArray(c.caravanDeals)) c.caravanDeals = {};
  return c;
}

export function visitorBondInfo(data, visitorId) {
  const c = ensureCraftState(data);
  const points = c.affinity[visitorId] || 0;
  let cur = VISITOR_BOND_LEVELS[0];
  let next = VISITOR_BOND_LEVELS[1];
  for (let i = 0; i < VISITOR_BOND_LEVELS.length; i++) {
    if (points >= VISITOR_BOND_LEVELS[i].min) {
      cur = VISITOR_BOND_LEVELS[i];
      next = VISITOR_BOND_LEVELS[i + 1] || null;
    }
  }
  return { points, level: cur.level, title: cur.title, nextMin: next ? next.min : null };
}

export function hasVisitorPerk(data, visitorId) {
  return visitorBondInfo(data, visitorId).level >= 3;
}

export function dryingDurationFor(data, recipeId = 'sunDry') {
  const rec = CRAFT_RECIPES[recipeId] || CRAFT_RECIPES.sunDry;
  const lv = Math.max(1, Math.min(3, gardenLevel(data, 'harvestCourt') || 1));
  const base = rec.durations[lv - 1];
  return hasVisitorPerk(data, 'herbalist') ? Math.max(8, Math.ceil(base * 0.85)) : base;
}

export function brewingDurationFor(data, recipeId = 'plumGiftBox') {
  const rec = CRAFT_RECIPES[recipeId] || CRAFT_RECIPES.plumGiftBox;
  const lv = Math.max(1, Math.min(3, gardenLevel(data, 'teaPavilion') || 1));
  const base = rec.durations[lv - 1];
  return hasVisitorPerk(data, 'herbalist') ? Math.max(8, Math.ceil(base * 0.85)) : base;
}

function checkCraftInputs(data, c, input) {
  for (const [k, qty] of Object.entries(input)) {
    const have = Object.hasOwn(CRAFT_GOODS, k) ? (c[k] || 0) : (data[k] || 0);
    if (have < qty) {
      const label = Object.hasOwn(CRAFT_GOODS, k) ? `【${CRAFT_GOODS[k].name}】` : (k === 'grain' ? '仓粮' : k === 'compost' ? '甘露肥' : k);
      return `尚缺 ${label} ×${qty - have}（需 ${qty}，现有 ${have}）。`;
    }
  }
  return null;
}

function spendCraftInputs(data, c, input) {
  for (const [k, qty] of Object.entries(input)) {
    if (Object.hasOwn(CRAFT_GOODS, k)) c[k] -= qty;
    else data[k] -= qty;
  }
}

export function startDryingRecipe(data, recipeId = 'sunDry', weather = 'sun') {
  const c = ensureCraftState(data);
  const rec = CRAFT_RECIPES[recipeId];
  if (!rec || rec.station !== 'drying') return { ok: false, reason: '未知晒场配方' };
  const lv = gardenLevel(data, 'harvestCourt');
  if (lv < rec.minGardenLevel) {
    return {
      ok: false,
      needBuild: 'harvestCourt',
      reason: rec.minGardenLevel === 1
        ? '需先在工坊「院景营造」建成一阶【丰穗晒场 · 晒谷竹席】方可摊晒。'
        : `需先将【丰穗晒场】升至 ${rec.minGardenLevel} 阶方可制作【${rec.name}】。`,
    };
  }
  if (rec.requiresSun && weather === 'rain') return { ok: false, reason: '细雨湿气重，不宜摊晒；待雨歇天晴再来晒场作业。' };
  if (c.dryingBatch.output > 0) {
    const left = Math.max(0, Math.ceil(c.dryingBatch.readyAt - (data.time || 0)));
    const curName = CRAFT_GOODS[c.dryingBatch.goodId]?.name || '晴晒香谷';
    return { ok: false, reason: left > 0 ? `竹匾上正晒制【${curName}】，还需 ${left} 秒收香。` : `上一批【${curName}】已成，请先收起。` };
  }
  const missing = checkCraftInputs(data, c, rec.input);
  if (missing) return { ok: false, reason: missing };
  const dur = dryingDurationFor(data, rec.id);
  const [[outGood, outQty]] = Object.entries(rec.output);
  spendCraftInputs(data, c, rec.input);
  c.dryingBatch = { goodId: outGood, output: outQty, readyAt: (data.time || 0) + dur };
  return { ok: true, duration: dur, output: outQty, goodId: outGood, message: `已开始【${rec.name}】，${dur} 秒后收得 ${outQty} 份【${CRAFT_GOODS[outGood].name}】！` };
}

export function startSunDrying(data, weather = 'sun') {
  return startDryingRecipe(data, 'sunDry', weather);
}

export function craftTeaPastry(data) {
  const c = ensureCraftState(data);
  if (gardenLevel(data, 'teaPavilion') < 1) return { ok: false, needBuild: 'teaPavilion', reason: '需先在工坊「院景营造」建成一阶【梅竹茶寮 · 石案竹席】方可焙茶装匣。' };
  const rec = CRAFT_RECIPES.teaPastry;
  const missing = checkCraftInputs(data, c, rec.input);
  if (missing) return { ok: false, reason: missing };
  spendCraftInputs(data, c, rec.input);
  c.teaPastry += rec.output.teaPastry;
  data.stats.crafted = (data.stats.crafted || 0) + 1;
  return { ok: true, output: 1, message: '茶香与麦香相融 · 制成【清茗麦香匣】 ×1！' };
}

export function startBrewingRecipe(data, recipeId = 'plumGiftBox') {
  const c = ensureCraftState(data);
  const rec = CRAFT_RECIPES[recipeId];
  if (!rec || rec.station !== 'tea-craft' || rec.durations[0] === 0) return { ok: false, reason: '未知茶寮炉灶配方' };
  const lv = gardenLevel(data, 'teaPavilion');
  if (lv < rec.minGardenLevel) {
    return {
      ok: false,
      needBuild: 'teaPavilion',
      reason: rec.minGardenLevel === 1
        ? '需先在工坊「院景营造」建成一阶【梅竹茶寮 · 石案竹席】方可煮梅制礼。'
        : `需先将【梅竹茶寮】升至 ${rec.minGardenLevel} 阶方可合制【${rec.name}】。`,
    };
  }
  if (c.brewingBatch.output > 0) {
    const left = Math.max(0, Math.ceil(c.brewingBatch.readyAt - (data.time || 0)));
    const curName = CRAFT_GOODS[c.brewingBatch.goodId]?.name || '煮梅酿酒礼盒';
    return { ok: false, reason: left > 0 ? `炉上正温火精制【${curName}】，还需 ${left} 秒成礼。` : `上一份【${curName}】已成，请先收起。` };
  }
  const missing = checkCraftInputs(data, c, rec.input);
  if (missing) return { ok: false, reason: missing };
  const dur = brewingDurationFor(data, rec.id);
  const [[outGood, outQty]] = Object.entries(rec.output);
  spendCraftInputs(data, c, rec.input);
  c.brewingBatch = { goodId: outGood, output: outQty, readyAt: (data.time || 0) + dur };
  return { ok: true, duration: dur, output: outQty, goodId: outGood, message: `茶寮温火精制中，${dur} 秒后制成【${CRAFT_GOODS[outGood].name}】 ×${outQty}！` };
}

export function startPlumGiftBrew(data) {
  return startBrewingRecipe(data, 'plumGiftBox');
}

export function finishCraftBatches(data) {
  const c = ensureCraftState(data);
  const now = data.time || 0;
  let dried = 0, brewed = 0, driedGood = null, brewedGood = null;
  if (c.dryingBatch.output > 0 && now >= c.dryingBatch.readyAt) {
    dried = c.dryingBatch.output;
    driedGood = Object.hasOwn(CRAFT_GOODS, c.dryingBatch.goodId) ? c.dryingBatch.goodId : 'fragrantGrain';
    c[driedGood] = (c[driedGood] || 0) + dried;
    c.dryingBatch = { goodId: 'fragrantGrain', output: 0, readyAt: 0 };
    data.stats.crafted = (data.stats.crafted || 0) + dried;
    recordSunDryBatch(data, driedGood);
  }
  if (c.brewingBatch.output > 0 && now >= c.brewingBatch.readyAt) {
    brewed = c.brewingBatch.output;
    brewedGood = Object.hasOwn(CRAFT_GOODS, c.brewingBatch.goodId) ? c.brewingBatch.goodId : 'plumGiftBox';
    c[brewedGood] = (c[brewedGood] || 0) + brewed;
    c.brewingBatch = { goodId: 'plumGiftBox', output: 0, readyAt: 0 };
    data.stats.crafted = (data.stats.crafted || 0) + brewed;
  }
  return { dried, brewed, driedGood, brewedGood };
}

export function consumeCraftGood(data, goodId) {
  const c = ensureCraftState(data);
  const good = CRAFT_GOODS[goodId];
  if (!good || !good.consumable) return { ok: false, reason: '此物宜作礼赠或交付特单，不可直接品用。' };
  if ((c[goodId] || 0) < 1) return { ok: false, reason: `行囊中尚无【${good.name}】。` };
  c[goodId] -= 1;
  if (goodId === 'roastedWheatTea') {
    data.water = 100;
    data.plumBuffUntil = Math.max(data.time || 0, data.plumBuffUntil || 0) + 90;
    return { ok: true, good, message: '轻啜一盏【焙炒金麦茶】· 水壶蓄满至 100%，青梅提效 +90s！' };
  }
  if (goodId === 'candiedPlum') {
    data.seeds = (data.seeds || 0) + 6;
    data.compost = (data.compost || 0) + 3;
    return { ok: true, good, message: '细品【蜜渍青梅干】生津聚力 · 获良种 +6、甘露肥 +3！' };
  }
  if (goodId === 'teaPastry') {
    data.water = Math.min(100, (data.water || 0) + 50);
    data.plumBuffUntil = Math.max(data.time || 0, data.plumBuffUntil || 0) + 60;
    return { ok: true, good, message: '佐茶品尝【清茗麦香匣】· 水壶 +50%，青梅提效 +60s！' };
  }
  return { ok: false, reason: '暂不支持自用此风物' };
}

export function hostTeaGathering(data) {
  const c = ensureCraftState(data);
  if (gardenLevel(data, 'teaPavilion') < 2) {
    return { ok: false, needBuild: 'teaPavilion', reason: '需将【梅竹茶寮】升至 2 阶方可设席举办【茶寮雅集】。' };
  }
  const day = Math.floor((data.time || 0) / 420);
  if (c.gatheringDay === day) return { ok: false, reason: '今日已举办过茶寮雅集，明日再邀诸友共叙。' };
  if ((c.seasonalBanquet || 0) < 1) return { ok: false, reason: '举办雅集需备妥 1 份【芒种岁礼全席】。' };
  c.seasonalBanquet -= 1;
  c.gatheringDay = day;
  const reward = { coins: 160, seeds: 18, compost: 6, plumBuffBonus: 240 };
  data.coins = (data.coins || 0) + reward.coins;
  data.seeds = (data.seeds || 0) + reward.seeds;
  data.compost = (data.compost || 0) + reward.compost;
  data.plumBuffUntil = Math.max(data.time || 0, data.plumBuffUntil || 0) + reward.plumBuffBonus;
  let reachedMaxBond = false;
  for (const v of CRAFT_VISITORS) {
    c.affinity[v.id] = (c.affinity[v.id] || 0) + 1;
    if (visitorBondInfo(data, v.id).level >= 3) reachedMaxBond = true;
  }
  data.stats.gifted = (data.stats.gifted || 0) + 1;
  return {
    ok: true,
    reward,
    reachedMaxBond,
    message: '【茶寮雅集】宾主尽欢！全体访客好感 +1，获丰年通宝 +160、良种 +18、甘露肥 +6、青梅提效 +240s！',
  };
}

export function fulfillSpecialOrder(data, orderId) {
  const c = ensureCraftState(data);
  const order = SPECIAL_ORDERS.find(o => o.id === orderId);
  if (!order) return { ok: false, reason: '未知风物特单' };
  if (c.specialDone.includes(order.id)) return { ok: false, reason: '今日已交付此单，明日再续。' };
  for (const [goodId, qty] of Object.entries(order.need)) {
    if ((c[goodId] || 0) < qty) {
      const name = CRAFT_GOODS[goodId]?.name || goodId;
      return { ok: false, reason: `尚缺【${name}】×${qty - (c[goodId] || 0)}。` };
    }
  }
  for (const [goodId, qty] of Object.entries(order.need)) c[goodId] -= qty;
  const merchantPerk = hasVisitorPerk(data, 'merchant');
  const reward = { ...order.reward };
  if (merchantPerk && reward.coins) reward.coins = Math.round(reward.coins * 1.15);
  for (const [k, v] of Object.entries(reward)) data[k] = (data[k] ?? 0) + v;
  c.specialDone.push(order.id);
  let streakBonus = null;
  if (c.specialDone.length === SPECIAL_ORDER_STREAK_GOAL) {
    streakBonus = { ...SPECIAL_ORDER_STREAK_REWARD };
    for (const [k, v] of Object.entries(streakBonus)) data[k] = (data[k] ?? 0) + v;
  }
  return { ok: true, order, reward, streakBonus, merchantPerk };
}

export function giftToVisitor(data, visitorId, goodId) {
  const c = ensureCraftState(data);
  const visitor = CRAFT_VISITORS.find(v => v.id === visitorId);
  if (!visitor) return { ok: false, reason: '未找到此位访客' };
  if (!Object.hasOwn(CRAFT_GOODS, goodId)) return { ok: false, reason: '未知风物礼赠' };
  if (c.giftedIds.includes(visitor.id)) return { ok: false, reason: `今日已向${visitor.name}赠礼，明日再叙。` };
  if ((c[goodId] || 0) < 1) return { ok: false, reason: `行囊中尚无【${CRAFT_GOODS[goodId].name}】。` };
  c[goodId] -= 1;
  c.giftedIds.push(visitor.id);
  const liked = visitor.likes.includes(goodId) || goodId === 'seasonalBanquet';
  const prevBond = visitorBondInfo(data, visitor.id);
  const gain = liked ? 2 : 1;
  c.affinity[visitor.id] = (c.affinity[visitor.id] || 0) + gain;
  const bond = visitorBondInfo(data, visitor.id);
  const reward = { ...(liked ? visitor.rewardLiked : visitor.rewardNormal) };
  if (bond.level >= 3) {
    if (visitor.id === 'chen') reward.seeds = (reward.seeds || 0) + 6;
    if (visitor.id === 'swordsman' && liked) reward.plumBuffBonus = (reward.plumBuffBonus || 0) + 60;
    if (visitor.id === 'painter') reward.coins = (reward.coins || 0) + 18;
  }
  for (const [k, v] of Object.entries(reward)) {
    if (k === 'plumBuffBonus') {
      data.plumBuffUntil = Math.max(data.time || 0, data.plumBuffUntil || 0) + v;
    } else {
      data[k] = (data[k] ?? 0) + v;
    }
  }
  data.stats.gifted = (data.stats.gifted || 0) + 1;
  return {
    ok: true,
    visitor,
    good: CRAFT_GOODS[goodId],
    liked,
    reward,
    bond,
    bondUp: bond.level > prevBond.level,
    quote: liked ? visitor.quoteLiked : visitor.quoteNormal,
  };
}

export function getSolarCaravan(data, weather = 'sun') {
  const day = Math.floor((data?.time || 0) / 420);
  if ((day + 1) % 3 === 0) return SOLAR_CARAVANS.mangzhongFair;
  if (weather === 'rain') return SOLAR_CARAVANS.rainHerb;
  return SOLAR_CARAVANS.sunTea;
}

export function sellToCaravan(data, weather, offerId) {
  const c = ensureCraftState(data);
  const ev = getSolarCaravan(data, weather);
  const offer = ev.offers.find(o => o.id === offerId);
  if (!offer) return { ok: false, reason: '当前商队暂无此项收购。' };
  const used = c.caravanDeals[offer.id] || 0;
  if (used >= offer.limit) return { ok: false, reason: '今日此项商队收购已满额。' };
  for (const [gid, qty] of Object.entries(offer.need)) {
    if ((c[gid] || 0) < qty) return { ok: false, reason: `尚缺【${CRAFT_GOODS[gid]?.name || gid}】×${qty - (c[gid] || 0)}。` };
  }
  for (const [gid, qty] of Object.entries(offer.need)) c[gid] -= qty;
  const reward = { ...offer.reward };
  for (const [k, v] of Object.entries(reward)) data[k] = (data[k] ?? 0) + v;
  c.caravanDeals[offer.id] = used + 1;
  return { ok: true, caravan: ev, offer, reward };
}

export function buyFromCaravan(data, weather, dealId) {
  const c = ensureCraftState(data);
  const ev = getSolarCaravan(data, weather);
  const deal = ev.deals.find(d => d.id === dealId);
  if (!deal) return { ok: false, reason: '当前商队暂无此项货品。' };
  const used = c.caravanDeals[deal.id] || 0;
  if (used >= deal.limit) return { ok: false, reason: '今日此项限量货品已兑完。' };
  if ((data.coins || 0) < deal.costCoins) return { ok: false, reason: `丰年通宝不足（需 ${deal.costCoins} 通宝）。` };
  if (deal.effect === 'finishBatch' && c.dryingBatch.output === 0 && c.brewingBatch.output === 0) {
    return { ok: false, reason: '当前晒场与茶寮均无进行中的批次，无需使用速成秘炭。' };
  }
  data.coins -= deal.costCoins;
  c.caravanDeals[deal.id] = used + 1;
  let finished = null;
  let reachedMaxBond = false;
  if (deal.effect === 'seeds') data.seeds = (data.seeds || 0) + deal.amount;
  else if (deal.effect === 'compost') data.compost = (data.compost || 0) + deal.amount;
  else if (deal.effect === 'allAffinity') {
    for (const v of CRAFT_VISITORS) {
      c.affinity[v.id] = (c.affinity[v.id] || 0) + deal.amount;
      if (visitorBondInfo(data, v.id).level >= 3) reachedMaxBond = true;
    }
  } else if (deal.effect === 'finishBatch') {
    if (c.dryingBatch.output > 0) c.dryingBatch.readyAt = data.time || 0;
    if (c.brewingBatch.output > 0) c.brewingBatch.readyAt = data.time || 0;
    finished = finishCraftBatches(data);
  }
  return { ok: true, caravan: ev, deal, finished, reachedMaxBond };
}

export function farmerRank(data) {
  const estateScore = Object.values(data.estate || {}).filter(Boolean).length * 2;
  const score = (data.contractsDone || 0) * 2 + (data.pentadStage || 0) * 2 + Object.values(data.drones || {}).reduce((a, b) => a + b, 0) + estateScore;
  let cur = { level: 1, ...RANK_TITLES[0] };
  RANK_TITLES.forEach((r, idx) => { if (score >= r.min) cur = { level: idx + 1, ...r }; });
  return cur;
}

export function makeDefaults() {
  return {
    version: 3,
    rakeLevel: 0,
    grain: 0,
    coins: 0,
    seeds: 36,
    water: 100,
    compost: 6,
    straw: 0,
    fertCarry: 0,
    time: 0,
    pack: { grain: 0, straw: 0 },
    trailer: { grain: 0, straw: 0 },
    compostBatch: { input: 0, output: 0, readyAt: 0 },
    visitedFields: [],
    stats: {
      harvested: 0, sown: 0, transplanted: 0, brookPlanted: 0, watered: 0,
      regrown: 0, driven: 0, walked: 0, work: 0, collected: 0,
      delivered: 0, composted: 0, fertilized: 0, crafted: 0, gifted: 0,
    },
    cards: [],
    stamps: [],
    upgrades: [],
    equipment: { sickle: 0, magnet: 0, planter: 0, waterer: 0, tractor: 0 },
    drones: { seeder: 0, nectar: 0, harvester: 0 },
    dronePolicy: { target: 'auto', pace: 'normal' },
    estate: { archway: false, lanterns: false, aqueduct: false, spiritVat: false },
    garden: Object.fromEntries(Object.keys(GARDEN_CATALOG).map(id => [id, 0])),
    craft: defaultCraftState(),
    farmTiming: defaultFarmTiming(),
    pentadStage: 0,
    contractsDone: 0,
    activeContract: null,
    plumBuffUntil: 0,
    legacySkillCount: 0,
    sluiceReady: 0,
    tractorUnlocked: false,
    rainUntil: 0,
    rainReady: 0,
    rainMoldActive: false,
    muted: false,
    volume: .75,
    quality: 'auto',
    started: false,
    chenGreetDay: -1,
    lastContractId: '',
    lookSensitivity: 1,
    reduceShake: false,
  };
}

export function exchangeGrainForCoins(data, grainAmount = 20) {
  const amt = Math.max(1, Math.floor(Number(grainAmount) || 0));
  if ((data.grain || 0) < amt) return { ok: false, reason: `仓粮不足 ${amt} 份，先去收割归仓吧。` };
  const rate = Math.max(1, farmerRank(data).price + ((data.estate?.archway || (data.garden?.harvestCourt || 0) >= 3) ? 1 : 0));
  const coins = amt * rate;
  data.grain -= amt;
  data.coins = (data.coins || 0) + coins;
  return { ok: true, grain: amt, coins, rate };
}

export const cargoFor = (data, mode) => mode === 'drive' ? data.trailer : data.pack;
export const cargoTotal = cargo => cargo.grain + cargo.straw;
export const cargoCapacity = (data, mode) => {
  const mag = data.equipment?.magnet || 0;
  const trk = data.equipment?.tractor || 0;
  const woven = data.upgrades.includes('wovenBasket');
  if (mode === 'drive') {
    return 160 + (woven ? 80 : 0) + (mag >= 2 ? 80 : 0) + (mag >= 4 ? 140 : 0) + (trk >= 2 ? 120 : 0);
  }
  const packMap = [36, 60, 90, 130, 180];
  return (packMap[Math.min(4, mag)] || 36) + (woven ? 24 : 0);
};

export function fitRake(data) {
  const next = RAKE_FITTINGS[data.rakeLevel];
  if (!next || data.grain < next.cost) return false;
  data.grain -= next.cost;
  data.rakeLevel++;
  return true;
}

export function buyEquipment(data, slot) {
  const cat = EQUIPMENT_CATALOG[slot];
  if (!cat) return { ok: false, reason: '未知装备线' };
  data.equipment = data.equipment || { sickle: 0, magnet: 0, planter: 0, waterer: 0, tractor: 0 };
  const cur = data.equipment[slot] || 0;
  const tier = cat.levels[cur];
  if (!tier) return { ok: false, reason: '已升至最高阶' };
  if (data.grain < tier.grain || (data.coins || 0) < tier.coins) return { ok: false, reason: '仓粮或通宝不足' };
  data.grain -= tier.grain;
  data.coins = (data.coins || 0) - tier.coins;
  data.equipment[slot] = cur + 1;
  if (slot === 'magnet' && data.rakeLevel < Math.min(2, data.equipment.magnet)) data.rakeLevel = Math.min(2, data.equipment.magnet);
  return { ok: true, tier, level: cur + 1 };
}

export function buyOrUpgradeDrone(data, kind) {
  const cat = DRONE_CATALOG[kind];
  if (!cat) return { ok: false, reason: '未知飞鸢形制' };
  data.drones = data.drones || { seeder: 0, nectar: 0, harvester: 0 };
  const cur = data.drones[kind] || 0;
  const tier = cat.levels[cur];
  if (!tier) return { ok: false, reason: '飞鸢已满阶精制' };
  if (data.grain < tier.grain || (data.coins || 0) < tier.coins) return { ok: false, reason: '仓粮或通宝不足' };
  data.grain -= tier.grain;
  data.coins = (data.coins || 0) - tier.coins;
  data.drones[kind] = cur + 1;
  return { ok: true, tier, level: cur + 1 };
}

export function buyEstate(data, id) {
  const item = ESTATE_CATALOG[id];
  if (!item) return { ok: false, reason: '未知院景项目' };
  data.estate = data.estate || { archway: false, lanterns: false, aqueduct: false, spiritVat: false };
  if (data.estate[id]) return { ok: false, reason: '已建成该院景' };
  if (data.grain < item.grain || (data.coins || 0) < item.coins) return { ok: false, reason: '仓粮或通宝不足' };
  data.grain -= item.grain;
  data.coins = (data.coins || 0) - item.coins;
  data.estate[id] = true;
  return { ok: true, item };
}

export function buyGrandGather(data) {
  data.upgrades = data.upgrades || [];
  if (data.upgrades.includes('grandGather')) return { ok: false, reason: '已习得【万穗归仓】' };
  if ((data.grain || 0) < GRAND_GATHER_SPEC.grain || (data.coins || 0) < GRAND_GATHER_SPEC.coins) {
    return { ok: false, reason: `需 ${GRAND_GATHER_SPEC.grain} 仓粮 + ${GRAND_GATHER_SPEC.coins} 通宝方可购习【万穗归仓】` };
  }
  data.grain -= GRAND_GATHER_SPEC.grain;
  data.coins = (data.coins || 0) - GRAND_GATHER_SPEC.coins;
  data.upgrades.push('grandGather');
  return { ok: true, item: GRAND_GATHER_SPEC };
}
