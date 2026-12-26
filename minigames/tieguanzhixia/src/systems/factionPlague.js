import { applyWarlockCurse } from './unitAbilities.js';

/** 侵蚀瘟疫：复用 DoT / 治疗减免字段，带来源标记便于战报区分。 */
export function applyBonePlague(target, baseDamage, rule) {
    if (!target || !rule) return false;
    if (target.health === undefined && target.hp === undefined) return false;
    const payload = {
        dotSeconds: Number(rule.dotSeconds) || 4,
        dotRateMul: Number(rule.dotRateMul) || 0.2,
        healReduce: Number(rule.healReduce) || 0.9,
    };
    if (target.health !== undefined) {
        applyWarlockCurse(target, baseDamage, payload);
        target.dotSource = 'plague';
        return true;
    }
    if (target.hp !== undefined && target.alive !== false) {
        const rate = baseDamage * payload.dotRateMul;
        target.dotTimer = Math.max(Number(target.dotTimer) || 0, payload.dotSeconds);
        target.dotRate = Math.max(Number(target.dotRate) || 0, rate);
        target.healReduce = Math.min(Number(target.healReduce) || 1, payload.healReduce);
        target.dotSource = 'plague';
        return true;
    }
    return false;
}

export function bonePlagueSplash(world, source, primary, baseDamage, rule) {
    if (!world || !primary || !rule) return 0;
    const radius = Number(rule.spreadRadius) || 0;
    if (!(radius > 0)) return 0;
    const mul = Number(rule.spreadMul) || 0.5;
    let n = 0;
    const px = primary.x || 0, py = primary.y || 0;
    for (const enemy of world.enemies || []) {
        if (!enemy || !enemy.alive || enemy === primary) continue;
        if (Math.hypot((enemy.x || 0) - px, (enemy.y || 0) - py) > radius) continue;
        if (applyBonePlague(enemy, baseDamage * mul, rule)) n++;
    }
    return n;
}