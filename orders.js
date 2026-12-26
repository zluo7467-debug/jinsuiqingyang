// Solar term pentads (芒种三候), Daily Orders (今日委托), and Endless Urgent Contracts (司农加急货单).
export const DAY_LENGTH = 420;

export const PENTAD_CHAPTERS = [
  {
    id: 'mantis',
    kicker: '一候 · 螳螂生',
    title: '开镰入仓，溪田插青',
    desc: '累计归仓 9 份谷物并亲手在溪边水田插下 3 格新秧，解锁「小满号」农车与百工改装台。',
    goals: [
      { label: '粮', need: 9, value: d => d.stats.delivered },
      { label: '秧', need: 3, value: d => d.stats.brookPlanted },
    ],
    reward: { coins: 20, seeds: 24 },
  },
  {
    id: 'shrike',
    kicker: '二候 · 鵙始鸣',
    title: '龙口夺麦，趁雨插青',
    desc: '云聚将雨时抢割熟麦并在雨前归仓 8 束，趁时雨亲手插下 4 格青秧，再到书案日晷拨一次晷。',
    goals: [
      { label: '抢', need: 8, value: d => d.farmTiming?.rushDelivered || 0 },
      { label: '雨插', need: 4, value: d => d.farmTiming?.rainTransplanted || 0 },
      { label: '拨晷', need: 1, value: d => d.farmTiming?.dialTurns || 0 },
    ],
    reward: { coins: 60, compost: 8, grain: 20 },
  },
  {
    id: 'mockingbird',
    kicker: '三候 · 反舌无声',
    title: '雨霁晒谷，新禾成熟',
    desc: '雨霁天晴在丰穗晒场晒出 1 批晴晒香谷，收割 6 格亲手种下的新禾，并亲手插满 9 格水稻。',
    goals: [
      { label: '晒', need: 1, value: d => d.farmTiming?.sunDriedBatches || 0 },
      { label: '新禾', need: 6, value: d => d.stats.regrown },
      { label: '插秧', need: 9, value: d => d.farmTiming?.handTransplanted || 0 },
    ],
    reward: { coins: 90, compost: 16, grain: 30 },
  },
  {
    id: 'harvest-feast',
    kicker: '终章 · 岁时礼成',
    title: '观候知时，顺岁稼穑',
    desc: '累计归仓 150 份谷物、晴晒香谷 3 批，并放飞 1 架司农飞鸢，展开终章卷轴。',
    goals: [
      { label: '粮', need: 150, value: d => d.stats.delivered },
      { label: '晒', need: 3, value: d => d.farmTiming?.sunDriedBatches || 0 },
      { label: '鸢', need: 1, value: d => Object.values(d.drones || {}).filter(v => v > 0).length },
    ],
    reward: { coins: 200, grain: 60 },
  },
];

const goalValue = (goal, d) => Math.max(0, Math.floor(goal.value(d) || 0));
for (const chapter of PENTAD_CHAPTERS) {
  chapter.goalLabel = d => chapter.goals.map(g => `${g.label}${Math.min(g.need, goalValue(g, d))}/${g.need}`).join(' · ');
  chapter.progress = d => chapter.goals.reduce((sum, g) => sum + Math.min(1, goalValue(g, d) / g.need), 0) / chapter.goals.length * 100;
  chapter.done = d => chapter.goals.every(g => goalValue(g, d) >= g.need);
}

export function advancePentad(data) {
  const stage = data.pentadStage || 0;
  const chapter = PENTAD_CHAPTERS[stage];
  if (!chapter || !chapter.done(data)) return null;
  for (const [k, v] of Object.entries(chapter.reward)) {
    data[k] = (data[k] ?? 0) + v;
  }
  data.pentadStage = stage + 1;
  return chapter;
}

export const ORDER_POOL = [
  { id: 'reap', who: '司农仓 · 老陈', title: '割一片熟麦', stat: 'harvested', goal: [10, 18, 28], reward: { grain: 5, coins: 8 }, tool: 'harvest', where: 'ripe', allowDrone: true },
  { id: 'haul', who: '司农仓 · 老陈', title: '送谷入仓', stat: 'delivered', goal: [12, 24, 38], reward: { seeds: 10, coins: 12 }, where: 'granary', allowDrone: true },
  { id: 'gather', who: '阿禾伴行', title: '聚拢金穗', stat: 'collected', goal: [8, 16, 26], reward: { grain: 4, coins: 6 }, tool: 'collect', where: 'sheaf', allowDrone: true },
  { id: 'plant', who: '溪边婶婶', title: '快播新苗与秧', stat: 'sown', goal: [6, 12, 18], reward: { compost: 3, coins: 9 }, tool: 'seed', where: 'empty', allowDrone: true },
  { id: 'tend', who: '溪边婶婶', title: '甘露润养青苗', stat: 'watered', goal: [4, 9, 14], reward: { seeds: 8, coins: 8 }, tool: 'water', where: 'growing', allowDrone: true },
  { id: 'feed', who: '生态酵罐', title: '带肥育沃土', stat: 'fertilized', goal: [2, 5, 9], reward: { grain: 6, coins: 10 }, tool: 'water', where: 'growing', allowDrone: true },
  { id: 'compost', who: '生态酵罐', title: '秸秆发酵转肥', stat: 'composted', goal: [4, 8, 12], reward: { seeds: 8, coins: 8 }, where: 'granary', allowDrone: true },
  { id: 'stroll', who: '小狗阿禾', title: '巡田赏景一圈', stat: 'walked', goal: [80, 140, 200], reward: { grain: 3, coins: 6 }, where: 'walk', allowDrone: false },
];

export const CONTRACT_POOL = [
  { id: 'c_reap', title: '开镰 · 趁晴刈麦', stat: 'harvested', goals: [8, 18, 32, 50], tool: 'harvest', where: 'ripe', rewardCoins: 24, rewardGrain: 6, rewardSeeds: 8, allowDrone: true },
  { id: 'c_haul', title: '入仓 · 新谷颗粒归仓', stat: 'delivered', goals: [10, 24, 42, 64], where: 'granary', rewardCoins: 30, rewardCompost: 4, allowDrone: true },
  { id: 'c_rice', title: '插青 · 溪田补秧', stat: 'transplanted', goals: [6, 12, 20, 32], tool: 'seed', where: 'emptyRice', rewardCoins: 34, rewardCompost: 5, allowDrone: true },
  { id: 'c_tend', title: '润苗 · 甘露护青', stat: 'watered', goals: [5, 10, 16, 24], tool: 'water', where: 'tendTarget', rewardCoins: 24, rewardGrain: 8, allowDrone: true },
  { id: 'c_stroll', title: '巡田 · 携犬看禾', stat: 'walked', goals: [90, 140, 200, 260], where: 'walk', rewardCoins: 22, rewardSeeds: 12, allowDrone: false },
  { id: 'c_regrow', title: '新熟 · 收自种新禾', stat: 'regrown', goals: [6, 12, 20, 30], tool: 'harvest', where: 'regrowTarget', rewardCoins: 38, rewardCompost: 6, allowDrone: true },
  { id: 'c_compost', title: '沤肥 · 秸秆还田', stat: 'composted', goals: [6, 12, 18, 26], where: 'compostStation', rewardCoins: 28, rewardSeeds: 14, allowDrone: true },
  { id: 'c_sow', title: '补种 · 趁雨抢播', stat: 'sown', goals: [10, 20, 32, 48], tool: 'seed', where: 'empty', rewardCoins: 26, rewardSeeds: 16, allowDrone: true },
];
const STORY_SEQUENCE = ['c_reap', 'c_haul', 'c_rice', 'c_tend', 'c_stroll', 'c_regrow', 'c_compost'];

export function resolveTaskGuidance(taskDef, cells, data, { weather = 'sun', pos = { x: 0, z: 0 } } = {}) {
  const nearest = (predicate) => {
    let best = null, dist = Infinity;
    for (const c of cells) {
      if (!predicate(c)) continue;
      const d = Math.hypot(c.x - pos.x, c.z - pos.z);
      if (d < dist) { dist = d; best = c; }
    }
    return best;
  };
  const where = taskDef?.where || 'ripe';
  const title = taskDef?.title || '农事目标';

  if (where === 'granary') return { ok: true, stationId: 'granary', tool: null, cell: null, message: '前往「千石交割仓」交割谷物或发酵秸秆。' };
  if (where === 'compostStation') return { ok: true, stationId: 'compost', tool: null, cell: null, message: '前往东南「生态堆肥圃」或交割仓精制甘露肥。' };
  if (where === 'workshop') return { ok: true, stationId: 'workshop', tool: null, cell: null, message: '前往「百工农具改装台」升级农具。' };
  if (where === 'drones') return { ok: true, stationId: 'drone-bay', tool: null, cell: null, message: '前往北侧「司农飞鸢观星台」调遣飞鸢。' };
  if (where === 'walk') return { ok: true, stationId: null, tool: null, cell: null, message: '沿田埂漫步或按 Q 唤阿禾伴行巡田。' };
  if (where === 'dial') return { ok: true, stationId: 'contract-board', tool: null, cell: null, message: '前往大院「楠木岁时书案」按 R 拨晷知时。' };
  if (where === 'drying') return { ok: true, stationId: 'sun-court', tool: null, cell: null, message: '前往「丰穗晒场」趁晴摊晒新谷（雨天暂歇）。' };

  if (where === 'sheaf') {
    const sheaf = nearest(c => c.dropGrain > 0 || c.dropStraw > 0);
    if (sheaf) return { ok: true, stationId: null, tool: 'harvest', cell: sheaf, message: `已标出待拾麦束（${title}）。` };
    const ripe = nearest(c => c.state === 'ripe' && !(weather === 'rain' && c.kind === 'wheat'));
    return {
      ok: false,
      stationId: null,
      tool: ripe ? 'harvest' : null,
      cell: ripe,
      message: ripe ? '田间暂无散落麦束，已导往熟田先开镰落穗。' : '当前没有散落麦束，待熟稻可割时再聚拢入篓。',
    };
  }

  if (where === 'emptyRice') {
    const emptyRice = nearest(c => c.kind === 'rice' && c.state === 'empty');
    if (emptyRice) return { ok: true, stationId: null, tool: 'seed', cell: emptyRice, message: '水田有空位，按 2 即可亲手插青秧。' };
    const ripeRice = nearest(c => c.kind === 'rice' && c.state === 'ripe');
    if (ripeRice) return { ok: false, stationId: null, tool: 'harvest', cell: ripeRice, message: '水田暂满熟稻，先割一片金稻腾出插秧空位。' };
    return { ok: false, stationId: 'contract-board', tool: null, cell: null, message: '水田新秧正在长苗，可开水闸润苗，或去书案日晷拨晷候时。' };
  }

  if (where === 'regrowTarget') {
    const ripeOwn = nearest(c => c.state === 'ripe' && c.playerSown && !(weather === 'rain' && c.kind === 'wheat'));
    if (ripeOwn) return { ok: true, stationId: null, tool: 'harvest', cell: ripeOwn, message: '你亲手种下的新禾已成熟，快去收割！' };
    if (weather === 'rain') {
      const rainOwnWheat = nearest(c => c.state === 'ripe' && c.playerSown && c.kind === 'wheat');
      if (rainOwnWheat) return { ok: false, stationId: 'contract-board', tool: null, cell: rainOwnWheat, message: '你种的新麦已熟，雨停即可开镰（可先去溪田插秧，或去书案拨晷候至雨霁）。' };
    }
    const growOwn = nearest(c => c.state === 'growing' && c.playerSown);
    if (growOwn) {
      return {
        ok: false,
        stationId: null,
        tool: 'water',
        cell: growOwn,
        message: growOwn.rainFed ? '你种的作物即将金熟，稍候片刻即可收获。' : '你种的作物尚未成熟（需经一场降雨方能金熟），可先甘露润苗，或去书案拨晷候至雨落。',
      };
    }
    const emptyAny = nearest(c => c.state === 'empty');
    return { ok: false, stationId: null, tool: 'seed', cell: emptyAny, message: '需要先亲手播下一片麦种或青秧，已指引最近空田。' };
  }

  if (where === 'tendTarget' || where === 'growing') {
    const strict = nearest(c => c.state === 'growing' && c.playerSown && !c.tended);
    if (strict) return { ok: true, stationId: null, tool: 'water', cell: strict, message: '已标出尚未照料的自播新苗，按 3 洒甘露润养。' };
    const growAny = where === 'growing' ? nearest(c => c.state === 'growing' && (!c.tended || c.wet < .8)) : null;
    if (growAny) return { ok: true, stationId: null, tool: 'water', cell: growAny, message: '已标出偏旱幼苗，按 3 补充甘露水分。' };
    const empty = nearest(c => c.state === 'empty');
    return { ok: false, stationId: null, tool: 'seed', cell: empty, message: '当前没有尚未照料的自播新苗，需要先播下一片新苗。' };
  }

  if (where === 'empty') {
    const empty = nearest(c => c.state === 'empty');
    if (empty) return { ok: true, stationId: null, tool: 'seed', cell: empty, message: '已导往空田，按 2 即可播种或插秧。' };
    const ripe = nearest(c => c.state === 'ripe' && !(weather === 'rain' && c.kind === 'wheat'));
    return { ok: false, stationId: null, tool: ripe ? 'harvest' : null, cell: ripe, message: ripe ? '田地都已种满，先割一片熟田再播吧。' : '田地全在生长中，可先照料新苗或小憩候时。' };
  }

  // 默认：harvest / ripe
  const ripe = nearest(c => c.state === 'ripe' && !(weather === 'rain' && c.kind === 'wheat'));
  if (ripe) return { ok: true, stationId: null, tool: 'harvest', cell: ripe, message: weather === 'rain' ? '雨天可采水田熟稻，已导往水田！' : '已导往最近熟田，按 1 挥镰收割。' };
  if (weather === 'rain') {
    const riceEmpty = nearest(c => c.kind === 'rice' && c.state === 'empty');
    return { ok: false, stationId: riceEmpty ? null : 'workshop', tool: riceEmpty ? 'seed' : null, cell: riceEmpty, message: '雨天湿麦不可割，正适合去溪田插秧、开闸或逛工坊！' };
  }
  const growing = nearest(c => c.state === 'growing');
  return { ok: false, stationId: 'contract-board', tool: null, cell: growing, message: '当前没有成熟作物，可去书案日晷拨晷候时。' };
}

const STATS = [...new Set(ORDER_POOL.map(o => o.stat))];
const dayOf = data => Math.floor(data.time / DAY_LENGTH);
const mix = n => { let x = (n + 1) * 2654435761 >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0; };

export function ordersFor(day, stats = {}) {
  const pool = ORDER_POOL.filter(o => o.stat !== 'fertilized' || (stats.fertilized ?? 0) > 0 || day > 1);
  const picked = [];
  let seed = mix(day * 7919 + 13);
  picked.push(pool.find(o => o.id === (seed & 1 ? 'reap' : 'haul')));
  while (picked.length < 3) {
    seed = mix(seed);
    const next = pool[seed % pool.length];
    if (!picked.includes(next)) picked.push(next);
  }
  const tier = Math.min(2, Math.floor(day / 3));
  return picked.map(o => ({ id: o.id, goal: o.goal[tier], base: Math.floor(stats[o.stat] ?? 0) }));
}

export const orderDef = id => ORDER_POOL.find(o => o.id === id);
export const orderProgress = (data, order) => Math.max(0, Math.floor((data.stats[orderDef(order.id).stat] ?? 0) - order.base));

export function advanceOrders(data) {
  const day = dayOf(data);
  let rolled = null;
  if (!data.orders || data.orders.day !== day) {
    if (data.orders && data.orders.day < day) rolled = { day: data.orders.day, done: data.orders.done.length, total: data.orders.list.length };
    data.orders = { day, list: ordersFor(day, data.stats), done: [] };
  }
  const finished = [];
  for (const order of data.orders.list) {
    if (data.orders.done.includes(order.id) || orderProgress(data, order) < order.goal) continue;
    data.orders.done.push(order.id);
    const reward = orderDef(order.id).reward;
    for (const [key, value] of Object.entries(reward)) data[key] = (data[key] ?? 0) + value;
    finished.push({ ...order, def: orderDef(order.id) });
  }
  return { rolled, finished };
}

export function contractDef(id) {
  return CONTRACT_POOL.find(c => c.id === id);
}

export function contractProgress(data, contract = data.activeContract) {
  if (!contract) return 0;
  const def = contractDef(contract.id);
  if (!def) return 0;
  return Math.max(0, Math.floor((data.stats[def.stat] ?? 0) - contract.base));
}

export function ensureActiveContract(data) {
  if (data.activeContract && contractDef(data.activeContract.id)) return data.activeContract;
  const n = data.contractsDone || 0;
  let pick;
  if (n < STORY_SEQUENCE.length) {
    pick = contractDef(STORY_SEQUENCE[n]);
  } else {
    const prevDef = contractDef(data.lastContractId);
    const candidates = CONTRACT_POOL.filter(c => c.id !== data.lastContractId && (!prevDef || c.stat !== prevDef.stat));
    const pool = candidates.length ? candidates : CONTRACT_POOL;
    pick = pool[mix(n * 3571 + 29) % pool.length];
  }
  data.lastContractId = pick.id;
  const tier = Math.min(3, Math.floor(n / 2));
  data.activeContract = {
    id: pick.id,
    seq: n + 1,
    goal: pick.goals[tier],
    base: Math.floor(data.stats[pick.stat] ?? 0),
    coins: pick.rewardCoins + tier * 10,
    grain: pick.rewardGrain ? pick.rewardGrain + tier * 4 : 0,
    compost: pick.rewardCompost ? pick.rewardCompost + tier * 2 : 0,
    seeds: pick.rewardSeeds ? pick.rewardSeeds + tier * 6 : 0,
  };
  return data.activeContract;
}

export function advanceContract(data) {
  const c = ensureActiveContract(data);
  if (contractProgress(data, c) < c.goal) return null;
  const def = contractDef(c.id);
  data.coins = (data.coins || 0) + c.coins;
  if (c.grain) data.grain += c.grain;
  if (c.compost) data.compost += c.compost;
  if (c.seeds) data.seeds += c.seeds;
  data.contractsDone = (data.contractsDone || 0) + 1;
  data.lastContractId = c.id;
  const finished = { ...c, def };
  data.activeContract = null;
  ensureActiveContract(data);
  return finished;
}

export const rewardText = reward => Object.entries(reward).map(([k, v]) =>
  `${k === 'grain' ? '仓粮' : k === 'coins' ? '通宝' : k === 'seeds' ? '种子' : '甘露肥'} +${v}`
).join(' · ');

export function normalizeOrders(raw, stats) {
  if (raw === undefined) return undefined;
  const int = v => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1e9;
  if (!raw || typeof raw !== 'object' || !int(raw.day) || !Array.isArray(raw.list)) {
    throw new Error('存档中的今日委托无法读取，当前田野没有被改动。');
  }
  const list = raw.list.filter(o => o && orderDef(o.id) && int(o.goal) && int(o.base)).slice(0, 3).map(o => ({ id: o.id, goal: o.goal, base: o.base }));
  const done = Array.isArray(raw.done) ? [...new Set(raw.done.filter(id => list.some(o => o.id === id)))] : [];
  return { day: raw.day, list: list.length ? list : ordersFor(raw.day, stats), done };
}

export { STATS as ORDER_STATS };
