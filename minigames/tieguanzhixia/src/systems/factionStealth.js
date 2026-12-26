import { STEALTH_RULES } from '../config/factions/wildwood/mechanics.js';
import { campaignLineOfSight } from '../world/campaignSight.js';

export function isWildwoodPlayer(world) {
    return Boolean(world && world.faction && world.faction.id === 'wildwood');
}

/** 战役浓雾关，或随机战夜雾密林地貌。 */
export function woodlandNightActive(world) {
    if (!world) return false;
    if (world.level && world.level.fog === 'dense') return true;
    const biome = (world.options && world.options.biome)
        || (world.mapMeta && (world.mapMeta.biomeId || world.mapMeta.biome))
        || '';
    return biome === 'nightfog';
}

export function stealthIdleNeed(world, unit) {
    const rules = STEALTH_RULES;
    const base = unit && world && unit === world.hero ? rules.heroIdleSeconds : rules.idleSeconds;
    const mul = woodlandNightActive(world) ? (Number(rules.nightIdleMul) || 1) : 1;
    return Math.max(0.4, base * mul);
}

export function applyWoodlandHeroTraits(heroObj, heroDef) {
    if (!heroObj || !heroDef) return;
    if (heroDef.stealthCapable) heroObj.stealthCapable = true;
    if (heroDef.rootCapable) heroObj.rootCapable = true;
    heroObj.stealthIdle = 0;
    heroObj.stealthActive = false;
    heroObj.stealthRevealTimer = 0;
    heroObj.stealthRevealed = false;
    heroObj.rooted = false;
}

export function applyWoodlandUnitFields(unit, type) {
    if (!unit || !type) return;
    if (type.stealthCapable) unit.stealthCapable = true;
    if (type.rootCapable) unit.rootCapable = true;
    if (type.detectStealth) unit.detectStealth = true;
    if (type.barkArmor && typeof type.barkArmor === 'object') unit.barkArmor = Object.assign({}, type.barkArmor);
    unit.stealthIdle = 0;
    unit.stealthActive = false;
    unit.stealthRevealTimer = 0;
    unit.stealthRevealed = false;
    unit.rooted = false;
}

function stealthEligible(world, unit) {
    if (!unit || unit.alive === false) return false;
    if (unit.rooted) return false;
    if (!isWildwoodPlayer(world)) return false;
    return unit.stealthCapable === true;
}

function unitDisplaced(unit, prevX, prevY) {
    return Math.hypot((unit.x || 0) - prevX, (unit.y || 0) - prevY) > 0.45;
}

/** 仅移动、出手、受击会打断隐身蓄力；待命且攻击冷却为 0 不算交战。 */
function breaksStealthIdle(world, unit, prevX, prevY) {
    if (!unit) return true;
    if (unit.hurtTime > 0.05) return true;
    if (unit.state === 'attack') return true;
    if (unit.state === 'march') return true;
    if (world && world.hero === unit && unit.moving) return true;
    if (unitDisplaced(unit, prevX, prevY)) return true;
    return false;
}

function cellReach(world) {
    const fog = world && world.fog;
    return (fog && fog.cell) || 48;
}

function detectorSeesTarget(world, detector, target) {
    if (!detector || !target || detector.alive === false) return false;
    if (!detector.detectStealth) return false;
    const radius = (Number(detector.visionBonus) || 0) + 3;
    const reach = radius * cellReach(world);
    if (Math.hypot((detector.x || 0) - (target.x || 0), (detector.y || 0) - (target.y || 0)) > reach) return false;
    if (world.mode === 'campaign' && typeof campaignLineOfSight === 'function') {
        return campaignLineOfSight(world, detector.x, detector.y, target.x, target.y);
    }
    return true;
}

export function enemyDetectsStealthUnit(world, unit) {
    for (const enemy of world.enemies || []) {
        if (detectorSeesTarget(world, enemy, unit)) return true;
    }
    return false;
}

export function allyTargetableByEnemy(world, unit) {
    if (!unit || unit.alive === false) return false;
    if (!stealthEligible(world, unit)) return true;
    if (unit.rooted) return true;
    if ((unit.stealthRevealTimer || 0) > 0 || unit.stealthRevealed) return true;
    if (!unit.stealthActive) return true;
    if (enemyDetectsStealthUnit(world, unit)) return true;
    return false;
}

export function revealWoodlandUnit(world, unit, seconds) {
    if (!unit || !stealthEligible(world, unit)) return;
    const rules = STEALTH_RULES;
    const reveal = Number(seconds) > 0 ? Number(seconds) : rules.revealOnAttackSeconds;
    unit.stealthActive = false;
    unit.stealthIdle = 0;
    unit.stealthRevealTimer = Math.max(unit.stealthRevealTimer || 0, reveal);
    unit.stealthRevealed = true;
}

export function tickWoodlandStealth(world, dt) {
    if (!world || !(dt > 0) || !isWildwoodPlayer(world)) return;
    const units = [];
    if (world.hero && world.hero.stealthCapable) units.push(world.hero);
    for (const ally of world.allies || []) {
        if (ally && ally.alive && ally.stealthCapable) units.push(ally);
    }
    for (const unit of units) {
        const prevX = unit._stealthPrevX !== undefined ? unit._stealthPrevX : (unit.x || 0);
        const prevY = unit._stealthPrevY !== undefined ? unit._stealthPrevY : (unit.y || 0);
        unit.stealthRevealTimer = Math.max(0, (unit.stealthRevealTimer || 0) - dt);
        if (unit.stealthRevealTimer <= 0) unit.stealthRevealed = false;
        if (unit.rooted) { unit.stealthActive = false; unit.stealthIdle = 0; continue; }
        const need = stealthIdleNeed(world, unit);
        if (breaksStealthIdle(world, unit, prevX, prevY)) {
            unit.stealthActive = false;
            unit.stealthIdle = 0;
        } else {
            unit.stealthIdle = (unit.stealthIdle || 0) + dt;
            if (unit.stealthIdle >= need) unit.stealthActive = true;
        }
        unit._stealthPrevX = unit.x || 0;
        unit._stealthPrevY = unit.y || 0;
        if (unit.stealthActive && enemyDetectsStealthUnit(world, unit)) {
            unit.stealthRevealed = true;
            unit.stealthActive = false;
            unit.stealthIdle = 0;
        }
    }
}