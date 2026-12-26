// 单位治疗共享内核（Phase 3C，设计 22）：医疗兵与敌方医疗的同一套选择/回血流程。
// 候选成员口径遵守 3A battleRules：友方 healableUnits（英雄/officer/工人/雇佣兵/AI 盟友，倒地/死亡排除）；
// 敌方只扫 world.enemies。数值/阈值/计时/统计键与两模式旧实现一致；特效表现由 onEffect 回调保持模式原样。
import { healableUnits } from './battleRules.js';
import { fireShot } from './projectiles.js';
import { areHostile } from './randomBattleDiplomacy.js';

function enemyMedicMayHeal(world, healer, other) {
    if (!world || !world.diplomacy || !world.diplomacy.enabled) return true;
    const healerFaction = healer && healer.faction;
    const otherFaction = other && other.faction;
    if (!healerFaction || !otherFaction || healerFaction === otherFaction) return true;
    return !areHostile(world, healerFaction, otherFaction);
}

/**
 * 推进一个医疗单位的一次治疗判定。
 * @param {{ side?: 'ally'|'enemy', onEffect?: (target:object, amount:number)=>void }} options
 * @returns {{target:object, amount:number}|null}
 */
export function healNearby(world, healer, dt, { side = 'ally', onEffect } = {}) {
    const rule = healer && healer.heal;
    if (!world || !rule) return null;
    healer.healTimer = Math.max(0, (healer.healTimer || 0) - dt);
    if (healer.healTimer > 0) return null;
    const enemySide = side === 'enemy';
    let best = null, bestRatio = 0.999, bestHealth = 0, bestMax = 0;
    const consider = (target, current, max) => {
        if (!(current > 0) || !(max > 0)) return;
        if (Math.hypot(target.x - healer.x, target.y - healer.y) > rule.radius) return;
        const ratio = current / max;
        if (ratio < bestRatio) { bestRatio = ratio; best = target; bestHealth = current; bestMax = max; }
    };
    if (enemySide) {
        for (const other of world.enemies || []) {
            if (!other || !other.alive || other === healer) continue;
            if (!enemyMedicMayHeal(world, healer, other)) continue;
            consider(other, other.health, other.maxHealth);
        }
    } else {
        for (const other of healableUnits(world)) {
            if (!other || other === healer) continue;
            const isHero = other === world.hero;
            consider(other, isHero ? other.health : other.hp, isHero ? other.maxHealth : other.maxHp);
        }
    }
    if (!best) { healer.healTimer = 0.4; return null; }
    healer.healTimer = rule.interval;
    const amount = Math.min(rule.amount * (Number(best.healReduce) || 1), bestMax - bestHealth);
    if (!(amount > 0)) return null;
    if (!enemySide && best === world.hero) best.health = bestHealth + amount;
    else if (!enemySide) best.hp = bestHealth + amount;
    else best.health = bestHealth + amount;
    fireShot(world, healer, best, { style: 'mote', foe: enemySide });
    if (typeof onEffect === 'function') onEffect(best, amount);
    if (enemySide) world.stats.enemyHeals = (world.stats.enemyHeals || 0) + 1;
    else world.stats.heals = (world.stats.heals || 0) + 1;
    return { target: best, amount };
}
