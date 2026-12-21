import { topDownVelocity } from '../components/controls/GameControls.js';
import { canStand, moveWithinMap } from '../world/sceneMap.js';
import { campaignCanWalk, campaignCliffAt, campaignRushAt, campaignTreeAt } from '../world/campaignNavigation.js';
import { CLIFF_RULES } from '../config/campaign.js';

// 仅限制数值积分、碰撞采样和视觉队列的工作量，不提供第二套玩法数值。
const TICK_SECONDS = 1 / 60;
const MAX_TICKS = 240;
const COLLISION_STEP = 8;
const MAX_MOVE_SAMPLES = 64;
const MAX_SIGHT_SAMPLES = 128;
const MAX_EFFECTS = 48;
const MAX_RETURN_POINTS = 4096;
const EPSILON = 0.000001;
const ACTIONS = ['shield', 'dash', 'recall'];
// 清野演练不传战役英雄配置，仍完整沿用铁卫技能；输入槽不随英雄改变。
const DEFAULT_PRIMARY_SKILL = { kind: 'shield', name: '盾击', rangeMul: 1 };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const remaining = (value, dt) => Math.max(0, value - dt);
const finite = value => typeof value === 'number' && Number.isFinite(value);

/** 返回战斗切片；map、input、distance、elapsed、feedback 仍归宿主世界持有。 */
export function createCombatState(config, map = null) {
    const spawn = map && map.player && map.player.transform;
    const x = spawn ? spawn.x : 0;
    const y = spawn ? spawn.y : 0;
    // 必须读完整文档：logic-only 出生标记不一定进入可见 map.nodes。
    const nodes = map && map.document && Array.isArray(map.document.nodes) ? map.document.nodes : [];
    const enemies = nodes.filter(node => {
        const tags = node.gameplay && node.gameplay.tags;
        const t = node.transform;
        return Array.isArray(tags) && tags.includes('wild_spawn') && t && finite(t.x) && finite(t.y);
    }).map(node => ({
        id: `wild:${node.id == null ? `${node.transform.x},${node.transform.y}` : node.id}`,
        x: node.transform.x, y: node.transform.y,
        homeX: node.transform.x, homeY: node.transform.y,
        health: config.beastHealth, maxHealth: config.beastHealth,
        alive: true, mode: 'idle', stunRemaining: 0, hurtTime: 0,
        // 仅作呈现半径；命中距离统一按中心点与配置射程判定。
        radius: config.beastAttackRange / 2,
        facing: { x: 1, y: 0 }, attack: null, attackCooldown: 0,
        returnTrail: [{ x: node.transform.x, y: node.transform.y }],
    }));
    return {
        hero: {
            id: config.heroId || 'guard', name: config.heroName || '铁卫·赫兰',
            primarySkill: Object.assign({}, DEFAULT_PRIMARY_SKILL, config.heroSkill),
            x, y, spawnX: x, spawnY: y, facing: { x: 1, y: 0 }, moving: false,
            health: config.heroHealth, maxHealth: config.heroHealth,
            down: false, respawnRemaining: 0, hurtTime: 0,
            recallRemaining: 0, recallEffectId: null, dashRemaining: 0,
            dashX: 0, dashY: 0, attack: null, attackCooldown: 0,
            disengageRemaining: 0,
        },
        enemies,
        combat: {
            kills: 0, goalKills: enemies.length, normalHits: 0, shieldHits: 0,
            skillHits: 0, arrowHits: 0, ashHits: 0,
            damageDealt: 0, damageTaken: 0, deaths: 0, revives: 0, recalls: 0, serial: 0,
        },
        // 下标固定为 shield / dash / recall，不再包含 banner。
        cooldowns: [0, 0, 0], casts: [0, 0, 0], effects: [],
        steps: [false, false, false, false], complete: false,
    };
}

function effect(world, kind, unit, duration, damage = 0, extra = {}) {
    const item = {
        id: ++world.combat.serial, kind, x: unit.x, y: unit.y,
        life: duration, duration, damage, ...extra,
    };
    world.effects.push(item);
    if (world.effects.length > MAX_EFFECTS) world.effects.splice(0, world.effects.length - MAX_EFFECTS);
    return item.id;
}

function advanceTimers(world, dt) {
    for (let i = 0; i < ACTIONS.length; i++) world.cooldowns[i] = remaining(world.cooldowns[i], dt);
    const hero = world.hero;
    hero.hurtTime = remaining(hero.hurtTime, dt);
    hero.attackCooldown = remaining(hero.attackCooldown, dt);
    hero.disengageRemaining = remaining(hero.disengageRemaining, dt);
    for (const enemy of world.enemies) {
        enemy.hurtTime = remaining(enemy.hurtTime, dt);
        enemy.attackCooldown = remaining(enemy.attackCooldown, dt);
    }
    for (let i = world.effects.length - 1; i >= 0; i--) {
        world.effects[i].life = remaining(world.effects[i].life, dt);
        if (world.effects[i].life <= EPSILON) world.effects.splice(i, 1);
    }
}

// 所有位移（包含冲刺、击退、返位）仍交给现有地图碰撞；极端 dt/配置也不无限采样。
function rememberPoint(trail, unit) {
    const last = trail[trail.length - 1];
    if (last && distance(last, unit) <= EPSILON) return true;
    if (trail.length >= MAX_RETURN_POINTS) return false;
    trail.push({ x: unit.x, y: unit.y });
    return true;
}

function move(map, unit, dx, dy, trail = null) {
    if (!map || !finite(dx) || !finite(dy)) return 0;
    const length = Math.hypot(dx, dy);
    if (length <= EPSILON) return 0;
    const scale = Math.min(1, COLLISION_STEP * MAX_MOVE_SAMPLES / length);
    const x = unit.x, y = unit.y;
    if (!trail) {
        moveWithinMap(map, unit, dx * scale, dy * scale);
    } else {
        // 只记录实际走通的轴向小段，返位可逆序走回，不搜索地图或生成绕障路线。
        const samples = Math.max(1, Math.ceil(length * scale / COLLISION_STEP));
        if (!rememberPoint(trail, unit)) return 0;
        for (let i = 0; i < samples; i++) {
            if (trail.length >= MAX_RETURN_POINTS) break;
            moveWithinMap(map, unit, dx * scale / samples, 0);
            rememberPoint(trail, unit);
            if (trail.length >= MAX_RETURN_POINTS) break;
            moveWithinMap(map, unit, 0, dy * scale / samples);
            rememberPoint(trail, unit);
        }
    }
    return Math.hypot(unit.x - x, unit.y - y);
}

// 短距离可达检查，防止隔着建筑近战；不承担绕障寻路。
function clearPath(map, a, b) {
    if (!map) return false;
    const samples = Math.max(1, Math.ceil(distance(a, b) / COLLISION_STEP));
    if (samples > MAX_SIGHT_SAMPLES) return false;
    for (let i = 1; i <= samples; i++) {
        const t = i / samples;
        if (!canStand(map, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
    }
    return true;
}

function face(unit, dx, dy) {
    const length = Math.hypot(dx, dy);
    if (length > EPSILON) {
        unit.facing.x = dx / length;
        unit.facing.y = dy / length;
    }
}

function cancelRecall(world, config, message) {
    const hero = world.hero;
    if (hero.recallRemaining <= 0) return;
    hero.recallRemaining = 0;
    const index = world.effects.findIndex(item => item.id === hero.recallEffectId);
    if (index !== -1) world.effects.splice(index, 1);
    hero.recallEffectId = null;
    effect(world, 'recall-interrupt', hero, config.heroAttackDuration);
    world.feedback = message;
}

function resetHeroAtSpawn(world, config) {
    const hero = world.hero;
    hero.x = hero.spawnX;
    hero.y = hero.spawnY;
    hero.health = config.heroHealth;
    hero.maxHealth = config.heroHealth;
    hero.moving = false;
    hero.down = false;
    hero.respawnRemaining = 0;
    hero.hurtTime = 0;
    hero.recallRemaining = 0;
    hero.recallEffectId = null;
    hero.dashRemaining = 0;
    hero.dashX = 0;
    hero.dashY = 0;
    hero.attack = null;
    hero.attackCooldown = 0;
    hero.disengageRemaining = 0;
    // 技能冷却、统计与已死亡野怪均保留；重开由 createCombatState 全量重置。
}

function canHitEnemy(world, enemy) {
    return !world.hooks || !world.hooks.canDamageEnemy || world.hooks.canDamageEnemy(world.hero, enemy);
}
function damageEnemy(world, enemy, amount, kind, config, source = world.hero) {
    if (!enemy.alive || amount <= 0) return false;
    if (world.hooks && world.hooks.canDamageEnemy && !world.hooks.canDamageEnemy(source, enemy)) return false;
    const scale = world.hooks && world.hooks.enemyDamageScale ? world.hooks.enemyDamageScale(source, enemy) : 1;
    const damage = Math.min(enemy.health, amount * scale);
    if (world.lastTerrainHit) { world.lastTerrainHit.base = amount; world.lastTerrainHit.damage = damage; }
    if (damage <= 0) return false;
    enemy.health = Math.max(0, enemy.health - damage);
    enemy.hurtTime = config.heroAttackDuration;
    world.hero.disengageRemaining = config.recallDisengageSeconds;
    world.combat.damageDealt += damage;
    if (kind === 'normal-hit') world.combat.normalHits++;
    if (kind === 'shield-hit') world.combat.shieldHits++;
    if (kind === 'arrow-hit') world.combat.arrowHits++;
    if (kind === 'ash-hit') world.combat.ashHits++;
    if (kind === 'shield-hit' || kind === 'arrow-hit' || kind === 'ash-hit') world.combat.skillHits++;
    effect(world, kind, enemy, config.heroAttackDuration, damage);
    if (enemy.health <= 0) {
        // alive 门闩保证多个技能/攻击同帧也只记一次击杀。
        enemy.alive = false;
        enemy.mode = 'dead';
        enemy.attack = null;
        enemy.stunRemaining = 0;
        world.combat.kills++;
        if (world.hooks && world.hooks.onEnemyDefeated) world.hooks.onEnemyDefeated(enemy, source);
        effect(world, 'enemy-death', enemy, config.beastAttackDuration);
        world.feedback = world.mode === 'random' ? '击败一名敌兵。' : `击败野怪，已清理 ${world.combat.kills}/${world.combat.goalKills}。`;
    }
    return true;
}

export function applyDamageToEnemy(world, enemy, amount, kind, config, source = world.hero) {
    return damageEnemy(world, enemy, amount, kind, config, source);
}

export function applyDamageToHero(world, amount, config) {
    damageHero(world, amount, config);
}

export function spawnEffect(world, kind, unit, duration, damage = 0, extra = {}) {
    return effect(world, kind, unit, duration, damage, extra);
}

function damageHero(world, amount, config) {
    const hero = world.hero;
    if (hero.down || amount <= 0) return;
    const damage = Math.min(hero.health, amount);
    if (damage <= 0) return;
    cancelRecall(world, config, '受到攻击，回城补给已中断。');
    hero.health = Math.max(0, hero.health - damage);
    hero.hurtTime = config.beastAttackDuration;
    hero.disengageRemaining = config.recallDisengageSeconds;
    world.combat.damageTaken += damage;
    effect(world, 'hurt', hero, config.beastAttackDuration, damage);
    if (hero.health > 0) return;
    hero.down = true;
    hero.moving = false;
    hero.respawnRemaining = config.heroRespawnSeconds;
    hero.attack = null;
    hero.dashRemaining = 0;
    hero.dashX = 0;
    hero.dashY = 0;
    world.combat.deaths++;
    effect(world, 'down', hero, config.beastAttackDuration);
    world.feedback = `${hero.name}倒地，${config.heroRespawnSeconds} 秒后自动回城复活，不判定失败。`;
}

function castShield(world, config) {
    const hero = world.hero;
    hero.attack = null;
    effect(world, 'shield', hero, config.heroAttackDuration, 0, {
        facingX: hero.facing.x, facingY: hero.facing.y, range: config.shieldRange,
        arcDegrees: config.shieldArcDegrees,
    });
    let hits = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        const dx = enemy.x - hero.x, dy = enemy.y - hero.y;
        const length = Math.hypot(dx, dy);
        if (length > config.shieldRange) continue;
        const halfAngleCos = Math.cos(config.shieldArcDegrees * Math.PI / 360);
        if (length > EPSILON && (dx * hero.facing.x + dy * hero.facing.y) / length < halfAngleCos) continue;
        if (!clearPath(world.map, hero, enemy)) continue;
        if (!damageEnemy(world, enemy, config.shieldDamage, 'shield-hit', config)) continue;
        hits++;
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        enemy.stunRemaining = Math.max(enemy.stunRemaining, config.shieldStun);
        enemy.attack = null;
        const nx = length > EPSILON ? dx / length : hero.facing.x;
        const ny = length > EPSILON ? dy / length : hero.facing.y;
        if ((world.mode === 'campaign' || world.mode === 'random') && enemy.external) {
            // 击退与行军使用同一水域限制，不能把敌人推出桥面后永远留在深水。
            const samples = Math.max(1, Math.ceil(Math.abs(config.shieldKnockback) / COLLISION_STEP));
            const stepX = nx * config.shieldKnockback / samples, stepY = ny * config.shieldKnockback / samples;
            for (let i = 0; i < samples; i++) {
                const x = enemy.x + stepX, y = enemy.y + stepY;
                if (!campaignCanWalk(world, x, y)) break;
                enemy.x = x; enemy.y = y;
            }
            enemy.navigationRoute = null;
        } else {
            move(world.map, enemy, nx * config.shieldKnockback, ny * config.shieldKnockback, enemy.returnTrail);
        }
    }
    world.feedback = hits > 0 ? (world.mode === 'random' ? `盾击命中 ${hits} 名敌兵，造成伤害并眩晕、击退存活目标。` : `盾击命中 ${hits} 只野怪，造成伤害并眩晕、击退存活目标。`) : (world.mode === 'random' ? '盾击挥空，请面向近身敌兵。' : '盾击挥空，请面向近身野怪。');
}

// 穿透箭只沿当前朝向飞行；截在第一个地图阻挡前，命中与轨迹使用同一长度。
function skillRayRange(world, range) {
    if (!world.map) return 0;
    const hero = world.hero;
    const samples = Math.min(MAX_SIGHT_SAMPLES, Math.ceil(range / COLLISION_STEP));
    let clearRange = 0;
    for (let i = 1; i <= samples; i++) {
        const length = Math.min(range, i * COLLISION_STEP);
        if (!canStand(world.map, hero.x + hero.facing.x * length, hero.y + hero.facing.y * length)) break;
        clearRange = length;
    }
    return clearRange;
}

function castPiercingArrow(world, config, skill) {
    const hero = world.hero;
    hero.attack = null;
    const range = skillRayRange(world, config.shieldRange * skill.rangeMul);
    const halfWidth = config.shieldRange * skill.halfWidthMul;
    effect(world, 'piercing-arrow', hero, config.heroAttackDuration, 0, {
        facingX: hero.facing.x, facingY: hero.facing.y, range, halfWidth,
    });
    let hits = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        const dx = enemy.x - hero.x, dy = enemy.y - hero.y;
        const along = dx * hero.facing.x + dy * hero.facing.y;
        const across = Math.abs(dx * hero.facing.y - dy * hero.facing.x);
        if (along < 0 || along > range || across > halfWidth) continue;
        if (!clearPath(world.map, hero, enemy)) continue;
        if (damageEnemy(world, enemy, config.shieldDamage, 'arrow-hit', config)) hits++;
    }
    // 不继承盾击的眩晕与击退；箭贯穿所有同线目标，不会自动转向身后。
    world.feedback = hits > 0 ? `穿林箭穿透 ${hits} 名敌人；沿朝向远距直线命中。` : '穿林箭落空，请对准一线敌人，墙体会挡箭。';
}

function castAshCurse(world, config, skill) {
    const hero = world.hero;
    hero.attack = null;
    const range = config.shieldRange * skill.rangeMul;
    const radius = config.shieldRange * skill.radiusMul;
    let target = null, nearestDistance = Infinity;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        const length = distance(hero, enemy);
        if (length <= range && length < nearestDistance && clearPath(world.map, hero, enemy)) {
            target = enemy;
            nearestDistance = length;
        }
    }
    if (!target) {
        effect(world, 'ash-fizzle', hero, config.heroAttackDuration);
        world.feedback = '灰烬咒落空，射程内没有无遮挡的敌人。';
        return;
    }
    const center = { x: target.x, y: target.y };
    face(hero, center.x - hero.x, center.y - hero.y);
    effect(world, 'ash-curse', center, config.heroAttackDuration, 0, { radius });
    let hits = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || distance(center, enemy) > radius) continue;
        if (!clearPath(world.map, center, enemy)) continue;
        if (damageEnemy(world, enemy, config.shieldDamage, 'ash-hit', config)) hits++;
    }
    // 自动选择最近可见敌人为落点，圆形爆发而非铁卫的朝向扇形，不附带眩晕。
    world.feedback = `灰烬咒锁定近敌，圆形爆发命中 ${hits} 名敌人。`;
}

function castPrimarySkill(world, config) {
    const skill = world.hero.primarySkill;
    if (skill.kind === 'piercing-arrow') castPiercingArrow(world, config, skill);
    else if (skill.kind === 'ash-curse') castAshCurse(world, config, skill);
    else castShield(world, config);
}

function handleActions(world, frame, config, wantsMove) {
    const hero = world.hero;
    if (hero.down || hero.dashRemaining > 0) return;
    // 同一采样多个边沿时只接受一个动作，优先级为盾击、冲刺、回城。
    const index = ACTIONS.findIndex(id => frame.actions && frame.actions[id] && frame.actions[id].pressed);
    if (index === -1) return;
    const id = ACTIONS[index];
    const name = [hero.primarySkill.name, '冲刺', '回城补给'][index];
    if (world.cooldowns[index] > EPSILON) {
        world.feedback = `${name}冷却中，请稍候。`;
        return;
    }
    if (id === 'recall') {
        if (hero.recallRemaining > 0) return;
        if (wantsMove || hero.disengageRemaining > EPSILON) {
            world.feedback = wantsMove ? '请先站定，再回城补给。' : '尚未脱战，请稍后站定回城补给。';
            return;
        }
        hero.attack = null;
        hero.recallRemaining = config.recallSeconds;
        hero.recallEffectId = effect(world, 'recall', hero, config.recallSeconds);
        world.feedback = '正在回城补给，移动或受到攻击会中断。';
    } else {
        cancelRecall(world, config, '施放技能，回城补给已中断。');
        if (id === 'shield') castPrimarySkill(world, config);
        else {
            hero.attack = null;
            hero.dashRemaining = config.dashSeconds;
            hero.dashX = hero.facing.x;
            hero.dashY = hero.facing.y;
            effect(world, 'dash', hero, config.dashSeconds, 0, { facingX: hero.dashX, facingY: hero.dashY });
            world.feedback = '已施放冲刺，建筑与地图边界仍会阻挡位移。';
        }
    }
    world.casts[index]++;
    // 回城只有成功补给后才进入冷却；被移动、受击或技能打断不消耗成功冷却。
    if (index !== 2) world.cooldowns[index] = config.skillCooldowns[index];
}

function beginAttack(world, unit, target, kind, windup, duration, interval) {
    face(unit, target.x - unit.x, target.y - unit.y);
    unit.attackCooldown = interval;
    const serial = effect(world, kind, unit, duration, 0, {
        facingX: unit.facing.x, facingY: unit.facing.y,
        heroId: kind === 'attack' ? unit.id : null, targetX: target.x, targetY: target.y,
    });
    unit.attack = { kind, targetId: target.id || 'hero', elapsed: 0, windup, duration, resolved: false, serial };
}

function updateHeroAttack(world, config, dt) {
    const hero = world.hero;
    if (hero.down || hero.recallRemaining > 0 || hero.dashRemaining > 0) return;
    if (!hero.attack && hero.attackCooldown <= EPSILON) {
        let nearest = null;
        let nearestDistance = Infinity;
        for (const enemy of world.enemies) {
            if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
            const length = distance(hero, enemy);
            if (length <= (world.hooks && world.hooks.attackRange ? world.hooks.attackRange(hero, enemy, config.heroAttackRange) : config.heroAttackRange) && length < nearestDistance && clearPath(world.map, hero, enemy)) {
                nearest = enemy;
                nearestDistance = length;
            }
        }
        if (nearest) {
            beginAttack(world, hero, nearest, 'attack', config.heroAttackWindup, config.heroAttackDuration, config.heroAttackInterval);
            hero.disengageRemaining = config.recallDisengageSeconds;
        } else if (world.hooks && typeof world.hooks.findBlockingRock === 'function') {
            // 附近没有敌人时，铁卫顺手砸挡路的岩石（R5-6）；巨岩砸不动，只会给出提示。
            const rock = world.hooks.findBlockingRock(hero.x, hero.y, config.heroAttackRange);
            if (rock) beginAttack(world, hero, rock, 'attack', config.heroAttackWindup, config.heroAttackDuration, config.heroAttackInterval);
        }
    }
    const attack = hero.attack;
    if (!attack) return;
    attack.elapsed += dt;
    if (!attack.resolved && attack.elapsed + EPSILON >= attack.windup) {
        attack.resolved = true; // 即使挥空也已结算，不能以后每帧再次命中。
        const enemy = world.enemies.find(item => item.id === attack.targetId);
        if (enemy && enemy.alive && distance(hero, enemy) <= (world.hooks && world.hooks.attackRange ? world.hooks.attackRange(hero, enemy, config.heroAttackRange) : config.heroAttackRange) && clearPath(world.map, hero, enemy)) {
            damageEnemy(world, enemy, config.heroAttack, 'normal-hit', config);
        } else if (typeof attack.targetId === 'string' && attack.targetId.indexOf('rock:') === 0 && world.hooks && typeof world.hooks.damageRock === 'function') {
            // 这一下砸的是挡路岩石：耐久与“砸不动”的判定都交给战役世界的同一份规则。
            world.hooks.damageRock(attack.targetId.slice(5), config.heroAttack);
        }
    }
    if (attack.elapsed + EPSILON >= attack.duration) hero.attack = null;
}

function startReturning(enemy) {
    enemy.mode = 'return';
    enemy.attack = null;
}

function returnHome(world, enemy, config, dt) {
    const trail = enemy.returnTrail;
    // 沿追击及击退实际通过的路径回退；不靠直线穿过挡在家门前的建筑。
    let budget = Math.min(config.beastSpeed * dt, COLLISION_STEP * MAX_MOVE_SAMPLES);
    for (let i = 0; i < MAX_MOVE_SAMPLES; i++) {
        const target = trail[trail.length - 1];
        if (!target) break;
        const length = distance(enemy, target);
        if (length <= EPSILON) {
            if (trail.length === 1) break;
            trail.pop();
            continue;
        }
        if (budget <= EPSILON) break;
        const travel = Math.min(length, budget);
        face(enemy, target.x - enemy.x, target.y - enemy.y);
        const moved = move(world.map, enemy, enemy.facing.x * travel, enemy.facing.y * travel);
        if (moved <= EPSILON) break;
        budget -= moved;
    }
    const home = { x: enemy.homeX, y: enemy.homeY };
    // 不瞬移穿建筑，也不在返位途中回血；完全抵达后才能恢复。
    if (distance(enemy, home) > EPSILON) return;
    enemy.x = enemy.homeX;
    enemy.y = enemy.homeY;
    enemy.health = enemy.maxHealth;
    enemy.mode = 'idle';
    enemy.stunRemaining = 0;
    enemy.hurtTime = 0;
    enemy.attack = null;
    enemy.attackCooldown = 0;
    trail.length = 1;
    trail[0] = home;
}

function updateEnemy(world, enemy, config, dt) {
    if (!enemy.alive) return;
    const hero = world.hero;
    const home = { x: enemy.homeX, y: enemy.homeY };
    if (hero.down || enemy.returnTrail.length >= MAX_RETURN_POINTS || distance(enemy, home) > config.beastLeashRange || distance(hero, home) > config.beastLeashRange) {
        startReturning(enemy);
    }
    if (enemy.stunRemaining > EPSILON) {
        enemy.stunRemaining = remaining(enemy.stunRemaining, dt);
        enemy.attack = null;
        return;
    }
    if (enemy.mode === 'return') {
        returnHome(world, enemy, config, dt);
        return;
    }
    if (enemy.mode === 'idle') {
        if (distance(enemy, hero) > config.beastAggroRange) return;
        enemy.mode = 'chase';
    }
    if (hero.down) return;
    let length = distance(enemy, hero);
    if (!enemy.attack && length > config.beastAttackRange) {
        face(enemy, hero.x - enemy.x, hero.y - enemy.y);
        const travel = Math.min(config.beastSpeed * dt, length - config.beastAttackRange);
        // 不越过出生点 leash 圆；碰撞受阻时停住，不扩展通用寻路。
        const dx = enemy.facing.x * travel, dy = enemy.facing.y * travel;
        if (Math.hypot(enemy.x + dx - enemy.homeX, enemy.y + dy - enemy.homeY) > config.beastLeashRange) {
            startReturning(enemy);
            return;
        }
        move(world.map, enemy, dx, dy, enemy.returnTrail);
        length = distance(enemy, hero);
    }
    if (!enemy.attack && enemy.attackCooldown <= EPSILON && length <= config.beastAttackRange && clearPath(world.map, enemy, hero)) {
        beginAttack(world, enemy, hero, 'enemy-attack', config.beastAttackWindup, config.beastAttackDuration, config.beastAttackInterval);
        hero.disengageRemaining = config.recallDisengageSeconds;
    }
    const attack = enemy.attack;
    if (!attack) return;
    attack.elapsed += dt;
    if (!attack.resolved && attack.elapsed + EPSILON >= attack.windup) {
        attack.resolved = true;
        if (!hero.down && distance(enemy, hero) <= config.beastAttackRange && clearPath(world.map, enemy, hero)) {
            damageHero(world, config.beastAttack, config);
        }
    }
    if (attack.elapsed + EPSILON >= attack.duration) enemy.attack = null;
}

function updateSteps(world) {
    world.steps[0] = world.combat.goalKills > 0 && world.combat.kills >= world.combat.goalKills && world.enemies.every(enemy => !enemy.alive);
    world.steps[1] = world.combat.shieldHits > 0;
    world.steps[2] = world.casts[1] > 0;
    world.steps[3] = world.combat.recalls > 0;
    // 清野是退出条件；其余步骤保留为可选训练记录，避免全部击杀后无法补做盾击。
    world.complete = world.steps[0];
}

/**
 * 仅原地修改传入的 world；deltaSeconds 为秒。宿主不调用时即完全冻结。
 * frame.move 的逻辑 +Y 向上，只在 topDownVelocity(..., 'down') 转换一次。
 * frame.actions.{shield,dash,recall}.pressed 是采样边沿，不在子步重放。
 */
// R5-5 深水规则：水域里只有浅滩和没断的木桥能走，深水一律过不去。
function zoneAtPoint(zone, x, y) {
    return Boolean(zone && Math.abs(x - zone.x) <= zone.w / 2 && Math.abs(y - zone.y) <= zone.h / 2);
}
function deepWaterAt(world, x, y) {
    const terrain = world && world.terrain;
    if (!terrain || !terrain.water || !terrain.water.length) return false;
    if (!terrain.water.some(zone => zoneAtPoint(zone, x, y))) return false;
    const bridge = terrain.bridge;
    if (bridge && !bridge.broken && zoneAtPoint(bridge, x, y)) return false;
    if ((terrain.ford || []).some(zone => zoneAtPoint(zone, x, y))) return false;
    return true;
}
// 英雄位移：战役里和部队用同一份通行判定（Scene 碰撞 + 深水/浅滩/木桥），不再只按碰撞盒走。
function heroMove(world, hero, dx, dy) {
    if (!world || (world.mode !== 'campaign' && world.mode !== 'random') || !world.terrain || !finite(dx) || !finite(dy)) return move(world.map, hero, dx, dy);
    const length = Math.hypot(dx, dy);
    if (length <= EPSILON) return 0;
    // 万一已经站在深水里（旧局或被推入），沿用原来的走法让他能走出来，不把人困死。
    if (!campaignCanWalk(world, hero.x, hero.y)) return move(world.map, hero, dx, dy);
    const x0 = hero.x, y0 = hero.y;
    const steps = Math.max(1, Math.ceil(length / COLLISION_STEP));
    const stepX = dx / steps, stepY = dy / steps;
    let blockedByWater = false;
    let blockedByCliff = false;
    let blockedByRush = false;
    let blockedByTree = false;
    for (let i = 0; i < steps; i++) {
        if (campaignCanWalk(world, hero.x + stepX, hero.y + stepY)) { hero.x += stepX; hero.y += stepY; continue; }
        // 贴着水边或崖边按单轴滑，不会被正面顶死在原地。
        let slid = false;
        if (Math.abs(stepX) > EPSILON && campaignCanWalk(world, hero.x + stepX, hero.y)) { hero.x += stepX; slid = true; }
        if (Math.abs(stepY) > EPSILON && campaignCanWalk(world, hero.x, hero.y + stepY)) { hero.y += stepY; slid = true; }
        if (slid) continue;
        if (campaignCliffAt(world, hero.x + stepX, hero.y + stepY)) blockedByCliff = true;
        else if (campaignRushAt(world, hero.x + stepX, hero.y + stepY)) blockedByRush = true;
        else if (deepWaterAt(world, hero.x + stepX, hero.y + stepY)) blockedByWater = true;
        else if (campaignTreeAt(world, hero.x + stepX, hero.y + stepY)) blockedByTree = true;
    }
    if (blockedByTree) world.treeBlockedAt = world.elapsed;
    // 被挡住时解释一句，别让玩家以为按键没反应（同 2 秒内只报一次）。
    if (blockedByCliff && world.elapsed - (world.cliffNoticeAt === undefined ? -99 : world.cliffNoticeAt) > CLIFF_RULES.cliffNoticeInterval) {
        world.cliffNoticeAt = world.elapsed;
        world.feedback = '悬崖上不去，得绕到斜坡。';
    } else if (blockedByRush && world.elapsed - (world.rushNoticeAt === undefined ? -99 : world.rushNoticeAt) > 2) {
        world.rushNoticeAt = world.elapsed;
        world.feedback = '急流太猛，连会水的也过不去。';
    } else if (blockedByWater && world.elapsed - (world.deepWaterNoticeAt === undefined ? -99 : world.deepWaterNoticeAt) > 2) {
        world.deepWaterNoticeAt = world.elapsed;
        world.feedback = '深水过不去，只能走浅滩或木桥。';
    }
    if (blockedByTree && world.elapsed - (world.treeNoticeAt === undefined ? -99 : world.treeNoticeAt) > 2) {
        world.treeNoticeAt = world.elapsed;
        world.feedback = '树干挡路，绕开走；砍光这棵树就不挡了。';
    }
    return Math.hypot(hero.x - x0, hero.y - y0);
}

// R5-5 越崖：英雄冲刺正面撞上悬崖时，攀过去落在崖那边最近一处能站的地方（只翻一道崖）。
function heroVault(world, hero) {
    const terrain = world && world.terrain;
    if (!terrain || !terrain.cliff || !terrain.cliff.length) return 0;
    const length = Math.hypot(hero.dashX, hero.dashY);
    if (length <= EPSILON) return 0;
    const ux = hero.dashX / length, uy = hero.dashY / length;
    let crossed = false;
    for (let d = 4; d <= CLIFF_RULES.vaultRange; d += 4) {
        const x = hero.x + ux * d, y = hero.y + uy * d;
        if (campaignCliffAt(world, x, y)) { crossed = true; continue; }
        if (!crossed) continue;
        // 崖那边第一处能站的地方就是落点；中途又被别的挡住说明翻不过去。
        if (!campaignCanWalk(world, x, y)) continue;
        hero.x = x; hero.y = y;
        world.stats.vaults = (world.stats.vaults || 0) + 1;
        world.feedback = '铁卫攀着岩缝翻过悬崖。';
        return d;
    }
    return 0;
}

export function updateHeroCombat(world, frame, config, deltaSeconds) {
    if (!finite(deltaSeconds) || deltaSeconds <= 0) return;
    const hero = world.hero;
    const moveInput = frame && frame.move ? frame.move : { x: 0, y: 0 };
    const input = { x: finite(moveInput.x) ? moveInput.x : 0, y: finite(moveInput.y) ? moveInput.y : 0 };
    // 战役里英雄也要受地形影响：浅滩速度 0.7，平地 1（非战役世界没有该字段，默认 1）。
    const terrainMul = typeof world.heroSpeedMul === 'number' && Number.isFinite(world.heroSpeedMul) && world.heroSpeedMul > 0 ? world.heroSpeedMul : 1;
    const velocity = topDownVelocity(input, config.heroSpeed * terrainMul, 'down');
    const wantsMove = Math.hypot(input.x, input.y) > EPSILON;
    if (!world.input) world.input = { x: 0, y: 0 };
    world.input.x = hero.down ? 0 : input.x;
    world.input.y = hero.down ? 0 : input.y;
    if (!hero.down && wantsMove) {
        face(hero, velocity.x, velocity.y);
        cancelRecall(world, config, '移动打断了回城补给。');
    }
    handleActions(world, frame || {}, config, wantsMove);
    const ticks = Math.min(MAX_TICKS, Math.max(1, Math.ceil(deltaSeconds / TICK_SECONDS)));
    const dt = deltaSeconds / ticks;
    let travelled = 0;
    let teleported = false;
    for (let i = 0; i < ticks; i++) {
        advanceTimers(world, dt);
        if (hero.down) {
            hero.respawnRemaining = remaining(hero.respawnRemaining, dt);
            hero.moving = false;
            // 倒地不暂停世界，野怪先返位；复活后不重放本帧旧输入或技能。
            for (const enemy of world.enemies) if (!enemy.external) updateEnemy(world, enemy, config, dt);
            if (hero.respawnRemaining <= EPSILON) {
                resetHeroAtSpawn(world, config);
                world.combat.revives++;
                effect(world, 'revive', hero, config.heroAttackDuration);
                world.feedback = `${hero.name}已在出生点满血复活，继续战斗。`;
                teleported = true;
            }
            continue;
        }
        if (hero.recallRemaining > 0) {
            // 先结算敌人，最后一刻受击也能打断，不先传送躲过本次伤害。
            for (const enemy of world.enemies) if (!enemy.external) updateEnemy(world, enemy, config, dt);
            if (!hero.down && hero.recallRemaining > 0) {
                hero.recallRemaining = remaining(hero.recallRemaining, dt);
                if (hero.recallRemaining <= EPSILON) {
                    const index = world.effects.findIndex(item => item.id === hero.recallEffectId);
                    if (index !== -1) world.effects.splice(index, 1);
                    resetHeroAtSpawn(world, config);
                    world.combat.recalls++;
                    world.cooldowns[2] = config.recallCooldown;
                    effect(world, 'recall-complete', hero, config.heroAttackDuration);
                    world.feedback = '回城补给成功，已回到出生点并恢复满血。';
                    teleported = true;
                }
            }
            continue;
        }
        if (!teleported) {
            if (hero.dashRemaining > 0) {
                const dashDt = Math.min(dt, hero.dashRemaining);
                const travel = config.dashDistance * dashDt / config.dashSeconds;
                let moved = heroMove(world, hero, hero.dashX * travel, hero.dashY * travel);
                // 冲刺撞崖：不硬停在崖前，直接翻过去；翻不过就照旧停住。
                if (moved < travel * 0.4) {
                    const vaulted = heroVault(world, hero);
                    if (vaulted > 0) {
                        moved += vaulted;
                        hero.dashRemaining = 0;
                        hero.dashX = 0;
                        hero.dashY = 0;
                    }
                }
                travelled += moved;
                hero.dashRemaining = remaining(hero.dashRemaining, dt);
                if (hero.dashRemaining <= EPSILON) {
                    hero.dashRemaining = 0;
                    hero.dashX = 0;
                    hero.dashY = 0;
                }
            } else {
                travelled += heroMove(world, hero, velocity.x * dt, velocity.y * dt);
            }
            updateHeroAttack(world, config, dt);
        }
        for (const enemy of world.enemies) if (!enemy.external) updateEnemy(world, enemy, config, dt);
    }
    hero.moving = !hero.down && !teleported && hero.recallRemaining <= 0 && travelled > EPSILON;
    if (hero.down || teleported) {
        world.input.x = 0;
        world.input.y = 0;
    }
    world.distance = (finite(world.distance) ? world.distance : 0) + travelled;
    // 战役时间由 updateCampaign 的子步唯一推进，不能在两套系统各加一次。
    if (world.mode !== 'campaign') world.elapsed = (finite(world.elapsed) ? world.elapsed : 0) + deltaSeconds;
    updateSteps(world);
}
