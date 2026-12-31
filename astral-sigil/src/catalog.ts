export const skills = [
  [
    "星界庇护",
    "张掌",
    "张掌稍停，展开随手移动的屏障，推开普通敌人并拦截弹幕。持续 2.5 秒，冷却 8 秒。",
    8,
  ],
  [
    "虚空坍缩",
    "握拳",
    "握拳聚拢敌人，松手引爆。蓄满 1.5 秒自动爆炸，冷却 6 秒。",
    6,
  ],
] as const;
export const attacks = [
  "人物 · 星弹",
  "掌心与指节",
  "指尖",
  "星界庇护",
  "虚空坍缩",
  "余痕与雷击",
  "幻影之手",
  "遗物 · 星陨",
  "晶簇 · 冲击",
];
export const monsters = [
  { name: "空壳", hp: 24, speed: 46, r: 13, hit: 9, xp: 2 },
  { name: "幽影", hp: 37, speed: 70, r: 14, hit: 12, xp: 3 },
  { name: "窥视者", hp: 44, speed: 47, r: 16, hit: 8, xp: 4 },
  { name: "壁垒骑士", hp: 128, speed: 29, r: 21, hit: 17, xp: 7 },
  { name: "司祭", hp: 445, speed: 37, r: 24, hit: 15, xp: 20 },
  { name: "观星者", hp: 15800, speed: 46, r: 34, hit: 20, xp: 0 },
  { name: "余烬", hp: 32, speed: 65, r: 14, hit: 14, xp: 3 },
  { name: "双生壳", hp: 75, speed: 41, r: 18, hit: 12, xp: 5 },
];
export const drainHits = 16;
export const upgrades: [string, string, number][] = [
  ["刻刃", "所有攻击伤害 +15%", 6],
  ["疾射", "人物星弹射速 +18%", 6],
  ["逐风", "移动速度 +10%", 4],
  ["血契", "生命上限 +20，恢复 20 点生命", 5],
  ["疗愈", "恢复 40 点生命", 8],
  ["牵引", "拾取半径 +30%", 4],
  ["洞察", "暴击率 +8%", 6],
  ["裂隙", "暴击伤害 +25%", 5],
  ["回转", "技能冷却时间 −10%", 4],
  ["并星", "多发一枚星弹，分射近敌或集火单个目标", 2],
  ["贯穿", "星弹额外穿透一个敌人", 3],
  ["虚空余痕", "挥动时留下灼烧敌人的星轨", 1],
  ["雷霆触碰", "接触敌人时向附近传递闪电，每级多击中一个目标", 3],
  ["霜冻之触", "接触使普通敌人减速 40%，持续 1 秒", 1],
  ["星界庇护", "屏障半径 +15%，持续时间 +0.4 秒。升满可进化", 3],
  ["余震", "屏障消失时在掌心爆发冲击波", 1],
  ["凝神", "坍缩蓄满所需时间减少 20%", 2],
  ["回响", "坍缩后追加一次 50% 伤害的爆炸", 1],
  ["幻影之手", "召唤延迟 0.4 秒的残影，造成 40% 接触伤害", 1],
  ["虚空坍缩", "引力范围 +15%，爆炸伤害 +30%。升满可进化", 3],
  ["动能转化", "挥动带来的额外伤害提高 40%", 3],
  ["巨神之手", "手掌与五指的尺寸增大 15%", 3],
  ["星辰利爪", "指尖伤害提高 40%", 3],
  ["灵魂汲取", "每次击杀有 5% 概率恢复 3 点生命", 3],
  ["镜像圣域", "星界庇护反射拦截的弹幕，自动瞄准附近敌人", 1],
  ["神圣壁垒", "屏障半径再增大 25%，人物在屏障内每秒恢复 4 点生命", 1],
  ["永恒黑洞", "爆炸后留下持续吸引敌人的黑洞，3 秒后再次坍缩", 1],
  ["超新星", "坍缩爆炸半径再增大 45%，爆炸伤害再提高 65%", 1],
  ["重星", "每枚星弹的基础伤害 +6", 3],
  ["星裂", "星弹首次命中时，对周围其他敌人造成 50% 溅射伤害", 2],
  ["贯星炮", "每第三轮齐射伤害翻倍，额外穿透两个敌人", 1],
  ["汲星", `星弹每直接命中 ${drainHits} 次，恢复 2 点生命`, 1],
];
export const relics = [
  {
    name: "魔术师的手套",
    desc: "主动魔法冷却缩短 15%",
    event: "cooldown",
    factor: 0.85,
    min: 2,
  },
  {
    name: "破碎怀表",
    desc: "切换魔法时，其他技能冷却减少 0.6 秒",
    event: "switch",
    factor: 0.6,
    min: 2,
  },
  {
    name: "双生星",
    desc: "施放屏障或坍缩时有 18% 概率追加星爆",
    event: "cast",
    factor: 0.18,
    min: 4,
  },
  {
    name: "贪婪之眼",
    desc: "经验碎片拾取范围扩大 65%",
    event: "collect",
    factor: 1.65,
    min: 2,
  },
  {
    name: "虚空核心",
    desc: "坍缩结束后追加一次爆炸",
    event: "collapse",
    factor: 0.85,
    min: 2,
  },
  {
    name: "最后的晚钟",
    desc: "首次濒死时保留 20 点生命，冻结敌人 4 秒",
    event: "fatal",
    factor: 4,
    min: 4,
  },
  {
    name: "巨人指骨",
    desc: "横扫击退翻倍，手部接触伤害提高 20%",
    event: "sweep",
    factor: 2,
    min: 2,
  },
  {
    name: "星图残页",
    desc: "交替施放两种技能时召来星陨",
    event: "combo",
    factor: 125,
    min: 4,
  },
];
export const pad = (n: number) => String(n).padStart(2, "0");
export const clock = (n: number) =>
  pad(Math.floor(n / 60)) + ":" + pad(Math.floor(n % 60));
export const clamp = (v: number, l = 0, h = 1) => Math.max(l, Math.min(h, v));
export type Point = { x: number; y: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const angle = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
export const tau = 2 * Math.PI;
export const rand = (n: number) => Math.random() * n;
export function arena(p: Point, margin = 0) {
  p.x = clamp(p.x, 78 + margin, 1202 - margin);
  p.y = clamp(p.y, 91 + margin, 623 - margin);
}
export const defaults = {
  shake: true,
  damage: true,
  bones: true,
  hand: true,
  confirm: 100,
  reversed: false,
};
export type Options = typeof defaults;
