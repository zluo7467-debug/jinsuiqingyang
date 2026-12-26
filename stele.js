import { SKILLS, skillStatus, SOLAR_STAGES, currentSolarStage, FENGWU_ENTRIES, FENGWU_STAMPS, forecastForDay, sampleWeatherAt, dayPeriodLabel } from './progression.js';
import { CULTURE_SOURCES } from './culture.js';
import { phenologyMedallion } from './icons.js';
import { FARM_TIMING_SPEC } from './farm-timing.js';

const RUSH_PCT = FARM_TIMING_SPEC.rushBonusPercent;
const RAIN_RICE_PCT = Math.round((FARM_TIMING_SPEC.rainRiceGrowthMultiplier - 1) * 100);

const escapeHTML = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export const SHICHEN_PERIODS = [
  { id: 'dawn', branch: '卯时', poetic: '晓露', period: '晨光', icon: 'sunset', from: 355, to: 420 },
  { id: 'morning', branch: '巳时', poetic: '晴耕', period: '上午', icon: 'sun', from: 0, to: 55 },
  { id: 'noon', branch: '午时', poetic: '南风', period: '正午', icon: 'sun', from: 55, to: 105 },
  { id: 'afternoon', branch: '未时', poetic: '晒麦', period: '下午', icon: 'sun', from: 105, to: 148 },
  { id: 'dusk', branch: '酉时', poetic: '暮归', period: '日暮', icon: 'sunset', from: 148, to: 198 },
  { id: 'night', branch: '亥时', poetic: '蛙声', period: '星夜', icon: 'moon', from: 198, to: 355 },
];

export function shichenForPhase(phase) {
  const period = dayPeriodLabel(phase);
  return SHICHEN_PERIODS.find(p => p.period === period) || SHICHEN_PERIODS[1];
}

/** 活态农时黄历：结合实时天象、田亩熟度与落穗推演当下「宜 / 忌」与引路目标 */
export function computeAlmanac(data, cells = [], weather = 'sun') {
  const sample = sampleWeatherAt(data?.time || 0, data?.rainUntil || 0);
  const shichen = shichenForPhase(sample.phase);
  let ripeWheat = 0, emptyRice = 0, drops = 0;
  for (const c of cells) {
    if (c.state === 'ripe' && c.kind === 'wheat') ripeWheat++;
    if (c.state === 'empty' && c.kind === 'rice') emptyRice++;
    if (c.dropGrain > 0) drops += c.dropGrain;
  }
  const w = weather || sample.weather;
  if (w === 'rain') {
    return {
      yi: emptyRice > 0 ? `水田插青（长势+${RAIN_RICE_PCT}%）` : '开闸润禾 · 梅林煮酒',
      yiShort: emptyRice > 0 ? '水田插青' : '开闸煮酒',
      ji: '雨中割麦 · 农车入泥',
      jiShort: '割麦入泥',
      guide: emptyRice > 0 ? { where: 'emptyRice', tool: 'seed', title: '趁雨插青' } : { where: 'sluice', tool: null, title: '溪边分水闸' },
      tone: 'rain',
      shichen,
    };
  }
  if (sample.preRain) {
    return {
      yi: drops > 0 ? '收穗归仓 · 龙口夺粮' : `抢割熟麦（通宝+${RUSH_PCT}%）`,
      yiShort: drops > 0 ? '收穗归仓' : '抢麦夺粮',
      ji: '麦穗露地 · 晒场摊谷',
      jiShort: '露穗摊晒',
      guide: drops > 0 ? { where: 'granary', tool: null, title: '抢收归仓' } : { where: 'ripe', tool: 'harvest', title: '雨前抢麦' },
      tone: 'pre',
      shichen,
    };
  }
  if (shichen.id === 'night') {
    return {
      yi: '望稼亭候晓 · 茶寮会友',
      yiShort: '亭憩会友',
      ji: '露重久作 · 贪夜忘歇',
      jiShort: '露重劳顿',
      guide: { where: 'rest', tool: null, title: '望稼亭' },
      tone: 'night',
      shichen,
    };
  }
  if (ripeWheat > 0) {
    return {
      yi: '开镰刈麦 · 晒场摊新谷',
      yiShort: '开镰晒谷',
      ji: '熟麦久荒 · 误过晴日',
      jiShort: '熟穗久荒',
      guide: { where: 'ripe', tool: 'harvest', title: '南风金麦海' },
      tone: 'sun',
      shichen,
    };
  }
  return {
    yi: emptyRice > 0 ? '水田分秧 · 甘露润苗' : '播青种夏 · 工坊整备',
    yiShort: emptyRice > 0 ? '水田分秧' : '播青整备',
    ji: '旱地失润 · 荒废农时',
    jiShort: '旱土失润',
    guide: emptyRice > 0 ? { where: 'emptyRice', tool: 'seed', title: '溪边水田' } : { where: 'empty', tool: 'seed', title: '播青种夏' },
    tone: 'sun',
    shichen,
  };
}

export function diurnalScrollMarkup(time, renderIcon) {
  const day = Math.floor((time || 0) / 420);
  const phase = ((time || 0) % 420 + 420) % 420;
  const fc = forecastForDay(day);
  const curPeriod = dayPeriodLabel(phase);
  const slots = SHICHEN_PERIODS.map(p => {
    const isNow = p.period === curPeriod;
    const isRain = fc.hasRain && fc.start < p.to && fc.end > p.from;
    const isPre = fc.hasRain && !isRain && (fc.start - 20) < p.to && fc.start > p.from;
    const icName = isRain ? 'rain' : isPre ? 'cloud' : p.icon;
    const icHtml = typeof renderIcon === 'function' ? renderIcon(icName) : `<span data-icon="${icName}"></span>`;
    return `<div class="diurnal-slot ${isNow ? 'is-now' : ''} ${isRain ? 'is-rain' : isPre ? 'is-pre' : ''}">
      <span class="diurnal-branch">${p.branch}</span>
      <span class="diurnal-ic">${icHtml}</span>
      <strong>${p.poetic}</strong>
      <small>${isRain ? '时雨' : isPre ? '将雨' : isNow ? '此刻' : '晴好'}</small>
    </div>`;
  }).join('');
  const rainShichen = fc.hasRain ? shichenForPhase(fc.start) : null;
  const cue = fc.hasRain
    ? `${rainShichen.branch}（${rainShichen.poetic}）前后有雨 · 雨前抢麦 +${RUSH_PCT}% · 雨中插秧 +${RAIN_RICE_PCT}%`
    : fc.cloudy ? '轻云蔽日 · 全日无雨宜开镰晒麦' : '天朗气清 · 全日无雨宜收麦晒谷';
  return `<div class="diurnal-box">
    <div class="diurnal-head"><strong>第 ${day + 1} 日 · 十二时辰晴雨卷</strong><span>${cue}</span></div>
    <div class="diurnal-grid">${slots}</div>
  </div>`;
}

function solarWheelSVG(stageIdx) {
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 6 === 0;
    const isMangzhong = i === 4; // 立春0..小满3..芒种4..夏至5
    const r1 = isMajor ? 28 : 30.5;
    const r2 = 36;
    const x1 = (42 + Math.cos(a) * r1).toFixed(1), y1 = (42 + Math.sin(a) * r1).toFixed(1);
    const x2 = (42 + Math.cos(a) * r2).toFixed(1), y2 = (42 + Math.sin(a) * r2).toFixed(1);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${isMangzhong ? 'sw-active' : isMajor ? 'sw-major' : 'sw-tick'}"/>`;
  }).join('');
  const pentadAngle = -90 + (3.4 + stageIdx * 0.35) * 15;
  return `<svg class="solar-wheel-svg" viewBox="0 0 84 84" aria-hidden="true">
    <circle cx="42" cy="42" r="36" class="sw-ring"/>
    <circle cx="42" cy="42" r="24" class="sw-ring-in"/>
    ${ticks}
    <g transform="rotate(${pentadAngle.toFixed(1)} 42 42)"><line x1="42" y1="42" x2="42" y2="10" class="sw-needle"/><circle cx="42" cy="10" r="2.2" class="sw-dot"/></g>
    <text x="42" y="45" text-anchor="middle" class="sw-center">芒种</text>
  </svg>`;
}

export function solarKnowledgeMarkup(index, currentIndex = index) {
  const selectedIndex = Math.max(0, Math.min(SOLAR_STAGES.length - 1, Number(index) || 0));
  const stage = SOLAR_STAGES[selectedIndex];
  const knowledge = stage.knowledge;
  const sources = knowledge.sources.map(id => CULTURE_SOURCES[id]).filter(Boolean);
  const growthPct = Math.round(((stage.growthMul || 1) - 1) * 100);
  const rainPct = Math.round((stage.rainChance || 0.4) * 100);
  return `<article class="phenology-card" style="--wash:${stage.tint}">
    <header class="phenology-heading">
      ${phenologyMedallion(stage.id)}
      <div class="phenology-title-col">
        <small>${selectedIndex === currentIndex ? '此刻候应' : '翻阅候应'}</small>
        <h3>${escapeHTML(knowledge.title)}</h3>
      </div>
      <div class="phenology-effects">
        <span>田禾长势 ${growthPct > 0 ? `+${growthPct}%` : '平缓'}</span>
        <span>时雨气韵 ${rainPct}%</span>
      </div>
    </header>
    <dl class="phenology-lines">
      <div><dt>${stage.id.startsWith('mangzhong-') ? '候应' : '田景'}</dt><dd>${escapeHTML(knowledge.phenomenon)}</dd></div>
      <div><dt>${escapeHTML(knowledge.sayingLabel)}</dt><dd>“${escapeHTML(knowledge.saying)}”</dd></div>
      <div><dt>农法</dt><dd>${escapeHTML(knowledge.farming)}</dd></div>
      ${knowledge.timeView ? `<div class="phenology-timeview"><dt>时观</dt><dd>${escapeHTML(knowledge.timeView)}</dd></div>` : ''}
    </dl>
    <details class="phenology-sources"><summary>翻阅典籍出处</summary>
      <p class="phenology-note">${escapeHTML(knowledge.note)}</p>
      <nav aria-label="农时出处">${sources.map(source => `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.label)} ↗</a>`).join('')}</nav>
    </details>
  </article>`;
}

/** Line-bound seasonal folio: living almanac, 24-solar-term wheel, current phenology, and collections. */
export function carvedTree(data, icon, extra = {}) {
  const { index: stageIdx, stage } = currentSolarStage(data);
  const stamps = new Set(data.stamps || []);
  const collectedCount = FENGWU_STAMPS.filter(stamp => stamps.has(stamp.id)).length;
  const learnedCount = SKILLS.filter(skill => skillStatus(data, skill.id) === 'learned').length;
  const availableCount = SKILLS.filter(skill => skillStatus(data, skill.id) === 'available').length;
  const learnedPct = Math.round(learnedCount / Math.max(1, SKILLS.length) * 100);
  const stampPct = Math.round(collectedCount / Math.max(1, FENGWU_STAMPS.length) * 100);
  const almanac = computeAlmanac(data, extra.cells || [], extra.weather);

  const stageHtml = SOLAR_STAGES.map((s, i) => {
    const cls = i < stageIdx ? 'past' : i === stageIdx ? 'current selected' : 'future';
    return `<button type="button" class="solar-step ${cls}" style="--wash:${s.tint}" data-solar-stage="${i}" aria-pressed="${i === stageIdx}" aria-controls="solar-knowledge"${i === stageIdx ? ' aria-current="step"' : ''}>
      <span class="solar-dot" aria-hidden="true"></span>
      <strong>${escapeHTML(s.title)}</strong>
    </button>`;
  }).join('');

  const cardsHtml = SKILLS.map(skill => {
    const st = skillStatus(data, skill.id);
    const fw = FENGWU_ENTRIES[skill.id] || { scene: skill.title, method: skill.title, note: skill.description, wash: '#a8c29e', stamp: '风物' };
    const badge = skill.cost
      ? (st === 'learned' ? '已购习 ✓' : st === 'available' ? '可购习' : '资财未足')
      : (st === 'learned' ? `${fw.stamp} ✓` : st === 'available' ? '可盖印' : st === 'prerequisite' ? '待承前' : '待偶遇');
    return `<button type="button" data-skill="${skill.id}" aria-pressed="false"
      aria-label="${escapeHTML(fw.scene)} · ${escapeHTML(fw.method)}" class="fengwu-card is-${st}" style="--wash:${fw.wash}">
      <div class="fengwu-top">
        <span class="fengwu-glyph">${icon(skill.icon)}</span>
        <span class="fengwu-seal">${badge}</span>
      </div>
      <strong>${escapeHTML(fw.scene)}</strong>
      <small>身法 · ${escapeHTML(fw.method)}</small>
    </button>`;
  }).join('');

  const stampHtml = FENGWU_STAMPS.map(st => {
    const got = stamps.has(st.id);
    const source = CULTURE_SOURCES[st.sourceId];
    const lore = st.lore ? `<details class="stamp-lore"><summary>读农俗</summary><p>${escapeHTML(st.lore)}</p>${source ? `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.label)} ↗</a>` : ''}</details>` : '';
    return `<div class="encounter-pill ${got ? 'collected' : ''}" style="--wash:${st.wash}" data-stamp="${st.id}">
      <span class="seal-chop">${got ? escapeHTML(st.stamp) : '未印'}</span>
      <div><b>${escapeHTML(st.title)}</b><small>${got ? '已入岁时帖' : escapeHTML(st.hint)}</small>${lore}</div>
    </div>`;
  }).join('');

  return `<div class="fengwu-book" data-current-solar="${stageIdx}">
    <div class="book-binding" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="book-pages">
      <figure class="modal-banner is-solar" aria-hidden="true"><figcaption><strong>芒种双抢</strong><span>左刈金穗 · 右插青秧</span></figcaption></figure>
      <div class="solar-scroll-box">
        <div class="solar-hero">
          ${solarWheelSVG(stageIdx)}
          <div class="solar-hero-body">
            <div class="solar-now">
              <small>二十四节气 · 第九卷</small>
              <strong>${escapeHTML(stage.title)}</strong>
              <span>${escapeHTML(stage.sub)}</span>
            </div>
            <div class="folio-almanac">
              <div class="folio-alm-line"><i class="alm-tag is-yi">宜</i><span>${escapeHTML(almanac.yi)}</span></div>
              <div class="folio-alm-line"><i class="alm-tag is-ji">忌</i><span>${escapeHTML(almanac.ji)}</span></div>
            </div>
          </div>
        </div>
        <div class="solar-track" aria-label="选择农时章节">${stageHtml}</div>
        ${diurnalScrollMarkup(data.time, icon)}
        <div class="timing-chronicle" aria-label="顺时农时刻度">
          <div><small>历经岁日</small><b>第 ${Math.floor((data.time || 0) / 420) + 1} 日</b></div>
          <div><small>龙口夺粮</small><b>${data.farmTiming?.rushDelivered || 0} 束</b></div>
          <div><small>趁雨插青</small><b>${data.farmTiming?.rainTransplanted || 0} 格</b></div>
          <div><small>晴日晒香</small><b>${data.farmTiming?.sunDriedBatches || 0} 批</b></div>
        </div>
      </div>
      <div id="solar-knowledge" aria-live="polite" aria-atomic="true">${solarKnowledgeMarkup(stageIdx, stageIdx)}</div>
      <details class="fengwu-details" id="book-skills">
        <summary><span class="summary-title">顺时身法</span><span class="summary-progress">${availableCount ? `<em class="summary-ready">${availableCount} 可领悟</em>` : ''}<i class="folio-meter"><b style="width:${learnedPct}%"></b></i><b>${learnedCount}/${SKILLS.length}</b></span></summary>
        <div class="fengwu-grid">${cardsHtml}</div>
        <div id="skill-detail" class="skill-detail"></div>
      </details>
      <details class="fengwu-details" id="book-stamps">
        <summary><span class="summary-title">风物印记</span><span class="summary-progress"><i class="folio-meter is-seal"><b style="width:${stampPct}%"></b></i><b>${collectedCount}/${FENGWU_STAMPS.length}</b></span></summary>
        <div class="encounter-grid">${stampHtml}</div>
      </details>
    </div>
  </div>`;
}

/** Bind only the folio's local controls, preserving the modal's scroll and focus. */
export function bindFengwuBook(root) {
  const book = root?.querySelector('.fengwu-book');
  if (!book) return;
  const buttons = Array.from(book.querySelectorAll('[data-solar-stage]'));
  const knowledge = book.querySelector('#solar-knowledge');
  const currentIndex = Number(book.dataset.currentSolar) || 0;
  function select(index) {
    const i = Math.max(0, Math.min(buttons.length - 1, index));
    buttons.forEach((button, j) => {
      button.classList.toggle('selected', i === j);
      button.setAttribute('aria-pressed', String(i === j));
    });
    if (knowledge) knowledge.innerHTML = solarKnowledgeMarkup(i, currentIndex);
  }
  buttons.forEach((button, index) => {
    button.onclick = () => select(index);
    button.onkeydown = event => {
      let target = index;
      if (event.key === 'ArrowRight') target = (index + 1) % buttons.length;
      else if (event.key === 'ArrowLeft') target = (index + buttons.length - 1) % buttons.length;
      else if (event.key === 'Home') target = 0;
      else if (event.key === 'End') target = buttons.length - 1;
      else return;
      event.preventDefault(); event.stopPropagation();
      select(target); buttons[target].focus();
    };
  });
}
