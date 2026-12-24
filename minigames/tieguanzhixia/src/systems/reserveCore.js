// 城主储备线（Phase 8，设计 26）：局内公共库存的底部水位 + 独立“暂停城主花费”开关。
// 已拍板规则：
// - 金/木/粮/石四项公共库存各有一条绝对储备线；0 = 不设。储备线是库存底部水位，不是新账户。
// - 所有收入（工人运回、击杀/遗迹/奖励/卖装备等）都进公共库存；并非工人金单独保护起来。
// - 城主（AI）自动花费只能动线以上的部分；英雄金库（world.vault）仍独立，玩家主动花费仍走 vault/player helpers。
// - 暂停城主花费只停“新的”AI 付费行为：生效后的训练/招工/发展不再开工，已付款订单/在建工程继续；玩家命令不受影响。
// - 每局重置、不写存档；没有 reserve / 旧夹具时按 0/未暂停处理，行为与旧版一致。
// 稳定导出（UI/测试依赖）：RESERVE_KINDS、RESERVE_MAX、initReserve、reserveOf、setReserve、setReservePaused、
// citySpendPaused、aiSpendable、aiAffordable、aiShortage、aiShortageText、reserveBlocks、aiPayResources。
import { RESOURCE_KINDS, RESOURCE_NAMES, stockOf, affordable, payResources } from './economyCore.js';

export const RESERVE_KINDS = RESOURCE_KINDS.slice();
export const RESERVE_MAX = 999;

function clampReserve(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(RESERVE_MAX, Math.round(n)));
}

/** 开局初始化城主储备：默认四项 0、未暂停；每局重置、不写存档。 */
export function initReserve(world) {
    if (!world || typeof world !== 'object') return null;
    world.reserve = { gold: 0, wood: 0, stone: 0, food: 0, paused: false };
    return world.reserve;
}

/** 读取/懒建城主储备；旧夹具没有 world.reserve 时按全 0/未暂停处理，不改变旧行为。 */
export function reserveOf(world) {
    if (!world || typeof world !== 'object') return { gold: 0, wood: 0, stone: 0, food: 0, paused: false };
    let r = world.reserve;
    if (!r || typeof r !== 'object') r = world.reserve = { gold: 0, wood: 0, stone: 0, food: 0, paused: false };
    RESERVE_KINDS.forEach(kind => { r[kind] = clampReserve(r[kind]); });
    r.paused = r.paused === true;
    return r;
}

/** 设置某条储备线（绝对值，0..999）；非法值保持当前值。 */
export function setReserve(world, kind, amount) {
    if (RESERVE_KINDS.indexOf(kind) === -1) return 0;
    const r = reserveOf(world);
    const n = Number(amount);
    if (!Number.isFinite(n)) return r[kind];
    r[kind] = clampReserve(n);
    return r[kind];
}

/** 暂停/恢复城主自动花费；只影响之后的新付费行为，已付款订单/在建工程由各模式继续推进。 */
export function setReservePaused(world, paused) {
    const r = reserveOf(world);
    r.paused = Boolean(paused);
    return r.paused;
}

/** 城主是否暂停自动花费；没有 reserve 的旧夹具恒为 false。 */
export function citySpendPaused(world) {
    return Boolean(world && world.reserve && world.reserve.paused === true);
}

/** 城主可动用的公共库存 = 公共库存 - 储备线（下限 0）；金库不参与、不保护到公共金。 */
export function aiSpendable(world, kind) {
    if (RESERVE_KINDS.indexOf(kind) === -1) return 0;
    const stock = Number(stockOf(world)[kind]) || 0;
    return Math.max(0, stock - (Number(reserveOf(world)[kind]) || 0));
}

/** 城主是否付得起：按四项“线以上余额”判断；比 affordable 更严格。 */
export function aiAffordable(world, cost) {
    const need = cost || {};
    return RESERVE_KINDS.every(kind => aiSpendable(world, kind) >= (Number(need[kind]) || 0));
}

/** 城主视角缺口：['缺木 30','缺金 5']（按线以上余额；与 economyCore.resourceShortage 区分）。 */
export function aiShortage(world, cost) {
    const need = cost || {};
    const parts = [];
    RESERVE_KINDS.forEach(kind => {
        const gap = (Number(need[kind]) || 0) - aiSpendable(world, kind);
        if (gap > 0) parts.push('缺' + RESOURCE_NAMES[kind] + ' ' + Math.ceil(gap));
    });
    return parts;
}

/** 缺口文案：实际库存够但被储备线挡住时明确加“（城主储备线锁定）”，方便 UI 说清原因。 */
export function aiShortageText(world, cost) {
    const parts = aiShortage(world, cost);
    if (!parts.length) return '';
    const text = parts.join(' / ');
    return reserveBlocks(world, cost) ? text + '（城主储备线锁定）' : text;
}

/** 实际库存够付，但城主因为储备线不能动：用于把“缺资源”和“储备锁定”分开说。 */
export function reserveBlocks(world, cost) {
    return affordable(world, cost) && !aiAffordable(world, cost);
}

/** 城主扣费：只在储备线以上够付时扣；失败不扣库存/不记台账。返回是否扣款成功。 */
export function aiPayResources(world, cost) {
    if (!aiAffordable(world, cost)) return false;
    payResources(world, cost);
    return true;
}
