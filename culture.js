// Cultural references are kept separate from game balance and rendered on demand.
// Historical phenology describes a traditional calendar, not a universal biological timetable.
export const CULTURE_SOURCES = {
  calendar: { label: '新华网 · 芒种与稼穑', url: 'https://www.news.cn/book/20220606/d3ee5775a918453296b7d74e57581f33/c.html' },
  phenology: { label: '北京市园林绿化局 · 芒种三候', url: 'https://yllhj.beijing.gov.cn/ztxx/lhysh/sh/202308/t20230803_3213881.shtml' },
  poetry: { label: '新华网 · 文物里的芒种', url: 'https://www.news.cn/politics/2023-06/06/c_1129673258.htm' },
  farming: { label: '中国非遗网 · 芒种农事', url: 'https://www.ihchina.cn/solarzx_details/25538.html' },
  anmiao: { label: '中国非遗网 · 安苗习俗', url: 'https://www.ihchina.cn/news_1_details/9960.html' },
  lou: { label: '农业农村部 · 耧车与旱地农业', url: 'https://nmfsj.moa.gov.cn/fswhz/ngwm/201808/t20180821_6156034.htm' },
  machines: { label: '农业农村部门 · 三夏机械化', url: 'https://ny.zibo.gov.cn/art/2025/5/21/art_5879_2917570.html' },
};

export const SOLAR_KNOWLEDGE = {
  'xiaoman-tail': {
    title: '序 · 观候知时',
    phenomenon: '麦色渐黄，先看天色，再认仓路。',
    sayingLabel: '农谚', saying: '小满赶天，芒种赶刻。',
    farming: '认准金黄熟麦，留出雨前归仓的脚程。',
    timeView: '观云知晴雨，量步定归程——时间不是钟面刻度，而是天色与脚程的默契。',
    note: '本卷用小满尾、芒种三候、夏至前串起五段游程；传统的芒种物候只有三候。南北农时各有不同，本卷将收麦与插秧放在同一片田野中体验；旱地复播属于循环玩法，并非现实中的冬麦播期。',
    sources: ['poetry', 'phenology'],
  },
  'mangzhong-1': {
    title: '一候 · 螳螂生',
    phenomenon: '幼螳螂破卵而出，古人以此记候。',
    sayingLabel: '农谚', saying: '麦收九成熟，不收十成落。',
    farming: '云聚将雨时抢割熟麦，尽快送入粮仓。',
    timeView: '一镰收尽冬麦熟成之终，顺应天地由满转收的节律。',
    note: '农谚提醒人们及时收麦，避免过熟落粒或连阴雨带来损失。这里的“九成熟”是传统经验之语；游戏中以麦色金黄、可收割的状态为准。',
    sources: ['phenology', 'calendar', 'farming'],
  },
  'mangzhong-2': {
    title: '二候 · 鵙始鸣',
    phenomenon: '鵙即伯劳；古籍以它起鸣记候。',
    sayingLabel: '诗句 · 陆游', saying: '时雨及芒种，四野皆插秧。',
    farming: '水田备好青秧，趁时雨插下新苗。',
    timeView: '梅天时雨落下，收割暂歇而插秧立起——与天时协作，而非对抗。',
    note: '此句是陆游写下的芒种田园景象。雨水与灌溉为栽插提供条件，稻作仍须因地、因苗管理水分。本卷把雨中水田栽插化为本轮生长加速的顺时奖励，手工与青苗机一视同仁。安苗印记只计亲手插秧。',
    sources: ['poetry', 'phenology', 'farming'],
  },
  'mangzhong-3': {
    title: '三候 · 反舌无声',
    phenomenon: '古籍以反舌鸟鸣渐歇，记录节序变化。',
    sayingLabel: '农谚 · 贵州', saying: '芒种不种，再种无用。',
    farming: '抓紧夏种收尾，趁晴晒谷，再记安苗。',
    timeView: '林禽静歇、新秧拔节，万物的沉静与生长在同一段节序里交替。',
    note: '农谚有地域和作物背景，意在提醒勿误农时，并非所有地方的统一播种期限。“反舌无声”保留传统候应名称，不把它解释成所有鸟类在此时停鸣。',
    sources: ['phenology', 'farming', 'anmiao'],
  },
  'xiazhi-eve': {
    title: '尾 · 晒谷安居',
    phenomenon: '新秧舒展，晴日的晒场渐有谷香。',
    sayingLabel: '农谚', saying: '芒种忙，麦上场。',
    farming: '照料新苗、趁晴晒谷，将收成安顿入院。',
    timeView: '旧穗入仓、新谷上场、青秧立水，终结与新生首尾相接，岁时生生不息。',
    note: '“夏至前”是本卷的收束场景，并非新增的一候。皖南安苗把插秧后的盼望寄于新麦面供品；本卷以插秧与晒谷成就，记下收与种相续的心意。',
    sources: ['farming', 'anmiao'],
  },
};

export const TOOL_HERITAGE = {
  sickle: {
    text: '承传统弯镰揽割之形，把珍惜一穗一粒的心意留在手上。',
    detail: '器形取意传统收获农具；各阶流光与增产效果属于本卷的游戏设计。',
    source: CULTURE_SOURCES.farming,
  },
  planter: {
    text: '化用耧车开沟、播种、覆土相续的巧思，让播栽顺势成行。',
    detail: '古代耧车主要用于旱地条播；本卷将其启发延伸为水旱两用农具，插秧功能属于游戏化演绎。',
    source: CULTURE_SOURCES.lou,
  },
  waterer: {
    text: '取意稻田因苗调水、按时润田，把田间照料收进一瓶甘露。',
    detail: '水田管理须随作物阶段调节水分；“甘露即刻助长”是便于体验的游戏表达。',
    source: CULTURE_SOURCES.farming,
  },
  magnet: {
    text: '竹篾编篓承装新谷，归拢落穗也在延续惜粮的心意。',
    detail: '竹编背篓取意乡间运粮器物；自动吸附与远距收束是游戏能力。',
    source: CULTURE_SOURCES.farming,
  },
  tractor: {
    text: '从手中弯镰到田间农车，器具更新，抢晴惜时的心意相续。',
    detail: '当代“三夏”机械化涵盖耕种、收获与植保；小满号把多项作业合在一辆游戏农车上。',
    source: CULTURE_SOURCES.machines,
  },
  seeder: {
    text: '木骨竹绢扎成司农飞鸢，把不误农时的播栽意趣送上云端。',
    detail: '本卷青苗木鸢的水田插秧功能为游戏化想象，其现代参照为智慧农业与植保无人机巡田，不作为真实无人机用途的说明。',
    source: CULTURE_SOURCES.machines,
  },
  nectar: {
    text: '借青瓷灵雀飞鸢巡田润苗，呼应当代精细植保的田间照料。',
    detail: '现实植保无人机喷洒有严格的时机与作业要求；本卷以宋风飞鸢甘露照料演绎这一现代农机环节。',
    source: CULTURE_SOURCES.machines,
  },
  harvester: {
    text: '重翼农鸢争分夺秒掠过麦浪，把抢收惜时的心意延续到空中。',
    detail: '飞行采收与谷物直入仓库是游戏化想象，现实麦收主要依靠地面收获机械。',
    source: CULTURE_SOURCES.machines,
  },
  aqueduct: {
    text: '引水入田、分水润苗，顺着庄稼的长势安排田间水路。',
    detail: '活水灵渠取意灌溉与排水的田间管理；本卷的全田增益是简化后的玩法。',
    source: CULTURE_SOURCES.farming,
  },
};

const escapeHTML = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export function toolHeritageMarkup(id) {
  const entry = TOOL_HERITAGE[id];
  if (!entry) return '';
  return `<div class="tool-heritage"><small>农器源流</small><p>${escapeHTML(entry.text)}</p><details><summary>读源流与化用</summary><p>${escapeHTML(entry.detail)}</p><a href="${entry.source.url}" target="_blank" rel="noopener noreferrer">${escapeHTML(entry.source.label)} ↗</a></details></div>`;
}
