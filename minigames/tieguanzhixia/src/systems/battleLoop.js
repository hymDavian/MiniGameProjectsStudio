// 战斗阶段主循环共享内核（Phase 3C，设计 22）。
// 统一两模式的外层步进（战役固定 30Hz tick / 随机 0.05s 子步）与友军/敌方阶段遍历；
// 逐单位 AI 决策（目标/移动/攻击/技能）仍由各模式的 stepUnit 适配提供，不强行合并以免改变随机节奏。

/**
 * 外层战斗步进。
 * 战役：options = { stepSeconds: 1/30, maxTicks: 120, incrementElapsed: true }，先加 world.elapsed 再跑阶段。
 * 随机：options = { stepSeconds: 0.05, maxDt: 0.5 }，不在这里改 world.elapsed（随机战由 heroCombat 计）。
 * @returns {number} 实际执行的子步数
 */
export function runBattleLoop(world, dt, options = {}, step) {
    if (!world || !(dt > 0) || typeof step !== 'function') return 0;
    const stepSeconds = Number(options.stepSeconds) > 0 ? Number(options.stepSeconds) : 0.05;
    const maxTicks = Number(options.maxTicks) > 0 ? Number(options.maxTicks) : 0;
    const maxDt = Number(options.maxDt) > 0 ? Number(options.maxDt) : 0;
    const breakOnOutcome = options.breakOnOutcome !== false;
    let ran = 0;
    if (maxTicks > 0) {
        const ticks = Math.min(maxTicks, Math.max(1, Math.ceil(dt / stepSeconds)));
        const sub = dt / ticks;
        for (let i = 0; i < ticks; i++) {
            if (breakOnOutcome && world.outcome) break;
            if (options.incrementElapsed) world.elapsed = (Number(world.elapsed) || 0) + sub;
            step(sub, i);
            ran++;
        }
        return ran;
    }
    let remaining = Math.min(dt, maxDt > 0 ? maxDt : dt);
    while (remaining > 1e-6 && !(breakOnOutcome && world.outcome)) {
        const sub = Math.min(stepSeconds, remaining);
        remaining -= sub;
        step(sub);
        ran++;
    }
    return ran;
}

/** 友军阶段：只跳过死亡单位；worker/officer 等过滤留给 stepUnit（保持各模式原逻辑）。 */
export function stepAllyUnits(world, dt, { stepUnit, include, after } = {}) {
    if (!world || !Array.isArray(world.allies) || typeof stepUnit !== 'function') return 0;
    let ran = 0;
    for (const unit of world.allies) {
        if (!unit || !unit.alive) continue;
        if (typeof include === 'function' && !include(unit)) continue;
        stepUnit(world, unit, dt);
        ran++;
    }
    if (typeof after === 'function') after(world, dt);
    return ran;
}

/** 敌方阶段：只跳过死亡单位；include 用于战役 external 过滤，after 用于随机战 compactUnits。 */
export function stepEnemyUnits(world, dt, { stepUnit, include, after } = {}) {
    if (!world || !Array.isArray(world.enemies) || typeof stepUnit !== 'function') return 0;
    let ran = 0;
    for (const enemy of world.enemies) {
        if (!enemy || !enemy.alive) continue;
        if (typeof include === 'function' && !include(enemy)) continue;
        stepUnit(world, enemy, dt);
        ran++;
    }
    if (typeof after === 'function') after(world, dt);
    return ran;
}
