// V1.1 人族新兵种共享能力内核（长枪兵反骑、教士驱散/祝福、投石车溅射）。
// 只依赖 battleRules / projectiles，不依赖任一模式的世界构造，战役与随机战共用同一套判定。
import { healableUnits } from './battleRules.js';
import { fireShot } from './projectiles.js';

/** 长枪兵反骑：仅对带 mounted 标记的骑乘目标生效；返回伤害倍率与减速规则。 */
export function antiMountedOf(source, target) {
    const rule = source && source.antiMounted;
    if (!rule || !target || !target.mounted) return { mul: 1, slowSeconds: 0, slowMul: 1 };
    return {
        mul: Number.isFinite(Number(rule.mul)) ? Number(rule.mul) : 1.5,
        slowSeconds: Number(rule.slowSeconds) || 0,
        slowMul: Number.isFinite(Number(rule.slowMul)) ? Number(rule.slowMul) : 1,
    };
}

/** 给被长枪命中的骑乘目标挂减速（取更强的那个，不叠加成负数）。 */
export function applyMountedSlow(target, rule) {
    if (!target || !rule || !(rule.slowSeconds > 0) || !(rule.slowMul < 1)) return;
    const left = Number(target.slowTimer) || 0;
    const cur = Number(target.slowMul) || 1;
    target.slowTimer = Math.max(left, rule.slowSeconds);
    target.slowMul = Math.min(cur, rule.slowMul);
}

/** 教士祝福/驱散：清理身边友军减益并按周期刷新加攻状态；返回本次受影响的队友数。 */
export function stepSupportAbilities(world, dt, { onEffect } = {}) {
    if (!world || !(dt > 0)) return 0;
    let affected = 0;
    for (const healer of world.allies || []) {
        const rule = healer && healer.alive && healer.support;
        if (!rule) continue;
        healer.supportTimer = Math.max(0, (Number(healer.supportTimer) || 0) - dt);
        if (healer.supportTimer > 0) continue;
        healer.supportTimer = Number(rule.interval) || 3.5;
        const radius = Number(rule.radius) || 190;
        const blessMul = Number(rule.blessAttackMul) || 0;
        const blessSeconds = Number(rule.blessSeconds) || 6;
        let touched = false;
        for (const ally of healableUnits(world, { workers: false })) {
            if (!ally || ally === healer) continue;
            const h = ally === world.hero ? ally.health : ally.hp;
            if (!(h > 0)) continue;
            const x = ally.x === undefined ? (healer.x || 0) : ally.x;
            const y = ally.y === undefined ? (healer.y || 0) : ally.y;
            if (Math.hypot(x - (healer.x || 0), y - (healer.y || 0)) > radius) continue;
            let changed = false;
            if (rule.dispel) {
                if ((Number(ally.slowTimer) || 0) > 0) { ally.slowTimer = 0; ally.slowMul = 1; changed = true; }
                if ((Number(ally.dotTimer) || 0) > 0) { ally.dotTimer = 0; ally.dotRate = 0; changed = true; }
                if ((Number(ally.stunRemaining) || 0) > 0) { ally.stunRemaining = 0; changed = true; }
                if ((Number(ally.healReduce) || 1) < 1) { ally.healReduce = 1; changed = true; }
            }
            if (blessMul > 0) {
                const current = Number(ally.blessAttackMul) || 0;
                if (blessMul > current) { ally.blessAttackMul = blessMul; changed = true; }
                ally.blessTimer = Math.max(Number(ally.blessTimer) || 0, blessSeconds);
            }
            if (changed) {
                touched = true;
                affected++;
                fireShot(world, healer, ally, { style: 'mote' });
                if (typeof onEffect === 'function') onEffect(ally);
            }
        }
        if (!touched) healer.supportTimer = 0.4;
    }
    return affected;
}

/** 推进单位身上的祝福计时；不走这里的旧单位字段始终为空，零基线影响。 */
export function tickBlessTimers(world, dt) {
    if (!world || !(dt > 0)) return;
    for (const unit of healableUnits(world)) {
        if (!(Number(unit.blessTimer) > 0)) continue;
        unit.blessTimer = Math.max(0, unit.blessTimer - dt);
        if (unit.blessTimer <= 0) {
            delete unit.blessAttackMul;
            delete unit.blessTimer;
        }
    }
}

/**
 * 投石车范围溅射：主目标由调用方先结算，这里只处理半径内的其它敌军与敌建筑。
 * @param {{hitEnemy:(enemy:object, damage:number)=>void, hitStructure?:(structure:object, damage:number)=>void}} handlers
 */
export function splashAround(world, source, primary, damage, handlers = {}) {
    const rule = source && source.splash;
    if (!rule || !primary || !(damage > 0)) return 0;
    const radius = Number(rule.radius) || 0;
    if (!(radius > 0)) return 0;
    const px = primary.x || 0, py = primary.y || 0;
    let hits = 0;
    const unitMul = Number(rule.unitMul);
    if (Number.isFinite(unitMul) && typeof handlers.hitEnemy === 'function') {
        for (const enemy of world.enemies || []) {
            if (!enemy || !enemy.alive || enemy === primary) continue;
            if (Math.hypot((enemy.x || 0) - px, (enemy.y || 0) - py) > radius) continue;
            handlers.hitEnemy(enemy, damage * unitMul);
            hits++;
        }
    }
    const structMul = Number(rule.structureMul);
    if (Number.isFinite(structMul) && typeof handlers.hitStructure === 'function') {
        for (const structure of world.structures || []) {
            if (!structure || !structure.alive || structure === primary || structure.team !== 'enemy') continue;
            if (Math.hypot((structure.x || 0) - px, (structure.y || 0) - py) > radius + (structure.radius || 0)) continue;
            handlers.hitStructure(structure, damage * structMul);
            hits++;
        }
    }
    return hits;
}
