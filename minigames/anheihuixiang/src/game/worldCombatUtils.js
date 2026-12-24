/**
 * 战斗与召唤物的纯派生计算。
 *
 * 这里只放不读写 WorldSystem 运行态、不修改传入对象的纯函数；
 * 输入为怪物/召唤物/统计快照，输出一个派生数值。保持无循环依赖。
 */
import { TUNING } from '../config/tuning.js';

/** 控制效果（眩晕/定身/减速）对不同怪物强度档位的折算系数。 */
export function controlFactor(m) {
    if (!m) return 1;
    if (m.isBoss) return TUNING.status.bossControlFactor;
    if (m.isChampion) return TUNING.status.championControlFactor;
    if (m.isElite) return TUNING.status.eliteControlFactor;
    return 1;
}

/** 怪物临时元素减抗：未过期返回对应元素值，过期视为 0。 */
export function vulnResist(m, element, nowMs) {
    if (!m?.vuln || !Number.isFinite(m.vuln.until) || nowMs >= m.vuln.until) return 0;
    return m.vuln[element] || 0;
}

/** 召唤物攻击间隔：随玩家攻速加成缩短，下限 120ms。 */
export function allyAttackInterval(stats, ally) {
    const aspd = (stats?.attackSpeed || 0) / 100;
    return Math.max(120, ally.attackCd / (1 + aspd));
}

/** 召唤物移动速度：跟随玩家移速 buff，并按召唤物提速倍率放大。 */
export function allyMoveSpeed(stats, ally) {
    const mspd = (stats?.moveSpeed || 0) / 100;
    const mult = TUNING.passive.druidAllySpeedMult || 1;
    return ally.speed * mult * (1 + mspd);
}

/** 近战攻击距离：目标与盟友半径之和 + 额外缓冲。 */
export function allyAttackRange(ally, target) {
    return target.radius + ally.radius + (TUNING.passive.druidAllyAttackRangeBonus || 8);
}
