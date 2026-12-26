// 战斗成员/目标集合的共享规则（Phase 3A，设计 20）。
// 成员方案 A：officer 只以 world.officer / world.roster.officer 为准，两模式都不在 world.allies。
// 需要包含 officer 的循环必须显式调用这里；需要排除 officer 的编制/占点也由这里统一。
// 本模块只依赖 officerUnit（不 import campaign/random），避免循环依赖。
import { officerOf, isOfficer, isSquadCombatant } from './officerUnit.js';
import { allyTargetableByEnemy } from './factionStealth.js';

export { isOfficer, isSquadCombatant };

function hasHp(unit) {
    return Boolean(unit && (unit.hp == null || unit.hp > 0));
}

/** 英雄是否可作为战斗/治疗目标：未倒地且生命 > 0（字段缺省视为可用，兼容旧夹具）。 */
export function heroAvailable(world) {
    const hero = world && world.hero;
    return Boolean(hero && !hero.down && (hero.health == null || hero.health > 0));
}

/** 带队官是否可作为战斗/治疗目标：存活、未倒地、生命 > 0。 */
export function officerReady(officer) {
    return Boolean(officer && officer.alive && !officer.down && hasHp(officer));
}

/**
 * 前线战斗单位：存活、未倒地、生命 > 0、非工人、非带队官；**包含雇佣兵**。
 * 用于敌方索敌候选、占点/遗迹/中立市场/佣兵营 presence、战场单位诊断。
 * 编制口径请用 isSquadCombatant（排除雇佣兵）。
 */
export function isFieldCombatant(unit) {
    return Boolean(unit && unit.alive && !unit.down && unit.kind !== 'worker' && !isOfficer(unit) && hasHp(unit));
}

/**
 * 去重后的友方单位列表（世界内 allies + 权威 officer + 英雄）。
 * 默认包含：英雄（可用时）、存活友军（含工人/雇佣兵/AI 盟友）、带队官（可用时）。
 * 选项可关闭 hero/officer/workers/mercs；officer 只从权威别名加入，allies 里的旧 officer 对象会被忽略以避免重复。
 */
export function friendlyUnits(world, options = {}) {
    const { hero = true, officer = true, workers = true, mercs = true } = options || {};
    const out = [];
    const seen = new Set();
    if (!world) return out;
    const h = world.hero;
    if (hero && heroAvailable(world) && !seen.has(h)) {
        seen.add(h);
        out.push(h);
    }
    for (const unit of world.allies || []) {
        if (!unit || seen.has(unit) || isOfficer(unit)) continue;
        if (!unit.alive || unit.down || !hasHp(unit)) continue;
        if (!workers && unit.kind === 'worker') continue;
        if (!mercs && unit.merc) continue;
        seen.add(unit);
        out.push(unit);
    }
    if (officer) {
        const o = officerOf(world);
        if (o && !seen.has(o) && officerReady(o)) {
            seen.add(o);
            out.push(o);
        }
    }
    return out;
}

/** 可被普通敌方/中立怪索敌的候选：英雄 + 非工人友军（含雇佣兵）+ 带队官。各模式再按视野/飞行/地形过滤。 */
export function enemyTargetUnits(world) {
    const list = friendlyUnits(world, { hero: true, officer: true, workers: false, mercs: true });
    const escort = world && world.escort;
    if (escort && escort.alive && escort.hp > 0) list.push(escort);
    return list.filter(unit => allyTargetableByEnemy(world, unit));
}

/** 医疗兵/泉水/回春术/国王令的候选（默认含英雄、officer、工人、雇佣兵、AI 盟友）；opts 透传 friendlyUnits。 */
export function healableUnits(world, options = {}) {
    return friendlyUnits(world, options);
}

/** 国王令回血候选：含 officer/工人/雇佣兵/AI 盟友，仍不含英雄（英雄另有回城/治疗手段）。 */
export function kingOrderUnits(world) {
    return friendlyUnits(world, { hero: false, officer: true, workers: true, mercs: true });
}

/**
 * 占点/遗迹/中立市场/佣兵营的己方在场人数：英雄 1 + 范围内 isFieldCombatant 友军（含雇佣兵）。
 * 工人、officer、倒地/死亡不计；边界为 <= radius。不依赖 allies 里是否混入 officer。
 */
export function capturePresence(world, x, y, radius) {
    if (!world) return 0;
    const r = Number(radius) || 0;
    let count = 0;
    for (const unit of world.allies || []) {
        if (!isFieldCombatant(unit)) continue;
        if (Math.hypot(unit.x - x, unit.y - y) <= r) count++;
    }
    if (heroAvailable(world) && Math.hypot(world.hero.x - x, world.hero.y - y) <= r) count++;
    return count;
}
