import { GARDEN_SITES } from './map.js';
import {
  EQUIPMENT_CATALOG, DRONE_CATALOG, ESTATE_CATALOG, GARDEN_CATALOG, GRAND_GATHER_SPEC,
  buyEquipment, buyOrUpgradeDrone, buyEstate, buyGardenUpgrade, gardenLevel, buyGrandGather,
  farmerRank, exchangeGrainForCoins,
  CRAFT_GOODS, CRAFT_RECIPES, SPECIAL_ORDERS,
  ensureCraftState, hasVisitorPerk, dryingDurationFor, brewingDurationFor,
  startDryingRecipe, startBrewingRecipe, craftTeaPastry, consumeCraftGood, hostTeaGathering,
  finishCraftBatches, fulfillSpecialOrder,
  getSolarCaravan, sellToCaravan, buyFromCaravan,
  turnDial,
} from './rules.js';
import { forecastForDay } from './progression.js';
import { computeAlmanac, shichenForPhase } from './stele.js';
import { dialTargets, predictLodging } from './farm-timing.js';
import { ensureActiveContract, contractDef, contractProgress } from './orders.js';

const DOCK_TYPES = new Set(['drying', 'tea-craft', 'caravan', 'rest', 'workshop', 'drones', 'contracts']);

const SEAL_MAP = {
  drying: '晒',
  'tea-craft': '茶',
  caravan: '商',
  rest: '亭',
  workshop: '锻',
  drones: '鸢',
  contracts: '案',
};

function fmtCost(data, c, input) {
  const parts = [];
  for (const [k, v] of Object.entries(input || {})) {
    if (k === 'grain') parts.push(`${v}粮`);
    else if (k === 'coins') parts.push(`${v}宝`);
    else parts.push(`${CRAFT_GOODS[k]?.name || k}×${v}`);
  }
  return parts.join(' + ');
}

function hasInputs(data, c, input) {
  for (const [k, v] of Object.entries(input || {})) {
    if (k === 'grain') { if ((data.grain || 0) < v) return false; }
    else if (k === 'coins') { if ((data.coins || 0) < v) return false; }
    else if ((c[k] || 0) < v) return false;
  }
  return true;
}

function fmtReward(rw) {
  const out = [];
  if (rw.coins) out.push(`+${rw.coins}宝`);
  if (rw.grain) out.push(`+${rw.grain}粮`);
  if (rw.seeds) out.push(`+${rw.seeds}种`);
  if (rw.compost) out.push(`+${rw.compost}肥`);
  for (const [k, v] of Object.entries(rw || {})) {
    if (['coins', 'grain', 'seeds', 'compost'].includes(k)) continue;
    if (CRAFT_GOODS[k] && v) out.push(`+${CRAFT_GOODS[k].name}×${v}`);
  }
  return out.join(' ');
}

export function createStationDock({
  $,
  cells,
  farm,
  fieldProps,
  audio,
  orbit,
  icons,
  getData,
  getWeather,
  getActorPos,
  getMode,
  markDirty,
  snapCamera,
  toast,
  updateHUD,
  saveGame,
  checkProgress,
  tickProgression,
  grantStamp,
  checkFarmStamps,
  refreshHandEquipment,
  triggerGrandGather,
  setView,
  navigateTo,
  guideToStation,
  playInteractAnim,
  togglePhoto,
  openWorkshop,
  openCraftModal,
  closeNpcDialog,
  burstAt,
  triggerTeaSteam,
  onDialTurned,
}) {
  let state = null;
  let tickClock = 0;
  let pendingSub = '', pendingSubAt = 0;

  function isDockStation(station) {
    return Boolean(station && DOCK_TYPES.has(station.type));
  }

  function isOpen() {
    return Boolean(state);
  }

  function getStation() {
    return state?.station || null;
  }

  function close() {
    if (!state) return;
    state = null;
    document.body.classList.remove('station-dock-open');
    const el = $('station-dock');
    if (el) { el.hidden = true; el.innerHTML = ''; }
  }

  function open(station, subTab = '') {
    if (!isDockStation(station)) return false;
    if (typeof closeNpcDialog === 'function') closeNpcDialog();
    const defaultSub = station.type === 'caravan' ? 'caravan' : station.type === 'contracts' ? 'dial' : '';
    const pending = Date.now() - pendingSubAt < 20000 ? pendingSub : '';
    state = { station, subTab: subTab || (station.type === 'contracts' && pending) || defaultSub, confirm: '' };
    pendingSub = '';
    tickClock = 0;
    document.body.classList.add('station-dock-open');
    const el = $('station-dock');
    if (el) el.hidden = false;
    audio.play('plum');
    render();
    return true;
  }

  function visitGarden(id) {
    const item = GARDEN_CATALOG[id];
    if (!item) return;
    close();
    setView('orbit', false);
    navigateTo({ ...item.viewPosition, name: item.name, id: item.id });
    const view = GARDEN_SITES[item.id].visitView;
    orbit.target.set(item.position.x, view.height, item.position.z);
    orbit.distance = view.distance;
    orbit.phi = view.phi;
    orbit.yaw = view.yaw;
    snapCamera();
    $('garden-view-title').textContent = item.name;
    $('garden-viewbar').dataset.gardenId = item.id;
    $('garden-viewbar').hidden = false;
    toast(`${item.name} · 拖拽环顾，点「走近赏看」可步入院景`, 'leaf', 3500);
  }

  function render() {
    const el = $('station-dock');
    if (!state || !el) return;
    const { station } = state;
    const type = station.type;
    const data = getData();
    const weather = getWeather();
    const c = ensureCraftState(data);
    const today = Math.floor((data.time || 0) / 420);

    const doneNow = finishCraftBatches(data);
    if (doneNow.dried > 0) { grantStamp('sunDryFragrance'); markDirty(); }
    if (doneNow.brewed > 0) markDirty();
    if (doneNow.dried > 0 || doneNow.brewed > 0) { checkFarmStamps(); updateHUD(); saveGame(true); }

    const isDial = type === 'contracts' && state.subTab === 'dial';
    const seal = isDial ? '晷' : SEAL_MAP[type] || '农';
    let subtitle = '';
    let tabsHtml = '';
    let extraTopBtn = '';
    let liveBarHtml = '';
    let cardsHtml = '';
    let footerHtml = '';

    if (type === 'drying') {
      const lv = gardenLevel(data, 'harvestCourt');
      const left = c.dryingBatch.output > 0 ? Math.max(0, Math.ceil(c.dryingBatch.readyAt - (data.time || 0))) : 0;
      const curName = CRAFT_GOODS[c.dryingBatch.goodId]?.name || '晴晒香谷';
      const recs = ['sunDry', 'roastTea', 'dryPlum'].map(id => CRAFT_RECIPES[id]);
      const activeRec = recs.find(r => r.output[c.dryingBatch.goodId]);
      const totalDur = activeRec ? Math.max(1, dryingDurationFor(data, activeRec.id)) : 30;
      const pct = c.dryingBatch.output > 0 ? Math.max(4, Math.min(100, Math.round((1 - left / totalDur) * 100))) : 0;
      subtitle = `${lv > 0 ? `Lv.${lv} 晒场` : '未建晒场'} · 仓粮 ${data.grain}${hasVisitorPerk(data, 'herbalist') ? ' · 药师 -15%耗时' : ''}${weather === 'rain' ? ' · 雨天暂歇' : ''}`;
      if (c.dryingBatch.output > 0) {
        liveBarHtml = `<div class="dock-live"><span class="dock-live-label">摊晒【${curName}】中</span><div class="dock-live-track"><i style="width:${pct}%"></i></div><b data-dock-timer="dry">${left}s</b></div>`;
      }
      cardsHtml = recs.map((rec, idx) => {
        const unlocked = lv >= rec.minGardenLevel;
        const dur = dryingDurationFor(data, rec.id);
        const can = unlocked && weather !== 'rain' && c.dryingBatch.output === 0 && hasInputs(data, c, rec.input);
        const outKey = Object.keys(rec.output)[0];
        const owned = c[outKey] || 0;
        const statusTxt = !unlocked ? `需 ${rec.minGardenLevel} 阶晒场` : weather === 'rain' ? '雨天暂歇' : c.dryingBatch.output > 0 ? `候晒 ${left}s` : can ? `摊晒 · ${dur}s` : '原料不足';
        return `<button type="button" class="dock-card ${can ? 'is-ready' : ''}" data-dock-idx="${idx}" data-act="${unlocked ? 'dry' : 'go-contracts'}" data-id="${rec.id}" ${unlocked && !can ? 'disabled' : ''}>
          <div class="dock-card-head"><kbd>${idx + 1}</kbd><strong>${rec.name}</strong><em>存 ${owned}</em></div>
          <div class="dock-card-meta">${fmtCost(data, c, rec.input)} → ${CRAFT_GOODS[outKey]?.name || outKey}×${rec.output[outKey]}</div>
          <span class="dock-card-cta">${unlocked ? statusTxt : '引路去书案营造 →'}</span>
        </button>`;
      }).join('');
    } else if (type === 'tea-craft') {
      const lv = gardenLevel(data, 'teaPavilion');
      const left = c.brewingBatch.output > 0 ? Math.max(0, Math.ceil(c.brewingBatch.readyAt - (data.time || 0))) : 0;
      const curName = CRAFT_GOODS[c.brewingBatch.goodId]?.name || '煮梅酿酒礼盒';
      const recs = ['teaPastry', 'plumGiftBox', 'seasonalBanquet'].map(id => CRAFT_RECIPES[id]);
      const activeRec = recs.find(r => r.output[c.brewingBatch.goodId]);
      const totalDur = activeRec ? Math.max(1, brewingDurationFor(data, activeRec.id)) : 35;
      const pct = c.brewingBatch.output > 0 ? Math.max(4, Math.min(100, Math.round((1 - left / totalDur) * 100))) : 0;
      const gatheredToday = c.gatheringDay === today;
      subtitle = `${lv > 0 ? `Lv.${lv} 茶寮` : '未建茶寮'} · 晴雨皆可制礼 · 香谷 ${c.fragrantGrain || 0} / 茶点 ${c.teaPastry || 0}`;
      if (c.brewingBatch.output > 0) {
        liveBarHtml = `<div class="dock-live"><span class="dock-live-label">文火熬煮【${curName}】</span><div class="dock-live-track"><i style="width:${pct}%"></i></div><b data-dock-timer="brew">${left}s</b></div>`;
      }
      const listHtml = recs.map((rec, idx) => {
        const unlocked = lv >= rec.minGardenLevel;
        const instant = rec.durations[0] === 0;
        const dur = instant ? 0 : brewingDurationFor(data, rec.id);
        const busy = !instant && c.brewingBatch.output > 0;
        const can = unlocked && !busy && hasInputs(data, c, rec.input);
        const outKey = Object.keys(rec.output)[0];
        const owned = c[outKey] || 0;
        const cta = !unlocked ? `需 ${rec.minGardenLevel} 阶茶寮 →` : busy ? `候火 ${left}s` : can ? (instant ? '立时焙成' : `文火熬煮 · ${dur}s`) : '原料不足';
        return `<button type="button" class="dock-card ${can ? 'is-ready' : ''}" data-dock-idx="${idx}" data-act="${unlocked ? (instant ? 'pastry' : 'brew') : 'go-contracts'}" data-id="${rec.id}" ${unlocked && !can ? 'disabled' : ''}>
          <div class="dock-card-head"><kbd>${idx + 1}</kbd><strong>${rec.name}</strong><em>存 ${owned}</em></div>
          <div class="dock-card-meta">${fmtCost(data, c, rec.input)} → ${CRAFT_GOODS[outKey]?.name || outKey}×${rec.output[outKey]}</div>
          <span class="dock-card-cta">${cta}</span>
        </button>`;
      });
      const canHost = lv >= 2 && !gatheredToday && (c.teaPastry || 0) >= 1 && (c.plumGiftBox || 0) >= 1;
      listHtml.push(`<button type="button" class="dock-card ${canHost ? 'is-ready' : ''}" data-dock-idx="3" data-act="gathering" ${canHost ? '' : 'disabled'}>
        <div class="dock-card-head"><kbd>4</kbd><strong>设茶会迎客</strong><em>${gatheredToday ? '今日已办' : '全客+2羁绊'}</em></div>
        <div class="dock-card-meta">麦香茶点×1 + 煮梅礼盒×1</div>
        <span class="dock-card-cta">${gatheredToday ? '明日再约' : lv < 2 ? '需 2 阶茶寮' : canHost ? '开席雅集' : '备齐茶点礼盒'}</span>
      </button>`);
      cardsHtml = listHtml.join('');
      const consumables = ['fragrantGrain', 'teaPastry', 'plumGiftBox', 'driedPlum'].filter(gid => (c[gid] || 0) > 0);
      if (consumables.length) {
        footerHtml = `<div class="dock-strip"><span>随手品用：</span>${consumables.map(gid => `<button type="button" class="dock-chip" data-act="consume" data-id="${gid}">${CRAFT_GOODS[gid].name} ×${c[gid]}</button>`).join('')}</div>`;
      }
    } else if (type === 'caravan') {
      const caravan = getSolarCaravan(data, weather);
      const specialDone = c.specialDay === today ? c.specialDone : [];
      const merchantBonus = hasVisitorPerk(data, 'merchant');
      subtitle = `${caravan.name} · ${caravan.tagline}${merchantBonus ? ' · 茶商+15%溢价' : ''}`;
      tabsHtml = `<div class="dock-tabs">
        <button type="button" class="${state.subTab !== 'orders' ? 'is-on' : ''}" data-sub="caravan">商队行市</button>
        <button type="button" class="${state.subTab === 'orders' ? 'is-on' : ''}" data-sub="orders">风物特单 (${specialDone.length}/${SPECIAL_ORDERS.length})</button>
      </div>`;
      if (state.subTab === 'orders') {
        cardsHtml = SPECIAL_ORDERS.map((ord, idx) => {
          const done = specialDone.includes(ord.id);
          const can = !done && Object.entries(ord.need).every(([gid, qty]) => (c[gid] || 0) >= qty);
          const needTxt = Object.entries(ord.need).map(([gid, q]) => `${CRAFT_GOODS[gid]?.name || gid} ${c[gid] || 0}/${q}`).join(' · ');
          return `<button type="button" class="dock-card ${can ? 'is-ready' : ''} ${done ? 'is-done' : ''}" data-dock-idx="${idx}" data-act="order" data-id="${ord.id}" ${can ? '' : 'disabled'}>
            <div class="dock-card-head"><kbd>${idx + 1}</kbd><strong>${ord.title}</strong><em>${ord.who}</em></div>
            <div class="dock-card-meta">${needTxt}</div>
            <span class="dock-card-cta">${done ? '今日已交割' : `${fmtReward(ord.reward)}`}</span>
          </button>`;
        }).join('');
      } else {
        const items = [];
        caravan.offers.forEach(o => {
          const left = o.limit - (c.caravanDeals[o.id] || 0);
          const can = left > 0 && Object.entries(o.need).every(([gid, q]) => (c[gid] || 0) >= q);
          items.push({ kind: 'sell', id: o.id, title: o.title, badge: `余 ${left}`, meta: fmtCost(data, c, o.need), cta: left <= 0 ? '今日收满' : fmtReward(o.reward), can, done: left <= 0 });
        });
        caravan.deals.forEach(d => {
          const left = d.limit - (c.caravanDeals[d.id] || 0);
          const can = left > 0 && hasInputs(data, c, d.cost);
          items.push({ kind: 'buy', id: d.id, title: d.title, badge: `余 ${left}`, meta: fmtCost(data, c, d.cost), cta: left <= 0 ? '今日售罄' : d.desc, can, done: left <= 0 });
        });
        cardsHtml = items.slice(0, 6).map((it, idx) => `<button type="button" class="dock-card ${it.can ? 'is-ready' : ''} ${it.done ? 'is-done' : ''}" data-dock-idx="${idx}" data-act="${it.kind}" data-id="${it.id}" ${it.can ? '' : 'disabled'}>
          <div class="dock-card-head"><kbd>${idx + 1}</kbd><strong>${it.title}</strong><em>${it.badge}</em></div>
          <div class="dock-card-meta">${it.meta}</div>
          <span class="dock-card-cta">${it.cta}</span>
        </button>`).join('');
      }
      extraTopBtn = `<button type="button" class="dock-link" data-act="open-craft">手账详览</button>`;
    } else if (type === 'rest') {
      const alm = computeAlmanac(data, cells, weather);
      const exposed = cells.reduce((s, cell) => s + (cell.dropGrain || 0), 0);
      subtitle = `第 ${today + 1} 日 · ${alm.shichen.branch} · 宜：${alm.yi}${exposed > 0 ? ` · 田间有 ${exposed} 份落穗` : ''}`;
      cardsHtml = `
        <button type="button" class="dock-card is-ready is-compact" data-dock-idx="0" data-act="rest-photo">
          <div class="dock-card-head"><kbd>1</kbd><span class="dock-ic" data-icon="camera"></span><strong>入亭观景</strong></div>
          <div class="dock-card-meta">凭栏看云听风 · 拍照留影</div>
        </button>
        <button type="button" class="dock-card is-ready is-compact" data-dock-idx="1" data-act="go-dial">
          <div class="dock-card-head"><kbd>2</kbd><span class="dock-ic" data-icon="sun"></span><strong>拨晷候时</strong></div>
          <div class="dock-card-meta">时辰只可在大院书案的日晷上拨过</div>
        </button>
        <div class="dock-card is-info">
          <div class="dock-card-head"><strong>亭中不跳过时辰</strong><em>观候知时</em></div>
          <div class="dock-card-meta">旧卷里小憩跳夜的法子已废：想等云聚、等雨落、等雨霁，请去日晷前拨晷。</div>
        </div>`;
      extraTopBtn = `<button type="button" class="dock-link" data-act="rest-photo">入亭观景拍照</button>`;
    } else if (type === 'workshop') {
      const eq = data.equipment || {};
      subtitle = `仓粮 ${data.grain} · 通宝 ${data.coins} · 现场直接锻造进阶`;
      const eqList = Object.values(EQUIPMENT_CATALOG);
      const items = eqList.map((cat, idx) => {
        const lv = eq[cat.id] || 0;
        const next = cat.levels[lv];
        const can = Boolean(next) && data.grain >= next.grain && data.coins >= next.coins;
        return `<button type="button" class="dock-card ${can ? 'is-ready' : ''} ${!next ? 'is-done' : ''}" data-dock-idx="${idx}" data-act="buy-eq" data-id="${cat.id}" ${can ? '' : 'disabled'}>
          <div class="dock-card-head"><kbd>${idx + 1}</kbd><strong>${cat.name}</strong><em>Lv.${lv}/${cat.levels.length}</em></div>
          <div class="dock-card-meta">${next ? `${next.title} · ${next.grain}粮 ${next.coins}宝` : '已臻巅峰'}</div>
          <span class="dock-card-cta">${next ? (can ? '立时锻造' : '资粮尚缺') : '满阶'}</span>
        </button>`;
      });
      const hasGather = (data.upgrades || []).includes('grandGather');
      const canGather = !hasGather && data.grain >= GRAND_GATHER_SPEC.grain && data.coins >= GRAND_GATHER_SPEC.coins;
      items.push(`<button type="button" class="dock-card ${hasGather || canGather ? 'is-ready' : ''}" data-dock-idx="5" data-act="grand-gather" ${hasGather || canGather ? '' : 'disabled'}>
        <div class="dock-card-head"><kbd>6</kbd><strong>万穗归仓</strong><em>${hasGather ? '按 F 触发' : `${GRAND_GATHER_SPEC.grain}粮 ${GRAND_GATHER_SPEC.coins}宝`}</em></div>
        <div class="dock-card-meta">一键收尽全田已割落穗</div>
        <span class="dock-card-cta">${hasGather ? '立即施展' : canGather ? '习得秘技' : '资粮尚缺'}</span>
      </button>`);
      cardsHtml = items.join('');
      extraTopBtn = `<button type="button" class="dock-link" data-act="open-ws-eq">360° 器物鉴赏</button>`;
    } else if (type === 'drones') {
      const dr = data.drones || {};
      const dp = data.dronePolicy = data.dronePolicy || { target: 'auto', pace: 'normal' };
      subtitle = `仓粮 ${data.grain} · 通宝 ${data.coins} · 调遣宋风农用飞鸢`;
      cardsHtml = Object.values(DRONE_CATALOG).map((cat, idx) => {
        const lv = dr[cat.id] || 0;
        const next = cat.levels[lv];
        const can = Boolean(next) && data.grain >= next.grain && data.coins >= next.coins;
        return `<button type="button" class="dock-card ${can ? 'is-ready' : ''} ${!next ? 'is-done' : ''}" data-dock-idx="${idx}" data-act="buy-drone" data-id="${cat.id}" ${can ? '' : 'disabled'}>
          <div class="dock-card-head"><kbd>${idx + 1}</kbd><strong>${cat.name}</strong><em>${lv ? `Lv.${lv}` : '未购置'}</em></div>
          <div class="dock-card-meta">${next ? `${next.title} · ${next.grain}粮 ${next.coins}宝` : cat.role}</div>
          <span class="dock-card-cta">${next ? (can ? (lv ? '升级飞鸢' : '放飞巡航') : '资粮尚缺') : '满阶巡航'}</span>
        </button>`;
      }).join('');
      footerHtml = `<div class="dock-strip">
        <span>巡航优先：</span>
        ${[['auto', '自动'], ['wheat', '金麦'], ['rice', '青秧']].map(([k, lb]) => `<button type="button" class="dock-chip ${dp.target === k ? 'is-on' : ''}" data-act="dp-target" data-id="${k}">${lb}</button>`).join('')}
        <span class="dock-sep">节律：</span>
        ${[['eco', '省能'], ['normal', '常态'], ['turbo', '疾行']].map(([k, lb]) => `<button type="button" class="dock-chip ${dp.pace === k ? 'is-on' : ''}" data-act="dp-pace" data-id="${k}">${lb}</button>`).join('')}
      </div>`;
      extraTopBtn = `<button type="button" class="dock-link" data-act="open-ws-drones">360° 飞鸢检视</button>`;
    } else if (type === 'contracts') {
      const rank = farmerRank(data);
      const es = data.estate || {};
      const activeCon = ensureActiveContract(data);
      const cDef = activeCon ? contractDef(activeCon) : null;
      const cProg = activeCon ? contractProgress(data, activeCon) : null;
      const now = data.time || 0, day = Math.floor(now / 420), phase = now - day * 420;
      const fc = forecastForDay(day);
      const shichen = shichenForPhase(phase);
      subtitle = isDial ? `第 ${day + 1} 日 · ${shichen.branch}${shichen.poetic}` : `${rank.title} · 仓粮 ${data.grain} · 通宝 ${data.coins}`;
      tabsHtml = `<div class="dock-tabs">
        <button type="button" class="${isDial ? 'is-on' : ''}" data-sub="dial">拨晷知时</button>
        <button type="button" class="${state.subTab === 'garden' ? 'is-on' : ''}" data-sub="garden">大院营造</button>
        <button type="button" class="${state.subTab === 'trade' ? 'is-on' : ''}" data-sub="trade">货单兑币</button>
      </div>`;
      if (isDial) {
        const alm = computeAlmanac(data, cells, weather);
        let ripeWheat = 0, lodgedNow = 0, drops = 0;
        for (const c of cells) {
          if (c.kind === 'wheat' && c.state === 'ripe') { if (c.lodged) lodgedNow++; else ripeWheat++; }
          drops += c.dropGrain || 0;
        }
        const perk = (data.upgrades || []).includes('rainBell');
        let sky;
        if (weather === 'rain') sky = fc.hasRain && phase < fc.end ? `此刻时雨 · 约 ${Math.ceil(fc.end - phase)} 秒后雨霁` : '此刻有雨 · 宜插青';
        else if (fc.hasRain && phase < fc.start) sky = `${shichenForPhase(fc.start - 18).branch}云聚 · ${shichenForPhase(fc.start).branch}落雨 · 约 ${Math.round(fc.end - fc.start)} 秒`;
        else if (fc.hasRain) sky = '今日雨已霁 · 宜开镰晒谷';
        else sky = fc.cloudy ? '今日轻云蔽日 · 全日无雨' : '今日天朗气清 · 全日无雨';
        if (perk) {
          const tomorrow = forecastForDay(day + 1);
          sky += tomorrow.hasRain ? ` ｜ 明日${shichenForPhase(tomorrow.start).branch}落雨约 ${Math.round(tomorrow.end - tomorrow.start)} 秒` : ' ｜ 明日无雨';
          sky += fc.hasRain && fc.end - fc.start >= 46 ? ' ｜ 雨势绵密' : fc.hasRain ? ' ｜ 雨势细短' : '';
        }
        const fmtWait = s => s >= 60 ? `约 ${Math.floor(s / 60)} 分 ${Math.round(s % 60)} 秒` : `约 ${Math.max(1, Math.round(s))} 秒`;
        const targets = dialTargets(data).map(t => ({ ...t, risk: predictLodging(cells, now, t.time, 6) }));
        cardsHtml = `
          <div class="dock-card is-info dial-observe">
            <div class="dock-card-head"><strong>观候</strong><em>${sky}</em></div>
            <div class="dock-card-meta">宜：${alm.yi} ｜ 忌：${alm.ji}</div>
            <div class="dock-card-meta">田间熟麦 ${ripeWheat} 格${lodgedNow ? ` · 已倒伏 ${lodgedNow} 格` : ''} · 落穗 ${drops} 份${perk ? '' : ' · 习得「听雨观候」可多看明日云雨'}</div>
            <div class="dock-card-meta">预估只算眼下的熟麦；候时途中新熟的麦子同样怕淋。</div>
          </div>` + targets.map((t, idx) => {
          const risk = t.risk;
          const riskText = risk.onsets ? `期间 ${risk.onsets} 场雨 · 熟麦 ${risk.ripe} 格中约 ${risk.lodged} 格将倒伏（少收约 ${risk.lostGrain} 份）` : '期间无雨 · 新苗得时生长';
          const armed = state.confirm === t.id;
          return `<button type="button" class="dock-card ${risk.lodged ? 'is-risk' : 'is-ready'}" data-dock-idx="${idx}" data-act="dial" data-id="${t.id}">
            <div class="dock-card-head"><kbd>${idx + 1}</kbd><span class="dock-ic" data-icon="${t.id === 'rain' ? 'rain' : t.id === 'cloud' ? 'cloud' : t.id === 'clear' ? 'sun' : 'sunset'}"></span><strong>${t.label}</strong></div>
            <div class="dock-card-meta">${fmtWait(t.wait)} · 至第 ${Math.floor(t.time / 420) + 1} 日 ${shichenForPhase(t.time % 420).branch} · ${riskText}</div>
            <span class="dock-card-cta">${armed ? '再拨一次 · 确认' : risk.lodged ? '有倒伏之虞 · 拨晷' : '拨晷'}</span>
          </button>`;
        }).join('');
        footerHtml = `<div class="dock-strip"><span>${(data.upgrades || []).includes('rainBell') ? '旧卷「听雨铃」今作「听雨观候」：不再唤雨，只助观候。' : '时辰只可拨晷而过：旧时唤雨的听雨铃、跳夜的亭中小憩与速干秘炭都已废止。'}</span></div>`;
      } else if (state.subTab === 'trade') {
        const canEx = data.grain >= 20;
        const pricePer = rank.price + ((es.archway || gardenLevel(data, 'harvestCourt') >= 3) ? 1 : 0);
        const aqDone = Boolean(es.aqueduct);
        const aq = ESTATE_CATALOG.aqueduct;
        const canAq = !aqDone && data.grain >= aq.grain && data.coins >= aq.coins;
        cardsHtml = `
          <button type="button" class="dock-card ${canEx ? 'is-ready' : ''}" data-dock-idx="0" data-act="exchange" ${canEx ? '' : 'disabled'}>
            <div class="dock-card-head"><kbd>1</kbd><strong>粮行兑通宝</strong><em>20粮 → +${20 * pricePer}宝</em></div>
            <div class="dock-card-meta">当前行价 ${pricePer} 通宝 / 仓粮</div>
            <span class="dock-card-cta">${canEx ? '立即兑换' : '仓粮不足 20'}</span>
          </button>
          <button type="button" class="dock-card ${canAq ? 'is-ready' : ''} ${aqDone ? 'is-done' : ''}" data-dock-idx="1" data-act="buy-estate" data-id="aqueduct" ${canAq ? '' : 'disabled'}>
            <div class="dock-card-head"><kbd>2</kbd><strong>${aq.name}</strong><em>${aqDone ? '已落成' : `${aq.grain}粮 ${aq.coins}宝`}</em></div>
            <div class="dock-card-meta">${aq.effect}</div>
            <span class="dock-card-cta">${aqDone ? '润田生效中' : canAq ? '修建灵渠' : '资粮尚缺'}</span>
          </button>
          <div class="dock-card is-info">
            <div class="dock-card-head"><strong>当前司农货单</strong><em>${cProg ? `${cProg.done}/${cProg.need}` : '暂无'}</em></div>
            <div class="dock-card-meta">${cDef ? `${cDef.title} · ${cDef.note || ''}` : '所有货单均已清讫'}</div>
            <span class="dock-card-cta">${cProg ? `进度 ${Math.min(100, Math.round(cProg.done / Math.max(1, cProg.need) * 100))}%` : '已完结'}</span>
          </div>`;
      } else {
        const order = ['harvestCourt', 'teaPavilion', 'moonGate', 'lotusPond'];
        cardsHtml = order.map((gid, idx) => {
          const item = GARDEN_CATALOG[gid];
          const lv = gardenLevel(data, gid);
          const next = item.levels[lv];
          const can = Boolean(next) && data.grain >= next.grain && data.coins >= next.coins;
          return `<div class="dock-card ${can ? 'is-ready' : ''} ${!next ? 'is-done' : ''}">
            <div class="dock-card-head"><kbd>${idx + 1}</kbd><strong>${item.name}</strong><em>${lv}/3 阶</em></div>
            <div class="dock-card-meta">${next ? `${next.title} · ${next.grain}粮 ${next.coins}宝` : item.levels[2].title}</div>
            <div class="dock-card-row">
              <button type="button" class="dock-mini-btn ${can ? 'is-primary' : ''}" data-dock-idx="${idx}" data-act="buy-garden" data-id="${gid}" ${can ? '' : 'disabled'}>${next ? (lv ? '升阶' : '营造') : '满阶'}</button>
              ${lv > 0 ? `<button type="button" class="dock-mini-btn" data-act="visit-garden" data-id="${gid}">观景</button>` : ''}
            </div>
          </div>`;
        }).join('');
      }
      extraTopBtn = isDial ? '' : `<button type="button" class="dock-link" data-act="open-ws-estate">360° 详簿</button>`;
    }

    el.innerHTML = `<div class="station-dock-inner">
      <header class="dock-head">
        <div class="dock-id">
          <span class="dock-seal" aria-hidden="true">${seal}</span>
          <div>
            <div class="dock-title-row"><strong>${isDial ? '赤道日晷 · 拨晷知时' : station.name}</strong>${tabsHtml}</div>
            <small>${subtitle}</small>
          </div>
        </div>
        <div class="dock-head-actions">
          ${extraTopBtn}
          <button type="button" class="dock-close" data-act="close" title="Esc 收起"><kbd>Esc</kbd> 收起</button>
        </div>
      </header>
      ${liveBarHtml}
      <div class="dock-grid">${cardsHtml}</div>
      ${footerHtml}
    </div>`;

    icons?.(el);

    el.querySelectorAll('[data-sub]').forEach(btn => {
      btn.onclick = () => { state.subTab = btn.dataset.sub; render(); };
    });
    el.querySelectorAll('[data-act]').forEach(btn => {
      btn.onclick = () => handleAction(btn.dataset.act, btn.dataset.id);
    });
  }

  function handleAction(act, id) {
    if (!state) return;
    const { station } = state;
    const data = getData();
    const weather = getWeather();

    if (act === 'close') { close(); return; }
    if (act === 'go-contracts') { pendingSub = 'garden'; pendingSubAt = Date.now(); close(); guideToStation?.('contracts'); return; }
    if (act === 'go-dial') { pendingSub = 'dial'; pendingSubAt = Date.now(); close(); guideToStation?.('contract-board', '楠木岁时书案 · 日晷'); return; }
    if (act === 'open-craft') { close(); openCraftModal(station.type, { scope: station.type }); return; }
    if (act === 'open-ws-eq') { close(); openWorkshop('equipment', { scope: 'equipment' }); return; }
    if (act === 'open-ws-drones') { close(); openWorkshop('drones', { scope: 'drones' }); return; }
    if (act === 'open-ws-estate') { close(); openWorkshop('estate', { scope: 'contracts' }); return; }

    if (act === 'dry') {
      const res = startDryingRecipe(data, id, weather);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('wheat');
      playInteractAnim?.('craft', 1.45, station);
      burstAt?.(station, 'harvest', 7);
      toast(res.message, 'wheat', 3800);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'pastry') {
      const res = craftTeaPastry(data);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('card');
      playInteractAnim?.('craft', 1.45, station);
      triggerTeaSteam?.();
      toast(res.message, 'wheat', 3600);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'brew') {
      const res = startBrewingRecipe(data, id);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('plum');
      playInteractAnim?.('craft', 1.45, station);
      triggerTeaSteam?.();
      toast(res.message, 'sunset', 3800);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'gathering') {
      const res = hostTeaGathering(data);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      grantStamp('teaGathering');
      if (res.reachedMaxBond) grantStamp('visitorBond');
      audio.play('card');
      playInteractAnim?.('celebrate', 1.5, station);
      triggerTeaSteam?.();
      toast(res.message, 'sunset', 5000);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'consume') {
      const res = consumeCraftGood(data, id);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('plum');
      playInteractAnim?.('drink', 1.5, station);
      toast(res.message, 'wheat', 3800);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'order') {
      const res = fulfillSpecialOrder(data, id);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      if (res.order.id === 'tributeBanquet') grantStamp('teaGathering');
      if (res.streakBonus) grantStamp('specialOrderStreak');
      audio.play('coin');
      playInteractAnim?.('celebrate', 1.4, station);
      burstAt?.(station, 'harvest', 7);
      const streakTxt = res.streakBonus ? ` · 三连捷额外赠 ${fmtReward(res.streakBonus)}！` : '';
      toast(`特单交割 · ${res.order.who}【${res.order.title}】完成（${fmtReward(res.reward)}）${streakTxt}`, 'wheat', 4500);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'sell') {
      const res = sellToCaravan(data, weather, id);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      grantStamp('caravanPatron');
      audio.play('coin');
      playInteractAnim?.('greet', 1.4, station);
      burstAt?.(station, 'harvest', 6);
      toast(`${res.caravan.name}收讫【${res.offer.title}】（${fmtReward(res.reward)}）`, 'wheat', 4200);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'buy') {
      const res = buyFromCaravan(data, weather, id);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      grantStamp('caravanPatron');
      if (res.finished?.dried > 0) grantStamp('sunDryFragrance');
      if (res.reachedMaxBond) grantStamp('visitorBond');
      audio.play('card');
      playInteractAnim?.('greet', 1.4, station);
      toast(`已在${res.caravan.name}兑得【${res.deal.title}】`, 'sunset', 4200);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'dial') {
      const target = dialTargets(data).find(t => t.id === id);
      if (!target) { toast('日晷一时拨不到那里。', 'leaf'); return; }
      const risk = predictLodging(cells, data.time || 0, target.time, 6);
      if (risk.lodged > 0 && state.confirm !== id) { state.confirm = id; render(); return; }
      state.confirm = '';
      const ff = turnDial(data, cells, target.time);
      farm.refreshAll();
      fieldProps.refreshAll();
      tickProgression();
      audio.play('card');
      if (ff.rained) audio.playVoice?.('shiyu')?.catch?.(() => {});
      updateHUD(); markDirty(); saveGame(true);
      const landed = shichenForPhase(ff.to % 420);
      const notes = [`拨晷 · 已至第 ${Math.floor(ff.to / 420) + 1} 日${landed.branch}`];
      if (ff.rained) notes.push('期间时雨润禾');
      if (ff.lodged > 0) notes.push(`熟麦淋雨倒伏 ${ff.lodged} 格 · 约少收 ${ff.lodgedLost} 份`);
      if (ff.lostGrain > 0) notes.push(`落穗受潮损失 ${ff.lostGrain} 份`);
      if (ff.matured > 0) notes.push(`${ff.matured} 格新禾转黄熟`);
      if (ff.dried > 0) { grantStamp('sunDryFragrance'); notes.push(`晴晒香谷 +${ff.dried}`); }
      if (ff.brewed > 0) notes.push(`煮梅礼盒 +${ff.brewed}`);
      if (ff.droneWork > 0) notes.push(`飞鸢巡航 ${ff.droneWork} 次`);
      checkFarmStamps();
      toast(notes.join(' · '), ff.lodged > 0 ? 'rain' : 'sunset', ff.lodged > 0 ? 5600 : 4200);
      onDialTurned?.(ff);
      render();
    } else if (act === 'rest-photo') {
      close();
      togglePhoto?.();
      orbit.target.set(-14, 0, 8); orbit.distance = 36; orbit.phi = 1.24; orbit.yaw = .58;
    } else if (act === 'buy-eq') {
      const res = buyEquipment(data, id);
      if (!res.ok) { toast(res.reason || '资粮不足', 'leaf'); return; }
      refreshHandEquipment?.();
      audio.play('card');
      playInteractAnim?.('craft', 1.45, station);
      burstAt?.(station, 'harvest', 7);
      toast(`农具进阶：【${res.tier.title}】已换装！`, 'wheat', 3800);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'grand-gather') {
      if ((data.upgrades || []).includes('grandGather')) {
        close(); triggerGrandGather?.(); return;
      }
      const res = buyGrandGather(data);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('card');
      toast('秘技习得：【万穗归仓】已解锁，按 F 一键收穗！', 'wheat', 4200);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'buy-drone') {
      const res = buyOrUpgradeDrone(data, id);
      if (!res.ok) { toast(res.reason || '资粮不足', 'leaf'); return; }
      audio.play('card');
      playInteractAnim?.('wave', 1.35, station);
      toast(`宋风飞鸢已升空巡航：【${res.tier.title}】`, 'sprout', 4000);
      checkProgress(); markDirty(); saveGame(true); render();
    } else if (act === 'dp-target') {
      data.dronePolicy.target = id;
      markDirty(); saveGame(true); render();
    } else if (act === 'dp-pace') {
      data.dronePolicy.pace = id;
      markDirty(); saveGame(true); render();
    } else if (act === 'buy-garden') {
      const res = buyGardenUpgrade(data, id);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('card');
      playInteractAnim?.('celebrate', 1.4, station);
      toast(`院景${res.level === 1 ? '落成' : '进阶'}：【${res.tier.title}】 · 雅度 ${res.status.score}/${res.status.maxScore}`, 'leaf', 4200);
      updateHUD(); markDirty(); saveGame(true); render();
    } else if (act === 'visit-garden') {
      visitGarden(id);
    } else if (act === 'buy-estate') {
      const res = buyEstate(data, id);
      if (!res.ok) { toast(res.reason || '资粮不足', 'leaf'); return; }
      audio.play('card');
      toast(`院景落成：【${res.item.name}】已屹立云禾大院！`, 'barn', 4200);
      checkProgress(); markDirty(); saveGame(true); render();
    } else if (act === 'exchange') {
      const res = exchangeGrainForCoins(data, 20);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('coin');
      burstAt?.(station, 'harvest', 6);
      toast(`粮行兑换 · 20 仓粮换得通宝 +${res.coins}`, 'wheat', 3600);
      updateHUD(); markDirty(); saveGame(true); render();
    }
  }

  function handleDigit(idx) {
    if (!state) return false;
    const el = $('station-dock');
    const btn = el?.querySelector(`[data-dock-idx="${idx}"]`);
    if (btn && !btn.disabled) { btn.click(); return true; }
    return true;
  }

  function tick(dt) {
    if (!state) return;
    if (getMode?.() === 'drive') { close(); return; }
    const p = getActorPos?.();
    if (p && Math.hypot(p.x - state.station.x, p.z - state.station.z) > 6.5) {
      close();
      return;
    }
    tickClock += dt;
    if (tickClock >= .5) {
      tickClock = 0;
      if (state.station.type === 'drying' || state.station.type === 'tea-craft') render();
    }
  }

  return { isDockStation, isOpen, getStation, open, close, render, handleDigit, tick };
}
