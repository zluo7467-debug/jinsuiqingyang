import { UPGRADE_CARDS } from './cards.js';
import { SOLAR_KNOWLEDGE } from './culture.js';

export const SKILLS = [
  {id:'longSickle',branch:'收获',condition:'割下 3 格熟作物', ready:s=>s.harvested>=3},
  {id:'quickSickle',branch:'收获',parent:'longSickle',condition:'割下 24 格熟作物',ready:s=>s.harvested>=24, title:'快手镰',icon:'sickle',description:'手持收割耗时缩短 28%，适合沿麦行连续扫割。'},
  {id:'windRake',branch:'收获',parent:'longSickle',condition:'归拢 24 份物资',ready:s=>s.collected>=24, title:'聚风集束',icon:'wind',description:'扩大自动磁吸聚穗范围并加快吸入速度。'},
  {id:'seedPouch',branch:'青苗',condition:'新种 3 格庄稼',ready:s=>s.sown>=3},
  {id:'paddyLine',branch:'青苗',parent:'seedPouch',condition:'亲手插下 9 格水稻',ready:s=>s.transplanted>=9,title:'双行插秧',icon:'sprout',description:'扩大播栽与甘露范围，并缩短插秧耗时。'},
  {id:'rainBell',branch:'青苗',parent:'seedPouch',condition:'照料 8 格亲手种的新苗',ready:s=>s.watered>=8, title:'听雨观候', icon:'rain', description:'在拨晷匣「观候」里多看出明日云雨与雨势深浅。时辰只可拨晷而过，不再有唤雨之术。'},
  {id:'wovenBasket',branch:'归仓',condition:'归仓 9 份谷物',ready:s=>s.delivered>=9},
  {id:'steadyAxle',branch:'归仓',parent:'wovenBasket',condition:'驾驶农车完成 12 格劳作',ready:s=>s.driven>=12},
  {id:'fieldBoots',branch:'归仓',parent:'wovenBasket',condition:'在漫步视角行走 60 米',ready:s=>s.walked>=60,title:'轻脚草鞋',icon:'walk',description:'普通步行和快走速度提高 22%，不影响农车。'},
  {id:'grandGather',branch:'归仓',cost:{grain:180,coins:260},condition:'消耗 180 仓粮 + 260 通宝购习',ready:()=>true,title:'万穗归仓',icon:'basket',description:'按 F 或点底栏「一键收穗」，瞬息将全田散落的已割麦穗与稻束尽数收回背篓与粮仓。'},
].map(skill=>({...UPGRADE_CARDS.find(c=>c.id===skill.id),...skill}));

export const MILESTONES = [
  {title:'第一把麦',desc:'收割 3 格',test:d=>d.stats.harvested>=3},
  {title:'禾束归仓',desc:'送回 9 份谷物',test:d=>d.stats.delivered>=9},
  {title:'水中起青',desc:'在溪边秧田插 3 格',test:d=>d.stats.brookPlanted>=3},
  {title:'芒种初作',desc:'完成 18 格劳作',test:d=>d.stats.work>=18},
  {title:'麦芒成垄',desc:'完成 40 格劳作',test:d=>d.stats.work>=40},
  {title:'阡陌有路',desc:'完成 75 格劳作',test:d=>d.stats.work>=75},
  {title:'又是一熟',desc:'收获 8 格亲手种下的作物',test:d=>d.stats.regrown>=8},
  {title:'草木还田',desc:'制作 6 份草木肥',test:d=>d.stats.composted>=6},
  {title:'农车得心',desc:'驾驶农车完成 12 格劳作',test:d=>d.stats.driven>=12},
];
export const unlockedMilestones=d=>MILESTONES.filter(m=>m.test(d)).length;
export const freeUpgradesCount=d=>(d.upgrades||[]).filter(id=>!SKILLS.find(k=>k.id===id)?.cost).length;
export const skillPoints=d=>Math.max(0,unlockedMilestones(d)+(d.legacySkillCount||0)-freeUpgradesCount(d));
export function skillStatus(data, id){
  const skill=SKILLS.find(k=>k.id===id);
  if(!skill)return 'unknown';
  if(data.upgrades.includes(id))return 'learned';
  if(skill.cost){
    return ((data.grain||0)>=skill.cost.grain && (data.coins||0)>=skill.cost.coins)?'available':'no-points';
  }
  if(skill.parent&&!data.upgrades.includes(skill.parent))return 'prerequisite';
  if(!skill.ready(data.stats))return 'achievement';
  return skillPoints(data)>0?'available':'no-points';
}
export function spendSkill(data,id){
  if(skillStatus(data,id)!=='available')return false;
  const skill=SKILLS.find(k=>k.id===id);
  if(skill?.cost){
    data.grain-=skill.cost.grain;
    data.coins=(data.coins||0)-skill.cost.coins;
  }
  data.upgrades.push(id);return true;
}

// 五段节气自然演替（小满尾 -> 芒种三候 -> 夏至前）
export const SOLAR_STAGES = [
  { id: 'xiaoman-tail', title: '小满尾 · 麦气初黄', sub: '南风微熏，垄上青黄初接', tint: '#e8df9e', sunHex: '#fff0c4', horizonHex: '#e8dfc8', rainChance: .38, growthMul: 1.0 },
  { id: 'mangzhong-1', title: '芒种 · 螳螂生', sub: '幼螳出卵，南风催人开初镰', tint: '#d9b45b', sunHex: '#ffe9b2', horizonHex: '#e6dcc6', rainChance: .44, growthMul: 1.03 },
  { id: 'mangzhong-2', title: '芒种 · 鵙始鸣', sub: '伯劳鸣枝，梅熟时雨催插青', tint: '#79a888', sunHex: '#ffe4a8', horizonHex: '#dce3e2', rainChance: .48, growthMul: 1.07 },
  { id: 'mangzhong-3', title: '芒种 · 反舌无声', sub: '林禽静歇，万亩新秧正拔节', tint: '#5f9478', sunHex: '#ffdfa0', horizonHex: '#dde4e0', rainChance: .42, growthMul: 1.10 },
  { id: 'xiazhi-eve', title: '夏至前 · 晒谷安居', sub: '高槐初蝉，蛙鼓流萤满丰年', tint: '#d89a48', sunHex: '#ffda94', horizonHex: '#e6e3d4', rainChance: .36, growthMul: 1.14 },
].map(stage => ({ ...stage, knowledge: SOLAR_KNOWLEDGE[stage.id] }));

export function currentSolarStage(data) {
  const day = Math.floor((data?.time || 0) / 420);
  const pentad = data?.pentadStage || 0;
  const idx = Math.min(SOLAR_STAGES.length - 1, Math.max(pentad, Math.min(4, Math.floor((day + pentad) / 1))));
  return { index: idx, stage: SOLAR_STAGES[idx] };
}

const weatherHash = n => {
  let x = ((n + 11) * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return x >>> 0;
};

const rawRainRoll = day => {
  if (day <= 0) return true;
  if (day === 1) return false;
  return (weatherHash(day * 4999 + 37) % 1000) < 420;
};

export function forecastForDay(day) {
  const target = Math.max(0, Math.floor(Number(day) || 0));
  const startDay = Math.max(0, target - 8);
  let dryStreak = startDay === 0 ? 0 : 1;
  let prevRain = false;
  let hasRain = false;
  for (let i = startDay; i <= target; i++) {
    if (i === 0) {
      hasRain = true;
    } else if (i === 1) {
      hasRain = false;
    } else {
      hasRain = rawRainRoll(i);
      if (!hasRain && dryStreak >= 2) hasRain = true;
      else if (hasRain && prevRain && (weatherHash(i * 131 + 7) % 100) < 75) hasRain = false;
    }
    dryStreak = hasRain ? 0 : dryStreak + 1;
    prevRain = hasRain;
  }
  const h = weatherHash(target * 7919 + 53);
  if (!hasRain) {
    const cloudy = (h % 100) < 38;
    const cloudPeak = 88 + (h % 72);
    return { day: target, hasRain: false, cloudy, start: -1, end: -1, cloudPeak };
  }
  const start = target === 0 ? 118 : 76 + (h % 68);
  const duration = target === 0 ? 40 : 38 + ((h >>> 8) % 14);
  return { day: target, hasRain: true, cloudy: true, start, end: start + duration, cloudPeak: start + duration * .5 };
}

const smooth01 = (a, b, x) => {
  if (a === b) return x >= b ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function sampleWeatherAt(time, rainUntil = 0) {
  const t = Math.max(0, Number(time) || 0);
  const until = Math.max(0, Number(rainUntil) || 0);
  const day = Math.floor(t / 420);
  const phase = t - day * 420;
  const fc = forecastForDay(day);

  let natCloud = .16 + .06 * Math.sin(t * .028);
  let natRain = 0;
  let preRain = false;
  let postRain = false;

  if (fc.hasRain) {
    const leadStart = fc.start - 24;
    const clearEnd = fc.end + 22;
    if (phase >= leadStart && phase <= clearEnd) {
      const build = smooth01(leadStart, fc.start + 3, phase);
      const clear = 1 - smooth01(fc.end - 3, clearEnd, phase);
      natCloud = Math.max(natCloud, .18 + .82 * Math.min(build, clear));
    }
    const rainIn = smooth01(fc.start - 2, fc.start + 10, phase);
    const rainOut = 1 - smooth01(fc.end - 9, fc.end + 4, phase);
    if (phase > fc.start - 2 && phase < fc.end + 4) {
      const gust = .92 + .08 * Math.sin(t * .45);
      natRain = Math.min(rainIn, rainOut) * gust;
    }
    preRain = phase >= fc.start - 18 && phase < fc.start && natRain < .15;
    postRain = phase >= fc.end && phase < fc.end + 18 && natRain < .2;
  } else if (fc.cloudy) {
    const dist = Math.abs(phase - fc.cloudPeak);
    if (dist < 54) {
      const w = 1 - smooth01(12, 54, dist);
      natCloud = Math.max(natCloud, .22 + .34 * w);
    }
  }

  let bellRain = 0;
  let bellCloud = 0;
  if (until > 0 && t < until + 6) {
    const rem = until - t;
    const bellOut = smooth01(-6, 5, rem);
    bellRain = rem > 0 ? Math.min(1, bellOut) : bellOut * .55;
    bellCloud = smooth01(-6, 2, rem) * .92;
  }

  const rainIntensity = Math.max(0, Math.min(1, Math.max(natRain, bellRain)));
  const cloudiness = Math.max(0, Math.min(1, Math.max(natCloud, bellCloud, rainIntensity * .95)));
  const weather = (t < until || rainIntensity >= .34) ? 'rain' : 'sun';
  const stageTag = weather === 'rain'
    ? (rainIntensity < .52 ? '微雨初落' : '细雨润禾')
    : preRain ? '云聚将雨'
    : postRain ? '雨霁初晴'
    : cloudiness > .42 ? '轻云蔽日' : '';

  return { day, phase, forecast: fc, weather, rainIntensity, cloudiness, preRain, postRain, stageTag };
}

export function dayPeriodLabel(phase) {
  const p = ((Number(phase) || 0) % 420 + 420) % 420;
  if (p < 55) return '上午';
  if (p < 105) return '正午';
  if (p < 148) return '下午';
  if (p < 198) return '日暮';
  if (p < 355) return '星夜';
  return '晨光';
}

// 9 帧《岁时风物帖》顺时身法风物笺（一一映射 SKILLS，偶遇即自动盖印）
export const FENGWU_ENTRIES = {
  longSickle: { scene: '麦浪初镰', method: '顺垄展镰', note: '割下初熟金麦，顺风挥镰如挽弓', wash: '#e7c46b', stamp: '初镰' },
  quickSickle: { scene: '十里麦风', method: '疾腕连刈', note: '手随风势走，十步之内麦穗倾', wash: '#dfa54b', stamp: '连刈' },
  windRake: { scene: '穗落满篓', method: '巧手惜穗', note: '粒粒皆珍重，风过留香不漏芒', wash: '#c9a66b', stamp: '惜穗' },
  seedPouch: { scene: '播青种夏', method: '分垄匀播', note: '左手扶种钵，右手点破夏初土', wash: '#87b875', stamp: '匀播' },
  paddyLine: { scene: '水田分秧', method: '凌波分秧', note: '泥水映晴空，一行青秧一线绿', wash: '#5ea88a', stamp: '分秧' },
  rainBell: { scene: '梅天听雨', method: '听云观候', note: '风声带潮意，看云色便知雨脚迟早', wash: '#6ca7b8', stamp: '观候' },
  wovenBasket: { scene: '满篓冒尖', method: '紧篾纳穗', note: '背上竹篓沉，归仓脚步反而轻快', wash: '#b58d53', stamp: '纳穗' },
  steadyAxle: { scene: '阡陌长歌', method: '稳毂巡田', note: '铁轮压过软泥，把重担留给车斗', wash: '#948266', stamp: '稳毂' },
  fieldBoots: { scene: '南风踏陌', method: '顺风快步', note: '草鞋踏过露水埂，风也追着人走', wash: '#789e7d', stamp: '快步' },
  grandGather: { scene: '万穗归仓', method: '一键收穗', note: '一声呼哨千束起，满田金穗尽归仓（180粮+260通宝）', wash: '#e2b24a', stamp: '归仓' },
};

// 田间偶遇与农俗实践的风物印记
export const FENGWU_STAMPS = [
  { id: 'pentadMantis', title: '一候 · 螳螂生', hint: '开镰入仓、溪田插青后，幼螳登穗', wash: '#9dbb6a', stamp: '螳螂', lore: '芒种一候螳螂生：卵鞘感阴气而生，幼螳登麦穗，标志仲夏农事进入收种交接。', sourceId: 'farming' },
  { id: 'pentadShrike', title: '二候 · 鵙始鸣', hint: '龙口夺麦、趁雨插青后，伯劳鸣枝', wash: '#c98a4b', stamp: '伯劳', lore: '芒种二候鵙始鸣：伯劳感阴而鸣，梅熟时雨随之而来，正是停镰转插青的时节。', sourceId: 'farming' },
  { id: 'pentadMockingbird', title: '三候 · 反舌无声', hint: '雨霁晒谷、新禾成熟后，林禽静歇', wash: '#6f9a8d', stamp: '反舌', lore: '芒种三候反舌无声：反舌鸟感微阴而无声，林禽静歇，夜间流萤，新秧正拔节。', sourceId: 'farming' },
  { id: 'rushHarvest', title: '龙口夺粮', hint: '云聚将雨时新割熟麦，并在本次雨前归仓，累计 10 束', wash: '#c89b43', stamp: '夺粮', lore: '麦熟怕连阴雨，农人把抢收称作“龙口夺粮”。本卷把抢割与雨前归仓连成一次顺时农事。', sourceId: 'farming' },
  { id: 'anmiao', title: '安苗祈丰', hint: '亲手插下 9 格水稻，并在丰穗晒场完成 1 批晴晒香谷', wash: '#6d9f7d', stamp: '安苗', lore: '皖南安苗寄托稻作丰收的愿望：人们把新麦面做成五谷、瓜果等形状作供品。本卷以插秧与晒谷成就记下这份祈丰心意。', sourceId: 'anmiao' },
  { id: 'egretStartle', title: '惊起水田白鹭', hint: '走近溪畔荷塘，看白鹭振翅掠水', wash: '#99c4cc', stamp: '白鹭' },
  { id: 'firstCicada', title: '初闻树梢夏蝉', hint: '待风转晴暖，听高枝第一声蝉鸣', wash: '#88aa6e', stamp: '初蝉' },
  { id: 'plumBrew', title: '梅林煮酒微醺', hint: '在青梅茶席小饮，看蒸汽入树影', wash: '#9eb86b', stamp: '煮梅' },
  { id: 'rainPlanting', title: '雨中抢插青秧', hint: '趁细雨落田时亲手在水田插下青秧', wash: '#669fb2', stamp: '冒雨' },
  { id: 'sunDryFragrance', title: '晒谷生香', hint: '在丰穗晒场趁晴摊晒新谷，收起第一批晴晒香谷', wash: '#e4be6e', stamp: '晒香' },
  { id: 'plumGiftHost', title: '煮梅待客', hint: '在梅竹茶寮制出煮梅酿酒礼盒并赠予访客或老陈', wash: '#88b384', stamp: '待客' },
  { id: 'teaGathering', title: '茶寮雅集', hint: '备齐芒种岁礼全席，在梅竹茶寮举办雅集或交付岁贡大单', wash: '#c98862', stamp: '雅集' },
  { id: 'visitorBond', title: '知交满庭', hint: '以风物手作款待访客，与任意一位访客结为知交（Lv.3）', wash: '#9d7cb8', stamp: '知交' },
  { id: 'specialOrderStreak', title: '商队连捷', hint: '单日交付 3 笔风物特单，赢得江南商队连单嘉奖', wash: '#d6a45b', stamp: '连捷' },
  { id: 'caravanPatron', title: '商队雅客', hint: '在江南节气商队完成任意一笔高价收购或稀有货品兑换', wash: '#d99352', stamp: '商队' },
];
export const STAMP_IDS = FENGWU_STAMPS.map(s => s.id);
