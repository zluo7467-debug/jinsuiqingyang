import {
  gardenLevel,
  CRAFT_GOODS, CRAFT_RECIPES, SPECIAL_ORDERS, CRAFT_VISITORS, SPECIAL_ORDER_STREAK_GOAL,
  ensureCraftState, visitorBondInfo, hasVisitorPerk, dryingDurationFor, brewingDurationFor,
  startDryingRecipe, startBrewingRecipe, craftTeaPastry, consumeCraftGood, hostTeaGathering,
  finishCraftBatches, fulfillSpecialOrder, giftToVisitor,
  getSolarCaravan, sellToCaravan, buyFromCaravan,
} from './rules.js';
import { diurnalScrollMarkup, computeAlmanac } from './stele.js';

function formatCraftReward(r) {
  if (!r) return '';
  const parts = [];
  if (r.coins) parts.push(`通宝 +${r.coins}`);
  if (r.seeds) parts.push(`良种 +${r.seeds}`);
  if (r.compost) parts.push(`甘露肥 +${r.compost}`);
  if (r.plumBuffBonus) parts.push(`煮梅提效 +${r.plumBuffBonus}s`);
  return parts.join(' · ');
}

const GOOD_ICONS = {
  grain: 'wheat',
  compost: 'soil',
  sunDriedGrain: 'craft-grain',
  roastedTea: 'craft-tea',
  preservedPlum: 'craft-plum',
  teaPastry: 'craft-pastry',
  plumGiftBox: 'craft-plumbox',
  seasonalBanquet: 'craft-banquet',
};

function hasCraftInputs(data, c, input) {
  return Object.entries(input).every(([k, qty]) => (CRAFT_GOODS[k] ? (c[k] || 0) : (data[k] || 0)) >= qty);
}

function recipeFlowMarkup(data, c, input, output) {
  const inChips = Object.entries(input).map(([k, qty]) => {
    const owned = CRAFT_GOODS[k] ? (c[k] || 0) : (data[k] || 0);
    const ok = owned >= qty;
    const name = CRAFT_GOODS[k]?.name || (k === 'grain' ? '仓粮' : k === 'compost' ? '甘露肥' : k);
    return `<span class="flow-chip ${ok ? 'is-ok' : 'is-short'}" title="现有 ${owned} / 需要 ${qty}"><span class="flow-ic" data-icon="${GOOD_ICONS[k] || 'leaf'}"></span>${name}<b>${owned}/${qty}</b></span>`;
  }).join('<span class="flow-plus">+</span>');
  const outChips = Object.entries(output).map(([k, qty]) => {
    const name = CRAFT_GOODS[k]?.name || k;
    return `<span class="flow-chip is-out"><span class="flow-ic" data-icon="${GOOD_ICONS[k] || 'spark'}"></span>${name}<b>×${qty}</b></span>`;
  }).join('');
  return `<div class="craft-flow"><div class="flow-group">${inChips}</div><span class="flow-arrow" aria-hidden="true">→</span><div class="flow-group">${outChips}</div></div>`;
}

export function createCraftModals({
  $,
  cells,
  farm,
  fieldProps,
  audio,
  orbit,
  getData,
  getWeather,
  markDirty,
  openModal,
  closeModal,
  toast,
  updateHUD,
  saveGame,
  tickProgression,
  grantStamp,
  checkFarmStamps,
  togglePhoto,
  playInteractAnim,
  openWorkshop,
  setSelectedWorkshopItem,
  guideToStation,
  guideToNpc,
}) {
  let craftModalTab = 'drying';
  let craftModalScope = 'ledger';
  let craftModalClock = 0;

  function openRestModal() {
    const data = getData();
    const todayIndex = Math.floor(data.time / 420);
    const exposedGrain = cells.reduce((sum, c) => sum + (c.dropGrain || 0), 0);
    const alm = computeAlmanac(data, cells, getWeather());
    openModal('rest', `
      <div class="section-label"><span>望稼亭 · 凭栏候时</span><span>第 ${todayIndex + 1} 日 · ${alm.shichen.branch}</span></div>
      <h2 id="modal-title">望稼亭小憩</h2>
      <figure class="modal-banner is-rest" aria-hidden="true"><figcaption><strong>望稼亭凭栏</strong><span>候晓听风 · 观星赏麦</span></figcaption></figure>
      <div class="folio-almanac is-rest"><div class="folio-alm-line"><i class="alm-tag is-yi">宜</i><span>${alm.yi}</span></div><div class="folio-alm-line"><i class="alm-tag is-ji">忌</i><span>${alm.ji}</span></div></div>
      ${diurnalScrollMarkup(data.time)}
      ${exposedGrain > 0 ? `<div class="modal-guide-bar is-idle"><strong>落穗提醒</strong><span>田间尚有 ${exposedGrain} 份落穗，小憩若遇降雨会受潮，建议先拾穗入仓。</span></div>` : ''}
      <div class="modal-guide-bar is-idle"><strong>亭中不跳过时辰</strong><span>旧卷里小憩跳夜的法子已废：想等云聚、等雨落、等雨霁，请去大院书案的日晷前拨晷候时。</span></div>
      <div class="ws-actions">
        <button class="primary-button" id="rest-dial">引路去日晷拨晷</button>
        <button class="primary-button" id="rest-photo">入亭观景拍照</button>
        <button class="setting-toggle" id="rest-close">起身劳作</button>
      </div>`);
    $('rest-dial').onclick = () => { closeModal(); guideToStation('contract-board', '楠木岁时书案 · 日晷'); };
    $('rest-photo').onclick = () => {
      closeModal();
      togglePhoto();
      orbit.target.set(-14, 0, 8); orbit.distance = 36; orbit.phi = 1.24; orbit.yaw = .58;
    };
    $('rest-close').onclick = closeModal;
  }

  function openCraftModal(tab = 'drying', opts = {}) {
    const scope = opts.scope || 'ledger';
    const isLedger = scope === 'ledger';
    if (scope === 'drying') tab = 'drying';
    else if (scope === 'tea-craft') tab = 'tea-craft';
    else if (scope === 'caravan' && tab !== 'caravan' && tab !== 'orders') tab = 'caravan';

    const data = getData();
    const weather = getWeather();
    craftModalTab = tab;
    craftModalScope = scope;
    craftModalClock = 0;
    const doneNow = finishCraftBatches(data);
    if (doneNow.dried > 0) { grantStamp('sunDryFragrance'); markDirty(); }
    checkFarmStamps();
    if (doneNow.brewed > 0) { markDirty(); }
    if (doneNow.dried > 0 || doneNow.brewed > 0) { updateHUD(); saveGame(true); }

    const c = ensureCraftState(data);
    const today = Math.floor((data.time || 0) / 420);
    const courtLv = gardenLevel(data, 'harvestCourt');
    const teaLv = gardenLevel(data, 'teaPavilion');
    const dryLeft = c.dryingBatch.output > 0 ? Math.max(0, Math.ceil(c.dryingBatch.readyAt - (data.time || 0))) : 0;
    const brewLeft = c.brewingBatch.output > 0 ? Math.max(0, Math.ceil(c.brewingBatch.readyAt - (data.time || 0))) : 0;
    const specialDone = c.specialDay === today ? c.specialDone : [];
    const giftedIds = c.giftedDay === today ? c.giftedIds : [];
    const gatheredToday = c.gatheringDay === today;
    const herbalistFast = hasVisitorPerk(data, 'herbalist');
    const merchantBonus = hasVisitorPerk(data, 'merchant');
    const activeCaravan = getSolarCaravan(data, weather);

    const dryRecipes = ['sunDry', 'roastTea', 'dryPlum'].map(id => CRAFT_RECIPES[id]);
    const teaRecipes = ['teaPastry', 'plumGiftBox', 'seasonalBanquet'].map(id => CRAFT_RECIPES[id]);
    const ownedGoods = Object.values(CRAFT_GOODS).filter(g => (c[g.id] || 0) > 0);
    const readyDryCount = (weather !== 'rain' && c.dryingBatch.output === 0)
      ? dryRecipes.filter(r => courtLv >= r.minGardenLevel && hasCraftInputs(data, c, r.input)).length : 0;
    const readyTeaCount = teaRecipes.filter(r => teaLv >= r.minGardenLevel && (r.durations[0] === 0 || c.brewingBatch.output === 0) && hasCraftInputs(data, c, r.input)).length;
    const readyOrdersCount = SPECIAL_ORDERS.filter(ord => !specialDone.includes(ord.id) && Object.entries(ord.need).every(([gid, qty]) => (c[gid] || 0) >= qty)).length;
    const readyVisitorsCount = ownedGoods.length > 0 ? CRAFT_VISITORS.filter(v => !giftedIds.includes(v.id)).length : 0;
    const readyCaravanCount = activeCaravan.offers.filter(o => (c.caravanDeals[o.id] || 0) < o.limit && Object.entries(o.need).every(([gid, q]) => (c[gid] || 0) >= q)).length;

    const ledgerNoticeHtml = isLedger
      ? `<div class="ledger-notice"><div><strong>随身风物手账</strong> · 此处仅供查看行囊存货、候火进度与知交偏好；摊晒、制礼、交易与馈赠请前往现场亲手办理。</div></div>`
      : '';

    const guideChips = [];
    if (isLedger) {
      if (readyOrdersCount > 0) guideChips.push(`<button class="guide-chip" data-guide-station="solar-caravan">引路去商队交 ${readyOrdersCount} 份特单 →</button>`);
      if (readyCaravanCount > 0) guideChips.push(`<button class="guide-chip" data-guide-station="solar-caravan">引路去商队售货 ${readyCaravanCount} 项 →</button>`);
      if (readyDryCount > 0) guideChips.push(`<button class="guide-chip" data-guide-station="sun-court">引路去丰穗晒场 →</button>`);
      if (readyTeaCount > 0) guideChips.push(`<button class="guide-chip" data-guide-station="tea-craft">引路去梅竹茶寮 →</button>`);
    } else if (scope === 'caravan') {
      if (readyOrdersCount > 0 && tab !== 'orders') guideChips.push(`<button class="guide-chip" data-craft-jump="orders">交付 ${readyOrdersCount} 份特单 →</button>`);
      if (readyCaravanCount > 0 && tab !== 'caravan') guideChips.push(`<button class="guide-chip" data-craft-jump="caravan">商队高价收购 ${readyCaravanCount} 项 →</button>`);
    }
    const guideBarHtml = guideChips.length
      ? `<div class="modal-guide-bar"><strong>农时宜行</strong><div class="modal-guide-chips">${guideChips.slice(0, 3).join('')}</div></div>`
      : '';

    let bodyHtml = '';
    if (tab === 'drying') {
      const curDryName = CRAFT_GOODS[c.dryingBatch.goodId]?.name || '晴晒香谷';
      const activeDryRec = dryRecipes.find(r => r.output[c.dryingBatch.goodId]);
      const activeDryDur = activeDryRec ? Math.max(1, dryingDurationFor(data, activeDryRec.id)) : 30;
      const dryPct = c.dryingBatch.output > 0 ? Math.max(4, Math.min(100, Math.round((1 - dryLeft / activeDryDur) * 100))) : 0;
      const liveBanner = c.dryingBatch.output > 0 ? `<div class="craft-live-card">
        <div class="craft-live-top"><strong>正在晒制 · ${curDryName}</strong><span data-craft-timer="dry" data-good-name="${curDryName}">剩余 ${dryLeft}s</span></div>
        <div class="craft-live-bar"><i data-craft-bar="dry" data-total-dur="${activeDryDur}" style="width:${dryPct}%"></i></div>
      </div>` : '';
      const cards = dryRecipes.map(rec => {
        const unlocked = courtLv >= rec.minGardenLevel;
        const dur = dryingDurationFor(data, rec.id);
        const canStart = unlocked && weather !== 'rain' && c.dryingBatch.output === 0 && hasCraftInputs(data, c, rec.input);
        let btn = '';
        if (!unlocked) {
          btn = `<button class="ws-btn is-secondary craft-jump-garden" data-garden="harvestCourt">需 ${rec.minGardenLevel} 阶晒场 · 去书案营造</button>`;
        } else if (isLedger) {
          btn = `<button class="ws-btn is-secondary" data-guide-station="sun-court">引路前往丰穗晒场 →</button>`;
        } else if (c.dryingBatch.output > 0) {
          btn = `<button class="ws-btn craft-timer-btn" data-craft-timer="dry" data-good-name="${curDryName}" disabled>晒制【${curDryName}】中 · ${dryLeft}s</button>`;
        } else {
          btn = `<button class="ws-btn craft-dry-btn" data-recipe="${rec.id}" ${canStart ? '' : 'disabled'}>${weather === 'rain' ? '雨天暂歇' : canStart ? `开始摊晒 · ${dur}s` : '原料不足'}</button>`;
        }
        const outKey = Object.keys(rec.output)[0];
        return `<div class="craft-card">
          <div class="craft-card-top"><span class="craft-title-wrap"><span class="craft-item-ic" data-icon="${GOOD_ICONS[outKey] || 'leaf'}"></span><strong>${rec.name}</strong></span><span class="craft-badge ${canStart ? 'ok' : ''}">${dur}s</span></div>
          ${recipeFlowMarkup(data, c, rec.input, rec.output)}
          ${btn}
        </div>`;
      }).join('');
      bodyHtml = `<div class="craft-section">
        <div class="craft-section-head"><strong>丰穗晒场 · 晴日摊晒</strong><span>${courtLv > 0 ? `Lv.${courtLv}` : '未建造'}${herbalistFast ? ' · 药师 -15%耗时' : ''}</span></div>
        ${liveBanner}
        <div class="craft-grid">${cards}</div>
      </div>`;
    } else if (tab === 'tea-craft') {
      const curBrewName = CRAFT_GOODS[c.brewingBatch.goodId]?.name || '煮梅酿酒礼盒';
      const activeBrewRec = teaRecipes.find(r => r.output[c.brewingBatch.goodId]);
      const activeBrewDur = activeBrewRec ? Math.max(1, brewingDurationFor(data, activeBrewRec.id)) : 35;
      const brewPct = c.brewingBatch.output > 0 ? Math.max(4, Math.min(100, Math.round((1 - brewLeft / activeBrewDur) * 100))) : 0;
      const liveBanner = c.brewingBatch.output > 0 ? `<div class="craft-live-card">
        <div class="craft-live-top"><strong>正在温火精制 · ${curBrewName}</strong><span data-craft-timer="brew" data-good-name="${curBrewName}">剩余 ${brewLeft}s</span></div>
        <div class="craft-live-bar"><i data-craft-bar="brew" data-total-dur="${activeBrewDur}" style="width:${brewPct}%"></i></div>
      </div>` : '';
      const cards = teaRecipes.map(rec => {
        const [[, outQty]] = Object.entries(rec.output);
        const unlocked = teaLv >= rec.minGardenLevel;
        const isInstant = rec.durations[0] === 0;
        const dur = isInstant ? 0 : brewingDurationFor(data, rec.id);
        const canStart = unlocked && (isInstant || c.brewingBatch.output === 0) && hasCraftInputs(data, c, rec.input);
        let btn = '';
        if (!unlocked) {
          btn = `<button class="ws-btn is-secondary craft-jump-garden" data-garden="teaPavilion">需 ${rec.minGardenLevel} 阶茶寮 · 去书案营造</button>`;
        } else if (isLedger) {
          btn = `<button class="ws-btn is-secondary" data-guide-station="tea-craft">引路前往梅竹茶寮 →</button>`;
        } else if (!isInstant && c.brewingBatch.output > 0) {
          btn = `<button class="ws-btn craft-timer-btn" data-craft-timer="brew" data-good-name="${curBrewName}" disabled>精制【${curBrewName}】中 · ${brewLeft}s</button>`;
        } else if (isInstant) {
          btn = `<button class="ws-btn" id="craft-do-pastry" ${canStart ? '' : 'disabled'}>${canStart ? `即时焙制 +${outQty}` : '原料不足'}</button>`;
        } else {
          btn = `<button class="ws-btn craft-brew-btn" data-recipe="${rec.id}" ${canStart ? '' : 'disabled'}>${canStart ? `温火精制 · ${dur}s` : '原料不足'}</button>`;
        }
        const outKey = Object.keys(rec.output)[0];
        return `<div class="craft-card">
          <div class="craft-card-top"><span class="craft-title-wrap"><span class="craft-item-ic" data-icon="${GOOD_ICONS[outKey] || 'leaf'}"></span><strong>${rec.name}</strong></span><span class="craft-badge ${canStart ? 'ok' : ''}">${isInstant ? '即时' : `${dur}s`}</span></div>
          ${recipeFlowMarkup(data, c, rec.input, rec.output)}
          ${btn}
        </div>`;
      }).join('');
      const consumeCards = Object.values(CRAFT_GOODS).filter(g => g.consumable && (c[g.id] || 0) > 0).map(g => {
        const owned = c[g.id] || 0;
        return `<div class="craft-card">
          <div class="craft-card-top"><span class="craft-title-wrap"><span class="craft-item-ic" data-icon="${GOOD_ICONS[g.id] || 'leaf'}"></span><strong>品茗 · ${g.name}</strong></span><span class="craft-badge ok">现有 ${owned}</span></div>
          <p class="craft-hint">${g.consumeDesc}</p>
          ${isLedger
            ? `<button class="ws-btn is-secondary" data-guide-station="tea-craft">前往茶寮品茗 →</button>`
            : `<button class="ws-btn craft-consume-btn" data-good="${g.id}">品尝 1 份</button>`}
        </div>`;
      }).join('');
      const gatherCard = `<div class="craft-card">
        <div class="craft-card-top"><strong>茶寮雅集</strong><span class="craft-badge">${gatheredToday ? '今日已办' : '耗 1 岁礼全席'}</span></div>
        <p class="craft-hint">全体好感+1 · 通宝+160 · 良种+18 · 提效+240s</p>
        ${teaLv < 2
          ? `<button class="ws-btn is-secondary craft-jump-garden" data-garden="teaPavilion">需 2 阶茶寮 · 去书案营造</button>`
          : isLedger
            ? `<button class="ws-btn is-secondary" data-guide-station="tea-craft">引路去茶寮设席 →</button>`
            : `<button class="ws-btn" id="craft-host-gathering" ${!gatheredToday && (c.seasonalBanquet || 0) > 0 ? '' : 'disabled'}>${gatheredToday ? '今日已办' : (c.seasonalBanquet || 0) > 0 ? '设席开宴' : '缺岁礼全席'}</button>`}
      </div>`;
      bodyHtml = `<div class="craft-section">
        <div class="craft-section-head"><strong>梅竹茶寮 · 制礼</strong><span>${teaLv > 0 ? `Lv.${teaLv}` : '未建造'}${herbalistFast ? ' · -15%耗时' : ''}</span></div>
        ${liveBanner}
        <div class="craft-grid">${cards}</div>
      </div>
      <div class="craft-section">
        <div class="craft-section-head"><strong>自用提效与雅集</strong><span>${consumeCards ? '现有可品尝手作' : '制成茶点后可在茶寮品尝提效'}</span></div>
        <div class="craft-grid">${consumeCards}${gatherCard}</div>
      </div>`;
    } else if (tab === 'orders') {
      const streakDone = Math.min(SPECIAL_ORDER_STREAK_GOAL, specialDone.length);
      const streakSteps = Array.from({ length: SPECIAL_ORDER_STREAK_GOAL }, (_, i) => `<span class="streak-node ${i < streakDone ? 'is-done' : ''}">${i < streakDone ? '✓' : i + 1}</span>`).join('<i class="streak-line"></i>');
      const ordersHtml = SPECIAL_ORDERS.map(ord => {
        const done = specialDone.includes(ord.id);
        const canDeliver = !done && Object.entries(ord.need).every(([gid, qty]) => (c[gid] || 0) >= qty);
        const shownReward = { ...ord.reward };
        if (merchantBonus && shownReward.coins) shownReward.coins = Math.round(shownReward.coins * 1.15);
        const needChips = Object.entries(ord.need).map(([gid, qty]) => {
          const owned = c[gid] || 0;
          return `<span class="flow-chip ${owned >= qty ? 'is-ok' : 'is-short'}"><span class="flow-ic" data-icon="${GOOD_ICONS[gid] || 'leaf'}"></span>${CRAFT_GOODS[gid].name}<b>${owned}/${qty}</b></span>`;
        }).join('');
        const actionBtn = done
          ? `<button class="ws-btn" disabled>今日已交割</button>`
          : isLedger
            ? `<button class="ws-btn is-secondary" data-guide-station="solar-caravan">引路去商队交割 →</button>`
            : `<button class="ws-btn craft-order-btn" data-order="${ord.id}" ${canDeliver ? '' : 'disabled'}>${canDeliver ? '立即交付' : '存货不足'}</button>`;
        return `<div class="craft-card ${done ? 'is-done' : ''}">
          <div class="craft-card-top"><strong>${ord.who} · ${ord.title}</strong><span class="craft-badge ${done ? '' : canDeliver ? 'ok' : ''}">${done ? '已交割' : canDeliver ? '可交付' : '备货中'}</span></div>
          <div class="craft-flow"><div class="flow-group">${needChips}</div></div>
          <p class="craft-hint">赏：${formatCraftReward(shownReward)}</p>
          ${actionBtn}
        </div>`;
      }).join('');
      bodyHtml = `<div class="craft-section">
        <div class="craft-section-head"><strong>风物特单 · 商队交割</strong><div class="streak-track" aria-label="连单进度 ${streakDone}/${SPECIAL_ORDER_STREAK_GOAL}">${streakSteps}<small>${streakDone >= SPECIAL_ORDER_STREAK_GOAL ? '嘉奖已领' : '满3单 +60通宝 +10良种'}${merchantBonus ? ' · 茶商+15%' : ''}</small></div></div>
        <div class="craft-grid">${ordersHtml}</div>
      </div>`;
    } else if (tab === 'visitors') {
      const VISITOR_TINTS = { chen: '#5d8d72', painter: '#4e7a8c', merchant: '#b58332', herbalist: '#6b8e6b', swordsman: '#7a6382' };
      const VISITOR_ICONS = { chen: 'wheat', painter: 'book', merchant: 'coin', herbalist: 'leaf', swordsman: 'compass' };
      const visitorsHtml = CRAFT_VISITORS.map(v => {
        const gifted = giftedIds.includes(v.id);
        const bond = visitorBondInfo(data, v.id);
        const bondPips = Array.from({ length: 3 }, (_, i) => `<i class="${i < bond.level ? 'is-on' : ''}"></i>`).join('');
        const bondPct = bond.nextMin ? Math.min(100, Math.round(bond.points / bond.nextMin * 100)) : 100;
        const likeChips = v.likes.map(id => `<span class="like-pill">★ ${CRAFT_GOODS[id].name}</span>`).join('');
        const shortName = v.name.includes('·') ? v.name.split('·').pop().trim() : v.name;
        const navBtn = `<button class="ws-btn is-secondary" data-guide-npc="${v.id}">${gifted ? `今日已赠 · 引路寻访${shortName}` : `引路寻访${shortName}面对面叙话 →`}</button>`;
        return `<div class="craft-card visitor-card ${gifted ? 'is-done' : ''}">
          <div class="visitor-head">
            <span class="visitor-avatar" style="--vtint:${VISITOR_TINTS[v.id] || '#3b6e5c'}">${shortName.slice(0, 1)}<i class="visitor-role-ic" data-icon="${VISITOR_ICONS[v.id] || 'leaf'}"></i></span>
            <div class="visitor-meta">
              <div class="craft-card-top"><strong>${v.name} <small>${v.role}</small></strong><span class="craft-badge ${!gifted && ownedGoods.length > 0 ? 'ok' : ''}">${bond.title}</span></div>
              <div class="bond-row"><div class="bond-pips" aria-label="羁绊 ${bond.level}/3">${bondPips}</div><div class="bond-bar"><i style="width:${bondPct}%"></i></div><small>${bond.nextMin ? `${bond.points}/${bond.nextMin}` : '知交满印'}</small></div>
            </div>
          </div>
          <div class="visitor-likes">${likeChips}<span class="perk-pill">${v.perkDesc}</span></div>
          <div class="craft-gift-btns">${navBtn}</div>
        </div>`;
      }).join('');
      bodyHtml = `<div class="craft-section">
        <div class="craft-section-head"><strong>村落知交录</strong><span>走近人物按 R 叙话赠礼 · Lv.3 解锁常驻特权</span></div>
        <div class="craft-grid">${visitorsHtml}</div>
      </div>`;
    } else if (tab === 'caravan') {
      const ev = activeCaravan;
      const offersHtml = ev.offers.map(o => {
        const used = c.caravanDeals[o.id] || 0;
        const left = Math.max(0, o.limit - used);
        const canSell = left > 0 && Object.entries(o.need).every(([gid, q]) => (c[gid] || 0) >= q);
        const needChips = Object.entries(o.need).map(([gid, q]) => {
          const owned = c[gid] || 0;
          return `<span class="flow-chip ${owned >= q ? 'is-ok' : 'is-short'}"><span class="flow-ic" data-icon="${GOOD_ICONS[gid] || 'leaf'}"></span>${CRAFT_GOODS[gid].name}<b>${owned}/${q}</b></span>`;
        }).join('');
        const sellBtn = left === 0
          ? `<button class="ws-btn" disabled>今日已满</button>`
          : isLedger
            ? `<button class="ws-btn is-secondary" data-guide-station="solar-caravan">引路去商队售出 →</button>`
            : `<button class="ws-btn craft-caravan-sell" data-offer="${o.id}" ${canSell ? '' : 'disabled'}>${canSell ? '高价售出' : '存货不足'}</button>`;
        return `<div class="craft-card ${left === 0 ? 'is-done' : ''}">
          <div class="craft-card-top"><strong>收购 · ${o.title}</strong><span class="craft-badge ${canSell ? 'ok' : ''}">${left > 0 ? `余 ${left}/${o.limit}` : '已满'}</span></div>
          <div class="craft-flow"><div class="flow-group">${needChips}</div></div>
          <p class="craft-hint">得：${formatCraftReward(o.reward)}</p>
          ${sellBtn}
        </div>`;
      }).join('');
      const dealsHtml = ev.deals.map(d => {
        const used = c.caravanDeals[d.id] || 0;
        const left = Math.max(0, d.limit - used);
        const canBuy = left > 0 && (data.coins || 0) >= d.costCoins;
        const buyBtn = left === 0
          ? `<button class="ws-btn" disabled>已兑完</button>`
          : isLedger
            ? `<button class="ws-btn is-secondary" data-guide-station="solar-caravan">引路去商队兑换 →</button>`
            : `<button class="ws-btn craft-caravan-buy" data-deal="${d.id}" ${canBuy ? '' : 'disabled'}>${(data.coins || 0) < d.costCoins ? '通宝不足' : `兑换 (-${d.costCoins}通宝)`}</button>`;
        return `<div class="craft-card ${left === 0 ? 'is-done' : ''}">
          <div class="craft-card-top"><strong>兑换 · ${d.title}</strong><span class="craft-badge">${d.costCoins} 通宝 · 余 ${left}</span></div>
          <p class="craft-hint">${d.desc}</p>
          ${buyBtn}
        </div>`;
      }).join('');
      bodyHtml = `<div class="craft-section">
        <div class="craft-section-head"><strong>${ev.name}</strong><span>${ev.tag} · 现有通宝 ${data.coins}</span></div>
        <div class="craft-grid">${offersHtml}${dealsHtml}</div>
      </div>`;
    }

    const badge = n => n > 0 ? `<i class="tab-badge">${n}</i>` : '';
    const stockPills = Object.values(CRAFT_GOODS).filter(g => (c[g.id] || 0) > 0).map(g => {
      const n = c[g.id] || 0;
      return `<span class="stock-pill"><span class="flow-ic" data-icon="${GOOD_ICONS[g.id] || 'leaf'}"></span>${g.name}<b>${n}</b></span>`;
    }).join('');

    const headerKicker = scope === 'drying' ? '丰穗晒场 · 现场手作'
      : scope === 'tea-craft' ? '梅竹茶寮 · 现场制礼'
      : scope === 'caravan' ? '江南节气商队 · 现场市集'
      : '风物手账 · 随身行囊与知交录';
    const headerTitle = scope === 'drying' ? '丰穗晒场'
      : scope === 'tea-craft' ? '梅竹茶寮'
      : scope === 'caravan' ? activeCaravan.name
      : '风物手账';

    let tabsMarkup = '';
    if (isLedger) {
      tabsMarkup = `<div class="ws-tabs">
        <button class="ws-tab ${tab === 'drying' ? 'active' : ''}" id="craft-tab-drying"><span class="tab-ic" data-icon="sun"></span>晒场${badge(readyDryCount)}</button>
        <button class="ws-tab ${tab === 'tea-craft' ? 'active' : ''}" id="craft-tab-tea"><span class="tab-ic" data-icon="leaf"></span>茶寮${badge(readyTeaCount)}</button>
        <button class="ws-tab ${tab === 'orders' ? 'active' : ''}" id="craft-tab-orders"><span class="tab-ic" data-icon="book"></span>特单${badge(readyOrdersCount)}</button>
        <button class="ws-tab ${tab === 'visitors' ? 'active' : ''}" id="craft-tab-visitors"><span class="tab-ic" data-icon="heart"></span>知交${badge(readyVisitorsCount)}</button>
        <button class="ws-tab ${tab === 'caravan' ? 'active' : ''}" id="craft-tab-caravan"><span class="tab-ic" data-icon="compass"></span>商队${badge(readyCaravanCount)}</button>
      </div>`;
    } else if (scope === 'caravan') {
      tabsMarkup = `<div class="ws-tabs">
        <button class="ws-tab ${tab === 'caravan' ? 'active' : ''}" id="craft-tab-caravan"><span class="tab-ic" data-icon="compass"></span>商队市集${badge(readyCaravanCount)}</button>
        <button class="ws-tab ${tab === 'orders' ? 'active' : ''}" id="craft-tab-orders"><span class="tab-ic" data-icon="book"></span>风物特单${badge(readyOrdersCount)}</button>
      </div>`;
    }

    openModal('craft', `
      <div class="section-label"><span>${headerKicker}</span><span>仓粮 ${data.grain} · 通宝 ${data.coins || 0}</span></div>
      <h2 id="modal-title">${headerTitle}</h2>
      <figure class="modal-banner is-craft" aria-hidden="true"><figcaption><strong>${headerTitle}</strong><span>${scope === 'caravan' ? activeCaravan.tag : '晴日摊谷 · 煮梅焙茶'}</span></figcaption></figure>
      ${ledgerNoticeHtml}
      ${guideBarHtml}
      ${tabsMarkup}
      ${stockPills ? `<div class="craft-stock-strip">${stockPills}</div>` : ''}
      ${bodyHtml}
    `);

    const reopen = nextTab => openCraftModal(nextTab, { scope });
    if ($('craft-tab-drying')) $('craft-tab-drying').onclick = () => reopen('drying');
    if ($('craft-tab-tea')) $('craft-tab-tea').onclick = () => reopen('tea-craft');
    if ($('craft-tab-orders')) $('craft-tab-orders').onclick = () => reopen('orders');
    if ($('craft-tab-visitors')) $('craft-tab-visitors').onclick = () => reopen('visitors');
    if ($('craft-tab-caravan')) $('craft-tab-caravan').onclick = () => reopen('caravan');
    document.querySelectorAll('[data-craft-jump]').forEach(b => b.onclick = () => reopen(b.dataset.craftJump));

    document.querySelectorAll('[data-guide-station]').forEach(btn => {
      btn.onclick = () => {
        closeModal();
        guideToStation?.(btn.dataset.guideStation);
      };
    });
    document.querySelectorAll('[data-guide-npc]').forEach(btn => {
      btn.onclick = () => {
        closeModal();
        guideToNpc?.(btn.dataset.guideNpc);
      };
    });

    document.querySelectorAll('.craft-jump-garden').forEach(btn => {
      btn.onclick = () => {
        setSelectedWorkshopItem({ category: 'garden', id: btn.dataset.garden });
        openWorkshop('estate');
      };
    });
    document.querySelectorAll('.craft-dry-btn').forEach(btn => {
      btn.onclick = () => {
        const res = startDryingRecipe(data, btn.dataset.recipe, getWeather());
        if (!res.ok) { toast(res.reason, 'leaf'); return; }
        audio.play('wheat');
        playInteractAnim('craft', 1.45);
        toast(res.message, 'wheat', 4000);
        updateHUD(); markDirty(); saveGame(true); reopen(tab);
      };
    });
    if ($('craft-do-pastry')) $('craft-do-pastry').onclick = () => {
      const res = craftTeaPastry(data);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('card');
      playInteractAnim('craft', 1.45);
      toast(res.message, 'wheat', 3800);
      updateHUD(); markDirty(); saveGame(true); reopen(tab);
    };
    document.querySelectorAll('.craft-brew-btn').forEach(btn => {
      btn.onclick = () => {
        const res = startBrewingRecipe(data, btn.dataset.recipe);
        if (!res.ok) { toast(res.reason, 'leaf'); return; }
        audio.play('plum');
        playInteractAnim('craft', 1.45);
        toast(res.message, 'sunset', 4000);
        updateHUD(); markDirty(); saveGame(true); reopen(tab);
      };
    });
    document.querySelectorAll('.craft-consume-btn').forEach(btn => {
      btn.onclick = () => {
        const res = consumeCraftGood(data, btn.dataset.good);
        if (!res.ok) { toast(res.reason, 'leaf'); return; }
        audio.play('plum');
        playInteractAnim('drink', 1.55);
        toast(res.message, 'wheat', 4200);
        updateHUD(); markDirty(); saveGame(true); reopen(tab);
      };
    });
    if ($('craft-host-gathering')) $('craft-host-gathering').onclick = () => {
      const res = hostTeaGathering(data);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      grantStamp('teaGathering');
      if (res.reachedMaxBond) grantStamp('visitorBond');
      audio.play('card');
      playInteractAnim('craft', 1.45);
      toast(res.message, 'sunset', 5600);
      updateHUD(); markDirty(); saveGame(true); reopen(tab);
    };
    document.querySelectorAll('.craft-order-btn').forEach(btn => {
      btn.onclick = () => {
        const res = fulfillSpecialOrder(data, btn.dataset.order);
        if (!res.ok) { toast(res.reason, 'leaf'); return; }
        if (res.order.id === 'tributeBanquet') grantStamp('teaGathering');
        if (res.streakBonus) grantStamp('specialOrderStreak');
        audio.play('coin');
        playInteractAnim('celebrate', 1.4);
        const streakTxt = res.streakBonus ? ` · 商队三连捷额外赠 ${formatCraftReward(res.streakBonus)}！` : '';
        toast(`特单交割 · ${res.order.who}【${res.order.title}】完成（${formatCraftReward(res.reward)}）${streakTxt}`, 'wheat', 4800);
        updateHUD(); markDirty(); saveGame(true); reopen(tab);
      };
    });
    document.querySelectorAll('.craft-caravan-sell').forEach(btn => {
      btn.onclick = () => {
        const res = sellToCaravan(data, getWeather(), btn.dataset.offer);
        if (!res.ok) { toast(res.reason, 'leaf'); return; }
        grantStamp('caravanPatron');
        audio.play('coin');
        playInteractAnim('greet', 1.45);
        toast(`${res.caravan.name}高价收讫【${res.offer.title}】（${formatCraftReward(res.reward)}）`, 'wheat', 4600);
        updateHUD(); markDirty(); saveGame(true); reopen(tab);
      };
    });
    document.querySelectorAll('.craft-caravan-buy').forEach(btn => {
      btn.onclick = () => {
        const res = buyFromCaravan(data, getWeather(), btn.dataset.deal);
        if (!res.ok) { toast(res.reason, 'leaf'); return; }
        grantStamp('caravanPatron');
        if (res.finished?.dried > 0) grantStamp('sunDryFragrance');
        if (res.reachedMaxBond) grantStamp('visitorBond');
        audio.play('card');
        playInteractAnim('greet', 1.45);
        const extra = res.finished && (res.finished.dried > 0 || res.finished.brewed > 0) ? ' · 当前加工批次已立时出炉！' : '';
        toast(`已在${res.caravan.name}兑得【${res.deal.title}】${extra}`, 'sunset', 4600);
        updateHUD(); markDirty(); saveGame(true); reopen(tab);
      };
    });
  }

  function tickCraftModal(dt, weatherChanged) {
    const data = getData();
    craftModalClock += dt;
    const done = finishCraftBatches(data);
    checkFarmStamps();
    if (done.dried > 0 || done.brewed > 0) {
      if (done.dried > 0) {
        grantStamp('sunDryFragrance');
        audio.play('card');
        toast(`丰穗晒场出晒 · ${CRAFT_GOODS[done.driedGood]?.name || '晴晒香谷'} +${done.dried}！`, 'wheat', 4200);
      }
      if (done.brewed > 0) {
        audio.play('plum');
        toast(`梅竹茶寮精制成礼 · ${CRAFT_GOODS[done.brewedGood]?.name || '煮梅酿酒礼盒'} +${done.brewed}！`, 'sunset', 4200);
      }
      markDirty();
      updateHUD();
      saveGame(true);
      openCraftModal(craftModalTab, { scope: craftModalScope });
    } else if (weatherChanged) {
      openCraftModal(craftModalTab, { scope: craftModalScope });
    } else if (craftModalClock >= 0.5) {
      craftModalClock = 0;
      const cs = ensureCraftState(data);
      const dLeft = cs.dryingBatch.output > 0 ? Math.max(0, Math.ceil(cs.dryingBatch.readyAt - (data.time || 0))) : 0;
      const bLeft = cs.brewingBatch.output > 0 ? Math.max(0, Math.ceil(cs.brewingBatch.readyAt - (data.time || 0))) : 0;
      document.querySelectorAll('[data-craft-timer="dry"]').forEach(el => {
        el.textContent = el.tagName === 'SPAN' ? `剩余 ${dLeft}s` : `晒制【${el.dataset.goodName}】中 · ${dLeft}s`;
      });
      document.querySelectorAll('[data-craft-timer="brew"]').forEach(el => {
        el.textContent = el.tagName === 'SPAN' ? `剩余 ${bLeft}s` : `精制【${el.dataset.goodName}】中 · ${bLeft}s`;
      });
      document.querySelectorAll('[data-craft-bar="dry"]').forEach(el => {
        const dur = Math.max(1, Number(el.dataset.totalDur) || 30);
        el.style.width = `${Math.max(4, Math.min(100, Math.round((1 - dLeft / dur) * 100)))}%`;
      });
      document.querySelectorAll('[data-craft-bar="brew"]').forEach(el => {
        const dur = Math.max(1, Number(el.dataset.totalDur) || 35);
        el.style.width = `${Math.max(4, Math.min(100, Math.round((1 - bLeft / dur) * 100)))}%`;
      });
    }
  }

  return {
    openRestModal,
    openCraftModal,
    tickCraftModal,
    getCraftTab() {
      return craftModalTab;
    },
  };
}
