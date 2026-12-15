/**
 * 数值内核：唯一账本计算入口。
 * 表现层 / 系统层只能经这里的函数读取倍率、成本、产速、点击收益；不得自行改数值。
 * 公式对照设计说明书 §8.1。
 */
import {
  bn, bnZero, bnAdd, bnMul, bnMulB, bnDiv, bnLt, bnLe, bnLog10, bnPow10,
  geometricCost, isZero,
} from "./big.js";
import { getWorld, ASCENSION_TREE } from "../config/worlds.js";

// ---------- 传承树效果汇总 ----------

function ascensionLevels(save) { return save.ascension || {}; }

function nodeLevel(save, id) { return ascensionLevels(save)[id] || 0; }

/** 传承树对各类倍率的汇总系数。 */
export function ascensionBonuses(save) {
  const out = {
    globalMul: 1, clickMul: 1, prodMul: {}, costDiscount: 1,
    offlineEff: 0, autoBuy: false, autoClick: false,
  };
  for (const node of ASCENSION_TREE) {
    const lvl = nodeLevel(save, node.id);
    if (lvl <= 0) continue;
    const e = node.effect;
    switch (e.kind) {
      case "globalMul": out.globalMul *= Math.pow(e.value, lvl); break;
      case "clickMul": out.clickMul *= Math.pow(e.value, lvl); break;
      case "prodMul": out.prodMul[e.target] = (out.prodMul[e.target] || 1) * Math.pow(e.value, lvl); break;
      case "costDiscount": out.costDiscount *= Math.pow(e.value, lvl); break;
      case "offlineEff": out.offlineEff += e.value * lvl; break;
      case "autoBuy": out.autoBuy = true; break;
      case "autoClick": out.autoClick = true; break;
    }
  }
  return out;
}

// ---------- 升级（研究）效果汇总 ----------

function ownedUpgrades(ws) { return new Set(ws.upgrades || []); }

function upgradeBonuses(world, ws) {
  const owned = ownedUpgrades(ws);
  const out = {
    clickMul: 1, clickFlat: bnZero(), clickPct: 0,
    prodMul: {}, globalMul: 1, costDiscount: 1,
  };
  for (const u of world.upgrades || []) {
    if (!owned.has(u.id)) continue;
    switch (u.kind) {
      case "clickMul": out.clickMul *= u.value; break;
      case "clickFlat": out.clickFlat = bnAdd(out.clickFlat, bn(u.value)); break;
      case "clickPct": out.clickPct += u.value; break;
      case "prodMul": out.prodMul[u.target] = (out.prodMul[u.target] || 1) * u.value; break;
      case "globalMul": out.globalMul *= u.value; break;
      case "costDiscount": out.costDiscount *= u.value; break;
    }
  }
  return out;
}

// ---------- 全局倍率 ----------

/**
 * 全局倍率 = 升级全局 × 转生倍率 × 阶段倍率 × 商店永久 × 传承 × 维度 × 活跃增益。
 * 本版本：阶段倍率、转生点数倍率、传承、维度；商店永久倍率挂在 save 上（预留）。
 */
export function globalMultiplier(save, ws) {
  const world = getWorld(ws.worldId);
  const asc = ascensionBonuses(save);
  const up = upgradeBonuses(world, ws);

  let stageMul = 1;
  for (let i = 0; i < ws.stageIndex && i < world.stages.length; i++) {
    stageMul *= world.stages[i].globalMul;
  }
  const prestigeMul = 1 + ws.prestigeCurrencies * world.prestige.perPoint;
  const dimensionMul = 1 + save.dimensionCores * 0.5;
  const shopMul = save.shopPermanentMul || 1;
  const activeMul = save.activeBuffMul || 1;

  return up.globalMul * asc.globalMul * stageMul * prestigeMul * dimensionMul * shopMul * activeMul;
}

// ---------- 生产者 ----------

/** 里程碑倍率：每 milestoneEvery 级 ×milestoneMul，指数叠加。 */
function milestoneMul(world, level) {
  if (!world.milestoneEvery || world.milestoneEvery <= 0) return 1;
  const tiers = Math.floor(level / world.milestoneEvery);
  return Math.pow(world.milestoneMul, tiers);
}

/** 单个生产者当前每秒产出（未乘全局倍率）。 */
export function producerRate(world, ws, asc, up, producerId) {
  const p = world.producers.find((x) => x.id === producerId);
  if (!p) return bnZero();
  const level = ws.producers[producerId] || 0;
  if (level <= 0) return bnZero();
  const solo = (up.prodMul[producerId] || 1) * (asc.prodMul[producerId] || 1);
  const ms = milestoneMul(world, level);
  const base = bn(p.baseRate * level * solo * ms);
  return base;
}

/** 当前每秒总产出（已乘全局倍率）。 */
export function perSecond(save, ws) {
  const world = getWorld(ws.worldId);
  const asc = ascensionBonuses(save);
  const up = upgradeBonuses(world, ws);
  let sum = bnZero();
  for (const p of world.producers) {
    sum = bnAdd(sum, producerRate(world, ws, asc, up, p.id));
  }
  return bnMul(sum, globalMultiplier(save, ws));
}

/** 生产者是否已可见：本世累计达到 unlock 门槛后永久显示。 */
export function producerVisible(world, ws, producer) {
  if (producer.unlock <= 0) return true;
  return !bnLt(ws.cumThisRun, bn(producer.unlock));
}

/** 购买 count 个生产者的总价（大数）。 */
export function producerCost(world, ws, asc, producerId, count) {
  const p = world.producers.find((x) => x.id === producerId);
  if (!p) return bnZero();
  const up = upgradeBonuses(world, ws);
  const discount = asc.costDiscount * up.costDiscount;
  const level = ws.producers[producerId] || 0;
  const cost = geometricCost(bn(p.baseCost), p.growth, level, count);
  return bnMul(cost, discount);
}

/** 给定资源，求可负担的最大数量（1/10/100/Max 用）。 */
export function maxAffordable(world, ws, asc, producerId) {
  const p = world.producers.find((x) => x.id === producerId);
  if (!p) return 0;
  const level = ws.producers[producerId] || 0;
  let count = 0;
  // 二分求最大可负担
  let lo = 0, hi = 1000;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const cost = producerCost(world, ws, asc, producerId, mid);
    if (bnLe(cost, ws.resource)) lo = mid; else hi = mid - 1;
  }
  count = lo;
  return count;
}

// ---------- 点击收益 ----------

/** 点击一次收益（已乘全局倍率）。 */
export function clickValue(save, ws) {
  const world = getWorld(ws.worldId);
  const asc = ascensionBonuses(save);
  const up = upgradeBonuses(world, ws);
  const base = bn(world.clickBase);
  const withFlat = bnAdd(base, up.clickFlat);
  const clickPart = bnMul(withFlat, up.clickMul * asc.clickMul);
  const rate = perSecond(save, ws);
  const pctPart = bnMul(rate, up.clickPct);
  const total = bnAdd(clickPart, pctPart);
  return bnMul(total, globalMultiplier(save, ws));
}

// ---------- 转生 ----------

/** 转生可获得的传承货币（平方根曲线）。 */
export function prestigeGain(save, ws) {
  const world = getWorld(ws.worldId);
  const p = world.prestige;
  const cum = bnLog10(ws.cumThisRun);
  const th = bnLog10(bn(p.threshold));
  if (cum <= th) return 0;
  const raw = Math.pow(10, (cum - th) * p.exponent) * p.coeff;
  return Math.max(1, Math.floor(raw));
}

export function canPrestige(save, ws) {
  return prestigeGain(save, ws) >= 1;
}

// ---------- 阶段 ----------

/** 当前阶段索引（已通关数量）；返回下一阶段配置或 null。 */
export function nextStage(ws) {
  const world = getWorld(ws.worldId);
  if (ws.stageIndex >= world.stages.length) return null;
  return world.stages[ws.stageIndex];
}

/** 离线收益：按有效秒数 × 离线效率 × 产速，受上限约束。 */
export function offlineEarnings(save, ws, awayMs) {
  const world = getWorld(ws.worldId);
  const asc = ascensionBonuses(save);
  const eff = Math.min(1, world.offlineEff + asc.offlineEff);
  const capSec = world.offlineCapSec;
  const awaySec = Math.min(awayMs / 1000, capSec);
  if (awaySec < 30) return { amount: bnZero(), seconds: 0, eff: 0, capped: false };
  const rate = perSecond(save, ws);
  const amount = bnMul(rate, awaySec * eff);
  return { amount, seconds: awaySec, eff, capped: awayMs / 1000 > capSec };
}

// ---------- 升级前置条件 ----------

export function upgradeRequirementMet(world, ws, upgrade) {
  const req = upgrade.req;
  if (!req) return true;
  if (req.producer) {
    const lvl = ws.producers[req.producer] || 0;
    if (lvl < req.level) return false;
  }
  if (req.cum) {
    if (bnLt(ws.cumThisRun, bn(req.cum))) return false;
  }
  return true;
}

export { bn, bnZero, bnAdd, bnMul, bnLt, bnLe, isZero, bnFormat } from "./big.js";
