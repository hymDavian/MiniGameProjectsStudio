// 英雄金库（Phase 4，玩家反馈-4）：独立于 world.resources 的玩家专属金币账户。
// 已拍板规则：
// - 只有工人运回的金币（城下/外矿）在 economyCore.deliverCargo 入库后按比例划入金库；非工人金（初始/掉落/遗迹/奖励/广告/卖装备等）不划转。
// - 城主（AI）仍只通过 stockOf/affordable/payResources 看公共库存，不感知金库；金库只供玩家消费。
// - 玩家发起的花费走 payPlayerResources：金币金库优先→公共库存；其他资源只扣公共库存。
// - 退款：AI 订单/随机发展仍走 refundResources 回公共库存；玩家支付的本地招兵/随机训练记录 paidVault，按原支付构成退回。
// - 默认比例 20%，范围 0..1；每局重置（run-local，不写存档）。
// 稳定导出（UI/测试依赖）：DEFAULT_VAULT_RATIO、initVault、vaultOf、setVaultRatio、vaultAfterDeposit、
// playerGoldAvailable、playerAffordable、playerShortageText、payPlayerResources、refundPlayerResources。
import { RESOURCE_KINDS, RESOURCE_NAMES, stockOf, recordSpending } from './economyCore.js';

export const DEFAULT_VAULT_RATIO = 0.2;

function normalizeRatio(value, fallback = DEFAULT_VAULT_RATIO) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(1, n));
}

/**
 * 开一局时初始化金库（两模式默认 20%）。每局重置；不写存档。
 * 同时把累计台账字段补在 world.economy 上（即使为 0，便于 UI/测试读取；旧夹具没有也不影响）。
 */
export function initVault(world, ratio = DEFAULT_VAULT_RATIO) {
    if (!world || typeof world !== 'object') return null;
    world.vault = { gold: 0, ratio: normalizeRatio(ratio, DEFAULT_VAULT_RATIO), goldRemainder: 0 };
    const e = world.economy;
    if (e && typeof e === 'object') {
        if (e.vaultedGold === undefined) e.vaultedGold = 0;
        if (e.vaultSpentGold === undefined) e.vaultSpentGold = 0;
        if (e.vaultRefundedGold === undefined) e.vaultRefundedGold = 0;
    }
    return world.vault;
}

/** 读取金库账户；旧夹具没有 world.vault 时懒建为 ratio 0（不改变旧夹具行为），真实世界由 initVault 设 20%。 */
export function vaultOf(world) {
    if (!world || typeof world !== 'object') return { gold: 0, ratio: 0, goldRemainder: 0 };
    let v = world.vault;
    if (!v || typeof v !== 'object') v = world.vault = { gold: 0, ratio: 0, goldRemainder: 0 };
    const gold = Number(v.gold);
    const ratio = Number(v.ratio);
    const remainder = Number(v.goldRemainder);
    v.gold = Number.isFinite(gold) ? Math.max(0, gold) : 0;
    v.ratio = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
    v.goldRemainder = Number.isFinite(remainder) ? Math.max(0, remainder) : 0;
    return v;
}

/** 设置工人金划转比例（0..1），可用于 UI 滑杆/测试；非法值保持当前比例。比例 0 同时清零余量。 */
export function setVaultRatio(world, ratio) {
    if (!world || typeof world !== 'object') return 0;
    const v = vaultOf(world);
    const current = Number(v.ratio) || 0;
    const next = normalizeRatio(ratio, current);
    v.ratio = next;
    if (next <= 0) v.goldRemainder = 0;
    return next;
}

/**
 * 工人金入库后的划转：只在 deliverCargo 已把全额记入公共库存之后调用（战役/随机 onDeposited 回调）。
 * 只处理金币；非工人金不经过这里。余量累进 floor，长期精确到比例；ratio 0 清零余量；ratio 1 全存。
 * @returns {number} 本次划入金库的金币数（未划转为 0）
 */
export function vaultAfterDeposit(world, delivered) {
    if (!world || !delivered || delivered.kind !== 'gold') return 0;
    const amount = Number(delivered.amount) || 0;
    if (!(amount > 0)) return 0;
    const v = vaultOf(world);
    const ratio = Number(v.ratio) || 0;
    if (!(ratio > 0)) { v.goldRemainder = 0; return 0; }
    const exact = (Number(v.goldRemainder) || 0) + amount * ratio;
    let cut = Math.floor(exact + 1e-9);
    if (!(cut > 0)) { v.goldRemainder = Math.max(0, exact); return 0; }
    const stock = stockOf(world);
    const stockGold = Math.max(0, Number(stock.gold) || 0);
    if (cut > amount) cut = amount;
    if (cut > stockGold) cut = stockGold;
    v.goldRemainder = ratio >= 1 ? 0 : Math.max(0, exact - cut);
    if (!(cut > 0)) return 0;
    stock.gold = stockGold - cut;
    v.gold = (Number(v.gold) || 0) + cut;
    if (world.economy && typeof world.economy === 'object') {
        world.economy.vaultedGold = (Number(world.economy.vaultedGold) || 0) + cut;
    }
    return cut;
}

/** 玩家可用金币 = 公共库存金 + 金库金（只读，不创建字段）。 */
export function playerGoldAvailable(world) {
    const stock = stockOf(world);
    const v = world && world.vault && typeof world.vault === 'object' ? world.vault : null;
    return (Number(stock.gold) || 0) + (v ? Math.max(0, Number(v.gold) || 0) : 0);
}

/** 玩家是否买得起：金币按（公共库存+金库），其他资源只按公共库存。AI 不要用它（AI 用 affordable）。 */
export function playerAffordable(world, cost) {
    const stock = stockOf(world);
    const need = cost || {};
    return RESOURCE_KINDS.every(kind => {
        const have = kind === 'gold' ? playerGoldAvailable(world) : (Number(stock[kind]) || 0);
        return have >= (Number(need[kind]) || 0);
    });
}

/** 玩家缺口数组：['缺金 3','缺木 2']；金币缺口按库存+金库算。 */
export function playerShortage(world, cost) {
    const stock = stockOf(world);
    const need = cost || {};
    const parts = [];
    RESOURCE_KINDS.forEach(kind => {
        const have = kind === 'gold' ? playerGoldAvailable(world) : (Number(stock[kind]) || 0);
        const gap = (Number(need[kind]) || 0) - have;
        if (gap > 0) parts.push('缺' + RESOURCE_NAMES[kind] + ' ' + Math.ceil(gap));
    });
    return parts;
}

/** 玩家缺口文案：'缺金 3 / 缺木 2'；金币按库存+金库算。 */
export function playerShortageText(world, cost) {
    return playerShortage(world, cost).join(' / ');
}

/**
 * 玩家专用扣费：金币先扣金库、不足再扣公共库存；其他资源只扣公共库存；公共台账 spent* 记全额。
 * 不用于 AI 订单/自动训练/发展（它们继续 payResources，只看公共库存）。
 * @returns {{gold:number}} 本次从金库支付的构成（订单可存为 paidVault，退款按它原路退回）
 */
export function payPlayerResources(world, cost) {
    const paidVault = { gold: 0 };
    if (!world || !cost || typeof cost !== 'object') return paidVault;
    const stock = stockOf(world);
    const v = vaultOf(world);
    RESOURCE_KINDS.forEach(kind => {
        const need = Math.max(0, Number(cost[kind]) || 0);
        if (!(need > 0)) return;
        let rest = need;
        if (kind === 'gold') {
            const fromVault = Math.min(Math.max(0, Number(v.gold) || 0), rest);
            if (fromVault > 0) {
                v.gold = Math.max(0, (Number(v.gold) || 0) - fromVault);
                paidVault.gold = fromVault;
                rest -= fromVault;
                if (world.economy && typeof world.economy === 'object') {
                    world.economy.vaultSpentGold = (Number(world.economy.vaultSpentGold) || 0) + fromVault;
                }
            }
        }
        if (rest > 0) stock[kind] = Math.max(0, (Number(stock[kind]) || 0) - rest);
    });
    // 公共台账 spent* 记全额（含金库支出），保持“总资产 = 初始+入库+奖励-已花+退款”的账。
    recordSpending(world, cost);
    return paidVault;
}

/**
 * 玩家支付的原路退款：金币里 paidVault.gold 那部分回金库、其余回公共库存；其他资源回公共库存。
 * paidVault 兼容 {gold:n} 与旧/纯数字写法（数字按金币处理）。recordRefund=true 时按旧随机口径累计 stats.refunded。
 */
export function refundPlayerResources(world, cost, paidVault = {}, options = {}) {
    const recordRefund = Boolean(options && options.recordRefund);
    const stock = stockOf(world);
    const v = vaultOf(world);
    const payable = cost && typeof cost === 'object' ? cost : {};
    const fromVaultGold = typeof paidVault === 'number'
        ? Number(paidVault) || 0
        : (paidVault && typeof paidVault === 'object' ? Number(paidVault.gold) || 0 : 0);
    RESOURCE_KINDS.forEach(kind => {
        const total = Math.max(0, Number(payable[kind]) || 0);
        if (!(total > 0)) return;
        if (kind === 'gold') {
            const toVault = Math.min(total, Math.max(0, fromVaultGold));
            if (toVault > 0) {
                v.gold = (Number(v.gold) || 0) + toVault;
                if (world.economy && typeof world.economy === 'object') {
                    world.economy.vaultRefundedGold = (Number(world.economy.vaultRefundedGold) || 0) + toVault;
                }
            }
            stock.gold = (Number(stock.gold) || 0) + (total - toVault);
        } else {
            stock[kind] = (Number(stock[kind]) || 0) + total;
        }
    });
    if (recordRefund && world.stats) {
        const refunded = world.stats.refunded || (world.stats.refunded = {});
        RESOURCE_KINDS.forEach(kind => {
            const back = Number(payable[kind]) || 0;
            if (back) refunded[kind] = (Number(refunded[kind]) || 0) + back;
        });
    }
    return payable;
}
