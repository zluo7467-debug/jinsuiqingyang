import { toolHeritageMarkup } from './culture.js';
import { GARDEN_SITES } from './map.js';
import {
  EQUIPMENT_CATALOG, DRONE_CATALOG, ESTATE_CATALOG, GARDEN_CATALOG, GRAND_GATHER_SPEC,
  buyEquipment, buyOrUpgradeDrone, buyEstate, buyGardenUpgrade, gardenLevel, gardenStatus, buyGrandGather,
  farmerRank, cargoFor, cargoTotal, cargoCapacity, exchangeGrainForCoins,
} from './rules.js';
import { ensureActiveContract, contractDef, contractProgress } from './orders.js';

export function createWorkshopModal({
  $,
  cells = [],
  drones,
  audio,
  orbit,
  workshopShowcase,
  getData,
  getMode,
  getAssetScene,
  getTractor,
  isInCourtyard,
  markDirty,
  snapCamera,
  openModal,
  closeModal,
  toast,
  updateHUD,
  saveGame,
  checkProgress,
  refreshHandEquipment,
  triggerGrandGather,
  setView,
  navigateTo,
  guideWhere,
  guideToStation,
  openHelp,
  returnHome,
}) {
  let workshopTab = 'equipment';
  let estateSubTab = 'facility';
  let selectedWsItem = { category: 'equipment', id: 'sickle' };

  const FACILITY_ITEMS = [
    { category: 'garden', id: 'harvestCourt' },
    { category: 'garden', id: 'teaPavilion' },
    { category: 'estate', id: 'aqueduct' },
  ];
  const BEAUTY_ITEMS = [
    { category: 'garden', id: 'moonGate' },
    { category: 'garden', id: 'lotusPond' },
  ];

  function openWorkshop(tab = workshopTab, opts = {}) {
    const requestedScope = opts.scope;
    const scope = requestedScope || (isInCourtyard?.() ? 'courtyard' : 'ledger');
    const readOnly = scope === 'ledger';

    if (scope === 'equipment') tab = 'equipment';
    else if (scope === 'drones') tab = 'drones';
    else if (scope === 'contracts' && tab !== 'estate' && tab !== 'overview') tab = 'estate';

    workshopTab = tab;
    const data = getData();
    const mode = getMode();
    const eq = data.equipment || { sickle: 0, magnet: 0, planter: 0, waterer: 0, tractor: 0 };
    const dr = data.drones || { seeder: 0, nectar: 0, harvester: 0 };
    const dp = data.dronePolicy = data.dronePolicy || { target: 'auto', pace: 'normal' };
    const es = data.estate = data.estate || { archway: false, lanterns: false, aqueduct: false, spiritVat: false };
    const cargo = cargoFor(data, mode);
    const rank = farmerRank(data);
    const pricePerGrain = rank.price + ((es.archway || (data.garden?.harvestCourt || 0) >= 3) ? 1 : 0);
    const fleetStates = drones.getStates();

    if (tab === 'equipment' && (!EQUIPMENT_CATALOG[selectedWsItem.id] || selectedWsItem.category !== 'equipment')) selectedWsItem = { category: 'equipment', id: 'sickle' };
    else if (tab === 'drones' && selectedWsItem.category !== 'drones') selectedWsItem = { category: 'drones', id: 'seeder' };
    else if (tab === 'estate') {
      if (FACILITY_ITEMS.some(x => x.category === selectedWsItem.category && x.id === selectedWsItem.id)) estateSubTab = 'facility';
      else if (BEAUTY_ITEMS.some(x => x.category === selectedWsItem.category && x.id === selectedWsItem.id)) estateSubTab = 'beauty';
      const activeList = estateSubTab === 'beauty' ? BEAUTY_ITEMS : FACILITY_ITEMS;
      if (!activeList.some(x => x.category === selectedWsItem.category && x.id === selectedWsItem.id)) {
        selectedWsItem = { ...activeList[0] };
      }
    }

    function previewInfoFor(category, id) {
      if (category === 'equipment') {
        const cat = EQUIPMENT_CATALOG[id] || EQUIPMENT_CATALOG.sickle;
        const lv = eq[cat.id] || 0;
        const curTitle = lv > 0 ? cat.levels[lv - 1].title : (cat.initialTitle || '初始制式');
        const next = cat.levels[lv];
        return {
          currentLevel: lv,
          nextLevel: next ? lv + 1 : null,
          title: next ? `${curTitle} → ${next.title}` : `${curTitle}（已臻巅峰）`,
          compare: next ? `左：当前 Lv.${lv} ${curTitle} ｜ 右：升阶 Lv.${lv + 1} ${next.title}` : `当前已为满阶【${curTitle}】 · 拖拽可 360° 旋览`,
        };
      }
      if (category === 'drones') {
        const cat = DRONE_CATALOG[id] || DRONE_CATALOG.seeder;
        const lv = dr[cat.id] || 0;
        return {
          currentLevel: lv,
          nextLevel: null,
          title: cat.name,
          compare: `${cat.role} · 拖拽 360° 检视机体`,
        };
      }
      if (category === 'garden') {
        const item = GARDEN_CATALOG[id] || GARDEN_CATALOG.moonGate;
        const lv = gardenLevel(data, item.id);
        const current = lv ? item.levels[lv - 1].title : '田园原貌';
        const next = item.levels[lv];
        return {
          currentLevel: lv,
          nextLevel: next ? lv + 1 : null,
          title: next ? `${current} → ${next.title}` : `${current} · 三阶成景`,
          compare: next ? `左：当前 ${lv}/3 ｜ 右：下一阶 ${lv + 1}/3 · 拖拽旋览，点击卡片可换景。` : `${item.name}已臻三阶 · 拖拽旋览，点「观景」前往院中赏看。`,
        };
      }
      const item = ESTATE_CATALOG[id] || ESTATE_CATALOG.aqueduct;
      return {
        currentLevel: 0,
        nextLevel: null,
        title: item.name,
        compare: `${item.tag}微缩沙盘 · 拖拽 360° 检视`,
      };
    }

    const shortNeed = (gNeed, cNeed) => {
      const parts = [];
      if (data.grain < gNeed) parts.push(`缺${gNeed - data.grain}粮`);
      if ((data.coins || 0) < cNeed) parts.push(`缺${cNeed - (data.coins || 0)}通宝`);
      return parts.join(' · ');
    };
    const hasGather = data.upgrades.includes('grandGather');
    const canBuyGather = !hasGather && data.grain >= GRAND_GATHER_SPEC.grain && (data.coins || 0) >= GRAND_GATHER_SPEC.coins;
    const readyEqCount = Object.values(EQUIPMENT_CATALOG).filter(cat => {
      const next = cat.levels[eq[cat.id] || 0];
      return next && data.grain >= next.grain && (data.coins || 0) >= next.coins;
    }).length + (canBuyGather ? 1 : 0);
    const readyDroneCount = Object.values(DRONE_CATALOG).filter(cat => {
      const next = cat.levels[dr[cat.id] || 0];
      return next && data.grain >= next.grain && (data.coins || 0) >= next.coins;
    }).length;
    const readyEstateCount = Object.values(GARDEN_CATALOG).filter(item => {
      const next = item.levels[gardenLevel(data, item.id)];
      return next && data.grain >= next.grain && (data.coins || 0) >= next.coins;
    }).length + Object.values(ESTATE_CATALOG).filter(item => !es[item.id] && data.grain >= item.grain && (data.coins || 0) >= item.coins).length;

    const ledgerStation = tab === 'drones' ? 'drone-bay' : (tab === 'estate' || tab === 'overview') ? 'contract-board' : 'workshop';
    const ledgerStationName = tab === 'drones' ? '司农飞鸢观星台' : (tab === 'estate' || tab === 'overview') ? '楠木岁时书案' : '百工农具改装台';
    const ledgerNoticeHtml = readOnly
      ? `<div class="ledger-notice"><div><strong>随身司农田簿</strong> · 当前身处田野，此处可供查阅进度与 3D 检视；改装农具、调遣飞鸢、营造院景与粮兑通宝请回云禾大院办理。</div><button class="guide-chip" data-ws-guide="${ledgerStation}">引路回${ledgerStationName} →</button></div>`
      : '';

    const wsGuideChips = [];
    if (!readOnly && scope === 'courtyard') {
      if (readyEqCount > 0) wsGuideChips.push(`<button class="guide-chip" data-ws-tab="equipment">可改装 ${readyEqCount} 项农具 →</button>`);
      if (readyDroneCount > 0) wsGuideChips.push(`<button class="guide-chip" data-ws-tab="drones">可制放/升级 ${readyDroneCount} 架飞鸢 →</button>`);
      if (readyEstateCount > 0) wsGuideChips.push(`<button class="guide-chip" data-ws-tab="estate">可营造 ${readyEstateCount} 处院景 →</button>`);
    }
    const wsGuideHtml = wsGuideChips.length
      ? `<div class="modal-guide-bar"><strong>工坊可作</strong><div class="modal-guide-chips">${wsGuideChips.slice(0, 1).join('')}</div></div>`
      : '';

    let bodyHtml = '';
    const showStage = tab !== 'overview';
    const TIER_CN = ['初制', '一阶', '二阶', '三阶', '四阶'];
    const renderPips = (lv, max) => `<div class="ws-pips" aria-label="当前 ${TIER_CN[lv] || `${lv}阶`}（${lv}/${max}）">${Array.from({ length: max }, (_, i) => `<i class="${i < lv ? 'is-on' : i === lv ? 'is-next' : ''}"></i>`).join('')}</div>`;
    const EQ_ICONS = { sickle: 'sickle', magnet: 'basket', planter: 'seed', waterer: 'water', tractor: 'tractor' };
    const GARDEN_ICONS = { harvestCourt: 'craft-grain', teaPavilion: 'craft-tea', moonGate: 'moongate', lotusPond: 'lotus', aqueduct: 'water' };
    if (tab === 'equipment') {
      const gatherShort = shortNeed(GRAND_GATHER_SPEC.grain, GRAND_GATHER_SPEC.coins);
      const gatherBtn = hasGather
        ? `<button class="ws-btn" id="ws-buy-gather">立即施展 (F)</button>`
        : readOnly
          ? `<button class="ws-btn is-secondary" data-ws-guide="workshop">回改装台购习（${GRAND_GATHER_SPEC.grain}粮+${GRAND_GATHER_SPEC.coins}通宝）→</button>`
          : `<button class="ws-btn" id="ws-buy-gather" ${canBuyGather ? '' : 'disabled'}>${canBuyGather ? `购习 · ${GRAND_GATHER_SPEC.grain}粮 + ${GRAND_GATHER_SPEC.coins}通宝` : gatherShort}</button>`;
      const gatherCard = `<article class="ws-card">
        <div>
          <div class="ws-card-head"><h3><span class="ws-item-ic" data-icon="spark"></span>${GRAND_GATHER_SPEC.title}</h3><span>${hasGather ? '按 F 施展' : '秘技'}</span></div>
          <p>一键收尽全田落穗，防雨淋受潮。</p>
        </div>
        ${gatherBtn}
      </article>`;
      bodyHtml = `<div class="ws-grid">${Object.values(EQUIPMENT_CATALOG).map(cat => {
        const lv = eq[cat.id] || 0;
        const next = cat.levels[lv];
        const isSel = selectedWsItem.category === 'equipment' && selectedWsItem.id === cat.id;
        const canBuy = next && data.grain >= next.grain && (data.coins || 0) >= next.coins;
        const lack = next && !canBuy ? shortNeed(next.grain, next.coins || 0) : '';
        const actionBtn = !next
          ? `<button class="ws-btn" disabled>已满阶</button>`
          : readOnly
            ? `<button class="ws-btn is-secondary" data-ws-guide="workshop">引路去改装台升阶 →</button>`
            : `<button class="ws-btn" data-buy-eq="${cat.id}" ${canBuy ? '' : 'disabled'}>${canBuy ? `改装 · ${next.grain}粮${next.coins ? ' + ' + next.coins + '通宝' : ''}` : `${next.grain}粮${next.coins ? '+' + next.coins + '通宝' : ''}（${lack}）`}</button>`;
        return `<article class="ws-card ${isSel ? 'selected' : ''}" data-ws-cat="equipment" data-ws-id="${cat.id}">
          <div>
            <div class="ws-card-head"><h3><span class="ws-item-ic" data-icon="${EQ_ICONS[cat.id] || 'sickle'}"></span><button class="ws-preview" data-ws-preview="${cat.id}" data-ws-kind="equipment">${cat.name}</button></h3><span>Lv.${lv}/4</span></div>
            ${renderPips(lv, 4)}
            <p class="ws-item-desc" ${isSel ? '' : 'hidden'}>${next ? `<b>${next.title}</b> · ${next.desc}` : '已满阶'}</p>
          </div>
          ${actionBtn}
        </article>`;
      }).join('')}${gatherCard}</div>`;
    } else if (tab === 'drones') {
      const targets = [['auto', '全谷均衡'], ['wheat', '优先麦海'], ['rice', '优先水田'], ['near', '近身协同']];
      const paces = [['normal', '从容巡畴'], ['turbo', '疾风抢时']];
      bodyHtml = `
        <div class="ws-policy">
          <div class="ws-policy-group"><span>防区：</span>${targets.map(([k, lbl]) => `<button class="ws-pill ${dp.target === k ? 'active' : ''}" ${readOnly ? 'disabled title="请回飞鸢台调整防区"' : `data-dp-target="${k}"`}>${lbl}</button>`).join('')}</div>
          <div class="ws-policy-group"><span>节奏：</span>${paces.map(([k, lbl]) => `<button class="ws-pill ${dp.pace === k ? 'active' : ''}" ${readOnly ? 'disabled title="请回飞鸢台调整节奏"' : `data-dp-pace="${k}"`}>${lbl}</button>`).join('')}</div>
        </div>
        <div class="ws-grid">${Object.values(DRONE_CATALOG).map(cat => {
        const lv = dr[cat.id] || 0;
        const next = cat.levels[lv];
        const st = fleetStates.find(s => s.id === cat.id);
        const isSel = selectedWsItem.category === 'drones' && selectedWsItem.id === cat.id;
        const canBuy = next && data.grain >= next.grain && (data.coins || 0) >= next.coins;
        const lack = next && !canBuy ? shortNeed(next.grain, next.coins || 0) : '';
        const bat = Math.max(0, Math.min(100, Math.round(st?.battery ?? 100)));
        const stateLbl = st?.mode === 'charging' ? '歇翼蓄力' : st?.mode === 'deliver' ? '交割中' : '巡航中';
        const batBar = lv > 0 ? `<div class="ws-bat-row"><span>${stateLbl}</span><div class="ws-bat-bar ${st?.mode === 'charging' ? 'is-charge' : bat <= 25 ? 'is-low' : ''}"><i style="width:${bat}%"></i></div><b>${bat}%</b></div>` : '';
        const actionBtn = !next
          ? `<button class="ws-btn" disabled>已满阶</button>`
          : readOnly
            ? `<button class="ws-btn is-secondary" data-ws-guide="drone-bay">引路去飞鸢台调遣 →</button>`
            : `<button class="ws-btn" data-buy-drone="${cat.id}" ${canBuy ? '' : 'disabled'}>${canBuy ? `${lv ? '升级' : '购置'} · ${next.grain}粮 + ${next.coins}通宝` : `${next.grain}粮+${next.coins}通宝（${lack}）`}</button>`;
        return `<article class="ws-card ${isSel ? 'selected' : ''}" data-ws-cat="drones" data-ws-id="${cat.id}">
          <div>
            <div class="ws-card-head"><h3><span class="ws-item-ic" data-icon="drone"></span><button class="ws-preview" data-ws-preview="${cat.id}" data-ws-kind="drones">${cat.name}</button></h3><span>${lv ? `Lv.${lv}/3` : '待购置'}</span></div>
            ${renderPips(lv, 3)}
            ${batBar}
            <p class="ws-item-desc" ${isSel ? '' : 'hidden'}>${next ? `<b>${next.title}</b> · ${next.desc}` : '已满阶自动巡航'}</p>
          </div>
          ${actionBtn}
        </article>`;
      }).join('')}</div>`;
    } else if (tab === 'estate') {
      const garden = gardenStatus(data);
      const isBuiltEntry = entry => entry.category === 'garden' ? gardenLevel(data, entry.id) > 0 : Boolean(es[entry.id]);
      const builtFacilityCount = FACILITY_ITEMS.filter(isBuiltEntry).length;
      const builtBeautyCount = BEAUTY_ITEMS.filter(isBuiltEntry).length;
      const subTabsHtml = `<div class="ws-subtabs" role="tablist" aria-label="院景分类">
        <button class="ws-subtab ${estateSubTab === 'facility' ? 'active' : ''}" data-estate-sub="facility" role="tab" aria-selected="${estateSubTab === 'facility'}">设施类 (${builtFacilityCount}/${FACILITY_ITEMS.length})</button>
        <button class="ws-subtab ${estateSubTab === 'beauty' ? 'active' : ''}" data-estate-sub="beauty" role="tab" aria-selected="${estateSubTab === 'beauty'}">美化类 (${builtBeautyCount}/${BEAUTY_ITEMS.length})</button>
      </div>`;
      const renderCard = entry => {
        if (entry.category === 'garden') {
          const item = GARDEN_CATALOG[entry.id];
          const lv = gardenLevel(data, item.id);
          const next = item.levels[lv];
          const isSel = selectedWsItem.category === 'garden' && selectedWsItem.id === item.id;
          const canBuy = next && data.grain >= next.grain && (data.coins || 0) >= next.coins;
          const lack = next && !canBuy ? shortNeed(next.grain, next.coins || 0) : '';
          const buyBtn = !next
            ? `<button class="ws-btn" disabled>已满阶</button>`
            : readOnly
              ? `<button class="ws-btn is-secondary" data-ws-guide="contract-board">回岁时书案营造 →</button>`
              : `<button class="ws-btn" data-buy-garden="${item.id}" ${canBuy ? '' : 'disabled'}>${canBuy ? `${lv ? '升阶' : '营造'} · ${next.grain}粮+${next.coins}通宝` : `${next.grain}粮+${next.coins}通宝（${lack}）`}</button>`;
          return `<article class="ws-card garden-card ${isSel ? 'selected' : ''}" data-ws-cat="garden" data-ws-id="${item.id}">
            <div>
              <button class="garden-preview" data-preview-garden="${item.id}" aria-label="旋览${item.name}" aria-pressed="${isSel}"><span class="garden-title-row"><span class="ws-item-ic" data-icon="${GARDEN_ICONS[item.id] || 'barn'}"></span><span>${item.name}</span></span><small>${lv}/3 · ${item.tag}</small></button>
              <div class="garden-levels" aria-label="当前第 ${lv} 阶">${item.levels.map((tier, i) => `<span class="${i < lv ? 'built' : i === lv ? 'next' : ''}" title="${tier.title}">${['一', '二', '三'][i]}</span>`).join('')}<small>${lv ? item.levels[lv - 1].title : '待营造'}</small></div>
              <p class="ws-item-desc" ${isSel ? '' : 'hidden'}>${next ? `<b>${next.title}</b> · ${next.description}` : '已臻三阶成景'}</p>
            </div>
            <div class="garden-actions">${buyBtn}<button class="setting-toggle garden-visit" data-visit-garden="${item.id}" aria-label="${lv ? '观赏' : '查看'}${item.name}">${lv ? '观景' : '位置'}</button></div>
          </article>`;
        }
        const item = ESTATE_CATALOG[entry.id];
        const built = Boolean(es[item.id]);
        const isSel = selectedWsItem.category === 'estate' && selectedWsItem.id === item.id;
        const canBuy = !built && data.grain >= item.grain && (data.coins || 0) >= item.coins;
        const lack = !built && !canBuy ? shortNeed(item.grain, item.coins || 0) : '';
        const buyBtn = built
          ? `<button class="ws-btn" disabled>已落成</button>`
          : readOnly
            ? `<button class="ws-btn is-secondary" data-ws-guide="contract-board">回岁时书案营建 →</button>`
            : `<button class="ws-btn" data-buy-estate="${item.id}" ${canBuy ? '' : 'disabled'}>${canBuy ? `营建 · ${item.grain}粮 + ${item.coins}通宝` : `${item.grain}粮+${item.coins}通宝（${lack}）`}</button>`;
        return `<article class="ws-card ${isSel ? 'selected' : ''}" data-ws-cat="estate" data-ws-id="${item.id}">
          <div>
            <div class="ws-card-head"><h3><span class="ws-item-ic" data-icon="${GARDEN_ICONS[item.id] || 'barn'}"></span><button class="ws-preview" data-ws-preview="${item.id}" data-ws-kind="estate" aria-pressed="${isSel}">${item.name}</button></h3><span>${built ? '已落成' : item.tag}</span></div>
            <p class="ws-item-desc" ${isSel ? '' : 'hidden'}>${item.desc}</p>
          </div>
          ${buyBtn}
        </article>`;
      };
      const activeEntries = estateSubTab === 'beauty' ? BEAUTY_ITEMS : FACILITY_ITEMS;
      const cardsHtml = `<div class="ws-grid garden-grid">${activeEntries.map(renderCard).join('')}</div>`;
      bodyHtml = `<section class="garden-summary" aria-label="院景营造进度">
        <div><span class="garden-kicker">院景营造 · 设施 ${builtFacilityCount}/${FACILITY_ITEMS.length} · 美化 ${builtBeautyCount}/${BEAUTY_ITEMS.length}</span><h3>${garden.title}</h3></div>
        <div class="garden-score"><strong>${garden.score}<small>/${garden.maxScore}</small></strong><span>雅度</span></div>
        <progress class="garden-meter" value="${garden.score}" max="${garden.maxScore}" aria-label="院景雅度 ${garden.score} / ${garden.maxScore}"></progress>
      </section>
      ${subTabsHtml}
      ${cardsHtml}`;
    } else {
      const c = ensureActiveContract(data), cDef = contractDef(c.id);
      const cProg = Math.min(c.goal, contractProgress(data, c));
      const cPct = c.goal > 0 ? Math.min(100, Math.round(cProg / c.goal * 100)) : 0;
      const curCargo = cargoTotal(cargo), maxCargo = Math.max(1, cargoCapacity(data, mode));
      const packPct = Math.min(100, Math.round(curCargo / maxCargo * 100));
      const waterPct = Math.max(0, Math.min(100, Math.floor(data.water)));
      let ripeWheat = 0, ripeRice = 0, growingCnt = 0, emptyCnt = 0, dropCnt = 0;
      for (const cell of cells) {
        if (cell.state === 'ripe') { if (cell.kind === 'rice') ripeRice++; else ripeWheat++; }
        else if (cell.state === 'growing') growingCnt++;
        else emptyCnt++;
        if (cell.dropGrain > 0) dropCnt += cell.dropGrain;
      }
      const totalCells = Math.max(1, ripeWheat + ripeRice + growingCnt + emptyCnt);
      const plotTile = (cls, icName, name, sub, count) => `<div class="yulin-cell ${cls}"><span class="yulin-ic" data-icon="${icName}"></span><small>${name}</small><b>${count}</b><span>${sub}</span><i class="yulin-fill" style="width:${Math.round(count / totalCells * 100)}%"></i></div>`;
      const fieldOverviewHtml = cells.length ? `<section class="field-overview-card" aria-label="四野鱼鳞田簿">
        <div class="field-overview-head"><strong>四野鱼鳞田簿</strong><span>共 ${totalCells} 亩田${dropCnt > 0 ? ` · 露地落穗 ${dropCnt}` : ''}</span></div>
        <div class="yulin-grid">
          ${plotTile('is-wheat', 'wheat', '金穗待刈', '熟麦', ripeWheat)}
          ${plotTile('is-rice', 'sprout', '精稻成实', '熟稻', ripeRice)}
          ${plotTile('is-grow', 'seed', '青秧拔节', '生长期', growingCnt)}
          ${plotTile('is-empty', 'soil', '沃土待播', '空田', emptyCnt)}
        </div>
      </section>` : '';
      const exchangeBtn = readOnly
        ? `<button class="setting-toggle" data-ws-guide="contract-board">回岁时书案粮兑通宝 ↗</button>`
        : `<button class="setting-toggle" id="ws-exchange-coins" ${data.grain >= 20 ? '' : 'disabled'}>20粮 → ${20 * pricePerGrain}通宝</button>`;
      bodyHtml = `
        <figure class="modal-banner is-workshop" aria-hidden="true"><figcaption><strong>云禾司农田簿</strong><span>仓廪水车 · 四野耕作</span></figcaption></figure>
        <div class="ws-stocks">
          <div class="ws-stat"><div class="ws-stat-top"><span data-icon="wheat"></span><small>仓粮</small></div><b>${data.grain}</b></div>
          <div class="ws-stat is-coin"><div class="ws-stat-top"><span data-icon="coin"></span><small>通宝</small></div><b>${data.coins || 0}</b></div>
          <div class="ws-stat"><div class="ws-stat-top"><span data-icon="basket"></span><small>随身</small></div><b>${curCargo}/${maxCargo}</b><div class="ws-mini-bar"><i style="width:${packPct}%"></i></div></div>
          <div class="ws-stat"><div class="ws-stat-top"><span data-icon="seed"></span><small>良种</small></div><b>${data.seeds}</b></div>
          <div class="ws-stat"><div class="ws-stat-top"><span data-icon="soil"></span><small>甘露肥</small></div><b>${data.compost}</b></div>
          <div class="ws-stat"><div class="ws-stat-top"><span data-icon="water"></span><small>水壶</small></div><b>${waterPct}%</b><div class="ws-mini-bar is-water"><i style="width:${waterPct}%"></i></div></div>
        </div>
        ${fieldOverviewHtml}
        <div class="ws-rank-card">
          <div class="ws-rank-top">
            <span class="ws-rank-seal">Lv.${rank.level} ${rank.title}</span>
            <small>交割价 1粮 = ${pricePerGrain}通宝</small>
          </div>
          <div class="ws-contract-row">
            <strong>货单 #${c.seq} · ${cDef.title}</strong>
            <span>${cProg} / ${c.goal}</span>
          </div>
          <div class="meter"><i style="width:${cPct}%"></i></div>
        </div>
        <div class="ws-actions">
          <span class="ws-group-label">大院引路与粮行</span>
          ${exchangeBtn}
          <button class="setting-toggle" id="ws-go-depot">引路去交割仓 ↗</button>
          <button class="setting-toggle" data-ws-guide="sun-court">引路去晒场 ↗</button>
          <button class="setting-toggle" data-ws-guide="tea-craft">引路去茶寮 ↗</button>
          <button class="setting-toggle" data-ws-guide="solar-caravan">引路去商队 ↗</button>
          <span class="ws-group-label">视角与系统</span>
          <button class="setting-toggle" id="ws-view-third" ${mode === 'third' ? 'disabled' : ''}>越肩第三人称</button>
          <button class="setting-toggle" id="ws-view-walk" ${mode === 'walk' ? 'disabled' : ''}>第一人称</button>
          <button class="setting-toggle" id="ws-view-orbit" ${mode === 'orbit' ? 'disabled' : ''}>远景俯瞰</button>
          <button class="setting-toggle" id="ws-help">按键指南</button>
          <button class="setting-toggle" id="ws-home">返回封面</button>
        </div>`;
    }

    const wsBadge = n => n > 0 ? `<i class="tab-badge">${n}</i>` : '';
    const pInfo = showStage ? previewInfoFor(selectedWsItem.category, selectedWsItem.id) : null;
    const stageMarkup = showStage ? `
      <aside class="ws-stage-col">
        <div class="ws-stage" id="ws-stage-host"></div>
        <div class="ws-stage-meta">
          <strong id="ws-stage-title">${pInfo.title}</strong>
          <small id="ws-stage-compare">${pInfo.compare}</small>
          <div id="ws-tool-heritage">${toolHeritageMarkup(selectedWsItem.id)}</div>
        </div>
      </aside>` : '';

    const headerKicker = scope === 'equipment' ? '云禾大院 · 百工农具改装台'
      : scope === 'drones' ? '云禾大院 · 司农飞鸢观星台'
      : scope === 'contracts' ? '云禾大院 · 楠木岁时书案'
      : scope === 'courtyard' ? '云禾司农工坊 · 大院整备'
      : '随身司农田簿 · 仅作总览与引路';
    const headerTitle = scope === 'equipment' ? '百工农具改装台'
      : scope === 'drones' ? '司农飞鸢观星台'
      : scope === 'contracts' ? '楠木岁时书案'
      : scope === 'courtyard' ? '司农工坊'
      : '司农田簿';

    let tabsMarkup = '';
    if (scope === 'courtyard' || scope === 'ledger') {
      tabsMarkup = `<div class="ws-tabs">
        <button class="ws-tab ${tab === 'equipment' ? 'active' : ''}" data-ws-tab="equipment"><span class="tab-ic" data-icon="sickle"></span>农具改装${wsBadge(readyEqCount)}</button>
        <button class="ws-tab ${tab === 'drones' ? 'active' : ''}" data-ws-tab="drones"><span class="tab-ic" data-icon="drone"></span>司农飞鸢${wsBadge(readyDroneCount)}</button>
        <button class="ws-tab ${tab === 'estate' ? 'active' : ''}" data-ws-tab="estate"><span class="tab-ic" data-icon="barn"></span>院景营造${wsBadge(readyEstateCount)}</button>
        <button class="ws-tab ${tab === 'overview' ? 'active' : ''}" data-ws-tab="overview"><span class="tab-ic" data-icon="basket"></span>仓廪田簿</button>
      </div>`;
    } else if (scope === 'contracts') {
      tabsMarkup = `<div class="ws-tabs">
        <button class="ws-tab ${tab === 'estate' ? 'active' : ''}" data-ws-tab="estate"><span class="tab-ic" data-icon="barn"></span>院景营造${wsBadge(readyEstateCount)}</button>
        <button class="ws-tab ${tab === 'overview' ? 'active' : ''}" data-ws-tab="overview"><span class="tab-ic" data-icon="basket"></span>仓廪田簿</button>
      </div>`;
    }

    openModal('workshop', `
      <div class="section-label"><span>${headerKicker}</span><span>仓粮 ${data.grain} · 通宝 ${data.coins || 0}</span></div>
      <h2 id="modal-title">${headerTitle}</h2>
      ${ledgerNoticeHtml}
      ${wsGuideHtml}
      ${tabsMarkup}
      <div class="ws-layout ${showStage ? 'with-stage' : ''}">
        ${stageMarkup}
        <div class="ws-list-col">${bodyHtml}</div>
      </div>`);

    function updateShowcase(cat, id) {
      selectedWsItem = { category: cat, id };
      const info = previewInfoFor(cat, id);
      if ($('ws-stage-title')) $('ws-stage-title').textContent = info.title;
      if ($('ws-stage-compare')) $('ws-stage-compare').textContent = info.compare;
      if ($('ws-tool-heritage')) $('ws-tool-heritage').innerHTML = toolHeritageMarkup(id);
      $('modal-body').querySelectorAll('[data-ws-cat]').forEach(el => {
        const selected = el.dataset.wsCat === cat && el.dataset.wsId === id;
        el.classList.toggle('selected', selected);
        const description = el.querySelector('.ws-item-desc');
        if (description) description.hidden = !selected;
        el.querySelector('[data-ws-preview]')?.setAttribute('aria-pressed', String(selected));
      });
      $('modal-body').querySelectorAll('[data-preview-garden]').forEach(el => {
        el.setAttribute('aria-pressed', String(cat === 'garden' && el.dataset.previewGarden === id));
      });
      workshopShowcase.show({
        category: cat,
        id,
        currentLevel: info.currentLevel,
        nextLevel: info.nextLevel,
        templates: { ...(getAssetScene()?.templates || {}), tractor: getTractor() },
      });
    }

    if (showStage) {
      workshopShowcase.mount($('ws-stage-host'));
      updateShowcase(selectedWsItem.category, selectedWsItem.id);
      $('modal-body').querySelectorAll('[data-ws-cat]').forEach(card => {
        card.addEventListener('click', e => {
          if (e.target.closest('button')) return;
          updateShowcase(card.dataset.wsCat, card.dataset.wsId);
        });
      });
    }

    const reopen = nextTab => openWorkshop(nextTab, { scope });
    $('modal-body').querySelectorAll('[data-ws-tab]').forEach(b => b.onclick = () => reopen(b.dataset.wsTab));
    $('modal-body').querySelectorAll('[data-ws-guide]').forEach(b => b.onclick = () => {
      closeModal();
      guideToStation?.(b.dataset.wsGuide);
    });
    $('modal-body').querySelectorAll('[data-estate-sub]').forEach(b => b.onclick = () => {
      estateSubTab = b.dataset.estateSub;
      selectedWsItem = estateSubTab === 'beauty' ? { ...BEAUTY_ITEMS[0] } : { ...FACILITY_ITEMS[0] };
      reopen('estate');
    });
    $('modal-body').querySelectorAll('[data-ws-preview]').forEach(b => b.onclick = () => updateShowcase(b.dataset.wsKind, b.dataset.wsPreview));
    $('modal-body').querySelectorAll('[data-preview-garden]').forEach(b => b.onclick = () => updateShowcase('garden', b.dataset.previewGarden));
    $('modal-body').querySelectorAll('[data-buy-garden]').forEach(b => b.onclick = () => {
      const id = b.dataset.buyGarden;
      const res = buyGardenUpgrade(data, id);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      selectedWsItem = { category: 'garden', id };
      audio.play('card');
      toast(`院景${res.level === 1 ? '落成' : '进阶'}：【${res.tier.title}】 · 雅度 ${res.status.score}/${res.status.maxScore}`, 'leaf', 4200);
      updateHUD(); markDirty(); saveGame(true);
      const scrollTop = $('modal-body').scrollTop;
      reopen('estate');
      $('modal-body').scrollTop = scrollTop;
      const nextButton = $('modal-body').querySelector(`[data-buy-garden="${id}"]`);
      (nextButton?.disabled ? $('modal-body').querySelector(`[data-visit-garden="${id}"]`) : nextButton)?.focus({ preventScroll: true });
    });
    $('modal-body').querySelectorAll('[data-visit-garden]').forEach(b => b.onclick = () => {
      const item = GARDEN_CATALOG[b.dataset.visitGarden];
      selectedWsItem = { category: 'garden', id: item.id };
      closeModal();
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
    });
    $('modal-body').querySelectorAll('[data-dp-target]').forEach(b => b.onclick = () => {
      data.dronePolicy.target = b.dataset.dpTarget;
      markDirty(); saveGame(true);
      reopen('drones');
    });
    $('modal-body').querySelectorAll('[data-dp-pace]').forEach(b => b.onclick = () => {
      data.dronePolicy.pace = b.dataset.dpPace;
      markDirty(); saveGame(true);
      reopen('drones');
    });
    $('modal-body').querySelectorAll('[data-buy-eq]').forEach(b => b.onclick = () => {
      const id = b.dataset.buyEq;
      selectedWsItem = { category: 'equipment', id };
      const res = buyEquipment(data, id);
      if (res.ok) {
        refreshHandEquipment();
        audio.play('card');
        toast(`农具进阶：【${res.tier.title}】已换装！`, 'wheat', 3800);
        updateHUD(); markDirty(); saveGame(true); reopen('equipment');
      }
    });
    $('modal-body').querySelectorAll('[data-buy-drone]').forEach(b => b.onclick = () => {
      const id = b.dataset.buyDrone;
      selectedWsItem = { category: 'drones', id };
      const res = buyOrUpgradeDrone(data, id);
      if (res.ok) {
        audio.play('card');
        toast(`司农飞鸢已升空巡航：【${res.tier.title}】`, 'sprout', 4200);
        checkProgress();
        markDirty(); saveGame(true);
        reopen('drones');
      }
    });
    $('modal-body').querySelectorAll('[data-buy-estate]').forEach(b => b.onclick = () => {
      const id = b.dataset.buyEstate;
      selectedWsItem = { category: 'estate', id };
      const res = buyEstate(data, id);
      if (res.ok) {
        audio.play('card');
        toast(`院景落成：【${res.item.name}】已屹立云禾大院！`, 'barn', 4500);
        checkProgress();
        markDirty(); saveGame(true);
        reopen('estate');
      }
    });
    if ($('ws-buy-gather')) $('ws-buy-gather').onclick = () => {
      if (data.upgrades.includes('grandGather')) {
        closeModal();
        triggerGrandGather();
        return;
      }
      const res = buyGrandGather(data);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('card');
      toast('秘技习得：【万穗归仓】已解锁，按 F 或点底栏即可一键收尽全田落穗！', 'wheat', 4500);
      updateHUD(); markDirty(); saveGame(true); reopen('equipment');
    };
    if ($('ws-exchange-coins')) $('ws-exchange-coins').onclick = () => {
      const res = exchangeGrainForCoins(data, 20);
      if (!res.ok) { toast(res.reason, 'leaf'); return; }
      audio.play('coin');
      toast(`粮行兑换 · 20 仓粮换得通宝 +${res.coins}`, 'wheat', 3600);
      updateHUD(); markDirty(); saveGame(true); reopen('overview');
    };
    if ($('ws-go-depot')) $('ws-go-depot').onclick = () => { closeModal(); guideWhere('granary', null, '千石交割仓'); };
    if ($('ws-view-third')) $('ws-view-third').onclick = () => { closeModal(); setView('third', false); };
    if ($('ws-view-walk')) $('ws-view-walk').onclick = () => { closeModal(); setView('walk', false); };
    if ($('ws-view-orbit')) $('ws-view-orbit').onclick = () => { closeModal(); setView('orbit', false); };
    if ($('ws-help')) $('ws-help').onclick = openHelp;
    if ($('ws-home')) $('ws-home').onclick = returnHome;
  }

  return {
    openWorkshop,
    setSelectedItem(item) {
      selectedWsItem = item;
    },
  };
}
