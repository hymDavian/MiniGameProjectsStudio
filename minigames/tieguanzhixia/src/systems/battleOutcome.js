// 目标/胜负控制流适配（Phase 3B，设计 21）。
// 战役关卡目标（updateCampaignObjective）与随机拆建筑胜负仍各自定义；这里只统一“评估 → 落结果 → finish”的入口，
// 避免两套主循环各自复制 outcome 空值保护/胜负分派。
export function resolveBattleOutcome(world, { evaluate, finish } = {}) {
    if (!world || world.outcome) return '';
    const result = typeof evaluate === 'function' ? evaluate(world) : '';
    if (result !== 'victory' && result !== 'defeat') return '';
    if (typeof finish === 'function') finish(world, result);
    return result;
}
