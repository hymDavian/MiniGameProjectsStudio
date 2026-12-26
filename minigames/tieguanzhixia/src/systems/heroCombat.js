import { topDownVelocity } from '../components/controls/GameControls.js';
import { canStand, moveWithinMap } from '../world/sceneMap.js';
import { campaignCanWalk, campaignCliffAt, campaignRushAt, campaignTreeAt } from '../world/campaignNavigation.js';
import { CLIFF_RULES, RANGED_RANGE } from '../config/campaign.js';
import { resolveHero, DEFAULT_FACTION_ID } from '../config/factions/registry.js';
import { combatMultiplier, isUltimateUnlocked, ultimateUnlockLevel, addUltimateCharge, resetUltimateCharge, isUltimateCharged, ultimateCharge, ULTIMATE_CHARGE_MAX, ULTIMATE_CHARGE_ON_HIT, ULTIMATE_CHARGE_ON_TAKEN, ULTIMATE_CHARGE_PASSIVE_PER_SEC } from '../config/shared/combat.js';
import { friendlyUnits } from './battleRules.js';
import { logEvent } from './campaignLog.js';
import {
    clearPath, canHitEnemy, skillRayRange, volleyRange, pickVolleyTarget, pickZoneTarget, pickAshTarget,
    skillForSlot, beginSkillAim, refreshSkillAim,
} from './skillAim.js';
import { revealWoodlandUnit } from './factionStealth.js';
import { uprootWoodlandUnit } from './factionRoot.js';
import { STEALTH_RULES } from '../config/factions/wildwood/mechanics.js';
import { allyHeavyDamageTakenMul } from './factionSpecialization.js';

// 仅限制数值积分、碰撞采样和视觉队列的工作量，不提供第二套玩法数值。
const TICK_SECONDS = 1 / 60;
const MAX_TICKS = 240;
const COLLISION_STEP = 8;
const MAX_MOVE_SAMPLES = 64;
const MAX_EFFECTS = 48;
const MAX_RETURN_POINTS = 4096;
const EPSILON = 0.000001;
const ACTIONS = ['shield', 'skill2', 'skill3'];
// 清野演练不传战役英雄配置，沿用默认阵营第一名免费英雄的技能；输入槽不随英雄改变。
const DEFAULT_HERO = resolveHero(DEFAULT_FACTION_ID, '');
const DEFAULT_PRIMARY_SKILL = (DEFAULT_HERO && DEFAULT_HERO.skill) || { kind: 'shield', name: '盾击', rangeMul: 1 };
const DEFAULT_SKILL2 = DEFAULT_HERO && DEFAULT_HERO.skill2 ? Object.assign({}, DEFAULT_HERO.skill2) : {};
const DEFAULT_SKILL3 = DEFAULT_HERO && DEFAULT_HERO.skill3 ? Object.assign({}, DEFAULT_HERO.skill3) : {};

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
            // 未显式传英雄（如旧的演练入口/极端兜底）时用默认阵营第一名免费英雄，不写死人族 id/名字。
            id: config.heroId || (DEFAULT_HERO && DEFAULT_HERO.id) || '', name: config.heroName || (DEFAULT_HERO && DEFAULT_HERO.name) || '',
            attackType: config.heroAttackType || 'normal', armorType: config.heroArmorType || 'light',
            primarySkill: Object.assign({}, DEFAULT_PRIMARY_SKILL, config.heroSkill),
            skill2: config.heroSkill2 === null ? null : Object.assign({}, DEFAULT_SKILL2, config.heroSkill2 || {}),
            skill3: config.heroSkill3 === null ? null : Object.assign({}, DEFAULT_SKILL3, config.heroSkill3 || {}),
            x, y, spawnX: x, spawnY: y, facing: { x: 1, y: 0 }, moving: false, aim: null,
            health: config.heroHealth, maxHealth: config.heroHealth,
            down: false, respawnRemaining: 0, hurtTime: 0,
            recallRemaining: 0, recallEffectId: null,
            stanceRemaining: 0, stanceRadius: 0, stanceReduce: 0, stanceAllyReduce: 0, stanceEffectId: null,
            volley: null, hasteRemaining: 0, hasteAdd: 0,
            attack: null, attackCooldown: 0,
            disengageRemaining: 0,
        },
        enemies,
        combat: {
            kills: 0, goalKills: enemies.length, normalHits: 0, shieldHits: 0,
            skillHits: 0, arrowHits: 0, ashHits: 0, skill2Hits: 0, skill3Hits: 0, ultimateCharge: 0,
            damageDealt: 0, damageTaken: 0, deaths: 0, revives: 0, recalls: 0, serial: 0,
        },
        // 下标固定为 shield / skill2 / skill3；回城改为军令入口，冷却单独记在 world.recallCooldown。
        cooldowns: [0, 0, 0], casts: [0, 0, 0], effects: [],
        // 第三技能产生的持续区域（荆棘缚阵 / 烈焰风暴），同一时间只保留一个。
        heroZone: null,
        // 中立商店买来的消耗品先入栏，玩家再从消耗品栏点击使用。
        consumables: {},
        recallCooldown: 0,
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

function clearHeroZone(world) {
    const zone = world && world.heroZone;
    if (!zone) return;
    if (zone.effectId != null) {
        const index = world.effects.findIndex(item => item.id === zone.effectId);
        if (index !== -1) world.effects.splice(index, 1);
    }
    world.heroZone = null;
}

function tickHeroZone(world, config, dt) {
    const zone = world.heroZone;
    if (!zone) return;
    zone.remaining -= dt;
    if (zone.remaining <= EPSILON) {
        clearHeroZone(world);
        return;
    }
    zone.timer -= dt;
    let guard = 0;
    while (zone.timer <= EPSILON && zone.remaining > EPSILON && guard < 4) {
        guard++;
        zone.timer += zone.interval;
        for (const enemy of world.enemies) {
            if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
            if (distance(zone, enemy) > zone.radius) continue;
            if (!damageEnemy(world, enemy, zone.damage, 'skill-hit', config)) continue;
            world.combat.skill3Hits = (world.combat.skill3Hits || 0) + 1;
            if (zone.kind === 'thorn-trap' && enemy.alive && canHitEnemy(world, enemy)) {
                enemy.stunRemaining = Math.max(enemy.stunRemaining || 0, zone.root);
                enemy.attack = null;
            }
        }
    }
}

function advanceTimers(world, dt) {
    for (let i = 0; i < ACTIONS.length; i++) world.cooldowns[i] = remaining(world.cooldowns[i], dt);
    world.recallCooldown = remaining(Number(world.recallCooldown) || 0, dt);
    const hero = world.hero;
    hero.hurtTime = remaining(hero.hurtTime, dt);
    hero.attackCooldown = remaining(hero.attackCooldown, dt);
    hero.disengageRemaining = remaining(hero.disengageRemaining, dt);
    hero.hasteRemaining = remaining(hero.hasteRemaining || 0, dt);
    hero.slowTimer = remaining(hero.slowTimer || 0, dt);
    if (hero.slowTimer <= EPSILON) { hero.slowTimer = 0; hero.slowMul = 1; hero.slowSource = ''; }
    if (hero.stanceRemaining > EPSILON) {
        hero.stanceRemaining = remaining(hero.stanceRemaining, dt);
        if (hero.stanceRemaining <= EPSILON) {
            hero.stanceRemaining = 0;
            const index = world.effects.findIndex(item => item.id === hero.stanceEffectId);
            if (index !== -1) world.effects.splice(index, 1);
            hero.stanceEffectId = null;
        }
    }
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

/**
 * 英雄在出生点满血重置（自然复活与广告复活共用的唯一口径）。
 * 清移动/攻击/连射/回城/姿态/地面区以及全部 DoT、减速、治疗减免；不清技能冷却与统计。
 * 广告复活必须走这里，避免"满血复活后仍带着毒/减速/减疗"的两套重置。
 */
export function resetHeroAtSpawn(world, config) {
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
    hero.dotTimer = 0; hero.dotRate = 0; hero.dotAccum = 0; hero.dotSource = ''; hero.healReduce = 1;
    hero.slowTimer = 0; hero.slowMul = 1; hero.slowSource = '';
    hero.stanceRemaining = 0;
    hero.stanceEffectId = null;
    hero.volley = null;
    hero.attack = null;
    hero.attackCooldown = 0;
    hero.disengageRemaining = 0;
    hero.aim = null;
    clearHeroZone(world);
    // 技能冷却、统计与已死亡野怪均保留；重开由 createCombatState 全量重置。
}

function endStance(world, hero) {
    if (hero.stanceRemaining <= EPSILON) return false;
    hero.stanceRemaining = 0;
    const index = world.effects.findIndex(item => item.id === hero.stanceEffectId);
    if (index !== -1) world.effects.splice(index, 1);
    hero.stanceEffectId = null;
    return true;
}

// 坚壁阵对身边己方近战兵的减伤：供战役/随机战场的敌军伤害结算读取同一份光环状态。
export function heroStanceAllyMul(world, unit) {
    const hero = world && world.hero;
    if (!hero || !(hero.stanceRemaining > EPSILON) || !unit || unit === hero) return 1;
    if (unit.kind === 'worker') return 1;
    if ((Number(unit.range) || 0) >= RANGED_RANGE) return 1;
    if (Math.hypot(unit.x - hero.x, unit.y - hero.y) > (hero.stanceRadius || 0)) return 1;
    return 1 - Math.min(0.8, hero.stanceAllyReduce || 0);
}

// 回城改为军令入口：由系统事件/快捷键调用，不占英雄技能槽。
export function startHeroRecall(world, config) {
    const hero = world && world.hero;
    if (!hero || hero.down || world.outcome) return '现在不能回城补给。';
    if (hero.recallRemaining > 0) return '正在回城引导中。';
    if (world.recallCooldown > EPSILON) return '回城补给冷却中，请稍候。';
    const moving = Boolean(world.input && (Math.abs(world.input.x) > EPSILON || Math.abs(world.input.y) > EPSILON));
    if (moving) return '请先站定，再回城补给。';
    if (hero.disengageRemaining > EPSILON) return '尚未脱战，请稍后站定回城补给。';
    cancelRecall(world, config, '回城补给重新引导。');
    hero.attack = null;
    hero.volley = null;
    hero.aim = null;
    endStance(world, hero);
    clearHeroZone(world);
    hero.recallRemaining = config.recallSeconds;
    hero.recallEffectId = effect(world, 'recall', hero, config.recallSeconds);
    world.combat.castsRecall = (world.combat.castsRecall || 0) + 1;
    world.feedback = '正在回城补给，移动或受到攻击会中断。';
    return '';
}

function damageEnemy(world, enemy, amount, kind, config, source = world.hero) {
    if (!enemy.alive || amount <= 0) return false;
    if (world.hooks && world.hooks.canDamageEnemy && !world.hooks.canDamageEnemy(source, enemy)) return false;
    const scale = world.hooks && world.hooks.enemyDamageScale ? world.hooks.enemyDamageScale(source, enemy) : 1;
    // 共享攻防类型克制（每笔伤害只在这里乘一次；英雄技能继承英雄 attackType）。
    const typeMul = combatMultiplier(source, enemy);
    const damage = Math.min(enemy.health, amount * scale * typeMul);
    if (world.lastTerrainHit) { world.lastTerrainHit.base = amount; world.lastTerrainHit.damage = damage; }
    if (damage <= 0) return false;
    enemy.health = Math.max(0, enemy.health - damage);
    enemy.hurtTime = config.heroAttackDuration;
    world.hero.disengageRemaining = config.recallDisengageSeconds;
    world.combat.damageDealt += damage;
    // 英雄命中敌人给大招充能；友军士兵/技能替身不计入。
    if (source === world.hero) addUltimateCharge(world, ULTIMATE_CHARGE_ON_HIT);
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

function knockbackEnemy(world, enemy, dx, dy, distance, fallbackX, fallbackY) {
    const amount = Math.abs(Number(distance) || 0);
    if (amount <= EPSILON) return;
    const length = Math.hypot(dx, dy);
    const nx = length > EPSILON ? dx / length : fallbackX;
    const ny = length > EPSILON ? dy / length : fallbackY;
    if ((world.mode === 'campaign' || world.mode === 'random') && enemy.external) {
        const samples = Math.max(1, Math.ceil(amount / COLLISION_STEP));
        const stepX = nx * amount / samples, stepY = ny * amount / samples;
        for (let i = 0; i < samples; i++) {
            const x = enemy.x + stepX, y = enemy.y + stepY;
            if (!campaignCanWalk(world, x, y)) break;
            enemy.x = x; enemy.y = y;
        }
        enemy.navigationRoute = null;
    } else {
        move(world.map, enemy, nx * amount, ny * amount, enemy.returnTrail);
    }
}

function pointSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq > EPSILON ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSq)) : 0;
    return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

export function applyDamageToHero(world, amount, config) {
    damageHero(world, amount, config);
}

export function spawnEffect(world, kind, unit, duration, damage = 0, extra = {}) {
    return effect(world, kind, unit, duration, damage, extra);
}

// 统一的倒地入口：直接伤害、DoT、地面区都从这里进入，避免“0HP 但未倒地”。
function dropHero(world, config) {
    const hero = world.hero;
    if (!hero || hero.down) return;
    hero.health = 0;
    hero.down = true;
    hero.moving = false;
    hero.respawnRemaining = config.heroRespawnSeconds;
    hero.attack = null;
    hero.volley = null;
    hero.aim = null;
    uprootWoodlandUnit(hero);
    endStance(world, hero);
    clearHeroZone(world);
    world.combat.deaths++;
    effect(world, 'down', hero, config.beastAttackDuration);
    world.feedback = `${hero.name}倒地，${config.heroRespawnSeconds} 秒后自动回城复活，不判定失败。`;
    if (world.mode === 'campaign') logEvent(world, 'hero', `${hero.name}倒地，${config.heroRespawnSeconds} 秒后自动回城复活`);
}

function damageHero(world, amount, config) {
    const hero = world.hero;
    if (hero.down) return;
    // 兜底：旧局或其它直接改血的路径留下 0HP 时，先补倒地，再谈后续伤害。
    if (!(hero.health > 0)) { dropHero(world, config); return; }
    if (amount <= 0) return;
    const stanceMul = hero.stanceRemaining > EPSILON ? Math.max(0.1, 1 - (hero.stanceReduce || 0)) : 1;
    const damage = Math.min(hero.health, amount * stanceMul * allyHeavyDamageTakenMul(world, hero));
    if (damage <= 0) return;
    cancelRecall(world, config, '受到攻击，回城补给已中断。');
    hero.health = Math.max(0, hero.health - damage);
    revealWoodlandUnit(world, hero, STEALTH_RULES.revealOnHitSeconds);
    hero.hurtTime = config.beastAttackDuration;
    hero.disengageRemaining = config.recallDisengageSeconds;
    world.combat.damageTaken += damage;
    addUltimateCharge(world, ULTIMATE_CHARGE_ON_TAKEN);
    effect(world, 'hurt', hero, config.beastAttackDuration, damage);
    if (hero.health > 0) return;
    dropHero(world, config);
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

function castAshCurse(world, config, skill, targetOverride) {
    const hero = world.hero;
    hero.attack = null;
    const range = config.shieldRange * skill.rangeMul;
    const radius = config.shieldRange * skill.radiusMul;
    let target;
    if (targetOverride !== undefined) {
        // 拖动指定了目标：只认该目标，失效就落空，不再回自动锁最近敌。
        target = targetOverride && targetOverride.alive && canHitEnemy(world, targetOverride)
            && distance(hero, targetOverride) <= range && clearPath(world.map, hero, targetOverride) ? targetOverride : null;
    } else {
        target = pickAshTarget(world, config, skill);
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

function castPrimarySkill(world, config, aim = null) {
    const skill = world.hero.primarySkill;
    const hero = world.hero;
    if (aim && aim.mode === 'dir') face(hero, aim.dir.x, aim.dir.y);
    if (skill.kind === 'piercing-arrow') castPiercingArrow(world, config, skill);
    else if (skill.kind === 'ash-curse') castAshCurse(world, config, skill, aim ? heroAimTarget(world, aim) : undefined);
    else castShield(world, config);
}

function castGuardingStance(world, config, skill) {
    const hero = world.hero;
    const seconds = Number(skill.seconds) > 0 ? Number(skill.seconds) : 3.5;
    const mul = Number(config.skill2Mul) > 0 ? Number(config.skill2Mul) : 1;
    hero.attack = null;
    hero.stanceRemaining = seconds;
    hero.stanceReduce = Math.max(0, Math.min(0.9, (Number(skill.reduce) || 0) * mul));
    hero.stanceAllyReduce = Math.max(0, Math.min(0.8, (Number(skill.allyReduce) || 0) * mul));
    hero.stanceRadius = Math.max(40, Number(skill.radius) || 190);
    if (hero.stanceEffectId !== null) {
        const stale = world.effects.findIndex(item => item.id === hero.stanceEffectId);
        if (stale !== -1) world.effects.splice(stale, 1);
    }
    hero.stanceEffectId = effect(world, 'guard-stance', hero, seconds, 0, { radius: hero.stanceRadius });
    world.feedback = '坚壁阵：举盾格挡 ' + seconds.toFixed(1) + ' 秒（自身减伤 ' + Math.round(hero.stanceReduce * 100) + '%，身边近战友军减伤 ' + Math.round(hero.stanceAllyReduce * 100) + '%）；再按一次可解除。';
}

function castRapidVolley(world, config, skill, targetOverride) {
    const hero = world.hero;
    hero.attack = null;
    const range = volleyRange(skill);
    let target;
    if (targetOverride !== undefined) {
        target = targetOverride && targetOverride.alive && canHitEnemy(world, targetOverride)
            && distance(hero, targetOverride) <= range + 24 && clearPath(world.map, hero, targetOverride) ? targetOverride : null;
    } else {
        target = pickVolleyTarget(world, range);
    }
    if (!target) {
        effect(world, 'volley-fizzle', hero, config.heroAttackDuration, 0, { facingX: hero.facing.x, facingY: hero.facing.y });
        world.feedback = '疾风连射落空：射程内没有无遮挡的敌人。';
        return;
    }
    face(hero, target.x - hero.x, target.y - hero.y);
    const mul = Number(config.skill2Mul) > 0 ? Number(config.skill2Mul) : 1;
    const shots = Math.max(1, Math.round(Number(skill.shots) || 5));
    const interval = Math.max(0.04, Number(skill.interval) || 0.14);
    const damage = config.heroAttack * (Number(skill.damageMul) || 0.75) * mul;
    hero.volley = { targetId: target.id, remaining: shots, timer: 0, interval, damage, range };
    revealWoodlandUnit(world, hero);
    world.feedback = '疾风连射：锁定最近敌人连射 ' + shots + ' 箭，期间可走位。';
}

function castRejuvenation(world, config, skill) {
    const hero = world.hero;
    hero.attack = null;
    const radius = Math.max(60, Number(skill.radius) || 210);
    const mul = Number(config.skill2Mul) > 0 ? Number(config.skill2Mul) : 1;
    const amount = Math.max(1, Number(config.heroHealth) * (Number(skill.amount) || 0.35) * mul);
    let healed = 0, cleansed = 0, cleaned = 0;
    // 非英雄目标统一走共享 friendlyUnits({ hero: false })：友军（含工人/雇佣兵/AI 盟友）+ officer，倒地/死亡已排除；
    // officer 与普通友军走同一条 treat 路径（治疗 + 驱散），不再有单独的 officer 分支，两模式一致。
    const seen = new Set();
    const treat = unit => {
        if (!unit || unit === hero || seen.has(unit)) return;
        seen.add(unit);
        if (!unit.alive || !(unit.hp > 0) || unit.hp >= unit.maxHp) return;
        if (Math.hypot(unit.x - hero.x, unit.y - hero.y) > radius) return;
        // 治疗减免对所有治疗目标生效（敌方腐咒等设置的 healReduce）。
        unit.hp = Math.min(unit.maxHp, unit.hp + amount * (Number(unit.healReduce) || 1));
        healed++;
        // 新增的敌方减益（slowTimer/dotTimer）也属于可驱散减益，与旧的 burnRemaining/slowRemaining 一起清掉。
        const hadDebuff = Boolean((unit.slowTimer > 0) || (unit.dotTimer > 0) || (unit.burnRemaining > 0) || (unit.slowRemaining > 0));
        if (hadDebuff) {
            unit.burnRemaining = 0; unit.slowRemaining = 0;
            unit.slowTimer = 0; unit.slowMul = 1; unit.slowSource = '';
            unit.dotTimer = 0; unit.dotRate = 0; unit.dotAccum = 0; unit.dotSource = ''; unit.healReduce = 1;
            cleansed++;
        }
        effect(world, 'heal', unit, config.heroAttackDuration);
    };
    if (hero.health > 0 && hero.health < hero.maxHealth) {
        hero.health = Math.min(hero.maxHealth, hero.health + amount * (Number(hero.healReduce) || 1));
        cleaned++;
    }
    for (const unit of friendlyUnits(world, { hero: false })) treat(unit);
    effect(world, 'heal-pulse', hero, config.heroAttackDuration, 0, { radius });
    world.combat.skill2Healed = (world.combat.skill2Healed || 0) + healed + cleaned;
    world.combat.skill2Cleansed = (world.combat.skill2Cleansed || 0) + cleansed;
    world.feedback = '回春术：治疗 ' + (healed + cleaned) + ' 名友军' + (cleansed ? '，驱散 ' + cleansed + ' 个减益' : '') + '。';
}

function castIronQuake(world, config, skill) {
    const hero = world.hero;
    hero.attack = null;
    const radius = Math.max(80, Number(skill.radius) || 200);
    const mul = Number(config.skill3Mul) > 0 ? Number(config.skill3Mul) : 1;
    const damage = config.shieldDamage * (Number(skill.damageMul) || 1.35) * mul;
    const stun = Math.max(0.2, Number(skill.stun) || 1.6);
    const knockback = Math.max(0, Number(skill.knockback) || 48);
    effect(world, 'iron-quake', hero, config.heroAttackDuration, 0, { radius });
    let hits = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        const dx = enemy.x - hero.x, dy = enemy.y - hero.y;
        if (Math.hypot(dx, dy) > radius) continue;
        if (!damageEnemy(world, enemy, damage, 'skill-hit', config)) continue;
        hits++;
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        enemy.stunRemaining = Math.max(enemy.stunRemaining || 0, stun);
        enemy.attack = null;
        knockbackEnemy(world, enemy, dx, dy, knockback, hero.facing.x, hero.facing.y);
    }
    const heal = hits > 0 ? Math.min(hero.maxHealth - hero.health, hero.maxHealth * (Number(skill.healPerHit) || 0.04) * hits * (Number(hero.healReduce) || 1)) : 0;
    if (heal > 0) {
        hero.health += heal;
        world.combat.skill3Healed = (world.combat.skill3Healed || 0) + heal;
        effect(world, 'heal', hero, config.heroAttackDuration);
    }
    world.combat.skill3Hits = (world.combat.skill3Hits || 0) + hits;
    world.feedback = hits > 0
        ? `铁冠震地：震击 ${hits} 名敌人，眩晕并击退，回复 ${Math.round(heal)} 点生命。`
        : '铁冠震地落空：身边没有可震击的敌人。';
}

function castThornTrap(world, config, skill, pointOverride) {
    const hero = world.hero;
    hero.attack = null;
    const range = Math.max(80, Number(skill.range) || 340);
    const radius = Math.max(60, Number(skill.radius) || 130);
    const seconds = Math.max(1, Number(skill.seconds) || 4.5);
    const interval = Math.max(0.25, Number(skill.interval) || 0.75);
    const mul = Number(config.skill3Mul) > 0 ? Number(config.skill3Mul) : 1;
    const target = pointOverride !== undefined ? { x: pointOverride.x, y: pointOverride.y } : pickZoneTarget(world, range);
    if (target && Math.hypot(target.x - hero.x, target.y - hero.y) > EPSILON) face(hero, target.x - hero.x, target.y - hero.y);
    clearHeroZone(world);
    const effectId = effect(world, 'thorn-trap', target, seconds, 0, { radius });
    world.heroZone = {
        kind: 'thorn-trap', x: target.x, y: target.y, radius, remaining: seconds, timer: 0, interval,
        damage: config.heroAttack * (Number(skill.damageMul) || 0.55) * mul,
        root: Math.max(0.2, Number(skill.rootSeconds) || 1.1), effectId,
    };
    world.feedback = `荆棘缚阵：布下持续 ${seconds.toFixed(1)} 秒的荆棘区，范围内敌人持续受伤并被定身。`;
}

function castFlameStorm(world, config, skill, pointOverride) {
    const hero = world.hero;
    hero.attack = null;
    const range = Math.max(80, Number(skill.range) || 330);
    const radius = Math.max(60, Number(skill.radius) || 140);
    const seconds = Math.max(1, Number(skill.seconds) || 4);
    const interval = Math.max(0.25, Number(skill.interval) || 0.5);
    const mul = Number(config.skill3Mul) > 0 ? Number(config.skill3Mul) : 1;
    const target = pointOverride !== undefined ? { x: pointOverride.x, y: pointOverride.y } : pickZoneTarget(world, range);
    if (target && Math.hypot(target.x - hero.x, target.y - hero.y) > EPSILON) face(hero, target.x - hero.x, target.y - hero.y);
    clearHeroZone(world);
    const effectId = effect(world, 'flame-storm', target, seconds, 0, { radius });
    world.heroZone = {
        kind: 'flame-storm', x: target.x, y: target.y, radius, remaining: seconds, timer: 0, interval,
        damage: config.heroAttack * (Number(skill.damageMul) || 0.6) * mul, effectId,
    };
    world.feedback = `烈焰风暴：召来持续 ${seconds.toFixed(1)} 秒的火场，每 ${interval.toFixed(2)} 秒灼烧范围内敌人。`;
}

// 只有带位移的英雄技能可以越崖：正面撞上一道崖时，翻到对面最近能站的地方。
// 一次最远 CLIFF_RULES.vaultRange，只翻一道崖；走路、无位移技能都不能翻。
function tryCliffVault(world, hero, dx, dy) {
    if (!world || !hero || (world.mode !== 'campaign' && world.mode !== 'random') || !world.terrain) return 0;
    const length = Math.hypot(dx, dy);
    if (length <= EPSILON) return 0;
    const ux = dx / length, uy = dy / length;
    const range = Math.max(16, Number(CLIFF_RULES.vaultRange) || 96);
    let seenCliff = false;
    let leftCliff = false;
    for (let dist = 4; dist <= range; dist += 4) {
        const x = hero.x + ux * dist, y = hero.y + uy * dist;
        if (campaignCliffAt(world, x, y)) {
            if (leftCliff) return 0;
            seenCliff = true;
            continue;
        }
        if (!seenCliff) {
            if (!campaignCanWalk(world, x, y, hero)) return 0;
            continue;
        }
        leftCliff = true;
        if (!campaignCanWalk(world, x, y, hero)) continue;
        hero.x = x;
        hero.y = y;
        return dist;
    }
    return 0;
}

function castLancerCharge(world, config, skill) {
    const hero = world.hero;
    hero.attack = null;
    const mul = Number(config.skill2Mul) > 0 ? Number(config.skill2Mul) : 1;
    const requested = Math.max(60, Number(skill.distance) || 190);
    const width = Math.max(30, Number(skill.width) || 64);
    const stun = Math.max(0.2, Number(skill.stun) || 0.8);
    const knockback = Math.max(0, Number(skill.knockback) || 40);
    const startX = hero.x, startY = hero.y;
    const dx = hero.facing.x, dy = hero.facing.y;
    const step = 16;
    const steps = Math.max(1, Math.ceil(requested / step));
    let travelled = 0;
    let vaulted = false;
    for (let i = 0; i < steps; i++) {
        const moved = heroMove(world, hero, dx * step, dy * step);
        travelled += moved;
        if (moved < step * 0.45) {
            const vaultedDist = tryCliffVault(world, hero, dx, dy);
            if (vaultedDist > 0) {
                travelled += vaultedDist;
                vaulted = true;
                continue;
            }
            break;
        }
    }
    if (travelled < 4) {
        effect(world, 'lancer-fizzle', hero, config.heroAttackDuration);
        world.feedback = ((skill && skill.name) || '冲锋') + '未能冲出：前方受阻。';
        return;
    }
    const endX = hero.x, endY = hero.y;
    effect(world, 'lancer-charge', { x: startX, y: startY }, config.heroAttackDuration, 0, { endX, endY, width });
    const damage = config.heroAttack * (Number(skill.damageMul) || 1.4) * mul;
    let hits = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        if (pointSegmentDistance(enemy.x, enemy.y, startX, startY, endX, endY) > width) continue;
        if (!damageEnemy(world, enemy, damage, 'skill-hit', config)) continue;
        hits++;
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        enemy.stunRemaining = Math.max(enemy.stunRemaining || 0, stun);
        enemy.attack = null;
        knockbackEnemy(world, enemy, dx, dy, knockback, dx, dy);
    }
    world.combat.skill2Hits = (world.combat.skill2Hits || 0) + hits;
    const chargeName = (skill && skill.name) || '冲锋';
    world.feedback = hits > 0
        ? `${chargeName}：冲出 ${Math.round(travelled)} 距离，撞开 ${hits} 名敌人并眩晕、击退。`
        : `${chargeName}：冲出 ${Math.round(travelled)} 距离，未撞到敌人。`;
    if (vaulted) world.feedback = (hero.name || '英雄') + '借冲锋翻过悬崖。' + world.feedback;
}

function castLancerSweep(world, config, skill) {
    const hero = world.hero;
    hero.attack = null;
    const radius = Math.max(80, Number(skill.radius) || 175);
    const mul = Number(config.skill3Mul) > 0 ? Number(config.skill3Mul) : 1;
    const damage = config.heroAttack * (Number(skill.damageMul) || 1.15) * mul;
    const stun = Math.max(0.2, Number(skill.stun) || 0.55);
    effect(world, 'lancer-sweep', hero, config.heroAttackDuration, 0, { radius });
    let hits = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        if (distance(hero, enemy) > radius) continue;
        if (!damageEnemy(world, enemy, damage, 'skill-hit', config)) continue;
        hits++;
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        enemy.stunRemaining = Math.max(enemy.stunRemaining || 0, stun);
        enemy.attack = null;
    }
    if (hits > 0) {
        hero.hasteAdd = Math.max(Number(hero.hasteAdd) || 0, Number(skill.hasteAdd) || 0.25);
        hero.hasteRemaining = Math.max(Number(hero.hasteRemaining) || 0, Number(skill.hasteSeconds) || 2.5);
    }
    world.combat.skill3Hits = (world.combat.skill3Hits || 0) + hits;
    world.feedback = hits > 0
        ? `铁骑回旋：扫中 ${hits} 名敌人并眩晕，短暂提升攻击速度。`
        : '铁骑回旋落空：身边没有可扫击的敌人。';
}

function heroAimTarget(world, aim) {
    if (!aim || !aim.targetId) return null;
    return world.enemies.find(enemy => enemy.id === aim.targetId) || null;
}

function castSkill2(world, config, aim = null) {
    const skill = world.hero.skill2;
    if (!skill) { world.feedback = '该英雄尚未习得副技能。'; return false; }
    if (skill.kind === 'guarding-stance') castGuardingStance(world, config, skill);
    else if (skill.kind === 'rapid-volley') castRapidVolley(world, config, skill, aim ? heroAimTarget(world, aim) : undefined);
    else if (skill.kind === 'rejuvenation') castRejuvenation(world, config, skill);
    else if (skill.kind === 'lancer-charge') {
        if (aim && aim.mode === 'dir') face(world.hero, aim.dir.x, aim.dir.y);
        castLancerCharge(world, config, skill);
    }
    else world.feedback = '副技能暂时无法施放。';
    return true;
}

function castSkill3(world, config, aim = null) {
    const skill = world.hero.skill3;
    if (!skill) { world.feedback = '该英雄尚未习得专属技能。'; return false; }
    if (skill.kind === 'iron-quake') castIronQuake(world, config, skill);
    else if (skill.kind === 'thorn-trap') castThornTrap(world, config, skill, aim && aim.mode === 'point' ? aim.point : undefined);
    else if (skill.kind === 'flame-storm') castFlameStorm(world, config, skill, aim && aim.mode === 'point' ? aim.point : undefined);
    else if (skill.kind === 'lancer-sweep') castLancerSweep(world, config, skill);
    else world.feedback = '专属技能暂时无法施放。';
    return true;
}

const AIM_ACTION_IDS = ['shield', 'skill2', 'skill3'];
function hasActionLifecycle(action) {
    return Boolean(action) && (Object.prototype.hasOwnProperty.call(action, 'held')
        || Object.prototype.hasOwnProperty.call(action, 'released')
        || Object.prototype.hasOwnProperty.call(action, 'cancelled'));
}
function aimDragOf(frame, id) {
    const aim = frame && frame.aims && frame.aims[id];
    if (!aim) return null;
    return { dx: Number(aim.dx) || 0, dy: Number(aim.dy) || 0 };
}
/** 清掉当前预览/瞄准态；取消、暂停、倒地、真正施放后都走这里，绝不进 world.effects。 */
export function clearHeroAim(world) {
    if (world && world.hero && world.hero.aim) {
        world.hero.aim = null;
        return true;
    }
    return false;
}
function skillNameFor(hero, id, skill) {
    return (skill && skill.name) || (id === 'shield' ? (hero.primarySkill && hero.primarySkill.name) || '主技能' : id === 'skill2' ? '副技能' : '专属技能');
}

/** 旧测试/旧调用可直接施放一次（以当前朝向/现有自动选敌为准），不经过按下预览；输入采样仍走 release。 */
export function castHeroSkillNow(world, config, id) {
    const hero = world && world.hero;
    const index = AIM_ACTION_IDS.indexOf(id);
    if (!hero || index === -1) return false;
    // 直接施放入口不保留旧预览：既然已经强制施放/取消，aim 不能残留在画面上。
    clearHeroAim(world);
    if (hero.down || world.outcome) return false;
    const skill = skillForSlot(hero, id);
    if (id === 'skill2' && skill && skill.kind === 'guarding-stance' && hero.stanceRemaining > EPSILON) {
        endStance(world, hero);
        world.feedback = '坚壁阵已解除。';
        return true;
    }
    if (id === 'skill3' && !isUltimateUnlocked(world, hero)) {
        world.feedback = `专属技能未解锁：队伍达到 ${ultimateUnlockLevel(hero)} 级后可用。`;
        return false;
    }
    if (id === 'skill3' && !isUltimateCharged(world)) {
        world.feedback = `专属技能充能中（${ultimateCharge(world)}/${ULTIMATE_CHARGE_MAX}）。`;
        return false;
    }
    const name = skillNameFor(hero, id, skill);
    if ((world.cooldowns[index] || 0) > EPSILON) {
        world.feedback = `${name}冷却中，请稍候。`;
        return false;
    }
    cancelRecall(world, config, '施放技能，回城补给已中断。');
    let ok = true;
    if (id === 'shield') castPrimarySkill(world, config);
    else if (id === 'skill2') ok = castSkill2(world, config);
    else ok = castSkill3(world, config);
    if (!ok) return false;
    revealWoodlandUnit(world, hero);
    world.casts[index] = (world.casts[index] || 0) + 1;
    world.cooldowns[index] = config.skillCooldowns[index] || (skill && skill.cooldown) || 16;
    if (id === 'skill3') resetUltimateCharge(world);
    return true;
}

function releaseHeroSkillAim(world, config, aim, drag) {
    const hero = world.hero;
    if (!hero || !aim) { clearHeroAim(world); return false; }
    // 抬起前再刷一次（取最后一帧的拖动/朝向/目标），保证施放与预览是同一份判定。
    refreshSkillAim(world, config, aim, drag);
    if (hero.down || world.outcome) { clearHeroAim(world); return false; }
    const index = AIM_ACTION_IDS.indexOf(aim.id);
    const skill = skillForSlot(hero, aim.id);
    if (index < 0 || !skill) { clearHeroAim(world); return false; }
    if (aim.id === 'skill3' && !isUltimateUnlocked(world, hero)) {
        clearHeroAim(world);
        world.feedback = `专属技能未解锁：队伍达到 ${ultimateUnlockLevel(hero)} 级后可用。`;
        return false;
    }
    if (aim.id === 'skill3' && !isUltimateCharged(world)) {
        clearHeroAim(world);
        world.feedback = `专属技能充能中（${ultimateCharge(world)}/${ULTIMATE_CHARGE_MAX}）。`;
        return false;
    }
    const name = skillNameFor(hero, aim.id, skill);
    if ((world.cooldowns[index] || 0) > EPSILON) {
        world.feedback = `${name}冷却中，请稍候。`;
        clearHeroAim(world);
        return false;
    }
    cancelRecall(world, config, '施放技能，回城补给已中断。');
    let ok = true;
    if (aim.id === 'shield') castPrimarySkill(world, config, aim);
    else if (aim.id === 'skill2') ok = castSkill2(world, config, aim);
    else ok = castSkill3(world, config, aim);
    if (!ok) { clearHeroAim(world); return false; }
    revealWoodlandUnit(world, hero);
    // 冷却/计数只在真正施放（抬手）这一刻变化；按下/拖动/取消都不扣。
    world.casts[index] = (world.casts[index] || 0) + 1;
    world.cooldowns[index] = config.skillCooldowns[index] || (skill && skill.cooldown) || 16;
    if (aim.id === 'skill3') resetUltimateCharge(world);
    clearHeroAim(world);
    return true;
}

function handleActions(world, frame, config, wantsMove) {
    const hero = world.hero;
    const actions = (frame && frame.actions) || {};
    if (hero.down || world.outcome) { clearHeroAim(world); return; }
    // 旧测试夹具只给布尔 { pressed: true }，没有 held/released/cancelled 生命周期字段：保留旧“按下直接施放”。
    // 真实 GameControls 采样始终带 held/released/cancelled（数值边沿），走新状态机：按下只起预览，抬起才施放。
    const legacyId = AIM_ACTION_IDS.find(id => actions[id] && actions[id].pressed === true && !hasActionLifecycle(actions[id]));
    if (legacyId) {
        clearHeroAim(world);
        castHeroSkillNow(world, config, legacyId);
        return;
    }
    // Esc/取消手势：只清预览，不施放、不扣冷却。
    if (actions.cancel && actions.cancel.pressed) clearHeroAim(world);
    // 同一采样多个 press 时仍只起一个预览，优先级主技能 > 副技能 > 专属技能。
    const pressedId = AIM_ACTION_IDS.find(id => actions[id] && Number(actions[id].pressed) > 0);
    if (pressedId) {
        const skill = skillForSlot(hero, pressedId);
        if (hero.aim && hero.aim.id !== pressedId) clearHeroAim(world);
        if (pressedId === 'skill2' && skill && skill.kind === 'guarding-stance' && hero.stanceRemaining > EPSILON) {
            // 坚壁阵激活时再按一次立即解除（不走预览，不重复计施放、不重置冷却）。
            clearHeroAim(world);
            endStance(world, hero);
            world.feedback = '坚壁阵已解除。';
        } else if (!skill) {
            clearHeroAim(world);
            world.feedback = pressedId === 'skill2' ? '该英雄尚未习得副技能。' : '该英雄尚未习得专属技能。';
        } else {
            const index = AIM_ACTION_IDS.indexOf(pressedId);
            if ((world.cooldowns[index] || 0) > EPSILON) {
                clearHeroAim(world);
                world.feedback = `${skillNameFor(hero, pressedId, skill)}冷却中，请稍候。`;
            } else {
                // 按下只进入预览：beginSkillAim 会给出自动辅助（方向吸附/最近敌/自身半径），不写 cooldowns/casts。
                hero.aim = beginSkillAim(world, config, pressedId, aimDragOf(frame, pressedId));
            }
        }
    }
    for (const id of AIM_ACTION_IDS) {
        const aim = hero.aim;
        const action = actions[id];
        if (!aim || aim.id !== id) continue;
        if (action && Number(action.cancelled) > 0) { clearHeroAim(world); continue; }
        if (action && Number(action.released) > 0) { releaseHeroSkillAim(world, config, aim, aimDragOf(frame, id)); continue; }
        if (action && action.held) { refreshSkillAim(world, config, aim, aimDragOf(frame, id)); continue; }
        // 失焦/重置/暂停导致没有抬起的按下：丢弃预览，绝不施放。
        clearHeroAim(world);
    }
}

function tickVolley(world, config, dt) {
    const hero = world.hero;
    const volley = hero.volley;
    if (!volley) return;
    if (hero.down) { hero.volley = null; return; }
    volley.timer -= dt;
    let guard = 0;
    while (volley.remaining > 0 && volley.timer <= 0 && guard < 4) {
        guard++;
        let target = world.enemies.find(enemy => enemy.id === volley.targetId);
        if (!target || !target.alive || distance(hero, target) > volley.range + 24) target = pickVolleyTarget(world, volley.range);
        if (!target) { volley.remaining = 0; break; }
        volley.targetId = target.id;
        face(hero, target.x - hero.x, target.y - hero.y);
        effect(world, 'volley-shot', hero, Math.max(0.12, config.heroAttackDuration * 0.6), 0, {
            targetX: target.x, targetY: target.y, heroId: hero.id,
        });
        if (damageEnemy(world, target, volley.damage, 'arrow-hit', config)) world.combat.skill2Hits = (world.combat.skill2Hits || 0) + 1;
        volley.remaining--;
        volley.timer += volley.interval;
    }
    if (volley.remaining <= 0) hero.volley = null;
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

/** 普攻范围内最近的“可打敌人”：自动普攻、手动迎战、岩石被敌人抢断共用同一判定。 */
function pickHeroAttackEnemy(world, config) {
    const hero = world.hero;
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
    return nearest;
}

function updateHeroAttack(world, config, dt) {
    const hero = world.hero;
    if (hero.down || hero.recallRemaining > 0 || hero.volley || hero.rooted) return;
    const attackInterval = config.heroAttackInterval / (1 + (hero.hasteRemaining > EPSILON ? (hero.hasteAdd || 0) : 0));
    if (!hero.attack && hero.attackCooldown <= EPSILON) {
        const nearest = pickHeroAttackEnemy(world, config);
        if (nearest) {
            beginAttack(world, hero, nearest, 'attack', config.heroAttackWindup, config.heroAttackDuration, attackInterval);
            hero.disengageRemaining = config.recallDisengageSeconds;
        } else if (world.hooks && typeof world.hooks.findEnemyStructure === 'function') {
            // 附近没有可打敌人时，自动锁定可见/通视的敌方建筑（岩石/路障改为交互按钮，不再自动砸）。
            const structure = world.hooks.findEnemyStructure(hero.x, hero.y, config.heroAttackRange, '');
            if (structure && structure.id) {
                beginAttack(world, hero, { id: 'structure:' + structure.id, x: structure.x, y: structure.y }, 'attack', config.heroAttackWindup, config.heroAttackDuration, attackInterval);
                hero.disengageRemaining = config.recallDisengageSeconds;
            }
        }
    }
    const attack = hero.attack;
    if (!attack) return;
    attack.elapsed += dt;
    // 岩石/路障蓄力中若敌人在普攻范围出现：取消岩石命中，转向最近敌人（不先打石头）。
    if (!attack.resolved && String(attack.targetId == null ? '' : attack.targetId).indexOf('obstacle:') === 0) {
        const urgent = pickHeroAttackEnemy(world, config);
        if (urgent) {
            attack.targetId = urgent.id;
            attack.redirected = true;
            face(hero, urgent.x - hero.x, urgent.y - hero.y);
        }
    }
    if (!attack.resolved && attack.elapsed + EPSILON >= attack.windup) {
        attack.resolved = true; // 即使挥空也已结算，不能以后每帧再次命中。
        const targetId = attack.targetId == null ? '' : String(attack.targetId);
        const enemy = world.enemies.find(item => item.id === targetId);
        if (enemy && enemy.alive && distance(hero, enemy) <= (world.hooks && world.hooks.attackRange ? world.hooks.attackRange(hero, enemy, config.heroAttackRange) : config.heroAttackRange) && clearPath(world.map, hero, enemy)) {
            if (damageEnemy(world, enemy, config.heroAttack, 'normal-hit', config)) revealWoodlandUnit(world, hero);
        } else if (targetId.indexOf('structure:') === 0 && world.hooks && typeof world.hooks.damageEnemyStructure === 'function' && typeof world.hooks.findEnemyStructure === 'function') {
            // 敌方建筑：结算前再确认仍在攻击距离内且可见/通视。
            const structureId = targetId.slice(10);
            const structure = world.hooks.findEnemyStructure(hero.x, hero.y, config.heroAttackRange, structureId);
            if (structure && structure.id) world.hooks.damageEnemyStructure(structure.id, config.heroAttack);
        } else if (targetId.indexOf('obstacle:') === 0 && world.hooks && typeof world.hooks.damageHeroObstacle === 'function' && typeof world.hooks.findHeroObstacle === 'function') {
            // 交互攻击的岩石/路障：结算前再确认目标仍在普攻距离内且未毁。
            const obstacleId = targetId.slice(9);
            const obstacle = world.hooks.findHeroObstacle(hero.x, hero.y, config.heroAttackRange, obstacleId);
            if (obstacle) world.hooks.damageHeroObstacle(obstacleId, config.heroAttack);
        } else if (targetId.indexOf('forward:') === 0) {
            // 交互空挥：只打普攻范围内的敌人（进范围优先）；绝不碰建筑/岩石/路障。
            const forwardEnemy = pickHeroAttackEnemy(world, config);
            if (forwardEnemy) {
                face(hero, forwardEnemy.x - hero.x, forwardEnemy.y - hero.y);
                if (damageEnemy(world, forwardEnemy, config.heroAttack, 'normal-hit', config)) revealWoodlandUnit(world, hero);
            }
        }
    }
    if (attack.elapsed + EPSILON >= attack.duration) hero.attack = null;
}

// ── 英雄对障碍物的交互攻击（岩石/路障）与敌方建筑自动目标 ──
function heroAttackRange(world, config) {
    const source = config || (world && world.combatConfig) || {};
    const value = Number(source.heroAttackRange);
    return Number.isFinite(value) && value > 0 ? value : 0;
}
function obstacleView(raw) {
    if (!raw) return null;
    return {
        id: raw.id == null ? '' : String(raw.id),
        name: raw.name == null ? String(raw.id || '障碍物') : String(raw.name),
        kind: raw.kind || 'obstacle',
        destructible: raw.destructible !== false,
        hp: Math.max(0, Number(raw.hp) || 0),
        maxHp: Math.max(0, Number(raw.maxHp) || 0),
        x: Number(raw.x) || 0,
        y: Number(raw.y) || 0,
        radius: Math.max(0, Number(raw.radius) || 0),
    };
}
/**
 * 找英雄普攻范围内最近的挡路障碍（战役岩石 / 随机战路障）。
 * 不返回树/敌方建筑；英雄倒地或对局结束时返回 null。返回值供 UI 显示交互按钮。
 */
export function findHeroObstacle(world) {
    if (!world || !world.hero || world.hero.down || world.outcome) return null;
    if (!world.hooks || typeof world.hooks.findHeroObstacle !== 'function') return null;
    const range = heroAttackRange(world, world.combatConfig);
    if (!(range > 0)) return null;
    return obstacleView(world.hooks.findHeroObstacle(world.hero.x, world.hero.y, range, ''));
}
/**
 * 交互攻击一次障碍物（按钮点击）：成功开始一次与普攻同规则的 windup/冷却攻击，失败返回原因。
 * 返回值始终是非空提示字符串，由事件监听写入 world.feedback。
 */
export function attackHeroObstacle(world, config, obstacleId) {
    if (!world || !world.hero || world.outcome) return '当前不能攻击障碍物。';
    const hero = world.hero;
    if (hero.down || !(hero.health > 0)) return '英雄倒地中，暂时不能攻击障碍物。';
    if (hero.recallRemaining > 0) return '回城补给引导中，不能攻击障碍物。';
    if (hero.attack) return '英雄正在攻击，等这一击结束。';
    if (hero.volley) return '英雄正在连射，等连射结束。';
    if ((Number(hero.attackCooldown) || 0) > EPSILON) return '英雄攻击还在冷却中，稍候再试。';
    if (!world.hooks || typeof world.hooks.findHeroObstacle !== 'function' || typeof world.hooks.damageHeroObstacle !== 'function') return '当前模式不能攻击障碍物。';
    const cfg = config || world.combatConfig || {};
    // 普攻范围内有可打敌人时不能再先打岩石/路障（交互优先迎战；旧 hero:attack-obstacle 事件也受同一护栏）。
    if (pickHeroAttackEnemy(world, cfg)) return '附近有敌人，先迎战。';
    const range = heroAttackRange(world, cfg);
    const obstacle = obstacleView(obstacleId && world.hooks.findHeroObstacle(hero.x, hero.y, range, obstacleId));
    if (!obstacle || !obstacle.id) return '目标不在英雄攻击距离内，或已经不存在。';
    const interval = Math.max(0.05, Number(cfg.heroAttackInterval) || 1) / (1 + (hero.hasteRemaining > EPSILON ? (hero.hasteAdd || 0) : 0));
    hero.disengageRemaining = Number(cfg.recallDisengageSeconds) || 0;
    beginAttack(world, hero, { id: 'obstacle:' + obstacle.id, x: obstacle.x, y: obstacle.y }, 'attack', cfg.heroAttackWindup, cfg.heroAttackDuration, interval);
    return '英雄开始攻击「' + obstacle.name + '」。';
}

/** 交互攻击（迎战/空挥）与岩石共用同一组冷却/连射/回城校验，任何入口都不绕过冷却。 */
function heroManualAttackGate(world, config) {
    if (!world || !world.hero || world.outcome) return '当前不能攻击。';
    const hero = world.hero;
    if (hero.down || !(hero.health > 0)) return '英雄倒地中，暂时不能攻击。';
    if (hero.recallRemaining > 0) return '回城补给引导中，不能攻击。';
    if (hero.attack) return '英雄正在攻击，等这一击结束。';
    if (hero.volley) return '英雄正在连射，等连射结束。';
    if ((Number(hero.attackCooldown) || 0) > EPSILON) return '英雄攻击还在冷却中，稍候再试。';
    const cfg = config || world.combatConfig || {};
    if (!(heroAttackRange(world, cfg) > 0)) return '当前不能攻击。';
    return '';
}

/** 手按交互迎战一次：只打普攻范围内最近的可打敌人；受与普攻相同的冷却限制。 */
export function attackHeroEnemy(world, config, enemyId = '') {
    const blocked = heroManualAttackGate(world, config);
    if (blocked) return blocked;
    const hero = world.hero;
    const cfg = config || world.combatConfig || {};
    let target = enemyId ? world.enemies.find(enemy => enemy.id === enemyId) : null;
    if (target) {
        const length = distance(hero, target);
        const reach = world.hooks && world.hooks.attackRange ? world.hooks.attackRange(hero, target, cfg.heroAttackRange) : cfg.heroAttackRange;
        if (!target.alive || !canHitEnemy(world, target) || length > reach || !clearPath(world.map, hero, target)) target = null;
    }
    if (!target) target = pickHeroAttackEnemy(world, cfg);
    if (!target) return '附近没有可迎战的敌人。';
    const interval = Math.max(0.05, Number(cfg.heroAttackInterval) || 1) / (1 + (hero.hasteRemaining > EPSILON ? (hero.hasteAdd || 0) : 0));
    hero.disengageRemaining = Number(cfg.recallDisengageSeconds) || 0;
    beginAttack(world, hero, target, 'attack', cfg.heroAttackWindup, cfg.heroAttackDuration, interval);
    world.feedback = '英雄迎战「' + (target.name || target.kindName || '敌人') + '」。';
    return world.feedback;
}

/** 空挥一次：朝当前面向出手；不索敌建筑/岩石。蓄力中若敌人进入普攻范围，结算时优先打敌人。 */
export function attackHeroForward(world, config) {
    const blocked = heroManualAttackGate(world, config);
    if (blocked) return blocked;
    const hero = world.hero;
    const cfg = config || world.combatConfig || {};
    const range = heroAttackRange(world, cfg);
    const interval = Math.max(0.05, Number(cfg.heroAttackInterval) || 1) / (1 + (hero.hasteRemaining > EPSILON ? (hero.hasteAdd || 0) : 0));
    hero.disengageRemaining = Number(cfg.recallDisengageSeconds) || 0;
    beginAttack(world, hero, { id: 'forward:', x: hero.x + hero.facing.x * range, y: hero.y + hero.facing.y * range }, 'attack', cfg.heroAttackWindup, cfg.heroAttackDuration, interval);
    world.feedback = '英雄朝前挥击一次。';
    return world.feedback;
}

function nearestHeroLoot(world) {
    const roster = world.mode === 'campaign' ? world.roster : null;
    if (!roster || !Array.isArray(roster.loot) || world.outcome) return null;
    const hero = world.hero;
    let best = null, bestD = 110;
    for (const item of roster.loot) {
        const d = Math.hypot(item.x - hero.x, item.y - hero.y);
        if (d <= bestD) { bestD = d; best = item; }
    }
    return best;
}

function nearestHeroOwnedPoint(world) {
    const hero = world.hero;
    if (!hero) return null;
    const kinds = ['mine', 'lumberCamp', 'pass', 'market', 'mercenaryCamp'];
    let best = null, bestD = 220;
    for (const item of world.structures || []) {
        if (!item.alive || item.team !== 'player' || kinds.indexOf(item.kind) === -1) continue;
        const d = Math.hypot(item.x - hero.x, item.y - hero.y);
        if (d <= bestD) { bestD = d; best = item; }
    }
    return best;
}

/**
 * 交互按钮唯一判定（DrillUi 显示与 runtime 共用）：有敌在普攻范围 → 迎战；否则
 * 拾取（背包未满）> 可攻击岩石/路障 > 已占领点位；背包满才提示 loot-blocked；都没有 → 空挥。
 * 倒地/结算时不迎战也不空挥。
 */
export function resolveHeroInteract(world, config) {
    const hero = world && world.hero;
    if (!hero) return { type: 'none', anyLoot: false };
    const cfg = config || world.combatConfig || {};
    const roster = world.mode === 'campaign' ? world.roster : null;
    const anyLoot = Boolean(roster && Array.isArray(roster.loot) && roster.loot.length > 0);
    if (!hero.down && !world.outcome) {
        const enemy = pickHeroAttackEnemy(world, cfg);
        if (enemy) return { type: 'enemy', enemy, enemyId: enemy.id };
    }
    const loot = nearestHeroLoot(world);
    const full = Boolean(roster && (roster.inventory || []).length >= 24);
    const obstacle = findHeroObstacle(world);
    const point = nearestHeroOwnedPoint(world);
    if (loot && !full) return { type: 'loot', loot, roster };
    if (obstacle) return { type: 'obstacle', obstacle };
    if (point) return { type: 'point', point };
    if (loot) return { type: 'loot-blocked', loot, roster };
    if (hero.down || world.outcome) return { type: 'none', anyLoot };
    return { type: 'forward', anyLoot };
}

/**
 * 交互键按下统一运行时入口：重新用同一判定决定动作（有敌优先迎战，其次岩石，否则空挥）。
 * payload.obstacleId 只在判定仍是障碍时用于锁定具体目标；拾取/开点位由 UI 自己处理。
 */
export function heroInteract(world, config, payload = {}) {
    if (!world || !world.hero || world.outcome) return '';
    const cfg = config || world.combatConfig || {};
    const context = resolveHeroInteract(world, cfg);
    if (context.type === 'enemy') return attackHeroEnemy(world, cfg, context.enemyId);
    if (context.type === 'obstacle') return attackHeroObstacle(world, cfg, (payload && payload.obstacleId) || context.obstacle.id);
    if (context.type === 'forward') return attackHeroForward(world, cfg);
    // 拾取/点位/背包满或倒地：不发起攻击（UI 负责拾取/面板，或静默让按钮 disabled 状态生效）。
    return '';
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
    world.steps[2] = world.casts[1] > 0 || world.casts[2] > 0 || (world.combat.skill2Hits || 0) > 0 || (world.combat.skill3Hits || 0) > 0;
    world.steps[3] = world.combat.recalls > 0;
    // 清野是退出条件；其余步骤保留为可选训练记录，避免全部击杀后无法补做盾击。
    world.complete = world.steps[0];
}

/**
 * 仅原地修改传入的 world；deltaSeconds 为秒。宿主不调用时即完全冻结。
 * frame.move 的逻辑 +Y 向上，只在 topDownVelocity(..., 'down') 转换一次。
 * 技能输入：frame.actions.{shield,skill2,skill3} 带 held/pressed/released/cancelled 数值边沿，frame.aims[id]
 * 为按下→拖动的屏幕位移；按下只建 world.hero.aim 预览，released 才真正施放/扣冷却。旧测试夹具只给
 * {pressed:true} 时仍按旧语义直接施放一次（兼容 3A/旧调用），新输入不走该分支。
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

export function updateHeroCombat(world, frame, config, deltaSeconds) {
    if (!finite(deltaSeconds) || deltaSeconds <= 0) return;
    const hero = world.hero;
    // 参战被动充能：倒地/战局结束后不再回复；命中/受击充能在伤害链路里挂接。
    if (!hero.down && !world.outcome) addUltimateCharge(world, ULTIMATE_CHARGE_PASSIVE_PER_SEC * deltaSeconds);
    const moveInput = frame && frame.move ? frame.move : { x: 0, y: 0 };
    const input = { x: finite(moveInput.x) ? moveInput.x : 0, y: finite(moveInput.y) ? moveInput.y : 0 };
    // 战役里英雄也要受地形影响：浅滩速度 0.7，平地 1（非战役世界没有该字段，默认 1）。
    const terrainMul = typeof world.heroSpeedMul === 'number' && Number.isFinite(world.heroSpeedMul) && world.heroSpeedMul > 0 ? world.heroSpeedMul : 1;
    const slowMul = hero.slowMul || 1;
    const velocity = topDownVelocity(input, config.heroSpeed * terrainMul * slowMul, 'down');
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
        tickHeroZone(world, config, dt);
        // 任何路径把血量打到 0（DoT/旧状态/外部写入）都在这里转成倒地，不再允许 0HP 站桩。
        if (!hero.down && !(hero.health > 0)) dropHero(world, config);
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
                if (world.mode === 'campaign') logEvent(world, 'hero', `${hero.name}已在出生点满血复活，继续战斗`);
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
                    world.recallCooldown = config.recallCooldown;
                    effect(world, 'recall-complete', hero, config.heroAttackDuration);
                    world.feedback = '回城补给成功，已回到出生点并恢复满血。';
                    teleported = true;
                }
            }
            continue;
        }
        if (!teleported) {
            if (!hero.rooted) travelled += heroMove(world, hero, velocity.x * dt, velocity.y * dt);
            tickVolley(world, config, dt);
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
