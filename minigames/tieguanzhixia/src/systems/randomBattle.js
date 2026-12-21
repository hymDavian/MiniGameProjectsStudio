// 随机对战：随机地形上的多方混战。玩家带部队与盟友一起推掉敌方营寨，
// 敌方建筑全部被摧毁即获胜；我方王城被攻破则失败。
import { createCombatState, applyDamageToHero, spawnEffect } from './heroCombat.js';
import { fireShot, tickShots } from './projectiles.js';
import { moveCampaignUnit, campaignCanWalk, campaignDeepWaterAt } from '../world/campaignNavigation.js';
import { prepareCampaignCrowd } from '../world/campaignCrowd.js';
import { heroEffectiveConfig, pointGuardLimit } from './campaign.js';
import { UNIT_TYPES, canStrikeFlying, FOG_RULES, POINT_GUARD_RULES, PASS_RULES, RUINS_RULES, POINT_BUILD_RULES } from '../config/campaign.js';
import { campaignLineOfSight } from '../world/campaignSight.js';
import { campaignEnemyVisible } from './campaignOrders.js';
import { progressBonus } from './progress.js';
import { normalizeMeta } from '../config/campaignExpansion.js';
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { initBattleOrders, pickProductionKind, rewardSupply, battleUnitPost, battleStation, pushLog, stepBattleOrders, randomTargets } from './randomBattleOrders.js';
import { createBattleEconomy, updateBattleEconomy, recordBattleWorkerLoss } from './randomBattleEconomy.js';
import { createBattleDevelop, updateBattleDevelop } from './randomBattleDevelop.js';
import { createBattleHeroes, updateBattleHeroes, noteBattleKill, officerDown, heroSummary } from './randomBattleHeroes.js';

const STEP = 0.05;
// 可争夺点位：与战役同一批 kind（矿点 / 林场 / 关隘），共用占领条、守备额度与浮动菜单。
const CAPTURE_KINDS = ['mine', 'lumberCamp', 'pass'];
const isCapturePoint = item => Boolean(item && CAPTURE_KINDS.indexOf(item.kind) !== -1);
const pointPostOf = kind => POINT_GUARD_RULES.posts.find(post => post.kind === kind) || null;
// 分点驻守岗位（mine / pass / lumber）：这类兵只守自己的点，不听王城额度与国王令。
const isPointRole = role => Boolean(role) && POINT_GUARD_RULES.posts.some(post => post.role === role);
// 商路关隘在我方手里时，敌军行军变慢（数值沿用战役 PASS_RULES）。
function pointPassSlow(world) {
    const pass = (world.structures || []).find(item => item.alive && item.kind === 'pass' && item.team === 'player');
    return pass ? PASS_RULES.enemySpeedMul : 1;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const logEvent = pushLog;
function onHighGround(world, x, y) {
    const zones = (world.terrain && world.terrain.high) || [];
    for (let i = 0; i < zones.length; i++) {
        const zone = zones[i];
        if (zone && Math.abs(x - zone.x) <= zone.w / 2 && Math.abs(y - zone.y) <= zone.h / 2) return true;
    }
    return false;
}
// 与战役同一套高低差规则：站在高地打低处更疼，从低处仰攻吃亏。
function damageScale(world, fromX, fromY, toX, toY) {
    const fromHigh = onHighGround(world, fromX, fromY), toHigh = onHighGround(world, toX, toY);
    if (fromHigh && !toHigh) return 1.15;
    if (!fromHigh && toHigh) return 0.85;
    return 1;
}
// 发展科技的部队增益倍率（科技没建成时就是 1）。
const developMul = (world, key) => {
    const dev = world.develop;
    const value = dev ? dev[key] : 1;
    return Number.isFinite(value) && value > 0 ? value : 1;
};
function faceUnit(unit, dx, dy) {
    const length = Math.hypot(dx, dy);
    if (length > 0.0001) { unit.facing.x = dx / length; unit.facing.y = dy / length; }
}
function spawnSpot(world, point) {
    for (let radius = 0; radius <= 220; radius += 44) {
        for (let i = 0; i < 8; i++) {
            const angle = (i + world.serial) / 8 * Math.PI * 2;
            const x = point.x + Math.cos(angle) * radius, y = point.y + Math.sin(angle) * radius;
            if (campaignCanWalk(world, x, y)) return { x, y };
        }
    }
    return { x: point.x, y: point.y };
}

export function createRandomBattleWorld(config, progress, options, map) {
    const bonus = progressBonus(progress, progress.threat);
    const combatConfig = heroEffectiveConfig(config, progress.hero, bonus);
    const world = createCombatState(combatConfig, map);
    world.enemies.length = 0;
    world.mode = 'random';
    world.map = map;
    world.terrain = map.terrain;
    world.elapsed = 0;
    world.distance = 0;
    world.heroId = combatConfig.heroId;
    world.heroName = combatConfig.heroName;
    world.bonus = bonus;
    world.combatConfig = combatConfig;
    world.trees = [];
    // 阶段 4：地图上的岩石带真实储量，是工人采石的真实来源（采一趟扣一趟）；采空就废。
    world.rocks = (map.rocks || []).map(rock => ({
        id: rock.id, kind: 'rock', x: rock.x, y: rock.y, node: rock.node || null,
        stoneRemaining: Number(rock.stone) || 0, initialStone: Number(rock.stone) || 0,
    }));
    world.rockObstacles = [];
    world.fog = createBattleFog(world);
    world.waves = { index: 0, nextAt: RANDOM_BATTLE.waves.first, spawned: 0 };
    world.serial = 0;
    // 远程攻击的可见投射物：与世界同一份数组，只做表现。
    world.shots = [];
    world.outcome = null;
    world.report = null;
    world.log = [];
    world.stats = { kills: 0, vaults: 0, buildingsDestroyed: 0, unitsLost: 0, orders: 0, commandChanges: 0 };
    // 军需、编制、守备、兵种配比与军令开局一次备齐，之后只由玩家指令与子步推进改变。
    initBattleOrders(world, bonus);
    world.options = { seed: map.seed, enemies: map.enemies, allies: map.allies };
    // 局外永久成长快照：装备强度按槽位强化等级套用，和战役同一套规则。
    world.metaSnapshot = normalizeMeta(progress.meta);
    world.structures = map.structures.map(definition => {
        const hp = definition.kind === 'keep' && definition.team === 'player'
            ? Math.round(definition.maxHp * (1 + (bonus.keepHealthMul || 0)))
            : definition.maxHp;
        return Object.assign({}, definition, { hp, maxHp: hp, alive: true, hurtTime: 0, defenseTimer: RANDOM_BATTLE.defense.interval * 0.6 });
    });
    // 商路遗迹：中立的一次性探索点，坐标与地图生成的同一份结果对齐，供探索与读数共用。
    world.ruins = world.structures.find(item => item.kind === 'ruins') || null;
    world.allies = [];
    world.factions = map.bases.map(base => ({
        id: base.faction, name: base.name, team: base.team, x: base.x, y: base.y, spawn: base.spawn,
        keepId: base.faction + '-keep',
        cap: base.team === 'player' ? world.cap : base.team === 'ally' ? RANDOM_BATTLE.production.allyCap : RANDOM_BATTLE.production.enemyCap,
        timer: RANDOM_BATTLE.production.firstDelay,
    }));
    const enemyBuildings = world.structures.filter(item => item.team === 'enemy');
    world.objective = {
        type: 'destroy-all', total: enemyBuildings.length, left: enemyBuildings.length, done: false,
        text: '目标：摧毁敌方全部建筑（剩余 ' + enemyBuildings.length + '/' + enemyBuildings.length + ' 座）',
    };
    world.feedback = '随机对战开始：带部队推掉敌方全部建筑，王城被攻破就输。';
    world.hooks = {
        canDamageEnemy: (source, enemy) => Boolean(enemy && enemy.alive),
        enemyDamageScale: (source, enemy) => damageScale(world, source.x, source.y, enemy.x, enemy.y),
        attackRange: (source, target, base) => base,
        onEnemyDefeated: (enemy, source) => { world.stats.kills++; noteBattleKill(world, enemy); rewardSupply(world, 'kill'); logEvent(world, 'kill', '击败' + (enemy.factionName || '敌兵')); },
        effect: (kind, unit, duration, damage, extra) => spawnEffect(world, kind, unit, duration, damage, extra),
        findBlockingRock: (x, y, range) => findStructureTarget(world, x, y, range),
        damageRock: (id, amount) => heroHitStructure(world, id, amount),
    };
    const playerFaction = world.factions.find(item => item.team === 'player');
    const playerMix = RANDOM_BATTLE.initial.player;
    for (let i = 0; i < playerMix.shield; i++) spawnAllyUnit(world, playerFaction, 'shield');
    for (let i = 0; i < playerMix.archer; i++) spawnAllyUnit(world, playerFaction, 'archer');
    world.factions.filter(item => item.team === 'ally').forEach(faction => {
        const mix = RANDOM_BATTLE.initial.ally;
        for (let i = 0; i < mix.shield; i++) spawnAllyUnit(world, faction, 'shield');
        for (let i = 0; i < mix.archer; i++) spawnAllyUnit(world, faction, 'archer');
    });
    world.factions.filter(item => item.team === 'enemy').forEach(faction => {
        // 开局就分好工：先留够守备，剩下的才是进攻部队。
        for (let i = 0; i < RANDOM_BATTLE.initial.enemy; i++) spawnEnemyUnit(world, faction, i < RANDOM_BATTLE.enemyAI.guardPerBase ? 'guard' : 'assault');
    });
    // 采运经济：开局给王城派几名工人，之后金木石粮都靠他们背回王城入库。
    createBattleEconomy(world);
    // 城主自动发展：三线科技自己排自己推，节点数值沿用战役同一份配置。
    createBattleDevelop(world);
    // 英雄队伍与装备：开局配一名带队官，击杀掉落的装备可以拾取、装备，强度套用局外槽位强化。
    createBattleHeroes(world);
    refreshBattleFog(world, true);
    refreshSummary(world);
    return world;
}

// 玩家一方按守备额度分岗位：先补满王城守备，再按矿点→关隘→林场补分点守备，剩下的随军机动。
// 额度上限与战役同一份 pointGuardLimit，不会凭空多出兵，也不会挤掉王城守备。
function nextPlayerRole(world) {
    const quota = world.quotas ? world.quotas.guard : 0;
    const squad = world.allies.filter(item => item.alive && item.team === 'player');
    const guards = squad.filter(item => item.role === 'guard').length;
    if (guards < quota) return 'guard';
    for (const post of POINT_GUARD_RULES.posts) {
        const want = Math.max(0, Math.round(Number(world.quotas ? world.quotas[post.kind] : 0) || 0));
        const limit = pointGuardLimit(world, post.kind);
        if (limit <= 0 || want <= 0) continue;
        const have = squad.filter(item => item.role === post.role).length;
        if (have < Math.min(want, limit)) return post.role;
    }
    return 'mobile';
}

export function spawnBattleUnit(world, faction, kind, role) {
    return spawnAllyUnit(world, faction, kind, role);
}

function spawnAllyUnit(world, faction, kind, forcedRole) {
    const type = UNIT_TYPES[kind] || UNIT_TYPES.shield;
    const spot = spawnSpot(world, faction.spawn);
    const unit = {
        id: 'unit:' + (++world.serial), kind,
        role: faction.team === 'player' ? (forcedRole || nextPlayerRole(world)) : 'ally',
        faction: faction.id, team: faction.team,
        x: spot.x, y: spot.y, spawnX: spot.x, spawnY: spot.y, hp: type.hp, maxHp: type.hp, alive: true,
        facing: { x: 1, y: 0 }, moving: false, hurtTime: 0, radius: type.radius,
        speed: type.speed * developMul(world, 'unitSpeedMul'), attack: type.attack * developMul(world, 'unitAttackMul'), range: type.range, interval: type.interval,
        cooldown: 0, state: 'march', targetId: '', navigationRoute: null, stallTime: 0,
        // 涉水佣兵带 swim：随机地形里的湖泊可以泅渡，其余兵种只能绕浅滩。
        swim: type.swim === true, swimming: false,
        // 飞行兵带 flying（只有远程兵、英雄与箭塔火力打得到）；医疗兵带 heal 治疗半径与治疗量。
        flying: type.flying === true, heal: type.heal || null, healTimer: 0,
    };
    world.allies.push(unit);
    return unit;
}

function spawnEnemyUnit(world, faction, role) {
    // 敌方按兵种轮转出兵：步卒顶线、弓手远程、重卒攻坚，三种数值与外观都不同。
    const order = RANDOM_BATTLE.enemyOrder || ['grunt'];
    world.enemySpawnCursor = (world.enemySpawnCursor || 0) + 1;
    const kind = order[(world.enemySpawnCursor - 1) % order.length];
    const type = (RANDOM_BATTLE.enemyKinds && RANDOM_BATTLE.enemyKinds[kind]) || RANDOM_BATTLE.enemyKinds.grunt;
    const spot = spawnSpot(world, faction.spawn);
    const enemy = {
        id: 'foe:' + (++world.serial), faction: faction.id, factionName: faction.name, external: true,
        kind, kindName: type.name || '敌兵',
        x: spot.x, y: spot.y, homeX: spot.x, homeY: spot.y, spawnX: spot.x, spawnY: spot.y,
        health: type.hp, maxHealth: type.hp, alive: true, radius: type.radius,
        facing: { x: -1, y: 0 }, mode: 'idle', stunRemaining: 0, hurtTime: 0, attack: null, attackCooldown: 0,
        // 阶段 6：守备只在自己营寨附近出手，进攻部队按波次目标推进。
        role: role === 'guard' ? 'guard' : 'assault',
        returnTrail: [{ x: spot.x, y: spot.y }],
        speed: type.speed, attackPower: type.attack, range: type.range, interval: type.interval,
        cooldown: 0, targetId: '', navigationRoute: null, stallTime: 0,
        flying: type.flying === true, heal: type.heal || null, healTimer: 0,
    };
    world.enemies.push(enemy);
    return enemy;
}

function findStructureTarget(world, x, y, range) {
    let best = null, bestGap = Infinity;
    for (const structure of world.structures) {
        // 敌方建筑照旧；商路上的落石路障也能砸开（就是它在挡路）。
        if (!structure.alive || (structure.team !== 'enemy' && structure.kind !== 'barricade')) continue;
        const gap = Math.hypot(structure.x - x, structure.y - y) - (structure.radius || 90);
        if (gap > range + 12 || gap >= bestGap) continue;
        best = structure; bestGap = gap;
    }
    return best ? { id: 'rock:structure:' + best.id, x: best.x, y: best.y } : null;
}
function heroHitStructure(world, id, amount) {
    if (typeof id !== 'string' || id.indexOf('structure:') !== 0) return;
    const structure = world.structures.find(item => item.id === id.slice(10));
    if (structure) hitStructure(world, structure, amount, world.hero);
}

function hitEnemyUnit(world, enemy, amount, source) {
    if (!enemy || !enemy.alive || amount <= 0) return;
    // 飞行兵只有远程兵、英雄与箭塔等工事火力打得到：近战兵白打。
    if (enemy.flying && !canStrikeFlying(source, world.hero)) return;
    const damage = Math.min(enemy.health, amount * (source ? damageScale(world, source.x, source.y, enemy.x, enemy.y) : 1));
    if (damage <= 0) return;
    enemy.health = Math.max(0, enemy.health - damage);
    enemy.hurtTime = 0.22;
    spawnEffect(world, 'attack', { x: enemy.x, y: enemy.y }, 0.22, damage);
    if (enemy.health > 0) return;
    enemy.alive = false;
    enemy.mode = 'dead';
    enemy.attack = null;
    enemy.stunRemaining = 0;
    world.combat.kills++;
    world.stats.kills++;
    noteBattleKill(world, enemy);
    rewardSupply(world, 'kill');
    spawnEffect(world, 'enemy-death', enemy, 0.4);
    logEvent(world, 'kill', '击败' + (enemy.factionName || '敌兵'));
}
function hitAllyUnit(world, unit, amount, source) {
    if (!unit || !unit.alive || amount <= 0) return;
    // 我方飞行兵同样只吃远程兵、英雄与箭塔等工事火力的伤害；敌方近战兵打不到。
    if (unit.flying && !canStrikeFlying(source, world.hero)) return;
    const damage = Math.min(unit.hp, amount * (source ? damageScale(world, source.x, source.y, unit.x, unit.y) : 1));
    if (damage <= 0) return;
    unit.hp = Math.max(0, unit.hp - damage);
    unit.hurtTime = 0.22;
    spawnEffect(world, 'enemy-attack', unit, 0.22, damage);
    if (unit.hp > 0) return;
    // 带队官不算战斗损失：倒下后读秒，到点自己回城归队。
    if (unit.kind === 'officer') { officerDown(world, unit); return; }
    unit.alive = false;
    unit.moving = false;
    world.stats.unitsLost++;
    const type = UNIT_TYPES[unit.kind];
    logEvent(world, 'loss', '我方损失一名' + (type ? type.name : '士兵'));
    // 工人倒下：背上的货丢了，记进采运台账（来源那边的储量不动）。
    if (unit.kind === 'worker') recordBattleWorkerLoss(world, unit);
}
function releaseCollider(world, structure) {
    const colliders = world.map && world.map.colliders;
    if (!colliders || !structure.colliderId) return;
    let removed = false;
    for (let i = colliders.length - 1; i >= 0; i--) {
        if (colliders[i] && colliders[i].id === structure.colliderId) { colliders.splice(i, 1); removed = true; }
    }
    if (removed && world.terrain) world.terrain.structureRevision = (world.terrain.structureRevision || 0) + 1;
}
function hitStructure(world, structure, amount, source) {
    if (!structure || !structure.alive || amount <= 0) return;
    // 野外点位不是能拆的建筑：只能靠部队站在点内把它占下来，不打耐久也不被拆。
    if (isCapturePoint(structure)) return;
    const damage = amount * (source ? damageScale(world, source.x, source.y, structure.x, structure.y) : 1);
    structure.hp = Math.max(0, structure.hp - damage);
    structure.hurtTime = 0.25;
    spawnEffect(world, 'structure-hit', structure, 0.25, damage);
    if (structure.hp > 0) return;
    structure.alive = false;
    releaseCollider(world, structure);
    spawnEffect(world, 'structure-down', structure, 0.9, 0);
    if (structure.team === 'enemy') {
        world.stats.buildingsDestroyed++;
        rewardSupply(world, 'structure');
    }
    // 落石路障被拆开：通路恢复，顺手落一份石料进库存（记在奖励台账，不算工人入库）。
    if (structure.kind === 'barricade') {
        const reward = RANDOM_BATTLE.barricade.stoneReward;
        world.resources.stone = (Number(world.resources.stone) || 0) + reward;
        if (world.economy) world.economy.bonusStone = (world.economy.bonusStone || 0) + reward;
        world.stats.barricadesCleared = (world.stats.barricadesCleared || 0) + 1;
        logEvent(world, 'structure', '拆开' + structure.name + '：去路打通，得石 ' + reward);
        world.feedback = structure.name + '已拆开：商路去路打通，顺手收下石 ' + reward + '。';
        return;
    }
    logEvent(world, 'structure', structure.name + '被摧毁');
    const enemyLeft = world.structures.filter(item => item.team === 'enemy' && item.alive).length;
    if (structure.kind === 'pointTower') {
        // 分点箭塔被拆：点位还在，想要火力可以重修。
        world.feedback = structure.name + '被拆掉了，这个点位失去箭塔火力，需要的话可以重修。';
        checkOutcome(world);
        return;
    }
    world.feedback = structure.team === 'enemy'
        ? structure.name + '被摧毁，敌方建筑还剩 ' + enemyLeft + ' 座。'
        : structure.name + '被摧毁，' + (structure.team === 'ally' ? '盟友' : '我方') + '少了这座工事。';
    checkOutcome(world);
}

// 每个单位先按军令与守备定岗，再在锚点附近找能打的目标；守备与驻守不打建筑。
function pickSquadTarget(world, unit, post) {
    const anchor = post.anchor;
    const reach = post.engageRadius;
    let bestUnit = null, bestUnitDist = Infinity;
    for (const enemy of world.enemies) {
        if (!enemy.alive) continue;
        // 近战兵不追飞行兵，省得白跑一趟；远程兵照常打。
        if (enemy.flying && !canStrikeFlying(unit, world.hero)) continue;
        if (Math.hypot(enemy.x - anchor.x, enemy.y - anchor.y) > reach && dist(unit, enemy) > reach) continue;
        const gap = dist(unit, enemy);
        if (gap < bestUnitDist) { bestUnitDist = gap; bestUnit = enemy; }
    }
    if (bestUnit) return { kind: 'unit', ref: bestUnit };
    if (post.focus && post.focus.alive) return { kind: 'structure', ref: post.focus };
    if (!post.structureReach) return null;
    let bestStructure = null, bestStructureDist = Infinity;
    for (const structure of world.structures) {
        if (!structure.alive) continue;
        // 敌方建筑是主目标；商路上的落石路障真的挡路，只在「跟着英雄走」时顺手拆，不做远程指派。
        const barricade = structure.kind === 'barricade';
        if (structure.team !== 'enemy' && !(barricade && post.follow)) continue;
        if (post.follow && Math.hypot(structure.x - world.hero.x, structure.y - world.hero.y) > post.structureReach) continue;
        const gap = dist(unit, structure);
        if (gap < bestStructureDist) { bestStructureDist = gap; bestStructure = structure; }
    }
    return bestStructure ? { kind: 'structure', ref: bestStructure } : null;
}

// 医疗兵：每隔一段给附近伤得最重的己方单位（包括英雄）回血，并飘一个绿色 +N。敌我各用一份。
function stepMedicHeal(world, healer, dt, side) {
    const rule = healer.heal;
    if (!rule) return;
    healer.healTimer = Math.max(0, (healer.healTimer || 0) - dt);
    if (healer.healTimer > 0) return;
    const enemySide = side === 'enemy';
    const pool = enemySide ? world.enemies : world.allies;
    let best = null, bestRatio = 0.999, bestHealth = 0, bestMax = 0;
    const consider = (item, current, max) => {
        if (!(current > 0) || !(max > 0)) return;
        if (Math.hypot(item.x - healer.x, item.y - healer.y) > rule.radius) return;
        const ratio = current / max;
        if (ratio < bestRatio) { bestRatio = ratio; best = item; bestHealth = current; bestMax = max; }
    };
    for (const item of pool) {
        if (!item || !item.alive || item === healer) continue;
        consider(item, enemySide ? item.health : item.hp, enemySide ? item.maxHealth : item.maxHp);
    }
    // 英雄不在 allies 名单里，以前永远治不到；单独算一个，倒地时不能靠回血站起来。
    const hero = enemySide ? null : world.hero;
    if (hero && !hero.down) consider(hero, hero.health, hero.maxHealth);
    if (!best) { healer.healTimer = 0.4; return; }
    healer.healTimer = rule.interval;
    const amount = Math.min(rule.amount, bestMax - bestHealth);
    if (amount <= 0) return;
    const healed = bestHealth + amount;
    if (enemySide || best === hero) best.health = healed;
    else best.hp = healed;
    fireShot(world, healer, best, { style: 'mote', foe: enemySide });
    spawnEffect(world, 'heal', { x: best.x, y: best.y }, 0.5, amount);
    world.stats.heals = (world.stats.heals || 0) + 1;
}

function stepAllyUnits(world, dt) {
    for (const unit of world.allies) {
        if (!unit.alive) continue;
        // 工人只干采运，不接敌、不听军令；他们的行动在 updateBattleEconomy 里。
        if (unit.kind === 'worker') continue;
        unit.hurtTime = Math.max(0, unit.hurtTime - dt);
        // 医疗兵先给附近受伤的同伴与英雄回血，再照常跟着军令走。
        if (unit.heal) stepMedicHeal(world, unit, dt, 'ally');
        // 会水的兵种进深水时记一个标记，画面按它画水纹；顺手记一次泅渡次数。
        if (unit.swim) {
            const wet = campaignDeepWaterAt(world, unit.x, unit.y);
            if (wet && !unit.swimming && world.stats) world.stats.waderSwims = (world.stats.waderSwims || 0) + 1;
            unit.swimming = wet;
        }
        const post = battleUnitPost(world, unit);
        const target = pickSquadTarget(world, unit, post);
        if (target) {
            const reach = target.kind === 'unit' ? unit.range + 12 : (target.ref.radius || 90) + unit.range + 14;
            const gap = dist(unit, target.ref);
            faceUnit(unit, target.ref.x - unit.x, target.ref.y - unit.y);
            if (gap > reach) {
                const moved = moveCampaignUnit(world, unit, target.ref.x, target.ref.y, unit.speed, dt, reach);
                unit.moving = moved > 0.2;
                unit.state = 'march';
                markAdvanced(world, unit);
            } else {
                unit.moving = false;
                unit.state = 'attack';
                unit.cooldown -= dt;
                if (unit.cooldown <= 0) {
                    unit.cooldown = unit.interval;
                    // 弓手放箭、飞行兵投掷；近战兵 shotStyle 为空，不产生投射物。
                    fireShot(world, unit, target.ref);
                    if (target.kind === 'unit') hitEnemyUnit(world, target.ref, unit.attack, unit);
                    else hitStructure(world, target.ref, unit.attack, unit);
                }
            }
            continue;
        }
        const station = battleStation(unit, post.anchor);
        if (Math.hypot(station.x - unit.x, station.y - unit.y) > 40) {
            const moved = moveCampaignUnit(world, unit, station.x, station.y, unit.speed, dt, 30);
            unit.moving = moved > 0.2;
            markAdvanced(world, unit);
        } else unit.moving = false;
        unit.state = 'hold';
    }
    compactUnits(world.allies);
}

// 阶段 6 敌方行为：守备只在自己营寨附近出手；进攻部队听波次指定的目标（王城或我方点位）；
// 营寨门口出现入侵者时，附近回得来的敌兵先回头打人。
function enemyHome(world, enemy) {
    return world.structures.find(item => item.id === (enemy.faction + '-keep')) || null;
}
function nearestIntruder(world, enemy, cx, cy, radius) {
    let best = null, bestGap = Infinity;
    for (const unit of world.allies) {
        if (!unit.alive || unit.kind === 'worker') continue;
        // 近战兵打不到飞行兵，不会白跑一趟；远程兵照常打。
        if (unit.flying && !canStrikeFlying(enemy, world.hero)) continue;
        const gap = Math.hypot(unit.x - cx, unit.y - cy);
        if (gap > radius || gap >= bestGap) continue;
        bestGap = gap; best = { kind: 'unit', ref: unit };
    }
    const hero = world.hero;
    if (hero && !hero.down) {
        const gap = Math.hypot(hero.x - cx, hero.y - cy);
        if (gap <= radius && gap < bestGap) { bestGap = gap; best = { kind: 'hero', ref: hero }; }
    }
    return best;
}
function pickEnemyTarget(world, enemy) {
    const rule = RANDOM_BATTLE.enemyAI;
    const home = enemyHome(world, enemy);
    // 回防：自己营寨门口有人，回得来的部队先回头打入侵者。
    if (home && home.alive) {
        const intruder = nearestIntruder(world, enemy, home.x, home.y, rule.defendRadius);
        if (intruder && Math.hypot(enemy.x - home.x, enemy.y - home.y) <= rule.defendRecall) return intruder;
    }
    // 守备：只打营寨附近的，没有就回营寨旁站着（见 stepEnemyUnits）。
    if (enemy.role === 'guard') {
        const anchor = home || { x: enemy.homeX, y: enemy.homeY };
        return nearestIntruder(world, enemy, anchor.x, anchor.y, rule.guardLeash);
    }
    // 进攻：先看波次指定打什么。
    const order = world.waves && world.waves.targetId
        ? world.structures.find(item => item.id === world.waves.targetId && item.alive)
        : null;
    if (order && isCapturePoint(order)) {
        // 点位已经不在我方手里，这一波就到此为止，原地待命。
        if (order.team !== 'player') return null;
        const gap = Math.hypot(enemy.x - order.x, enemy.y - order.y);
        const leash = (order.radius || 90) + rule.pointHoldChase;
        const guard = nearestIntruder(world, enemy, order.x, order.y, leash);
        if (guard && gap <= leash) return guard;
        // 开进点里站住（不拆建筑），占领进度就按在场人数掉。
        if (gap > (order.radius || 90) + 20) return { kind: 'post', ref: order };
        return null;
    }
    const close = nearestIntruder(world, enemy, enemy.x, enemy.y, RANDOM_BATTLE.aggro.hero + 120);
    if (close) return close;
    if (order) return { kind: 'structure', ref: order };
    let bestStructure = null, structureDist = Infinity;
    for (const structure of world.structures) {
        if (!structure.alive || (structure.team !== 'player' && structure.team !== 'ally')) continue;
        // 点位不属于“拆的建筑”，敌军压到点上靠在场僵持来抢，不会拆掉它。
        if (isCapturePoint(structure)) continue;
        const gap = dist(enemy, structure);
        if (gap < structureDist) { structureDist = gap; bestStructure = structure; }
    }
    return bestStructure ? { kind: 'structure', ref: bestStructure } : null;
}

function stepProduction(world, dt) {
    for (const faction of world.factions) {
        const keep = world.structures.find(item => item.id === faction.keepId);
        if (!keep || !keep.alive) continue;
        const alive = faction.team === 'enemy'
            ? world.enemies.filter(item => item.alive && item.faction === faction.id).length
            : world.allies.filter(item => item.alive && item.kind !== 'worker' && item.kind !== 'officer' && item.faction === faction.id).length;
        // 玩家一方：正在训练的新兵也占编制名额，不能靠同时排产超过上限。
        const queued = faction.team === 'player' && world.training ? world.training.length : 0;
        if (alive + queued >= faction.cap) { faction.timer = Math.max(faction.timer, 2); continue; }
        faction.timer -= dt;
        if (faction.timer > 0) continue;
        faction.timer = RANDOM_BATTLE.production.interval;
        if (faction.team === 'enemy') {
            // 每个营寨先留够守备，再往外交进攻部队。
            const ai = RANDOM_BATTLE.enemyAI;
            const guards = world.enemies.filter(item => item.alive && item.faction === faction.id && item.role === 'guard').length;
            spawnEnemyUnit(world, faction, guards < ai.guardPerBase ? 'guard' : 'assault');
        }
        else if (faction.team === 'player') spawnAllyUnit(world, faction, pickProductionKind(world));
        else spawnAllyUnit(world, faction, world.serial % 2 === 0 ? 'shield' : 'archer');
    }
}

// 敌方波次反扑：按固定节奏从还活着的敌方营寨压一波兵出来，给玩家制造回防压力。
function stepWaves(world, dt) {
    const rule = RANDOM_BATTLE.waves;
    const waves = world.waves || (world.waves = { index: 0, nextAt: rule.first, spawned: 0 });
    if (world.outcome) return;
    waves.nextAt -= dt;
    if (waves.nextAt > 0) return;
    waves.nextAt = rule.interval;
    if (world.enemies.filter(item => item.alive).length >= rule.maxAlive) return;
    const bases = world.factions.filter(faction => {
        if (faction.team !== 'enemy') return false;
        const keep = world.structures.find(item => item.id === faction.keepId);
        return Boolean(keep && keep.alive);
    });
    if (!bases.length) return;
    waves.index++;
    const span = rule.size[1] - rule.size[0] + 1;
    const count = rule.size[0] + ((waves.index - 1) % span);
    // 波次协同：这一波统一打一个目标——要么我主王城，要么我们占下的野外点位。
    const modes = RANDOM_BATTLE.enemyAI.waveTargets || ['keep'];
    const mode = modes[(waves.index - 1) % modes.length];
    const owned = world.structures.filter(item => item.alive && isCapturePoint(item) && item.team === 'player');
    let target = mode === 'point' && owned.length ? owned[(waves.index - 1) % owned.length] : null;
    if (!target) target = world.structures.find(item => item.alive && item.team === 'player' && item.kind === 'keep') || null;
    waves.targetId = target ? target.id : '';
    waves.targetName = target ? target.name : '';
    let spawned = 0;
    for (let i = 0; i < count; i++) {
        const faction = bases[(waves.index + i) % bases.length];
        if (spawnEnemyUnit(world, faction, 'assault')) spawned++;
    }
    if (!spawned) return;
    waves.spawned += spawned;
    world.feedback = '第 ' + waves.index + ' 波反扑：敌方营寨压来 ' + spawned + ' 名敌兵'
        + (waves.targetName ? '，直奔' + waves.targetName : '') + '，注意回防。';
    logEvent(world, 'wave', world.feedback);
}

function stepEnemyUnits(world, config, dt) {
    const combatConfig = world.combatConfig || config;
    const passSlow = pointPassSlow(world);
    for (const enemy of world.enemies) {
        if (!enemy.alive) continue;
        if (enemy.stunRemaining > 0) {
            enemy.stunRemaining = Math.max(0, enemy.stunRemaining - dt);
            enemy.attack = null;
            continue;
        }
        if (enemy.heal) stepMedicHeal(world, enemy, dt, 'enemy');
        const target = pickEnemyTarget(world, enemy);
        if (!target) {
            // 没目标：守备回自己营寨旁站好；进攻部队原地待命（守点的兵就站在点里）。
            const home = enemy.role === 'guard' ? enemyHome(world, enemy) : null;
            if (home && home.alive) {
                const angle = ((Number(String(enemy.id).split(':')[1]) || 0) % 8) / 8 * Math.PI * 2;
                const radius = (home.radius || 110) + 70;
                const rx = home.x + Math.cos(angle) * radius, ry = home.y + Math.sin(angle) * radius;
                if (Math.hypot(enemy.x - rx, enemy.y - ry) > RANDOM_BATTLE.enemyAI.returnArrive) {
                    enemy.mode = 'return';
                    moveCampaignUnit(world, enemy, rx, ry, enemy.speed * passSlow, dt, 40);
                    markAdvanced(world, enemy);
                    continue;
                }
            }
            enemy.mode = 'idle';
            continue;
        }
        // 波次目标是点位：开进去站住就行，不拆建筑（占领进度由 stepPoints 按在场人数算）。
        if (target.kind === 'post') {
            const gap = dist(enemy, target.ref);
            const stop = Math.max(30, (target.ref.radius || 90) * 0.6);
            enemy.mode = gap > stop ? 'march' : 'idle';
            if (gap > stop) {
                faceUnit(enemy, target.ref.x - enemy.x, target.ref.y - enemy.y);
                moveCampaignUnit(world, enemy, target.ref.x, target.ref.y, enemy.speed * passSlow, dt, stop);
                markAdvanced(world, enemy);
            }
            continue;
        }
        const reach = target.kind === 'unit' ? enemy.range + 12
            : target.kind === 'hero' ? enemy.range + 8
                : (target.ref.radius || 90) + enemy.range + 14;
        const gap = dist(enemy, target.ref);
        faceUnit(enemy, target.ref.x - enemy.x, target.ref.y - enemy.y);
        if (gap > reach) {
            enemy.mode = 'chase';
            // 关隘在我方手里时，敌军行军按 PASS_RULES 的统一倍率变慢。
            moveCampaignUnit(world, enemy, target.ref.x, target.ref.y, enemy.speed * passSlow, dt, reach);
            markAdvanced(world, enemy);
            continue;
        }
        enemy.mode = 'idle';
        enemy.cooldown -= dt;
        if (enemy.cooldown > 0) continue;
        enemy.cooldown = enemy.interval;
        fireShot(world, enemy, target.ref, { foe: true });
        if (target.kind === 'hero') {
            const amount = enemy.attackPower * damageScale(world, enemy.x, enemy.y, target.ref.x, target.ref.y);
            applyDamageToHero(world, amount, combatConfig);
            spawnEffect(world, 'enemy-attack', target.ref, 0.22, amount);
        } else if (target.kind === 'unit') hitAllyUnit(world, target.ref, enemy.attackPower, enemy);
        else hitStructure(world, target.ref, enemy.attackPower, enemy);
    }
    compactUnits(world.enemies);
}

function stepStructureDefense(world, dt, config) {
    const defense = RANDOM_BATTLE.defense;
    const combatConfig = world.combatConfig || config;
    for (const structure of world.structures) {
        if (!structure.alive) continue;
        structure.hurtTime = Math.max(0, structure.hurtTime - dt);
        const pointTower = structure.kind === 'pointTower';
        if (structure.kind !== 'keep' && structure.kind !== 'tower' && !pointTower) continue;
        // 分点箭塔跟着点位走：点位不在我方手里就哑火。
        if (pointTower && !pointTowerReady(world, structure)) continue;
        structure.defenseTimer = Math.max(0, structure.defenseTimer - dt);
        if (structure.defenseTimer > 0) continue;
        // 分点箭塔按战役那份工事规则射击（260 像素 / 22 伤害 / 1.6 秒），王城与营寨走原来的守备火力。
        const range = pointTower ? POINT_BUILD_RULES.towerRange : defense.range + (structure.radius || 90);
        const hostile = structure.team === 'enemy'
            ? world.allies.filter(item => item.alive)
            : world.enemies.filter(item => item.alive);
        let target = null, bestDist = Infinity;
        for (const candidate of hostile) {
            const gap = dist(structure, candidate);
            if (gap > range || gap >= bestDist) continue;
            // 箭塔与营寨王城的守备火力都能对空，飞行兵不再免疫工事火力。
            if (candidate.flying && !canStrikeFlying(structure, world.hero)) continue;
            target = candidate; bestDist = gap;
        }
        // 敌方营寨与箭塔的火力也打英雄：以前只扫我方小兵，英雄站在塔下反而一发都吃不到。
        const hero = structure.team === 'enemy' ? world.hero : null;
        let heroHit = false;
        if (hero && !hero.down) {
            const gap = dist(structure, hero);
            if (gap <= range && gap < bestDist) { heroHit = true; bestDist = gap; }
        }
        const interval = pointTower ? POINT_BUILD_RULES.towerInterval : defense.interval;
        const damage = pointTower ? POINT_BUILD_RULES.towerDamage : defense.damage;
        structure.defenseTimer = (target || heroHit) ? interval : 0.5;
        if (!target && !heroHit) continue;
        const foeTower = structure.team === 'enemy';
        if (heroHit) {
            fireShot(world, structure, hero, { style: 'bolt', foe: foeTower });
            const amount = damage * damageScale(world, structure.x, structure.y, hero.x, hero.y);
            applyDamageToHero(world, amount, combatConfig);
            spawnEffect(world, 'enemy-attack', hero, 0.22, amount);
            continue;
        }
        fireShot(world, structure, target, { style: 'bolt', foe: foeTower });
        if (structure.team === 'enemy') hitAllyUnit(world, target, damage, structure);
        else hitEnemyUnit(world, target, damage, structure);
    }
}

// ── 战争迷雾：与战役同一套三态（0 未探索 / 1 已探明 / 2 当前可见）、同一份视野半径与高地加成，
// 小兵、盟友部队、己方建筑都是视野源；迷雾外的敌军与敌方建筑不显示、不报数、也不能下令。
const FOG_CELL = 48;
const FOG_INTERVAL = 0.2;
function createBattleFog(world) {
    const cols = Math.max(1, Math.ceil((world.map.width || 0) / FOG_CELL));
    const rows = Math.max(1, Math.ceil((world.map.height || 0) / FOG_CELL));
    return {
        cols, rows, cell: FOG_CELL, state: new Uint8Array(cols * rows), timer: 0,
        heroRadius: 5, allyRadius: 3, baseRadius: 5, sparse: false,
        unknown: cols * rows, seenCells: 0, visibleCells: 0, blocked: 0, version: 0,
    };
}
function markFogCells(world, x, y, radiusCells, blockedSet) {
    const fog = world.fog;
    const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
    const r = radiusCells;
    for (let gy = cy - r; gy <= cy + r; gy++) {
        if (gy < 0 || gy >= fog.rows) continue;
        for (let gx = cx - r; gx <= cx + r; gx++) {
            if (gx < 0 || gx >= fog.cols) continue;
            if ((gx - cx) * (gx - cx) + (gy - cy) * (gy - cy) > r * r) continue;
            const index = gy * fog.cols + gx;
            if (!campaignLineOfSight(world, x, y, (gx + 0.5) * fog.cell, (gy + 0.5) * fog.cell, [])) {
                if (blockedSet) blockedSet.add(index);
                continue;
            }
            fog.state[index] = 2;
        }
    }
}
function refreshBattleFog(world, initial) {
    const fog = world.fog;
    if (!fog) return;
    const state = fog.state;
    for (let i = 0; i < state.length; i++) if (state[i] === 2) state[i] = 1;
    if (initial) state.fill(0);
    const blocked = new Set();
    const hero = world.hero;
    if (hero && !hero.down) markFogCells(world, hero.x, hero.y, fog.heroRadius + (onHighGround(world, hero.x, hero.y) ? FOG_RULES.highHeroBonus : 0), blocked);
    for (const ally of world.allies || []) {
        if (ally.alive && ally.hp > 0) markFogCells(world, ally.x, ally.y, fog.allyRadius + (onHighGround(world, ally.x, ally.y) ? FOG_RULES.highAllyBonus : 0), blocked);
    }
    for (const item of world.structures || []) {
        if (!item.alive || item.team !== 'player') continue;
        // 占下的关隘额外多看几格；矿点与林场和其它己方建筑同一份半径。
        const extra = item.kind === 'pass' ? RANDOM_BATTLE.points.passVision : 0;
        markFogCells(world, item.x, item.y, fog.baseRadius + extra + (onHighGround(world, item.x, item.y) ? FOG_RULES.highBaseBonus : 0), blocked);
    }
    let unknown = 0, seen = 0, visible = 0;
    for (let i = 0; i < state.length; i++) {
        const value = state[i];
        if (value === 0) unknown++;
        else { seen++; if (value === 2) visible++; }
    }
    fog.unknown = unknown; fog.seenCells = seen; fog.visibleCells = visible;
    fog.blocked = blocked.size;
    fog.version = (fog.version || 0) + 1;
}
function updateBattleFog(world, dt) {
    if (!world.fog) return;
    world.fog.timer -= dt;
    if (world.fog.timer > 0) return;
    world.fog.timer = FOG_INTERVAL;
    refreshBattleFog(world, false);
}
// 迷雾外的敌军不显示、不报数，也不允许当命令目标。
function visibleToPlayer(world, target) {
    if (!world.fog || !target) return true;
    return campaignEnemyVisible(world, target);
}

// 部队真的离开出生点一段距离后记一笔，供只读观察判断 AI 混战是否在推进。
function markAdvanced(world, unit) {
    if (!world.stats || world.stats.aiAdvanced) return;
    if (Math.hypot(unit.x - (unit.spawnX || unit.x), unit.y - (unit.spawnY || unit.y)) > 150) world.stats.aiAdvanced = 1;
}
function compactUnits(list) {
    let count = 0;
    for (let i = 0; i < list.length; i++) { const item = list[i]; if (item.alive) list[count++] = item; }
    list.length = count;
    return list;
}

function checkOutcome(world) {
    if (world.outcome) return;
    const enemyBuildings = world.structures.filter(item => item.team === 'enemy');
    const left = enemyBuildings.filter(item => item.alive).length;
    world.objective.total = enemyBuildings.length;
    world.objective.left = left;
    if (enemyBuildings.length > 0 && left === 0) { finishBattle(world, 'victory'); return; }
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    if (keep && !keep.alive) finishBattle(world, 'defeat');
}
function finishBattle(world, result) {
    if (world.outcome) return;
    world.outcome = result;
    world.objective.done = result === 'victory';
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    world.report = {
        result,
        seconds: Math.round(world.elapsed || 0),
        kills: world.stats.kills,
        buildings: world.stats.buildingsDestroyed,
        enemyTotal: world.objective.total,
        enemyLeft: world.objective.left,
        keepRate: keep ? Math.round((keep.hp / keep.maxHp) * 100) : 0,
        unitsAlive: world.allies.filter(item => item.alive).length,
        recruited: world.stats.recruited || 0,
        built: world.stats.built || 0,
        enemies: world.options.enemies,
        allies: world.options.allies,
        seed: world.options.seed,
    };
    world.feedback = result === 'victory' ? '敌方建筑全部被摧毁，随机对战胜利！' : '我方王城被攻破，随机对战失败。';
    logEvent(world, 'end', world.feedback);
}

// 玩家自己修的箭塔：选一处离王城不远、能走通的空地落成，带碰撞体，自动射击靠近的敌军。
function towerSpot(world, keep) {
    const base = (keep.radius || 112) + 96;
    for (let ring = 0; ring < 4; ring++) {
        const radius = base + ring * 72;
        for (let i = 0; i < 12; i++) {
            const angle = i / 12 * Math.PI * 2 + 0.45;
            const x = keep.x + Math.cos(angle) * radius, y = keep.y + Math.sin(angle) * radius;
            if (x < 80 || y < 80 || x > world.map.width - 80 || y > world.map.height - 80) continue;
            if (!campaignCanWalk(world, x, y)) continue;
            if (world.structures.some(item => item.alive && Math.hypot(item.x - x, item.y - y) < (item.radius || 90) + 84)) continue;
            return { x, y };
        }
    }
    return { x: keep.x + base, y: keep.y };
}

function finishTowerBuild(world, job) {
    // 分点箭塔与王城箭塔共用同一份施工队列，落成时按工单分派。
    if (job && job.kind === 'pointTower') { finishPointTower(world, job); return; }
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    if (!keep || !keep.alive) { world.feedback = '王城已被攻破，箭塔停工。'; return; }
    const spec = RANDOM_BATTLE.structures.tower;
    const spot = towerSpot(world, keep);
    world.structureSerial = (world.structureSerial || 0) + 1;
    const id = 'player-tower-' + world.structureSerial;
    const structure = {
        id, kind: 'tower', team: 'player', faction: 'player', name: '我方箭塔',
        x: spot.x, y: spot.y, w: spec.w, h: spec.h, hp: spec.hp, maxHp: spec.hp, radius: spec.radius,
        alive: true, hurtTime: 0, defenseTimer: RANDOM_BATTLE.defense.interval * 0.5,
        colliderId: 'collider:' + id, built: true,
    };
    world.structures.push(structure);
    world.map.colliders.push({
        id: structure.colliderId,
        transform: { x: spot.x, y: spot.y, width: spec.w, height: spec.h, rotation: 0, anchorX: 0.5, anchorY: 0.5 },
        collider: {
            enabled: true, shape: 'rect', bodyType: 'static', offsetX: 0, offsetY: -Math.round(spec.h * 0.16), rotation: 0,
            width: Math.round(spec.w * 0.68), height: Math.round(spec.h * 0.32), isTrigger: false, group: 'world', mask: ['player'],
        },
    });
    if (world.terrain) world.terrain.structureRevision = (world.terrain.structureRevision || 0) + 1;
    world.stats.built++;
    pushLog(world, 'build', '箭塔落成，开始守王城');
    world.feedback = '箭塔落成：靠近王城的敌军会自动挨箭。';
}

// 分点工事（只搬箭塔）：占下的点位旁可修一座箭塔，位置在点旁能走通的空地，不再叠碰撞体（不改寻路）；
// 塔跟着点位走：点位不在我方手里就哑火，被拆掉后点位还在就能重修。
function pointTowerSpot(world, point) {
    const spec = RANDOM_BATTLE.pointTower;
    const margin = 90;
    const tries = [{ x: point.x + spec.offset.x, y: point.y + spec.offset.y }];
    for (let ring = 0; ring < 4; ring++) {
        const radius = 118 + ring * 66;
        for (let i = 0; i < 12; i++) {
            const angle = i / 12 * Math.PI * 2 + 0.4;
            tries.push({ x: point.x + Math.cos(angle) * radius, y: point.y + Math.sin(angle) * radius });
        }
    }
    for (let i = 0; i < tries.length; i++) {
        const spot = tries[i];
        if (spot.x < margin || spot.y < margin || spot.x > world.map.width - margin || spot.y > world.map.height - margin) continue;
        if (!campaignCanWalk(world, spot.x, spot.y)) continue;
        const blocked = world.structures.some(item => item.alive && item.id !== point.id
            && Math.hypot(item.x - spot.x, item.y - spot.y) < (item.radius || 90) + spec.radius + 20);
        if (blocked) continue;
        return spot;
    }
    return { x: point.x + spec.offset.x, y: point.y + spec.offset.y };
}

function pointTowerReady(world, structure) {
    const point = (world.structures || []).find(item => item.id === structure.postId);
    return Boolean(point && point.alive && point.team === 'player');
}

function pointTowerState(world, point) {
    if (!point) return '';
    if ((world.structures || []).some(item => item.alive && item.kind === 'pointTower' && item.postId === point.id)) return 'built';
    const job = (world.builds || []).find(item => item.kind === 'pointTower' && item.pointId === point.id);
    return job ? 'building' : '';
}

function finishPointTower(world, job) {
    const point = (world.structures || []).find(item => item.alive && item.id === job.pointId);
    if (!point) { world.feedback = '点位已不在场，箭塔停工。'; return; }
    if (world.structures.some(item => item.alive && item.kind === 'pointTower' && item.postId === point.id)) return;
    const spec = RANDOM_BATTLE.pointTower;
    const spot = pointTowerSpot(world, point);
    world.structureSerial = (world.structureSerial || 0) + 1;
    const id = 'point-tower-' + world.structureSerial;
    const structure = {
        id, kind: 'pointTower', postId: point.id, postKind: point.kind, team: 'player', faction: 'player',
        name: point.name + '箭塔', built: true,
        x: spot.x, y: spot.y, w: spec.w, h: spec.h, hp: spec.hp, maxHp: spec.hp, radius: spec.radius,
        alive: true, hurtTime: 0, defenseTimer: 1.2, cooldown: 0,
    };
    world.structures.push(structure);
    if (world.terrain) world.terrain.structureRevision = (world.terrain.structureRevision || 0) + 1;
    world.stats.built++;
    pushLog(world, 'build', point.name + '箭塔落成');
    world.feedback = point.team === 'player'
        ? point.name + '箭塔落成：' + POINT_BUILD_RULES.towerRange + ' 像素内的敌军会自动挨箭，连飞行兵也打。'
        : point.name + '箭塔落成，但点位不在手里：占回来它才开火。';
}

// ── 野外可争夺点位：和战役同一套口径——己方真实部队（工人不算）站在点位内才累积占领进度，
// 敌方单位在场就僵持；占满归我方。占下之后工人会来这里采运，货背回王城才算入库（见 randomBattleEconomy）。
const pointGainText = kind => {
    if (kind === 'mine') return '工人会来这里采金';
    if (kind === 'lumberCamp') return '工人会来这里伐木';
    if (kind === 'pass') return '工人会来这里收粮';
    return '工人会开始采运';
};
function stepPoints(world, dt) {
    const rule = RANDOM_BATTLE.points;
    const radius = rule.presenceRadius;
    for (const point of world.structures) {
        if (!point.alive || !isCapturePoint(point)) continue;
        let allies = 0, enemies = 0;
        for (const unit of world.allies) {
            if (!unit.alive || unit.kind === 'worker' || unit.kind === 'officer') continue;
            if (Math.hypot(unit.x - point.x, unit.y - point.y) <= radius) allies++;
        }
        // 英雄本人靠近也算在场，可独自参与占领。
        const hero = world.hero;
        if (hero && !hero.down && Math.hypot(hero.x - point.x, hero.y - point.y) <= radius) allies++;
        for (const foe of world.enemies) {
            if (!foe.alive) continue;
            if (Math.hypot(foe.x - point.x, foe.y - point.y) <= radius) enemies++;
        }
        point.garrison = allies;
        point.contested = enemies > 0;
        if (point.team === 'player') {
            if (enemies > 0) {
                // 敌兵压到点上、守军又被清光的时候才掉进度，掉光就掉回中立。
                if (!allies) point.capture = Math.max(0, (Number(point.capture) || 0) - dt * rule.decayRate * Math.min(3, enemies));
                if (point.capture <= 0) {
                    point.team = 'neutral'; point.capture = 0;
                    world.feedback = point.name + '失守：守军被打散，重新派部队占回来。';
                    logEvent(world, 'point', point.name + '失守');
                }
            } else {
                point.capture = Math.min(1, (Number(point.capture) || 0) + dt * rule.captureRate);
            }
            continue;
        }
        if (enemies > 0 || allies <= 0) {
            if (!enemies) point.capture = Math.max(0, (Number(point.capture) || 0) - dt * rule.decayRate);
            continue;
        }
        // 英雄能清守军也能带路，但要真部队在场才占得下来，这点与战役一致。
        point.capture = Math.min(1, (Number(point.capture) || 0) + dt * rule.captureRate * Math.min(3, allies));
        if (point.capture >= 1) {
            point.team = 'player'; point.capture = 1; point.contested = false;
            world.feedback = point.name + '已占领：' + pointGainText(point.kind)
                + (point.kind === 'pass' ? '，视野外扩且敌军行军变慢' : '') + '。';
            logEvent(world, 'point', '占领' + point.name);
        }
    }
}
function pointText(point) {
    const owned = point.team === 'player';
    const percent = Math.round(Math.max(0, Math.min(1, Number(point.capture) || 0)) * 100);
    const state = owned ? '已占领' : point.contested ? '僵持中' : point.garrison ? '占领中' : '中立';
    const parts = [point.name + '：' + state + ' · 占领 ' + percent + '% · 点内我方 ' + (point.garrison || 0) + ' 名'];
    if (owned) {
        if (point.kind === 'pass') parts.push('视野外扩，敌军行军 ×' + PASS_RULES.enemySpeedMul);
        parts.push('工人在此' + (point.kind === 'mine' ? '采金' : point.kind === 'lumberCamp' ? '伐木' : '收粮') + '，背着回王城才入库');
    } else parts.push('英雄靠近或派兵站进点内即可占领');
    return parts.join(' · ');
}
function pointSummary(world) {
    return (world.structures || []).filter(item => item.alive && isCapturePoint(item)).map(item => {
        const post = pointPostOf(item.kind);
        const tower = pointTowerState(world, item);
        return {
            id: item.id, kind: item.kind, name: item.name, owned: item.team === 'player',
            capture: Math.round(Math.max(0, Math.min(1, Number(item.capture) || 0)) * 100),
            garrison: item.garrison || 0, contested: Boolean(item.contested),
            role: post ? post.role : '',
            quota: Math.max(0, Math.round(Number(world.quotas && world.quotas[item.kind]) || 0)),
            limit: pointGuardLimit(world, item.kind),
            tower,
            text: pointText(item) + (tower === 'built' ? ' · 点旁箭塔在守' : tower === 'building' ? ' · 箭塔施工中' : ''),
        };
    });
}

// 发展科技的战场效果：免费箭塔直接落成；修补队只在王城附近没敌人时缓修，打了就不修。
// ── 阶段 4：商路遗迹与岩石路障。遗迹是一次性探索点：要带至少 1 名士兵守在旁边搜几秒，
// 英雄独自搜不算；搜完把金与石直接入库（数值沿用战役 RUINS_RULES.reward）。
function stepRuins(world, dt) {
    const ruins = world.ruins;
    if (!ruins) return;
    const hero = world.hero;
    ruins.soldiers = world.allies.filter(unit => unit.alive && unit.hp > 0 && unit.kind !== 'worker' && unit.kind !== 'officer' && dist(unit, ruins) <= RANDOM_BATTLE.ruins.presenceRadius).length
        + (hero && !hero.down && dist(hero, ruins) <= RANDOM_BATTLE.ruins.presenceRadius ? 1 : 0);
    if (ruins.explored) return;
    if (ruins.soldiers <= 0) return;
    // 人撤走了就停在原地，进度既不清零也不倒扣。
    ruins.progress = Math.min(1, (Number(ruins.progress) || 0) + dt / Math.max(1, RANDOM_BATTLE.ruins.exploreSeconds));
    if (ruins.progress < 1) return;
    ruins.explored = true;
    ruins.team = 'player';
    ruins.at = Math.round(world.elapsed || 0);
    const reward = RUINS_RULES.reward;
    world.resources.gold = (Number(world.resources.gold) || 0) + reward.gold;
    world.resources.stone = (Number(world.resources.stone) || 0) + reward.stone;
    if (world.economy) {
        world.economy.treasureGold = (world.economy.treasureGold || 0) + reward.gold;
        world.economy.treasureStone = (world.economy.treasureStone || 0) + reward.stone;
    }
    world.stats.explored = (world.stats.explored || 0) + 1;
    world.feedback = '商路遗迹已探明：搜出金 ' + reward.gold + '、石 ' + reward.stone + '，直接记入库存。';
    logEvent(world, 'point', '探索商路遗迹：得金 ' + reward.gold + '、石 ' + reward.stone);
}

// 遗迹与路障的读数：全部按当前真实状态生成，界面与总结直接取用。
function updateBattleFeatureInfo(world) {
    const cfg = RANDOM_BATTLE.ruins;
    const reward = RUINS_RULES.reward;
    const ruins = world.ruins;
    if (!ruins) world.ruinsInfo = null;
    else if (ruins.explored) {
        world.ruinsInfo = {
            state: 'explored', progress: 100, soldiers: ruins.soldiers || 0,
            text: '遗迹：' + cfg.name + '已探明 · 搜出金 ' + reward.gold + '、石 ' + reward.stone,
        };
    } else {
        const percent = Math.round(Math.max(0, Math.min(1, Number(ruins.progress) || 0)) * 100);
        world.ruinsInfo = {
            state: 'unknown', progress: percent, soldiers: ruins.soldiers || 0,
            text: '遗迹：' + cfg.name + (percent > 0 ? '搜索中 ' + percent + '%' : '还没探明')
                + ' · 英雄靠近或士兵站到旁边搜 ' + cfg.exploreSeconds + ' 秒（一次得金 ' + reward.gold
                + '、石 ' + reward.stone + '）',
        };
    }
    const barricades = (world.structures || []).filter(item => item.kind === 'barricade');
    const rocks = world.rocks || [];
    const left = rocks.filter(rock => (Number(rock.stoneRemaining) || 0) > 0).length;
    const stoneLeft = rocks.reduce((sum, rock) => sum + Math.max(0, Number(rock.stoneRemaining) || 0), 0);
    const parts = [];
    barricades.forEach(item => {
        parts.push(item.name + (item.alive
            ? ' 耐久 ' + Math.ceil(item.hp) + '/' + item.maxHp + '（挡路，可砸开）'
            : ' 已拆开（去路恢复）'));
    });
    parts.push('可采岩石 ' + left + '/' + rocks.length + ' 块（还剩石料 ' + stoneLeft + '）');
    world.rockInfo = {
        text: '岩石：' + parts.join(' · '),
        rocks: rocks.length, rocksLeft: left, stoneRemaining: stoneLeft,
        barricades: barricades.length, barricadesLeft: barricades.filter(item => item.alive).length,
    };
}

function stepDevelopEffects(world, dt) {
    const dev = world.develop;
    if (!dev) return;
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    if (dev.freeTower > 0 && keep && keep.alive) {
        dev.freeTower -= 1;
        finishTowerBuild(world);
    }
    if (!dev.keepRepair || !keep || !keep.alive || keep.hp >= keep.maxHp) return;
    const near = world.enemies.some(foe => foe.alive && Math.hypot(foe.x - keep.x, foe.y - keep.y) <= 420);
    if (near) return;
    keep.hp = Math.min(keep.maxHp, keep.hp + keep.maxHp * 0.012 * dt);
}

function refreshSummary(world) {
    // 遗迹与岩石路障的读数每帧按真实状态重算一次，界面、小地图与总结读同一份。
    updateBattleFeatureInfo(world);
    const enemyBuildings = world.structures.filter(item => item.team === 'enemy');
    const left = enemyBuildings.filter(item => item.alive).length;
    world.objective.total = enemyBuildings.length;
    world.objective.left = left;
    world.objective.text = '目标：摧毁敌方全部建筑（剩余 ' + left + '/' + enemyBuildings.length + ' 座）';
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    const terrain = world.terrain || {};
    const zoneCount = list => Array.isArray(list) ? list.length : 0;
    const terrainText = '地形：湖泊 ' + zoneCount(terrain.water) + ' · 浅滩 ' + zoneCount(terrain.ford)
        + ' · 崖壁 ' + zoneCount(terrain.cliff) + ' · 斜坡 ' + zoneCount(terrain.ramp)
        + ' · 高地 ' + zoneCount(terrain.high) + ' · 泥沼 ' + zoneCount(terrain.mud)
        + ' · 急流 ' + zoneCount(terrain.rush) + ' · 树 ' + (world.map && world.map.decorCount || 0);
    const supply = world.supply || world.resources || { gold: 0, wood: 0, stone: 0, food: 0 };
    const squad = world.allies.filter(item => item.alive && item.team === 'player' && item.kind !== 'officer');
    const postGuard = squad.filter(item => isPointRole(item.role));
    world.randomInfo = {
        terrainText,
        supply: {
            gold: Math.floor(supply.gold), wood: Math.floor(supply.wood),
            stone: Math.floor(Number(supply.stone) || 0), food: Math.floor(supply.food),
        },
        // 工人与采运台账：人数、上限与真实卸货量都取同一份记账。
        workers: world.allies.filter(item => item.alive && item.kind === 'worker').length,
        workerCap: world.economy ? world.economy.workerCap : 0,
        economy: world.economy ? {
            deliveredGold: Math.floor(world.economy.deliveredGold || 0),
            deliveredWood: Math.floor(world.economy.deliveredWood || 0),
            deliveredFood: Math.floor(world.economy.deliveredFood || 0),
            lostGold: Math.floor(world.economy.lostGold || 0),
            workerLosses: world.economy.workerLosses || 0,
        } : null,
        cap: world.cap || 0,
        guard: squad.filter(item => item.role === 'guard').length,
        postGuards: postGuard.length,
        mobile: squad.filter(item => item.role !== 'guard' && !isPointRole(item.role)).length,
        // 野外点位读数：占领百分比、点内人数、驻守额度与收益全写在这里，界面直接取用。
        points: pointSummary(world),
        ruinsText: world.ruinsInfo ? world.ruinsInfo.text : '',
        ruinProgress: world.ruinsInfo ? world.ruinsInfo.progress : 0,
        ruinsExplored: Boolean(world.ruins && world.ruins.explored),
        rockText: world.rockInfo ? world.rockInfo.text : '',
        rocksLeft: world.rockInfo ? world.rockInfo.rocksLeft : 0,
        rocksTotal: world.rockInfo ? world.rockInfo.rocks : 0,
        rockStoneLeft: world.rockInfo ? world.rockInfo.stoneRemaining : 0,
        barricadesLeft: world.rockInfo ? world.rockInfo.barricadesLeft : 0,
        barricadesCleared: world.stats.barricadesCleared || 0,
        // 带队官与装备：倒退、归队、装备加成与战利品全取同一份 summary。
        hero: heroSummary(world),
        pointPass: Boolean((world.structures || []).find(item => item.alive && item.kind === 'pass' && item.team === 'player')),
        command: world.command ? { type: world.command.type, targetId: world.command.targetId, label: world.command.label } : null,
        kingOrders: world.kingOrders || 0,
        kingOrdersMax: world.kingOrdersMax || 0,
        training: (world.training || []).map(job => ({ kind: job.kind, remaining: Math.ceil(job.remaining) })),
        builds: (world.builds || []).map(job => ({ kind: job.kind, remaining: Math.ceil(job.remaining) })),
        towers: world.structures.filter(item => item.alive && item.built && (item.kind === 'tower' || item.kind === 'pointTower')).length,
        pointTowers: world.structures.filter(item => item.alive && item.kind === 'pointTower').length,
        waveIndex: world.waves ? world.waves.index : 0,
        waveNextIn: world.waves ? Math.max(0, Math.ceil(world.waves.nextAt)) : null,
        waveTarget: world.waves ? world.waves.targetName || '' : '',
        // 敌方分工：守备守自己营寨，进攻部队按波次目标压过来。
        enemyGuards: world.enemies.filter(item => item.alive && item.role === 'guard' && visibleToPlayer(world, item)).length,
        enemyAssault: world.enemies.filter(item => item.alive && item.role !== 'guard' && visibleToPlayer(world, item)).length,
        targets: randomTargets(world),
        seed: world.options.seed,
        enemies: world.options.enemies,
        allies: world.options.allies,
        enemyBuildingsLeft: left,
        enemyBuildingsTotal: enemyBuildings.length,
        playerUnits: world.allies.filter(item => item.alive && item.kind !== 'worker' && item.kind !== 'officer' && item.team === 'player').length,
        allyUnits: world.allies.filter(item => item.alive && item.kind !== 'worker' && item.team === 'ally').length,
        enemyUnits: world.enemies.filter(item => item.alive && visibleToPlayer(world, item)).length,
        enemyKinds: (RANDOM_BATTLE.enemyOrder || []).reduce((acc, kind) => {
            acc[kind] = world.enemies.filter(item => item.alive && item.kind === kind && visibleToPlayer(world, item)).length;
            return acc;
        }, {}),
        playerKinds: world.allies.filter(item => item.alive && item.kind !== 'worker' && item.kind !== 'officer' && item.team === 'player').reduce((acc, unit) => {
            acc[unit.kind] = (acc[unit.kind] || 0) + 1;
            return acc;
        }, {}),
        keepHp: keep ? Math.round(keep.hp) : 0,
        keepMaxHp: keep ? Math.round(keep.maxHp) : 0,
        outcome: world.outcome || '',
        report: world.report || null,
        factions: world.factions.map(faction => ({
            id: faction.id, name: faction.name, team: faction.team,
            buildings: world.structures.filter(item => item.faction === faction.id && item.alive).length,
            units: faction.team === 'enemy'
                ? world.enemies.filter(item => item.alive && item.faction === faction.id && visibleToPlayer(world, item)).length
                : world.allies.filter(item => item.alive && item.faction === faction.id).length,
        })),
        log: (world.log || []).slice(-4).map(item => ({ t: item.t, text: item.text })),
    };
}

export function updateRandomBattle(world, config, dt) {
    if (!world || world.mode !== 'random' || !world.map || !finite(dt) || dt <= 0) return;
    if (world.outcome) { world.complete = false; refreshSummary(world); return; }
    let remaining = Math.min(dt, 0.5);
    while (remaining > 0.000001 && !world.outcome) {
        const step = Math.min(STEP, remaining);
        remaining -= step;
        prepareCampaignCrowd(world);
        stepBattleOrders(world, step, { spawnUnit: (item, faction, kind) => spawnAllyUnit(item, faction, kind), completeBuild: finishTowerBuild });
        stepProduction(world, step);
        stepWaves(world, step);
        stepPoints(world, step);
        stepRuins(world, step);
        updateBattleHeroes(world, step);
        updateBattleEconomy(world, step);
        updateBattleDevelop(world, step);
        stepDevelopEffects(world, step);
        stepAllyUnits(world, step);
        stepEnemyUnits(world, config, step);
        stepStructureDefense(world, step, config);
        updateBattleFog(world, step);
        checkOutcome(world);
    }
    tickShots(world, Math.min(dt, 0.5));
    world.complete = false;
    refreshSummary(world);
}
