import { healableUnits } from './battleRules.js';
import { resolveUnit } from '../config/factions/registry.js';

/** 荒野氏族招牌：损血越过阈值后短暂血怒（攻击提升，复用 blessAttackMul 口径）。 */
export function tickBloodrage(world, dt) {
    if (!world || !(dt > 0)) return;
    const fid = world.faction && world.faction.id;
    if (fid !== 'wild-clan') return;
    for (const unit of healableUnits(world, { workers: true, enemies: false })) {
        if (!unit || !unit.alive) continue;
        const rule = unit.bloodrage || bloodrageOf(world, unit.kind);
        if (!rule) continue;
        const maxHp = unit.maxHealth || unit.maxHp || unit.hp || 1;
        const hp = unit.health !== undefined ? unit.health : unit.hp;
        if (!(maxHp > 0)) continue;
        const ratio = hp / maxHp;
        const threshold = Number(rule.threshold) || 0.35;
        unit.bloodrageCd = Math.max(0, (Number(unit.bloodrageCd) || 0) - dt);
        if (ratio <= threshold && unit.bloodrageCd <= 0 && !(Number(unit.blessTimer) > 0 && (unit.blessAttackMul || 0) >= (Number(rule.attackMul) || 0.22))) {
            const seconds = Number(rule.seconds) || 8;
            const mul = Number(rule.attackMul) || 0.22;
            unit.blessAttackMul = Math.max(Number(unit.blessAttackMul) || 0, mul);
            unit.blessTimer = Math.max(Number(unit.blessTimer) || 0, seconds);
            unit.bloodrageCd = seconds + 6;
        }
    }
    for (const enemy of world.enemies || []) {
        if (!enemy.alive || enemy.neutral) continue;
        const rule = enemy.bloodrage || bloodrageOf(world, enemy.kind);
        if (!rule) continue;
        const maxHp = enemy.maxHealth || enemy.health || 1;
        const ratio = enemy.health / maxHp;
        const threshold = Number(rule.threshold) || 0.35;
        enemy.bloodrageCd = Math.max(0, (Number(enemy.bloodrageCd) || 0) - dt);
        if (ratio <= threshold && enemy.bloodrageCd <= 0 && !(Number(enemy.blessTimer) > 0 && (enemy.blessAttackMul || 0) >= (Number(rule.attackMul) || 0.22))) {
            const seconds = Number(rule.seconds) || 8;
            const mul = Number(rule.attackMul) || 0.22;
            enemy.blessAttackMul = Math.max(Number(enemy.blessAttackMul) || 0, mul);
            enemy.blessTimer = Math.max(Number(enemy.blessTimer) || 0, seconds);
            enemy.bloodrageCd = seconds + 6;
        }
    }
}

function bloodrageOf(world, kind) {
    const fid = world.faction && world.faction.id;
    const type = resolveUnit(fid, kind);
    return type && type.bloodrage;
}