/**
 * 暗黑回响 · 掉落策略纯函数
 * 把「掉几件」与「品阶保底」从 world.dropLoot 里抽出来，便于自测与可视化配置对齐。
 */

/** 按怪物档位决定本次击杀掉几件装备；不含首杀专属奖励与任务保底。 */
export function dropItemCount(monster, cfg, chance) {
    if (monster?.isBoss) return Math.max(0, cfg.bossDropCount | 0);
    if (monster?.isElite) return Math.max(0, cfg.eliteDropCount | 0);
    const p = monster?.isChampion ? cfg.championDropChance : cfg.normalDropChance;
    return chance(p) ? 1 : 0;
}

/**
 * 精英与 Boss 的常规装备固定为稀有保底；返回 null 表示走品阶权重轮盘。
 * 首杀类奖励（首层第一个精英的蓝装、首次击败守门者的稀有、守门者专属暗金）
 * 与 SID09 任务符文不在此策略内，保持原有逻辑不变。
 */
export function guaranteedDropRarity(monster, index, cfg) {
    if (monster?.isElite && cfg.eliteRareGuarantee) return 'rare';
    if (monster?.isBoss && (cfg.bossRareGuarantee || (index === 0 && cfg.bossFirstRare))) return 'rare';
    return null;
}
