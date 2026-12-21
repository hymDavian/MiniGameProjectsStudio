// @ts-check
import { distance2, keyedRng, emit, clamp } from '../shared/index.js';
import { hasAffix, enemyDefinitions } from '../wave/index.js';
import { visual } from './entities.js';
import { flowDirection, onWallDestroyed } from '../fortify/index.js';

const STEERING_DEFAULTS = {
    spawnBand: { leftX: 50, rightX: 1870, topY: 240, bottomY: 900, refluxY: 980 },
    obstacleRepel: 90,
    buildingRepel: 70,
    separationRange: 56,
    obstacleForce: 1.6,
    separationForce: 1.2,
    stuckProbe: 0.8,
    probeFrames: 8,
    stuckFrames: 24,
    blockerRadius: { tower: 40, collector: 44 }
};
function steeringConfig(run) {
    return { ...STEERING_DEFAULTS, ...(run.catalogBalance?.steering || {}) };
}

export function queueExtra(run, entry) {
    run.wave.queue.push({ ...entry, due: run.tick, waveId: run.wave.id, index: run.entitySeq + run.wave.queue.length });
}
/** 读取当前点位环境特性（毒雾/双侧进场等），缺配置时返回空对象。 */
function pointEnvironment(run, catalog) {
    const point = (catalog?.points || []).find(item => item.id === run.pointId);
    return point?.environment || {};
}
/**
 * 开放战场出生带：普通波从左缘竖向区间进场；逆潮（tide）从右缘包抄；
 * 双侧点位（twoSided）敌人左右缘随机渗入；回流（reflux）从底缘随机点后压。
 * 携带显式落点的分裂体继承父级位置。
 */
function spawnBandPoint(run, catalog, entry, index) {
    if (entry.x != null && entry.y != null) return { x: entry.x, y: entry.y };
    const band = steeringConfig(run).spawnBand;
    if (entry.reflux) {
        const rng = keyedRng(run.seed, 'reflux-spawn', run.depth, run.refluxCount || 0, index);
        return { x: Math.round(300 + rng.next() * 1200), y: band.refluxY };
    }
    // 持久实体序号作为随机流键，保证逐个进场时纵向位置在整条缘带内均匀散布。
    const rng = keyedRng(run.seed, 'spawn-band', run.depth, index);
    const py = Math.round(band.topY + rng.next() * (band.bottomY - band.topY));
    if (run.reverseThisBatch) return { x: band.rightX, y: py };
    if (pointEnvironment(run, catalog).twoSided) {
        const side = keyedRng(run.seed, 'spawn-side', run.depth, index).next() < 0.5 ? band.leftX : band.rightX;
        return { x: side, y: py };
    }
    return { x: band.leftX, y: py };
}
export function spawnDue(run, catalog, context) {
    const definitions = enemyDefinitions(catalog);
    const balance = catalog?.balance || {};
    const eliteHpMul = balance.eliteHpMultiplier || 2.2;
    const eliteDmgMul = balance.eliteDamageMultiplier || 1.5;
    const eliteSpdMul = balance.eliteSpeedMultiplier || 1;
    for (let i = 0; i < run.wave.queue.length;) {
        const entry = run.wave.queue[i];
        if (entry.due > run.tick) { i += 1; continue; }
        const object = context.enemies.acquire();
        if (!object) break; // Logical enemies remain queued; the live cap never destroys budget.
        const base = definitions.find(item => (item.kind || item.id) === entry.kind);
        if (!base) throw new Error(`UNKNOWN_ENEMY:${entry.kind}`);
        const elite = Boolean(entry.elite);
        const hp = entry.hpOverride || base.hp * (elite ? eliteHpMul : 1) * (run.modifiers.enemyHp || 1);
        run.entitySeq += 1;
        const baseSpeed = base.speed * (run.modifiers.enemySpeed || 1);
        // 用持久实体序号散布纵向槽位：敌人按节拍逐个进场，局部计数会在每次排空时重置，
        // 导致所有敌人 y 都落在出生带顶部同一槽位（挤在左上角）。
        const point = spawnBandPoint(run, catalog, entry, run.entitySeq);
        Object.assign(object, {
            id: `e:${run.entitySeq}`, kind: entry.kind, assetId: `enemy_${entry.kind}`,
            x: point.x, y: point.y,
            hp, maxHp: hp, elite, shield: (base.shield || 0) * (elite ? eliteHpMul : 1),
            armor: (base.armor || 0) * (run.modifiers.enemyArmor || 1), flying: Boolean(base.flying),
            speed: baseSpeed * (elite ? eliteSpdMul : 1), damage: base.damage * (elite ? eliteDmgMul : 1),
            range: base.range || 42, attackCooldown: base.attackCooldown || 60, cooldown: 0,
            hitTick: -1, attackTick: -1, dying: false, deathAge: 0, bornTick: run.tick,
            waveId: entry.waveId, stuckTicks: 0, lastX: point.x, lastY: point.y,
            thief: Boolean(entry.thief), stolen: false, splitChild: Boolean(entry.splitChild),
            chargeReadyTick: 0, chargeUntil: 0,
            explosion: base.explosion || (entry.kind === 'bomb_spore' ? { radius: 120, damage: 45 } : null), slowUntil: 0, slow: 0, rootUntil: 0
        });
        run.enemies.push(object); run.wave.queue.splice(i, 1);
        run.peakEnemies = Math.max(run.peakEnemies || 0, run.enemies.length);
    }
}
/** 阻挡建筑半径：塔/采集器分组取值，对象自带 blockerRadius 时优先。 */
function blockerRadiusFor(run, obj, cfg) {
    if (Number(obj.blockerRadius) > 0) return obj.blockerRadius;
    if ((run.collectors || []).includes(obj)) return cfg.blockerRadius.collector;
    return cfg.blockerRadius.tower;
}
/** 通用阻挡集合：存活防御塔 + 未封存采集器 + 墙壁；英雄不计入。 */
function blockerList(run) {
    return [
        ...(run.towers || []).filter(t => t.hp > 0),
        ...(run.collectors || []).filter(c => c.hp > 0 && !c.closed),
        ...(run.walls || []).filter(w => w.hp > 0 && w.built !== false)
    ];
}
function attackTarget(run, enemy) {
    const cfg = steeringConfig(run);
    if (enemy.kind === 'bomb_spore') {
        const tower = run.towers.filter(t => t.hp > 0 && distance2(t, enemy) <= 135 ** 2)
            .sort((a, b) => distance2(a, enemy) - distance2(b, enemy))[0];
        if (tower) return tower;
    }
    const heroTarget = () => {
        if (run.zonesEnabled && run.heroPresent && run.hero && !run.hero.resting && run.hero.hp > 0 && Number.isFinite(run.hero.x)) {
            const heroHitDist = Math.max(58, enemy.range || 42);
            if (distance2(run.hero, enemy) <= heroHitDist ** 2) return run.hero;
        }
        return null;
    };
    // 飞行单位忽略地面阻挡，直接压向英雄或法核。
    if (enemy.flying) return heroTarget() || (distance2(run.core, enemy) <= enemy.range ** 2 ? run.core : null);
    let nearest = null;
    let nearestD = Infinity;
    for (const blocker of blockerList(run)) {
        const reach = Math.max(blockerRadiusFor(run, blocker, cfg), enemy.range || 42);
        const d2 = distance2(blocker, enemy);
        if (d2 <= reach ** 2 && d2 < nearestD) { nearest = blocker; nearestD = d2; }
    }
    if (nearest) return nearest;
    return heroTarget() || (distance2(run.core, enemy) <= enemy.range ** 2 ? run.core : null);
}
function steal(run, enemy) {
    if (!enemy.thief || enemy.stolen || run.tick - enemy.bornTick < 1200) return;
    const treasure = run.cargo.treasures[0];
    if (treasure) run.cargo.treasures.shift();
    else {
        const key = Object.keys(run.cargo.materials).sort().find(kind => run.cargo.materials[kind] > 0);
        if (key) run.cargo.materials[key] = Math.max(0, run.cargo.materials[key] - (run.stats.stack || 20));
    }
    enemy.stolen = true; enemy.hp = 0; enemy.escaped = true;
    emit(run, 'CargoStolen', { enemyId: enemy.id });
}
/** 精英冲锋：地面精英周期性短距突进；贴脸、定身、飞行单位不触发。返回冲锋移速倍率。 */
function eliteCharge(run, enemy, rooted) {
    const rule = run.catalogBalance?.eliteCharge;
    const speedMul = rule?.speedMul ?? 1.8;
    if (!rule?.enabled || !enemy.elite || enemy.flying) return 1;
    if (rooted) return run.tick < (enemy.chargeUntil || 0) ? speedMul : 1;
    const distance = Math.hypot((run.core?.x ?? 0) - enemy.x, (run.core?.y ?? 0) - enemy.y);
    if (run.tick >= (enemy.chargeReadyTick || 0) && distance > (rule.minDistance || 300)) {
        enemy.chargeUntil = run.tick + (rule.duration || 90);
        enemy.chargeReadyTick = run.tick + (rule.interval || 480);
    }
    return run.tick < (enemy.chargeUntil || 0) ? speedMul : 1;
}
/** 组合趋核引力、静态岩体斥力、建筑斥力与敌群分离，输出单位趋进方向。 */
function steerDirection(run, enemy, context, cfg) {
    const core = run.core;
    let vx, vy;
    // 有墙时用流场方向替代趋核引力（地面单位）；飞行单位不调用本函数。
    const flow = (run.walls || []).length ? flowDirection(run, enemy.x, enemy.y) : null;
    if (flow) {
        vx = flow.x; vy = flow.y;
    } else {
        vx = core.x - enemy.x;
        vy = core.y - enemy.y;
        const baseLen = Math.hypot(vx, vy) || 1;
        vx /= baseLen; vy /= baseLen;
    }

    for (const obs of run.obstacles || []) {
        const dx = enemy.x - obs.x, dy = enemy.y - obs.y;
        const d = Math.hypot(dx, dy);
        const reach = (obs.radius || 64) + cfg.obstacleRepel;
        if (d > 0.01 && d < reach) {
            const f = 1 - d / reach;
            vx += (dx / d) * f * cfg.obstacleForce;
            vy += (dy / d) * f * cfg.obstacleForce;
        }
    }
    // 阻挡建筑不做绕行排斥：敌人沿趋核直线接近，进入承压半径后停止攻击；
    // 建筑被毁通路打开再继续推进。此处只保留静态岩体的滑绕斥力。
    context.hash.queryRadius(enemy.x, enemy.y, cfg.separationRange, context.candidates);
    for (const other of context.candidates) {
        if (other === enemy || other.hp <= 0 || other.dying) continue;
        const dx = enemy.x - other.x, dy = enemy.y - other.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < cfg.separationRange) {
            const f = 1 - d / cfg.separationRange;
            vx += (dx / d) * f * cfg.separationForce;
            vy += (dy / d) * f * cfg.separationForce;
        }
    }
    if (enemy.stuckTicks > cfg.probeFrames) {
        const side = enemy.stuckTicks % 2 === 0 ? 1 : -1;
        vx += -vy * side * cfg.stuckProbe;
        vy += vx * side * cfg.stuckProbe;
    }
    const vl = Math.hypot(vx, vy) || 1;
    return { x: vx / vl, y: vy / vl };
}
export function moveEnemies(run, context) {
    const cfg = steeringConfig(run);
    for (const enemy of run.enemies) {
        if (enemy.hp <= 0 || enemy.dying) continue;
        steal(run, enemy); if (enemy.hp <= 0) continue;
        enemy.cooldown = Math.max(0, enemy.cooldown - 1);
        const target = attackTarget(run, enemy);
        if (target) {
            if (enemy.cooldown === 0) {
                target.hp = Math.max(0, target.hp - enemy.damage);
                if (target.built !== undefined && target.hp <= 0) target.built = false;
                // 墙壁被摧毁：移出集合并标记流场重算，敌人下一帧自动改道。
                if (target.kind === 'wall' && target.hp <= 0) onWallDestroyed(run, target);
                if (target === run.hero && target.hp <= 0) {
                    target.resting = true;
                    target.restTicks = target.maxRestTicks || 480;
                    target.moving = false;
                    target.patrolX = null;
                    target.patrolY = null;
                    target.patrolPauseTicks = 0;
                    target.anchorId = 'anchor-core';
                    target.zoneId = 'zone-core';
                    const rx = (run.core?.x ?? 1660) - 120;
                    const ry = run.core?.y ?? 560;
                    target.homeX = rx; target.homeY = ry;
                    target.targetX = rx; target.targetY = ry;
                    emit(run, 'HeroExhausted', { heroId: target.id });
                }
                target.hitTick = run.tick; enemy.attackTick = run.tick; enemy.cooldown = enemy.attackCooldown;
                if (enemy.kind === 'bomb_spore') enemy.hp = 0;
            }
            continue;
        }
        // 定身（rootUntil）：位移归零，但上方 attackTarget 判定仍执行，敌人可原地攻击近处墙/塔。
        const rooted = run.tick < (enemy.rootUntil || 0);
        const slow = run.tick < enemy.slowUntil ? 1 - enemy.slow : 1;
        const riftStabilized = run.mapMechanic?.kind === 'rift_stabilizer' && (run.mapMechanic.activeTicks || 0) > 0 ? 0.85 : 1;
        const chargeMul = eliteCharge(run, enemy, rooted);
        const movement = rooted ? 0 : enemy.speed * slow * riftStabilized * chargeMul / 60;
        let dir;
        if (enemy.flying) {
            const dx = run.core.x - enemy.x, dy = run.core.y - enemy.y;
            const l = Math.hypot(dx, dy) || 1;
            dir = { x: dx / l, y: dy / l };
        } else {
            dir = steerDirection(run, enemy, context, cfg);
        }
        enemy.x = clamp(enemy.x + dir.x * movement, 20, 1900);
        enemy.y = clamp(enemy.y + dir.y * movement, 120, 1000);
        const moved = Math.hypot(enemy.x - enemy.lastX, enemy.y - enemy.lastY);
        enemy.stuckTicks = moved < movement * 0.25 ? (enemy.stuckTicks || 0) + 1 : 0;
        if (enemy.stuckTicks > cfg.stuckFrames) {
            const dx = run.core.x - enemy.x, dy = run.core.y - enemy.y;
            const l = Math.hypot(dx, dy) || 1;
            enemy.x = clamp(enemy.x + dx / l * movement, 20, 1900);
            enemy.y = clamp(enemy.y + dy / l * movement, 120, 1000);
            enemy.stuckTicks = 0;
        }
        enemy.lastX = enemy.x; enemy.lastY = enemy.y;
    }
    context.hash.clear();
    for (const enemy of run.enemies) if (enemy.hp > 0 && !enemy.dying) context.hash.insert(enemy.x, enemy.y, enemy);
}
function explode(run, context, enemy) {
    if (!enemy.explosion || enemy.escaped) return;
    const config = typeof enemy.explosion === 'object' ? enemy.explosion : { radius: 120, damage: 45 };
    const targets = [...run.towers, ...run.collectors, run.core];
    if (run.zonesEnabled && run.heroPresent && run.hero && !run.hero.resting && run.hero.hp > 0) targets.push(run.hero);
    for (const target of targets) {
        if (target.hp > 0 && distance2(target, enemy) <= config.radius ** 2) {
            target.hp = Math.max(0, target.hp - config.damage); target.hitTick = run.tick;
            if (target === run.hero && target.hp <= 0) {
                target.resting = true;
                target.restTicks = target.maxRestTicks || 480;
                target.moving = false;
                target.patrolX = null;
                target.patrolY = null;
                target.patrolPauseTicks = 0;
                target.anchorId = 'anchor-core';
                target.zoneId = 'zone-core';
                const rx = (run.core?.x ?? 1660) - 120;
                const ry = run.core?.y ?? 560;
                target.homeX = rx; target.homeY = ry;
                target.targetX = rx; target.targetY = ry;
                emit(run, 'HeroExhausted', { heroId: target.id });
            }
        }
    }
    visual(run, context, 'blast', enemy, config.radius);
}
export function resolveDeaths(run, catalog, context) {
    for (let i = run.enemies.length - 1; i >= 0; i -= 1) {
        const enemy = run.enemies[i];
        if (enemy.hp > 0) continue;
        if (!enemy.dying) {
            enemy.dying = true; enemy.deathAge = 0; run.kills += Number(!enemy.escaped);
            explode(run, context, enemy);
            if (!enemy.escaped) {
                const definition = enemyDefinitions(catalog).find(item => (item.kind || item.id) === enemy.kind);
                const drops = definition?.drops || {};
                const killYield = run.modifiers.killYield || 1;
                const scavenger = hasAffix(run, 'scavenger');
                for (const [mat, amount] of Object.entries(drops)) {
                    const gained = Math.ceil(amount * killYield * (scavenger ? 1.15 : 1));
                    if (mat === 'herb') run.cargo.materials.herb = (run.cargo.materials.herb || 0) + gained;
                    else run.temporary[mat] = (run.temporary[mat] || 0) + gained;
                }
                if (scavenger) run.cargo.materials.metal = (run.cargo.materials.metal || 0) + 1;
                const killer = run.towers.find(tower => tower.id === enemy.lastHitSource && tower.hp > 0);
                if (killer) killer.hp = Math.min(killer.maxHp, killer.hp + (run.modifiers.killHeal || 0));
                if (hasAffix(run, 'overgrowth') && !enemy.splitChild) {
                    for (let n = 0; n < 2; n += 1) queueExtra(run, {
                        kind: enemy.kind, x: enemy.x + n * 8, y: enemy.y, hpOverride: enemy.maxHp * .3, splitChild: true
                    });
                }
            }
            visual(run, context, 'death', enemy, enemy.elite ? 35 : 20);
        }
        enemy.deathAge += 1;
        if (enemy.deathAge >= 18) { run.enemies.splice(i, 1); context.enemies.release(enemy); }
    }
}
export function stepEnvironment(run, catalog) {
    const mechanic = run.mapMechanic;
    if (mechanic) {
        if (mechanic.activeTicks > 0) mechanic.activeTicks -= 1;
        if (mechanic.cooldownTicks > 0) mechanic.cooldownTicks -= 1;
    }
    const point = catalog.points.find(item => item.id === run.pointId);
    const forestPurified = mechanic?.kind === 'forest_purify' && (mechanic.activeTicks || 0) > 0;
    const riftStabilized = mechanic?.kind === 'rift_stabilizer' && (mechanic.activeTicks || 0) > 0;
    const poison = forestPurified ? 0 : (point.environment?.poisonDps || 0);
    if (poison) for (const tower of run.towers) tower.hp = Math.max(0, tower.hp - poison / 60);
    if (hasAffix(run, 'corrosion') && run.tick % 480 === 0) {
        const live = run.towers.filter(t => t.hp > 0).sort((a, b) => String(a.id).localeCompare(String(b.id), 'en'));
        if (live.length) {
            const rng = keyedRng(run.seed, 'corrosion', run.depth, Math.floor(run.tick / 480));
            const tower = live[rng.int(live.length)]; tower.corrosion = Math.min(.4, (tower.corrosion || 0) + .08);
        }
    }
    if (hasAffix(run, 'reflux') && !riftStabilized && run.tick - run.wave.startedTick > 0 && (run.tick - run.wave.startedTick) % 720 === 0 && !run.wave.completed) {
        run.refluxCount = (run.refluxCount || 0) + 1;
        queueExtra(run, { kind: 'bone_walker', reflux: true });
    }
}
