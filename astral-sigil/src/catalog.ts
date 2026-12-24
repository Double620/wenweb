export const skills = [
  ["星矛", "单指", "持续发射穿透星矛，掌心可选定目标。", 0.35],
  ["连锁雷击", "双指", "比出 V 字，从掌心目标起跳，最多击中五人。", 2.5],
  [
    "斥力领域",
    "张掌",
    "震退近敌。保持张掌，移动掌心反弹敌弹，持续 1.6 秒。",
    5,
  ],
  ["星辰爆裂", "握拳", "握拳后张掌引爆。蓄力满 75% 时掌心追加一次爆炸。", 4],
  [
    "奇点",
    "捏合",
    "拇指与食指捏合，余指伸展。空地停留片刻，聚拢敌人后引爆。按 5 在鼠标处施放。",
    8,
  ],
] as const;
export const attacks = ["星弹", ...skills.map((s) => s[0]), "投掷", "星陨"];
export const monsters = [
  { name: "空壳", hp: 24, speed: 46, r: 13, hit: 9, xp: 2 },
  { name: "幽影", hp: 37, speed: 70, r: 14, hit: 12, xp: 3 },
  { name: "窥视者", hp: 44, speed: 47, r: 16, hit: 8, xp: 4 },
  { name: "壁垒骑士", hp: 128, speed: 29, r: 21, hit: 17, xp: 7 },
  { name: "司祭", hp: 445, speed: 37, r: 24, hit: 15, xp: 20 },
  { name: "观星者", hp: 23900, speed: 46, r: 34, hit: 20, xp: 0 },
];
export const upgrades: [string, string, number][] = [
  ["刻刃", "所有攻击伤害 +15%", 6],
  ["疾射", "基础攻击速度 +12%", 6],
  ["逐风", "移动速度 +10%", 4],
  ["血契", "生命上限 +20，恢复 20 点生命", 5],
  ["疗愈", "恢复 40 点生命", 8],
  ["牵引", "拾取半径 +30%", 4],
  ["洞察", "暴击率 +8%", 6],
  ["裂隙", "暴击伤害 +25%", 5],
  ["回转", "技能冷却时间 −10%", 4],
  ["并星", "星矛弹道 +1", 2],
  ["贯穿", "星矛穿透次数 +2", 3],
  ["分光", "星矛首次命中时分裂为两支短矛", 1],
  ["跃迁", "连锁雷击最多命中目标 +3", 3],
  ["雷缚", "连锁雷击附加 1 秒眩晕", 1],
  ["广域", "斥力领域半径 +25%", 3],
  ["余震", "斥力领域在 0.45 秒后再次冲击", 1],
  ["凝神", "蓄力所需时间 −20%", 3],
  ["回响", "星辰爆裂追加一次 60% 伤害的爆炸", 1],
  ["长夜", "奇点持续时间 +1 秒", 2],
  ["深井", "奇点牵引半径 +30%", 3],
  ["掷星", "投掷碰撞伤害 +50%", 3],
  ["掌中界", "魔法之手抓取半径 +25%", 3],
  ["轮转", "3 秒内交替施法，伤害 +20%，持续 3 秒", 2],
  ["汲取", "击杀时有 5% 概率恢复 3 点生命", 3],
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
    desc: "施法时有 18% 概率追加一次相同魔法",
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
    desc: "奇点结束后追加一次坍缩",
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
    desc: "投掷碰撞半径和击退距离翻倍",
    event: "throw",
    factor: 2,
    min: 2,
  },
  {
    name: "星图残页",
    desc: "连续施放三种不同魔法，召来星陨",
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
