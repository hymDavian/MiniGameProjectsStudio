import { DEFAULT_FACTION_SPECIALIZATION, mergeSpecialization } from '../config/factions/shared/specialization.js';

export function factionSpec(world) {
    const cfg = world && world.faction && world.faction.config;
    const custom = cfg && cfg.specialization;
    return mergeSpecialization(DEFAULT_FACTION_SPECIALIZATION, custom);
}

function num(value, fallback = 1) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function scaledTowerDamage(world, base) {
    return base * num(factionSpec(world).defense.towerDamageMul);
}

export function scaledTowerInterval(world, base) {
    return base * num(factionSpec(world).defense.towerIntervalMul);
}

export function scaledTowerCost(world, cost) {
    const mul = num(factionSpec(world).economy.towerCostMul);
    if (mul === 1 || !cost) return cost;
    const out = Object.assign({}, cost);
    for (const key of Object.keys(out)) {
        if (out[key]) out[key] = Math.max(1, Math.round(out[key] * mul));
    }
    return out;
}

export function scaledRepairRate(world, rate) {
    return rate * num(factionSpec(world).defense.repairMul);
}

export function siegeStructureAttackMul(world, attacker) {
    if (!attacker) return 1;
    const siege = Boolean(attacker.preferStructures) || attacker.behavior === 'siege' || attacker.unitRole === 'siege';
    const spec = siege ? num(factionSpec(world).offense.siegeVsStructureMul) : 1;
    const talent = siege ? 1 + (Number(world && world.bonus && world.bonus.siegeDamageMul) || 0) : 1;
    return spec * talent;
}

export function mountedSpeedMulOf(world, unit) {
    if (!unit || !unit.mounted) return 1;
    return num(factionSpec(world).offense.mountedSpeedMul);
}

/** 友军重甲减伤（熔岩帝国等）；仅 armorType === heavy。 */
export function allyHeavyDamageTakenMul(world, unit) {
    if (!unit || unit.armorType !== 'heavy') return 1;
    return num(factionSpec(world).defense.allyDamageTakenMul);
}

/** 开局对己方王城/聚落/箭塔耐久一次缩放。 */
export function applyFactionStructureScaling(world) {
    if (!world || !Array.isArray(world.structures)) return;
    const spec = factionSpec(world);
    const structMul = num(spec.defense.structureHpMul);
    const towerMul = num(spec.defense.towerHpMul);
    if (structMul === 1 && towerMul === 1) return;
    for (const structure of world.structures) {
        if (structure.team && structure.team !== 'player') continue;
        const isTower = structure.kind === 'tower' || structure.kind === 'pointTower';
        const mul = isTower ? towerMul : structMul;
        if (mul === 1 || !(structure.maxHp > 0)) continue;
        structure.maxHp = Math.round(structure.maxHp * mul);
        structure.hp = Math.round(structure.hp * mul);
    }
}

/** 新落成的己方箭塔 HP（王城/分点共用）。 */
export function applyFactionTowerHp(world, structure) {
    if (!structure || !(structure.maxHp > 0)) return;
    const mul = num(factionSpec(world).defense.towerHpMul);
    if (mul === 1) return;
    structure.maxHp = Math.round(structure.maxHp * mul);
    structure.hp = Math.round(structure.hp * mul);
}