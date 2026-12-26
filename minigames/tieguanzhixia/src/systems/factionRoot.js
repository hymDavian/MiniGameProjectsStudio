import { ROOT_RULES, BARK_RULES } from '../config/factions/wildwood/mechanics.js';
import { campaignCanWalk } from '../world/campaignNavigation.js';
import { campaignLineOfSight } from '../world/campaignSight.js';
import { scaledTowerDamage } from './factionSpecialization.js';

function isWildwoodPlayer(world) {
    return Boolean(world && world.faction && world.faction.id === 'wildwood');
}

function rootedCount(world) {
    let n = 0;
    if (world.hero && !world.hero.down && world.hero.rooted) n++;
    for (const u of world.allies || []) if (u && u.alive && u.rooted) n++;
    return n;
}

export function setRooted(unit, rooted) {
    if (!unit) return;
    unit.rooted = Boolean(rooted);
    if (unit.rooted) {
        unit.stealthActive = false;
        unit.stealthIdle = 0;
        unit.rootCooldown = 0;
        unit.speed = 0;
        unit.state = unit.state === 'worker' ? unit.state : 'guard';
    } else if (unit._rootSpeedMul) {
        unit.speed = unit._rootSpeedMul;
    }
}

export function uprootWoodlandUnit(unit) {
    if (!unit || !unit.rooted) return;
    setRooted(unit, false);
}

function nearestRootAlly(world, hero, rules) {
    let best = null;
    let bestD = rules.toggleRadius;
    for (const ally of world.allies || []) {
        if (!ally || !ally.alive || !ally.rootCapable) continue;
        if (ally.kind === 'worker') continue;
        const d = Math.hypot(ally.x - hero.x, ally.y - hero.y);
        if (d < bestD) { bestD = d; best = ally; }
    }
    return best;
}

function toggleRootedUnit(world, unit, rules) {
    if (!unit) return '没有可切换的单位。';
    if (unit.rooted) {
        setRooted(unit, false);
        return (unit.kind || '单位') + ' 已拔根恢复机动。';
    }
    if (rootedCount(world) >= rules.maxRootedAllies) return '同时扎根的单位已达上限。';
    if (!campaignCanWalk(world, unit.x, unit.y, unit)) return '脚下地形无法扎根。';
    unit._rootSpeedMul = unit._rootSpeedMul || unit.speed || (unit === world.hero ? 120 : 80);
    setRooted(unit, true);
    if (unit === world.hero && world.hooks && world.hooks.effect) world.hooks.effect('heal', unit, 0.35, 0, { radius: 36 });
    return (unit.kind || (unit === world.hero ? '英雄' : '单位')) + (unit === world.hero ? ' 已扎根，获得林哨射界与自愈。' : ' 已扎根化为林哨。');
}

export function toggleWoodlandRoot(world) {
    if (!isWildwoodPlayer(world)) return '当前阵营无法扎根。';
    const hero = world.hero;
    if (!hero || hero.down) return '英雄无法扎根。';
    const rules = ROOT_RULES;
    const ally = nearestRootAlly(world, hero, rules);
    if (hero.rootCapable) {
        if (hero.rooted) {
            if (ally) return toggleRootedUnit(world, ally, rules);
            setRooted(hero, false);
            return '已拔出根须，恢复机动。';
        }
        if (ally && ally.rooted) return toggleRootedUnit(world, ally, rules);
        return toggleRootedUnit(world, hero, rules);
    }
    if (!ally) return '附近没有可扎根的林之部众。';
    return toggleRootedUnit(world, ally, rules);
}

function towerShot(world, source, rules, dt) {
    source.rootCooldown = Math.max(0, (source.rootCooldown || 0) - dt);
    if (source.rootCooldown > 0) return;
    const range = rules.towerRange + (source.radius || 0);
    let best = null, bestD = range;
    const enemies = world.enemies || [];
    for (const enemy of enemies) {
        if (!enemy || !enemy.alive) continue;
        if (world.mode === 'campaign' && world.hooks && typeof world.hooks.canDamageEnemy === 'function' && !world.hooks.canDamageEnemy(source, enemy)) continue;
        const d = Math.hypot(enemy.x - source.x, enemy.y - source.y);
        if (d >= bestD) continue;
        if (world.mode === 'campaign' && !campaignLineOfSight(world, source.x, source.y, enemy.x, enemy.y)) continue;
        bestD = d;
        best = enemy;
    }
    if (!best) return;
    source.rootCooldown = rules.towerInterval;
    const dmg = scaledTowerDamage(world, rules.towerDamage);
    if (world.hooks && typeof world.hooks.damageEnemy === 'function') world.hooks.damageEnemy(best, dmg, 'tower-hit', source);
    else if (best.health !== undefined) best.health -= dmg;
    else if (best.hp !== undefined) best.hp -= dmg;
}

export function tickWoodlandRoot(world, dt) {
    if (!world || !(dt > 0) || !isWildwoodPlayer(world)) return;
    const rules = ROOT_RULES;
    const rooted = [];
    if (world.hero && !world.hero.down && world.hero.rooted) rooted.push(world.hero);
    for (const u of world.allies || []) if (u && u.alive && u.rooted) rooted.push(u);
    for (const unit of rooted) {
        const maxHp = Number(unit.maxHp || unit.maxHealth) || 1;
        const hpKey = unit.health !== undefined ? 'health' : 'hp';
        if (rules.regenHpPerSecond > 0 && unit[hpKey] < maxHp) {
            unit[hpKey] = Math.min(maxHp, unit[hpKey] + maxHp * rules.regenHpPerSecond * dt);
        }
        towerShot(world, unit, rules, dt);
    }
}

function barkRegenOf(unit) {
    if (!unit || unit.rooted || !unit.barkArmor) return 0;
    const fromUnit = Number(unit.barkArmor.regenHpPerSecond);
    if (fromUnit > 0) return fromUnit;
    return Number(BARK_RULES.regenHpPerSecond) || 0;
}

/** 荆棘护卫树甲回血；扎根单位已由 tickWoodlandRoot 处理，这里跳过。 */
export function tickWoodlandBark(world, dt) {
    if (!world || !(dt > 0) || !isWildwoodPlayer(world)) return;
    for (const unit of world.allies || []) {
        if (!unit || !unit.alive) continue;
        const rate = barkRegenOf(unit);
        if (!(rate > 0)) continue;
        const maxHp = Number(unit.maxHp || unit.maxHealth) || 1;
        const hpKey = unit.health !== undefined ? 'health' : 'hp';
        if (unit[hpKey] < maxHp) unit[hpKey] = Math.min(maxHp, unit[hpKey] + maxHp * rate * dt);
    }
}