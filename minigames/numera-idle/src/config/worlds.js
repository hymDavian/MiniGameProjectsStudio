/**
 * 世界配置包：文案 / 配色 / 数值曲线 / 机制模式 / 生产者 / 阶段目标。
 * 世界节奏差异只来自成本曲线、门槛、阶段目标与离线效率，不改结算公式。
 * 阈值/成本/产速在配置中以普通 JS 数书写，由数值内核统一转大数。
 */

// 纯数字 · 维度实验室（教学沙盒，无阶段，唯一启用里程碑倍率）
const lab = {
  id: "lab",
  skinId: "lab",
  name: "维度实验室",
  subtitle: "纯数字 · 教学沙盒",
  mode: "plain",
  free: true,
  theme: {
    bg: "radial-gradient(circle at 50% 28%, #132032, #07090f 72%)",
    core: "#7fd4ff",
    accent: "#3aa7ff",
    card: "rgba(20,34,48,.82)",
  },
  clickBase: 1,
  milestoneEvery: 25,      // 每 25 级 ×2（0 = 不启用）
  milestoneMul: 2,
  offlineEff: 0.5,
  offlineCapSec: 6 * 3600,
  prestige: { threshold: 1000, exponent: 0.75, coeff: 1, perPoint: 0.01 },
  producers: [
    { id: "p1", name: "算力节点", baseCost: 15, growth: 1.15, baseRate: 0.1, unlock: 0, icon: "◈" },
    { id: "p2", name: "轨道阵列", baseCost: 100, growth: 1.16, baseRate: 1, unlock: 100, icon: "◎" },
    { id: "p3", name: "量子核心", baseCost: 1100, growth: 1.17, baseRate: 8, unlock: 1000, icon: "⬡" },
    { id: "p4", name: "维度裂隙", baseCost: 12000, growth: 1.18, baseRate: 47, unlock: 12000, icon: "✦" },
  ],
  stages: [
    { name: "数据萌芽", target: 100,    globalMul: 1.1 },
    { name: "轨道成型", target: 10000,  globalMul: 1.2 },
    { name: "量子跃迁", target: 1e6,    globalMul: 1.35 },
    { name: "维度震荡", target: 1e8,    globalMul: 1.5 },
    { name: "超维边界", target: 1e11,   globalMul: 1.75 },
  ],
  upgrades: [
    { id: "u1", kind: "clickMul", target: null, value: 2, cost: 100,   req: { producer: "p1", level: 1 } },
    { id: "u2", kind: "prodMul",  target: "p1",  value: 2, cost: 500,   req: { producer: "p1", level: 10 } },
    { id: "u3", kind: "globalMul", target: null, value: 1.5, cost: 5000, req: { cum: 10000 } },
    { id: "u4", kind: "clickPct", target: null, value: 0.05, cost: 25000, req: { cum: 50000 } },
  ],
};

// 饼干工厂 · 烘焙群岛（经典增量，5 阶段）
const bakery = {
  id: "bakery",
  skinId: "bakery",
  name: "烘焙群岛",
  subtitle: "饼干工厂 · 经典增量",
  mode: "plain",
  free: false,
  priceGems: 500,
  theme: {
    bg: "radial-gradient(circle at 50% 28%, #3a2a1a, #160f0a 72%)",
    core: "#f2b25c",
    accent: "#e8863a",
    card: "rgba(58,38,20,.82)",
  },
  clickBase: 1,
  milestoneEvery: 0,
  milestoneMul: 1,
  offlineEff: 0.4,
  offlineCapSec: 8 * 3600,
  prestige: { threshold: 1500, exponent: 0.75, coeff: 1, perPoint: 0.015 },
  producers: [
    { id: "p1", name: "小烤箱",   baseCost: 15,      growth: 1.15, baseRate: 0.1,  unlock: 0,        icon: "🍪" },
    { id: "p2", name: "面团工位", baseCost: 100,     growth: 1.16, baseRate: 1,    unlock: 100,      icon: "🥖" },
    { id: "p3", name: "甜点师",   baseCost: 1100,    growth: 1.17, baseRate: 8,    unlock: 1000,     icon: "👨‍🍳" },
    { id: "p4", name: "流水线",   baseCost: 12000,  growth: 1.18, baseRate: 47,   unlock: 12000,    icon: "🏭" },
    { id: "p5", name: "烘焙车队",  baseCost: 130000,  growth: 1.19, baseRate: 260,  unlock: 130000,   icon: "🚚" },
    { id: "p6", name: "群岛灯塔",  baseCost: 1.4e6,  growth: 1.20, baseRate: 1400, unlock: 1.4e6,   icon: "🗼" },
  ],
  stages: [
    { name: "新手订单", target: 100,    globalMul: 1.1 },
    { name: "小镇扩建", target: 10000,  globalMul: 1.2 },
    { name: "港口船队", target: 1e6,     globalMul: 1.35 },
    { name: "王国供应", target: 1e8,    globalMul: 1.5 },
    { name: "群岛传奇", target: 1e11,   globalMul: 1.75 },
  ],
  upgrades: [
    { id: "u1", kind: "clickMul", target: null,  value: 2,   cost: 100,   req: { producer: "p1", level: 1 } },
    { id: "u2", kind: "prodMul",  target: "p1",  value: 2,   cost: 500,   req: { producer: "p1", level: 10 } },
    { id: "u3", kind: "globalMul", target: null, value: 1.5, cost: 6000,  req: { cum: 10000 } },
    { id: "u4", kind: "costDiscount", target: "p4", value: 0.9, cost: 30000, req: { producer: "p4", level: 1 } },
  ],
};

// 星海 · 占位世界（用于校验「配置 + 皮肤包」接入范式，数值独立）
const neon = {
  id: "neon",
  skinId: "neon",
  name: "星际港湾",
  subtitle: "星海 · 占位世界",
  mode: "plain",
  free: false,
  priceGems: 800,
  theme: {
    bg: "radial-gradient(circle at 50% 28%, #1a1430, #08060f 72%)",
    core: "#8be9ff",
    accent: "#9a6bff",
    card: "rgba(26,20,48,.82)",
  },
  clickBase: 1,
  milestoneEvery: 0,
  milestoneMul: 1,
  offlineEff: 0.45,
  offlineCapSec: 8 * 3600,
  prestige: { threshold: 2000, exponent: 0.75, coeff: 1, perPoint: 0.02 },
  producers: [
    { id: "p1", name: "星港泊位", baseCost: 15,    growth: 1.15, baseRate: 0.1, unlock: 0,     icon: "🌌" },
    { id: "p2", name: "卫星阵列", baseCost: 100,   growth: 1.16, baseRate: 1,   unlock: 100,   icon: "🛰️" },
    { id: "p3", name: "深空瞭望", baseCost: 1100,  growth: 1.17, baseRate: 8,   unlock: 1000,  icon: "🔭" },
  ],
  stages: [
    { name: "近港巡航", target: 100,   globalMul: 1.1 },
    { name: "星轨组网", target: 10000, globalMul: 1.2 },
    { name: "深空信标", target: 1e6,   globalMul: 1.35 },
  ],
  upgrades: [
    { id: "u1", kind: "clickMul", target: null,  value: 2,   cost: 100,  req: { producer: "p1", level: 1 } },
    { id: "u2", kind: "globalMul", target: null, value: 1.5, cost: 5000, req: { cum: 10000 } },
  ],
};

// 丹道工坊 · 古风炼丹（plain 范式，4 生产者 / 4 阶段）
const dao = {
  id: "dao",
  skinId: "dao",
  name: "丹道工坊",
  subtitle: "古风炼丹 · 温补养成",
  mode: "plain",
  free: false,
  priceGems: 800,
  theme: {
    bg: "radial-gradient(circle at 50% 28%, #2a2416, #0e0b07 72%)",
    core: "#e8b05a",
    accent: "#c85a3a",
    card: "rgba(44,34,20,.82)",
  },
  clickBase: 1,
  milestoneEvery: 0,
  milestoneMul: 1,
  offlineEff: 0.5,
  offlineCapSec: 6 * 3600,
  prestige: { threshold: 1000, exponent: 0.75, coeff: 1, perPoint: 0.01 },
  producers: [
    { id: "p1", name: "丹炉",   baseCost: 15,      growth: 1.15, baseRate: 0.1,  unlock: 0,     icon: "🔥" },
    { id: "p2", name: "药臼",   baseCost: 100,     growth: 1.16, baseRate: 1,    unlock: 100,   icon: "⚱️" },
    { id: "p3", name: "灵草圃", baseCost: 1100,    growth: 1.17, baseRate: 8,   unlock: 1000,  icon: "🌿" },
    { id: "p4", name: "符箓架", baseCost: 12000,   growth: 1.18, baseRate: 47,  unlock: 12000, icon: "📜" },
  ],
  stages: [
    { name: "初识丹火", target: 100,    globalMul: 1.1 },
    { name: "药圃初成", target: 10000,  globalMul: 1.2 },
    { name: "灵丹成炉", target: 1e6,    globalMul: 1.35 },
    { name: "丹道通玄", target: 1e8,    globalMul: 1.5 },
  ],
  upgrades: [
    { id: "u1", kind: "clickMul", target: null,  value: 2,   cost: 100,   req: { producer: "p1", level: 1 } },
    { id: "u2", kind: "prodMul",  target: "p1", value: 2,   cost: 500,   req: { producer: "p1", level: 10 } },
    { id: "u3", kind: "globalMul", target: null, value: 1.5, cost: 5000,  req: { cum: 10000 } },
    { id: "u4", kind: "clickPct", target: null, value: 0.05, cost: 25000, req: { cum: 50000 } },
  ],
};

export const WORLDS = [lab, bakery, neon, dao];
export function getWorld(id) { return WORLDS.find((w) => w.id === id) || WORLDS[0]; }

// 传承树 8 节点（跨转生保留）
export const ASCENSION_TREE = [
  { id: "prod",     name: "产能传承", desc: "全局 ×1.25/级",        max: 10, costBase: 1,  mul: 1.6, effect: { kind: "globalMul", value: 1.25 }, req: null },
  { id: "click",    name: "点化传承", desc: "点击 ×1.5/级",         max: 8,  costBase: 1,  mul: 1.7, effect: { kind: "clickMul", value: 1.5 }, req: null },
  { id: "vanguard", name: "先锋传承", desc: "第 1 生产者 ×2/级",    max: 5,  costBase: 3,  mul: 1.8, effect: { kind: "prodMul", target: "p1", value: 2 }, req: { node: "prod", level: 2 } },
  { id: "backbone", name: "中坚传承", desc: "第 2 生产者 ×2/级",    max: 5,  costBase: 3,  mul: 1.8, effect: { kind: "prodMul", target: "p2", value: 2 }, req: { node: "prod", level: 4 } },
  { id: "thrift",   name: "精算传承", desc: "购买成本 ×0.95/级",   max: 5,  costBase: 2,  mul: 1.7, effect: { kind: "costDiscount", value: 0.95 }, req: { node: "click", level: 2 } },
  { id: "offline",  name: "挂机传承", desc: "离线效率 +10%/级",    max: 4,  costBase: 2,  mul: 1.7, effect: { kind: "offlineEff", value: 0.1 }, req: { node: "prod", level: 4 } },
  { id: "autoBuy",  name: "自动采购", desc: "每秒自动买最优生产者", max: 1,  costBase: 10, mul: 1,   effect: { kind: "autoBuy" }, req: { node: "offline", level: 1 } },
  { id: "autoClick", name: "自动点化", desc: "每秒自动点击一次",    max: 1,  costBase: 8,  mul: 1,   effect: { kind: "autoClick" }, req: { node: "click", level: 3 } },
];

export const ACHIEVEMENTS = [
  { id: "click10",   name: "初次点化", desc: "累计点击 10 次",      target: 10,   metric: "clicks",         gem: 10 },
  { id: "click100",  name: "指尖不倦", desc: "累计点击 100 次",     target: 100,  metric: "clicks",         gem: 20 },
  { id: "cum1k",     name: "起步量产", desc: "单世界累计产出 1K",  target: 1000, metric: "cumThisRun",     gem: 20 },
  { id: "cum1m",     name: "小有规模", desc: "单世界累计产出 1M",  target: 1e6,  metric: "cumThisRun",     gem: 40 },
  { id: "rate100",   name: "流水线",   desc: "每秒产出达到 100",    target: 100,  metric: "perSecond",      gem: 30 },
  { id: "level50",   name: "等级飞升", desc: "生产者总等级 50",     target: 50,   metric: "producerLevels", gem: 30 },
  { id: "prestige1", name: "第一次转生", desc: "完成 1 次转生",     target: 1,    metric: "prestiges",      gem: 50 },
  { id: "prestige5", name: "轮回行者", desc: "完成 5 次转生",        target: 5,    metric: "prestiges",      gem: 100 },
  { id: "offline1h", name: "睡后收入", desc: "累计离线 1 小时",     target: 3600, metric: "offlineSeconds", gem: 30 },
  { id: "event1",    name: "抓住机会", desc: "收集 1 次黄金事件",   target: 1,    metric: "events",         gem: 20 },
  { id: "world2",    name: "跨界旅人", desc: "解锁第 2 个世界",     target: 2,    metric: "unlockedWorlds", gem: 50 },
  { id: "dimension1", name: "超维跃迁", desc: "获得 1 点超维核心",  target: 1,    metric: "dimensionCores", gem: 100 },
];
