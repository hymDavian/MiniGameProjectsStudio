import { FIELD_TRAP_RULES } from '../config/campaign.js';
import { campaignCanWalk } from '../world/campaignNavigation.js';
import { payPlayerResources, playerAffordable, playerShortageText } from './vaultCore.js';
import { damageCampaignAlly, zoneTargets } from './combatStatusCore.js';

function walkableSpot(world, x, y) {
    if (campaignCanWalk(world, x, y)) return { x, y };
    for (let r = 40; r <= 280; r += 40) {
        for (let i = 0; i < 12; i++) {
            const a = i / 12 * Math.PI * 2;
            const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
            if (campaignCanWalk(world, px, py)) return { x: px, y: py };
        }
    }
    return { x, y };
}

function findStructure(world, kind) {
    return (world.structures || []).find(item => item.kind === kind && item.alive);
}

export function spawnFieldTrap(world, x, y, team, opts = {}) {
    if (!world) return null;
    const base = team === 'player' ? FIELD_TRAP_RULES.playerMine : FIELD_TRAP_RULES.enemyTrap;
    const spot = walkableSpot(world, x, y);
    const trap = {
        id: 'trap:' + (++world.serial),
        x: spot.x, y: spot.y,
        team, alive: true, armed: true,
        radius: opts.radius || base.radius,
        trigger: opts.trigger || base.triggerRadius,
        damage: opts.damage || base.damage,
        sourceId: opts.sourceId || '',
    };
    if (!world.fieldTraps) world.fieldTraps = [];
    world.fieldTraps.push(trap);
    return trap;
}

export function initializeFieldTraps(world, level) {
    world.fieldTraps = [];
    if (!world || !level || !level.fieldTraps) return;
    const spec = level.fieldTraps;
    const anchorKind = spec.anchor || 'outpost';
    let ax = Number(spec.x), ay = Number(spec.y);
    if (!Number.isFinite(ax) || !Number.isFinite(ay)) {
        const anchor = findStructure(world, anchorKind) || findStructure(world, 'nest') || findStructure(world, 'keep');
        if (anchor) { ax = anchor.x; ay = anchor.y; }
        else { ax = world.hero ? world.hero.x + 320 : 1200; ay = world.hero ? world.hero.y : 1600; }
    }
    const count = Math.max(0, Math.floor(Number(spec.count) || 4));
    const ring = Math.max(80, Number(spec.ring) || 180);
    const team = spec.team === 'player' ? 'player' : 'enemy';
    const damage = Number(spec.damage) || FIELD_TRAP_RULES.enemyTrap.damage;
    for (let i = 0; i < count; i++) {
        const angle = (i / Math.max(1, count)) * Math.PI * 2 + 0.4;
        spawnFieldTrap(world, ax + Math.cos(angle) * ring, ay + Math.sin(angle) * ring * 0.55, team, { damage });
    }
}

function engineerActiveMines(world, engineer) {
    return (world.fieldTraps || []).filter(t => t.alive && t.team === 'player' && t.sourceId === engineer.id).length;
}

function nearestEnemyTrap(world, engineer, radius) {
    let best = null, bestD = radius;
    for (const trap of world.fieldTraps || []) {
        if (!trap.alive || trap.team !== 'enemy' || !trap.armed) continue;
        const d = Math.hypot(trap.x - engineer.x, trap.y - engineer.y);
        if (d < bestD) { bestD = d; best = trap; }
    }
    return best;
}

function engineerIdle(world, unit) {
    return unit.state !== 'attack' && unit.hurtTime <= 0 && !unit.disarmTarget;
}

/** 工程师拆敌方地雷 / 间歇性布雷（仅在可走格、脱战且资源足够时）。 */
export function stepEngineerTrapWork(world, dt) {
    if (!world || !(dt > 0)) return { laid: 0, disarmed: 0 };
    let laid = 0, disarmed = 0;
    for (const eng of world.allies || []) {
        if (!eng.alive || (!eng.mineLayer && !eng.trapDisarm)) continue;
        const disarmRule = eng.trapDisarm;
        const layRule = eng.mineLayer;
        if (disarmRule && disarmRule.radius > 0) {
            const trap = eng.disarmTarget && eng.disarmTarget.alive ? eng.disarmTarget : nearestEnemyTrap(world, eng, disarmRule.radius);
            if (trap) {
                if (eng.disarmTarget !== trap) {
                    eng.disarmTarget = trap;
                    eng.disarmRemaining = disarmRule.seconds;
                }
                eng.disarmRemaining -= dt;
                if (eng.disarmRemaining <= 0) {
                    trap.alive = false; trap.armed = false;
                    eng.disarmTarget = null;
                    eng.disarmRemaining = 0;
                    disarmed++;
                    if (world.hooks && world.hooks.effect) world.hooks.effect('trap', trap, 0.35, 0);
                }
                continue;
            }
            eng.disarmTarget = null;
            eng.disarmRemaining = 0;
        }
        if (!layRule || !engineerIdle(world, eng)) {
            eng.layTimer = 0;
            continue;
        }
        eng.layCooldown = Math.max(0, (eng.layCooldown || 0) - dt);
        if (eng.layCooldown > 0) continue;
        if (engineerActiveMines(world, eng) >= (layRule.maxActive || FIELD_TRAP_RULES.playerMine.maxPerEngineer)) continue;
        if (!campaignCanWalk(world, eng.x, eng.y, eng)) continue;
        const cost = layRule.cost || FIELD_TRAP_RULES.playerMine.cost;
        if (!playerAffordable(world, cost)) {
            if (!eng.mineWarned) {
                eng.mineWarned = true;
                world.feedback = (eng.name || '工兵') + '布雷缺材料：' + playerShortageText(world, cost);
            }
            continue;
        }
        eng.layTimer = (eng.layTimer || 0) + dt;
        const need = layRule.laySeconds || FIELD_TRAP_RULES.playerMine.laySeconds;
        if (eng.layTimer < need) continue;
        payPlayerResources(world, cost);
        eng.layTimer = 0;
        eng.layCooldown = layRule.interval || FIELD_TRAP_RULES.playerMine.interval;
        eng.mineWarned = false;
        const mul = layRule.damageMul || 1;
        const base = FIELD_TRAP_RULES.playerMine.damage * mul;
        spawnFieldTrap(world, eng.x, eng.y, 'player', {
            sourceId: eng.id,
            damage: base,
        });
        laid++;
        if (world.hooks && world.hooks.effect) world.hooks.effect('trap', eng, 0.4, 0);
    }
    return { laid, disarmed };
}

function hurtEnemyTrapTarget(world, target, damage) {
    if (!target || !(damage > 0)) return;
    if (target === world.hero) {
        if (target.down) return;
        world.hooks.damageHero(damage);
        return;
    }
    if (target.hp !== undefined) damageCampaignAlly(world, target, damage);
}

/** 地雷触发：敌方雷伤己方战斗单位；己方雷伤敌军。 */
export function tickFieldTraps(world, dt) {
    if (!world || !(dt > 0)) return 0;
    let triggers = 0;
    const list = world.fieldTraps || [];
    for (let i = list.length - 1; i >= 0; i--) {
        const trap = list[i];
        if (!trap || !trap.alive || !trap.armed) continue;
        const r = trap.trigger || trap.radius || 22;
        if (trap.team === 'enemy') {
            for (const target of zoneTargets(world)) {
                if (Math.hypot(target.x - trap.x, target.y - trap.y) > r) continue;
                hurtEnemyTrapTarget(world, target, trap.damage);
                trap.alive = false; trap.armed = false;
                triggers++;
                if (world.hooks && world.hooks.effect) world.hooks.effect('trap', trap, 0.5, trap.damage);
                break;
            }
        } else {
            for (const enemy of world.enemies || []) {
                if (!enemy.alive || enemy.flying) continue;
                if (Math.hypot(enemy.x - trap.x, enemy.y - trap.y) > r) continue;
                world.hooks.damageEnemy(enemy, trap.damage, 'trap-hit');
                if (enemy.alive === false) world.stats.kills++;
                trap.alive = false; trap.armed = false;
                triggers++;
                if (world.hooks && world.hooks.effect) world.hooks.effect('trap', trap, 0.5, trap.damage);
                break;
            }
        }
        if (!trap.alive) list.splice(i, 1);
    }
    return triggers;
}