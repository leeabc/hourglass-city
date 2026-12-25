/** Everything with a name: buildings, laws, omens, secrets. Numbers that shape the game live here too. */

export type Kind = "house" | "bell" | "garden" | "lamp" | "anchor" | "mirror" | "stone" | "mill";

export interface KindDef {
  name: string;
  /** One line, shown while the piece is held. */
  rule: string;
  /** Names of its five sizes. */
  sizes: readonly [string, string, string, string, string];
  /** The colour it is known by, in the interface and in its lit windows. */
  tint: string;
}
export const KINDS: Record<Kind, KindDef> = {
  house: { name: "民居", rule: "旁邊每有一種別的建築，光 +50%", sizes: ["沙磚小屋", "連棟屋", "庭院大宅", "千窗樓", "萬家燈火"], tint: "#ff9468" },
  bell: { name: "鐘樓", rule: "掉落的加成是別人的兩倍", sizes: ["掛鈴亭", "鐘樓", "自鳴鐘塔", "齒輪鐘堡", "大時鐘"], tint: "#f2d06b" },
  garden: { name: "花園", rule: "每站穩一天，光 +50%（最多 6 天）；一掉就重長", sizes: ["盆栽", "小庭園", "溫室", "空中花園", "世界樹"], tint: "#8fd672" },
  lamp: { name: "燈塔", rule: "自己不發光，旁邊每棟都多一份它的光", sizes: ["路燈", "燈籠塔", "燈塔", "星象台", "人造太陽"], tint: "#fff0b8" },
  anchor: { name: "錨塔", rule: "釘在你蓋的地方，還抓住左右兩棟", sizes: ["鐵釘屋", "錨塔", "鐵錨堡", "鎖鏈要塞", "定海神針"], tint: "#7fb4d8" },
  mirror: { name: "鏡屋", rule: "合併時，可以當成任何一種建築", sizes: ["鏡亭", "稜鏡屋", "水晶宮", "萬花筒", "無相殿"], tint: "#b9a8ff" },
  stone: { name: "石碑", rule: "每碎一棟，光 +50%（最多 6 棟）", sizes: ["墓碑", "紀念碑", "方尖碑", "英靈殿", "永恆碑"], tint: "#cbbfb4" },
  mill: { name: "風車", rule: "四周每有一個空格，光 +100%", sizes: ["風向雞", "小風車", "大風車", "風帆塔", "風暴之眼"], tint: "#7fe0d0" },
};
export const KIND_IDS = Object.keys(KINDS) as Kind[];
/** What the bag holds on the first morning, and how many of a kind a blueprint adds. */
export const STARTERS: Kind[] = ["house", "bell", "garden"];
export const BAG_COPIES = 3;

export const MAX_LEVEL = 5;
/** Light of one building, by size. Growing always beats spreading. */
export const LIGHT = [0, 1, 5, 22, 95, 400] as const;
/** Each cell fallen adds the building's light once more, but every so many cells one more building at the front is smashed. */
export const SMASH = 3;
/** Fusions brought about by the turning itself shine this much brighter. */
export const NIGHT_FUSION = 3;
/** Gardens and stones stop growing here. */
export const MAX_AGE = 6;
export const SAND = 7;
export const HAND = 3;
export const CRACKS = 3;
/** Light the city must show each night, measured against how bots of different skill really do. */
export const GOALS = [12, 32, 58, 80, 130, 190, 300, 400, 640, 920, 1450, 3200] as const;
/** How splendid a night was: so many times the light asked for. Each has a name, a colour, and a sky of its own. */
export const GLORY = [
  { at: 1, name: "夠亮了", c: "#ffc25a" },
  { at: 2, name: "燦爛", c: "#ff8f6b" },
  { at: 4, name: "輝煌", c: "#c48bff" },
  { at: 8, name: "璀璨", c: "#6fd3ff" },
  { at: 16, name: "神蹟", c: "#fff4d6" },
] as const;
/** How many of these a light has reached, 0..5. */
export const gloryOf = (light: number, goal: number) => GLORY.filter((g) => light >= goal * g.at).length;
export const LAST_DAY = GOALS.length;
export const MAX_RANK = 8;
/** Every step of difficulty multiplies the light asked for. */
export const RANK_STEP = 1.12;

export type StakeId = "sand" | "house" | "crack";
/** Night after which the small golden hourglass first offers a wager, and how many nights pass from one to the next. */
export const WAGER_FROM = 18, WAGER_EVERY = 3;
/** Chance of winning each flip. The ladder is the same for every stake; what waits on its rungs is not. */
export const ODDS = [0.75, 0.66, 0.58, 0.5, 0.42] as const;
/** Buildings that cannot be built on the day after a small wager is lost. */
export const STAKE_SAND = 3;
/** What can be staked, and by how much all light of the run is multiplied on each rung. */
export const STAKES: Record<StakeId, { name: string; cost: string; prize: readonly [number, number, number, number, number] }> = {
  sand: { name: "小賭", cost: `今天少蓋 ${STAKE_SAND} 棟`, prize: [1.3, 1.7, 2.3, 3.2, 5] },
  house: { name: "中賭", cost: "碎掉最亮的一棟", prize: [1.5, 2.2, 3.5, 6, 12] },
  crack: { name: "豪賭", cost: "玻璃多一道裂痕", prize: [2, 3.5, 7, 15, 40] },
};
export const STAKE_IDS = Object.keys(STAKES) as StakeId[];

export type LawId =
  | "soft" | "echo" | "roots" | "gossip" | "pillar" | "shovel" | "cushion" | "chain" | "quad" | "neck" | "reflect" | "twin"
  | "lonely" | "crowd" | "chime" | "still" | "mason" | "wide" | "net" | "mend" | "thrift" | "dusk" | "fair" | "giant" | "swarm" | "far" | "smith";
export interface LawDef {
  name: string;
  text: string;
  /** How many times it can be taken. */
  max: number;
  /** Only offered once this kind is in the bag. */
  needs?: Kind;
}
export const LAWS: Record<LawId, LawDef> = {
  soft: { name: "軟土", text: "多掉 1 格才會碎", max: 2 },
  echo: { name: "回音谷", text: "鐘樓每掉 1 格，再多亮一倍", max: 3, needs: "bell" },
  roots: { name: "深根", text: "花園每天多長 50%", max: 3, needs: "garden" },
  gossip: { name: "街坊", text: "民居每種鄰居再 +50%", max: 3, needs: "house" },
  pillar: { name: "通天柱", text: "塞滿的柱子，整柱光加倍", max: 1 },
  shovel: { name: "多一把沙", text: "每天多蓋 1 棟", max: 3 },
  cushion: { name: "墊背", text: "碎掉的建築，給 4 倍的光", max: 2 },
  chain: { name: "連鎖反應", text: "合併的光再加一倍", max: 3 },
  quad: { name: "四合院", text: "四棟以上合併，直接升兩級", max: 1 },
  neck: { name: "一線天", text: "正中間那柱，光再加一倍", max: 2 },
  reflect: { name: "倒影", text: "上下對稱是同一種，兩棟都加倍", max: 1 },
  twin: { name: "雙生", text: "左右對稱是同一種，兩棟都加倍", max: 1 },
  lonely: { name: "獨棟", text: "旁邊沒有建築的，光變 3 倍", max: 1 },
  crowd: { name: "擠一擠", text: "四周沒有空格的，光加倍", max: 1 },
  chime: { name: "風鈴", text: "每掉 1 格，再多亮 50%", max: 2 },
  still: { name: "穩如泰山", text: "翻轉時沒動的，光 +50%", max: 2 },
  mason: { name: "老師傅", text: "每天第一棟，直接蓋成第 2 級", max: 1 },
  wide: { name: "多看一張", text: "多一張藍圖可以選", max: 1 },
  net: { name: "安全網", text: "每天有 1 棟本來會碎的不會碎", max: 2 },
  mend: { name: "補玻璃", text: "馬上修好一道裂痕（整局最多兩次）", max: 2 },
  thrift: { name: "惜沙", text: "每剩一份沙，今天的光 +15%", max: 2 },
  dusk: { name: "倒懸之夜", text: "城市倒掛的夜裡，光 +60%", max: 2 },
  fair: { name: "博覽會", text: "城裡每有一種建築，光 +8%", max: 2 },
  giant: { name: "巨物", text: "第 4 級以上，光加倍", max: 2 },
  swarm: { name: "蟻居", text: "第 1 級的建築，光變 4 倍", max: 1 },
  far: { name: "長明燈", text: "燈塔連斜角也照得到", max: 1, needs: "lamp" },
  smith: { name: "鐵匠街", text: "被錨塔抓住的，光加倍", max: 1, needs: "anchor" },
};
export const LAW_IDS = Object.keys(LAWS) as LawId[];

export type OmenId = "drought" | "quake" | "fog" | "twice" | "envy" | "hollow";
export const OMENS: Record<OmenId, { name: string; text: string }> = {
  drought: { name: "枯沙", text: "今天少蓋 2 棟" },
  quake: { name: "地鳴", text: "城變脆了，少 1 格就會碎" },
  fog: { name: "濃霧", text: "看不到翻轉後的樣子" },
  twice: { name: "連翻", text: "天黑時連翻兩次" },
  envy: { name: "嫉妒", text: "數量最多的那種建築不發光" },
  hollow: { name: "空心", text: "正中間那柱不發光" },
};
export const OMEN_IDS = Object.keys(OMENS) as OmenId[];
/** Days that bring an omen. The last one always turns twice. */
export const OMEN_EVERY = 4;

export type SecretId =
  | "chain4" | "ring9" | "tree" | "sun" | "world" | "wedge" | "clean" | "early" | "smash8" | "mirror5" | "lone" | "seven" | "twoFaces" | "center" | "nofuse" | "rich";
export const SECRETS: Record<SecretId, { name: string; hint: string; done: string }> = {
  chain4: { name: "骨牌", hint: "一次翻轉，能連鎖幾次？", done: "一次翻轉連鎖合併 4 次" },
  ring9: { name: "長鳴", hint: "鐘掉得越遠越響。", done: "一座鐘掉了 6 格以上還活著" },
  tree: { name: "百年樹", hint: "有些東西只要別動它。", done: "一座花園連續站穩 6 天" },
  sun: { name: "第二個太陽", hint: "燈塔還能多亮？", done: "蓋出第 5 級的燈塔" },
  world: { name: "城中之城", hint: "再大一點。", done: "蓋出第 5 級的建築" },
  wedge: { name: "頂天立地", hint: "正中間那柱很長。", done: "把正中間那柱塞滿" },
  clean: { name: "無傷", hint: "大家都平安。", done: "連續 5 天沒有碎掉任何建築" },
  early: { name: "不等了", hint: "沙還沒流完，也能翻。", done: "剩 4 份以上的沙就翻轉，還是等到天亮" },
  smash8: { name: "大崩塌", hint: "有時候，讓它掉。", done: "一次翻轉碎掉 5 棟" },
  mirror5: { name: "誰是誰", hint: "鏡子對著鏡子。", done: "三棟鏡屋合併在一起" },
  lone: { name: "一個人的城", hint: "空曠也很亮。", done: "只剩 3 棟以下，還是等到天亮" },
  seven: { name: "七彩", hint: "什麼都要有。", done: "城裡同時有 7 種建築" },
  twoFaces: { name: "正反如一", hint: "翻過來也一樣。", done: "翻轉時一棟都沒動，且城裡有 12 棟以上" },
  center: { name: "細腰", hint: "最窄的地方。", done: "在瓶頸蓋出第 4 級的建築" },
  nofuse: { name: "各過各的", hint: "不合併也行。", done: "第 4 天前沒有合併過" },
  rich: { name: "不夜城", hint: "整夜都亮著。", done: "一個晚上的光超過需要的 3 倍" },
};
