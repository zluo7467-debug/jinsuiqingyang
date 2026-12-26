// Pure static catalogs and progression specifications.
import { GARDEN_SITES } from './map.js';

export const TOOL_NAMES = { harvest: '收割', collect: '归拢', seed: '播栽', water: '甘露', fertilize: '施肥' };

export const WATERER_SPECS = [
  { level: 0, title: '竹筒水瓢', cost: 2.0, boost: .06, radius: 1.6, limit: 4 },
  { level: 1, title: '绿釉陶壶', cost: 1.6, boost: .08, radius: 2.0, limit: 5 },
  { level: 2, title: '长流黄铜莲蓬壶', cost: 1.3, boost: .12, radius: 2.4, limit: 6 },
  { level: 3, title: '背负竹压雾化筒', cost: .9, boost: .16, radius: 2.8, limit: 7 },
  { level: 4, title: '流云青瓷甘露瓶', cost: .6, boost: .22, radius: 3.2, limit: 8 },
];

export const watererSpec = data => WATERER_SPECS[Math.min(4, Math.max(0, data?.equipment?.waterer || 0))];
export const waterCostFor = data => watererSpec(data).cost;
export const waterBoostFor = data => watererSpec(data).boost;

export const GRAND_GATHER_SPEC = {
  id: 'grandGather',
  title: '万穗归仓 · 一键收穗',
  tag: '司农秘技',
  grain: 180,
  coins: 260,
  desc: '习得后按 F 或点底栏「一键收穗」，瞬息将全田散落的已割金穗与麦秸尽数收入背篓与千石粮仓（免受阵雨发霉损毁）。',
};

export const EQUIPMENT_CATALOG = {
  sickle: {
    id: 'sickle', name: '收割系 · 刈禾镰', tag: '收割效率',
    initialTitle: '山木小铁镰',
    initialDesc: '短木柄配窄弯黑铁小镰，轻巧初耕，顺势向怀里揽割熟麦。',
    levels: [
      { title: '精锻宽刃大镰', grain: 28, coins: 38, desc: '加长曲木柄与宽幅雪亮大弯刃，收割耗时缩短 28%，单次可扫 4 格。' },
      { title: '江南竹架大钐刀', grain: 68, coins: 96, desc: '长柄双手大镰配竹编揽穗架，成片横扫不漏穗，20% 概率额外落 1 穗。' },
      { title: '司农双月刈禾刀', grain: 135, coins: 210, desc: '朱漆长杆配主副双层新月金钢刃，极速双弧连斩 6 格，45% 概率增产。' },
      { title: '流金凤羽神农镰', grain: 260, coins: 420, desc: '乌木镶玉柄配凤羽纹鎏金大弯刃，挥动带金色麦芒流光尾迹，每格稳定 +1 金穗。' },
    ],
  },
  planter: {
    id: 'planter', name: '播栽系 · 耧斗种篓', tag: '播栽与育苗',
    initialTitle: '粗陶种钵',
    initialDesc: '手捧红褐粗陶敞口钵，沿田垄稳稳播下麦种与青秧。',
    levels: [
      { title: '分格竹编种篓', grain: 30, coins: 42, desc: '播栽半径扩至 1.8m，同时播下 3 格新苗与青秧。' },
      { title: '双行竹节耧斗', grain: 72, coins: 105, desc: '传统双管竹节耧斗点播，播栽提速且单次扩至 5 格。' },
      { title: '水旱两用秧马匣', grain: 145, coins: 225, desc: '2.5m 连片极速插秧播麦，单次最多 6 格并省 25% 底肥。' },
      { title: '青玉灵泉神农耧', grain: 270, coins: 440, desc: '广域灵泉伴播，亲手所播新苗成长速度永久提高 35%。' },
    ],
  },
  waterer: {
    id: 'waterer', name: '甘露系 · 润苗器', tag: '甘露与催熟',
    initialTitle: WATERER_SPECS[0].title,
    initialDesc: `青竹筒身配长木柄水瓢，单次耗水 ${WATERER_SPECS[0].cost}，推进 +${Math.round(WATERER_SPECS[0].boost * 100)}% 生长（受雨前上限约束）。`,
    levels: [
      { title: WATERER_SPECS[1].title, grain: 28, coins: 36, desc: `宋式绿釉执壶，润泽半径 ${WATERER_SPECS[1].radius}m，单次耗水 ${WATERER_SPECS[1].cost} 覆盖 ${WATERER_SPECS[1].limit} 格并推进 +${Math.round(WATERER_SPECS[1].boost * 100)}% 生长。` },
      { title: WATERER_SPECS[2].title, grain: 66, coins: 95, desc: `细密莲蓬水雾，半径 ${WATERER_SPECS[2].radius}m、耗水 ${WATERER_SPECS[2].cost}，覆盖 ${WATERER_SPECS[2].limit} 格并推进 +${Math.round(WATERER_SPECS[2].boost * 100)}% 生长。` },
      { title: WATERER_SPECS[3].title, grain: 135, coins: 210, desc: `竹压高压雾化筒，半径 ${WATERER_SPECS[3].radius}m、单格仅耗水 ${WATERER_SPECS[3].cost}，覆盖 ${WATERER_SPECS[3].limit} 格推进 +${Math.round(WATERER_SPECS[3].boost * 100)}% 生长。` },
      { title: WATERER_SPECS[4].title, grain: 255, coins: 410, desc: `青瓷灵露普降，半径 ${WATERER_SPECS[4].radius}m、每格仅耗水 ${WATERER_SPECS[4].cost}，覆盖 ${WATERER_SPECS[4].limit} 格推进 +${Math.round(WATERER_SPECS[4].boost * 100)}% 生长。` },
    ],
  },
  magnet: {
    id: 'magnet', name: '聚穗竹编背篓', tag: '磁吸与容量',
    initialTitle: '麻绳竹编背篓',
    initialDesc: '双肩麻绳竹编背篓，内衬种袋青秧，拾穗自然飞入篓中。',
    levels: [
      { title: '竹齿聚穗圈', grain: 26, coins: 34, desc: '被动磁吸半径扩至 3.8m，背篓形制加宽，随身容量增至 60 份。' },
      { title: '藤编磁吸背斗', grain: 64, coins: 90, desc: '吸束速度翻倍，双耳藤编扩口背斗，随身容量 90 / 车载容量 240。' },
      { title: '青铜旋风集束器', grain: 130, coins: 195, desc: '5.4m 超广域聚束吸入，青铜聚气箍加持，随身容量 130 / 车载 320。' },
      { title: '乾坤纳禾舱', grain: 245, coins: 390, desc: '6.8m 全场自动磁吸流光，鎏金大背篓容量 180 / 车载 460。' },
    ],
  },
  tractor: {
    id: 'tractor', name: '小满号农车', tag: '载具改装',
    initialTitle: '小满号农车',
    initialDesc: '轻巧田园农机，归仓 9 份谷物即可驾驶穿行田埂（雨天不可下地）。',
    levels: [
      { title: '宽幅割台改装', grain: 48, coins: 72, desc: '农车作业半径提升至 3.2m，行驶速度更稳更快。' },
      { title: '扩充拖挂斗', grain: 98, coins: 155, desc: '农车拖斗额外增加 +120 容量，适合远田长途收运。' },
      { title: '双联自集联合台', grain: 180, coins: 290, desc: '边开边割同时极速磁吸周围 6.8m 麦束，满斗自动留种。' },
      { title: '重型丰年铁牛', grain: 320, coins: 520, desc: '4.4m 巨幅联合收播平台，每格产量额外 +1，疾驰如风。' },
    ],
  },
};

export const DRONE_CATALOG = {
  seeder: {
    id: 'seeder', name: '青苗木鸢 · 播栽飞鸢', role: '自动寻访空麦田与水田，精准落种插秧',
    levels: [
      { title: '制放 · 青苗木鸢', grain: 68, coins: 98, desc: '自北坪观星台起飞，寻访空地播撒麦种与青秧。' },
      { title: '双翼竹绢扩播', grain: 135, coins: 215, desc: '飞行速度 +35%，每次降落连续播栽周边 2 格。' },
      { title: '灵枢伴肥长巡', grain: 240, coins: 395, desc: '一次作业播栽 3 格且自带有机底肥，续航大幅延长。' },
    ],
  },
  nectar: {
    id: 'nectar', name: '青瓷灵雀 · 甘露飞鸢', role: '自动巡航新苗与秧田，雾化浇水施肥催熟',
    levels: [
      { title: '制放 · 青瓷灵雀', grain: 82, coins: 125, desc: '释放翠绿甘露水雾，自动照料干涸新苗并小幅助长。' },
      { title: '细雾青瓷喷壶', grain: 160, coins: 260, desc: '一次悬停润泽 3 格幼苗，并注入肥沃底力。' },
      { title: '灵泉周天润阵', grain: 280, coins: 450, desc: '每次喷洒覆盖 5 格并推进 +8% 生长进度（受雨前上限约束）。' },
    ],
  },
  harvester: {
    id: 'harvester', name: '重翼农鸢 · 采穗飞鸢', role: '高空定株剪穗并空运直入千石粮仓（晴雨皆采熟稻，遇雨避让湿麦）',
    levels: [
      { title: '制放 · 重翼农鸢', grain: 115, coins: 185, desc: '晴天自动采收麦稻、雨天专采水田熟稻不扰湿麦，谷物与通宝直入中央粮仓！' },
      { title: '双钩青铜剪穗', grain: 210, coins: 340, desc: '每次悬停同步采收 2 格并自动留存饱满麦种。' },
      { title: '芒种丰年玄鸢', grain: 360, coins: 580, desc: '高速穿梭田野，单次连收 4 格且全额增产 +1 金穗。' },
    ],
  },
};

export const ESTATE_CATALOG = {
  aqueduct: {
    id: 'aqueduct', name: '活水灵渠石桥', tag: '水利设施', grain: 185, coins: 240,
    desc: '东渠架起青石拱桥与活水暗渠润泽全谷，作物保湿耐旱且成长速度 +20%。',
  },
};

export const GARDEN_CATALOG = {
  moonGate: {
    id: 'moonGate', name: '竹影月门', tag: '园门景致',
    position: { x: GARDEN_SITES.moonGate.x, z: GARDEN_SITES.moonGate.z },
    viewPosition: GARDEN_SITES.moonGate.viewPosition,
    description: '【迎客园门】在南坪路口立起木构院门，通透无遮挡；三阶落成清雅门阙，附带漫步移速 +18% 轻身加成。',
    levels: [
      { title: '素木园门', grain: 28, coins: 38, description: '在开阔南坪立起通透木构园门与青石踏步，指引归田之路。' },
      { title: '飞檐门楼', grain: 64, coins: 88, description: '园门进阶为宽檐木构门楼，门侧添置素陶盆景与点缀花草。' },
      { title: '清风门阙', grain: 145, coins: 205, description: '门阙清雅落成，并兼享漫步与快走移速 +18%。' },
    ],
  },
  lotusPond: {
    id: 'lotusPond', name: '荷汀照水', tag: '水岸景致',
    position: { x: GARDEN_SITES.lotusPond.x, z: GARDEN_SITES.lotusPond.z },
    viewPosition: GARDEN_SITES.lotusPond.viewPosition,
    description: '【水岸美化】荷塘架设中式九曲桥，同步美化整条东侧活水长渠，逐阶添设青石驳岸、十里青荷芦苇与浮水河灯。',
    levels: [
      { title: '青荷点水', grain: 26, coins: 38, description: '在池塘与整条活水长渠两岸铺设青石驳岸，水面点入浮水青荷。' },
      { title: '九曲菡萏', grain: 66, coins: 92, description: '荷塘架起中式九曲桥，整条长渠盛开粉白菡萏与摇曳芦苇。' },
      { title: '荷汀晚灯', grain: 150, coins: 210, description: '曲桥荷塘与长渠全程漂起暖光浮水莲灯，夜色中灯影随波摇曳。' },
    ],
  },
  harvestCourt: {
    id: 'harvestCourt', name: '丰穗晒场', tag: '加工设施',
    position: { x: GARDEN_SITES.harvestCourt.x, z: GARDEN_SITES.harvestCourt.z },
    viewPosition: GARDEN_SITES.harvestCourt.viewPosition,
    description: '【开阔晒场】坐落于东南向阳空坪，搭建晒谷亭棚与竹席麦垛，解锁日晒轻加工；三阶附带谷物交割单价 +1 通宝！',
    levels: [
      { title: '晒谷竹席', grain: 22, coins: 30, description: '在向阳空坪铺开晒谷竹席与粮筐（解锁晴晒香谷提香）。' },
      { title: '丰年晒棚', grain: 54, coins: 74, description: '晒场落成木构晒谷亭棚并增设层叠麦垛（解锁金麦茶与青梅干）。' },
      { title: '耕读晒院', grain: 120, coins: 165, description: '全谷农事枢纽落成，晾晒效率提升，每次交割谷物单价额外 +1 通宝！' },
    ],
  },
  teaPavilion: {
    id: 'teaPavilion', name: '梅竹茶寮', tag: '制礼设施',
    position: { x: GARDEN_SITES.teaPavilion.x, z: GARDEN_SITES.teaPavilion.z },
    viewPosition: GARDEN_SITES.teaPavilion.viewPosition,
    description: '【茶寮工坊】营建中式六角飞檐茶亭，解锁制礼雅集；三阶附带秸秆 1:1 发酵与青梅增益翻倍至 360 秒！',
    levels: [
      { title: '石案茶席', grain: 32, coins: 46, description: '铺设青石茶台与青瓷茶具（解锁清茗麦香匣与煮梅礼盒）。' },
      { title: '六角梅亭', grain: 76, coins: 104, description: '落成中式六角飞檐茶亭（解锁芒种岁礼全席与茶寮雅集）。' },
      { title: '煮雨雅集', grain: 170, coins: 230, description: '亭台落英缤纷，并兼享秸秆 1:1 发酵与青梅提效延至 360 秒。' },
    ],
  },
};

export const CRAFT_GOODS = {
  fragrantGrain: { id: 'fragrantGrain', name: '晴晒香谷', tag: '晒场一阶', desc: '在丰穗晒场趁晴日摊晒提香的新麦稻谷，香气清润，可直接交付特单或入茶寮深加工。' },
  roastedWheatTea: { id: 'roastedWheatTea', name: '焙炒金麦茶', tag: '晒场二阶 · 可饮', desc: '以新麦配晴晒香谷在晒场慢焙而成的金麦茶，饮之回甘提神（补满水壶并延长青梅提效 90s）。', consumable: true, consumeDesc: '水壶补满至 100% · 青梅提效 +90s' },
  candiedPlum: { id: 'candiedPlum', name: '蜜渍青梅干', tag: '晒场二阶 · 可品', desc: '用新粮麦芽糖与甘露润渍晒成的青梅干，酸甜生津，可品尝聚力（良种 +6 · 甘露肥 +3）或合成全席。', consumable: true, consumeDesc: '立即获良种 +6 · 甘露肥 +3' },
  teaPastry: { id: 'teaPastry', name: '清茗麦香匣', tag: '茶寮一阶 · 可品', desc: '以晴晒香谷配清茶焙制的素雅茶点匣，宜交书院雅集特单、馈赠画师或自品润喉（水壶 +50% · 青梅提效 +60s）。', consumable: true, consumeDesc: '水壶 +50% · 青梅提效 +60s' },
  plumGiftBox: { id: 'plumGiftBox', name: '煮梅酿酒礼盒', tag: '茶寮一阶', desc: '以晴晒香谷与新粮在梅竹茶寮温火慢煮封坛的节令佳酿礼盒，最受州府特单与江湖访客青睐。' },
  seasonalBanquet: { id: 'seasonalBanquet', name: '芒种岁礼全席', tag: '茶寮二阶 · 至礼', desc: '集麦香匣、金麦茶、蜜渍梅干与煮梅佳酿于一匣的芒种至礼，可交州府岁贡大单，或在茶寮举办【茶寮雅集】！' },
};

export const CRAFT_RECIPES = {
  sunDry: {
    id: 'sunDry', name: '晒新谷提香', station: 'drying', gardenId: 'harvestCourt', minGardenLevel: 1,
    requiresSun: true, input: { grain: 8 }, output: { fragrantGrain: 2 },
    durations: [45, 32, 22],
    desc: '晴日将 8 份新仓粮摊晒于竹匾，经风日提香成 2 份【晴晒香谷】（晒场阶数越高，晾晒越快）。',
  },
  roastTea: {
    id: 'roastTea', name: '焙炒金麦茶', station: 'drying', gardenId: 'harvestCourt', minGardenLevel: 2,
    requiresSun: true, input: { grain: 6, fragrantGrain: 1 }, output: { roastedWheatTea: 2 },
    durations: [30, 24, 18],
    desc: '二阶晒场解锁：晴日以 6 份仓粮配 1 份香谷慢焙，产出 2 份【焙炒金麦茶】（可自饮或交付茶舫特单）。',
  },
  dryPlum: {
    id: 'dryPlum', name: '晒制青梅干', station: 'drying', gardenId: 'harvestCourt', minGardenLevel: 2,
    requiresSun: true, input: { grain: 4, compost: 1 }, output: { candiedPlum: 2 },
    durations: [34, 28, 20],
    desc: '二阶晒场解锁：晴日以 4 份仓粮配 1 份甘露肥蜜渍晾晒，产出 2 份【蜜渍青梅干】（可品尝或合制岁礼全席）。',
  },
  teaPastry: {
    id: 'teaPastry', name: '焙制清茗麦香匣', station: 'tea-craft', gardenId: 'teaPavilion', minGardenLevel: 1,
    requiresSun: false, input: { fragrantGrain: 1 }, output: { teaPastry: 1 },
    durations: [0, 0, 0],
    desc: '以 1 份【晴晒香谷】在茶寮焙茶装匣，即时制成 1 份【清茗麦香匣】。',
  },
  plumGiftBox: {
    id: 'plumGiftBox', name: '煮梅酿酒礼盒', station: 'tea-craft', gardenId: 'teaPavilion', minGardenLevel: 1,
    requiresSun: false, input: { fragrantGrain: 2, grain: 6 }, output: { plumGiftBox: 1 },
    durations: [30, 22, 15],
    desc: '以 2 份【晴晒香谷】配 6 份仓粮温火煮梅封坛，制成 1 份【煮梅酿酒礼盒】（茶寮阶数越高，成坛越快）。',
  },
  seasonalBanquet: {
    id: 'seasonalBanquet', name: '合制芒种岁礼全席', station: 'tea-craft', gardenId: 'teaPavilion', minGardenLevel: 2,
    requiresSun: false, input: { teaPastry: 1, roastedWheatTea: 1, candiedPlum: 1, plumGiftBox: 1 }, output: { seasonalBanquet: 1 },
    durations: [48, 36, 26],
    desc: '二阶茶寮解锁：集齐麦香匣、金麦茶、青梅干与煮梅礼盒各 1 份，装匣成 1 份【芒种岁礼全席】！',
  },
};

export const SPECIAL_ORDER_STREAK_GOAL = 3;
export const SPECIAL_ORDER_STREAK_REWARD = { coins: 60, seeds: 10 };

export const SPECIAL_ORDERS = [
  { id: 'teaHouseGrain', who: '江南茶肆', title: '寻香新谷单', need: { fragrantGrain: 2 }, reward: { coins: 48, seeds: 12 }, desc: '茶肆收新晒香谷佐茶，高价收购 2 份晴晒香谷。' },
  { id: 'academyPastry', who: '青溪书院', title: '雅集麦香单', need: { teaPastry: 1 }, reward: { coins: 36, compost: 4 }, desc: '书院芒种雅集订购 1 份清茗麦香匣。' },
  { id: 'ferryTea', who: '渡口茶舫', title: '金麦煎茶单', need: { roastedWheatTea: 2 }, reward: { coins: 68, seeds: 14 }, desc: '江畔茶舫求购 2 份焙炒金麦茶，供行舟茶客消暑。' },
  { id: 'herbShopPlum', who: '杏林药坊', title: '蜜渍梅干单', need: { candiedPlum: 2 }, reward: { coins: 64, compost: 8 }, desc: '药坊采办 2 份蜜渍青梅干入夏方，厚赠通宝与甘露肥。' },
  { id: 'prefecturePlum', who: '州府节礼', title: '煮梅佳酿单', need: { plumGiftBox: 1 }, reward: { coins: 95, seeds: 16, compost: 6 }, desc: '州府采办芒种煮梅佳酿礼盒 1 份，重赏通宝与良种。' },
  { id: 'tributeBanquet', who: '州府岁贡', title: '芒种全席大单', need: { seasonalBanquet: 1 }, reward: { coins: 240, seeds: 28, compost: 12 }, desc: '州府重金采办 1 份芒种岁礼全席作节令岁贡，回报丰厚！' },
];

export const VISITOR_BOND_LEVELS = [
  { level: 0, min: 0, title: '素昧' },
  { level: 1, min: 2, title: '初识' },
  { level: 2, min: 5, title: '熟稔' },
  { level: 3, min: 9, title: '知交' },
];

export const CRAFT_VISITORS = [
  {
    id: 'chen', name: '司农巡检 · 老陈', role: '大院常驻', venue: 'all',
    likes: ['fragrantGrain', 'plumGiftBox'],
    perkDesc: '知交（Lv.3）：每次向老陈赠礼额外加赠良种 +6',
    quoteLiked: '老陈掀盖一闻大喜：「好一阵日晒新谷香！这等手艺，正该多添几袋甘露肥与通宝。」',
    quoteNormal: '老陈笑着收下：「农忙时节还能静心制茶点，真是耕读本色！」',
    rewardLiked: { coins: 42, compost: 4 },
    rewardNormal: { coins: 22, seeds: 8 },
  },
  {
    id: 'swordsman', name: '游方剑客 · 沈青崖', role: '茶寮过客', venue: 'tea-craft',
    likes: ['plumGiftBox', 'candiedPlum'],
    perkDesc: '知交（Lv.3）：心仪赠礼额外延长青梅提效 +60s',
    quoteLiked: '沈青崖举坛畅饮，留下佩剑穗与诗笺：「煮梅听雨入江湖，借君一盏破暑风！」',
    quoteNormal: '沈青崖拱手致谢：「山野茶香清冽，解我半日奔波之乏。」',
    rewardLiked: { coins: 85, plumBuffBonus: 120 },
    rewardNormal: { coins: 30, seeds: 10 },
  },
  {
    id: 'painter', name: '采风画师 · 林溪月', role: '晒场/茶寮过客', venue: 'all',
    likes: ['teaPastry', 'roastedWheatTea'],
    perkDesc: '知交（Lv.3）：每次向林溪月赠礼额外加赠通宝 +18',
    quoteLiked: '林溪月展纸落墨：「金穗晒香配清茗，今日这幅《芒种晒谷图》算是有魂了！」',
    quoteNormal: '林溪月颔首笑道：「多谢款待，赠君几包江南良种作回礼。」',
    rewardLiked: { coins: 46, seeds: 14 },
    rewardNormal: { coins: 24, compost: 3 },
  },
  {
    id: 'merchant', name: '南渡茶商 · 陆羽客', role: '商队掌柜', venue: 'all',
    likes: ['roastedWheatTea', 'teaPastry'],
    perkDesc: '知交（Lv.3）：所有风物特单通宝收益额外 +15%',
    quoteLiked: '陆羽客细品一口赞不绝口：「火候匀净、麦香透骨！往后你的风物特单，我商队按上等市价收！」',
    quoteNormal: '陆羽客拱手含笑：「好茶好粮，这是江南商队的定金与良种。」',
    rewardLiked: { coins: 58, seeds: 8 },
    rewardNormal: { coins: 28, seeds: 6 },
  },
  {
    id: 'herbalist', name: '江南药师 · 顾青筠', role: '茶寮雅客', venue: 'tea-craft',
    likes: ['candiedPlum', 'seasonalBanquet'],
    perkDesc: '知交（Lv.3）：晒场与茶寮定时加工耗时减少 15%',
    quoteLiked: '顾青筠轻嗅梅香微笑道：「生津解暑恰合芒种节候，我教你一招控火收湿之法，晾晒封坛更省时！」',
    quoteNormal: '顾青筠赠你几袋草木肥：「礼轻情意重，愿田间新禾茁壮。」',
    rewardLiked: { coins: 52, compost: 6 },
    rewardNormal: { coins: 26, compost: 3 },
  },
];

export const SOLAR_CARAVANS = {
  sunTea: {
    id: 'sunTea', name: '晴日茶商队', tag: '晴天高价收茶谷',
    desc: '趁晴日沿官道北上的江南茶商队，高价收购新晒香谷与焙炒金麦茶，并带来特选良种与新秧。',
    offers: [
      { id: 'buySunGrain', title: '高价收晴晒香谷', need: { fragrantGrain: 2 }, reward: { coins: 62 }, limit: 2 },
      { id: 'buySunTea', title: '高价收焙炒金麦茶', need: { roastedWheatTea: 1 }, reward: { coins: 46, seeds: 6 }, limit: 2 },
    ],
    deals: [
      { id: 'seedPack', title: '特选江南良种包', costCoins: 25, desc: '立即获得 18 份麦种/青秧', effect: 'seeds', amount: 18, limit: 2 },
      { id: 'seedlingBundle', title: '新秧早稻捆', costCoins: 18, desc: '立即获得 12 份麦种/青秧（时辰不可买，只可拨晷）', effect: 'seeds', amount: 12, limit: 2 },
    ],
  },
  rainHerb: {
    id: 'rainHerb', name: '雨后采药队', tag: '雨天厚收梅干佳酿',
    desc: '逢雨入乡采收青梅与陈酿的江南药商，愿以重金与陈年甘露肥换购蜜渍青梅干与煮梅礼盒。',
    offers: [
      { id: 'buyRainPlum', title: '厚收蜜渍青梅干', need: { candiedPlum: 1 }, reward: { coins: 44, compost: 5 }, limit: 2 },
      { id: 'buyRainGift', title: '重金收煮梅礼盒', need: { plumGiftBox: 1 }, reward: { coins: 118, compost: 8 }, limit: 2 },
    ],
    deals: [
      { id: 'agedCompost', title: '陈年草木甘露肥', costCoins: 28, desc: '立即获得 8 份甘露肥', effect: 'compost', amount: 8, limit: 2 },
      { id: 'plumSoupShare', title: '煮梅分赠', costCoins: 18, desc: '以一瓮梅汤分赠访客：全体访客好感各 +1', effect: 'allAffinity', amount: 1, limit: 2 },
    ],
  },
  mangzhongFair: {
    id: 'mangzhongFair', name: '芒种赶集大商队', tag: '逢三赶集 · 稀有礼帖',
    desc: '每逢三日开市的芒种大集！全天高价收麦香匣与芒种岁礼全席，并限量发售【江南名家礼帖】！',
    offers: [
      { id: 'buyFairPastry', title: '高价收清茗麦香匣', need: { teaPastry: 1 }, reward: { coins: 52, seeds: 8 }, limit: 2 },
      { id: 'buyFairBanquet', title: '盛价收芒种岁礼全席', need: { seasonalBanquet: 1 }, reward: { coins: 288, seeds: 32, compost: 14 }, limit: 1 },
    ],
    deals: [
      { id: 'guestLetter', title: '江南名家礼帖', costCoins: 35, desc: '全体 5 位访客好感各 +1，拉近知交羁绊', effect: 'allAffinity', amount: 1, limit: 1 },
      { id: 'fairSeedling', title: '赶集秧苗捆', costCoins: 15, desc: '立即获得 10 份麦种/青秧', effect: 'seeds', amount: 10, limit: 2 },
    ],
  },
};

export const CARAVAN_DEAL_IDS = Object.values(SOLAR_CARAVANS).flatMap(ev => [...ev.offers.map(o => o.id), ...ev.deals.map(d => d.id)]);

export const RANK_TITLES = [
  { min: 0, title: '初耕农人', price: 1 },
  { min: 3, title: '勤麦行者', price: 1 },
  { min: 7, title: '司农主簿', price: 2 },
  { min: 12, title: '百工匠师', price: 2 },
  { min: 18, title: '御风巡田使', price: 3 },
  { min: 26, title: '芒种大司农', price: 3 },
];

export const RAKE_FITTINGS = [
  { name: '竹齿宽耙', cost: 9, desc: '加宽聚穗范围 · 徒步自动拾取脚边麦束。' },
  { name: '随镰集束器', cost: 30, desc: '手镰挥斩同步吸束，背篓更稳更快。' },
];
