// 随机对战：随机地形上的多方混战。玩家带部队与盟友一起推掉敌方营寨，
// 敌方建筑全部被摧毁即获胜；我方王城被攻破则失败。
import { createCombatState, applyDamageToHero, spawnEffect, heroStanceAllyMul } from './heroCombat.js';
import { fireShot, tickShots } from './projectiles.js';
import { moveCampaignUnit, campaignCanWalk, campaignDeepWaterAt } from '../world/campaignNavigation.js';
import { prepareCampaignCrowd } from '../world/campaignCrowd.js';
import { heroEffectiveConfig, pointGuardLimit, updateNeutralFacilities, spawnNeutralZone, tickNeutralZones, tickCombatStatusEffects, applyEnemySkillStatus, ensureCombatStatusFields } from './campaign.js';
import { canStrikeFlying, FOG_RULES, POINT_GUARD_RULES, PASS_RULES, RUINS_RULES, POINT_BUILD_RULES, MERCENARY_RULES } from '../config/campaign.js';
import { combatMultiplier, formationOf, behaviorOf, isKitingRanged, KITING_GAP_RATIO } from '../config/shared/combat.js';
import { approachStopRange, kiteRetreatPoint, marchTowardTarget, prefersSiegeTarget, holdLineKeepsTarget, behaviorEngageRadius } from './formationAi.js';
import { DEFAULT_FACTION_ID, getFaction, resolveHero, heroIdsOf, unitsOf, randomBattleUnitsOf, randomBattleInitialOf } from '../config/factions/registry.js';
import { AURA_RADIUS, resetAuraFields, applyAuraToUnit } from './heroAura.js';
import { officerOf, isOfficer } from './officerUnit.js';
import { isFieldCombatant, isSquadCombatant, friendlyUnits, enemyTargetUnits } from './battleRules.js';
import { stepOfficerAssault, tickOfficerCooldown } from './officerControl.js';
import { resolveBattleOutcome } from './battleOutcome.js';
import {
    RESOURCE_LEAD_VICTORY, SURVIVE_WAVES_VICTORY, BOSS_KILL_VICTORY, CONTROL_HOLD_VICTORY, LAST_STANDING_VICTORY, bossKillConfigOf,
    initRandomObjective, syncRandomObjectiveText, stepAlternateVictoryProgress,
    evaluateRandomBattleOutcome, randomVictoryFeedback, applyEnemyCampVictoryGate,
} from './randomBattleVictory.js';
import {
    initRandomDiplomacy, stepRandomDiplomacy, shouldUseTrioDiplomacy,
    areHostile, noteDiplomacyDamage, diplomacyFactionId,
} from './randomBattleDiplomacy.js';
import { runBattleLoop, stepAllyUnits as stepAllyUnitsShared, stepEnemyUnits as stepEnemyUnitsShared } from './battleLoop.js';
import { initVault } from './vaultCore.js';
import { initReserve } from './reserveCore.js';
import { healNearby } from './healing.js';
import { antiMountedOf, applyMountedSlow, stepSupportAbilities, splashAround, stepEngineerRepair, stepStealthDetection, tryPyromancerBlaze, tickAllyBlazeZones, applyWarlockCurse, warlockCurseSplash } from './unitAbilities.js';
import { stepEngineerTrapWork, tickFieldTraps } from './campaignFieldTraps.js';
import { tickBloodrage } from './factionBloodrage.js';
import { tickTotems, stepShamanTotemWork } from './factionTotems.js';
import { applyHuntOnKill } from './factionHunt.js';
import { initCorpseState, tickCorpseHarvest, noteBattleCorpse, corpseTrainAffordable, corpseTrainShortage, payCorpseTrain, resolveCorpseTrainCost, seedBoneEconomy, dropBoneWorkerCargo } from './factionCorpses.js';
import { loadGlobalMeta, saveGlobalMeta } from './progressService.js';
import { computeWeeklyScore, recordWeeklyScore } from './metaContainers.js';
import { applyBonePlague, bonePlagueSplash } from './factionPlague.js';
import { applyWoodlandHeroTraits, applyWoodlandUnitFields, revealWoodlandUnit, tickWoodlandStealth } from './factionStealth.js';
import { tickWoodlandRoot, tickWoodlandBark } from './factionRoot.js';
import { applyFactionStructureScaling, applyFactionTowerHp, scaledTowerDamage, scaledTowerInterval, scaledTowerCost, siegeStructureAttackMul, mountedSpeedMulOf, allyHeavyDamageTakenMul } from './factionSpecialization.js';
import { siegeCrewAttackMul } from './factionSiege.js';
import { stepPointCapture } from './captureCore.js';
import { stepRuinsProgress } from './ruinsCore.js';
import { campaignLineOfSight } from '../world/campaignSight.js';
import { campaignEnemyVisible } from './campaignOrders.js';
import { neutralMonsterById, neutralFactionById, NEUTRAL_MONSTERS, NEUTRAL_FACTIONS } from '../config/neutralMonsters.js';
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { initBattleOrders, pickProductionKind, rewardSupply, battleUnitPost, battleStation, pushLog, stepBattleOrders, randomTargets } from './randomBattleOrders.js';
import { createBattleEconomy, updateBattleEconomy, recordBattleWorkerLoss } from './randomBattleEconomy.js';
import { createBattleDevelop, updateBattleDevelop } from './randomBattleDevelop.js';
import { createBattleHeroes, updateBattleHeroes, noteBattleKill, officerDown, heroSummary } from './randomBattleHeroes.js';
import {
    assignEnemyPersonalities, enemyAiForFaction, enemySpawnOrderForFaction, enemyProductionInterval,
    averageEnemyWaveInterval, waveSizeForEnemyPersonality, formatEnemyPersonalities,
} from './randomBattleAiPersonality.js';
import { createRng } from '../world/randomBattleMap.js';

const STEP = 0.05;
const MAX_ENEMIES = 40;
const NEUTRAL_ROSTER = NEUTRAL_MONSTERS;
// 可争夺点位：与战役同一批 kind（矿点 / 林场 / 关隘），共用占领条、守备额度与浮动菜单。
const CAPTURE_KINDS = ['mine', 'lumberCamp', 'pass'];
const isCapturePoint = item => Boolean(item && CAPTURE_KINDS.indexOf(item.kind) !== -1);
// 中立功能建筑与遗迹不参与攻城/被拆，敌军也不把它们当拆迁目标。
const FACILITY_KINDS = ['market', 'mercenaryCamp', 'spring'];
const isNeutralFacility = item => Boolean(item && FACILITY_KINDS.indexOf(item.kind) !== -1);
const isProtectedStructure = item => Boolean(item && (isCapturePoint(item) || isNeutralFacility(item) || item.kind === 'ruins'));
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
    // 未登记的 factionId 归一成默认阵营；英雄/兵种/科技/开局兵全部按本族配置读取。
    const factionDef = getFaction((progress && progress.factionId) || DEFAULT_FACTION_ID);
    const factionId = factionDef.id;
    // 随机对战不继承战役局外成长：天赋/圣物/军功阶/主城加血/兵种全局加成都不参与；
    // 传空 bonus，英雄只吃本局配置（随机战自己的科技/装备/带队官在各自系统里算）。
    const bonus = {};
    const combatConfig = heroEffectiveConfig(config, progress.hero, bonus, factionId);
    const world = createCombatState(combatConfig, map);
    world.faction = { id: factionId, config: factionDef.config };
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
    const heroDef = resolveHero(factionId, progress.hero) || resolveHero(factionId, heroIdsOf(factionId)[0]);
    applyWoodlandHeroTraits(world.hero, heroDef);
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
    world.fieldTraps = [];
    initCorpseState(world);
    // 远程攻击的可见投射物：与世界同一份数组，只做表现。
    world.shots = [];
    world.outcome = null;
    world.report = null;
    world.log = [];
    world.stats = { kills: 0, vaults: 0, buildingsDestroyed: 0, unitsLost: 0, orders: 0, commandChanges: 0 };
    // 军需、编制、守备、兵种配比与军令开局一次备齐，之后只由玩家指令与子步推进改变。
    initBattleOrders(world, bonus);
    world.mapMeta = map.mapMeta || (options && options.mapMeta) || {};
    world.options = {
        seed: map.seed,
        enemies: map.enemies,
        allies: map.allies,
        mapArchetype: (options && options.mapArchetype) || (world.mapMeta.archetypeId) || 'standard',
        biome: (options && options.biome) || (world.mapMeta.biomeId) || 'grassland',
        enemyPersonality: (options && options.enemyPersonality) || 'balanced',
        pace: (options && options.pace) || (world.mapMeta.paceId) || 'medium',
        victoryRule: (options && options.victoryRule) || (world.mapMeta && world.mapMeta.lobbyVictoryChoice) || 'map-default',
    };
    world.weeklyChallenge = Boolean(options && options.weeklyChallenge);
    // 随机战不再读取战役局外成长快照（meta/天赋/圣物/槽位强化一律不生效）；留空对象给旧读取方安全兜底。
    world.metaSnapshot = {};
    world.structures = map.structures.map(definition => Object.assign({}, definition, {
        hp: definition.maxHp, maxHp: definition.maxHp, alive: true, hurtTime: 0,
        defenseTimer: RANDOM_BATTLE.defense.interval * 0.6,
    }));
    // 商路遗迹：中立的一次性探索点，坐标与地图生成的同一份结果对齐，供探索与读数共用。
    world.ruins = world.structures.find(item => item.kind === 'ruins') || null;
    world.allies = [];
    world.factions = map.bases.map(base => ({
        id: base.faction, name: base.name, team: base.team, x: base.x, y: base.y, spawn: base.spawn,
        keepId: base.faction + '-keep',
        cap: base.team === 'player' ? world.cap : base.team === 'ally' ? RANDOM_BATTLE.production.allyCap : RANDOM_BATTLE.production.enemyCap,
        timer: RANDOM_BATTLE.production.firstDelay,
    }));
    applyEnemyCampVictoryGate(world.mapMeta, world.factions.filter(item => item.team === 'enemy').length);
    const enemyBuildings = world.structures.filter(item => item.team === 'enemy');
    initRandomObjective(world, enemyBuildings.length);
    const meta = world.mapMeta || {};
    const mapLine = meta.archetypeName
        ? '地图「' + meta.archetypeName + '」·' + (meta.biomeName || '草原') + '·' + (meta.timeOfDay || '白昼') + (meta.weather || '晴')
        : '';
    const winHint = meta.victoryRule === RESOURCE_LEAD_VICTORY
        ? '占多数野外分矿、工人运回资源领先可计时取胜；亦可推掉敌方全部建筑。王城被攻破就输。'
        : meta.victoryRule === SURVIVE_WAVES_VICTORY
            ? '守住王城并击退全部反扑波次即胜；亦可推掉敌方全部建筑。王城被攻破就输。'
            : meta.victoryRule === BOSS_KILL_VICTORY
                ? '击败地图中央野怪首领即胜；亦可推掉敌方全部建筑。王城被攻破就输。'
                : meta.victoryRule === CONTROL_HOLD_VICTORY
                    ? '占多数野外分点并守满计时即胜；亦可推掉敌方全部建筑。王城被攻破就输。'
                    : meta.victoryRule === LAST_STANDING_VICTORY
                        ? '三方混战：两敌营可临时结盟，主寨最后存活即胜；亦可拆光敌营。王城被攻破就输。'
                        : '带部队推掉敌方全部建筑，王城被攻破就输。';
    world.feedback = '随机对战开始：' + winHint + (mapLine ? ' ' + mapLine + '。' : '');
    world.hooks = {
        canDamageEnemy: (source, enemy) => Boolean(enemy && enemy.alive),
        enemyDamageScale: (source, enemy) => damageScale(world, source.x, source.y, enemy.x, enemy.y),
        attackRange: (source, target, base) => base,
        // 带队官/自动技能的伤害入口：复用随机战自己的命中结算（地形倍率、统计、掉落、击杀事件都在 hitEnemyUnit 内）。
        // 以前随机战没有这个 hook，导致真实 standby 的 rapid-volley / lancer-charge 无法造成伤害。
        damageEnemy: (enemy, amount, kind, source) => {
            if (!enemy || !enemy.alive) return;
            hitEnemyUnit(world, enemy, amount, source || world.hero);
        },
        onEnemyDefeated: (enemy, source) => {
            world.stats.kills++; noteBattleKill(world, enemy); rewardSupply(world, 'kill'); logEvent(world, 'kill', '击败' + (enemy.factionName || '敌兵'));
            applyHuntOnKill(world, enemy, source);
            // 召唤者战死：麾下召唤物脱战回营地，不再跟随。
            if (enemy.summon) {
                for (const m of world.enemies) {
                    if (m.alive && m.neutral && m.minionOf === enemy.id) {
                        m.minionOf = null; m.homeX = enemy.homeX; m.homeY = enemy.homeY;
                    }
                }
            }
        },
        effect: (kind, unit, duration, damage, extra) => spawnEffect(world, kind, unit, duration, damage, extra),
        // 通用伤害入口：地面区/DoT 对英雄走 damageHero，对友军/带队官走 damageAlly。
        damageHero: amount => applyDamageToHero(world, amount, combatConfig),
        // 地面区/DoT 是范围/持续效果：对飞行友军同样生效（与战役 enemy skills 口径一致），不套用“近战打不到飞行”的单次攻击过滤。
        damageAlly: (unit, amount) => {
            if (isWorldEnemyUnit(world, unit)) hitEnemyUnit(world, unit, amount, null);
            else hitAllyUnit(world, unit, amount, null, true);
        },
        // 交互障碍：随机战只有落石路障（barricade）；英雄本人不自动攻击，改 UI 点击一次（普通部队跟随拆的既有玩法保持不变）。
        findHeroObstacle: (x, y, range, obstacleId) => findBattleHeroObstacle(world, x, y, range, obstacleId),
        damageHeroObstacle: (id, amount) => heroHitBattleObstacle(world, id, amount),
        // 英雄无敌人时自动攻击的敌方建筑（team==='enemy'，不含 barricade；要求可见+LOS）。
        findEnemyStructure: (x, y, range, targetId) => findBattleEnemyStructure(world, x, y, range, targetId),
        damageEnemyStructure: (id, amount) => heroHitBattleStructure(world, id, amount),
    };
    const playerFaction = world.factions.find(item => item.team === 'player');
    // 开局兵按本族 randomBattle.initial（人族=盾3弓2 / 盟友盾2弓2）；新阵营没配时按本族前两个兵种生成。
    const initial = randomBattleInitialOf(factionId);
    world.allyKinds = Object.keys(initial.ally);
    Object.keys(initial.player).forEach(kind => {
        for (let i = 0; i < initial.player[kind]; i++) spawnAllyUnit(world, playerFaction, kind);
    });
    world.factions.filter(item => item.team === 'ally').forEach(faction => {
        Object.keys(initial.ally).forEach(kind => {
            for (let i = 0; i < initial.ally[kind]; i++) spawnAllyUnit(world, faction, kind);
        });
    });
    assignEnemyPersonalities(world, options || world.options);
    world.factions.filter(item => item.team === 'enemy').forEach(faction => {
        const guardsNeeded = enemyAiForFaction(world, faction.id).guardPerBase;
        for (let i = 0; i < RANDOM_BATTLE.initial.enemy; i++) {
            spawnEnemyUnit(world, faction, i < guardsNeeded ? 'guard' : 'assault');
        }
    });
    // 采运经济：开局给王城派几名工人，之后金木石粮都靠他们背回王城入库。
    createBattleEconomy(world);
    seedBoneEconomy(world);
    // 英雄金库：工人运回金默认 20% 划入（独立于公共库存；城主自动发展只能花公共金）；每局重置、不写存档。
    initVault(world);
    // 城主储备线：局内公共库存底部水位 + 暂停城主自动花费；每局重置、不写存档。
    initReserve(world);
    // 城主自动发展：三线科技自己排自己推，节点数值沿用战役同一份配置。
    createBattleDevelop(world);
    // 英雄队伍与装备：带队官用玩家真实待命英雄；击杀掉落装备只算本局，不继承战役局外槽位强化。
    createBattleHeroes(world, progress);
    // 带队官统一从权威别名读取（world.officer / world.roster.officer 同一对象）；补状态字段以便吃 slow/dot/healReduce。
    const randomOfficer = officerOf(world);
    if (randomOfficer) ensureCombatStatusFields(randomOfficer);
    // 中立野怪营地：随机战场中部落一批，接敌贴身士兵与英雄。
    spawnRandomNeutralCamps(world);
    initRandomDiplomacy(world);
    if (meta.victoryRule === BOSS_KILL_VICTORY || meta.victoryRule === LAST_STANDING_VICTORY) syncRandomObjectiveText(world);
    refreshBattleFog(world, true);
    refreshSummary(world);
    applyFactionStructureScaling(world);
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
    const pool = unitsOf(world.faction ? world.faction.id : DEFAULT_FACTION_ID);
    // 传入的兵种不在本族表里（旧调用/脏进度）时退回本族第一个兵种，而不是写死 pool.shield。
    const usable = kind && pool[kind] ? kind : (Object.keys(pool).find(id => id !== 'worker') || '');
    const type = pool[usable];
    if (!type) return null;
    const spot = spawnSpot(world, faction.spawn);
    const unit = {
        id: 'unit:' + (++world.serial), kind: usable,
        role: faction.team === 'player' ? (forcedRole || nextPlayerRole(world)) : 'ally',
        faction: faction.id, team: faction.team,
        x: spot.x, y: spot.y, spawnX: spot.x, spawnY: spot.y, hp: type.hp, maxHp: type.hp, alive: true,
        facing: { x: 1, y: 0 }, moving: false, hurtTime: 0, radius: type.radius,
        speed: type.speed * developMul(world, 'unitSpeedMul') * mountedSpeedMulOf(world, { mounted: type.mounted === true }),
        attack: type.attack * developMul(world, 'unitAttackMul'), range: type.range, interval: type.interval,
        cooldown: 0, state: 'march', targetId: '', navigationRoute: null, stallTime: 0,
        // 涉水佣兵带 swim：随机地形里的湖泊可以泅渡，其余兵种只能绕浅滩。
        swim: type.swim === true, swimming: false,
        // 飞行兵带 flying（只有远程兵、英雄与箭塔火力打得到）；医疗兵带 heal 治疗半径与治疗量。
        flying: type.flying === true, heal: type.heal || null, healTimer: 0,
        // 敌方技能/地面区通用状态字段（工人不会被打上这些状态；带队官由 createBattleHeroes 后补字段）。
        slowTimer: 0, slowMul: 1, dotTimer: 0, dotRate: 0, healReduce: 1,
        // 共享攻防类型与队形/行为标签（role 字段已被分队占用，兵种角色另存 unitRole）。
        unitRole: type.role || 'frontline',
        attackType: type.attackType || 'normal', armorType: type.armorType || 'light',
        formation: formationOf({ role: type.role, formation: type.formation }),
        behavior: behaviorOf({ role: type.role, behavior: type.behavior }),
        // 兵种配置的投射物外形/命中特效（新阵营远程兵不再依赖人族 kind 判断）。
        projectile: type.projectile || '', hitFx: type.hitFx || 'unit-hit',
        // V1.1 兵种专属能力：反骑、祝福/驱散、攻城溅射与骑乘标记。
        mounted: type.mounted === true, antiMounted: type.antiMounted || null,
        support: type.support || null, supportTimer: 0, splash: type.splash || null,
        blessAttackMul: 0, blessTimer: 0,
        visionBonus: Number(type.visionBonus) || 0, detectStealth: type.detectStealth === true,
        preferStructures: type.preferStructures === true,
        siegeCrew: type.siegeCrew === true,
        repair: type.repair ? Object.assign({}, type.repair) : null,
        mineLayer: type.mineLayer && typeof type.mineLayer === 'object' ? Object.assign({}, type.mineLayer) : null,
        trapDisarm: type.trapDisarm && typeof type.trapDisarm === 'object' ? Object.assign({}, type.trapDisarm) : null,
        totemLayer: type.totemLayer && typeof type.totemLayer === 'object' ? Object.assign({}, type.totemLayer) : null,
        bloodrage: type.bloodrage ? Object.assign({}, type.bloodrage) : null,
        layTimer: 0, layCooldown: 0, disarmTarget: null, disarmRemaining: 0,
        totemLayTimer: 0, totemLayCooldown: 0,
        blaze: type.blaze ? Object.assign({}, type.blaze) : null,
        blazeCooldown: 0,
        curse: type.curse ? Object.assign({}, type.curse) : null,
        plague: type.plague && typeof type.plague === 'object' ? Object.assign({}, type.plague) : null,
        corpseHarvest: type.corpseHarvest && typeof type.corpseHarvest === 'object' ? Object.assign({}, type.corpseHarvest) : null,
    };
    applyWoodlandUnitFields(unit, type);
    world.allies.push(unit);
    return unit;
}

function spawnEnemyUnit(world, faction, role, waveNo) {
    // 敌方按兵种轮转出兵；性格会改写轮转表（侦察偏飞行/弓、莽推偏重卒等）。
    const order = enemySpawnOrderForFaction(world, faction.id);
    faction.spawnCursor = (faction.spawnCursor || 0) + 1;
    const kind = order[(faction.spawnCursor - 1) % order.length];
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
        waveId: Number.isFinite(Number(waveNo)) && Number(waveNo) > 0 ? Math.floor(Number(waveNo)) : 0,
        returnTrail: [{ x: spot.x, y: spot.y }],
        speed: type.speed, attackPower: type.attack, range: type.range, interval: type.interval,
        cooldown: 0, targetId: '', navigationRoute: null, stallTime: 0,
        flying: type.flying === true, heal: type.heal || null, healTimer: 0,
        attackType: type.attackType || 'normal', armorType: type.armorType || (type.flying ? 'air' : 'light'),
        unitRole: type.flying ? 'air' : (type.range >= 100 ? 'ranged' : 'frontline'),
        formation: formationOf({ role: type.flying ? 'air' : (type.range >= 100 ? 'ranged' : 'frontline') }),
        behavior: behaviorOf({ role: type.flying ? 'air' : (type.range >= 100 ? 'ranged' : 'frontline') }),
    };
    world.enemies.push(enemy);
    return enemy;
}

// 中立野怪：随机战场里也落一批，接敌贴身士兵与英雄，不拆建筑、不追己方部队。
function spawnRandomNeutral(world, def, x, y, camp) {
    if (world.enemies.filter(enemy => enemy.alive).length >= MAX_ENEMIES) return null;
    const hp = Math.round(def.hp * (def.boss ? 1.2 : def.elite ? 1.1 : 1));
    const enemy = {
        id: 'foe:' + (++world.serial), faction: 'neutral', factionName: neutralFactionById(def.faction).name, external: true,
        kind: def.id, kindName: def.name,
        x, y, homeX: camp.x, homeY: camp.y, spawnX: x, spawnY: y,
        health: hp, maxHealth: hp, alive: true, radius: def.radius,
        facing: { x: -1, y: 0 }, mode: 'idle', stunRemaining: 0, hurtTime: 0, attack: null, attackCooldown: 0,
        role: 'neutral', returnTrail: [{ x, y }],
        speed: def.speed, attackPower: def.attack, range: def.ranged ? def.range : 40, interval: def.interval,
        cooldown: 0, targetId: '', navigationRoute: null, stallTime: 0,
        flying: def.flying, heal: def.healer || null, healTimer: 0,
        neutral: true, neutralKey: def.id, faction: def.faction,
        heavy: Boolean(def.heavy), boss: Boolean(def.boss), elite: Boolean(def.elite), leader: Boolean(def.leader),
        drops: def.drops || {}, attackFx: def.attackFx, hitFx: def.hitFx,
        summon: def.summon || null, skill: def.skill || null,
        summonTimer: 0, minionCount: 0, skillTimer: 0,
        slowTimer: 0, slowMul: 1, shield: 0, resistMul: 1,
        camp: camp || null,
    };
    world.enemies.push(enemy);
    return enemy;
}

function spawnBossRaidCamp(world, cx, cy, roster, unitsPer, rng) {
    const camp = { x: cx, y: cy };
    const bosses = roster.filter(def => def.boss);
    const bossDef = bosses[Math.floor(rng() * bosses.length)] || roster.find(def => def.leader) || roster[0];
    if (!bossDef) return;
    const hpMul = bossKillConfigOf(world).bossHpMul;
    const spot = spawnSpot(world, camp);
    const boss = spawnRandomNeutral(world, bossDef, spot.x, spot.y, camp);
    if (boss) {
        boss.raidBoss = true;
        world.raidBossId = boss.id;
        world.raidBossName = boss.kindName || bossDef.name;
        boss.health = Math.round(boss.health * hpMul);
        boss.maxHealth = boss.health;
    }
    const escortPool = roster.filter(def => def.id !== bossDef.id);
    const escortCount = Math.max(0, Math.min(unitsPer - 1, escortPool.length));
    for (let i = 0; i < escortCount; i++) {
        const def = escortPool[i % escortPool.length];
        const a = rng() * Math.PI * 2;
        const r = 36 + rng() * 64;
        const guardSpot = spawnSpot(world, { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
        spawnRandomNeutral(world, def, guardSpot.x, guardSpot.y, camp);
    }
    world.neutralCamps.push({
        anchor: camp,
        types: roster.map(def => def.id),
        count: escortCount + 1,
        respawnAt: Infinity,
        alive: escortCount + 1,
        respawned: true,
        raidCamp: true,
    });
}

function spawnRandomNeutralCamps(world) {
    const player = world.factions.find(f => f.team === 'player');
    const enemies = world.factions.filter(f => f.team === 'enemy');
    if (!player || !enemies.length) return;
    const nearest = enemies.reduce((a, b) => Math.hypot(a.x - player.x, a.y - player.y) < Math.hypot(b.x - player.x, b.y - player.y) ? a : b);
    const midX = (player.x + nearest.x) / 2;
    const midY = (player.y + nearest.y) / 2;
    const meta = world.mapMeta || {};
    const campCount = Math.max(1, Math.min(3, Number(meta.neutralCampCount) || 1));
    const unitsPer = Math.max(2, Math.min(6, Number(meta.neutralCampUnits) || 3));
    const seed = world.options && world.options.seed ? Number(world.options.seed) : 1;
    const rng = createRng((seed >>> 0) + 77);
    const neutralFactionIds = Object.keys(NEUTRAL_FACTIONS);
    world.neutralCamps = [];
    for (let c = 0; c < campCount; c++) {
        const factionId = neutralFactionIds[(seed + c) % neutralFactionIds.length];
        const roster = Object.values(NEUTRAL_ROSTER).filter(def => def.faction === factionId);
        if (!roster.length) continue;
        const angle = (c / campCount) * Math.PI * 2 + rng() * 0.4;
        const orbit = campCount > 1 ? 220 + rng() * 80 : 0;
        const cx = midX + Math.cos(angle) * orbit;
        const cy = midY + Math.sin(angle) * orbit;
        if (meta.bossRaid && c === 0) {
            spawnBossRaidCamp(world, cx, cy, roster, unitsPer, rng);
            continue;
        }
        const camp = { x: cx, y: cy };
        const count = Math.min(unitsPer, roster.length);
        world.neutralCamps.push({
            anchor: camp, types: roster.map(def => def.id), count, respawnAt: 45, alive: 0, respawned: false,
        });
        for (let i = 0; i < count; i++) {
            const def = roster[i % roster.length];
            const a = rng() * Math.PI * 2;
            const r = 30 + rng() * 54;
            const spot = spawnSpot(world, { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
            spawnRandomNeutral(world, def, spot.x, spot.y, camp);
        }
    }
}

// 随机战场营地补员：清空后按间隔补一波，整局只补一次；顺带结算范围地面区。
function tickRandomTrioEnemyZones(world) {
    if (!shouldUseTrioDiplomacy(world) || !world.effects) return;
    for (let i = 0; i < world.effects.length; i++) {
        const z = world.effects[i];
        if (!z || z.kind !== 'neutral-zone') continue;
        if (!z.appliedTo) z.appliedTo = new Set();
        const sourceFaction = z.sourceFaction || '';
        for (const foe of world.enemies || []) {
            if (!foe || !foe.alive || foe.neutral) continue;
            if (sourceFaction && foe.faction === sourceFaction) continue;
            if (sourceFaction && !areHostile(world, sourceFaction, foe.faction)) continue;
            if (!(foe.health > 0)) continue;
            if (Math.hypot(foe.x - z.x, foe.y - z.y) > z.radius) continue;
            if (z.zone === 'slow') {
                ensureCombatStatusFields(foe);
                foe.slowTimer = z.life;
                foe.slowMul = Math.min(Number(foe.slowMul) || 1, z.slowMul);
            } else if (z.zone === 'knockback' || z.zone === 'aoe') {
                if (z.appliedTo.has(foe)) continue;
                z.appliedTo.add(foe);
                if (z.zone === 'aoe') hitEnemyUnit(world, foe, z.damage, { faction: sourceFaction, attackType: 'magic' });
            }
        }
    }
}

function stepNeutralCamps(world, step) {
    tickRandomTrioEnemyZones(world);
    tickNeutralZones(world, step);
    tickAllyBlazeZones(world, step, {
        damageEnemy: (enemy, amount) => hitEnemyUnit(world, enemy, amount, { attackType: 'magic' }),
    });
    // 敌方技能/DoT 的统一计时与伤害：英雄、非工人友军、带队官都覆盖（工人/建筑排除）。
    tickCombatStatusEffects(world, step);
    // 首领/精英周期召唤：场上召唤物低于上限就补，与战役口径一致。
    for (const enemy of world.enemies) {
        if (!enemy.alive || !enemy.neutral || !enemy.summon) continue;
        enemy.summonTimer = Math.max(0, enemy.summonTimer - step);
        const onField = world.enemies.filter(m => m.alive && m.neutral && m.minionOf === enemy.id).length;
        if (enemy.summonTimer > 0 || onField >= enemy.summon.maxOnField) continue;
        const minDef = neutralMonsterById(enemy.summon.id);
        if (!minDef) continue;
        for (let i = 0; i < enemy.summon.count; i++) {
            if (world.enemies.filter(m => m.alive && m.neutral && m.minionOf === enemy.id).length >= enemy.summon.maxOnField) break;
            const a = Math.random() * Math.PI * 2;
            const spot = spawnSpot(world, { x: enemy.x + Math.cos(a) * 44, y: enemy.y + Math.sin(a) * 44 });
            const minion = spawnRandomNeutral(world, minDef, spot.x, spot.y, enemy.camp || { x: enemy.homeX, y: enemy.homeY });
            if (minion) { minion.minionOf = enemy.id; enemy.minionCount++; }
        }
        enemy.summonTimer = enemy.summon.interval;
    }
    if (!world.neutralCamps) return;
    for (const camp of world.neutralCamps) {
        camp.alive = world.enemies.filter(m => m.alive && m.neutral && m.camp === camp.anchor).length;
        if (camp.alive > 0 || camp.respawned) continue;
        camp.respawnAt -= step;
        if (camp.respawnAt > 0) continue;
        for (let i = 0; i < camp.count; i++) {
            const def = neutralMonsterById(camp.types[i % camp.types.length]);
            if (!def) continue;
            const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 54;
            const spot = spawnSpot(world, { x: camp.anchor.x + Math.cos(a) * r, y: camp.anchor.y + Math.sin(a) * r });
            spawnRandomNeutral(world, def, spot.x, spot.y, camp);
        }
        camp.respawned = true;
    }
}

// 交互障碍：随机战只有落石路障（barricade）。英雄本人不自动攻击（改 UI 点击一次）；
// 跟随英雄的普通部队仍按既有玩法顺手拆，barricade 也不做远程指派/命令目标。
function findBattleHeroObstacle(world, x, y, range, obstacleId) {
    let best = null, bestGap = Infinity;
    for (const structure of world.structures || []) {
        if (!structure.alive || structure.kind !== 'barricade') continue;
        if (obstacleId && structure.id !== obstacleId) continue;
        const gap = Math.max(0, Math.hypot(structure.x - x, structure.y - y) - (Number(structure.radius) || 0));
        if (!(gap <= range) || gap >= bestGap) continue;
        best = structure; bestGap = gap;
    }
    if (!best) return null;
    return {
        id: best.id, name: best.name || best.kind, kind: 'barricade', destructible: true,
        hp: Number(best.hp) || 0, maxHp: Number(best.maxHp) || 0,
        x: best.x, y: best.y, radius: Number(best.radius) || 0,
    };
}
function heroHitBattleObstacle(world, id, amount) {
    const structure = (world.structures || []).find(item => item.id === id);
    if (!structure || !structure.alive || structure.kind !== 'barricade') return false;
    hitStructure(world, structure, amount, world.hero);
    return true;
}
// 英雄自动攻击的敌方建筑：team==='enemy'、非保护点、非 barricade，且可见+LOS。
function findBattleEnemyStructure(world, x, y, range, targetId) {
    let best = null, bestGap = Infinity;
    for (const structure of world.structures || []) {
        if (!structure.alive || structure.team !== 'enemy' || isProtectedStructure(structure)) continue;
        if (targetId && structure.id !== targetId) continue;
        if (!visibleToPlayer(world, structure)) continue;
        if (!campaignLineOfSight(world, x, y, structure.x, structure.y)) continue;
        const gap = Math.max(0, Math.hypot(structure.x - x, structure.y - y) - (Number(structure.radius) || 0));
        if (!(gap <= range) || gap >= bestGap) continue;
        best = structure; bestGap = gap;
    }
    if (!best) return null;
    return {
        id: best.id, name: best.name || best.kind, kind: best.kind,
        x: best.x, y: best.y, radius: Number(best.radius) || 0, hp: Number(best.hp) || 0, maxHp: Number(best.maxHp) || 0,
    };
}
function heroHitBattleStructure(world, id, amount) {
    const structure = (world.structures || []).find(item => item.id === id);
    if (!structure || !structure.alive || structure.team !== 'enemy' || isProtectedStructure(structure)) return false;
    const hero = world.hero;
    if (!hero || hero.down || !(hero.health > 0)) return false;
    if (!findBattleEnemyStructure(world, hero.x, hero.y, Infinity, id)) return false;
    hitStructure(world, structure, amount, hero);
    return true;
}

function isWorldEnemyUnit(world, unit) {
    if (!unit || !world) return false;
    const list = world.enemies || [];
    for (let i = 0; i < list.length; i++) if (list[i] === unit) return true;
    return false;
}
function hitRandomUnitTarget(world, target, amount, source, ignoreFlying = false) {
    if (!target) return;
    if (target === world.hero) {
        applyDamageToHero(world, amount, world.combatConfig);
        return;
    }
    if (isWorldEnemyUnit(world, target) || (Number.isFinite(target.health) && !Number.isFinite(target.hp))) {
        hitEnemyUnit(world, target, amount, source);
        return;
    }
    hitAllyUnit(world, target, amount, source, ignoreFlying);
}
function hitEnemyUnit(world, enemy, amount, source) {
    if (!enemy || !enemy.alive || amount <= 0) return;
    // 飞行兵只有远程兵、英雄与箭塔等工事火力打得到：近战兵白打。
    if (enemy.flying && !canStrikeFlying(source, world.hero)) return;
    const mounted = antiMountedOf(source, enemy);
    const damage = Math.min(enemy.health, amount * mounted.mul * (source ? damageScale(world, source.x, source.y, enemy.x, enemy.y) : 1) * combatMultiplier(source, enemy));
    applyMountedSlow(enemy, mounted);
    if (damage <= 0) return;
    enemy.health = Math.max(0, enemy.health - damage);
    enemy.hurtTime = 0.22;
    spawnEffect(world, 'attack', { x: enemy.x, y: enemy.y }, 0.22, damage);
    if (source && source.faction && enemy.faction) noteDiplomacyDamage(world, source.faction, enemy.faction);
    if (enemy.health > 0) return;
    noteBattleCorpse(world, enemy);
    if (enemy.raidBoss) {
        world.raidBossDefeated = true;
        world.feedback = (enemy.kindName || '中央首领') + ' 已被击败！';
        logEvent(world, 'boss', world.feedback);
    }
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
function hitAllyUnit(world, unit, amount, source, ignoreFlying = false) {
    if (!unit || !unit.alive || amount <= 0) return;
    if (isWorldEnemyUnit(world, unit) || (Number.isFinite(unit.health) && !Number.isFinite(unit.hp))) {
        hitEnemyUnit(world, unit, amount, source);
        return;
    }
    // 我方飞行兵同样只吃远程兵、英雄与箭塔等工事火力的伤害；敌方近战兵打不到。
    // 地面区/DoT 走 ignoreFlying=true（伤害调用方已确定目标可被该效果命中）。
    if (!ignoreFlying && unit.flying && !canStrikeFlying(source, world.hero)) return;
    const officer = officerOf(world);
    let officerMul = 1;
    if (officer && officer.stanceRemaining > 0) {
        if (unit === officer) officerMul = Math.max(0.1, 1 - (officer.stanceReduce || 0));
        else if ((Number(unit.range) || 0) < 100 && dist(unit, officer) <= (officer.stanceRadius || 190)) officerMul = 1 - Math.min(0.8, officer.stanceAllyReduce || 0);
    }
    const damage = Math.min(unit.hp, amount * (source ? damageScale(world, source.x, source.y, unit.x, unit.y) : 1) * combatMultiplier(source, unit) * heroStanceAllyMul(world, unit) * officerMul * (unit.auraTaken || 1) * allyHeavyDamageTakenMul(world, unit));
    if (damage <= 0) return;
    unit.hp = Math.max(0, unit.hp - damage);
    revealWoodlandUnit(world, unit);
    unit.hurtTime = 0.22;
    if (source && source.hitFx) spawnEffect(world, 'neutral-hit', unit, 0.22, 0, { vfx: source.hitFx, size: 40 });
    spawnEffect(world, 'enemy-attack', unit, 0.22, damage);
    if (unit.hp > 0) return;
    // 带队官不算战斗损失：倒下后读秒，到点自己回城归队（用共享 isOfficer，不依赖 officer 在 allies 里）。
    if (isOfficer(unit)) { officerDown(world, unit); return; }
    noteBattleCorpse(world, unit);
    unit.alive = false;
    unit.moving = false;
    world.stats.unitsLost++;
    const pool = unitsOf(world.faction ? world.faction.id : DEFAULT_FACTION_ID);
    const type = pool[unit.kind] || MERCENARY_RULES.types.find(item => item.kind === unit.kind);
    logEvent(world, 'loss', '我方损失一名' + (type ? type.name : (unit.merc ? '雇佣兵' : '士兵')));
    // 工人倒下：背上的货丢了，记进采运台账（来源那边的储量不动）。
    if (unit.kind === 'worker') {
        dropBoneWorkerCargo(world, unit);
        recordBattleWorkerLoss(world, unit);
    }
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
    // 野外点位与中立功能建筑不是能拆的建筑：只能靠部队站在点内占领，不打耐久也不被拆。
    if (isProtectedStructure(structure)) return;
    const siegeMul = source
        ? siegeStructureAttackMul(world, source) * (source.preferStructures || source.siegeCrew ? siegeCrewAttackMul(world, source) : 1)
        : 1;
    const damage = amount * siegeMul * (source ? damageScale(world, source.x, source.y, structure.x, structure.y) : 1) * combatMultiplier(source, { armorType: 'building' });
    structure.hp = Math.max(0, structure.hp - damage);
    structure.hurtTime = 0.25;
    spawnEffect(world, 'structure-hit', structure, 0.25, damage);
    if (source && source.faction && structure.faction) noteDiplomacyDamage(world, source.faction, structure.faction);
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
    const reach = behaviorEngageRadius(unit, post.engageRadius);
    const siegeFirst = prefersSiegeTarget(unit);
    const pickStructure = () => {
        if (post.focus && post.focus.alive) return { kind: 'structure', ref: post.focus };
        if (!post.structureReach && !siegeFirst) return null;
        let bestStructure = null, bestStructureDist = Infinity;
        for (const structure of world.structures) {
            if (!structure.alive) continue;
            const barricade = structure.kind === 'barricade';
            if (structure.team !== 'enemy' && !(barricade && post.follow)) continue;
            if (post.follow && Math.hypot(structure.x - world.hero.x, structure.y - world.hero.y) > (post.structureReach || reach)) continue;
            const gap = dist(unit, structure);
            if (gap < bestStructureDist) { bestStructureDist = gap; bestStructure = structure; }
        }
        return bestStructure ? { kind: 'structure', ref: bestStructure } : null;
    };
    if (siegeFirst) {
        const siege = pickStructure();
        if (siege) return siege;
    }
    if (!siegeFirst) {
        let bestUnit = null, bestUnitDist = Infinity;
        for (const enemy of world.enemies) {
            if (!enemy.alive) continue;
            if (enemy.flying && !canStrikeFlying(unit, world.hero)) continue;
            if (Math.hypot(enemy.x - anchor.x, enemy.y - anchor.y) > reach && dist(unit, enemy) > reach) continue;
            const gap = dist(unit, enemy);
            if (gap < bestUnitDist) { bestUnitDist = gap; bestUnit = enemy; }
        }
        if (bestUnit) {
            const station = battleStation(world, unit, anchor);
            if (holdLineKeepsTarget(unit, station, bestUnit, reach)) return { kind: 'unit', ref: bestUnit };
        }
    }
    if (post.focus && post.focus.alive) return { kind: 'structure', ref: post.focus };
    if (!post.structureReach) return null;
    let bestStructure = null, bestStructureDist = Infinity;
    for (const structure of world.structures) {
        if (!structure.alive) continue;
        // 敌方建筑是主目标；商路上的落石路障真的挡路，只在「跟着英雄走」时由普通部队顺手拆，不做远程指派。
        // 英雄本人不再自动攻击 barricade（改 UI 交互按钮，见 heroCombat 的 findHeroObstacle/attackHeroObstacle）。
        const barricade = structure.kind === 'barricade';
        if (structure.team !== 'enemy' && !(barricade && post.follow)) continue;
        if (post.follow && Math.hypot(structure.x - world.hero.x, structure.y - world.hero.y) > post.structureReach) continue;
        const gap = dist(unit, structure);
        if (gap < bestStructureDist) { bestStructureDist = gap; bestStructure = structure; }
    }
    return bestStructure ? { kind: 'structure', ref: bestStructure } : null;
}

// 医疗兵：每隔一段给附近伤得最重的己方单位回血，并飘一个绿色 +N。敌我各用一份。
// 目标选择（友方 healableUnits：英雄/officer 权威别名/工人/雇佣兵/AI 盟友；敌方 world.enemies）、0.999 阈值、
// healReduce、范围、healTimer、fireShot 与治疗统计统一走共享 healing.healNearby；随机只保留 side 与治疗飘字特效。
function stepMedicHeal(world, healer, dt, side) {
    healNearby(world, healer, dt, {
        side: side === 'enemy' ? 'enemy' : 'ally',
        onEffect: (target, amount) => spawnEffect(world, 'heal', { x: target.x, y: target.y }, 0.5, amount),
    });
}

/**
 * Phase 3A：随机带队官独立更新（officer 不再混在 world.allies 里，stepAllyUnits 不再承担 officer 更新）。
 * 复用既有 battleUnitPost/pickSquadTarget 决定岗位与目标（跟随英雄/守王城、打敌兵/敌建筑/路障），
 * 共享 stepOfficerAssault 做“面向 → 接近 → 冷却好了出手”，普攻冷却用 tickOfficerCooldown 单独递减；
 * 技能/坚壁阵计时仍由 updateBattleHeroes 的 tickOfficerSkillTimers 负责，两处不重复扣。
 * 光环移速/攻速/暴击沿用旧 stepAllyUnits 对 officer 的读取方式（默认 1/1/0）。
 * @returns {string} 有目标时返回 stepOfficerAssault 的 'march'|'idle'|'wait'|'attack'；无目标站位返回 'hold'；无可用带队官返回 ''。
 */
export function stepRandomOfficer(world, dt) {
    const officer = officerOf(world);
    if (!officer || !officer.alive || officer.down || !(dt > 0)) return '';
    tickOfficerCooldown(officer, dt);
    officer.hurtTime = Math.max(0, officer.hurtTime - dt);
    const post = battleUnitPost(world, officer);
    const target = pickSquadTarget(world, officer, post);
    if (target) {
        const reach = target.kind === 'unit' ? officer.range + 12 : (target.ref.radius || 90) + officer.range + 14;
        const gap = dist(officer, target.ref);
        const result = stepOfficerAssault(world, officer, dt, target, {
            reach, moveAbove: reach, stopAt: reach, attackRange: reach,
            speedMul: officer.auraMove || 1,
            interval: officer.interval,
            intervalMul: officer.auraInterval || 1,
            attack: picked => {
                // 弓手放箭、飞行兵投掷；近战兵 shotStyle 为空，不产生投射物（与旧 stepAllyUnits 一致）。
                fireShot(world, officer, picked.ref);
                if (picked.kind === 'unit') {
                    // 光环暴击：只有对敌方单位生效（建筑不吃暴击）。
                    const crit = officer.auraCrit > 0 && Math.random() < officer.auraCrit ? 1.5 : 1;
                    hitEnemyUnit(world, picked.ref, officer.attack * crit, officer);
                } else hitStructure(world, picked.ref, officer.attack, officer);
            },
        });
        // 与旧 stepAllyUnits 一致：只有本次确实需要接近（gap > reach）时才记“部队已推进”。
        if (gap > reach) markAdvanced(world, officer);
        return result;
    }
    // 没有目标：像旧 stepAllyUnits 一样先回岗位锚点站好（跟随=英雄身旁，守城=王城周围）。
    const station = battleStation(world, officer, post.anchor);
    if (Math.hypot(station.x - officer.x, station.y - officer.y) > 40) {
        const moved = moveCampaignUnit(world, officer, station.x, station.y, officer.speed * (officer.auraMove || 1), dt, 30);
        officer.moving = moved > 0.2;
        markAdvanced(world, officer);
    } else officer.moving = false;
    officer.state = 'hold';
    return 'hold';
}

// 随机友军逐单位适配（Phase 3C）：由共享 battleLoop.stepAllyUnits 的阶段循环驱动，自己不再遍历/压缩。
// 仍跳过带队官（由 stepRandomOfficer 独立驱动）与工人（采运在 updateBattleEconomy）；其余逻辑与旧循环体逐行一致。
function stepRandomAllyUnit(world, unit, dt) {
    if (!unit || !unit.alive) return;
    // Phase 3A：带队官不在这里更新（不在 allies；旧夹具混入时也跳过），由 stepRandomOfficer 独立驱动。
    if (isOfficer(unit)) return;
    // 工人只干采运，不接敌、不听军令；他们的行动在 updateBattleEconomy 里。
    if (unit.kind === 'worker') return;
    unit.hurtTime = Math.max(0, unit.hurtTime - dt);
    if (unit.rooted) {
        unit.speed = 0;
        unit.moving = false;
        unit.state = 'guard';
        if (unit.heal) stepMedicHeal(world, unit, dt, 'ally');
        return;
    }
    if (unit.blazeCooldown > 0) unit.blazeCooldown = Math.max(0, unit.blazeCooldown - dt);
    // 医疗兵先给附近受伤的同伴与英雄回血，教士再驱散减益与祝福加攻，之后照常跟着军令走。
    if (unit.heal) stepMedicHeal(world, unit, dt, 'ally');
    if (unit.support) stepSupportAbilities(world, dt);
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
            const dest = target.kind === 'unit'
                ? marchTowardTarget(world, unit, target.ref, false, reach)
                : { x: target.ref.x, y: target.ref.y };
            const moved = moveCampaignUnit(world, unit, dest.x, dest.y, unit.speed * (unit.auraMove || 1), dt, approachStopRange(target.ref, dest, reach));
            unit.moving = moved > 0.2;
            unit.state = 'march';
            markAdvanced(world, unit);
        } else {
            let retreated = false;
            if (target.kind === 'unit' && isKitingRanged(unit) && gap < reach * KITING_GAP_RATIO) {
                const retreat = kiteRetreatPoint(world, unit, target.ref, reach, (w, x, y, u) => campaignCanWalk(w, x, y, u));
                if (retreat) {
                    unit.moving = true;
                    unit.state = 'march';
                    moveCampaignUnit(world, unit, retreat.x, retreat.y, unit.speed * (unit.auraMove || 1), dt, 18);
                    markAdvanced(world, unit);
                    retreated = true;
                }
            }
            if (!retreated) {
                unit.moving = false;
                unit.state = 'attack';
                unit.cooldown -= dt;
                if (unit.cooldown <= 0) {
                    unit.cooldown = unit.interval * (unit.auraInterval || 1);
                    revealWoodlandUnit(world, unit);
                    // 弓手放箭、飞行兵投掷；近战兵 shotStyle 为空，不产生投射物。
                    fireShot(world, unit, target.ref);
                    const baseAttack = unit.attack * (1 + (Number(unit.blessAttackMul) || 0));
                    if (target.kind === 'unit') {
                        // 光环暴击：与战役同口径，只有对敌方单位生效（建筑不吃暴击）。
                        const crit = unit.auraCrit > 0 && Math.random() < unit.auraCrit ? 1.5 : 1;
                        const strike = baseAttack * crit;
                        hitEnemyUnit(world, target.ref, strike, unit);
                        if (unit.curse) {
                            applyWarlockCurse(target.ref, strike, unit.curse);
                            warlockCurseSplash(world, unit, target.ref, strike);
                        }
                        if (unit.plague) {
                            applyBonePlague(target.ref, strike, unit.plague);
                            bonePlagueSplash(world, unit, target.ref, strike, unit.plague);
                        }
                        tryPyromancerBlaze(world, unit, target.ref, strike);
                    } else hitStructure(world, target.ref, baseAttack, unit);
                    splashAround(world, unit, target.ref, baseAttack, {
                        hitEnemy: (enemy, amount) => hitEnemyUnit(world, enemy, amount, unit),
                        hitStructure: (structure, amount) => hitStructure(world, structure, amount, unit),
                    });
                }
            }
        }
        return;
    }
    const station = battleStation(world, unit, post.anchor);
    if (Math.hypot(station.x - unit.x, station.y - unit.y) > 40) {
        const moved = moveCampaignUnit(world, unit, station.x, station.y, unit.speed * (unit.auraMove || 1), dt, 30);
        unit.moving = moved > 0.2;
        markAdvanced(world, unit);
    } else unit.moving = false;
    unit.state = 'hold';
}

// 薄兼容包装（Phase 3C）：只转发共享 battleLoop 的阶段循环；遍历、跳过死亡与 after 压缩都由共享做。
// 保留同名与 updateRandomBattle 的调用点（步进顺序：stepRandomOfficer → stepAllyUnits → stepEnemyUnits）。
function stepAllyUnits(world, dt) {
    stepAllyUnitsShared(world, dt, {
        stepUnit: stepRandomAllyUnit,
        after: w => compactUnits(w.allies),
    });
}

// 阶段 6 敌方行为：守备只在自己营寨附近出手；进攻部队听波次指定的目标（王城或我方点位）；
// 营寨门口出现入侵者时，附近回得来的敌兵先回头打人。
function enemyHome(world, enemy) {
    return world.structures.find(item => item.id === (enemy.faction + '-keep')) || null;
}
function unitFactionId(world, unit) {
    if (!unit) return '';
    if (unit === world.hero) return 'player';
    if (unit.team === 'player') return 'player';
    if (unit.faction) return diplomacyFactionId(world, unit.faction) || unit.faction;
    if (unit.team === 'ally') return 'player';
    if (unit.neutral) return 'neutral';
    return '';
}

function considerHostileUnit(world, attackerFaction, striker, unit, cx, cy, radius, bestState) {
    if (!unit || !unit.alive) return;
    const uf = unitFactionId(world, unit);
    if (shouldUseTrioDiplomacy(world)) {
        if (!uf || !areHostile(world, attackerFaction, uf)) return;
    } else if (!uf) return;
    if (unit.flying && !canStrikeFlying(striker, world.hero)) return;
    const gap = Math.hypot(unit.x - cx, unit.y - cy);
    if (gap > radius) return;
    const isHero = unit === world.hero;
    if (bestState.best) {
        if (gap > bestState.bestGap) return;
        if (gap === bestState.bestGap && (isHero || bestState.best.ref !== world.hero)) return;
    }
    bestState.bestGap = gap;
    bestState.best = { kind: isHero ? 'hero' : 'unit', ref: unit };
}

function nearestIntruder(world, enemy, cx, cy, radius) {
    const attacker = enemy.neutral ? 'neutral' : diplomacyFactionId(world, enemy.faction || 'enemy1');
    const state = { best: null, bestGap: Infinity };
    for (const unit of enemyTargetUnits(world)) {
        considerHostileUnit(world, attacker, enemy, unit, cx, cy, radius, state);
    }
    if (shouldUseTrioDiplomacy(world) && !enemy.neutral) {
        for (const foe of world.enemies) {
            if (!foe.alive || foe === enemy || foe.neutral) continue;
            considerHostileUnit(world, attacker, enemy, foe, cx, cy, radius, state);
        }
    }
    return state.best;
}

function isAssaultStructureTarget(world, attackerFaction, structure) {
    if (!structure || !structure.alive) return false;
    if (isProtectedStructure(structure)) return false;
    if (!shouldUseTrioDiplomacy(world)) {
        return structure.team === 'player' || structure.team === 'ally';
    }
    if (structure.team === 'player' || structure.team === 'ally') return true;
    if (structure.team === 'enemy') {
        const sf = diplomacyFactionId(world, structure.faction || structure.team);
        return areHostile(world, diplomacyFactionId(world, attackerFaction), sf);
    }
    return false;
}
function pickEnemyTarget(world, enemy) {
    const rule = enemyAiForFaction(world, enemy.faction);
    // 中立野怪：接敌贴身士兵与英雄（nearestIntruder 已含 hero 与 officer），不出巢穴追人、不拆建筑。
    if (enemy.neutral) {
        return nearestIntruder(world, enemy, enemy.x, enemy.y, 220);
    }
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
        if (!isAssaultStructureTarget(world, diplomacyFactionId(world, enemy.faction || 'enemy1'), structure)) continue;
        const gap = dist(enemy, structure);
        if (gap < structureDist) { structureDist = gap; bestStructure = structure; }
    }
    return bestStructure ? { kind: 'structure', ref: bestStructure } : null;
}

function stepProduction(world, dt) {
    for (const faction of world.factions) {
        const keep = world.structures.find(item => item.id === faction.keepId);
        if (!keep || !keep.alive) continue;
        // 编制口径统一用共享 isSquadCombatant（存活普通士兵；雇佣兵/工人/带队官都不占编制）。
        const alive = faction.team === 'enemy'
            ? world.enemies.filter(item => item.alive && item.faction === faction.id).length
            : world.allies.filter(item => isSquadCombatant(item) && item.faction === faction.id).length;
        // 玩家一方：正在训练的新兵也占编制名额，不能靠同时排产超过上限。
        const queued = faction.team === 'player' && world.training ? world.training.length : 0;
        if (alive + queued >= faction.cap) { faction.timer = Math.max(faction.timer, 2); continue; }
        faction.timer -= dt;
        if (faction.timer > 0) continue;
        faction.timer = enemyProductionInterval(world, faction.id);
        if (faction.team === 'enemy') {
            // 每个营寨先留够守备，再往外交进攻部队。
            const ai = enemyAiForFaction(world, faction.id);
            const guards = world.enemies.filter(item => item.alive && item.faction === faction.id && item.role === 'guard').length;
            spawnEnemyUnit(world, faction, guards < ai.guardPerBase ? 'guard' : 'assault');
        }
        else if (faction.team === 'player') spawnAllyUnit(world, faction, pickProductionKind(world));
        else {
            // 盟友营寨按本族开局兵轮转（人族 shield/archer 交替，与旧行为一致），不再写死兵种 id。
            const kinds = (world.allyKinds && world.allyKinds.length ? world.allyKinds : randomBattleUnitsOf(world.faction ? world.faction.id : DEFAULT_FACTION_ID));
            spawnAllyUnit(world, faction, kinds[world.serial % Math.max(1, kinds.length)] || '');
        }
    }
}

// 敌方波次反扑：按固定节奏从还活着的敌方营寨压一波兵出来，给玩家制造回防压力。
function stepWaves(world, dt) {
    const rule = RANDOM_BATTLE.waves;
    const waves = world.waves || (world.waves = { index: 0, nextAt: rule.first, spawned: 0 });
    if (world.outcome) return;
    waves.nextAt -= dt;
    if (waves.nextAt > 0) return;
    waves.nextAt = averageEnemyWaveInterval(world);
    if (world.enemies.filter(item => item.alive).length >= rule.maxAlive) return;
    const bases = world.factions.filter(faction => {
        if (faction.team !== 'enemy') return false;
        const keep = world.structures.find(item => item.id === faction.keepId);
        return Boolean(keep && keep.alive);
    });
    if (!bases.length) return;
    waves.index++;
    const span = rule.size[1] - rule.size[0] + 1;
    const leadFaction = bases[(waves.index - 1) % bases.length];
    let count = rule.size[0] + ((waves.index - 1) % span);
    count = waveSizeForEnemyPersonality(world, leadFaction.id, count);
    // 波次协同：这一波统一打一个目标——要么我主王城，要么我们占下的野外点位。
    const modes = enemyAiForFaction(world, leadFaction.id).waveTargets || RANDOM_BATTLE.enemyAI.waveTargets || ['keep'];
    const mode = modes[(waves.index - 1) % modes.length];
    const owned = world.structures.filter(item => item.alive && isCapturePoint(item) && item.team === 'player');
    let target = mode === 'point' && owned.length ? owned[(waves.index - 1) % owned.length] : null;
    if (!target) target = world.structures.find(item => item.alive && item.team === 'player' && item.kind === 'keep') || null;
    waves.targetId = target ? target.id : '';
    waves.targetName = target ? target.name : '';
    let spawned = 0;
    for (let i = 0; i < count; i++) {
        const faction = bases[(waves.index + i) % bases.length];
        if (spawnEnemyUnit(world, faction, 'assault', waves.index)) spawned++;
    }
    if (!spawned) return;
    waves.spawned += spawned;
    world.feedback = '第 ' + waves.index + ' 波反扑：敌方营寨压来 ' + spawned + ' 名敌兵'
        + (waves.targetName ? '，直奔' + waves.targetName : '') + '，注意回防。';
    logEvent(world, 'wave', world.feedback);
}

// 随机敌方逐单位适配（Phase 3C）：由共享 battleLoop.stepEnemyUnits 的阶段循环驱动，自己不再遍历/压缩。
// 保留原 stun/攻击动画/敌医疗/目标选择/回营/波次点/追击/冷却/技能/建筑与英雄伤害分支；AI 决策未改。
// combatConfig 与 passSlow 原先每阶段算一次；pass 是受保护点位、一阶段内不可能被拆/易手，逐敌读取等价。
function stepRandomEnemyUnit(world, enemy, dt, config) {
    if (!enemy || !enemy.alive) return;
    const combatConfig = world.combatConfig || config;
    const passSlow = pointPassSlow(world);
    if (enemy.stunRemaining > 0) {
        enemy.stunRemaining = Math.max(0, enemy.stunRemaining - dt);
        enemy.attack = null;
        return;
    }
    // 出手动画对象：驱动攻击姿态/前扑与出手特效贴图，结束后清空。
    if (enemy.attack) {
        enemy.attack.elapsed += dt;
        if (enemy.attack.elapsed >= enemy.attack.duration) enemy.attack = null;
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
                return;
            }
        }
        enemy.mode = 'idle';
        return;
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
        return;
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
        return;
    }
    enemy.mode = 'idle';
    enemy.cooldown -= dt;
    if (enemy.cooldown > 0) return;
    enemy.cooldown = enemy.interval;
    enemy.attack = { elapsed: 0, windup: 0.18, duration: 0.45, targetId: target.ref ? target.ref.id : null };
    fireShot(world, enemy, target.ref, { foe: true });
    if (target.kind === 'hero' || target.kind === 'unit') {
        const directTarget = target.ref;
        const amount = enemy.attackPower * damageScale(world, enemy.x, enemy.y, directTarget.x, directTarget.y);
        const skill = enemy.skill;
        // 敌方技能/地面区不再特判英雄：英雄、非工人友军、带队官（在 allies 里）都吃 dot/slow/击退/aoe。
        if (skill && ['dot', 'slow', 'knockback', 'aoe'].includes(skill.type)) {
            applyEnemySkillStatus(world, directTarget, skill, enemy);
            spawnNeutralZone(world, enemy, directTarget, skill, amount);
        }
        if (target.kind === 'hero') {
            applyDamageToHero(world, amount, combatConfig);
            if (enemy.hitFx) spawnEffect(world, 'neutral-hit', directTarget, 0.22, 0, { vfx: enemy.hitFx, size: 44 });
            spawnEffect(world, 'enemy-attack', directTarget, 0.22, amount);
        } else {
            hitRandomUnitTarget(world, directTarget, enemy.attackPower, enemy);
        }
    } else hitStructure(world, target.ref, enemy.attackPower, enemy);
}

// 薄兼容包装（Phase 3C）：只转发共享 battleLoop 的阶段循环；遍历、跳过死亡与 after 压缩都由共享做。
// 保留同名与 updateRandomBattle 的调用点；配置/步骤仍按原签名传入（逐敌 AI 由 stepRandomEnemyUnit 负责）。
function stepEnemyUnits(world, config, dt) {
    stepEnemyUnitsShared(world, dt, {
        stepUnit: (w, enemy, stepDt) => stepRandomEnemyUnit(w, enemy, stepDt, config),
        after: w => compactUnits(w.enemies),
    });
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
        // Phase 3A：敌方工事目标用共享 friendlyUnits（英雄 + 全部存活友军含工人/雇佣兵/AI 盟友 + 带队官）；
        // 己方箭塔仍只打敌兵。保留旧口径：同距离时友军优先于英雄、友军之间先到者优先；飞行过滤照旧。
        const attackerFaction = diplomacyFactionId(world, structure.faction || structure.team);
        const hostile = [];
        if (structure.team === 'enemy') {
            for (const unit of friendlyUnits(world)) hostile.push(unit);
            if (shouldUseTrioDiplomacy(world)) {
                for (const foe of world.enemies) {
                    if (foe.alive && !foe.neutral && areHostile(world, attackerFaction, foe.faction)) hostile.push(foe);
                }
            }
        } else {
            for (const foe of world.enemies) {
                if (!foe.alive) continue;
                if (shouldUseTrioDiplomacy(world) && !areHostile(world, attackerFaction, foe.faction)) continue;
                hostile.push(foe);
            }
        }
        let target = null, bestDist = Infinity;
        for (const candidate of hostile) {
            const gap = dist(structure, candidate);
            if (gap > range) continue;
            if (target) {
                if (gap > bestDist) continue;
                const isHero = candidate === world.hero;
                if (gap === bestDist && (isHero || target !== world.hero)) continue;
            }
            // 箭塔与营寨王城的守备火力都能对空，飞行兵不再免疫工事火力。
            if (candidate.flying && !canStrikeFlying(structure, world.hero)) continue;
            target = candidate; bestDist = gap;
        }
        let interval = pointTower ? POINT_BUILD_RULES.towerInterval : defense.interval;
        let damage = pointTower ? POINT_BUILD_RULES.towerDamage : defense.damage;
        if (structure.team === 'player' && (structure.kind === 'tower' || pointTower)) {
            interval = scaledTowerInterval(world, interval);
            damage = scaledTowerDamage(world, damage);
        }
        structure.defenseTimer = target ? interval : 0.5;
        if (!target) continue;
        const foeTower = structure.team === 'enemy';
        // 敌方营寨与箭塔：英雄走 applyDamageToHero；另一敌营单位走 hitEnemyUnit；友军/带队官走 hitAllyUnit。
        if (target === world.hero) {
            fireShot(world, structure, target, { style: 'bolt', foe: foeTower });
            const amount = damage * damageScale(world, structure.x, structure.y, target.x, target.y);
            applyDamageToHero(world, amount, combatConfig);
            spawnEffect(world, 'enemy-attack', target, 0.22, amount);
            continue;
        }
        fireShot(world, structure, target, { style: 'bolt', foe: foeTower });
        hitRandomUnitTarget(world, target, damage, structure);
    }
}

// ── 战争迷雾：与战役同一套三态（0 未探索 / 1 已探明 / 2 当前可见）、同一份视野半径与高地加成，
// 小兵、盟友部队、己方建筑都是视野源；迷雾外的敌军与敌方建筑不显示、不报数、也不能下令。
// 迷雾逻辑格边长（像素）：原 48px 格太粗，当前 6px（1/8）让雾边更碎更贴地形。
// 半径仍按旧 48px 口径记录，点亮时按当前 cell 换算成格数，保证可见范围和旧版一致。
const FOG_CELL = 6;
const FOG_BASE_CELL = 48;
const FOG_INTERVAL = 0.20;
function createBattleFog(world) {
    const cols = Math.max(1, Math.ceil((world.map.width || 0) / FOG_CELL));
    const rows = Math.max(1, Math.ceil((world.map.height || 0) / FOG_CELL));
    return {
        cols, rows, cell: FOG_CELL, baseCell: FOG_BASE_CELL, state: new Uint8Array(cols * rows), timer: 0,
        heroRadius: 5, allyRadius: 3, baseRadius: 5, sparse: false,
        unknown: cols * rows, seenCells: 0, visibleCells: 0, blocked: 0, version: 0,
    };
}
function markFogCells(world, x, y, baseRadiusCells, blockedSet) {
    const fog = world.fog;
    const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
    const r = Math.max(1, Math.ceil(baseRadiusCells * (fog.baseCell || fog.cell) / fog.cell));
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
    if (hero && world.scoutEye && world.scoutEye.remaining > 0) markFogCells(world, hero.x, hero.y, Math.ceil((world.scoutEye.radius || 900) / (fog.baseCell || fog.cell)), null);
    // 友军 + 带队官显式纳入视野源（Phase 3A 方案 A：officer 不在 allies，用共享 friendlyUnits 补回；
    // 随机 officer 保持 2B 前给视野的行为，英雄另按 heroRadius 单独计算）。死亡/倒地不作为视野源。
    for (const ally of friendlyUnits(world, { hero: false })) {
        const scoutBonus = (ally.behavior === 'scout' || ally.unitRole === 'scout') ? (Number(world.bonus && world.bonus.scoutVisionBonus) || 0) : 0;
        const vision = fog.allyRadius + (Number(ally.visionBonus) || 0) + scoutBonus + (onHighGround(world, ally.x, ally.y) ? FOG_RULES.highAllyBonus : 0);
        markFogCells(world, ally.x, ally.y, vision, blocked);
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

// 随机胜负定义不变（拆完敌方建筑=胜、王城被毁=败）；只把“评估 → finish”控制流交给共享 battleOutcome。
// evaluate 即使不结算也照旧刷新 objective.total/left；finish 仍是 finishBattle（报告字段不变）。
function checkOutcome(world) {
    resolveBattleOutcome(world, {
        evaluate: evaluateRandomBattleOutcome,
        finish: finishBattle,
    });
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
        // 存活友军 + 带队官（显式纳入，officer 不在 allies；英雄不计入此口径，保持原 allies 统计）。
        unitsAlive: friendlyUnits(world, { hero: false }).length,
        recruited: world.stats.recruited || 0,
        built: world.stats.built || 0,
        enemies: world.options.enemies,
        allies: world.options.allies,
        seed: world.options.seed,
        mapArchetype: (world.mapMeta && world.mapMeta.archetypeName) || world.options.mapArchetype,
        biome: (world.mapMeta && world.mapMeta.biomeName) || world.options.biome,
        enemyPersonalities: formatEnemyPersonalities(world),
        victoryMode: (world.objective && world.objective.victoryCause) || (result === 'victory' ? 'destroy-all' : ''),
        pace: (world.mapMeta && world.mapMeta.paceName) || world.options.pace,
        waveTarget: world.objective && world.objective.waveTarget,
        wavesCleared: world.objective && world.objective.wavesCleared,
        wavesSpawned: (world.waves && world.waves.index) || 0,
        raidBossName: world.raidBossName || (world.objective && world.objective.raidBossName) || '',
        holdSeconds: world.objective && Math.floor(Number(world.objective.heldSeconds) || world.objective.holdTarget || 0),
        pointsOwned: world.objective && world.objective.pointsOwned,
        pointsTotal: world.objective && world.objective.pointsTotal,
        victoryRuleLobby: (world.mapMeta && world.mapMeta.lobbyVictoryChoice) || world.options.victoryRule,
        victoryRuleEffective: (world.mapMeta && world.mapMeta.victoryRule) || '',
        diplomacyEnabled: Boolean(world.diplomacy && world.diplomacy.enabled),
        weeklyChallenge: Boolean(world.weeklyChallenge),
    };
    if (world.weeklyChallenge) {
        try {
            const globalMeta = loadGlobalMeta();
            const score = computeWeeklyScore(world.report);
            recordWeeklyScore(globalMeta, score);
            world.report.weeklyScore = score;
            world.report.weeklyBest = Number(globalMeta.weekly && globalMeta.weekly.bestScore) || score;
            saveGlobalMeta(globalMeta);
        } catch (_) { /* 无存储环境（单测）跳过周常写分 */ }
    }
    world.feedback = randomVictoryFeedback(world, result);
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
    applyFactionTowerHp(world, structure);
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
    applyFactionTowerHp(world, structure);
    world.structures.push(structure);
    if (world.terrain) world.terrain.structureRevision = (world.terrain.structureRevision || 0) + 1;
    world.stats.built++;
    pushLog(world, 'build', point.name + '箭塔落成');
    world.feedback = point.team === 'player'
        ? point.name + '箭塔落成：' + POINT_BUILD_RULES.towerRange + ' 像素内的敌军会自动挨箭，连飞行兵也打。'
        : point.name + '箭塔落成，但点位不在手里：占回来它才开火。';
}

// ── 野外可争夺点位：和战役同一套口径——英雄本人或非工人己方部队在点位内就累积占领进度（英雄可独自占下），
// 敌方单位在场就僵持；占满归我方。占下之后工人会来这里采运，货背回王城才算入库（见 randomBattleEconomy）。
const pointGainText = kind => {
    if (kind === 'mine') return '工人会来这里采金';
    if (kind === 'lumberCamp') return '工人会来这里伐木';
    if (kind === 'pass') return '工人会来这里收粮';
    return '工人会开始采运';
};
function stepPoints(world, dt) {
    const rule = RANDOM_BATTLE.points;
    for (const point of world.structures) {
        if (!point.alive || !isCapturePoint(point)) continue;
        // 己方在场（capturePresence：英雄 + isFieldCombatant 友军含雇佣兵；工人/officer/倒地不计）、敌方在场计数、
        // 增长/衰减/失守/队伍切换全部统一走共享 captureCore.stepPointCapture；随机规则显式传入：
        // 半径=presenceRadius、增长率/衰减率取配置、最多按 3 人加速、失守回中立、己方掉进度与中立衰减都开、
        // 写 garrison/contested、敌方在场按 <= radius 计。反馈/日志文案仍由本模式 hooks 保留（与旧实现一致）。
        stepPointCapture(world, point, dt, {
            radius: rule.presenceRadius,
            captureRate: rule.captureRate,
            decayRate: rule.decayRate,
            maxCount: 3,
            lossTeam: 'neutral',
            ownedDecay: true,
            neutralDecay: true,
            track: true,
            enemyInclusive: true,
            hooks: {
                onLost: () => {
                    // 敌兵压到点上、守军又被清光，进度掉光就掉回中立。
                    world.feedback = point.name + '失守：守军被打散，重新派部队占回来。';
                    logEvent(world, 'point', point.name + '失守');
                },
                onCaptured: () => {
                    world.feedback = point.name + '已占领：' + pointGainText(point.kind)
                        + (point.kind === 'pass' ? '，视野外扩且敌军行军变慢' : '') + '。';
                    logEvent(world, 'point', '占领' + point.name);
                },
            },
        });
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
// ── 阶段 4：商路遗迹与岩石路障。遗迹是一次性探索点：英雄靠近或非工人士兵守在旁边即可搜几秒，
// 英雄独自搜也算；搜完把金与石直接入库（数值沿用战役 RUINS_RULES.reward）。
function stepRuins(world, dt) {
    const ruins = world.ruins;
    if (!ruins) return;
    // 遗迹在场人数、进度、一次性奖励/台账/统计统一走共享 ruinsCore.stepRuinsProgress；
    // 随机保留 6 秒计时配置与探明后的反馈/日志文案；进度在无人时停在原地（helper 同旧规则）。
    stepRuinsProgress(world, ruins, dt, {
        presenceRadius: RANDOM_BATTLE.ruins.presenceRadius,
        exploreSeconds: RANDOM_BATTLE.ruins.exploreSeconds,
        onExplored: () => {
            const reward = RUINS_RULES.reward;
            world.feedback = '商路遗迹已探明：搜出金 ' + reward.gold + '、石 ' + reward.stone + '，直接记入库存。';
            logEvent(world, 'point', '探索商路遗迹：得金 ' + reward.gold + '、石 ' + reward.stone);
        },
    });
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
    syncRandomObjectiveText(world);
    const enemyBuildings = world.structures.filter(item => item.team === 'enemy');
    const left = enemyBuildings.filter(item => item.alive).length;
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    const terrain = world.terrain || {};
    const zoneCount = list => Array.isArray(list) ? list.length : 0;
    const mapMeta = world.mapMeta || {};
    const mapLabel = mapMeta.archetypeName
        ? '图池：' + mapMeta.archetypeName + ' · ' + (mapMeta.biomeName || '') + ' · ' + (mapMeta.timeOfDay || '') + (mapMeta.weather || '')
        : '';
    const terrainText = (mapLabel ? mapLabel + ' · ' : '') + '地形：湖泊 ' + zoneCount(terrain.water) + ' · 浅滩 ' + zoneCount(terrain.ford)
        + ' · 崖壁 ' + zoneCount(terrain.cliff) + ' · 斜坡 ' + zoneCount(terrain.ramp)
        + ' · 高地 ' + zoneCount(terrain.high) + ' · 泥沼 ' + zoneCount(terrain.mud)
        + ' · 急流 ' + zoneCount(terrain.rush) + ' · 树 ' + (world.map && world.map.decorCount || 0);
    const supply = world.supply || world.resources || { gold: 0, wood: 0, stone: 0, food: 0 };
    // 守备/机动统计用共享编制口径 isSquadCombatant（存活普通士兵；雇佣兵/工人/带队官不计），与 UI 一致。
    const squad = world.allies.filter(item => isSquadCombatant(item) && item.team === 'player');
    const postGuard = squad.filter(item => isPointRole(item.role));
    const vault = world.vault && typeof world.vault === 'object' ? world.vault : { gold: 0, ratio: 0 };
    world.randomInfo = {
        terrainText,
        supply: {
            gold: Math.floor(supply.gold), wood: Math.floor(supply.wood),
            stone: Math.floor(Number(supply.stone) || 0), food: Math.floor(supply.food),
        },
        // 英雄金库：玩家保护金（不在 supply 里）；supply.gold 是公共库存（城主和玩家都先用它）。
        vault: {
            gold: Math.floor(Number(vault.gold) || 0),
            ratio: Number.isFinite(Number(vault.ratio)) ? Number(vault.ratio) : 0,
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
            // 金库累计台账（deliveredGold 仍是 gross；金库部分从公共库存划出）。
            vaultedGold: Math.floor(world.economy.vaultedGold || 0),
            vaultSpentGold: Math.floor(world.economy.vaultSpentGold || 0),
            vaultRefundedGold: Math.floor(world.economy.vaultRefundedGold || 0),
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
        // 战场单位诊断用共享 isFieldCombatant（存活、未倒地、非工人、非带队官；含雇佣兵）。
        playerUnits: world.allies.filter(item => isFieldCombatant(item) && item.team === 'player').length,
        allyUnits: world.allies.filter(item => isFieldCombatant(item) && item.team === 'ally').length,
        enemyUnits: world.enemies.filter(item => item.alive && visibleToPlayer(world, item)).length,
        enemyKinds: (RANDOM_BATTLE.enemyOrder || []).reduce((acc, kind) => {
            acc[kind] = world.enemies.filter(item => item.alive && item.kind === kind && visibleToPlayer(world, item)).length;
            return acc;
        }, {}),
        playerKinds: world.allies.filter(item => isFieldCombatant(item) && item.team === 'player').reduce((acc, unit) => {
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

/**
 * 随机战光环：英雄/带队官 aura 按 280 半径、强度 1 作用到玩家非工人/非带队官单位；英雄优先于带队官。
 * 不读战役指挥/遗物/渐入；worker、AI ally、英雄/带队官自身不吃。每 tick 先 reset 再应用。
 */
export function applyRandomAuras(world, dt = 0) {
    if (!world || !Array.isArray(world.allies)) return;
    const fId = world.faction && world.faction.id ? world.faction.id : DEFAULT_FACTION_ID;
    const hero = world.hero || null;
    const officer = officerOf(world);
    const heroId = (hero && (hero.id || world.heroId)) || '';
    const heroDef = heroId ? resolveHero(fId, heroId) : null;
    const heroAura = heroDef && heroDef.aura ? heroDef.aura : null;
    const officerId = (officer && (officer.heroId || officer.id)) || '';
    const officerDef = officerId ? resolveHero(fId, officerId) : null;
    const officerAura = officerDef && officerDef.aura ? officerDef.aura : null;
    const hold = world.officerMode === 'hold' || Boolean(officer && officer.mode === 'hold');
    const officerRole = hold ? 'guard' : 'mobile';
    const heroActive = Boolean(hero && !hero.down);
    const officerActive = Boolean(officer && officer.alive && !officer.down);
    for (const unit of world.allies) {
        if (!unit) continue;
        resetAuraFields(unit);
        if (unit.team !== 'player' || unit.kind === 'worker' || isOfficer(unit) || unit === hero) continue;
        if (heroActive && Math.hypot(unit.x - hero.x, unit.y - hero.y) <= AURA_RADIUS) {
            if (heroAura) applyAuraToUnit(unit, heroAura, 1, dt);
            continue;
        }
        if (officerActive && officerAura && unit.role === officerRole && Math.hypot(unit.x - officer.x, unit.y - officer.y) <= AURA_RADIUS) {
            applyAuraToUnit(unit, officerAura, 1, dt);
        }
    }
}

export function updateRandomBattle(world, config, dt) {
    if (!world || world.mode !== 'random' || !world.map || !finite(dt) || dt <= 0) return;
    if (world.outcome) { world.complete = false; refreshSummary(world); return; }
    // 外层子步循环统一走共享 battleLoop：随机 0.05s 子步、单帧上限 0.5s、outcome 中断；
    // 不在这里改 world.elapsed（随机战 elapsed 由 heroCombat 计）。阶段顺序与收尾保持原样。
    runBattleLoop(world, dt, { stepSeconds: STEP, maxDt: 0.5 }, step => {
        prepareCampaignCrowd(world);
        stepBattleOrders(world, step, { spawnUnit: (item, faction, kind) => spawnAllyUnit(item, faction, kind), completeBuild: finishTowerBuild });
        stepProduction(world, step);
        stepRandomDiplomacy(world, step);
        stepWaves(world, step);
        // 光环要在本 tick 的移动/攻击/受击/DoT/建筑火力之前生效；放在新兵生成之后、所有战斗结算之前。
        applyRandomAuras(world, step);
        stepPoints(world, step);
        updateNeutralFacilities(world, step);
        stepNeutralCamps(world, step);
        stepRuins(world, step);
        updateBattleHeroes(world, step);
        updateBattleEconomy(world, step);
        stepAlternateVictoryProgress(world, step);
        updateBattleDevelop(world, step);
        stepDevelopEffects(world, step);
        // Phase 3A：带队官独立更新，必须在 updateBattleHeroes（复活/自动技能计时）之后、stepAllyUnits 之前；
        // 旧实现靠 officer 混在 allies 队尾跟着 stepAllyUnits 更新，现在由 stepRandomOfficer 单独驱动。
        stepRandomOfficer(world, step);
        stepEngineerRepair(world, step);
        stepEngineerTrapWork(world, step);
        stepShamanTotemWork(world, step);
        tickFieldTraps(world, step);
        tickBloodrage(world, step);
        tickTotems(world, step);
        tickCorpseHarvest(world, step);
        tickWoodlandStealth(world, step);
        tickWoodlandRoot(world, step);
        tickWoodlandBark(world, step);
        stepStealthDetection(world, step);
        stepAllyUnits(world, step);
        stepEnemyUnits(world, config, step);
        stepStructureDefense(world, step, config);
        updateBattleFog(world, step);
        checkOutcome(world);
    });
    tickShots(world, Math.min(dt, 0.5));
    if (world.scoutEye && world.scoutEye.remaining > 0) {
        world.scoutEye.remaining = Math.max(0, world.scoutEye.remaining - dt);
        if (world.scoutEye.remaining <= 0) world.scoutEye = null;
    }
    world.complete = false;
    refreshSummary(world);
}
