// 战役玩法：经济、编制、城主 AI、部队、建筑、波次、地形、迷雾与胜负。
// 英雄本体仍由 heroCombat 更新；战役敌人标记 external，由本模块驱动。
import { createCombatState, applyDamageToEnemy, applyDamageToHero, spawnEffect } from './heroCombat.js';
import { officerOf } from './officerUnit.js';
import { friendlyUnits, enemyTargetUnits, kingOrderUnits, capturePresence, isSquadCombatant } from './battleRules.js';
import { runBattleLoop, stepAllyUnits, stepEnemyUnits } from './battleLoop.js';
import { initVault, playerGoldAvailable, playerAffordable, playerShortageText, payPlayerResources, refundPlayerResources } from './vaultCore.js';
import { healNearby } from './healing.js';
import { stepPointCapture } from './captureCore.js';
import { stepRuinsProgress } from './ruinsCore.js';
import { fireShot, tickShots } from './projectiles.js';
import { moveCampaignUnit, campaignCanWalk, campaignRampAt, campaignDeepWaterAt } from '../world/campaignNavigation.js';
import { heroVisualCenter } from '../world/heroAnchor.js';
import { prepareCampaignCrowd, resolveCampaignCrowd } from '../world/campaignCrowd.js';
import { canStrikeFlying, PRIORITY_OPTIONS, MIX_LEVELS, DEVELOP_RULES, SUBBASE_RULES, SUBBASE_WORKS, subBaseWork, POINT_GUARD_RULES, pointGuardPost, pointGuardPostByRole, POINT_BUILD_RULES, pointBuildChoice, KEEP_TOWER_RULES, UNIT_UPGRADE_RULES, RUINS_RULES, LUMBER_RULES, PASS_RULES, ROCK_OBSTACLE_RULES, TREE_OBSTACLE_RULES, ENEMY_BASE, FOG_RULES, ENEMY_SIGHT_RULES, ENEMY_CHASE_LOCK, NEUTRAL_RAID_RULES, CLIFF_RULES, MUD_RULES, REBUILD_RULES, MARKET_RULES, MERCENARY_RULES, SPRING_RULES, marketItem, mercenaryType } from '../config/campaign.js';
import { DEFAULT_FACTION_ID, getFaction, resolveHero, heroIdsOf, unitsOf, defaultMixOf, openingUnitsOf, resolveLevel } from '../config/factions/registry.js';
import { combatMultiplier, formationOf, behaviorOf, isKitingRanged, KITING_GAP_RATIO } from '../config/shared/combat.js';
import {
    approachStopRange, behaviorAnchorLeash, behaviorEngageRadius, kiteRetreatPoint, marchTowardTarget, unitFormationBehavior,
    prefersSiegeTarget, holdLineKeepsTarget,
} from './formationAi.js';
import { progressBonus, recordClear, saveProgress } from './progress.js';
import { createWorkerEconomy, initializeWorker, updateWorkerEconomy, tickWorkerEconomy, updateWorkerDispatch, recordWorkerLoss, subBasePayback } from './workerEconomy.js';
import { RESOURCE_KINDS, RESOURCE_NAMES, costParts, refundResources } from './economyCore.js';
import { initReserve, citySpendPaused, aiSpendable, aiAffordable, aiShortage, aiShortageText, reserveBlocks, aiPayResources } from './reserveCore.js';
import { advanceTrainingQueue, postGuardTotal } from './ordersCore.js';
import { advanceDevelopProjects, orderTechLines } from './developCore.js';
import { resolveBattleOutcome } from './battleOutcome.js';
import { campaignOrderAnchor, campaignStation, campaignEnemyVisible, campaignTargetVisible, getFollowAttackTarget } from './campaignOrders.js';
import { updateCampaignObjective, campaignVictoryCause } from './campaignObjectives.js';
import { setupCampaignEscort, tickCampaignEscort } from './campaignEscort.js';
import { noteFortifyBuildComplete, noteFortifyCaptured, noteFortifyLost, tickFortifyHold } from './campaignFortify.js';
import { noteMultiholdProgress, resetMultiholdHold, tickMultiholdHold } from './campaignMultihold.js';
import { applyRaidRules, noteRaidBossDefeated, raidBossHpMul, raidEnemyHomeLeash } from './campaignRaid.js';
import { applyAmbushRules, tickAmbushAlarm } from './campaignAmbush.js';
import { initializeEvacuate, tickEvacuatePressure } from './campaignEvacuate.js';
import { applyTrialRules, noteTrialBossDefeated, reconcileTrialForces, tickTrialDefeat, trialBoss, trialEnemyHomeLeash } from './campaignTrial.js';
import { tickBloodrage } from './factionBloodrage.js';
import { tickTotems, stepShamanTotemWork } from './factionTotems.js';
import { applyHuntOnKill } from './factionHunt.js';
import { initCorpseState, tickCorpseHarvest, noteBattleCorpse, aiCorpseTrainBlocked, aiPayCorpseTrain, corpseTrainAffordable, corpseTrainShortage, payCorpseTrain, resolveCorpseTrainCost, seedBoneEconomy, updateBoneWorker, dropBoneWorkerCargo, isBoneLegionPlayer } from './factionCorpses.js';
import { applyBonePlague, bonePlagueSplash } from './factionPlague.js';
import { applyWoodlandHeroTraits, applyWoodlandUnitFields, revealWoodlandUnit, tickWoodlandStealth } from './factionStealth.js';
import { tickWoodlandRoot, tickWoodlandBark } from './factionRoot.js';
import { applyFactionStructureScaling, applyFactionTowerHp, scaledTowerDamage, scaledTowerInterval, scaledTowerCost, scaledRepairRate, siegeStructureAttackMul, mountedSpeedMulOf } from './factionSpecialization.js';
import { siegeCrewAttackMul } from './factionSiege.js';
import { initializeFieldTraps, stepEngineerTrapWork, tickFieldTraps } from './campaignFieldTraps.js';
export { getCampaignTargets, canCampaignCommand, setCampaignCommand, defaultCampaignCommandTarget, getFollowAttackTarget } from './campaignOrders.js';

import { campaignLineOfSight, nearbyCampaignColliders } from '../world/campaignSight.js';
import { applySceneCampaignTerrain } from '../world/campaignTerrain.js';
import { deriveCampaignLayout } from '../world/campaignLayout.js';
import { initializeTactics, announceTacticalWave, tacticalLane, tacticalRouteTarget, tickTactics } from './chapterTactics.js';
import { initializeRoster, tickRoster, rosterKill, settleRoster } from './campaignRoster.js';
import { sceneNodeActive, initializeChapter, tickChapter, chapterKill, chapterMissionTarget } from './campaignChapters.js';
import { antiMountedOf, applyMountedSlow, stepSupportAbilities, splashAround, stepEngineerRepair, stepStealthDetection, tryPyromancerBlaze, tickAllyBlazeZones, applyWarlockCurse, warlockCurseSplash } from './unitAbilities.js';
import { neutralMonsterById, neutralFactionById, campsForLevel } from '../config/neutralMonsters.js';
import { factionIdOf, factionConfigOf, techLinesFor, techNodeFor, keepUpgradesFor, settlementBuildingsFor, settlementKindsFor, settlementRingRadiiFor, developPlansFor, dist, clamp, compactAlive } from './campaignConfigAccess.js';
import { logEvent, lastLogText } from './campaignLog.js';
import { inZone, zoneHit, rockBoxDistance } from './campaignGeometry.js';
import { heroEffectiveConfig } from './heroConfig.js';
export { heroEffectiveConfig } from './heroConfig.js';
import { ensureCombatStatusFields, applyEnemySkillStatus, tickCombatStatusEffects, damageCampaignAlly, damageCombatTarget, zoneTargets } from './combatStatusCore.js';
export { ensureCombatStatusFields, applyEnemySkillStatus, tickCombatStatusEffects } from './combatStatusCore.js';

// 迷雾逻辑格边长（像素）。原 48px 格太粗、黑块成方；当前 6px（1/8）让雾边更碎更贴地形。
// 视野半径仍按旧 48px 格记录（heroRadius/allyRadius/baseRadius 数值不变），点亮时按当前 cell 换算成格数，保证可见范围和旧版一致。
const CELL = 6;
const FOG_BASE_CELL = 48;
const AI_INTERVAL = 0.5;
// 同一条卡点按“原因类别”重记的最小间隔：缺金数额每秒都在变，不去重会把日报刷满。
const BLOCKED_LOG_GAP = 8;
const FOG_INTERVAL = 0.20;
const MAX_ALLIES = 40;
const MAX_ENEMIES = 40;
// 来袭波次在 MAX_ENEMIES 满编时仍可挤出守军占位并短时超限，避免 pending 卡死、后续波次永不触发（如第 4 关第三波）。
const MAX_WAVE_ENEMIES = 64;
const EPS = 0.000001;
// 跟随兵原地卡住多久后先停下待命，不再反复侧身让路；与英雄拉开这个距离后重新跟上。
const REST_STALL_SECONDS = 3.0;
const REFOLLOW_DIST = 180;
// 徘徊判定：每过 ROAM_WINDOW 回看一次净位移，窗口内挪不出 ROAM_LIMIT 像素就算原地打转；
// 累计 REST_ROAM_SECONDS 后停下，避免小步来回晃动把卡住计时反复清零。
const ROAM_WINDOW = 2.0;
const ROAM_LIMIT = 26;
const REST_ROAM_SECONDS = 2.5;

// ── 阵营配置读取（F4）：各系统只从 world.faction.config 读本族表，不再直接用铁冠常量 ──
// 阵营配置读取与纯几何/数组工具已抽离至 campaignConfigAccess.js（第一批拆分）。

// 敌方技能/持续状态（减速、DoT、祝福计时）与通用伤害入口已抽离至 combatStatusCore.js（第二批拆分）。
const finite = value => typeof value === 'number' && Number.isFinite(value);
// 战役事件日志已抽离至 campaignLog.js（第二批拆分）。
// 第一关强引导：一屏只教一个动作，界面只柔和高亮对应控件、不拦截其他操作，可随时跳过。
// 6 步：移动 → 镜头回英雄 → 守备 → 指挥发令 → 跟随英雄 → 主技能清兵。文案不写死按钮字面/技能名，避免界面改名后过期。
export const TUTORIAL_STEPS = [
    { id: 'move', text: '按住左下摇杆拖动（或按 WASD／方向键），把英雄往右前方带。' },
    { id: 'camera', text: '把镜头拉回英雄身边：点镜头工具区的跟随按钮，让镜头重新跟着英雄。' },
    { id: 'quota', text: '拖动左上角兵力条改守备与出战人数，或打开兵种面板调整配比，城防和机动部队会按额度分批转编。' },
    { id: 'order', text: '在「指挥」里把目标选成「敌军前哨」，再下令进攻。' },
    { id: 'follow', text: '再让部队跟随英雄：部队只打英雄身边的敌人，不会自己推图。' },
    { id: 'fight', text: '靠近野怪会自动普攻；按主技能（J）清兵开路。英雄会自动打敌人和敌方建筑；岩石、路障要按交互键处理。' },
];
function guideCount(world, key) {
    const guide = world.stats && world.stats.guide;
    return guide && guide[key] ? guide[key] : 0;
}
/** 引导完成或跳过后记进永久进度：下次进入第一关不再弹强引导。 */
function persistTutorialDone(world) {
    const p = world.metaProgress;
    if (p && p.tutorialDone !== true) {
        p.tutorialDone = true;
        saveProgress(p);
    }
}
function tutorialReady(world, id) {
    if (id === 'move') return Math.hypot(world.hero.x - world.tutorial.startX, world.hero.y - world.tutorial.startY) >= 200;
    if (id === 'camera') return guideCount(world, 'camera') > 0;
    if (id === 'quota') return world.stats.quotaChanges >= 1;
    if (id === 'order') return world.command.type === 'attack' && world.command.targetId === 'outpost';
    if (id === 'follow') return world.command.type === 'follow';
    // 主技能真正施放一次（heroCombat 在施放成功时 world.casts[0]++）；不再用“靠近野怪”代替出手。
    if (id === 'fight') return ((world.casts && world.casts[0]) || 0) >= 1;
    return false;
}
function updateTutorial(world) {
    const t = world.tutorial;
    if (!t || t.done) return;
    for (let guard = 0; guard < TUTORIAL_STEPS.length; guard++) {
        if (t.step >= TUTORIAL_STEPS.length) break;
        if (!tutorialReady(world, TUTORIAL_STEPS[t.step].id)) break;
        t.step++;
    }
    if (t.step >= TUTORIAL_STEPS.length) {
        t.done = true;
        persistTutorialDone(world);
        world.feedback = '引导完成：移动、镜头、守备、军令、跟随和主技能都能继续用。';
        logEvent(world, 'tutorial', '引导完成');
    }
}
/** 跳过引导只关提示条，不改任务、不暂停、不影响后续关卡。 */
export function skipTutorial(world) {
    if (!world || world.mode !== 'campaign' || !world.tutorial || world.tutorial.done) return;
    world.tutorial.done = true;
    world.tutorial.skipped = true;
    persistTutorialDone(world);
    world.feedback = '已跳过引导，玩法不变。';
    logEvent(world, 'tutorial', '跳过引导');
}

function landmark(map, id, fallbackName) {
    const nodes = (map && map.nodes) || (map && map.document && map.document.nodes) || [];
    const anchor = nodes.find(node => (node.gameplay && node.gameplay.tags || []).includes('anchor-' + id));
    if (anchor) return anchor;
    const byId = nodes.find(node => node.id === id);
    if (byId && byId.transform) return byId;
    const byName = (map && map.landmarks || []).find(node => node.name && node.name.indexOf(fallbackName) !== -1);
    return byName || null;
}

function structureFrom(node, kind, team, hp, radius) {
    const t = node.transform;
    // 脚底基准：结构坐标与树石/单位一致，记录脚底中点；贴图与阴影由绘制层从脚底向上展开。
    return {
        id: kind, kind, team, x: t.x, y: t.y, w: t.width, h: t.height,
        hp, maxHp: hp, radius: radius || Math.max(t.width, t.height) * 0.5,
        alive: true, hurtTime: 0, capture: 0, cooldown: 0,
        // 建筑在地图里的原节点标识：摧毁后据此撤掉原地标碰撞体。
        nodeId: node.id || '',
    };
}

// 关卡缺字段兜底：新阵营只配了最小章节时，waves/enemy/start/reward 也有安全默认，不至于在首帧读 undefined 崩溃。
function normalizeCampaignLevel(source) {
    if (!source) return null;
    const waves = source.waves && typeof source.waves === 'object' ? source.waves : {};
    const enemy = source.enemy && typeof source.enemy === 'object' ? source.enemy : {};
    return Object.assign({}, source, {
        objective: Object.assign({ type: 'destroy', target: 'outpost' }, source.objective || {}),
        waves: Object.assign({}, waves, {
            at: Array.isArray(waves.at) ? waves.at : [],
            sizes: Array.isArray(waves.sizes) ? waves.sizes : [],
        }),
        enemy: Object.assign({ hpMul: 1, attackMul: 1, outpostHp: 1150, nestHp: 2300, outpostGuard: 2, nestGuard: 0 }, enemy),
        start: Object.assign({ gold: 220, wood: 100, workers: 2 }, source.start || {}),
        reward: Object.assign({ medals: 1 }, source.reward || {}),
    });
}

export function createCampaignWorld(config, progress, levelId, map) {
    // 阵营上下文：从进度视图取 factionId；未登记的 id 归一成默认阵营，关卡也只从本族 chapters 取。
    const factionDef = getFaction(progress.factionId || DEFAULT_FACTION_ID);
    const factionId = factionDef.id;
    const level = normalizeCampaignLevel(resolveLevel(factionId, levelId));
    if (!level) throw new Error('阵营「' + factionId + '」没有配置战役关卡（campaign.chapters）');
    map = deriveCampaignLayout(map, level.id);
    const hero = resolveHero(factionId, progress.hero) || resolveHero(factionId, heroIdsOf(factionId)[0]);
    const bonus = progressBonus(progress, progress.threat);
    const combatConfig = heroEffectiveConfig(config, hero.id, bonus, factionId);
    const world = createCombatState(combatConfig, map);
    world.faction = { id: factionId, config: factionDef.config };
    world.enemies.length = 0;
    world.map = map;
    // 同一份派生地图会被本会话的多次开局复用：每次开局先把碰撞体恢复成 Scene 文档派生的完整一份，
    // 上一局被砸开的落石堆不会带进新局；战斗中砸开后再从这份副本里移除。
    if (map) {
        if (!map.baseColliders) map.baseColliders = map.colliders.slice();
        else map.colliders = map.baseColliders.slice();
        map.colliders = map.colliders.filter(node => sceneNodeActive(node, level.id));
    }
    world.mode = 'campaign';
    world.elapsed = 0;
    // 仅记录实际看见的敌军拆路命中；原地更新，保持启动浅拷贝后的共享引用。
    world.visibleDemolitionRecord = { sequence: 0, kind: '', target: '', name: '', result: '', before: 0, after: 0, damage: 0, wood: 0, at: 0, enemy: '', wave: 0 };
    world.distance = 0;
    world.levelId = level.id;
    world.level = level;
    world.heroId = hero.id;
    world.heroName = hero.name;
    world.bonus = bonus;
    world.combatConfig = combatConfig;
    applyWoodlandHeroTraits(world.hero, hero);
    world.threat = progress.threat || 0;

    // 敌军基础数值与威胁等级加成统一读配置（ENEMY_BASE），不再写在本模块里。
    const hpMul = level.enemy.hpMul * (1 + (progress.threat || 0) * ENEMY_BASE.threatHpPerLevel);
    const dmgMul = level.enemy.attackMul * (1 + (progress.threat || 0) * ENEMY_BASE.threatAttackPerLevel);
    world.enemyStats = {
        hp: ENEMY_BASE.hp * hpMul, attack: ENEMY_BASE.attack * dmgMul, speed: ENEMY_BASE.speed,
        range: ENEMY_BASE.range, interval: ENEMY_BASE.interval,
    };

    const keepNode = landmark(map, 'home', '王城');
    const mineNode = landmark(map, 'mine', '银脉矿点');
    const homeMineNode = landmark(map, 'home-mine', '王城金矿');
    const outpostNode = landmark(map, 'outpost', '前哨');
    const nestNode = landmark(map, 'enemy-keep', '主寨');
    const ruinsNode = landmark(map, 'ruins', '商路遗迹');
    const lumberNode = landmark(map, 'lumber-camp', '河湾林场');
    const passNode = landmark(map, 'pass', '商路关隘');
    const marketNode = landmark(map, 'market', '中立商店');
    const mercNode = landmark(map, 'mercenary-camp', '雇佣兵营地');
    const springNode = landmark(map, 'spring', '恢复泉水');
    const structures = [];
    if (keepNode) structures.push(structureFrom(keepNode, 'keep', 'player', Math.round(2600 * (1 + (bonus.keepHealthMul || 0))), 130));
    if (mineNode) structures.push(structureFrom(mineNode, 'mine', 'neutral', 800, 90));
    if (homeMineNode) {
        const homeMine = structureFrom(homeMineNode, 'homeMine', 'player', 800, 80);
        homeMine.capture = 1;
        structures.push(homeMine);
    }
    if (outpostNode) structures.push(structureFrom(outpostNode, 'outpost', 'enemy', level.enemy.outpostHp, 100));
    if (nestNode) structures.push(structureFrom(nestNode, 'nest', 'enemy', level.enemy.nestHp, 140));
    world.structures = structures.filter(Boolean);
    if (bonus.marchRelic) { const home = world.structures.find(x => x.kind === 'keep'); if (home) { home.maxHp *= .92; home.hp = home.maxHp; } }
    // R5-1 点位种类：商路遗迹是一次性探索点，位置直接读同一 Scene 文档的 ruins 节点。
    // 不进 structures，不参与攻城、被拆和敌军选目标判定，避免改变原有打点规则。
    world.ruins = ruinsNode && ruinsNode.transform ? {
        id: 'ruins', kind: 'ruins', team: 'neutral', x: ruinsNode.transform.x, y: ruinsNode.transform.y,
        radius: RUINS_RULES.presenceRadius, explored: false, at: 0, soldiers: 0,
    } : null;

    // R5-1 第二个点位：河湾林场开局中立，英雄靠近或非工人部队在场即可占领；占下来后每趟木材 +25%。
    // 只加一个可占领的目标，不改寻路、不充当攻城目标。
    if (lumberNode && lumberNode.transform) {
        world.structures.push(structureFrom(lumberNode, 'lumberCamp', 'neutral', 700, 90));
    }
    // R5-1 第三个点位：商路关隘开局中立，占下后之后出动的敌军行军速度 -20%。
    if (passNode && passNode.transform) {
        world.structures.push(structureFrom(passNode, 'pass', 'neutral', 700, 90));
    }
    // 中立功能建筑：商店与雇佣兵营地可争夺；恢复泉水不设占领，对双方开放。
    const keepAnchor = keepNode && keepNode.transform ? keepNode : null;
    const fallbackNeutral = (id, kind, angleDeg, radius, name) => {
        if (!keepAnchor) return null;
        const angle = angleDeg * Math.PI / 180;
        return {
            id, name, transform: {
                x: Math.max(120, Math.min(map.width - 120, keepAnchor.transform.x + Math.cos(angle) * radius)),
                y: Math.max(120, Math.min(map.height - 120, keepAnchor.transform.y + Math.sin(angle) * radius)),
                width: 120, height: 112,
            },
        };
    };
    const neutralSpecs = [
        [marketNode || fallbackNeutral('market', 'market', 205, 430, MARKET_RULES.name), 'market', MARKET_RULES, 'market'],
        [mercNode || fallbackNeutral('mercenary-camp', 'mercenaryCamp', -150, 450, MERCENARY_RULES.name), 'mercenaryCamp', MERCENARY_RULES, 'mercenaryCamp'],
        [springNode || fallbackNeutral('spring', 'spring', 52, 460, SPRING_RULES.name), 'spring', SPRING_RULES, 'spring'],
    ];
    neutralSpecs.forEach(([node, kind, rule]) => {
        if (!node || !node.transform) return;
        const item = structureFrom(node, kind, 'neutral', rule.hp, rule.radius);
        item.w = rule.w; item.h = rule.h;
        item.name = rule.name;
        if (kind === 'spring') item.auraRadius = rule.auraRadius;
        else item.captureRadius = rule.captureRadius;
        world.structures.push(item);
    });

    const terrain = level.terrain || {};
    world.terrain = {
        water: (terrain.water || []).map(zone => Object.assign({}, zone)),
        ford: (terrain.ford || []).map(zone => Object.assign({}, zone)),
        high: (terrain.high || []).map(zone => Object.assign({}, zone)),
        // R5-5：悬崖与斜坡也直接读关卡地形，不另存一份。
        cliff: (terrain.cliff || []).map(zone => Object.assign({}, zone)),
        ramp: (terrain.ramp || []).map(zone => Object.assign({}, zone)),
        // R5-5：急流是绝对阻挡水域，连会水的兵种也进不去。
        rush: (terrain.rush || []).map(zone => Object.assign({}, zone)),
        // 泥沼：走进去会拖慢，但不像水那样直接拦住；每关的泥沼区也从同一份 Scene 节点读取。
        mud: (terrain.mud || []).map(zone => Object.assign({}, zone)),
        bridge: terrain.bridge ? Object.assign({ hp: 600, maxHp: terrain.bridge.hp || 600, breakAt: 70, broken: false }, terrain.bridge) : null,
    };
    if (world.terrain.bridge) world.terrain.bridge.maxHp = world.terrain.bridge.hp;
    applySceneCampaignTerrain(world, level.id);
    // 砸开挡路岩石、拆掉建筑都会让通行动线改变，寻路缓存据此换一份。
    world.terrain.rockRevision = 0;
    world.terrain.treeRevision = 0;
    world.terrain.structureRevision = 0;

    const trees = [];
    const rocks = [];
    const nodes = (map.nodes || []).filter(node => sceneNodeActive(node, level.id));
    nodes.forEach(node => {
        const preset = node.editorPreview && node.editorPreview.presetId;
        // R5-6 第六项：树冠半径取场景里该节点的宽度，供遮视判定用（不参与寻路与碰撞）。
        if (preset === 'tree' && node.transform) {
            const width = node.transform.width || 100;
            const trunkRadius = Math.max(10, Math.round(width * 0.1));
            const trunkNode = {
                id: node.id + ':trunk',
                transform: { x: node.transform.x, y: node.transform.y, rotation: 0 },
                collider: { enabled: true, shape: 'circle', bodyType: 'static', offsetX: 0, offsetY: -trunkRadius, rotation: 0, radius: trunkRadius, isTrigger: false, group: 'world', mask: ['player'] },
            };
            trees.push({ id: node.id, x: node.transform.x, y: node.transform.y, hp: 3, chopped: false, felled: false, knownChopped: false, knownWood: 0, breakHp: TREE_OBSTACLE_RULES.breakHp, maxBreakHp: TREE_OBSTACLE_RULES.breakHp, node, radius: width / 2, trunkRadius, trunkNode });
            if (map && map.colliders) map.colliders.push(trunkNode);
        }
        // 石料来源直接用场景里已有的岩石，不另造地图节点。
        // 挡路的路障（role=obstacle）不是采石点，工人不会跑去采路障。
        else if (preset === 'rock' && node.transform && !(node.gameplay && node.gameplay.role === 'obstacle')) rocks.push({ id: node.id, kind: 'rock', x: node.transform.x, y: node.transform.y, stoneRemaining: 0, initialStone: 0, node });
    });
    world.trees = trees;
    const keepRef = world.structures.find(item => item.kind === 'keep');
    if (!rocks.length && keepRef) {
        // 地图上一块岩石都没有时退到王城旁一块采石点，避免石料永久卡死。
        const spot = walkableSpot(world, keepRef.x - 250, keepRef.y - 40);
        rocks.push({ id: 'rock-fallback', kind: 'rock', x: spot.x, y: spot.y, stoneRemaining: 0, initialStone: 0 });
    }
    world.rocks = rocks;
    // R5-6：挡路的岩石也从同一 Scene 文档派生。带 rock 标签且 role=obstacle 的是路障：
    // 碰撞体直接读 Scene collider 进现有 canStand/寻路，不另造一套可通行表。
    const rockObstacles = [];
    nodes.forEach(node => {
        const gameplay = node.gameplay || {};
        const tags = gameplay.tags || [];
        if (tags.indexOf('rock') === -1 || gameplay.role !== 'obstacle' || !node.transform) return;
        const collider = node.collider || null;
        const t = node.transform;
        const destructible = tags.indexOf('destructible') !== -1;
        rockObstacles.push({
            id: node.id, name: node.name || node.id, kind: 'rockObstacle',
            destructible, alive: true, tried: false, hurtTime: 0, noticeAt: -99,
            // 与树林相同：只在真正看见时刷新记忆，隐藏拆岩不提前改变面板或探索区剪影。
            knownSeen: false, knownAlive: true, knownHp: 0, knownTried: false,
            x: t.x, y: t.y, node,
            hp: destructible ? ROCK_OBSTACLE_RULES.breakHp : 0,
            maxHp: destructible ? ROCK_OBSTACLE_RULES.breakHp : 0,
            // 碰撞盒中心与尺寸：攻击距离按到碰撞盒的最近距离算，站到石头边上就能砸。
            colX: t.x + ((collider && collider.offsetX) || 0),
            colY: t.y + ((collider && collider.offsetY) || 0),
            colW: (collider && collider.width) || t.width,
            colH: (collider && collider.height) || t.height,
        });
    });
    world.rockObstacles = rockObstacles;
    // 口粮来源是王城旁的麦田：只长自己的储量，必须工人收割背回才入库。
    if (keepRef) {
        const farmSpot = walkableSpot(world, keepRef.x - 190, keepRef.y + 150);
        world.structures.push({
            id: 'farm', kind: 'farm', name: '麦田', team: 'player', settlement: true, x: farmSpot.x, y: farmSpot.y,
            w: 104, h: 74, hp: 400, maxHp: 400, radius: 46, alive: true, hurtTime: 0, capture: 0, cooldown: 0,
        });
    }

    world.allies = [];
    world.resources = {
        gold: level.start.gold + (bonus.startResource || 0),
        wood: level.start.wood,
        stone: 0,
        food: 0,
    };
    world.economy = createWorkerEconomy(world, config);
    // 英雄金库：只收工人运回金（默认 20%），独立于公共库存；AI 只用公共库存。每局重置、不写存档。
    initVault(world);
    // 城主储备线：局内公共库存底部水位 + 暂停城主自动花费；每局重置、不写存档。
    initReserve(world);
    world.income = { gold: 0, wood: 0, mine: false };
    world.training = [];
    // R5-3 当地招募：占下的分点各有一个本地队列，招出来直接在分点旁到岗，仍占同一份总编制。
    world.localRecruit = [];
    world.cap = config.formationLimits[0] + (bonus.capBonus || 0);
    world.workerCap = Math.min(12, config.workerLimit + (bonus.workerCap || 0));
    // R4 城内发展：玩家只选纲领，主城升级、建筑与三线科技由城主排程。
    world.develop = {
        // 默认发展纲领取本族 developPlans 第一项（人族=均衡推进）；没有配置时回退 balanced。
        plan: ((factionDef.config.developPlans || [])[0] || {}).id || 'balanced',
        keepLevel: 1,
        done: [],
        projects: [],
        project: null,
        pending: null,
        slots: 1,
        buildSlots: 1,
        repair: false,
        // 七级优先序里当前正在排的那一级（P3 纲领前置 / P5 分基地投资 / P6 升级精修），供面板与验收读取。
        tier: '',
        // P5 分基地投资：矿点扩建（旧读数沿用 subBase）与各分点自己的工事（R5-2 第二片）。
        subBase: { done: false, at: 0 },
        subBaseWorks: {},
        // R5-3 分点建筑偏好：每个分点选中的工事与是否建成（choice/done/at）。
        pointBuilds: {},
        // R4 余项：主城 3 级解锁的「兵种升级Ⅰ」（0 未做 / 1 已完成）。
        unitUpgrade: 0,
        note: '开局先补兵，' + DEVELOP_RULES.startSeconds + ' 秒后开始建设',
    };
    // R5-3 分点守备：矿点、关隘、林场各一份守备额度（默认 0，占下分点后才生效），与王城守备、机动共用总编制。
    // 分点 key 统一取 POINT_GUARD_RULES.posts[].kind（林场是 lumberCamp，不是 lumber），与 setPointQuota/pointGuardMode 同源。
    world.quotas = { guard: Math.min(world.cap, 4) };
    world.pointGuard = {};
    POINT_GUARD_RULES.posts.forEach(post => {
        world.quotas[post.kind] = 0;
        world.pointGuard[post.kind] = POINT_GUARD_RULES.defaultMode;
    });
    applyTrialRules(world, level);
    applyRaidRules(world, level);
    applyAmbushRules(world, level);
    world.totems = world.totems || [];
    initCorpseState(world);
    world.factionUnits = factionUnits(world);
    world.priority = 'balanced';
    world.priorityIndex = 2;
    // 默认配比读本族 defaults.mix（人族为盾/弓各 2 档，与旧“盾弓均衡”预设等效）。
    world.mix = defaultMixOf(factionId);
    world.kingOrders = 2 + (bonus.kingOrderBonus || 0);
    world.kingOrdersMax = world.kingOrders;
    world.ai = { timer: 0, action: '正在接管王城', blocker: '开局点兵', next: '训练第一批部队', eta: '—', defend: false, homeAlarm: false };
    world.log = [];
    // 开局先记一条，面板「最近」不会长期空着。
    logEvent(world, 'start', '进入第 ' + level.id + ' 关 · ' + level.name);
    // 只有第一关跑引导；其余关卡直接视为已完成。玩家打过一次引导（完成或跳过）后，
    // 进度里记下 tutorialDone，再次进入第一关也不再弹强引导。
    const tutorialSeen = level.id === 1 && progress.tutorialDone === true;
    world.tutorial = level.id === 1 && !tutorialSeen
        ? { step: 0, done: false, startX: world.hero ? world.hero.x : 0, startY: world.hero ? world.hero.y : 0 }
        : { step: TUTORIAL_STEPS.length, done: true, startX: 0, startY: 0 };
    // 情境提示（Phase 9）：只服务第一次游玩的首局，沿用现有 tutorialDone 判定，不新增存档字段。
    // 首局跳过/完成教程后仍可触发；第二局起不再提示。seen 只存在本局 world 上。
    world.onboarding = level.id === 1 && !tutorialSeen;
    world.contextTips = { seen: [] };
    world.serial = 0;
    world.outcome = null;
    world.outcomeAge = 0;
    world.report = null;
    const needsHoldTimer = level.objective.type === 'capture' || level.objective.type === 'fortify' || level.objective.type === 'multihold';
    const objectiveSeconds = needsHoldTimer
        ? (level.objective.seconds || (level.objective.type === 'capture' ? 90 : 70))
        : (level.objective.seconds || 0);
    world.objective = {
        type: level.objective.type,
        target: level.objective.target,
        seconds: objectiveSeconds,
        progress: 0,
        heldSeconds: 0,
        done: false,
        text: '',
    };
    const waitsForCapture = level.objective.type === 'capture' || level.objective.type === 'fortify' || level.objective.type === 'multihold';
    world.waves = { index: 0, nextAt: waitsForCapture ? Infinity : (level.waves.at[0] || 60), spawned: 0, cleared: 0, startedAt: waitsForCapture ? null : 0 };
    world.command = level.objective.type === 'survive'
        ? { type: 'defend', targetId: 'keep', label: '驻守王城', revision: 0 }
        : level.objective.type === 'evacuate'
            ? { type: 'follow', targetId: '', label: '跟随英雄突围', revision: 0 }
            : level.objective.type === 'trial'
                ? { type: 'follow', targetId: '', label: '试炼出击', revision: 0 }
                : { type: 'follow', targetId: '', label: '跟随英雄', revision: 0 };
    world.stats = { kills: 0, trained: 0, lost: 0, quotaChanges: 0, commandChanges: 0, blocked: 0, orders: 0, chopped: 0, built: 0, highBonus: 0, lowPenalty: 0, explored: 0, localRecruited: 0, localRefunded: 0, pointTowerShots: 0 };
    world.feedback = level.tip || '机动部队默认跟随；选择点位后下令，城主只负责按编制补兵。';

    // 半径沿用旧 48px 口径的格数，点亮时统一乘 FOG_BASE_CELL/CELL 换算成当前细格。
    const fog = level.fog === 'dense' ? 3 : 5;
    const cols = Math.ceil(map.width / CELL);
    const rows = Math.ceil(map.height / CELL);
    world.fog = { cols, rows, cell: CELL, baseCell: FOG_BASE_CELL, state: new Uint8Array(cols * rows), timer: 0, heroRadius: fog, allyRadius: 3, baseRadius: 5, sparse: level.fog === 'dense', unknown: cols * rows, seenCells: 0, visibleCells: 0, version: 0 };

    // 世界会由战役系统浅拷贝进现有Store；命中记录须提前创建并保持共享引用。
    world.lastTerrainHit = { source: '', scale: 1, base: 0, damage: 0 };
    // 远程攻击的可见投射物；与世界一起创建，Store 原地改同一份数组，不必每帧重建。
    world.shots = [];
    world.hooks = {
        damageHero: amount => applyDamageToHero(world, amount * (1 - Math.min(.5, bonus.damageTakenCut || 0)) * (bonus.cliffRelic && !highGround(world, world.hero.x, world.hero.y) ? 1.1 : 1), combatConfig),
        // 敌方技能/地面区/DoT 对非英雄友军、带队官的统一伤害入口（不含 terrain scale，调用方先算好）。
        damageAlly: (unit, amount) => damageCampaignAlly(world, unit, amount, highGround),
        // 高地射程加成读英雄配置（人族游侠 highGroundRangeMul=0.15），不再写死 hero id。
        attackRange: (source, target, base) => {
            if (!(highGround(world, source.x, source.y) && !highGround(world, target.x, target.y))) return base;
            const heroDef = resolveHero(factionId, source.id);
            const add = heroDef && Number.isFinite(Number(heroDef.highGroundRangeMul)) ? Number(heroDef.highGroundRangeMul) : 0;
            return base * (1 + add);
        },
        // 飞行兵只有远程兵、英雄与箭塔（含分点箭塔）火力打得到，近战兵打不着。
        canDamageEnemy: (source, enemy) => campaignEnemyVisible(world, enemy) && campaignLineOfSight(world, source.x, source.y, enemy.x, enemy.y)
            && (!enemy.flying || canStrikeFlying(source, world.hero)),
        enemyDamageScale: (source, enemy) => {
            const scale = damageScale(world, source.x, source.y, enemy.x, enemy.y, source);
            if (scale > 1) world.stats.highBonus++;
            else if (scale < 1) world.stats.lowPenalty++;
            Object.assign(world.lastTerrainHit, { source: source === world.hero ? 'hero' : source.kind, scale, base: 0, damage: 0 });
            return scale;
        },
        damageEnemy: (enemy, amount, kind, source) => {
            const alive = enemy.alive;
            // 护盾先吸收，再按减伤倍率折减；中立怪的护甲/远程抗性在这里结算。
            let rest = Math.max(0, amount);
            if (enemy.neutral && enemy.shield > 0) {
                const absorbed = Math.min(enemy.shield, rest);
                enemy.shield -= absorbed; rest -= absorbed;
            }
            if (enemy.neutral && enemy.resistMul < 1) rest *= enemy.resistMul;
            const result = applyDamageToEnemy(world, enemy, rest, kind, combatConfig, source || world.hero);
            if (alive && !enemy.alive) rosterKill(world, enemy, source || world.hero);
            return result;
        },
        // 交互障碍：R5-6 挡路岩石（含不可砸巨岩）；岩石不再自动攻击，由 UI 点击 event 触发一次。
        findHeroObstacle: (x, y, range, obstacleId) => findCampaignHeroObstacle(world, x, y, range, obstacleId),
        damageHeroObstacle: (rockId, amount) => hitRockObstacle(world, rockId, amount),
        // 英雄无敌人时自动攻击敌方建筑（outpost/nest 等 team=enemy 结构，要求可见+LOS）。
        findEnemyStructure: (x, y, range, targetId) => findCampaignEnemyStructure(world, x, y, range, targetId),
        damageEnemyStructure: (structureId, amount) => damageCampaignEnemyStructure(world, structureId, amount),
        treeFelled: tree => fellTree(world, tree),
        effect: (kind, unit, duration, damage, extra) => spawnEffect(world, kind, unit, duration, damage, extra),
    };

    world.hooks.onEnemyDefeated = (enemy, source) => {
        rosterKill(world, enemy, source); chapterKill(world, enemy);
        applyHuntOnKill(world, enemy, source);
        noteBattleCorpse(world, enemy);
        if (enemy.trialBoss) {
            noteTrialBossDefeated(world);
            logEvent(world, 'trial', '击败' + (enemy.kindName || '试炼教官'));
        }
        if (enemy.raidBoss) {
            noteRaidBossDefeated(world);
            logEvent(world, 'raid', '击败' + (enemy.kindName || '首领'));
        }
        // 中立野怪掉落资源：金/木/粮直接入库，记击杀数，不占波次战绩。
        if (enemy.neutral) {
            const d = enemy.drops || {};
            ['gold', 'wood', 'stone', 'food'].forEach(k => {
                if (d[k]) world.resources[k] = (Number(world.resources[k]) || 0) + d[k];
            });
            world.stats.neutralKills = (world.stats.neutralKills || 0) + 1;
        }
        // 首领/召唤者战死：麾下召唤物脱战，回到营地附近，不再跟随首领。
        if (enemy.summon) {
            for (const m of world.enemies) {
                if (m.alive && m.neutral && m.minionOf === enemy.id) {
                    m.minionOf = null;
                    m.homeX = enemy.homeX; m.homeY = enemy.homeY;
                }
            }
        }
    };
    // 名册重建/换英雄时必须继续按当前阵营解析英雄，不能回退默认阵营。
    initializeRoster(world, progress, config, (base, id, bonus) => heroEffectiveConfig(base, id, bonus, factionId));
    // 带队官对象由 campaignRoster 创建；在此补状态字段，保证它也能吃 slow/dot/healReduce。
    const persistentOfficer = officerOf(world);
    if (persistentOfficer) ensureCombatStatusFields(persistentOfficer);
    initializeChapter(world);
    initializeTactics(world);
    // 开局部署：工人数量读关卡 start.workers；开局兵种读关卡 startUnits 或本族 defaults.openingUnits。
    for (let i = 0; i < level.start.workers; i++) spawnUnit(world, 'worker', 'worker');
    const opening = Array.isArray(level.startUnits) && level.startUnits.length ? level.startUnits : openingUnitsOf(factionId);
    opening.forEach(kind => spawnUnit(world, kind, kind === 'worker' ? 'worker' : 'guard'));
    seedBoneEconomy(world);
    // 常驻守军人数从关卡配置读（enemy.outpostGuard / enemy.nestGuard），不再是固定前哨 2 名、主寨一个不派。
    spawnGarrison(world, world.structures.find(item => item.kind === 'outpost'), level.enemy.outpostGuard, ENEMY_BASE.defaultOutpostGuard);
    spawnGarrison(world, world.structures.find(item => item.kind === 'nest'), level.enemy.nestGuard, ENEMY_BASE.defaultNestGuard);
    // 中立野怪营地：按关卡族群配置落在 wild_spawn 出生点，守在原位、不拆建筑、不追己方部队。
    if (level.objective.type !== 'trial') spawnNeutralCamps(world, level);
    setupCampaignEscort(world, level);
    initializeEvacuate(world, level);
    spawnTrialEncounter(world, level);
    spawnRaidEncounter(world, level);
    reconcileTrialForces(world);
    initializeFieldTraps(world, level);
    if (world.roster.camp) {
        for (let i = 0; i < 2; i++) {
            const spot = walkableSpot(world, world.roster.camp.x - 90 + i * 120, world.roster.camp.y + 95);
            const guard = spawnEnemy(world, spot.x, spot.y, 'grunt');
            if (guard) guard.campGuard = true;
        }
    }
    refreshFog(world, true);
    updateObjective(world);
    updateScout(world);
    updateRuins(world);
    updateLumber(world, 0);
    updatePass(world, 0);
    updateRockObstacleInfo(world);
    updateEnemyIntel(world);
    world.subbaseInfo = subBaseInfo(world);
    world.pointBuildInfo = pointBuildInfo(world);
    applyFactionStructureScaling(world);
    return world;
}

function factionUnits(world) {
    const id = world.faction ? world.faction.id : DEFAULT_FACTION_ID;
    return unitsOf(id);
}

export function spawnUnit(world, kind, role, spawnAt) {
    if (world.allies.filter(unit => unit.alive).length >= MAX_ALLIES) return null;
    const roles = countRoles(world);
    const queued = world.training.filter(item => (item.kind === 'worker') === (kind === 'worker')).length;
    if (kind === 'worker' ? roles.worker + queued >= world.workerCap : roles.total + queued >= world.cap) return null;
    const type = factionUnits(world)[kind];
    // 配置缺兵种时明确失败（调用方回滚/报错），不再因 type.hp 抛异常；validateRegistry 会在启动/自检报出缺项。
    if (!type) return null;
    const keep = world.structures.find(item => item.kind === 'keep');
    // 出生点默认放在王城碰撞体外侧；分点本地招兵给分点旁的真实可站落点。
    const at = spawnAt && Number.isFinite(spawnAt.x) && Number.isFinite(spawnAt.y) ? spawnAt : null;
    const baseX = at ? at.x : (keep ? keep.x + 250 : 760);
    const baseY = at ? at.y : (keep ? keep.y + 150 : 1780);
    const angle = (world.serial % 8) / 8 * Math.PI * 2;
    const unit = {
        id: 'unit:' + (++world.serial),
        kind, role,
        x: baseX + Math.cos(angle) * 55,
        y: baseY + Math.sin(angle) * 40,
        hp: type.hp * (1 + (world.bonus.unitHealthMul || 0) + Math.min(0.15, Math.floor(((world.metaSnapshot || {}).unitMastery || {})[kind] / 20 || 0) * .03)),
        maxHp: type.hp * (1 + (world.bonus.unitHealthMul || 0) + Math.min(0.15, Math.floor(((world.metaSnapshot || {}).unitMastery || {})[kind] / 20 || 0) * .03)),
        attack: type.attack * (1 + (world.bonus.unitAttackMul || 0) + Math.min(0.15, Math.floor(((world.metaSnapshot || {}).unitMastery || {})[kind] / 20 || 0) * .03)),
        speed: type.speed * mountedSpeedMulOf(world, { mounted: type.mounted === true }),
        // 兵种专属射程加成走配置键（人族弓手 rangeBonusKey: 'archerRangeMul'，仍由旧箭袋圣物提供加成）。
        range: type.rangeBonusKey ? type.range * (1 + (world.bonus[type.rangeBonusKey] || 0)) : type.range,
        interval: type.interval,
        radius: type.radius,
        cooldown: world.bonus.starRelic && kind !== 'worker' ? .1 : 0.4 + Math.random() * 0.6,
        alive: true, hurtTime: 0,
        facing: { x: 1, y: 0 },
        state: 'idle',
        targetId: null,
        carry: 0,
        carryKind: '',
        gatherTime: 0,
        treeId: null,
        homeX: baseX, homeY: baseY,
        // R5-5 两栖：兵种表里带 swim 的才能进深水，其余一律只能走浅滩或木桥。
        swim: type.swim === true,
        // 飞行兵带 flying（只有远程兵、英雄与箭塔火力打得到）；医疗兵带 heal 负责给同伴回血。
        flying: type.flying === true, heal: type.heal || null, healTimer: 0,
        // 敌方技能/地面区通用状态字段：ramp/DoT 与治疗减免对友军、带队官一视同仁（工人不会被打上这些状态）。
        slowTimer: 0, slowMul: 1, dotTimer: 0, dotRate: 0, healReduce: 1,
        // 共享攻防类型与兵种标签（角色→队形/行为，配置可覆写）；保留 pierce/antiAir 兼容字段。
        unitRole: type.role || 'frontline',
        attackType: type.attackType || 'normal', armorType: type.armorType || 'light',
        formation: formationOf({ role: type.role, formation: type.formation }),
        behavior: behaviorOf({ role: type.role, behavior: type.behavior }),
        pierce: type.pierce || 1, antiAir: type.antiAir,
        // 表现/地形口径随兵种配置：命中特效、高地射程加成、投射物外形（没有则走通用兜底）。
        hitFx: type.hitFx || 'unit-hit', highGroundRangeMul: Number(type.highGroundRangeMul) || 0, projectile: type.projectile || '',
        // V1.1 兵种专属能力：反骑、祝福/驱散、攻城溅射与骑乘标记；旧兵种字段为空，不改变既有行为。
        mounted: type.mounted === true, antiMounted: type.antiMounted || null,
        support: type.support || null, supportTimer: 0, splash: type.splash || null,
        blessAttackMul: 0, blessTimer: 0,
        visionBonus: Number(type.visionBonus) || 0, detectStealth: type.detectStealth === true,
        preferStructures: type.preferStructures === true,
        siegeCrew: type.siegeCrew === true,
        repair: type.repair ? Object.assign({}, type.repair) : null,
        blaze: type.blaze ? Object.assign({}, type.blaze) : null,
        blazeCooldown: 0,
        curse: type.curse ? Object.assign({}, type.curse) : null,
        mineLayer: type.mineLayer && typeof type.mineLayer === 'object' ? Object.assign({}, type.mineLayer) : null,
        trapDisarm: type.trapDisarm && typeof type.trapDisarm === 'object' ? Object.assign({}, type.trapDisarm) : null,
        totemLayer: type.totemLayer && typeof type.totemLayer === 'object' ? Object.assign({}, type.totemLayer) : null,
        plague: type.plague && typeof type.plague === 'object' ? Object.assign({}, type.plague) : null,
        corpseHarvest: type.corpseHarvest && typeof type.corpseHarvest === 'object' ? Object.assign({}, type.corpseHarvest) : null,
        bloodrage: type.bloodrage ? Object.assign({}, type.bloodrage) : null,
        layTimer: 0, layCooldown: 0, disarmTarget: null, disarmRemaining: 0,
        totemLayTimer: 0, totemLayCooldown: 0,
    };
    applyWoodlandUnitFields(unit, type);
    if (kind === 'worker') initializeWorker(world, unit);
    else unit.state = role === 'guard' || Boolean(pointGuardPostByRole(role)) ? 'guard' : 'march';
    world.allies.push(unit);
    return unit;
}

function spawnTrialEncounter(world, level) {
    if (!world.trial) return;
    const ruins = world.ruins;
    const keep = world.structures.find(item => item.kind === 'keep');
    const baseX = ruins ? ruins.x : (keep ? keep.x + 400 : world.hero.x + 300);
    const baseY = ruins ? ruins.y : (keep ? keep.y : world.hero.y);
    const bossSpot = walkableSpot(world, baseX + 80, baseY - 40);
    const boss = spawnEnemy(world, bossSpot.x, bossSpot.y, 'commander', 0, 'keep');
    if (!boss) return;
    boss.id = 'trial-boss';
    boss.trialBoss = true;
    boss.kindName = world.trial.bossLabel;
    boss.mission = 'assault';
    const hpMul = level.enemy && Number(level.enemy.hpMul) ? Number(level.enemy.hpMul) : 1;
    const atkMul = level.enemy && Number(level.enemy.attackMul) ? Number(level.enemy.attackMul) : 1;
    boss.health = Math.round(boss.maxHealth * hpMul * 1.15);
    boss.maxHealth = boss.health;
    boss.attackDamage = Math.round(boss.attackDamage * atkMul);
    world.trial.bossId = boss.id;
    for (let i = 0; i < world.trial.guardCount; i++) {
        const angle = (i / Math.max(1, world.trial.guardCount)) * Math.PI * 2;
        const spot = walkableSpot(world, bossSpot.x + Math.cos(angle) * 90, bossSpot.y + Math.sin(angle) * 50);
        const grunt = spawnEnemy(world, spot.x, spot.y, 'grunt', 0, '');
        if (grunt) { grunt.trialGuard = true; grunt.mission = 'assault'; }
    }
    world.feedback = '试炼开始：击败「' + world.trial.bossLabel + '」。仅现有编制，不可招兵扩编。';
    logEvent(world, 'trial', world.feedback);
}

function spawnRaidEncounter(world, level) {
    if (!world.raid) return;
    const ruins = world.ruins;
    const keep = world.structures.find(item => item.kind === 'keep');
    const baseX = ruins ? ruins.x : (keep ? keep.x + 420 : world.hero.x + 300);
    const baseY = ruins ? ruins.y : (keep ? keep.y : world.hero.y);
    const bossSpot = walkableSpot(world, baseX + 60, baseY - 20);
    const boss = spawnEnemy(world, bossSpot.x, bossSpot.y, 'commander', 0, 'keep');
    if (!boss) return;
    boss.id = 'raid-boss';
    boss.raidBoss = true;
    boss.kindName = world.raid.bossLabel;
    boss.mission = 'assault';
    const hpMul = level.enemy && Number(level.enemy.hpMul) ? Number(level.enemy.hpMul) : 1;
    const atkMul = level.enemy && Number(level.enemy.attackMul) ? Number(level.enemy.attackMul) : 1;
    boss.health = Math.round(boss.maxHealth * hpMul * raidBossHpMul(level));
    boss.maxHealth = boss.health;
    boss.attackDamage = Math.round(boss.attackDamage * atkMul * 1.1);
    world.raid.bossId = boss.id;
    for (let i = 0; i < world.raid.guardCount; i++) {
        const angle = (i / Math.max(1, world.raid.guardCount)) * Math.PI * 2;
        const spot = walkableSpot(world, bossSpot.x + Math.cos(angle) * 85, bossSpot.y + Math.sin(angle) * 45);
        const grunt = spawnEnemy(world, spot.x, spot.y, 'grunt', 0, '');
        if (grunt) { grunt.raidGuard = true; grunt.mission = 'assault'; }
    }
    world.feedback = '首领战：击败「' + world.raid.bossLabel + '」，不必拆除敌寨。';
    logEvent(world, 'raid', world.feedback);
}

function spawnAmbushReinforcements(world) {
    const nest = world.structures.find(item => item.kind === 'nest' && item.alive);
    if (!nest) return;
    for (let i = 0; i < 4; i++) {
        const angle = i / 4 * Math.PI * 2;
        const spot = walkableSpot(world, nest.x + Math.cos(angle) * 200, nest.y + Math.sin(angle) * 120);
        spawnEnemy(world, spot.x, spot.y, i % 2 === 0 ? 'grunt' : 'archer', 0, 'keep');
    }
    world.feedback = '警报拉满：敌军大军出寨增援！尽快拆掉前哨。';
    logEvent(world, 'alarm', world.feedback);
}

/** 建筑常驻守军：人数来自关卡配置，落点必须是真实可站的空地，沿建筑南侧排开。 */
function spawnGarrison(world, structure, count, fallback) {
    if (!structure || !structure.alive) return;
    const raw = count === undefined || count === null ? fallback : count;
    const total = Math.max(0, Math.min(8, Math.floor(Number(raw) || 0)));
    for (let i = 0; i < total; i++) {
        const spot = walkableSpot(world, structure.x + (i - (total - 1) / 2) * 92, structure.y + 165);
        spawnEnemy(world, spot.x, spot.y, 'grunt');
    }
}

function makeRoomForWaveSpawn(world) {
    let alive = world.enemies.filter(enemy => enemy.alive).length;
    while (alive >= MAX_ENEMIES && alive < MAX_WAVE_ENEMIES) {
        const victim = world.enemies.find(enemy => enemy.alive && !enemy.waveId && !enemy.neutral && enemy.mission === 'guard' && !enemy.campGuard);
        if (!victim) break;
        victim.alive = false;
        alive--;
    }
    return alive < MAX_WAVE_ENEMIES;
}

export function spawnEnemy(world, x, y, kind, waveId = 0, squad = '') {
    const aliveBefore = world.enemies.filter(enemy => enemy.alive).length;
    if (waveId > 0) {
        if (aliveBefore >= MAX_ENEMIES && !makeRoomForWaveSpawn(world)) return null;
    } else if (aliveBefore >= MAX_ENEMIES) return null;
    const stats = world.enemyStats;
    // 敌方也有医疗兵与飞行兵：医疗兵给周围敌兵回血，飞行兵只有我方远程兵、英雄与箭塔火力能打。
    const flyer = kind === 'flyer';
    const medic = kind === 'medic';
    const hp = kind === 'commander' ? stats.hp * ENEMY_BASE.commanderHpMul
        : flyer ? stats.hp * ENEMY_BASE.flyerHpMul
            : medic ? stats.hp * ENEMY_BASE.medicHpMul : stats.hp;
    const enemy = {
        id: 'foe:' + (++world.serial),
        x, y, homeX: x, homeY: y,
        health: hp, maxHealth: hp,
        alive: true, mode: 'march', stunRemaining: 0, hurtTime: 0,
        radius: kind === 'commander' ? ENEMY_BASE.commanderRadius : flyer ? ENEMY_BASE.flyerRadius : medic ? ENEMY_BASE.medicRadius : ENEMY_BASE.gruntRadius,
        flying: flyer, heal: medic ? ENEMY_BASE.medicHeal : null, healTimer: 0,
        kindName: flyer ? '飞行兵' : medic ? '医疗兵' : kind === 'commander' ? '敌将' : '敌兵',
        facing: { x: -1, y: 0 },
        attack: null, attackCooldown: 0.6,
        returnTrail: [{ x, y }],
        external: true,
        kind, waveId, squad,
        mission: waveId ? 'assault' : 'guard',
        demolitionTarget: '', demolitionMissionTarget: '',
        demolishBridge: Boolean(waveId && world.terrain.bridge && world.level.terrain.bridge.enemyDemolition),
        // R5-1 商路关隘：占下来后，之后出动的敌军行军速度打折。
        speed: (kind === 'commander' ? stats.speed * ENEMY_BASE.commanderSpeedMul : flyer ? stats.speed * ENEMY_BASE.flyerSpeedMul : medic ? stats.speed * ENEMY_BASE.medicSpeedMul : stats.speed) * passSpeedMul(world),
        attackDamage: stats.attack * (kind === 'commander' ? ENEMY_BASE.commanderAttackMul : flyer ? ENEMY_BASE.flyerAttackMul : medic ? ENEMY_BASE.medicAttackMul : 1),
        attackRange: flyer ? ENEMY_BASE.flyerRange : medic ? ENEMY_BASE.medicRange : stats.range,
        attackInterval: stats.interval,
        // 状态倍率必须显式初始化为 1：缺省 undefined 会让 速度×undefined=NaN，
        // 移动预算与坐标变成 NaN，单位在场上「凭空消失」。
        slowTimer: 0, slowMul: 1,
        shield: 0,
        dotTimer: 0, dotRate: 0, healReduce: 1,
        attackBuffTimer: 0, attackBuffMul: 1,
        speedBuffTimer: 0, speedBuffMul: 1,
        resistMul: 1, armorArmed: false,
        // 意图锁记忆目标与脱离倒计时；锁定后短时间内不立即脱战回巢。
        lockTarget: null, lockTimer: 0,
        // 共享攻防类型标签：飞行兵空中护甲、医疗兵魔法、重装单位重甲。
        attackType: medic ? 'magic' : flyer ? 'pierce' : 'normal',
        armorType: flyer ? 'air' : (kind === 'brute' ? 'heavy' : 'light'),
        unitRole: flyer ? 'air' : medic ? 'support' : 'frontline',
        formation: formationOf({ role: flyer ? 'air' : medic ? 'support' : 'frontline' }),
        behavior: behaviorOf({ role: flyer ? 'air' : medic ? 'support' : 'frontline' }),
    };
    world.enemies.push(enemy);
    return enemy;
}

function findStructure(world, kind) {
    return world.structures.find(item => item.kind === kind);
}

/** 中立怪物（野怪）：复用敌军实体与 AI 循环，接敌英雄与贴身士兵，不拆建筑、不扰工人。 */
function spawnNeutralMonster(world, def, x, y, campHome, camp) {
    if (world.enemies.filter(enemy => enemy.alive).length >= MAX_ENEMIES) return null;
    const stats = world.enemyStats;
    const hpMul = stats.hp / ENEMY_BASE.hp;
    const dmgMul = stats.attack / ENEMY_BASE.attack;
    const hp = Math.round(def.hp * hpMul * (def.boss ? 1.2 : def.elite ? 1.1 : 1));
    const enemy = {
        id: 'foe:' + (++world.serial),
        x, y, homeX: campHome.x, homeY: campHome.y,
        health: hp, maxHealth: hp,
        alive: true, mode: 'guard', stunRemaining: 0, hurtTime: 0,
        radius: def.radius,
        flying: def.flying, heal: def.healer || null, healTimer: 0,
        kindName: def.name,
        factionName: neutralFactionById(def.faction).name,
        neutral: true,
        neutralKey: def.id,
        faction: def.faction,
        heavy: Boolean(def.heavy), boss: Boolean(def.boss), elite: Boolean(def.elite), leader: Boolean(def.leader),
        drops: def.drops || {},
        attackFx: def.attackFx, hitFx: def.hitFx,
        facing: { x: -1, y: 0 },
        attack: null, attackCooldown: 0.6,
        returnTrail: [{ x, y }],
        external: true,
        kind: def.id, waveId: 0, squad: '',
        mission: 'guard',
        speed: def.speed,
        attackDamage: Math.round(def.attack * dmgMul * 10) / 10,
        attackRange: def.ranged ? def.range : 40,
        attackInterval: def.interval,
        ranged: Boolean(def.ranged),
        // 首领/精英召唤：周期召唤、场上数量上限。
        summon: def.summon || null,
        summonTimer: 0, minionCount: 0,
        // 技能（增益/护盾/迟缓/诅咒/护甲/击退）。
        skill: def.skill || null,
        skillTimer: 0,
        // 状态效果：迟缓、护盾、持续伤害、增益、减伤。
        slowTimer: 0, slowMul: 1,
        shield: 0,
        dotTimer: 0, dotRate: 0, healReduce: 1,
        attackBuffTimer: 0, attackBuffMul: 1,
        speedBuffTimer: 0, speedBuffMul: 1,
        resistMul: 1, armorArmed: false,
        // 意图锁记忆目标与脱离倒计时；锁定后短时间内不立即脱战回巢。
        lockTarget: null, lockTimer: 0,
        // 魔兽式脱战：已被带出巢穴、正在回巢途中，期间不折返追击。
        returning: false,
        camp: camp || null,
    };
    world.enemies.push(enemy);
    // 首领召唤物：开局按数量在巢边补小怪。
    if (def.minion) {
        const minDef = neutralMonsterById(def.minion.id);
        if (minDef) {
            for (let i = 0; i < def.minion.count; i++) {
                const a = Math.random() * Math.PI * 2;
                const spot = walkableSpot(world, x + Math.cos(a) * 44, y + Math.sin(a) * 44);
                const minion = spawnNeutralMonster(world, minDef, spot.x, spot.y, campHome, camp);
                if (minion) { minion.minionOf = enemy.id; enemy.minionCount++; }
            }
        }
    }
    return enemy;
}

// 营地与主城的最小间距：野怪营地不贴在王城门口。
// 锚点从野生出生点 + 中立地标里挑，按地形标签就近，并与既有营地分散落位。
const CAMP_KEEP_MIN_GAP = 480;
function pickCampAnchor(allNodes, wild, camp, ci, levelId, keep, chosen) {
    // 候选锚点：野生出生点 + 中立地标（废墟/林场/关隘/矿点/集市/佣兵营/泉眼）；
    // 主城与敌方据点不作为野怪营地。
    const neutralLandmarks = allNodes.filter(node => {
        const tags = (node.gameplay && node.gameplay.tags) || [];
        return tags.includes('landmark') && tags.includes('neutral') && sceneNodeActive(node, levelId);
    }).map(node => ({ x: node.transform.x, y: node.transform.y }));
    const all = wild.concat(neutralLandmarks);
    const far = all.filter(c => !keep || Math.hypot(c.x - keep.x, c.y - keep.y) >= CAMP_KEEP_MIN_GAP);
    const candidates = far.length ? far : all;
    const tag = camp.terrainTag;
    const tagged = tag ? allNodes.filter(node => {
        const tags = (node.gameplay && node.gameplay.tags) || [];
        return tags.includes(tag) && sceneNodeActive(node, levelId);
    }) : [];
    let pool = candidates;
    if (tagged.length) {
        const near = candidates.filter(c => tagged.some(n => Math.hypot(n.transform.x - c.x, n.transform.y - c.y) < 320));
        if (near.length) pool = near;
    }
    // 多个营地分散落位：跳过已用过的锚点，并在剩余候选里挑离既有营地最远的一个。
    const used = chosen || [];
    const fresh = pool.filter(c => !used.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 80));
    const spread = fresh.length ? fresh : pool;
    let target = spread[0], bestScore = -Infinity;
    for (const c of spread) {
        let minPrev = Infinity;
        for (const p of used) minPrev = Math.min(minPrev, Math.hypot(p.x - c.x, p.y - c.y));
        const score = used.length ? minPrev : Math.hypot(c.x, c.y);
        if (score > bestScore) { bestScore = score; target = c; }
    }
    return target || { x: 1060, y: 1780 };
}

// 中立怪范围技能地面区：毒池/黏沼/践踏扇形/落雷，挂在 world.effects 上由 painter 画圈。
export function spawnNeutralZone(world, enemy, target, sk, effAttack) {
    if (!world.effects) world.effects = [];
    const type = sk.type;
    const zone = {
        id: 'zone:' + (++world.serial),
        kind: 'neutral-zone',
        x: type === 'knockback' ? enemy.x : target.x,
        y: type === 'knockback' ? enemy.y : target.y,
        zone: type,
        radius: sk.radius || (type === 'knockback' ? 70 : 40),
        duration: sk.duration || 1,
        life: sk.duration || 1,
        damage: sk.rate || effAttack,
        slowMul: 1 - (sk.amount || 0.4),
        knockback: sk.distance || 0,
        arc: sk.arc || Math.PI * 2,
        sourceX: enemy.x, sourceY: enemy.y,
        sourceFaction: enemy.faction || '',
        facingX: enemy.facing ? enemy.facing.x : 1,
        facingY: enemy.facing ? enemy.facing.y : 0,
        // 每个目标只吃一次击退/一次落雷；旧的全局 applied 会让第一个目标吃掉整片区域的效果。
        appliedTo: new Set(),
    };
    world.effects.push(zone);
    return zone;
}

// 把目标从某点沿反方向推出去，踩不可通行格就停住（英雄与友军/带队官共用；工人不进 zoneTargets）。
function pushTargetFrom(world, target, fromX, fromY, distance) {
    let dx = target.x - fromX, dy = target.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    let remain = distance;
    const stepPx = 6;
    const isHero = target === world.hero;
    while (remain > 0) {
        const nx = target.x + dx * stepPx, ny = target.y + dy * stepPx;
        if (!campaignCanWalk(world, nx, ny, isHero ? undefined : target)) break;
        target.x = nx; target.y = ny;
        remain -= stepPx;
    }
}

// 地面区持续结算：对范围内所有可命中的己方战斗目标生效（英雄/非工人友军/带队官；工人与建筑不受影响）。
// 毒池的持续伤害由 tickCombatStatusEffects 统一 tick；这里只挂减速/击退/落雷伤害。
export function tickNeutralZones(world, step) {
    if (!world.effects) return;
    for (let i = world.effects.length - 1; i >= 0; i--) {
        const z = world.effects[i];
        if (z.kind !== 'neutral-zone') continue;
        z.life = Math.max(0, z.life - step);
        if (z.life <= 0) { world.effects.splice(i, 1); continue; }
        if (!z.appliedTo) z.appliedTo = new Set();
        for (const target of zoneTargets(world)) {
            const isHero = target === world.hero;
            const alive = isHero ? (!target.down && target.health > 0) : (target.alive !== false && !target.down && target.hp > 0);
            if (!alive) continue;
            if (Math.hypot(target.x - z.x, target.y - z.y) > z.radius) continue;
            if (z.zone === 'slow') {
                if (isHero) {
                    target.slowTimer = z.life;
                    target.slowMul = Math.min(Number(target.slowMul) || 1, z.slowMul);
                } else {
                    ensureCombatStatusFields(target);
                    target.slowTimer = z.life;
                    target.slowMul = Math.min(Number(target.slowMul) || 1, z.slowMul);
                }
            } else if (z.zone === 'knockback' || z.zone === 'aoe') {
                if (z.appliedTo.has(target)) continue;
                z.appliedTo.add(target);
                if (z.knockback > 0) pushTargetFrom(world, target, z.sourceX, z.sourceY, z.knockback);
                if (z.zone === 'aoe') damageCombatTarget(world, target, z.damage);
            }
        }
    }
}

// 同族支援：buff 攻击/移速/护盾作用于半径内同族成员。
function applyFactionBuffs(world, caster, skill) {
    const mul = 1 + (skill.amount || 0);
    const resist = skill.resistMul || 1;
    for (const other of world.enemies) {
        if (!other.alive || other.faction !== caster.faction) continue;
        if (dist(caster, other) > (skill.radius || 160)) continue;
        if (skill.type === 'buffAttack') { other.attackBuffMul = mul; other.attackBuffTimer = skill.duration; }
        if (skill.type === 'buffSpeed') { other.speedBuffMul = mul; other.speedBuffTimer = skill.duration; other.resistMul = Math.min(other.resistMul, resist); }
        if (skill.type === 'shield') other.shield = Math.min(60, other.shield + skill.amount);
    }
}

// 中立营地周期刷新与首领/精英召唤、技能增益、状态衰减。
function updateNeutralCamps(world, step) {
    if (!world.neutralCamps) return;
    const hero = world.hero;
    // 先统计每个营地存活数量。
    for (const camp of world.neutralCamps) camp.alive = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !enemy.neutral) continue;
        if (enemy.camp) enemy.camp.alive++;
    }
    for (const enemy of world.enemies) {
        if (!enemy.alive || !enemy.neutral) continue;
        // 状态衰减：到期恢复基础倍率。
        enemy.slowTimer = Math.max(0, enemy.slowTimer - step);
        if (enemy.slowTimer <= 0) enemy.slowMul = 1;
        enemy.attackBuffTimer = Math.max(0, enemy.attackBuffTimer - step);
        if (enemy.attackBuffTimer <= 0) enemy.attackBuffMul = 1;
        enemy.speedBuffTimer = Math.max(0, enemy.speedBuffTimer - step);
        if (enemy.speedBuffTimer <= 0) enemy.speedBuffMul = 1;
        if (enemy.shield > 0) enemy.shield = Math.max(0, enemy.shield - step * 6);
        enemy.dotTimer = Math.max(0, enemy.dotTimer - step);
        if (enemy.dotTimer <= 0) { enemy.dotRate = 0; enemy.healReduce = 1; }
        // 护甲被动：半血进入岩铠。
        const sk = enemy.skill;
        if (sk && sk.type === 'armor' && !enemy.armorArmed && enemy.health <= enemy.maxHealth * (sk.triggerHp || 0.5)) {
            enemy.armorArmed = true; enemy.resistMul = sk.resistMul;
        }
        if (sk && sk.type === 'rangedResist') enemy.resistMul = sk.resistMul;
        // 周期召唤：场上召唤物低于上限就补。
        if (enemy.summon) {
            enemy.summonTimer = Math.max(0, enemy.summonTimer - step);
            const onField = world.enemies.filter(m => m.alive && m.neutral && m.minionOf === enemy.id).length;
            if (enemy.summonTimer <= 0 && onField < enemy.summon.maxOnField) {
                const minDef = neutralMonsterById(enemy.summon.id);
                if (minDef) {
                    for (let i = 0; i < enemy.summon.count; i++) {
                        if (world.enemies.filter(m => m.alive && m.neutral && m.minionOf === enemy.id).length >= enemy.summon.maxOnField) break;
                        const a = Math.random() * Math.PI * 2;
                        const spot = walkableSpot(world, enemy.x + Math.cos(a) * 44, enemy.y + Math.sin(a) * 44);
                        const minion = spawnNeutralMonster(world, minDef, spot.x, spot.y, { x: enemy.homeX, y: enemy.homeY }, enemy.camp);
                        if (minion) { minion.minionOf = enemy.id; enemy.minionCount++; }
                    }
                    enemy.summonTimer = enemy.summon.interval;
                }
            }
        }
        // 同族增益/护盾技能。
        if (sk && ['buffAttack', 'buffSpeed', 'shield'].includes(sk.type)) {
            enemy.skillTimer = Math.max(0, enemy.skillTimer - step);
            if (enemy.skillTimer <= 0) { applyFactionBuffs(world, enemy, sk); enemy.skillTimer = sk.interval || 12; }
        }
    }
    // 营地补员：被清空后按间隔补一波，最多补 maxTimes 次。
    for (const camp of world.neutralCamps) {
        if (camp.alive > 0) { camp.respawnAt = 0; continue; }
        if (!camp.respawn || camp.respawnLeft <= 0) continue;
        camp.respawnAt -= step;
        if (camp.respawnAt > 0) continue;
        for (let i = 0; i < camp.count; i++) {
            const def = neutralMonsterById(camp.types[i % camp.types.length]);
            if (!def) continue;
            const a = Math.random() * Math.PI * 2;
            const r = 30 + Math.random() * 54;
            const spot = walkableSpot(world, camp.anchor.x + Math.cos(a) * r, camp.anchor.y + Math.sin(a) * r);
            spawnNeutralMonster(world, def, spot.x, spot.y, camp.anchor, camp);
        }
        camp.respawnLeft--; camp.respawnAt = camp.respawn.interval;
        logEvent(world, 'intel', '野怪营地重新补员了一批');
    }
    // 范围技能地面区：减速/击退/落雷逐帧结算（对英雄/友军/带队官一视同仁）。
    tickNeutralZones(world, step);
    tickAllyBlazeZones(world, step, {
        damageEnemy: (enemy, amount) => {
            world.hooks.damageEnemy(enemy, amount * combatMultiplier({ attackType: 'magic' }, enemy), 'splash-hit');
            if (enemy.alive === false) world.stats.kills++;
        },
    });
}

/** 按关卡配置在野怪出生点落中立营地；锚点按地形标签就近落到地标旁。 */
function spawnNeutralCamps(world, level) {
    const campDefs = campsForLevel(level.id);
    if (!campDefs.length) return;
    const sourceNodes = (world.map.document && world.map.document.nodes) || world.map.nodes || [];
    const allNodes = sourceNodes.filter(n => n.transform && Number.isFinite(n.transform.x));
    const wild = allNodes.filter(node => {
        const tags = (node.gameplay && node.gameplay.tags) || [];
        return tags.includes('wild_spawn') && sceneNodeActive(node, level.id);
    }).map(node => ({ x: node.transform.x, y: node.transform.y }));
    const keep = world.structures.find(s => s.kind === 'keep') || null;
    world.neutralCamps = [];
    const chosen = [];
    campDefs.forEach((camp, ci) => {
        const anchor = pickCampAnchor(allNodes, wild, camp, ci, level.id, keep, chosen);
        chosen.push(anchor);
        const entry = {
            anchor: { x: anchor.x, y: anchor.y },
            types: camp.types, count: camp.count, faction: camp.faction,
            respawn: camp.respawn || null,
            respawnLeft: (camp.respawn && camp.respawn.maxTimes) || 0,
            respawnAt: 0, alive: 0,
        };
        world.neutralCamps.push(entry);
        for (let i = 0; i < camp.count; i++) {
            const def = neutralMonsterById(camp.types[i % camp.types.length]);
            if (!def) continue;
            const a = Math.random() * Math.PI * 2;
            const r = 30 + Math.random() * 54;
            const spot = walkableSpot(world, anchor.x + Math.cos(a) * r, anchor.y + Math.sin(a) * r);
            spawnNeutralMonster(world, def, spot.x, spot.y, anchor, entry);
        }
    });
}

// R5-3 分点守备：分点真占下来才算数；没占下不发额度，也不排该点守备。
function pointPostOwned(world, kind) {
    const item = findStructure(world, kind);
    return Boolean(item && item.alive && item.team === 'player');
}
// R5-3 分点工事：只有真建成、且分点还在自己手里才生效；返回建成的工事 id，否则空串。
function pointBuildOf(world, kind) {
    const builds = (world.develop && world.develop.pointBuilds) || {};
    const item = builds[kind];
    if (!item || !item.done || !item.choice) return '';
    if (!pointPostOwned(world, kind)) return '';
    return item.choice;
}
// 拒马对敌军行军的减速：真的落在建成拒马的圈里才打折，不在圈里就是 1。
function pointSlowMul(world, x, y) {
    for (const post of POINT_GUARD_RULES.posts) {
        if (pointBuildOf(world, post.kind) !== 'barricade') continue;
        const point = findStructure(world, post.kind);
        if (!point || !point.alive) continue;
        if (Math.hypot(x - point.x, y - point.y) <= POINT_BUILD_RULES.barricadeRadius) return POINT_BUILD_RULES.barricadeSlow;
    }
    return 1;
}
function pointGuardMode(world, kind) {
    const mode = world.pointGuard && world.pointGuard[kind];
    return POINT_GUARD_RULES.modes.some(item => item.id === mode) ? mode : POINT_GUARD_RULES.defaultMode;
}
/** 分点守备额度上限：不超规则上限（兵营建成再 +2），也不挤掉王城守备。 */
export function pointGuardLimit(world, kind) {
    const post = pointGuardPost(kind);
    if (!post || !pointPostOwned(world, kind)) return 0;
    const room = Math.max(0, world.cap - clamp(world.quotas.guard, 0, world.cap));
    const bonus = pointBuildOf(world, kind) === 'barracks' ? POINT_BUILD_RULES.barracksCapBonus : 0;
    // 每个分点基础最多 5 名，兵营建成后 +2；硬上限 maxPerPost=7，且不能挤掉王城守备（room）。
    return Math.min(POINT_GUARD_RULES.maxPerPost || 7, post.max + bonus, room);
}
function pointGuardTarget(world, kind) {
    if (!pointPostOwned(world, kind)) return 0;
    return clamp(Math.round(Number(world.quotas[kind]) || 0), 0, pointGuardLimit(world, kind));
}
/** 所有分点守备额度合计：和主城守备一起占同一份总编制；统一走共享 ordersCore.postGuardTotal（传 pointGuardLimit）。 */
/** 岗位对应的分点规则：不是分点守备就返回 null。 */
function unitPostRule(unit) {
    return pointGuardPostByRole(unit.role);
}
/** 新兵岗位：先补王城守备，再按矿点→关隘→林场补分点守备，剩下才进机动。 */
function newUnitRole(world) {
    const roles = countRoles(world);
    const guardTarget = clamp(world.quotas.guard, 0, world.cap);
    if (roles.guard < guardTarget) return 'guard';
    for (const post of POINT_GUARD_RULES.posts) {
        if (roles[post.role] < pointGuardTarget(world, post.kind)) return post.role;
    }
    return 'mobile';
}

/** 援军出生点必须是真实可站的空地，否则会卡在建筑里永远走不到。 */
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

function teamStructure(world, team, kind) {
    return world.structures.find(item => item.team === team && item.alive && (!kind || item.kind === kind));
}

function onBridge(world, x, y) {
    const bridge = world.terrain.bridge;
    return Boolean(bridge && !bridge.broken && inZone(bridge, x, y));
}

function inWater(world, x, y) {
    return zoneHit(world.terrain.water, x, y) && !onBridge(world, x, y);
}

function inFord(world, x, y) {
    return zoneHit(world.terrain.ford, x, y);
}

// 泥沼：既不是水也不是崖，只是拖慢行军；水里的判定优先于泥沼。
function inMud(world, x, y) {
    const mud = (world.terrain && world.terrain.mud) || [];
    return zoneHit(mud, x, y);
}

function terrainSpeed(world, x, y) {
    if (inWater(world, x, y)) return inFord(world, x, y) ? 0.7 : 0.45;
    // 泥沼拖慢行军，与寻路、面板和移动用同一份倍率。
    if (inMud(world, x, y)) return MUD_RULES.speedMul;
    // R5-5：上斜坡慢两成，与寻路和面板显示同一份倍率。
    if (campaignRampAt(world, x, y)) return CLIFF_RULES.rampSpeed;
    return 1;
}

function highGround(world, x, y) {
    return zoneHit(world.terrain.high, x, y);
}

function damageScale(world, fromX, fromY, toX, toY, source) {
    const fromHigh = highGround(world, fromX, fromY);
    const toHigh = highGround(world, toX, toY);
    if (fromHigh && !toHigh) return 1.2 + (world.bonus.cliffRelic && source && (source === world.hero || source.role) ? 0.1 : 0);
    if (!fromHigh && toHigh) return 0.8;
    return 1;
}

// 路线接收最终目标及其可攻击/作业范围，不再二次把目标改成桥/浅滩中心。
function moveUnit(world, unit, tx, ty, speed, dt, range = 32) {
    const roleMarch = unit.role === 'mobile' ? 1 + (world.bonus.mobileMarch || 0) + (world.bonus.marchRelic ? 0.1 : 0) : 1;
    return moveCampaignUnit(world, unit, tx, ty, speed * (unit.auraMove || 1) * roleMarch, dt, range);
}

// 建筑被摧毁后，原地图地标节点的静态碰撞体一并撤掉：废墟不再挡人挡路，寻路按新路线重算。
function releaseStructureCollider(world, structure) {
    const map = world && world.map;
    const colliders = map && map.colliders;
    const id = structure && structure.nodeId;
    if (!colliders || !id) return;
    let removed = false;
    for (let i = colliders.length - 1; i >= 0; i--) {
        if (colliders[i] && colliders[i].id === id) { colliders.splice(i, 1); removed = true; }
    }
    if (removed && world.terrain) world.terrain.structureRevision = (world.terrain.structureRevision || 0) + 1;
}

function damageStructure(world, structure, amount, source) {
    if (!structure || !structure.alive || amount <= 0) return;
    // 中立功能建筑（商店/雇佣兵营地/泉水）与既有中立点位一样不吃攻城伤害。
    if (structure.kind === 'market' || structure.kind === 'mercenaryCamp' || structure.kind === 'spring') return;
    structure.hp = Math.max(0, structure.hp - amount);
    structure.hurtTime = 0.25;
    world.hooks.effect('structure-hit', structure, 0.25, amount);
    if (structure.hp > 0) return;
    structure.alive = false;
    releaseStructureCollider(world, structure);
    world.hooks.effect('structure-down', structure, 1, 0);
    if (structure.kind === 'outpost' || structure.kind === 'nest') {
        const label = structure.kind === 'nest' ? '敌方主寨' : '敌军前哨';
        world.feedback = label + '已摧毁；仅完成本关目标才结算，机动部队不自动更换进攻目标。';
        logEvent(world, 'structure', label + '被摧毁');
        if (world.command.type === 'attack' && world.command.targetId === structure.kind) {
            world.command = { type: 'defend', targetId: structure.kind, label: '驻守' + label + '废墟', revision: world.command.revision + 1 };
        }
    } else if (structure.kind === 'keep') {
        world.feedback = '王城被攻破，这一局守不住了。';
        logEvent(world, 'structure', '王城生命归零');
        finish(world, 'defeat');
    } else if (structure.kind === 'tower') {
        world.feedback = '箭塔被拆掉了，守备压力变大；可在聚落里点「重修」。';
        logEvent(world, 'structure', '箭塔被拆');
        structure.rubble = true;
    } else if (structure.settlement || settlementKindsFor(world).indexOf(structure.kind) !== -1 || structure.kind === 'farm') {
        structure.rubble = true;
        const label = structure.name || (settlementSpecOf(world, structure.kind) || {}).name || '聚落建筑';
        world.feedback = label + '被拆毁，原地留下废墟；可在发展里点「重修」。';
        logEvent(world, 'structure', label + '被拆毁');
    }
}

// 被拆毁的聚落建筑重修：按原科技成本的一半即时落成，恢复原址满耐久。
export function rebuildSettlement(world, structureId) {
    if (!world || world.mode !== 'campaign' || world.outcome) return '不在进行中的战役里。';
    const structure = (world.structures || []).find(item => item.id === structureId);
    if (!structure || structure.alive) return '这座建筑不需要重修。';
    const buildings = settlementBuildingsFor(world);
    const techId = Object.keys(buildings).find(id => buildings[id].kind === structure.kind);
    const spec = techId ? buildings[techId] : null;
    const node = techId ? techNodeFor(world, techId) : null;
    const baseCost = (node && node.cost) || (structure.kind === 'tower' ? KEEP_TOWER_RULES.cost : null) || { gold: 20, wood: 40 };
    const cost = {};
    RESOURCE_KINDS.forEach(kind => { if (baseCost[kind]) cost[kind] = Math.max(1, Math.round(baseCost[kind] * REBUILD_RULES.costRatio)); });
    if (!playerAffordable(world, cost)) return '重修' + (structure.name || (spec && spec.name) || '建筑') + '还' + playerShortageText(world, cost) + '。';
    payPlayerResources(world, cost);
    structure.alive = true;
    structure.rubble = false;
    structure.hp = structure.maxHp;
    structure.hurtTime = 0;
    world.stats.built++;
    world.feedback = (structure.name || (spec && spec.name) || '建筑') + '已重修落成（' + costParts(cost) + '）。';
    logEvent(world, 'develop', (structure.name || (spec && spec.name) || '建筑') + '重修落成');
    return '';
}

function finish(world, result) {
    if (world.outcome) return;
    world.outcome = result;
    world.outcomeAge = 0;
    world.complete = result === 'victory';
    logEvent(world, 'end', result === 'victory' ? '完成本关目标' : '本局结束');
    const keep = findStructure(world, 'keep');
    world.report = {
        result,
        seconds: Math.round(world.elapsed),
        kills: world.combat.kills,
        trained: world.stats.trained,
        lost: world.stats.lost,
        orders: world.stats.orders,
        quotaChanges: world.stats.quotaChanges,
        commandChanges: world.stats.commandChanges,
        blocked: world.stats.blocked,
        keepRate: keep ? Math.round((keep.hp / keep.maxHp) * 100) : 0,
    };
}

// 末波敌将关：由关卡配置 enemy.commanders > 0 决定（人族第 9 关），不再写死 levelId === 9。
function levelNeedsCommander(world) {
    return Boolean(world && world.level && world.level.enemy && Number(world.level.enemy.commanders) > 0);
}
function updateObjective(world) {
    // 目标定义仍归战役 updateCampaignObjective；评估 → 落结果 → finish 的控制流统一走共享 resolveBattleOutcome。
    resolveBattleOutcome(world, {
        evaluate: w => (updateCampaignObjective(w) && (!levelNeedsCommander(w) || (w.chapter && w.chapter.commanderDefeated))) ? 'victory' : '',
        finish: (w, result) => {
            w.feedback = campaignVictoryCause(w);
            finish(w, result);
        },
    });
}

// 守备/守军贴身自卫半径：走到身边的野怪先打，不超出岗位 leash 去主动追击。
const SELF_DEFENSE_RADIUS = 130;
function enemyNear(world, x, y, radius, requireSight = false, attacker = undefined, excludeId = '') {
    let best = null, bestD = radius;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !campaignEnemyVisible(world, enemy)) continue;
        if (excludeId && enemy.id === excludeId) continue;
        // 传了出手方就按飞行规则过滤：近战兵打不到飞行兵不会白追，箭塔等工事火力可以。
        if (attacker !== undefined && enemy.flying && !canStrikeFlying(attacker, world.hero)) continue;
        const d = Math.hypot(enemy.x - x, enemy.y - y);
        if (d < bestD) { bestD = d; best = enemy; }
    }
    return best ? { enemy: best, distance: bestD } : null;
}

// R5-3 就近支援：矿点附近（支援半径内）有己方单位被敌人贴身时，矿点守备可以去救。
function nearbyAllyThreat(world, x, y, radius, excludeId = '') {
    let best = null, bestD = radius;
    for (const ally of world.allies) {
        if (!ally.alive || ally.hp <= 0) continue;
        const d = Math.hypot(ally.x - x, ally.y - y);
        if (d > bestD) continue;
        const foe = enemyNear(world, ally.x, ally.y, POINT_GUARD_RULES.rescueRange, true, undefined, excludeId);
        if (foe) { bestD = d; best = foe.enemy; }
    }
    return best;
}

function allyNear(world, x, y, radius) {
    let best = null, bestD = radius;
    for (const ally of world.allies) {
        if (!ally.alive || ally.kind === 'worker') continue;
        const d = Math.hypot(ally.x - x, ally.y - y);
        if (d < bestD) { bestD = d; best = ally; }
    }
    return best ? { ally: best, distance: bestD } : null;
}

function updateWorker(world, unit, dt) {
    if (isBoneLegionPlayer(world)) {
        updateBoneWorker(world, unit, dt);
        return;
    }
    updateWorkerEconomy(world, unit, dt);
}

// 重甲目标：破甲手（弩手）的额外倍率只对这些目标生效。
const HEAVY_KINDS = new Set(['brute']);
function isHeavyTarget(target) {
    if (!target) return false;
    return Boolean(target.heavy) || HEAVY_KINDS.has(target.kind);
}

function allyAttack(world, unit, target, dt) {
    // 建筑不走迷雾「敌兵可见」判定：只要 LOS 通就能砸；活单位仍要求可见+通视。
    const targetIsStructure = target && target.hp !== undefined && target.health === undefined;
    if (!targetIsStructure && (!campaignEnemyVisible(world, target) || !campaignLineOfSight(world, unit.x, unit.y, target.x, target.y))) return;
    if (targetIsStructure && !campaignLineOfSight(world, unit.x, unit.y, target.x, target.y)) return;
    if (target.flying && !canStrikeFlying(unit, world.hero)) return;
    unit.cooldown -= dt;
    if (unit.cooldown > EPS) {
        unit.state = 'attack';
        return;
    }
    unit.cooldown = unit.interval * (unit.auraInterval || 1);
    revealWoodlandUnit(world, unit);
    // 弓手放箭、飞行兵投掷：近战兵 shotStyle 返回空串，这里自然什么都不画。
    fireShot(world, unit, target);
    const scale = damageScale(world, unit.x, unit.y, target.x, target.y, unit);
    const baseAttack = unit.attack * (1 + (Number(unit.blessAttackMul) || 0));
    const critMul = unit.auraCrit > 0 && Math.random() < unit.auraCrit ? 1.5 : 1;
    // 对敌兵的攻防克制在共享 damageEnemy 入口统一结算（避免与英雄/技能叠乘）；建筑不走该入口，这里单独取矩阵。
    const typeMul = combatMultiplier(unit, target);
    const mounted = antiMountedOf(unit, target);
    if (target.health !== undefined) {
        world.hooks.damageEnemy(target, baseAttack * critMul * mounted.mul, unit.hitFx || 'unit-hit', unit);
        applyMountedSlow(target, mounted);
        if (target.alive === false) { world.stats.kills++; }
        const strikeDmg = baseAttack * critMul * mounted.mul;
        if (unit.curse) {
            applyWarlockCurse(target, strikeDmg, unit.curse);
            warlockCurseSplash(world, unit, target, strikeDmg);
        }
        if (unit.plague) {
            applyBonePlague(target, strikeDmg, unit.plague);
            bonePlagueSplash(world, unit, target, strikeDmg, unit.plague);
        }
        tryPyromancerBlaze(world, unit, target, strikeDmg, {
            onEffect: (ref, radius) => world.hooks.effect('flame-storm', ref, 0.65, 0, { radius }),
            onDamageEnemy: () => {},
        });
    } else if (target.hp !== undefined) {
        const siegeMul = siegeStructureAttackMul(world, unit) * siegeCrewAttackMul(world, unit);
        damageStructure(world, target, baseAttack * critMul * scale * 1.4 * typeMul * siegeMul, 'unit');
    }
    // 投石车溅射：主目标之外半径内的敌兵与敌建筑另走各自伤害入口，不递归触发溅射。
    splashAround(world, unit, target, baseAttack * scale, {
        hitEnemy: (enemy, amount) => {
            world.hooks.damageEnemy(enemy, amount * combatMultiplier(unit, enemy), unit.hitFx || 'unit-hit', unit);
            if (enemy.alive === false) world.stats.kills++;
        },
        hitStructure: (structure, amount) => {
            const crewMul = unit.siegeCrew ? siegeCrewAttackMul(world, unit) : 1;
            damageStructure(world, structure, amount * combatMultiplier(unit, structure) * crewMul, 'unit');
        },
    });
    unit.state = 'attack';
}

function siegeStructureTarget(world, unit, anchor, leash) {
    if (!prefersSiegeTarget(unit)) return null;
    let best = null, bestGap = Infinity;
    const maxReach = Math.max(leash || 320, 420);
    for (const structure of world.structures || []) {
        if (!isCampaignAttackableEnemyStructure(structure)) continue;
        const toAnchor = anchor ? Math.hypot(structure.x - anchor.x, structure.y - anchor.y) : 0;
        const toUnit = Math.hypot(structure.x - unit.x, structure.y - unit.y);
        if (toAnchor > maxReach && toUnit > maxReach) continue;
        if (toUnit < bestGap) { bestGap = toUnit; best = structure; }
    }
    return best;
}

function pickUnitTarget(world, unit) {
    const command = world.command;
    const post = Boolean(unitPostRule(unit));
    const postKind = post ? unitPostRule(unit).kind : '';
    // 队形/行为标签：默认由兵种 role 派生，兵种配置可覆写（前排挡线 / 机动绕侧 / 远程游走）。
    const behavior = unitFormationBehavior(unit).behavior;
    const trialFollow = world.trial && command.type === 'follow' && !world.ai.defend;
    const anchored = !trialFollow && (unit.role === 'guard' || post || world.ai.defend || command.type !== 'attack' || command.targetId === 'mine');
    if (behavior === 'flank' && command.type === 'regroup' && !world.ai.defend) return null;
    const anchor = anchored ? campaignOrderAnchor(world, unit) : unit;
    // 目标信息卡的绕开标记：只精确排除该目标，不掐断对其他敌人的自卫与交战。
    const avoidId = world.avoidTargetId || '';
    // 目标信息卡的集火标记：玩家显式下达的集火优先于自动贴身自卫，且在锚点范围内才锁。
    if (world.focusTargetId && world.focusTargetId !== avoidId) {
        const focus = world.enemies.find(enemy => enemy.id === world.focusTargetId && enemy.alive
            && campaignEnemyVisible(world, enemy) && (!enemy.flying || canStrikeFlying(unit, world.hero)));
        if (focus && Math.hypot(focus.x - anchor.x, focus.y - anchor.y) <= 420) return focus;
    }
    // 守备贴身自卫：野怪贴到自己身边就先清掉，不被锚点 leash 与锚点扫描半径卡住。
    const selfDef = enemyNear(world, unit.x, unit.y, SELF_DEFENSE_RADIUS, true, unit, avoidId);
    if (selfDef) return selfDef.enemy;
    const anchorLeash = behaviorAnchorLeash(unit, anchor.kind === 'keep' ? 600 : 420);
    if (!anchor || (anchored && dist(unit, anchor) > anchorLeash)) return null;
    // R5-3：分点守备按本点的死守/就近支援换出手范围；就近支援还会去救分点附近被围的己方单位。
    const postMode = postKind ? pointGuardMode(world, postKind) : '';
    const baseRadius = post
        ? (postMode === 'hold' ? POINT_GUARD_RULES.holdLeash : POINT_GUARD_RULES.supportLeash)
        : unit.role === 'guard' ? 340 : 240;
    const radius = behaviorEngageRadius(unit, baseRadius);
    const siegeFirst = prefersSiegeTarget(unit);
    if (siegeFirst) {
        const siegeNow = siegeStructureTarget(world, unit, anchor, radius);
        if (siegeNow) return siegeNow;
    }
    if (!siegeFirst) {
        const found = enemyNear(world, anchor.x, anchor.y, radius, true, unit, avoidId);
        if (found) {
            const station = campaignStation(world, unit);
            if (holdLineKeepsTarget(unit, station, found.enemy, radius)) return found.enemy;
        }
    }
    if (post && postMode === 'support') {
        const rescue = nearbyAllyThreat(world, anchor.x, anchor.y, POINT_GUARD_RULES.supportRadius, avoidId);
        if (rescue) return rescue;
    }
    // 跟随英雄时：英雄已在敌方建筑附近交战（英雄正在出手普攻/连射该建筑），全军跟上拆建筑；
    // 原先只给 flank 游骑开放，盾兵/弓手主力会留在英雄身边罚站。
    if (command.type === 'follow' && !world.ai.defend) {
        const followStructure = heroFollowStructureTarget(world);
        if (followStructure) return followStructure;
        if (!siegeFirst) {
            const nearby = getFollowAttackTarget(world);
            if (nearby) {
                const station = campaignStation(world, unit);
                if (holdLineKeepsTarget(unit, station, nearby, radius)) return nearby;
            }
        }
    }
    // 进攻令直取军令目标建筑：除绕侧/攻城外，挡线与游走兵也能在建筑守军被清掉后转火拆建筑，
    // 否则主力（盾兵/弓手）会在前哨木栅外罚站。锚点范围内由上方 leash 判定兜底。
    if (!world.ai.defend && command.type === 'attack' && command.targetId !== 'mine') {
        const target = findStructure(world, command.targetId);
        if (target && target.alive && target.team === 'enemy') return target;
    }
    const siege = siegeStructureTarget(world, unit, anchor, radius);
    if (siege) return siege;
    return null;
}

// 跟随状态下英雄正在出手攻击的敌方建筑：hero.attack 命中 structure:<id>（普攻）时取出，
// 供全军跟进拆建筑；连射(volley)只打敌兵、不锚定建筑。
function heroFollowStructureTarget(world) {
    const hero = world.hero;
    if (!hero || hero.down || !hero.attack) return null;
    const targetId = hero.attack.targetId || '';
    if (targetId.indexOf('structure:') !== 0) return null;
    const structureId = targetId.slice(10);
    const target = (world.structures || []).find(item => item.id === structureId && isCampaignAttackableEnemyStructure(item));
    if (!target) return null;
    if (!campaignLineOfSight(world, hero.x, hero.y, target.x, target.y)) return null;
    return target;
}

// 已到攻击距离却被树冠/岩墙挡视时，沿原寻路换到可通视的侧面，不原地空等。
function firingPosition(world, unit, target, range) {
    let best = null, score = Infinity;
    const radius = Math.max(28, range - 10);
    for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const point = { x: target.x + Math.cos(angle) * radius, y: target.y + Math.sin(angle) * radius };
        if (!(unit.flying || campaignCanWalk(world, point.x, point.y, unit)) || !campaignLineOfSight(world, point.x, point.y, target.x, target.y)) continue;
        const d = dist(unit, point);
        if (d < score) { score = d; best = point; }
    }
    return best;
}

function updateSoldier(world, unit, dt) {
    if (!unit.alive) return;
    if (unit.rooted) {
        unit.speed = 0;
        unit.state = 'guard';
        return;
    }
    // 飞行兵无视地形：不会因为停在墙面/水面上被判成非法站位而原地罚站。
    if (!unit.flying && !campaignCanWalk(world, unit.x, unit.y, unit)) {
        moveUnit(world, unit, unit.x, unit.y, unit.speed, dt, 0);
        return;
    }
    const target = pickUnitTarget(world, unit);
    // 建筑碰撞体比命中半径大，按目标半径补足，避免部队贴着墙永远打不到。
    // 高地射程加成读本兵种配置（人族弓手/弩手 highGroundRangeMul=0.15），不再写死兵种 id。
    const rangedBonus = target && unit.highGroundRangeMul && highGround(world, unit.x, unit.y) && !highGround(world, target.x, target.y) ? 1 + unit.highGroundRangeMul : 1;
    const range = unit.range * rangedBonus + (target && target.radius ? target.radius : 0);
    if (target) {
        unit.resting = false;
        const targetIsStructure = target.hp !== undefined && target.health === undefined;
        const d = dist(unit, target);
        if (d > range) {
            unit.state = 'march';
            const dest = marchTowardTarget(world, unit, target, targetIsStructure, range);
            moveUnit(world, unit, dest.x, dest.y, unit.speed, dt, approachStopRange(target, dest, range));
        } else if (!targetIsStructure && (!campaignEnemyVisible(world, target) || !campaignLineOfSight(world, unit.x, unit.y, target.x, target.y))) {
            const flank = firingPosition(world, unit, target, range);
            unit.state = 'march';
            if (flank) moveUnit(world, unit, flank.x, flank.y, unit.speed, dt, 3);
        } else if (targetIsStructure && !campaignLineOfSight(world, unit.x, unit.y, target.x, target.y)) {
            const flank = firingPosition(world, unit, target, range);
            unit.state = 'march';
            if (flank) moveUnit(world, unit, flank.x, flank.y, unit.speed, dt, 3);
        } else if (isKitingRanged(unit) && !targetIsStructure && unit.role !== 'guard' && !unitPostRule(unit) && d < range * KITING_GAP_RATIO) {
            // 风筝最小步：远程游走兵被敌兵贴进内圈，沿反方向退一步；落点不可走则原地站住攻击。
            const retreat = kiteRetreatPoint(world, unit, target, range, (w, x, y, u) => campaignCanWalk(w, x, y, u));
            unit.state = 'march';
            if (retreat) moveUnit(world, unit, retreat.x, retreat.y, unit.speed, dt, 4);
            else allyAttack(world, unit, target, dt);
        } else {
            allyAttack(world, unit, target, dt);
        }
    } else {
        const followMobile = unit.role === 'mobile' && world.command.type === 'follow' && !world.ai.defend;
        const heroFar = world.hero && dist(unit, world.hero) > REFOLLOW_DIST;
        // 待命跟随兵：命令切换、英雄走远后解除；卡住或原地打转超时则停下，不再在人堆里反复晃动。
        if (unit.resting && (!followMobile || heroFar)) {
            unit.resting = false;
            unit.stallTime = 0;
            unit.roamStuck = 0;
            unit.roamAnchorT = undefined;
        }
        if (followMobile && !unit.resting) {
            const now = world.elapsed;
            if (unit.roamAnchorT === undefined || now - unit.roamAnchorT >= ROAM_WINDOW) {
                const net = unit.roamAnchorT === undefined ? Infinity : Math.hypot(unit.x - unit.roamAnchorX, unit.y - unit.roamAnchorY);
                unit.roamAnchorX = unit.x; unit.roamAnchorY = unit.y; unit.roamAnchorT = now;
                unit.roamStuck = net < ROAM_LIMIT ? (unit.roamStuck || 0) + ROAM_WINDOW : 0;
            }
            if ((unit.roamStuck || 0) >= REST_ROAM_SECONDS || (unit.stallTime || 0) >= REST_STALL_SECONDS) {
                unit.resting = true;
            }
        }
        if (followMobile && unit.resting) {
            unit.state = 'idle';
            return;
        }
        const station = campaignStation(world, unit);
        const anchor = campaignOrderAnchor(world, unit);
        const goal = unit.flying || campaignCanWalk(world, station.x, station.y, unit) ? station : anchor;
        const posted = unit.role === 'guard' || Boolean(unitPostRule(unit));
        const reach = goal === anchor ? (anchor.radius || 50) + 45 : posted ? 12 : 24;
        if (goal && dist(unit, goal) > reach) {
            unit.state = posted ? 'guard' : 'march';
            moveUnit(world, unit, goal.x, goal.y, unit.speed, dt, reach);
        } else unit.state = 'idle';
    }
}

function allyLossLabel(world, unit) {
    if (unit.merc) return '雇佣兵';
    const type = factionUnits(world)[unit.kind] || {};
    return type.name || unit.kind;
}

function updateAlly(world, unit, dt) {
    if (!unit.alive) return;
    if (unit.hp <= 0) {
        // 工人倒下前先把背上的货记成损耗，未采出的储量不算交付。
        if (unit.kind === 'worker') {
            dropBoneWorkerCargo(world, unit);
            recordWorkerLoss(world, unit);
        }
        else logEvent(world, 'loss', '我方损失一名' + allyLossLabel(world, unit));
        noteBattleCorpse(world, unit);
        if (unit.rooted) unit.rooted = false;
        unit.alive = false; unit.carry = 0; unit.carryKind = '';
        world.stats.lost++;
        return;
    }
    unit.cooldown = Math.max(0, unit.cooldown - dt);
    unit.hurtTime = Math.max(0, unit.hurtTime - dt);
    if (unit.blazeCooldown > 0) unit.blazeCooldown = Math.max(0, unit.blazeCooldown - dt);
    if (unit.kind === 'worker') { updateWorker(world, unit, dt); return; }
    // 医疗兵先给附近受伤的同伴与英雄回血，教士再驱散减益与祝福加攻，之后照常跟着军令走。
    if (unit.heal) stepAllyHeal(world, unit, dt);
    if (unit.support) stepSupportAbilities(world, dt);
    updateSoldier(world, unit, dt);
    // R5-5 两栖：记录会水的兵种真的进了深水（汬渡）的次数，供面板写“汬渡 N 次”（人族=涉水佣兵）。
    if (unit.swim) {
        const wet = campaignDeepWaterAt(world, unit.x, unit.y);
        if (wet && !unit.swimming) {
            unit.swimming = true;
            world.stats.waderSwims = (world.stats.waderSwims || 0) + 1;
        } else if (!wet) unit.swimming = false;
    }
    if (unit.hp <= 0) {
        logEvent(world, 'loss', '我方损失一名' + allyLossLabel(world, unit));
        noteBattleCorpse(world, unit);
        if (unit.rooted) unit.rooted = false;
        unit.alive = false;
        world.stats.lost++;
    }
}

function enemySightRadius(world, enemy) {
    const base = highGround(world, enemy.x, enemy.y) ? ENEMY_SIGHT_RULES.high : ENEMY_SIGHT_RULES.base;
    const dense = world.level && world.level.fog === 'dense';
    return dense ? base * ENEMY_SIGHT_RULES.denseFogMul : base;
}
function enemyTarget(world, enemy, dt) {
    const home = { x: enemy.homeX, y: enemy.homeY };
    // 中立野怪：魔兽式脱战。被带出巢穴 leash 半径后立即回巢；回巢途中不折返追击，到巢后才重新警戒。
    if (enemy.neutral) {
        const raid = NEUTRAL_RAID_RULES;
        const homeDist = dist(enemy, home);
        if (enemy.returning) {
            enemy.chasing = false; enemy.targetKind = ''; enemy.lockTarget = null; enemy.lockTimer = 0;
            if (homeDist <= raid.arriveRadius) enemy.returning = false;
            return { kind: 'rally', ref: null, x: home.x, y: home.y };
        }
        if (enemy.chasing && homeDist > raid.leashRadius) {
            enemy.returning = true;
            enemy.chasing = false; enemy.targetKind = ''; enemy.lockTarget = null; enemy.lockTimer = 0;
            return { kind: 'rally', ref: null, x: home.x, y: home.y };
        }
        const hero = world.hero;
        const sight = Math.min(enemySightRadius(world, enemy), raid.guardRadius);
        const trees = nearbyTrees(world, enemy.x, enemy.y, sight + 120);
        const sees = (x, y) => campaignLineOfSight(world, enemy.x, enemy.y, x, y, trees);
        let best = null, bestD = sight;
        // 候选统一来自共享 enemyTargetUnits：英雄 + 非工人友军（含雇佣兵）+ 带队官；officer 现在也会被中立怪锁定（设计 20 §4）。
        for (const candidate of enemyTargetUnits(world)) {
            const isHero = candidate === hero;
            if (candidate.flying && !canStrikeFlying(enemy, world.hero)) continue;
            if (!campaignCanWalk(world, candidate.x, candidate.y) || !sees(candidate.x, candidate.y)) continue;
            const d = Math.hypot(candidate.x - enemy.x, candidate.y - enemy.y);
            if (isHero ? d <= bestD : d < bestD) { bestD = d; best = { kind: isHero ? 'hero' : 'ally', ref: candidate, x: candidate.x, y: candidate.y }; }
        }
        if (best) {
            enemy.chasing = true; enemy.targetKind = best.kind; enemy.lostSight = false;
            return best;
        }
        enemy.chasing = false; enemy.targetKind = ''; enemy.lockTarget = null; enemy.lockTimer = 0;
        return { kind: 'rally', ref: null, x: home.x, y: home.y };
    }
    const homeLeash = trialEnemyHomeLeash(enemy) || raidEnemyHomeLeash(enemy);
    if (!enemy.waveId && dist(enemy, home) > homeLeash) { enemy.chasing = false; enemy.targetKind = ''; return { kind: 'rally', ref: null, x: home.x, y: home.y }; }
    // 意图锁：已锁目标且倒计时未到时，继续沿用记忆目标，即便暂时丢视线/略出界，避免边界拉扯。
    // 目标已死/倒地/越界太远才提前松手。
    const lock = ENEMY_CHASE_LOCK;
    const lockLeashMul = (enemy.trialBoss || enemy.trialGuard || enemy.raidBoss || enemy.raidGuard) ? 2.6 : lock.leashMul;
    const refreshLock = ref => { enemy.lockTarget = ref; enemy.lockTimer = lock.holdSeconds; };
    const validLockRef = ref => ref && ref.alive !== false && !ref.down && (ref.health === undefined || ref.health > 0) && (ref.hp === undefined || ref.hp > 0)
        && dist(enemy, ref) <= enemySightRadius(world, enemy) * lockLeashMul;
    const fallBackToRally = () => {
        enemy.chasing = false; enemy.targetKind = ''; enemy.lockTarget = null; enemy.lockTimer = 0;
        return { kind: 'rally', ref: null, x: home.x, y: home.y };
    };
    const hero = world.hero;
    // R5-6 锁敌边界：敌军只锁自己看得见的距离——基础 210 像素，站上高地 240；看不见就不追也不打。
    // 以前不管看不看得见都硬追 300 像素，玩家退进黑雾也会被前哨守军摸到。
    const sight = enemySightRadius(world, enemy);
    const trees = nearbyTrees(world, enemy.x, enemy.y, sight + 120);
    const sees = (x, y) => campaignLineOfSight(world, enemy.x, enemy.y, x, y, trees);
    let best = null, bestD = sight;
    // 候选统一来自共享 enemyTargetUnits：英雄 + 非工人友军（含雇佣兵）+ 带队官（officer 不在 allies 也照常被锁定）。
    for (const candidate of enemyTargetUnits(world)) {
        const isHero = candidate === hero;
        // 敌方近战兵与医疗兵打不到我方飞行兵，不会去追。
        if (candidate.flying && !canStrikeFlying(enemy, world.hero)) continue;
        // 保持原普通敌兵口径：英雄须站在可走位格；友军/带队官不额外检查可走位，只要求通视。
        if (isHero && !campaignCanWalk(world, candidate.x, candidate.y)) continue;
        if (!sees(candidate.x, candidate.y)) continue;
        const d = dist(enemy, candidate);
        if (isHero ? d <= bestD : d < bestD) { bestD = d; best = { kind: isHero ? 'hero' : 'ally', ref: candidate, x: candidate.x, y: candidate.y }; }
    }
    if (best && bestD <= sight) {
        refreshLock(best.ref);
        enemy.chasing = true;
        enemy.targetKind = best.kind;
        enemy.lostSight = false;
        return best;
    }
    // 意图锁期内沿用记忆目标，避免守兵在玩家视野边缘反复脱战回巢。
    if ((enemy.lockTimer || 0) > 0 && validLockRef(enemy.lockTarget)) {
        enemy.lockTimer -= dt;
        enemy.chasing = true;
        return { kind: enemy.targetKind || 'hero', ref: enemy.lockTarget, x: enemy.lockTarget.x, y: enemy.lockTarget.y };
    }
    // 刚丢掉目标：前哨守军退回原位，并在台账记一条原因（同一次丢失只记一条）。
    if (enemy.chasing) {
        enemy.chasing = false;
        if (!enemy.lostSight && !enemy.waveId && campaignEnemyVisible(world, enemy)) {
            enemy.lostSight = true;
            logEvent(world, 'intel', '视野内敌军丢失目标，退回原处待命');
        }
    }
    enemy.targetKind = ''; enemy.lockTarget = null; enemy.lockTimer = 0;
    // 前哨守军守原位；来袭部队才执行进攻任务，占矿关反扑专门争夺矿点。
    if (!enemy.waveId) return { kind: 'rally', ref: null, x: home.x, y: home.y };
    const mine = findStructure(world, 'mine');
    // 占矿关的反扑分两路：抢矿的和扑王城的，逼玩家把守备与机动分开用。
    if (world.objective.type === 'capture' && enemy.squad === 'keep') {
        const keep = findStructure(world, 'keep');
        if (keep && keep.alive) return { kind: 'structure', ref: keep, x: keep.x, y: keep.y };
    }
    if (world.objective.type === 'capture' && mine && mine.alive) return { kind: 'rally', ref: mine, x: mine.x, y: mine.y };
    const flank = chapterMissionTarget(world, enemy);
    if (flank) return { kind: 'structure', ref: flank, x: flank.x, y: flank.y };
    // 来袭部队路过王城聚落时，会顺手拆掉挡在近旁的己方建筑（可被选为目标、可被拆）。
    let nearby = null, nearbyGap = Infinity;
    for (const item of world.structures) {
        if (!item.alive || item.team !== 'player' || !item.settlement || item.kind === 'keep' || item.kind === 'mine') continue;
        const gap = dist(enemy, item) - (item.radius || 50);
        if (gap <= 70 && gap < nearbyGap) { nearby = item; nearbyGap = gap; }
    }
    if (nearby) return { kind: 'structure', ref: nearby, x: nearby.x, y: nearby.y };
    const keep = findStructure(world, 'keep');
    if (keep && keep.alive) return { kind: 'structure', ref: keep, x: keep.x, y: keep.y };
    return null;
}

// 任务拆路只选明确行军线上的可破坏路障，不改不可破坏地图骨架。
function missionBlockingRock(world, enemy, target) {
    if (enemy.waveId <= 0 || enemy.mission !== 'assault') return null;
    const dx = target.x - enemy.x, dy = target.y - enemy.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1) return null;
    return (world.rockObstacles || []).find(rock => {
        if (!rock.alive || !rock.destructible || dist(enemy, rock) > 280) return false;
        const t = ((rock.colX - enemy.x) * dx + (rock.colY - enemy.y) * dy) / len2;
        if (t <= 0 || t >= 1) return false;
        const x = enemy.x + dx * t, y = enemy.y + dy * t;
        return Math.abs(x - rock.colX) <= rock.colW / 2 + 12 && Math.abs(y - rock.colY) <= rock.colH / 2 + 12;
    }) || null;
}
// 已经从真实任务阻挡线选中的路障，在接近/侧移时继续处理；追击、任务更换或目标消失才取消。
function activeMissionObstacle(world, enemy, target) {
    if (!target.ref || enemy.demolitionMissionTarget !== target.ref.id || !enemy.demolitionTarget) return null;
    const rock = (world.rockObstacles || []).find(item => item.id === enemy.demolitionTarget && item.alive && item.destructible);
    if (rock && dist(enemy, rock) <= TREE_OBSTACLE_RULES.missionReach) return { kind: 'rock', ref: rock };
    const tree = (world.trees || []).find(item => item.id === enemy.demolitionTarget && !item.chopped && item.breakHp > 0);
    return tree && dist(enemy, tree) <= TREE_OBSTACLE_RULES.missionReach ? { kind: 'tree', ref: tree } : null;
}
function recordVisibleDemolition(world, enemy, obstacle, kind, before, after) {
    if (!campaignEnemyVisible(world, enemy) || !campaignEnemyVisible(world, obstacle)) return;
    const record = world.visibleDemolitionRecord;
    Object.assign(record, {
        sequence: record.sequence + 1, kind, target: obstacle.id,
        name: obstacle.name || (obstacle.node && obstacle.node.name) || '杉树',
        result: after > 0 ? 'working' : kind === 'tree' ? 'felled' : 'broken',
        before, after, damage: before - after, wood: kind === 'tree' ? obstacle.woodRemaining : 0,
        at: world.elapsed, enemy: enemy.id, wave: enemy.waveId,
    });
}
function updateEnemyDemolition(world, enemy, rock, dt) {
    enemy.demolitionTarget = rock.id;
    const dx = enemy.x - rock.colX, dy = enemy.y - rock.colY;
    const x = rock.colX + clamp(dx, -rock.colW / 2, rock.colW / 2);
    const y = rock.colY + clamp(dy, -rock.colH / 2, rock.colH / 2);
    if (rockBoxDistance(enemy.x, enemy.y, rock) > enemy.attackRange) {
        moveUnit(world, enemy, x, y, enemy.speed * pointSlowMul(world, enemy.x, enemy.y), dt, enemy.attackRange - 4);
        return;
    }
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    if (enemy.attackCooldown > EPS) return;
    enemy.attackCooldown = enemy.attackInterval;
    const visible = campaignEnemyVisible(world, rock);
    const before = rock.hp;
    rock.hp = Math.max(0, rock.hp - enemy.attackDamage);
    recordVisibleDemolition(world, enemy, rock, 'rock', before, rock.hp);
    rock.hurtTime = 0.3;
    if (rock.hp <= 0) {
        breakRockObstacle(world, rock, visible);
        enemy.demolitionTarget = ''; enemy.demolitionMissionTarget = '';
    }
}

// 仅明确的来袭任务清理直达任务目标的树干；树冠遮视不等于挡路，巡逻和追击不拆。
function missionBlockingTree(world, enemy, target) {
    if (enemy.waveId <= 0 || enemy.mission !== 'assault') return null;
    const dx = target.x - enemy.x, dy = target.y - enemy.y, length2 = dx * dx + dy * dy;
    if (length2 < 1) return null;
    let found = null, nearest = Infinity;
    for (const tree of world.trees || []) {
        if (tree.chopped || dist(enemy, tree) > TREE_OBSTACLE_RULES.missionReach) continue;
        const cy = tree.y - tree.trunkRadius;
        const along = ((tree.x - enemy.x) * dx + (cy - enemy.y) * dy) / length2;
        if (along <= 0 || along >= 1) continue;
        const clearance = Math.hypot(tree.x - enemy.x - dx * along, cy - enemy.y - dy * along);
        if (clearance > tree.trunkRadius + 14 || along >= nearest) continue;
        nearest = along; found = tree;
    }
    return found;
}
function updateEnemyTreeDemolition(world, enemy, tree, dt) {
    enemy.demolitionTarget = tree.id;
    const cy = tree.y - tree.trunkRadius;
    const reach = tree.trunkRadius + enemy.attackRange;
    if (Math.hypot(enemy.x - tree.x, enemy.y - cy) > reach) {
        moveUnit(world, enemy, tree.x, cy, enemy.speed * pointSlowMul(world, enemy.x, enemy.y), dt, reach - 4);
        return;
    }
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    if (enemy.attackCooldown > EPS) return;
    enemy.attackCooldown = enemy.attackInterval;
    const before = tree.breakHp;
    tree.breakHp = Math.max(0, tree.breakHp - enemy.attackDamage);
    recordVisibleDemolition(world, enemy, tree, 'tree', before, tree.breakHp);
    const visible = campaignEnemyVisible(world, tree);
    if (visible) world.hooks.effect('chop', tree, 0.3, 0);
    if (tree.breakHp <= 0) {
        tree.felled = true; tree.chopped = true;
        // 原储量留在树桩上，仍须工人采出、背回、卸货；绝不在此给任一阵营加资源。
        fellTree(world, tree, visible);
        enemy.demolitionTarget = ''; enemy.demolitionMissionTarget = '';
        enemy.navigationRoute = null;
    }
}

// 我方医疗兵：目标选择/最低血比例/healReduce/计时/统计统一走共享 healing.healNearby（候选=英雄/officer/工人/雇佣兵/AI 盟友）；
// 特效表现仍由战役 hooks 播放（'heal', target, 0.5, amount）。
function stepAllyHeal(world, healer, dt) {
    healNearby(world, healer, dt, { side: 'ally', onEffect: (target, amount) => world.hooks.effect('heal', target, 0.5, amount) });
}

// 敌方医疗兵：同样走共享 healing.healNearby（side:'enemy'），特效仍由战役 hooks 播放。
function stepEnemyHeal(world, healer, dt) {
    healNearby(world, healer, dt, { side: 'enemy', onEffect: (target, amount) => world.hooks.effect('heal', target, 0.5, amount) });
}

function updateEnemyCampaign(world, enemy, dt) {
    if (!enemy.alive) return;
    enemy.hurtTime = Math.max(0, enemy.hurtTime - dt);
    if (enemy.stunRemaining > EPS) { enemy.stunRemaining -= dt; return; }
    // 出手动画对象：驱动攻击姿态/前扑与出手特效贴图，结束后清空（击杀时由伤害链路一并置空）。
    if (enemy.attack) {
        enemy.attack.elapsed += dt;
        if (enemy.attack.elapsed >= enemy.attack.duration) enemy.attack = null;
    }
    if (enemy.heal) stepEnemyHeal(world, enemy, dt);
    // 减速（slowMul）由 moveCampaignUnit 统一乘入；这里只保留增益倍率，避免叠乘两次。
    const effSpeed = enemy.speed * enemy.speedBuffMul;
    const effAttack = enemy.attackDamage * enemy.attackBuffMul;
    if (!enemy.flying && !campaignCanWalk(world, enemy.x, enemy.y)) {
        moveUnit(world, enemy, enemy.x, enemy.y, effSpeed, dt, 0);
        return;
    }
    const missionTarget = enemyTarget(world, enemy, dt);
    const target = tacticalRouteTarget(world, enemy, missionTarget) || missionTarget;
    if (!target) { enemy.demolitionTarget = ''; enemy.demolitionMissionTarget = ''; return; }
    // 只有来袭任务受真实路障阻挡才开始拆路。已开始的同一任务不会因接近时路线侧移而每帧被抹掉。
    if (!enemy.chasing && enemy.waveId > 0 && enemy.mission === 'assault' && target.ref) {
        const active = activeMissionObstacle(world, enemy, target);
        if (active) {
            if (active.kind === 'rock') updateEnemyDemolition(world, enemy, active.ref, dt);
            else updateEnemyTreeDemolition(world, enemy, active.ref, dt);
            return;
        }
        enemy.demolitionTarget = ''; enemy.demolitionMissionTarget = '';
        const rock = missionBlockingRock(world, enemy, target);
        if (rock) { enemy.demolitionMissionTarget = target.ref.id; updateEnemyDemolition(world, enemy, rock, dt); return; }
        const tree = missionBlockingTree(world, enemy, target);
        if (tree) { enemy.demolitionMissionTarget = target.ref.id; updateEnemyTreeDemolition(world, enemy, tree, dt); return; }
    } else {
        // 真实追击优先；不把已经失效的拆路意图带到巡逻或另一项任务中。
        enemy.demolitionTarget = ''; enemy.demolitionMissionTarget = '';
    }
    const d = dist(enemy, target);
    const range = target.kind === 'structure' ? 80 + (target.ref.radius || 0) : target.kind === 'rally' ? (target.ref ? target.ref.radius + 60 : 40) : enemy.attackRange;
    if (d > range) {
        // R5-3 拒马：分点 220 像素内的敌军走得慢（只打折行军速度，不改攻击节奏与射程）。
        moveUnit(world, enemy, target.x, target.y, effSpeed * pointSlowMul(world, enemy.x, enemy.y), dt, range);
        return;
    }
    if (target.kind === 'rally') return;
    if (Math.max(0, d - (target.ref.radius || 0)) > enemySightRadius(world, enemy) || !campaignLineOfSight(world, enemy.x, enemy.y, target.x, target.y)) return;
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    if (enemy.attackCooldown > EPS) return;
    enemy.attackCooldown = enemy.attackInterval;
    // 出手瞬间面向目标，并挂一段出手动画供姿态/前扑/特效贴图使用（伤害仍即时结算，不延后命中）。
    const aimDx = target.x - enemy.x, aimDy = target.y - enemy.y, aimLen = Math.hypot(aimDx, aimDy);
    if (aimLen > EPS) enemy.facing = { x: aimDx / aimLen, y: aimDy / aimLen };
    enemy.attack = { elapsed: 0, windup: 0.18, duration: 0.45, targetId: target.ref ? target.ref.id : null };
    // 敌方飞行兵在 120 像素外开火，先飞一发再结算，避免「凭空掉血」；近战敌兵不画。
    fireShot(world, enemy, target, { foe: true });
    const scale = damageScale(world, enemy.x, enemy.y, target.x, target.y);
    if (target.kind === 'hero' || target.kind === 'ally') {
        const targetRef = target.ref;
        const sk = enemy.skill;
        // 敌方技能不再特判英雄：dot/slow 对所有可命中的己方战斗单位（英雄、非工人友军、带队官）生效。
        applyEnemySkillStatus(world, targetRef, sk, enemy);
        // 范围技能落点：毒池/黏沼/践踏/落雷在地面留演出区，结算时同样覆盖全部己方战斗单位。
        if (sk && ['dot', 'slow', 'knockback', 'aoe'].includes(sk.type)) spawnNeutralZone(world, enemy, targetRef, sk, effAttack * scale);
        if (enemy.hitFx) spawnEffect(world, 'neutral-hit', targetRef, 0.25, 0, { vfx: enemy.hitFx, size: target.kind === 'hero' ? 44 : 40 });
        // 共享攻防类型克制：敌军普攻按 attackType × 目标 armorType 结算，英雄取本族英雄护甲类型。
        const victimArmor = target.kind === 'hero' ? (world.hero.armorType || 'light') : (targetRef && targetRef.armorType) || 'light';
        const typeMul = combatMultiplier(enemy, { armorType: victimArmor });
        if (target.kind === 'hero') {
            world.hooks.damageHero(effAttack * scale * typeMul);
        } else {
            damageCampaignAlly(world, targetRef, effAttack * scale * typeMul, highGround);
            world.hooks.effect('enemy-attack', targetRef, 0.3, effAttack);
        }
    } else {
        // 敌军拆建筑同样走共享克制矩阵（建筑护甲 building）；现有普通/穿刺/魔法敌兵对建筑倍率为 1，不改动既有基线，为后续攻城型敌兵预留口径。
        const buildMul = combatMultiplier(enemy, { armorType: 'building' });
        damageStructure(world, target.ref, effAttack * scale * buildMul, 'enemy');
    }

}

function updateEconomy(world, config, dt) {
    // 不再凭工人数按秒发钱；这里只维护实际交付的只读统计与入库浮字。
    tickWorkerEconomy(world, dt);
    // 亡骨掘墓工只收尸，不走采矿/伐木/收粮派工。
    if (isBoneLegionPlayer(world)) {
        if (world.dispatch) world.dispatch.note = '掘墓工只收战场尸体，运回王城换成金木石粮；墓场会持续产出尸体。';
        return;
    }
    // 城主每半秒重算一次派工：基础伐木、家矿容纳、外矿路线与收益。
    updateWorkerDispatch(world, dt);
}

function countRoles(world) {
    // R5-3：分点守备也是岗位之一，没人在岗时计 0，不能用 undefined 参与比较。
    // 编制/人口口径统一走共享 isSquadCombatant（存活、非雇佣兵、非工人、非带队官）；role/worker 岗位计数保持原口径。
    const result = { guard: 0, mobile: 0, worker: 0, total: 0 };
    POINT_GUARD_RULES.posts.forEach(post => { result[post.role] = 0; });
    for (const ally of world.allies) {
        if (!ally.alive || ally.merc) continue;
        result[ally.role] = (result[ally.role] || 0) + 1;
        if (isSquadCombatant(ally)) result.total++;
    }
    return result;
}

// 资源库存/扣费/缺口/退费统一走共享 economyCore（RESOURCE_KINDS/NAMES、affordable、resourceShortage、shortageText、costParts、payResources、refundResources）。
// 兵种是否已解锁：带 unlock 的兵种必须先完成对应科技节点（人族游骑=马廐、涉水佣兵=船坞、弩手=兵营）；
// 没有 unlock 的基础兵种一直可练。
function unitUnlocked(world, kind) {
    const type = factionUnits(world)[kind];
    if (!type) return false;
    if (!type.unlock) return true;
    return techDone(world, type.unlock);
}
// 阵营未配置 mixPreference 时的岗位偏好兜底（按兵种 role 推断），人族各兵种在 units.js 显式配置保持原数值。
const ROLE_MIX_PREFERENCE = {
    frontline: { guard: 1.3, mobile: 0.9 },
    ranged: { guard: 1.15, mobile: 1.05 },
    mobile: { guard: 0.75, mobile: 1.35 },
    amphibious: { guard: 0.85, mobile: 1.1 },
    support: { guard: 1, mobile: 0.8 },
    air: { guard: 0.9, mobile: 1.15 },
    siege: { guard: 1, mobile: 1 },
};
function mixPreferenceOf(type, role) {
    if (!type) return 1;
    const own = type.mixPreference && Number(type.mixPreference[role]);
    if (Number.isFinite(own) && own > 0) return own;
    const fallback = ROLE_MIX_PREFERENCE[type.role];
    const value = fallback && Number(fallback[role]);
    return Number.isFinite(value) && value > 0 ? value : 1;
}
/** 本族目标配比：defaults.mix（全兵种档位）叠加本局 world.mix 改动。 */
function trainingMix(world) {
    const mix = Object.assign({}, defaultMixOf(factionIdOf(world)));
    const own = world.mix && typeof world.mix === 'object' ? world.mix : {};
    Object.keys(own).forEach(kind => {
        if (mix[kind] === undefined) return;
        const value = Number(own[kind]);
        if (Number.isFinite(value)) mix[kind] = clamp(value, 0, 3);
    });
    return mix;
}
/** 当前可开训的兵种：本族兵种中已解锁的非工人兵种；trainOrder 保持人族既有开训优先序。 */
function trainableKinds(world) {
    const units = factionUnits(world);
    return Object.keys(units)
        .filter(id => id !== 'worker' && !units[id].mobilizeFromWorker && unitUnlocked(world, id))
        .sort((a, b) => (Number(units[a].trainOrder) || 1000) - (Number(units[b].trainOrder) || 1000));
}
function firstTrainableKind(world) {
    return trainableKinds(world)[0] || '';
}

/** 每兵种四档权重：停0/低1/中2/高3；按“目标占比－实际占比”的缺口挑下一个开训兵种。 */
export function chooseTrainKind(world, role = newUnitRole(world)) {
    // 可练兵种完全由本族 units 表 + 各兵种 unlock 科技决定；权重走默认配比 + mixPreference（无偏好配置时按 role 兜底）。
    const units = factionUnits(world);
    const kinds = trainableKinds(world);
    const mix = trainingMix(world);
    const weightOf = kind => Math.max(0, mix[kind] || 0) * mixPreferenceOf(units[kind], role);
    const weightTotal = kinds.reduce((sum, kind) => sum + weightOf(kind), 0);
    if (!(weightTotal > 0)) return '';
    const counts = {};
    kinds.forEach(kind => { counts[kind] = 0; });
    world.training.forEach(item => { if (counts[item.kind] !== undefined && (!item.role || item.role === role)) counts[item.kind]++; });
    (world.localRecruit || []).forEach(item => { if (counts[item.kind] !== undefined && item.role === role) counts[item.kind]++; });
    world.allies.forEach(unit => { if (counts[unit.kind] !== undefined && unit.alive && unit.role === role) counts[unit.kind]++; });
    const total = kinds.reduce((sum, kind) => sum + counts[kind], 0);
    let best = '', bestGap = -Infinity;
    for (const kind of kinds) {
        const weight = weightOf(kind);
        if (!weight) continue;
        const gap = weight / weightTotal - (total ? counts[kind] / total : 0);
        if (gap > bestGap) { bestGap = gap; best = kind; }
    }
    return best;
}
function priorityUnit(world) {
    // 配比全停时退回本族第一个可训练兵种（人族即盾兵），不写死 'shield'。
    return chooseTrainKind(world) || firstTrainableKind(world) || '';
}
/** 预计时间只看真实订单与真实运回速度；速度不够时明确说估不出。 */
function estimateEta(world, blocked, kind) {
    const head = (world.training || [])[0];
    if (head) return '当前订单约 ' + Math.max(1, Math.ceil(head.remaining)) + ' 秒出队列';
    if (blocked && blocked !== '缺资源') return '要等编制腾出来，暂不确定';
    const target = kind || chooseTrainKind(world);
    if (!target) return '训练已停，等你调档';
    const type = factionUnits(world)[target];
    if (!type) return '—';
    if (reserveBlocks(world, type.cost || {})) return '城主储备线锁定：调低储备线，或等收入越过线再开工';
    const needGold = Math.max(0, (type.cost.gold || 0) - aiSpendable(world, 'gold'));
    const needWood = Math.max(0, (type.cost.wood || 0) - aiSpendable(world, 'wood'));
    const needFood = Math.max(0, (type.cost.food || 0) - aiSpendable(world, 'food'));
    if (needGold <= 0 && needWood <= 0 && needFood <= 0) return '资源已够，下次评估就开工';
    const e = world.economy;
    const seconds = Math.max(1, world.elapsed || 0);
    const goldRate = e ? (e.deliveredGold || 0) / seconds : 0;
    const woodRate = e ? (e.deliveredWood || 0) / seconds : 0;
    const foodRate = e ? (e.deliveredFood || 0) / seconds : 0;
    const parts = [];
    if (needGold > 0) parts.push(goldRate > 0.05 ? '金约 ' + Math.ceil(needGold / goldRate) + ' 秒' : '金还差 ' + Math.ceil(needGold) + '，运回速度估不出');
    if (needWood > 0) parts.push(woodRate > 0.05 ? '木约 ' + Math.ceil(needWood / woodRate) + ' 秒' : '木还差 ' + Math.ceil(needWood) + '，运回速度估不出');
    if (needFood > 0) parts.push(foodRate > 0.05 ? '粮约 ' + Math.ceil(needFood / foodRate) + ' 秒' : '粮还差 ' + Math.ceil(needFood) + '，运回速度估不出');
    return parts.join('，');
}

function findMobilizableWorker(world) {
    return (world.allies || []).find(unit => unit.alive && unit.kind === 'worker' && !(unit.carry > 0)
        && (unit.state === 'waitDispatch' || unit.state === 'idle' || unit.state === 'waitResource')
        && !(unit.unloadRemaining > 0));
}

/** 把一名待命工人紧急转成民兵；不占训练队列，消耗 mobilizeCost，场上民兵有上限。 */
export function mobilizeMilitia(world) {
    if (!world || world.mode !== 'campaign') return '不在战役中';
    if (world.outcome) return '战役已结束';
    if (world.trial && world.trial.freezeTrain) return '英雄试炼关不可征召';
    const type = factionUnits(world).militia;
    if (!type || !type.mobilizeFromWorker) return '民兵未配置';
    if (world.mode === 'campaign' && !unitUnlocked(world, 'militia')) {
        const node = techNodeFor(world, type.unlock);
        world.feedback = '民兵还没解锁：先排「' + (node ? node.name : '义勇所') + '」科技。';
        return '';
    }
    const capField = Math.max(1, Math.floor(Number(type.maxMobilized) || 10));
    const field = (world.allies || []).filter(unit => unit.alive && unit.kind === 'militia').length;
    if (field >= capField) {
        world.feedback = '场上民兵已达上限（' + capField + ' 名）。';
        return '';
    }
    const roles = countRoles(world);
    if (roles.total >= world.cap) {
        world.feedback = '编制已满（' + world.cap + '）：无法征召更多民兵。';
        return '';
    }
    const workersAlive = (world.allies || []).filter(unit => unit.alive && unit.kind === 'worker').length;
    if (workersAlive <= 1) {
        world.feedback = '至少保留 1 名工人维持采运，无法继续征召民兵。';
        return '';
    }
    const worker = findMobilizableWorker(world);
    if (!worker) {
        world.feedback = '没有待命工人可征召：等工人卸货回城或暂停派工后再试。';
        return '';
    }
    const cost = type.mobilizeCost || type.cost || {};
    if (!playerAffordable(world, cost)) {
        world.feedback = '征召民兵缺材料：' + playerShortageText(world, cost) + '。';
        return '';
    }
    payPlayerResources(world, cost);
    const idx = world.allies.indexOf(worker);
    if (idx >= 0) world.allies.splice(idx, 1);
    const role = roles.guard < world.quotas.guard ? 'guard' : 'mobile';
    if (spawnUnit(world, 'militia', role)) {
        world.feedback = '征召 1 名民兵上岗（场上 ' + (field + 1) + '/' + capField + '）。';
        logEvent(world, 'train', '工人紧急武装为民兵');
        world.stats.trained++;
    }
    return '';
}

function train(world, kind) {
    if (world.trial && world.trial.freezeTrain) return '英雄试炼关不可招兵';
    const type = factionUnits(world)[kind];
    if (!type) return '未知兵种';
    if (type.mobilizeFromWorker) return '民兵请用征召';
    const roles = countRoles(world);
    // 分点本地招兵也占编制，主城不能重复招到超编。
    const localQueue = world.localRecruit || [];
    const localPending = localQueue.filter(item => item.kind !== 'worker').length;
    if (world.allies.filter(unit => unit.alive).length + world.training.length + localQueue.length >= MAX_ALLIES) return '单位已满';
    if (kind !== 'worker' && roles.total + world.training.filter(item => item.kind !== 'worker').length + localPending >= world.cap) {
        return '额度已满';
    }
    if (kind === 'worker' && roles.worker + world.training.filter(item => item.kind === 'worker').length >= world.workerCap) {
        return '工人已满';
    }
    if (aiCorpseTrainBlocked(world, type)) return '缺尸体';
    const resolved = resolveCorpseTrainCost(world, type);
    const paidCost = Object.assign({}, resolved.cost);
    const corpsesPaid = Math.max(0, Number(resolved.corpses) || 0);
    if (!aiAffordable(world, paidCost)) return '缺资源';
    aiPayCorpseTrain(world, type);
    world.training.push({
        kind,
        role: kind === 'worker' ? 'worker' : newUnitRole(world),
        remaining: type.train / (1 + (world.bonus.trainSpeed || 0)) * (world.bonus.medicRelic ? 1.08 : 1) * (world.bonus.starRelic ? 1.05 : 1),
        paidCost,
        corpsesPaid,
    });
    return '';
}

function updateTraining(world, dt) {
    if (!world.training.length) return;
    // 兵营落成后两条队列并行推进；没有兵营时还是一条。推进/出队统一走共享 ordersCore（战役 FIFO 仅头部完工出队）。
    const slots = Math.max(1, Math.min(2, world.develop && world.develop.slots ? world.develop.slots : 1));
    // eps 传战役旧阈值 EPS（1e-6），与旧 `remaining <= EPS` 的完工判定完全一致（共享默认 1e-9）。
    const finished = advanceTrainingQueue(world.training, dt, { slots, drain: 'head', eps: EPS });
    for (const item of finished) {
        if (item.kind === 'worker') spawnUnit(world, 'worker', 'worker');
        else {
            // R5-3：新兵按 王城守备 → 矿点守备 → 机动 的顺序补位，三者共用总编制。
            spawnUnit(world, item.kind, newUnitRole(world));
            world.stats.trained++;
        }
    }
}

// R5-3 当地招募：占下的分点用自己的本地队列招兵（一次只招 1 名，不占主城兵营队列），
// 招出来就在分点旁到岗，费用与主城同价，工期按主城训练的 1.25 倍算。
function localRecruitRole(world, post) {
    const roles = countRoles(world);
    return roles[post.role] < pointGuardTarget(world, post.kind) ? post.role : 'mobile';
}
/** 分点本地招兵工期：兵营建成后按主城同价，没建营前慢 25%；系统与面板读同一份。 */
export function localRecruitSeconds(world, kind, postKind) {
    const type = factionUnits(world)[kind] || {};
    const speedUp = 1 + ((world.bonus && world.bonus.trainSpeed) || 0);
    const mul = pointBuildOf(world, postKind) === 'barracks' ? 1 : POINT_GUARD_RULES.localSecondsMul;
    return Math.max(0.1, (type.train || 1) * mul / speedUp);
}
/** 玩家点分点的「本地招兵」：真实扣费、真实工期；分点丢了就自动退单退款。 */
export function recruitLocal(world, kind) {
    if (!world || world.mode !== 'campaign') return '不在战役中';
    if (world.outcome) return '这一局已经结束';
    if (world.trial && world.trial.freezeTrain) return '英雄试炼关不可招兵';
    const post = pointGuardPost(kind);
    if (!post) return '没有这个分点。';
    if (!pointPostOwned(world, kind)) {
        world.feedback = post.short + '还没占下来：先用部队占下' + post.short + '，才能在' + post.short + '本地招兵。';
        return '';
    }
    const list = world.localRecruit || (world.localRecruit = []);
    if (list.some(item => item.post === kind)) {
        world.feedback = post.name + '本地已经在招人，一次只招 1 名，等这名到岗再招。';
        return '';
    }
    // 分点本地兵种：优先用共享规则里的 localTroop（人族为盾兵/弓手），本族没有该兵种时退回本族第一个可训练兵种。
    const units = factionUnits(world);
    const requested = post.localTroop && units[post.localTroop] ? post.localTroop : '';
    const troop = requested || firstTrainableKind(world) || Object.keys(units).find(id => id !== 'worker') || '';
    const type = units[troop];
    if (!type) return '没有可招的兵种';
    if (!corpseTrainAffordable(world, type)) {
        world.feedback = post.short + '本地招兵缺材料：' + corpseTrainShortage(world, type) + '。';
        return '';
    }
    const roles = countRoles(world);
    const queued = (world.training || []).filter(item => item.kind !== 'worker').length;
    const localPending = list.filter(item => item.kind !== 'worker').length;
    if (world.allies.filter(unit => unit.alive).length + (world.training || []).length + list.length >= MAX_ALLIES) return '单位已满';
    if (roles.total + queued + localPending >= world.cap) {
        world.feedback = '编制已满（' + world.cap + '）：先在别的分点或王城减守备，或升级主城，再在' + post.short + '本地招兵。';
        return '';
    }
    // 玩家发起的本地招兵：金库优先→公共库存；订单记录 paidVault，分点丢失/落编失败时按原支付构成退回。
    const trainType = units[troop];
    const payment = payCorpseTrain(world, trainType);
    const seconds = localRecruitSeconds(world, troop, kind);
    list.push({
        post: kind,
        kind: troop,
        remaining: seconds,
        seconds,
        paidVault: payment.paidVault,
        paidCost: payment.paidCost,
        corpsesPaid: payment.corpsesPaid,
    });
    world.feedback = post.short + '本地招兵：付了 ' + costParts(type.cost) + '，约 ' + Math.ceil(seconds) + ' 秒后在' + post.short + '旁到岗，占编制 1 名。';
    logEvent(world, 'train', post.short + '本地招兵 ' + type.name);
    return '';
}
function updateLocalRecruit(world, dt) {
    const list = world.localRecruit || (world.localRecruit = []);
    if (!list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        const post = pointGuardPost(item.post);
        const structure = post ? findStructure(world, post.kind) : null;
        const type = factionUnits(world)[item.kind] || {};
        // 分点不在手里：本地招兵取消，材料原价退回，不留空单也不扣人。
        if (!post || !pointPostOwned(world, post.kind) || !structure) {
            list.splice(i, 1);
            // 玩家订单退款：paidVault 那部分回金库，其余回公共库存（AI 订单仍用 refundResources）。
            const backCost = item.paidCost || type.cost || {};
            refundPlayerResources(world, backCost, item.paidVault);
            if (item.corpsesPaid > 0) world.corpseStock = (Number(world.corpseStock) || 0) + item.corpsesPaid;
            world.stats.localRefunded = (world.stats.localRefunded || 0) + 1;
            world.feedback = (post ? post.short : '分点') + '不在手里，本地招兵取消，' + costParts(backCost) + ' 已退回。';
            logEvent(world, 'train', (post ? post.name : '分点') + '不在手里，本地招兵取消并退款');
            continue;
        }
        item.remaining -= dt;
        if (item.remaining > EPS) continue;
        list.splice(i, 1);
        const role = localRecruitRole(world, post);
        const spot = walkableSpot(world, structure.x + 78, structure.y + 52);
        const unit = spawnUnit(world, item.kind, role, spot);
        if (!unit) {
            const backCost = item.paidCost || type.cost || {};
            refundPlayerResources(world, backCost, item.paidVault);
            if (item.corpsesPaid > 0) world.corpseStock = (Number(world.corpseStock) || 0) + item.corpsesPaid;
            world.stats.localRefunded = (world.stats.localRefunded || 0) + 1;
            world.feedback = post.short + '本地招兵没能落编（编制被占满），' + costParts(backCost) + ' 已退回。';
            logEvent(world, 'train', post.name + '本地招兵未能落编，已退款');
            continue;
        }
        world.stats.trained++;
        world.stats.localRecruited = (world.stats.localRecruited || 0) + 1;
        world.feedback = post.short + '本地招到 1 名' + (type.name || item.kind) + '：已在' + post.short + '旁到岗'
            + (role === 'mobile' ? '（' + post.name + '额度已满，编入机动）' : '，直接补进' + post.name) + '。';
        logEvent(world, 'train', post.short + '本地招到 ' + (type.name || item.kind));
    }
}

function setLedger(world, action, blocker, next) {
    world.ai.action = action;
    world.ai.blocker = blocker;
    world.ai.next = next;
}
// 转编判定：先选没在交战的单位，再按离岗位更近排序；全员接敌时排队等战斗结束。
function unitEngaged(world, unit) {
    if (unit.state === 'attack' || unit.hurtTime > 0) return true;
    return Boolean(enemyNear(world, unit.x, unit.y, 160));
}
function conversionCandidate(world, role, anchor) {
    let best = null, bestScore = Infinity, bestEngaged = false;
    for (const unit of world.allies) {
        if (!unit.alive || unit.hp <= 0 || unit.kind === 'worker' || unit.role !== role) continue;
        const engaged = unitEngaged(world, unit);
        const score = (engaged ? 100000 : 0) + Math.hypot(unit.x - anchor.x, unit.y - anchor.y);
        if (score < bestScore) { bestScore = score; best = unit; bestEngaged = engaged; }
    }
    return { unit: best, engaged: bestEngaged };
}
function setConversion(world, toGuard, toMobile, reason) {
    const guard = Math.max(0, toGuard), mobile = Math.max(0, toMobile);
    world.conversion = { toGuard: guard, toMobile: mobile, blocked: guard > 0 || mobile > 0, reason: reason || '' };
}

// ── R4 城内发展：玩家只选发展纲领，城主按纲领排三线科技、建筑与主城升级。 ──
// 人族沿用军备→城防→民生的纲领顺序；其他阵营可用 tech.planLines 覆盖，缺省顺序由共享 developCore.orderTechLines 提供。

function techDone(world, id) {
    return world.develop.done.indexOf(id) !== -1;
}

/** 玩家只改方向：正在做的工程不中断，后续排队按新纲领重排。 */
export function setPlan(world, planId) {
    if (!world || world.mode !== 'campaign' || !world.develop) return '不在战役中';
    const plan = developPlansFor(world).find(item => item.id === planId);
    if (!plan) return '没有这个纲领';
    if (world.develop.plan === plan.id) return '';
    world.develop.plan = plan.id;
    world.feedback = '发展纲领改为「' + plan.name + '」：' + plan.brief + '。正在做的工程不会中断。';
    logEvent(world, 'develop', '发展纲领改为 ' + plan.name);
    return '';
}

// 建造位与在建工程：主城每升一级多开一个建造位；旧存档只有单个 project 时也能接着用。
function buildSlots(world) {
    const table = DEVELOP_RULES.buildSlots || [1];
    const level = Math.max(1, (world.develop && world.develop.keepLevel) || 1);
    return Math.max(1, table[Math.min(table.length - 1, level - 1)] || 1);
}
function developProjects(dev) {
    if (!Array.isArray(dev.projects)) dev.projects = dev.project ? [dev.project] : [];
    return dev.projects;
}
// 建造队列：主城营建（开局就有，什么都能建）＋ 工匠区（主城 2 级开一条、3 级再开一条，只做科技研究）。
function laneSlots(world) {
    const dev = world.develop || {};
    const table = DEVELOP_RULES.lanes || [];
    const level = Math.max(1, dev.keepLevel || 1);
    const list = [];
    table.forEach((lane, index) => {
        if (level >= (lane.unlockKeep || 1)) list.push({ key: lane.id + '-' + index, id: lane.id, name: lane.name, kinds: lane.kinds || ['tech', 'keep', 'subbase'] });
    });
    if (!list.length) list.push({ key: 'keep-0', id: 'keep', name: '主城营建', kinds: ['tech', 'keep', 'subbase'] });
    return list;
}
/** 还没开启的工匠区：面板直接写“主城几级开启”，不靠玩家猜。 */
function lockedLanes(world) {
    const dev = world.develop || {};
    const level = Math.max(1, dev.keepLevel || 1);
    const list = [];
    (DEVELOP_RULES.lanes || []).forEach(lane => {
        if (level >= (lane.unlockKeep || 1)) return;
        const text = lane.name + ' 主城 ' + (lane.unlockKeep || 1) + ' 级开启';
        if (list.indexOf(text) === -1) list.push(text);
    });
    return list;
}
function freeLanes(world) {
    const projects = developProjects(world.develop);
    return laneSlots(world).filter(slot => !projects.some(item => (item.lane || 'keep-0') === slot.key));
}
/** 挑一条能干这活的空队列：科技先走工匠区、其次主城营建；主城升级与矿点扩建只能走主城营建。 */
function pickLane(world, kind) {
    const free = freeLanes(world);
    const allow = slot => (slot.kinds || []).indexOf(kind) !== -1;
    if (kind === 'tech') {
        const shop = free.find(slot => slot.id === 'workshop' && allow(slot));
        if (shop) return shop;
        const build = free.find(slot => slot.id === 'keep' && allow(slot));
        if (build) return build;
        return free.find(allow) || null;
    }
    return free.find(slot => slot.id === 'keep' && allow(slot)) || free.find(allow) || null;
}
/** 国王令插一票：花一次国王令让一件在建工程立刻完工；费用开工时已扣，这里不再重复扣。 */
export function setTechPriority(world, id) {
    if (!world || world.mode !== 'campaign' || world.outcome) return '当前不能调整科技。';
    const node = techNodeFor(world, id);
    if (!node) return '请选择一项科技。';
    if (techDone(world, id)) return '这项科技已经完成。';
    if (world.develop.preferredTech === id) return '这项科技已经在优先安排。';
    if (developProjects(world.develop).some(item => item.id === id)) return '这项科技已在施工，不用再花国王令。';
    if (world.kingOrders <= 0) return '国王令已经用完。';
    world.kingOrders--; world.stats.orders++; world.develop.preferredTech = id;
    logEvent(world, 'order', '指定科技优先：' + node.name);
    world.feedback = '国王令：优先安排' + node.name + '，仍须满足前置和资源，不打断在建工程。';
    return '';
}

export function rushDevelop(world) {
    if (!world || world.mode !== 'campaign' || !world.develop) return '不在战役中';
    if (world.outcome) return '这一局已经结束';
    const projects = developProjects(world.develop);
    if (!projects.length) return '现在没有在建工程，插一票用不上';
    if ((world.kingOrders || 0) <= 0) return '国王令已经用完了';
    let pick = 0;
    projects.forEach((item, index) => { if (item.remaining < projects[pick].remaining) pick = index; });
    const project = projects.splice(pick, 1)[0];
    world.kingOrders -= 1;
    world.stats.orders = (world.stats.orders || 0) + 1;
    completeDevelop(world, project);
    world.feedback = '国王令插一票：' + project.name + ' 立刻完工。' + (world.develop.note ? world.develop.note + '。' : '');
    logEvent(world, 'order', '国王令插一票，' + project.name + ' 立刻完工');
    setLedger(world, '国王令插一票', project.name + ' 立刻完工', '国王令还剩 ' + world.kingOrders + ' 次');
    return '';
}
/** 手动退单：取消一件在建工程，按开工时付的原价全额退回，进度作废；退完城主会按当前优先序重新排。 */
export function cancelDevelop(world, id) {
    if (!world || world.mode !== 'campaign' || !world.develop) return '不在战役中';
    if (world.outcome) return '这一局已经结束';
    const projects = developProjects(world.develop);
    if (!projects.length) return '现在没有在建工程，没有可退的单';
    let pick = projects.length - 1;
    if (id) {
        const index = projects.findIndex(item => item.id === id);
        if (index === -1) return '这件工程现在不在建';
        pick = index;
    }
    const project = projects.splice(pick, 1)[0];
    const cost = project.cost || {};
    const back = costParts(cost);
    refundResources(world, cost);
    world.stats.cancelled = (world.stats.cancelled || 0) + 1;
    const refund = world.stats.refunded || (world.stats.refunded = {});
    RESOURCE_KINDS.forEach(kind => { if (cost[kind]) refund[kind] = (refund[kind] || 0) + cost[kind]; });
    world.develop.pending = null;
    world.develop.note = '已退单' + project.name + (back ? '，退回 ' + back : '');
    world.feedback = '手动退单：取消' + project.name + '（进度作废）' + (back ? '，退回 ' + back : '') + '，城主会按优先序重新排。';
    logEvent(world, 'develop', '手动退单，取消' + project.name + (back ? '并退回 ' + back : ''));
    setLedger(world, '手动退单', '已取消' + project.name + (back ? '，退回 ' + back : ''), '不吞订单，按当前优先序重排');
    return '';
}
/** 手动退单：取消一条已付款的训练订单，按兵种原价退回，不扣单位也不留空单。 */
export function cancelTraining(world, index) {
    if (!world || world.mode !== 'campaign') return '不在战役中';
    if (world.outcome) return '这一局已经结束';
    const queue = world.training || [];
    if (!queue.length) return '现在没有训练订单，没有可退的单';
    let pick = index === undefined || index === null ? queue.length - 1 : Number(index);
    if (!(pick >= 0) || pick >= queue.length) pick = queue.length - 1;
    const item = queue.splice(pick, 1)[0];
    const type = factionUnits(world)[item.kind] || {};
    const cost = item.paidCost || type.cost || {};
    const back = costParts(cost);
    refundResources(world, cost);
    if (item.corpsesPaid > 0) world.corpseStock = (Number(world.corpseStock) || 0) + item.corpsesPaid;
    world.stats.cancelled = (world.stats.cancelled || 0) + 1;
    world.stats.cancelTraining = (world.stats.cancelTraining || 0) + 1;
    const refund = world.stats.refunded || (world.stats.refunded = {});
    RESOURCE_KINDS.forEach(kind => { if (cost[kind]) refund[kind] = (refund[kind] || 0) + cost[kind]; });
    const name = type.name || item.kind;
    world.feedback = '手动退单：取消训练' + name + (back ? '，退回 ' + back : '') + '。';
    logEvent(world, 'train', '手动退单，取消训练' + name + (back ? '并退回 ' + back : ''));
    return '';
}

function nextLineByPlan(world, reserved) {
    const dev = world.develop;
    const planned = id => techDone(world, id) || (reserved || []).indexOf(id) !== -1;
    // 排序统一走共享 developCore：非均衡按纲领顺序（缺省顺序在共享模块），均衡按“剩余未计划节点最多”（战役口径）。
    const lines = orderTechLines(world, dev.plan, { planned, balance: 'remaining' });
    for (const line of lines) {
        if ((line.nodes || []).some(node => !planned(node.id))) return line;
    }
    return null;
}

function keepTarget(world) {
    const upgrade = keepUpgradesFor(world).find(item => item.level === world.develop.keepLevel + 1);
    if (!upgrade) return null;
    return { kind: 'keep', id: 'keep-' + upgrade.level, name: '主城 ' + upgrade.level + ' 级', cost: upgrade.cost, seconds: upgrade.seconds, brief: upgrade.brief };
}

/**
 * P6 精修第二件：兵种升级Ⅰ。主城升到 3 级才排；走主城营建位，一次投入给全部兵种提一档。
 * 主城已满级时主城升级候选为空，它自然接在精修位上。
 */
function unitUpgradeTarget(world) {
    const dev = world.develop;
    if (!dev) return null;
    const done = Math.max(0, Math.floor(Number(dev.unitUpgrade) || 0));
    const step = UNIT_UPGRADE_RULES.steps[done];
    if (!step) return null;
    if ((dev.keepLevel || 1) < step.minKeepLevel) return null;
    const projects = developProjects(dev);
    if (projects.some(item => item.id === step.id)) return null;
    return {
        tier: 'P6', kind: 'upgrade', id: step.id, name: step.name,
        cost: step.cost, seconds: step.seconds, brief: step.brief, tierName: step.tier,
    };
}

/**
 * P5 分基地投资：占下的分点（矿点、林场、关隘）各投自己的工程。
 * 只要分点在自己手里、主城过了这一格的阶段要求、资源达到成本 1.5 倍（付掉还留一半）才动手；
 * 能力只在真建成后生效，没建成前什么都不变。
 */
function subBaseWorkDone(world, kind) {
    const dev = world.develop || {};
    if (kind === 'mine' && dev.subBase && dev.subBase.done) return true;
    return Boolean(dev.subBaseWorks && dev.subBaseWorks[kind] && dev.subBaseWorks[kind].done);
}
function subBaseTargets(world) {
    const dev = world.develop;
    if (!dev) return [];
    const projects = developProjects(dev);
    const list = [];
    SUBBASE_WORKS.forEach(work => {
        if (!pointPostOwned(world, work.kind)) return;
        if (subBaseWorkDone(world, work.kind)) return;
        if (projects.some(item => item.id === work.id)) return;
        if ((dev.keepLevel || 1) < work.minKeepLevel) return;
        const cost = work.cost;
        // 盈余门槛：付掉成本后还要留下成本的一半，避免为了投资把补兵的钱花光。
        const enough = RESOURCE_KINDS.every(kind => aiSpendable(world, kind) >= Math.ceil((cost[kind] || 0) * work.surplus));
        if (!enough) return;
        list.push({ tier: 'P5', kind: 'subbase', postKind: work.kind, id: work.id, name: work.name, cost, seconds: work.seconds, brief: work.brief });
    });
    return list;
}

function pointBuildEffectText(kind, choice) {
    const post = pointGuardPost(kind);
    if (choice === 'tower') return '分点 ' + POINT_BUILD_RULES.towerRange + ' 像素内的敌兵会被自动射击（' + POINT_BUILD_RULES.towerDamage + ' 伤害 / ' + POINT_BUILD_RULES.towerInterval + ' 秒）';
    if (choice === 'barracks') return '守备上限提到 ' + ((post ? post.max : 4) + POINT_BUILD_RULES.barracksCapBonus) + ' 名，本地招兵按主城同价';
    return '分点 ' + POINT_BUILD_RULES.barricadeRadius + ' 像素内的敌军行军 ×' + POINT_BUILD_RULES.barricadeSlow;
}

/** 分点箭塔：落一座真的会射击的塔，位置在分点旁的可站空地（不改寻路与碰撞）。 */
function placePointTower(world, kind) {
    const point = findStructure(world, kind);
    if (!point || !point.alive) return null;
    const id = 'pointTower-' + kind;
    const existing = world.structures.find(item => item.id === id);
    if (existing && existing.alive) return existing;
    const spot = walkableSpot(world, point.x + 118, point.y - 64);
    const tower = {
        id, kind: 'pointTower', postKind: kind, team: 'player', x: spot.x, y: spot.y,
        w: 74, h: 118, hp: 480, maxHp: 480, radius: 46, alive: true, hurtTime: 0, capture: 0, cooldown: 0,
    };
    applyFactionTowerHp(world, tower);
    world.structures.push(tower);
    return tower;
}
/** 兵营 / 拒马：分点旁落一个可辨识的工程标记，只做标记，不改寻路与碰撞。 */
function placePointMarker(world, kind, choice) {
    const point = findStructure(world, kind);
    if (!point || !point.alive) return null;
    const id = (choice === 'barracks' ? 'pointBarracks-' : 'pointBarricade-') + kind;
    const existing = world.structures.find(item => item.id === id);
    if (existing && existing.alive) return existing;
    const spot = walkableSpot(world, point.x - 112, point.y + 58);
    const marker = {
        id, kind: choice === 'barracks' ? 'pointBarracks' : 'pointBarricade', postKind: kind, team: 'player',
        x: spot.x, y: spot.y, w: 84, h: 76, hp: 320, maxHp: 320, radius: 38, alive: true, hurtTime: 0, capture: 0, cooldown: 0,
    };
    world.structures.push(marker);
    return marker;
}

/**
 * R5-3 分点建筑偏好：P5 候选——玩家在占下的分点上选好工事，城主按同一套条件动工：
 * 分点在自己手里、主城过了阶段目标、资源达到成本 1.5 倍（付掉还留一半），占主城营建位。
 */
function pointBuildTargets(world) {
    const dev = world.develop;
    if (!dev) return [];
    const projects = developProjects(dev);
    const builds = dev.pointBuilds || {};
    const list = [];
    POINT_GUARD_RULES.posts.forEach(post => {
        const entry = builds[post.kind];
        if (!entry || entry.done) return;
        const choice = pointBuildChoice(entry.choice);
        if (!choice) return;
        if (!pointPostOwned(world, post.kind)) return;
        const id = 'pointbuild-' + post.kind + '-' + choice.id;
        if (projects.some(item => item.id === id)) return;
        if ((dev.keepLevel || 1) < POINT_BUILD_RULES.minKeepLevel) return;
        const cost = choice.id === 'tower' ? scaledTowerCost(world, choice.cost) : choice.cost;
        const enough = RESOURCE_KINDS.every(kind => aiSpendable(world, kind) >= Math.ceil((cost[kind] || 0) * POINT_BUILD_RULES.surplus));
        if (!enough) return;
        list.push({ tier: 'P5', kind: 'pointbuild', postKind: post.kind, choice: choice.id, id, name: post.short + choice.name, cost, seconds: choice.seconds, brief: choice.brief });
    });
    return list;
}

/** 分点工事读数：每个占下的分点报自己选的工事、还差多少、在建还是建成。 */
function pointBuildInfo(world) {
    const dev = world.develop || {};
    const projects = developProjects(dev);
    const builds = dev.pointBuilds || {};
    const e = world.economy || {};
    const parts = {};
    const lines = [];
    POINT_GUARD_RULES.posts.forEach(post => {
        const owned = pointPostOwned(world, post.kind);
        const entry = builds[post.kind] || null;
        const choice = entry ? pointBuildChoice(entry.choice) : null;
        const building = projects.find(item => item.kind === 'pointbuild' && item.postKind === post.kind) || null;
        const done = Boolean(entry && entry.done && choice && owned);
        let text = '';
        if (!owned) {
            text = '';
        } else if (!choice) {
            text = post.short + '工事未选：点「箭塔」「兵营」「拒马」选一座，城主出资源建（建成才生效）';
        } else if (done) {
            text = post.short + choice.name + '已建成（' + pointBuildEffectText(post.kind, choice.id) + '）';
        } else if (building) {
            text = post.short + '正在建' + choice.name + '（还 ' + Math.max(1, Math.ceil(building.remaining)) + ' 秒）';
        } else if ((dev.keepLevel || 1) < POINT_BUILD_RULES.minKeepLevel) {
            text = post.short + '已选「' + choice.name + '」 · 主城升到 ' + POINT_BUILD_RULES.minKeepLevel + ' 级后才动工（' + costParts(choice.cost) + '，' + choice.seconds + ' 秒）';
        } else if (entry && entry.done && !owned) {
            text = post.short + '不在手里，' + choice.name + '暂时失效（再占回来照样在）';
        } else if (citySpendPaused(world)) {
            text = post.short + '已选「' + choice.name + '」 · 城主暂停花费中，恢复后按资源开工';
        } else {
            const cost = choice.id === 'tower' ? scaledTowerCost(world, choice.cost) : choice.cost;
            const required = {};
            RESOURCE_KINDS.forEach(kind => { required[kind] = Math.ceil((cost[kind] || 0) * POINT_BUILD_RULES.surplus); });
            const need = {};
            RESOURCE_KINDS.forEach(kind => { need[kind] = Math.max(0, required[kind] - aiSpendable(world, kind)); });
            const short = RESOURCE_KINDS.filter(kind => need[kind] > 0);
            const locked = reserveBlocks(world, required);
            let etaSeconds = null;
            if (short.length && !locked) {
                const t = Math.max(1, world.elapsed || 0);
                const rate = { gold: (e.deliveredGold || 0) / t, wood: (e.deliveredWood || 0) / t, stone: (e.deliveredStone || 0) / t };
                let worst = 0, ok = true;
                short.forEach(kind => {
                    const r = rate[kind] || 0;
                    if (!(r > 0)) { ok = false; return; }
                    worst = Math.max(worst, need[kind] / r);
                });
                if (ok && worst > 0) etaSeconds = Math.ceil(worst);
            }
            if (short.length) text = post.short + '已选「' + choice.name + '」 · 还差 ' + short.map(kind => need[kind] + ' ' + RESOURCE_NAMES[kind]).join(' / ') + (locked ? '（城主储备线锁定）' : etaSeconds ? '，按本局入库速度约 ' + etaSeconds + ' 秒后动工' : '，入库还不够快，暂估不出动工时间');
            else text = post.short + '已选「' + choice.name + '」 · 资源够了，城主马上动工（' + costParts(cost) + '，' + choice.seconds + ' 秒）';
        }
        parts[post.kind] = {
            owned, choice: choice ? choice.id : '', done, building: Boolean(building),
            remaining: building ? building.remaining : 0, total: building ? building.total || 0 : 0, text,
        };
        if (owned) lines.push(text);
    });
    // 被拒马拖慢的敌军：只数当前真的落在某个建成拒马圈里的敌兵，不按概率估。
    const slowed = (world.enemies || []).filter(enemy => enemy.alive && campaignEnemyVisible(world, enemy) && pointSlowMul(world, enemy.x, enemy.y) < 1).length;
    const ownedCount = POINT_GUARD_RULES.posts.filter(post => pointPostOwned(world, post.kind)).length;
    return {
        parts, lines, slowed, owned: ownedCount,
        text: lines.length ? '分点工事：' + lines.join(' · ') : '分点工事：还没有分基地（占下点位后才能选工事）',
    };
}

/** 分基地投资读数：每个占下的分点各报自己的状态——等主城、还差多少、在建、已建成。 */
function subBaseInfo(world) {
    const dev = world.develop || {};
    const config = (world.economy && world.economy.config) || {};
    const projects = developProjects(dev);
    const spendable = kind => aiSpendable(world, kind);
    const e = world.economy || {};
    const parts = {};
    const lines = [];
    SUBBASE_WORKS.forEach(work => {
        const owned = pointPostOwned(world, work.kind);
        const done = subBaseWorkDone(world, work.kind);
        const building = projects.some(item => item.id === work.id);
        const name = (pointGuardPost(work.kind) || {}).short || work.kind;
        const cost = work.cost;
        const required = {};
        RESOURCE_KINDS.forEach(kind => { required[kind] = Math.ceil((cost[kind] || 0) * work.surplus); });
        const need = {};
        RESOURCE_KINDS.forEach(kind => { need[kind] = Math.max(0, required[kind] - spendable(kind)); });
        const short = RESOURCE_KINDS.filter(kind => need[kind] > 0);
        const locked = reserveBlocks(world, required);
        let etaSeconds = null;
        if (owned && !done && !building && short.length && !locked) {
            // 开工预计按本局真实入库速度折算，不拍固定值；没运回过就说估不出。
            const t = Math.max(1, world.elapsed || 0);
            const rate = { gold: (e.deliveredGold || 0) / t, wood: (e.deliveredWood || 0) / t };
            let worst = 0, ok = true;
            short.forEach(kind => {
                const r = rate[kind] || 0;
                if (!(r > 0)) { ok = false; return; }
                worst = Math.max(worst, need[kind] / r);
            });
            if (ok && worst > 0) etaSeconds = Math.ceil(worst);
        }
        const payback = work.id === SUBBASE_RULES.id && owned && !done && !building ? subBasePayback(world, SUBBASE_RULES.extraSlots, cost.gold) : null;
        const paybackText = payback ? ' · 约 ' + payback.seconds + ' 秒回本' : '';
        const verb = work.id === SUBBASE_RULES.id ? '扩建' : '施工';
        let text;
        if (done) {
            if (work.id === SUBBASE_RULES.id) text = name + '已扩建（外矿容纳 ' + (config.outerMineSlots || 0) + ' 人，每袋金币 +' + Math.round((config.mineBonus || 0) * 100) + '%）';
            else if (work.id === 'lumber-expand') text = name + '已扩建（每趟木材 +' + Math.round((config.lumberBonus || 0) * 100) + '%）';
            else text = name + '工事已修（之后出动的敌军行军 -' + Math.round((1 - PASS_RULES.enemySpeedMul * PASS_RULES.worksMul) * 100) + '%）';
        } else if (building) {
            const item = projects.find(entry => entry.id === work.id);
            text = name + '正在' + verb + '（还 ' + Math.max(1, Math.ceil(item.remaining)) + ' 秒）';
        } else if (!owned) {
            text = '';
        } else if ((dev.keepLevel || 1) < work.minKeepLevel) {
            text = name + '已占 · 主城升到 ' + work.minKeepLevel + ' 级后才投「' + work.name + '」（' + costParts(cost) + '，' + work.seconds + ' 秒）';
        } else if (citySpendPaused(world)) {
            text = name + '已占 · 城主暂停花费中，恢复后按资源' + verb + '（' + work.name + '）';
        } else if (short.length) {
            text = name + '已占 · 投「' + work.name + '」还差 ' + short.map(kind => need[kind] + ' ' + RESOURCE_NAMES[kind]).join(' / ') + (locked ? '（城主储备线锁定）' : etaSeconds ? '，按本局入库速度约 ' + etaSeconds + ' 秒后开工' : '，入库还不够快，暂估不出开工时间') + paybackText;
        } else {
            text = name + '已占 · 盈余够了，城主马上' + verb + '（' + work.name + '：' + costParts(cost) + '，' + work.seconds + ' 秒' + paybackText + '）';
        }
        parts[work.kind] = { owned, done, building, text, need, short, etaSeconds, payback };
        // 面板只写占下（或在建、已建）的分点；没占下的不报。
        if (owned || done || building) lines.push(text);
    });
    const text = lines.length ? '分基地：' + lines.join(' · ') : '分基地：还没有分基地（派部队占下点位，城主才会按盈余投资）';
    // 旧读数（state/done/eta/payback）仍报矿点这一份，面板与既有验收读同一份。
    const minePart = parts.mine || { owned: false, done: false, building: false, need: {}, short: [], etaSeconds: null, payback: null };
    const levelLow = (dev.keepLevel || 1) < SUBBASE_RULES.minKeepLevel;
    const state = !minePart.owned ? 'none' : minePart.done ? 'done' : minePart.building ? 'building' : levelLow ? 'owned' : (minePart.short || []).length ? 'saving' : 'ready';
    return {
        owned: minePart.owned, done: minePart.done, building: minePart.building,
        state, text, need: minePart.need, short: minePart.short, etaSeconds: minePart.etaSeconds, payback: minePart.payback, parts,
    };
}

/** 下一批工程候选，按七级优先序排好：P3 纲领前置 → P5 分基地投资 → P6 升级精修（主城升级）；已在做的会自动跳过。 */
function nextDevelopTarget(world) {
    const dev = world.develop;
    const projects = developProjects(dev);
    const reserved = projects.map(item => item.id);
    const techBusy = projects.filter(item => item.kind !== 'keep').length;
    const keep = keepTarget(world);
    const keepFree = keep && reserved.indexOf(keep.id) === -1;
    // 玩家亲自选的分点工事排在同级投资前面：选了就先建它，其余按原序。
    const sub = pointBuildTargets(world).concat(subBaseTargets(world));
    const keepDue = keepFree && dev.done.length + techBusy >= dev.keepLevel;
    const wantedLine = dev.preferredTech && techLinesFor(world).find(item => (item.nodes || []).some(node => node.id === dev.preferredTech));
    const line = wantedLine || nextLineByPlan(world, reserved);
    const node = line ? line.nodes.find(item => !techDone(world, item.id) && reserved.indexOf(item.id) === -1) : null;
    const tech = node ? { tier: 'P3', kind: 'tech', id: node.id, name: node.name, cost: node.cost, seconds: node.seconds, brief: node.brief, line: line.name } : null;
    const list = [];
    // 主城 2 级起有两条建造位（工匠区只做科技、主城营建做土建）：这时先把分基地工事排给主城营建位，
    // 科技照旧走工匠区，两条线并行不互相挤；只有一条位时仍按 P3 科技 → P5 分基地投资 → P6 精修。
    const parallelLanes = (dev.keepLevel || 1) >= 2;
    if (keepDue) {
        // 该升主城时先看分基地值不值得投：P5 排在 P6 精修前面，盈余不够就退回攒主城。
        sub.forEach(item => list.push(item));
        if (keep) list.push(Object.assign({ tier: 'P6' }, keep));
    } else if (parallelLanes) {
        sub.forEach(item => list.push(item));
        if (tech) list.push(tech);
        if (!tech && keepFree && keep) list.push(Object.assign({ tier: 'P6' }, keep));
    } else {
        if (tech) list.push(tech);
        sub.forEach(item => list.push(item));
        if (!tech && keepFree && keep) list.push(Object.assign({ tier: 'P6' }, keep));
    }
    if (dev.preferredTech && tech && !reserved.includes(tech.id)) {
        const index = list.findIndex(item => item.id === tech.id);
        if (index >= 0) list.splice(index, 1);
        list.unshift(tech);
    }
    // R4 余项：主城 3 级后，P6 精修里再加一件「兵种升级Ⅰ」，排在主城升级之后。
    const unitUpgrade = unitUpgradeTarget(world);
    if (unitUpgrade) list.push(unitUpgrade);
    return list;
}

export function markDevelopDone(world, id, name, silent) {
    const dev = world.develop;
    if (dev.done.indexOf(id) !== -1) return;
    dev.done.push(id);
    if (dev.preferredTech === id) dev.preferredTech = '';
    applyDevelopEffect(world, id);
    const node = techNodeFor(world, id);
    dev.note = name + '已完成' + (node ? '：' + node.brief : '');
    if (!silent) {
        world.stats.built++;
        logEvent(world, 'develop', name + '完成');
        world.feedback = name + '完成：' + (node ? node.brief : '') + '。';
    }
}

function settlementSpecOf(world, kind) {
    const buildings = settlementBuildingsFor(world);
    return Object.keys(buildings).map(id => buildings[id]).find(spec => spec.kind === kind) || null;
}

// 聚落落点：以王城为中心按内/中/外三层环布点，避开地形与已落建筑；同环错开角度，不再写死偏移。
function settlementSpot(world, spec, angleDeg, radius) {
    const keep = findStructure(world, 'keep');
    if (!keep || !world.map) return null;
    const baseAngle = angleDeg * Math.PI / 180;
    const pad = (spec.radius || 46) + 16;
    const fits = (x, y) => {
        if (x < pad || y < pad || x > world.map.width - pad || y > world.map.height - pad) return false;
        if (!campaignCanWalk(world, x, y)) return false;
        for (const item of world.structures) {
            if (!item.alive && !item.rubble) continue;
            const gap = Math.hypot(x - item.x, y - item.y);
            if (gap < (item.radius || 50) + (spec.radius || 46) + 18) return false;
        }
        return true;
    };
    const scales = [1, 0.86, 1.16];
    const offsets = [0, 20, -20, 42, -42, 68, -68, 104, -104, 145, -145, 180];
    for (const scale of scales) {
        for (const offset of offsets) {
            const angle = baseAngle + offset * Math.PI / 180;
            const x = keep.x + Math.cos(angle) * radius * scale;
            const y = keep.y + Math.sin(angle) * radius * scale;
            if (fits(x, y)) return { x: Math.round(x), y: Math.round(y) };
        }
    }
    return null;
}

function settlementStructure(world, kind, spec, x, y, suffix) {
    const count = world.structures.filter(item => item.kind === kind).length + 1;
    return {
        id: kind + '-' + (suffix || count), kind, name: spec.name || kind, team: 'player', settlement: true,
        x, y, w: spec.w, h: spec.h, hp: spec.hp, maxHp: spec.hp, radius: spec.radius,
        alive: true, hurtTime: 0, capture: 0, cooldown: 0,
    };
}

/** 城内新建筑：带血量、血条，可被敌方拆毁；不改寻路与碰撞（地图碰撞仍是场景真源）。 */
function addBuilding(world, kind) {
    const keep = findStructure(world, 'keep');
    if (!keep) return;
    const spec = settlementSpecOf(world, kind);
    if (!spec) return;
    const ringRadii = settlementRingRadiiFor(world);
    const ring = ringRadii[spec.ring] || ringRadii.mid;
    const pieces = Math.max(1, Number(spec.count) || 1);
    const baseAngle = Number(spec.angle) || 0;
    let placed = 0;
    for (let i = 0; i < pieces; i++) {
        const angle = pieces > 1 ? baseAngle + i * (360 / pieces) : baseAngle;
        const spot = settlementSpot(world, spec, angle, ring);
        if (!spot) continue;
        const item = settlementStructure(world, kind, spec, spot.x, spot.y, pieces > 1 ? String(i + 1) : '');
        world.structures.push(item);
        placed++;
    }
    if (placed && world.map && world.terrain) world.terrain.structureRevision = (world.terrain.structureRevision || 0) + 1;
    return placed;
}

function applyDevelopEffect(world, id) {
    const keep = findStructure(world, 'keep');
    if (id === 'arms-1') {
        world.develop.slots = 2;
        addBuilding(world, 'barracks');
    } else if (id === 'arms-wader') {
        // 船坞：解锁涉水佣兵（两栖），王城旁落一座船坞（不改寻路与碰撞）。
        world.develop.dock = true;
        addBuilding(world, 'dock');
    } else if (id === 'arms-stable') {
        // 马廐：解锁游骑，王城旁落一座马廐（不改寻路与碰撞）。
        world.develop.stable = true;
        addBuilding(world, 'stable');
    } else if (id === 'arms-2') {
        // 已上场的兵一起变强，新兵按同一份额加成生成；王城旁落锻造铺。
        world.bonus.unitAttackMul = (world.bonus.unitAttackMul || 0) + 0.15;
        world.allies.forEach(unit => { if (unit.alive && unit.kind !== 'worker') unit.attack *= 1.15; });
        addBuilding(world, 'forge');
    } else if (id === 'arms-3') {
        world.bonus.heroAttackMul = (world.bonus.heroAttackMul || 0) + 0.12;
        if (world.combatConfig) world.combatConfig.heroAttack *= 1.12;
        addBuilding(world, 'banner');
    } else if (id === 'defense-1') {
        placeTower(world);
    } else if (id === 'defense-2') {
        if (keep) {
            keep.maxHp = Math.round(keep.maxHp * 1.25);
            keep.hp = Math.min(keep.maxHp, Math.round(keep.hp * 1.25));
        }
        addBuilding(world, 'wall');
    } else if (id === 'defense-3') {
        world.develop.repair = true;
        addBuilding(world, 'repairShop');
    } else if (id === 'economy-1') {
        world.workerCap = Math.min(12, world.workerCap + 2);
        addBuilding(world, 'house');
    } else if (id === 'economy-2') {
        if (world.economy && world.economy.config) world.economy.config.goldLoad = Math.max(1, Math.round(world.economy.config.goldLoad * 1.15));
        addBuilding(world, 'taxOffice');
    } else if (id === 'economy-3') {
        // 粮仓：每趟运回的口粮 +25%，只加到口粮上，不隔空增强其它货物。
        if (world.economy && world.economy.config) world.economy.config.foodLoad = Math.max(1, Math.round(world.economy.config.foodLoad * 1.25));
        addBuilding(world, 'granary');
    } else {
        // 新阵营科技节点：没有铁冠专属数值分支时，若本族 settlement 表里有这个科技 id，就落成对应建筑。
        // 兵种解锁走 unit.unlock → techDone（通用）；纯数值增益效果仍待下一轮声明式 effect（见遗留项）。
        const spec = settlementBuildingsFor(world)[id];
        if (spec && spec.kind) addBuilding(world, spec.kind);
    }
}

function completeDevelop(world, project) {
    const dev = world.develop;
    if (project.kind === 'pointbuild') {
        // R5-3 分点建筑偏好：工事只在建成这一秒生效；分点不在手里先记在点位上，再占回来继续生效。
        const post = pointGuardPost(project.postKind);
        const choice = pointBuildChoice(project.choice);
        if (!post || !choice) return;
        const at = Math.round(world.elapsed || 0);
        dev.pointBuilds = Object.assign({}, dev.pointBuilds, { [post.kind]: { choice: choice.id, done: true, at } });
        if (choice.id === 'tower') placePointTower(world, post.kind);
        else placePointMarker(world, post.kind, choice.id);
        dev.note = post.short + choice.name + '建成：' + pointBuildEffectText(post.kind, choice.id);
        world.feedback = post.short + choice.name + '建成：' + pointBuildEffectText(post.kind, choice.id) + '。';
        logEvent(world, 'develop', post.short + choice.name + '建成');
        world.stats.built++;
        noteFortifyBuildComplete(world, post.kind);
        return;
    }
    if (project.kind === 'subbase') {
        // P5 分基地投资：按工程 id 落到对应分点，能力只在建成这里才生效（没建成前什么都没变）。
        const work = subBaseWork(project.id) || SUBBASE_WORKS[0];
        const config = world.economy && world.economy.config;
        const at = Math.round(world.elapsed || 0);
        dev.subBaseWorks = Object.assign({}, dev.subBaseWorks, { [work.kind]: { done: true, at, id: work.id } });
        if (work.id === SUBBASE_RULES.id) {
            if (config) {
                config.outerMineSlots = Math.min(12, (config.outerMineSlots || 0) + SUBBASE_RULES.extraSlots);
                config.mineBonus = (config.mineBonus || 0) + SUBBASE_RULES.bonusAdd;
            }
            dev.subBase = { done: true, at };
            dev.note = '矿点扩建完成：外矿容纳 ' + ((config && config.outerMineSlots) || 0) + ' 人、每袋金币 +' + Math.round(((config && config.mineBonus) || 0) * 100) + '%';
            world.feedback = '矿点扩建完成：外矿能多留工人，每袋金币也更值钱。';
            logEvent(world, 'develop', '矿点扩建完成，外矿每袋金币 +' + Math.round(((config && config.mineBonus) || 0) * 100) + '%');
        } else if (work.id === 'lumber-expand') {
            if (config) config.lumberBonus = Math.min(2, (config.lumberBonus || 0) + LUMBER_RULES.worksAdd);
            dev.note = '林场扩建完成：每趟木材 +' + Math.round(((config && config.lumberBonus) || 0) * 100) + '%';
            world.feedback = '林场扩建完成：每趟木材 +' + Math.round(((config && config.lumberBonus) || 0) * 100) + '%，仍要工人真砍真背。';
            logEvent(world, 'develop', '林场扩建完成，每趟木材 +' + Math.round(((config && config.lumberBonus) || 0) * 100) + '%');
        } else if (work.id === 'pass-works') {
            dev.note = '关隘工事完成：之后出动的敌军行军 -' + Math.round((1 - PASS_RULES.enemySpeedMul * PASS_RULES.worksMul) * 100) + '%';
            world.feedback = '关隘工事完成：之后出动的敌军走得更慢，守城更从容。';
            logEvent(world, 'develop', '关隘工事完成，敌军行军再慢 ' + Math.round((1 - PASS_RULES.worksMul) * 100) + '%');
        }
        world.stats.built++;
        return;
    }
    if (project.kind === 'upgrade') {
        // 二阶进阶（老兵 → 精锐）：只在这一秒生效——已在场的兵立刻涨，新兵走同一份 bonus 按新档生成。
        const done = Math.max(0, Math.floor(Number(dev.unitUpgrade) || 0));
        const step = UNIT_UPGRADE_RULES.steps[done] || UNIT_UPGRADE_RULES;
        dev.unitUpgrade = done + 1;
        world.bonus.unitAttackMul = (world.bonus.unitAttackMul || 0) + step.attackMul;
        world.bonus.unitHealthMul = (world.bonus.unitHealthMul || 0) + step.healthMul;
        (world.allies || []).forEach(unit => {
            if (!unit.alive || unit.kind === 'worker') return;
            unit.attack *= 1 + step.attackMul;
            unit.maxHp *= 1 + step.healthMul;
            unit.hp = Math.min(unit.maxHp, unit.hp * (1 + step.healthMul));
        });
        dev.note = step.name + '完成：' + step.brief;
        world.feedback = step.name + '完成：' + step.brief + '。';
        logEvent(world, 'develop', step.name + '完成：全部兵种生命 +' + Math.round(step.healthMul * 100) + '%、攻击 +' + Math.round(step.attackMul * 100) + '%');
        world.stats.built++;
        return;
    }
    if (project.kind === 'keep') {
        const upgrade = keepUpgradesFor(world).find(item => item.level === dev.keepLevel + 1);
        dev.keepLevel += 1;
        world.cap = (upgrade ? upgrade.cap : world.cap) + ((world.bonus && world.bonus.capBonus) || 0);
        const keep = findStructure(world, 'keep');
        if (keep) {
            keep.maxHp = Math.round(keep.maxHp * 1.15);
            keep.hp = Math.min(keep.maxHp, Math.round(keep.hp * 1.15));
        }
        dev.note = '主城升到 ' + dev.keepLevel + ' 级：编制上限 ' + world.cap + ' 名';
        world.feedback = '主城升到 ' + dev.keepLevel + ' 级，编制上限提高到 ' + world.cap + ' 名。';
        logEvent(world, 'develop', '主城升到 ' + dev.keepLevel + ' 级，编制上限 ' + world.cap);
        world.stats.built++;
        return;
    }
    markDevelopDone(world, project.id, project.name, false);
}

function updateDevelop(world, dt) {
    const dev = world.develop;
    if (!dev) return;
    // 修补队：王城附近没敌人时缓慢自修，打起来就停。
    if (dev.repair) {
        const keep = findStructure(world, 'keep');
        if (keep && keep.alive && keep.hp < keep.maxHp && !enemyNear(world, keep.x, keep.y, 320)) {
            keep.hp = Math.min(keep.maxHp, keep.hp + keep.maxHp * 0.006 * dt);
        }
    }
    const projects = developProjects(dev);
    // 应急回防已取消：机动部队跟随英雄、营建队也不因王城遇袭停工，emergency 恒为 false。
    // 下面只保留旧局遗留 paused 状态的恢复兜底，不再主动暂停工程。
    const emergency = Boolean(world.ai && world.ai.defend);
    if (Boolean(dev.paused) !== emergency) {
        if (emergency && projects.length) {
            // 记下这次被应急抢占：从哪件工程手里抽人、当时还剩多少秒，恢复后补上暂停了多久。
            dev.lastPause = { name: projects.map(item => item.name).join('、'), at: Math.round(world.elapsed || 0), keep: Math.round(projects[0].remaining), seconds: 0 };
        } else if (!emergency && dev.lastPause && projects.length) {
            dev.lastPause.seconds = Math.max(1, Math.round((world.elapsed || 0) - dev.lastPause.at));
            world.feedback = '威胁解除，' + projects.map(item => item.name).join('、') + ' 继续施工（进度保留）。';
            logEvent(world, 'develop', '应急结束，' + projects.map(item => item.name).join('、') + ' 继续施工，进度保留');
        }
        dev.paused = emergency;
    }
    if (!projects.length) return;
    if (emergency) {
        dev.note = '王城遇袭，工程暂停（保留进度 · 还 ' + Math.max(1, Math.ceil(Math.min.apply(null, projects.map(item => item.remaining)))) + ' 秒）';
        return;
    }
    // 推进/完工出队统一走共享 developCore（战役按原队列顺序返回完工项）；dev.projects 由共享 helper 原地出队。
    // eps 传战役旧阈值 EPS（1e-6），与旧 `remaining <= EPS` 的完工过滤完全一致（共享默认 1e-9）。
    const finished = advanceDevelopProjects(projects, dt, { order: 'queue', eps: EPS });
    if (!finished.length) return;
    dev.project = null;
    // 同一帧里可能同时完工，逐件结算，不重复扣费。
    finished.forEach(item => completeDevelop(world, item));
}

/** 城主按建造位排下一批工程；返回 saving 表示手里没工程、正在攒资源，此时先不补兵。 */
function scheduleDevelop(world) {
    const dev = world.develop;
    if (!dev || world.outcome) return 'idle';
    world.subbaseInfo = subBaseInfo(world);
    const projects = developProjects(dev);
    // 队列（主城营建 / 工匠区）与在建工程一起给面板供数，主城升级后立即多开队列。
    dev.lanes = laneSlots(world);
    dev.lanesLocked = lockedLanes(world);
    // 箭塔已经手动建过时，城防第一格直接算完成，不重复扣费。
    const towerBuilt = findStructure(world, 'tower');
    if (towerBuilt && towerBuilt.alive && !techDone(world, 'defense-1')) markDevelopDone(world, 'defense-1', '箭塔', true);
    if ((world.elapsed || 0) < DEVELOP_RULES.startSeconds) {
        dev.pending = null;
        dev.note = '开局先补兵，' + Math.ceil(DEVELOP_RULES.startSeconds - (world.elapsed || 0)) + ' 秒后开始建设';
        return 'idle';
    }
    const limit = buildSlots(world);
    dev.buildSlots = limit;
    if (projects.length >= limit) {
        dev.pending = null;
        dev.note = '正在做 ' + projects.map(item => item.name + '（还 ' + Math.max(1, Math.ceil(item.remaining)) + ' 秒）').join('、');
        return 'building';
    }
    let saving = false;
    while (projects.length < limit) {
        const candidates = nextDevelopTarget(world);
        if (!candidates.length) {
            dev.pending = null;
            if (!projects.length) dev.note = '三条科技线都已完成';
            break;
        }
        // 按 P3 纲领前置 → P5 分基地投资 → P6 升级精修的次序，挑第一件“付得起又排得上空队列”的。
        const top = candidates[0];
        let target = null, lane = null;
        for (const item of candidates) {
            if (aiShortage(world, item.cost || {}).length) continue;
            const slot = pickLane(world, item.kind);
            if (!slot) continue;
            target = item; lane = slot; break;
        }
        dev.tier = (target || top).tier;
        if (!target && !pickLane(world, top.kind)) {
            // 队列还开着但只收别的活（例如工匠区不盖主城）：直接说等空位，不报成缺资源。
            dev.pending = { id: top.id, name: top.name, gold: 0, wood: 0, stone: 0, food: 0, text: '等主城营建空出来' };
            if (!projects.length) {
                dev.note = '等主城营建空出来再做' + top.name;
                setLedger(world, '正在等建造位', top.name + '要等主城营建做完手上的活', '空出来就开工');
                saving = true;
            } else {
                setLedger(world, '正在做 ' + projects.map(item => item.name).join('、'), '下一件' + top.name + '：等主城营建空出来', '空出来就开工');
            }
            break;
        }
        if (!target) {
            const cost = top.cost || {};
            const parts = aiShortage(world, cost);
            const locked = reserveBlocks(world, cost);
            const text = parts.join(' / ') + (locked ? '（城主储备线锁定）' : '');
            dev.pending = {
                id: top.id, name: top.name,
                gold: Math.max(0, (cost.gold || 0) - aiSpendable(world, 'gold')),
                wood: Math.max(0, (cost.wood || 0) - aiSpendable(world, 'wood')),
                stone: Math.max(0, (cost.stone || 0) - aiSpendable(world, 'stone')),
                food: Math.max(0, (cost.food || 0) - aiSpendable(world, 'food')),
                text,
            };
            if (!projects.length) {
                dev.note = (locked ? '城主储备线锁住，做不了' : '攒资源做') + top.name + '：' + text;
                setLedger(world, (locked ? '储备线锁住' : '正在攒资源做') + top.name, text, locked ? '调低城主储备线，或等收入越过线再开工' : '补齐后开工，做完再继续补兵');
                saving = true;
            } else {
                // 已经有工程在推进时不算“攒资源”，照常补兵；只把下一个空位差多少写清。
                setLedger(world, '正在做 ' + projects.map(item => item.name).join('、'), '下一件' + top.name + '：' + text, locked ? '储备线锁住，调低后才会开工' : '补齐后占用空的建造位');
            }
            break;
        }
        dev.pending = null;
        const paidCost = Object.assign({}, target.cost || {});
        aiPayResources(world, paidCost);
        // 记账：开工一共花掉多少，面板据此说清“退单退回原价、不会重复扣费”。
        const spent = world.stats.spent || (world.stats.spent = {});
        RESOURCE_KINDS.forEach(kind => { if (paidCost[kind]) spent[kind] = (spent[kind] || 0) + paidCost[kind]; });
        const verb = target.kind === 'keep' ? '升级' : target.kind === 'subbase' ? '扩建' : '建设';
        projects.push({ kind: target.kind, id: target.id, name: target.name, tier: target.tier, lane: lane.key, laneName: lane.name, cost: paidCost, remaining: target.seconds, total: target.seconds, brief: target.brief || '', postKind: target.postKind || '', choice: target.choice || '' });
        dev.note = lane.name + '正在' + verb + target.name + '（还 ' + Math.ceil(target.seconds) + ' 秒）';
        world.feedback = lane.name + '开始' + verb + target.name + (target.brief ? '：' + target.brief : '') + '。';
        logEvent(world, 'develop', lane.name + '开始' + verb + target.name);
        setLedger(world, '正在' + verb + target.name, lane.name + ' · 工期 ' + Math.round(target.seconds) + ' 秒', target.brief || '');
    }
    if (projects.length) {
        dev.project = null;
        dev.note = '正在做 ' + projects.map(item => item.name + '（还 ' + Math.max(1, Math.ceil(item.remaining)) + ' 秒）').join('、');
        return 'building';
    }
    return saving ? 'saving' : 'idle';
}

function updateAI(world, config, dt) {
    world.ai.timer -= dt;
    if (world.ai.timer > 0) return;
    world.ai.timer = Math.max(config.aiEvaluationSeconds, AI_INTERVAL);
    if (world.outcome) return;
    if (world.trial && world.trial.freezeEconomy) {
        setLedger(world, '试炼交战', '本关不可招兵或扩编', '击败试炼教官即胜');
        return;
    }
    const roles = countRoles(world);
    const guardTarget = clamp(world.quotas.guard, 0, world.cap);
    // R5-3 分点守备：各分点守备也吃同一份总编制，机动 = 总编制 − 王城守备 − 各分点守备。
    const postTargets = POINT_GUARD_RULES.posts.map(post => ({ post, target: pointGuardTarget(world, post.kind) }));
    const mobileTarget = Math.max(0, world.cap - guardTarget - postTargets.reduce((sum, item) => sum + item.target, 0));
    const keep = findStructure(world, 'keep');
    const threat = keep ? enemyNear(world, keep.x, keep.y, 420) : null;
    // 机动部队以跟随英雄 / 当前命令为主，不因王城遇袭被拉回；王城只保留玩家守备额度内的留守兵。
    // 遇袭仅作屏幕告警（边缘暗红闪烁 + 顶部红色提示），不调度任何部队、不改岗位。
    world.ai.homeAlarm = Boolean(threat);
    setConversion(world, 0, 0, '');

    if (roles.guard < guardTarget && roles.mobile > 0) {
        // 王城守备优先，但只从机动部队抽人：分点驻守兵只听玩家的「回归机动部队」，
        // 守备额度调高也不会把矿点、关隘、林场的驻军抽空。
        const pick = conversionCandidate(world, 'mobile', keep || world.hero);
        if (pick.unit && !pick.engaged) {
            pick.unit.role = 'guard';
            setLedger(world, '正在补守备', '编制里守备还不够', '继续补到 ' + guardTarget + ' 名');
            return;
        }
        const need = guardTarget - roles.guard;
        setConversion(world, need, 0, '机动部队正在交战');
        setLedger(world, '正在补守备', '机动部队还在交战，' + need + ' 名待转编', '脱离战斗后自动转守备');
        return;
    }
    if (roles.guard < guardTarget) {
        // 机动没人可调时不再动分点驻守，只记账；新兵到岗或玩家撤回分点驻守后自然补齐。
        setLedger(world, '正在补守备', '机动部队没人可调，分点驻守不动', '新兵到岗或撤回分点驻守后补到 ' + guardTarget + ' 名');
    }
    for (const item of postTargets) {
        const post = item.post;
        const target = item.target;
        const count = roles[post.role];
        if (count < target) {
            // 分点守备：从机动或超编的王城守备里抽人，占下分点后按额度逐名到位。
            const pointRef = findStructure(world, post.kind);
            const source = roles.mobile > 0 ? 'mobile' : roles.guard > guardTarget ? 'guard' : '';
            const pick = source ? conversionCandidate(world, source, pointRef || world.hero) : null;
            if (pick && pick.unit && !pick.engaged) {
                pick.unit.role = post.role;
                setLedger(world, '正在补' + post.name, post.name + '还差 ' + (target - count) + ' 名', '补到 ' + target + ' 名看着' + post.short);
                return;
            }
            const need = target - count;
            if (source) {
                const labelText = source === 'guard' ? '守备部队' : '机动部队';
                setConversion(world, 0, need, labelText + '正在交战');
                setLedger(world, '正在补' + post.name, labelText + '还在交战，' + need + ' 名待转编', '脱离战斗后自动转' + post.name);
                return;
            }
            // 额度比手上的兵多、编制里又没人可调：只记账，不把招工与发展一起拦死——新兵到岗后会自动补进该点。
            setLedger(world, '正在补' + post.name, '编制里没可调的人，把守备额度降下来', '守备 ' + guardTarget + ' 名 · ' + post.short + ' ' + target + ' 名');
        }
        if (count > target) {
            // 额度调低或分点失守：该点守备先并回守备与机动，不会凭空消失。
            const pick = conversionCandidate(world, post.role, keep || world.hero);
            if (pick.unit && !pick.engaged) {
                pick.unit.role = roles.guard < guardTarget ? 'guard' : 'mobile';
                if (!pointPostOwned(world, post.kind)) setLedger(world, '正在撤回' + post.name, post.short + '不在手里', post.name + '并回守备与机动');
                return;
            }
            const need = count - target;
            setConversion(world, 0, need, post.name + '正在交战');
            setLedger(world, '正在撤回' + post.name, post.name + '还在交战，' + need + ' 名待转编', '脱离战斗后并回守备与机动');
            return;
        }
    }
    if (roles.mobile < mobileTarget && roles.guard > guardTarget) {
        const pick = conversionCandidate(world, 'guard', world.hero);
        if (pick.unit && !pick.engaged) {
            pick.unit.role = 'mobile';
            setLedger(world, '正在抽调机动', '守备已够，机动缺口 ' + Math.max(0, mobileTarget - roles.mobile), world.command.label);
            return;
        }
        const need = mobileTarget - roles.mobile;
        setConversion(world, 0, need, '守备部队正在交战');
        setLedger(world, '正在抽调机动', '守备部队还在交战，' + need + ' 名待转编', '脱离战斗后自动转机动');
        return;
    }

    // 城主暂停花费：只停之后的新付费行为，在建工程/已付款订单照常推进；岗位转编已经在上方完成。
    if (citySpendPaused(world)) {
        const projects = world.develop ? developProjects(world.develop) : [];
        if (world.develop) {
            world.develop.pending = null;
            world.develop.note = projects.length
                ? '城主暂停花费：在建工程继续，暂停新开工'
                : '城主暂停花费：暂停自动训练/招工/发展';
        }
        setLedger(world, '城主暂停花费', projects.length ? '在建工程继续，新训练/招工/发展先停下' : '自动训练/招工/发展先停下', '在顶部「金库 → 城主储备」恢复');
        world.ai.eta = '暂停花费';
        return;
    }

    // P2 经济底盘：招工排在发展之前——攒资源期间也要先把工人补满，工人倒下后还能补回来。
    // 招工预算跟随派工需求：基础伐木＋家矿岗位＋已占领外矿岗位＋采石/收粮，不先招满再闲置。
    const demand = world.dispatch && world.dispatch.target > 0 ? world.dispatch.target : world.workerCap;
    const workerNeed = Math.min(world.workerCap, demand);
    if (roles.worker < workerNeed && aiAffordable(world, factionUnits(world).worker.cost)) {
        const blocked = train(world, 'worker');
        if (!blocked) {
            setLedger(world, '正在招工人', '缺 ' + Math.max(0, workerNeed - roles.worker) + ' 名', world.dispatch && world.dispatch.outerOwned ? '外矿已占领，补满采金工人' : '占下外矿后可再扩招');
            return;
        }
    }

    // P3 发展：城主按纲领排科技、建筑与主城升级；攒资源期间先不补兵，避免永远攒不够。
    if (scheduleDevelop(world) === 'saving') return;

    if (world.training.length < 2) {
        // 每兵种四档决定开工顺序；全设为“停”时不开工。
        const kind = chooseTrainKind(world);
        if (!kind) {
            setLedger(world, '训练已暂停', '本族可训练兵种都设为“停”', '把任一兵种调到低档就会继续开工');
            world.ai.eta = '训练已停，等你调档';
            return;
        }
        const blocked = train(world, kind);
        if (!blocked) {
            setLedger(world, '正在训练' + factionUnits(world)[kind].name, '队列有空位', '下一批继续' + factionUnits(world)[kind].name);
            world.ai.eta = estimateEta(world);
            return;
        }
        world.stats.blocked++;
        const trainCost = factionUnits(world)[kind].cost || {};
        const reason = blocked === '缺资源' ? (aiShortageText(world, trainCost) || blocked) : blocked;
        setLedger(world, '训练卡住了', reason, blocked === '缺资源'
            ? (reserveBlocks(world, trainCost) ? '调低城主储备线，或等收入越过线再开工' : '等采金伐木收粮补齐再开工')
            : '等编制腾出来');
        // 同一条卡点只记一次：按原因类别（去掉金额）去重，最多每 8 秒补一条，避免日报被缺金刷满。
        const blockKey = reason.replace(/[0-9.]+/g, '');
        if (world.ai.lastBlockedKey !== blockKey || (world.elapsed - (world.ai.lastBlockedAt || 0)) >= BLOCKED_LOG_GAP) {
            world.ai.lastBlockedKey = blockKey;
            world.ai.lastBlockedAt = world.elapsed;
            logEvent(world, 'blocked', '训练被卡：' + reason);
        }
        world.ai.eta = estimateEta(world, blocked, kind);
        return;
    }
    setLedger(world, '正在等训练完成', '队列已满', '出队列后继续补编');
    world.ai.eta = estimateEta(world);
}

function updateWaves(world) {
    const level=world.level, waves=world.waves;
    if (world.outcome || waves.startedAt === null) return;
    if (!waves.pending) {
        if (waves.index >= level.waves.at.length || world.elapsed < waves.nextAt) return;
        const index=waves.index, size=level.waves.sizes[index] || 2;
        const capture=world.objective.type === 'capture';
        const staged=capture ? findStructure(world,level.waves.stage || 'outpost') : null;
        const origin=(staged && staged.alive ? staged : null) || findStructure(world,'nest') || findStructure(world,'outpost');
        if (!origin) return;
        const mine=capture ? findStructure(world,'mine') : null;
        const raidKeep=capture ? Math.max(0,Math.min(size-1,level.waves.raidKeep || 0)) : 0;
        const mineAngles=[Math.PI*.9,Math.PI*1.15,Math.PI*.62,Math.PI*1.45];
        let mineSpawn=0;
        const entries=[];
        for (let i=0;i<size;i++) {
            const lane=tacticalLane(world,index,i), angle=i/size*Math.PI*2;
            const squad=capture ? (i<raidKeep ? 'keep' : '') : lane.squad;
            let spot;
            if (capture && mine && squad !== 'keep') {
                const a=mineAngles[mineSpawn++ % mineAngles.length];
                spot=walkableSpot(world,mine.x+Math.cos(a)*260,mine.y+Math.sin(a)*260);
            } else spot=walkableSpot(world,origin.x+Math.cos(angle)*240,origin.y+150+Math.sin(angle)*60);
            // 每波都带医疗兵与飞行兵：最后一只是医疗兵/飞行兵轮换，三只以上的波次另一只补上另一个。
            const kind = i === size - 1 ? (index % 2 === 0 ? 'medic' : 'flyer')
                : (size >= 3 && i === size - 2 ? (index % 2 === 0 ? 'flyer' : 'medic') : 'grunt');
            entries.push({x:spot.x,y:spot.y,kind,squad,route:capture?'':lane.route});
        }
        if (index === level.waves.at.length-1) {
            for (let i=0;i<(level.enemy.commanders || 0);i++) {
                const spot=walkableSpot(world,origin.x+240,origin.y+180+i*60);
                entries.push({x:spot.x,y:spot.y,kind:'commander',squad:'keep',route:'center'});
            }
        }
        waves.pending={index,entries,cursor:0,announced:false};
    }
    const pending=waves.pending;
    while (pending.cursor < pending.entries.length) {
        const spec=pending.entries[pending.cursor];
        const enemy=spawnEnemy(world,spec.x,spec.y,spec.kind,pending.index+1,spec.squad);
        if (!enemy) return; // 达到实体上限时保留未生成名单，绝不吞末波敌将。
        enemy.routeKey=spec.route; enemy.routeCursor=0;
        pending.cursor++; waves.spawned++;
        if (!pending.announced) {
            pending.announced=true;
            waves.index=pending.index+1;
            waves.nextAt=waves.index<level.waves.at.length ? waves.startedAt+level.waves.at[waves.index] : Infinity;
            const phase=announceTacticalWave(world,pending.index);
            world.feedback='第 '+waves.index+' 波：'+phase.name+'。'+phase.brief;
            logEvent(world,'wave',world.feedback);
        }
    }
    waves.pending=null;
}

function updateFog(world, dt) {
    world.fog.timer -= dt;
    if (world.fog.timer > 0) return;
    world.fog.timer = FOG_INTERVAL;
    refreshFog(world, false);
}

// R5-6 第六项：树干遮视。树挡在视线前面时，后面那格看不到——仍是同一份 fog.state，不另造视线表。
function nearbyTrees(world, x, y, radius) {
    const list = [];
    for (const tree of world.trees || []) {
        if (tree.chopped) continue;
        if (Math.hypot(tree.x - x, tree.y - y) > radius) continue;
        list.push(tree);
    }
    return list;
}


function markFog(world, x, y, baseRadiusCells, blockedSet) {
    const fog = world.fog;
    const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
    // 半径来自旧 48px 口径，按当前细格边长换算成细格数；高地加成与侦察眼半径也走同一口径。
    const r = Math.max(1, Math.ceil(baseRadiusCells * (fog.baseCell || fog.cell) / fog.cell));
    const trees = nearbyTrees(world, x, y, r * fog.cell + 120);
    // 视野源预过滤：本圆内任一格中心到 (x,y) 的距离 ≤ (r+1)*cell，AABB 离视野源比这更远的碰撞体
    // 不可能与任一视线相交，先筛掉；只做一次，避免每格遍历全量 colliders。结果与传全量 colliders 完全一致。
    const colliders = nearbyCampaignColliders(world, x, y, (r + 1) * fog.cell + 2);
    for (let gy = cy - r; gy <= cy + r; gy++) {
        if (gy < 0 || gy >= fog.rows) continue;
        for (let gx = cx - r; gx <= cx + r; gx++) {
            if (gx < 0 || gx >= fog.cols) continue;
            if ((gx - cx) * (gx - cx) + (gy - cy) * (gy - cy) > r * r) continue;
            const index = gy * fog.cols + gx;
            // 被树挡住就不点亮这一格，并记进被挡清单，面板直接报数。
            if (!campaignLineOfSight(world, x, y, (gx + 0.5) * fog.cell, (gy + 0.5) * fog.cell, trees, colliders)) {
                if (blockedSet) blockedSet.add(index);
                continue;
            }
            fog.state[index] = 2;
        }
    }
}

function refreshFog(world, initial) {
    const fog = world.fog;
    const state = fog.state;
    for (let i = 0; i < state.length; i++) if (state[i] === 2) state[i] = 1;
    if (initial) state.fill(0);
    const blockedSet = new Set();
    // R5-6 高度修正视野：站上高地的人多看几格，半径仍是同一份迷雾单位。
    if (!world.hero.down) markFog(world, world.hero.x, world.hero.y, fog.heroRadius + (highGround(world, world.hero.x, world.hero.y) ? FOG_RULES.highHeroBonus : 0), blockedSet);
    // 侦察眼：商店消耗品，限时点亮英雄周围大范围视野。
    if (world.scoutEye && world.scoutEye.remaining > 0) {
        // 侦察眼给的是像素半径，换算成旧 48px 口径格数后再由 markFog 统一换算，避免和常规半径两套口径。
        markFog(world, world.hero.x, world.hero.y, Math.ceil((world.scoutEye.radius || 900) / fog.baseCell), null);
    }
    for (const ally of world.allies) if (ally.alive && ally.hp > 0) {
        const scoutBonus = (ally.behavior === 'scout' || ally.unitRole === 'scout') ? (Number(world.bonus && world.bonus.scoutVisionBonus) || 0) : 0;
        const vision = fog.allyRadius + (Number(ally.visionBonus) || 0) + scoutBonus + (highGround(world, ally.x, ally.y) ? FOG_RULES.highAllyBonus : 0);
        markFog(world, ally.x, ally.y, vision, blockedSet);
    }
    if (world.escort && world.escort.alive && world.escort.hp > 0) {
        markFog(world, world.escort.x, world.escort.y, fog.allyRadius, blockedSet);
    }
    // 敌寨和中立点不是己方视野源，不能在夜袭开局把敌目标自动标成已探索。
    for (const item of world.structures) if (item.alive && item.team === 'player') markFog(world, item.x, item.y, fog.baseRadius + (highGround(world, item.x, item.y) ? FOG_RULES.highBaseBonus : 0), blockedSet);
    // 三态计数在这里一次算好，界面与小地图读数直接引用，不必每帧扫描整张迷雾表。
    let unknown = 0, seenCells = 0, visibleCells = 0;
    for (let i = 0; i < state.length; i++) {
        const value = state[i];
        if (value === 0) unknown++;
        else { seenCells++; if (value === 2) visibleCells++; }
    }
    fog.unknown = unknown; fog.seenCells = seenCells; fog.visibleCells = visibleCells;
    fog.version = (fog.version || 0) + 1;
    world.fog.blocked = blockedSet.size;
}

// 占点/遗迹/市场/佣兵营的己方在场人数统一走共享 capturePresence；增长/衰减/失守/队伍切换统一走共享 captureCore.stepPointCapture。
// 英雄靠近点位即可参与占领/搜索（倒地回城期间不计）；在场人数 = 英雄 1 + 范围内 isFieldCombatant 友军（含雇佣兵，排除工人/officer/倒地），边界 <= radius。
function updateCapture(world, dt) {
    const mine = findStructure(world, 'mine');
    if (!mine || !mine.alive) return;
    // 矿点口径：半径 180、速率 .08、失守归敌、敌方边界 <；track=true 写 garrison/contested（与旧手写逻辑一致）。
    // 守矿计时/波次启动/失守与占领文案仍由本模式 hooks 保留。
    stepPointCapture(world, mine, dt, {
        radius: 180, captureRate: 0.08, decayRate: 0.08, lossTeam: 'enemy',
        ownedDecay: true, neutralDecay: true, track: true, enemyInclusive: false,
        hooks: {
            onOwnedTick: ({ friendly }) => {
                // 旧逻辑只在无敌军且我方有在场时累加守矿计时；helper 在无敌军时都会回调，这里按 friendly>0 保留原条件。
                if (friendly > 0 && world.objective.type === 'capture') world.objective.heldSeconds = Math.min(world.objective.seconds, world.objective.heldSeconds + dt);
            },
            onLost: () => {
                world.objective.heldSeconds = 0;
                if (world.objective.type === 'multihold') resetMultiholdHold(world);
                world.feedback = '矿点失守，守矿计时重置；工人已停止外矿采集并回撤，重新占领后会重新派工。矿点守备会先并回守备与机动，再占下矿点后按原额度自动回岗。';
                logEvent(world, 'point', '银脉矿点失守');
            },
            onCaptured: () => {
                world.objective.heldSeconds = 0;
                if (world.objective.type === 'capture' && world.waves.startedAt === null) {
                    world.waves.startedAt = world.elapsed;
                    world.waves.nextAt = world.elapsed + world.level.waves.at[0];
                }
                noteMultiholdProgress(world);
                world.feedback = '矿点已占领：留下驻军计时，争夺中暂停，击退反扑后才能完成本关；城主开始派工采金。守备滑块旁多了一行「矿点守备」，可以单独设额度并选死守或就近支援。';
                logEvent(world, 'point', '占领银脉矿点');
            },
        },
    });
}

// 中立功能建筑：商店与雇佣兵营地沿用矿点的在场占领节奏（英雄或非工人部队在场累积，敌方在场僵持）；
// 恢复泉水不设占领，双方进入范围都持续回血。
function updateNeutralCapture(world, kind, rule, dt) {
    const point = findStructure(world, kind);
    if (!point || !point.alive) return;
    const radius = rule.captureRadius || 180;
    // 与旧中立占领一致：失守回中立、衰减率=captureRate、敌方边界 <；失守/占领文案由 hook 保留。
    stepPointCapture(world, point, dt, {
        radius, captureRate: rule.captureRate, decayRate: rule.captureRate, lossTeam: 'neutral',
        ownedDecay: true, neutralDecay: true, track: true, enemyInclusive: false,
        hooks: {
            onLost: () => {
                world.feedback = rule.name + '失守，回到中立状态。';
                logEvent(world, 'point', rule.name + '失守');
            },
            onCaptured: () => {
                world.feedback = rule.name + '已占领：' + rule.brief + '。';
                logEvent(world, 'point', '占领' + rule.name);
            },
        },
    });
}

function pushSpringHealParticle(world, x, y) {
    if (!world.healParticles) world.healParticles = [];
    const list = world.healParticles;
    if (list.length >= 96) return;
    const jitter = (world.serial || 0) * 0.37 + list.length * 0.19;
    list.push({
        x: x + Math.sin(jitter * 7.1) * 14,
        y: y - 8 + Math.cos(jitter * 5.3) * 6,
        vy: 22 + (jitter % 1) * 16,
        life: 1.05 + (jitter % 0.55),
        age: 0,
        size: 3.2 + (jitter % 1.8),
    });
}

function tickHealParticles(world, dt) {
    const list = world.healParticles;
    if (!list || !list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.age += dt;
        p.y -= p.vy * dt;
        if (p.age >= p.life) list.splice(i, 1);
    }
}

export function updateNeutralFacilities(world, dt) {
    updateNeutralCapture(world, MARKET_RULES.kind, MARKET_RULES, dt);
    updateNeutralCapture(world, MERCENARY_RULES.kind, MERCENARY_RULES, dt);
    tickHealParticles(world, dt);
    const spring = findStructure(world, SPRING_RULES.kind);
    if (!spring || !spring.alive) return;
    const radius = spring.auraRadius || SPRING_RULES.auraRadius;
    const rate = SPRING_RULES.healPerSecond;
    // 泉水候选统一走共享 friendlyUnits：英雄、officer、所有存活友军（含工人/雇佣兵/AI 盟友）；倒地/满血跳过，按 healReduce 回血一次。
    for (const unit of friendlyUnits(world)) {
        const isHero = unit === world.hero;
        const current = isHero ? unit.health : unit.hp;
        const max = isHero ? unit.maxHealth : unit.maxHp;
        if (!(max > 0) || !(current > 0) || current >= max - 0.5) continue;
        if (dist(unit, spring) > radius) continue;
        const next = Math.min(max, current + max * rate * dt * (Number(unit.healReduce) || 1));
        if (next > current + 0.001) {
            const pos = isHero ? heroVisualCenter(world) : { x: unit.x, y: unit.y };
            pushSpringHealParticle(world, pos.x, pos.y);
        }
        if (isHero) unit.health = next; else unit.hp = next;
    }
    (world.enemies || []).forEach(enemy => {
        if (!enemy.alive || !(enemy.health > 0) || enemy.health >= enemy.maxHealth - 0.5) return;
        if (dist(enemy, spring) > radius) return;
        const before = enemy.health;
        enemy.health = Math.min(enemy.maxHealth, enemy.health + enemy.maxHealth * rate * dt * (Number(enemy.healReduce) || 1));
        if (enemy.health > before + 0.001) pushSpringHealParticle(world, enemy.x, enemy.y);
    });
    spring.pulse = (spring.pulse || 0) + dt;
}

function applyMarketItemToHero(world, item) {
    const hero = world.hero;
    if (!hero) return false;
    if (item.id === 'heal-potion') {
        hero.health = Math.min(hero.maxHealth, hero.health + hero.maxHealth * (Number(item.amount) || 0.45) * (Number(hero.healReduce) || 1));
    } else if (item.id === 'haste-scroll') {
        hero.hasteRemaining = Number(item.seconds) || 20;
        hero.hasteAdd = Number(item.attackSpeedAdd) || 0.25;
    } else if (item.id === 'recall-scroll') {
        const recallIndex = hero.recallEffectId == null ? -1 : (world.effects || []).findIndex(effect => effect.id === hero.recallEffectId);
        if (recallIndex !== -1) world.effects.splice(recallIndex, 1);
        hero.x = hero.spawnX;
        hero.y = hero.spawnY;
        hero.health = hero.maxHealth;
        // 回城卷轴不是复活道具：倒地时已在 useConsumable 拦截，这里也不再清 down/respawnRemaining。
        hero.moving = false;
        hero.recallRemaining = 0;
        hero.recallEffectId = null;
        hero.volley = null;
        hero.attack = null;
        world.hooks.effect('recall-complete', hero, 0.5, 0);
    } else if (item.id === 'scout-eye') {
        world.scoutEye = { remaining: Number(item.seconds) || 30, radius: Number(item.radius) || 900 };
    }
    return true;
}

export function marketBuy(world, itemId) {
    if (!world || world.outcome) return '现在不能购买。';
    const item = marketItem(itemId);
    if (!item) return '商店没有这件物品。';
    const market = findStructure(world, MARKET_RULES.kind);
    if (!market || !market.alive || market.team !== 'player') return '需要先占领中立商店，才能购买局内物品。';
    const cost = item.cost || {};
    // 玩家购买：金币按（金库+公共库存）判断，金库优先扣；公共 spent* 记全额。
    const gold = Math.floor(Number(playerGoldAvailable(world)) || 0);
    if (gold < (cost.gold || 0)) return '金币不足：' + item.name + '要 ' + (cost.gold || 0) + ' 金，现有 ' + gold + '。';
    payPlayerResources(world, cost);
    if (!world.consumables) world.consumables = {};
    world.consumables[item.id] = Math.floor(Number(world.consumables[item.id]) || 0) + 1;
    world.feedback = '已购入「' + item.name + '」×1，可在战场消耗品栏点击使用。';
    logEvent(world, 'market', '商店购入 ' + item.name);
    return '';
}

export function useConsumable(world, itemId) {
    if (!world || world.outcome) return '现在不能使用道具。';
    const item = marketItem(itemId);
    if (!item) return '没有这件道具。';
    const count = Math.floor(Number(world.consumables && world.consumables[itemId]) || 0);
    if (count <= 0) return '消耗品栏里没有' + item.name + '。';
    const hero = world.hero;
    if (!hero) return '当前没有可使用道具的英雄。';
    if (hero.down) return '英雄倒地中，暂时不能使用道具（回城卷轴也不能复活倒地的英雄）。';
    if (item.id === 'heal-potion' && hero.health >= hero.maxHealth) return '生命已满，不需要回血药剂。';
    if (!applyMarketItemToHero(world, item)) return '现在不能使用' + item.name + '。';
    const left = count - 1;
    if (left > 0) world.consumables[itemId] = left;
    else delete world.consumables[itemId];
    world.feedback = '使用「' + item.name + '」：' + item.brief + '。';
    logEvent(world, 'market', '使用 ' + item.name);
    return '';
}

export function mercenarySlotsUsed(world) {
    return (world.allies || []).filter(unit => unit.alive && unit.merc)
        .reduce((sum, unit) => sum + (Number(unit.mercSlots) || 1), 0);
}

function spawnMercenaryUnit(world, type, camp) {
    const spot = walkableSpot(world, camp.x + 40, camp.y + 86);
    const random = world.mode === 'random';
    const base = {
        id: 'unit:' + (++world.serial), kind: type.kind, merc: true, mercSlots: Number(type.slots) || 1,
        role: 'mobile', x: spot.x, y: spot.y, hp: type.hp, maxHp: type.hp, attack: type.attack,
        speed: type.speed, range: type.range, interval: type.interval, radius: type.radius,
        alive: true, hurtTime: 0, facing: { x: 1, y: 0 }, moving: false, cooldown: 0.4,
        state: 'march', targetId: '', navigationRoute: null, stallTime: 0,
        swim: false, swimming: false, flying: false, heal: null, healTimer: 0,
        // 雇佣兵同样可被敌方技能命中（非工人战斗单位）。
        slowTimer: 0, slowMul: 1, dotTimer: 0, dotRate: 0, healReduce: 1,
        // 雇佣兵表现/地形口径也走配置（弩手雇佣兵保留高地射程 +15%、arrow-hit 与弩矢投射物）。
        hitFx: type.hitFx || 'unit-hit', highGroundRangeMul: Number(type.highGroundRangeMul) || 0, projectile: type.projectile || '',
    };
    if (random) Object.assign(base, { faction: 'player', team: 'player', spawnX: spot.x, spawnY: spot.y });
    else Object.assign(base, { carry: 0, carryKind: '', gatherTime: 0, treeId: null, homeX: spot.x, homeY: spot.y });
    world.allies.push(base);
    return base;
}

export function hireMercenary(world, mercId) {
    if (!world || world.outcome) return '现在不能雇佣。';
    const type = mercenaryType(mercId);
    if (!type) return '营地没有这名雇佣兵。';
    const camp = findStructure(world, MERCENARY_RULES.kind);
    if (!camp || !camp.alive || camp.team !== 'player') return '需要先占领雇佣兵营地，才能雇佣野外兵种。';
    const used = mercenarySlotsUsed(world);
    if (used + (Number(type.slots) || 1) > MERCENARY_RULES.maxSlots) {
        return '营地名额已满（' + used + '/' + MERCENARY_RULES.maxSlots + '），等有雇佣兵阵亡后再补。';
    }
    const cost = type.cost || {};
    // 玩家雇佣：金币按（金库+公共库存）判断，金库优先扣；公共 spent* 记全额。
    const gold = Math.floor(Number(playerGoldAvailable(world)) || 0);
    if (gold < (cost.gold || 0)) return '金币不足：雇佣' + type.name + '要 ' + (cost.gold || 0) + ' 金，现有 ' + gold + '。';
    payPlayerResources(world, cost);
    spawnMercenaryUnit(world, type, camp);
    world.stats.mercHired = (world.stats.mercHired || 0) + 1;
    world.feedback = '雇佣兵营地：已雇佣「' + type.name + '」（' + type.slots + ' 名额，不占主城编制）。';
    logEvent(world, 'merc', '雇佣 ' + type.name);
    return '';
}

// R3-2 扩矿取舍：矿点状态只报真实事实——谁占、几个兵在看、是不是在打、计了几秒。
function updateMineInfo(world) {
    const mine = findStructure(world, 'mine');
    if (!mine || !world.objective || world.objective.type !== 'capture') { world.mineInfo = null; return; }
    const allies = capturePresence(world, mine.x, mine.y, 180);
    const foes = world.enemies.filter(enemy => enemy.alive && dist(enemy, mine) < 180).length;
    const owned = mine.team === 'player';
    const seconds = world.objective.seconds || 90;
    const held = Math.floor(Math.min(world.objective.heldSeconds || 0, seconds));
    const state = !owned ? 'enemy' : foes > 0 ? 'contested' : allies > 0 ? 'hold' : 'empty';
    const totalWaves = world.level && world.level.waves ? world.level.waves.at.length : 0;
    let text;
    // 只算真正为抢矿出动的反扑（波次出兵的抢矿那一路）；驻在前哨的守军不算反扑，否则会一直报一个永远不动的“N 名约 X 秒到矿点”。
    const incoming = world.enemies.filter(enemy => enemy.alive && enemy.waveId > 0 && enemy.squad !== 'keep' && campaignEnemyVisible(world, enemy));
    let incomingText = '';
    if (incoming.length) {
        let soonest = Infinity;
        incoming.forEach(enemy => {
            const reach = (enemy.range || 40) + (mine.radius || 90);
            const seconds = Math.max(0, (dist(enemy, mine) - reach) / Math.max(1, enemy.speed));
            if (seconds < soonest) soonest = seconds;
        });
        incomingText = ' · 反扑 ' + incoming.length + ' 名约 ' + Math.round(soonest) + ' 秒到矿点';
    }
    if (state === 'enemy') text = '矿点：敌占 · 占领 ' + Math.floor((mine.capture || 0) * 100) + '%（英雄靠近或士兵在场即可占领）';
    else if (state === 'contested') text = '矿点：交战中，守矿计时暂停 · 我方 ' + allies + ' 名 / 敌军 ' + foes + ' 名';
    else if (state === 'empty') text = '矿点：无驻军，守矿计时暂停 ' + held + '/' + seconds + ' 秒（把机动部队驻守矿点，或调低守备额度多留机动）' + incomingText;
    else text = '矿点：驻军 ' + allies + ' 名守矿 ' + held + '/' + seconds + ' 秒 · 反扑 ' + (world.waves.cleared || 0) + '/' + totalWaves + incomingText;
    const prev = world.mineInfo ? world.mineInfo.state : '';
    world.mineInfo = { state, text, garrison: allies, enemies: foes, held, seconds, owned };
    // 状态变化时解释一次原因，不每帧刷屏；失守由占领逻辑自己记录。
    if (prev && prev !== state) {
        if (state === 'empty') {
            world.feedback = '矿点没有驻军，守矿计时暂停：把机动部队驻守矿点，或调低守备额度多留机动。';
            logEvent(world, 'point', '矿点无驻军，守矿计时暂停');
        } else if (state === 'contested') {
            world.feedback = '反扑打到矿点：交战中守矿计时暂停，打赢后自动继续。';
            logEvent(world, 'point', '矿点交战中，守矿计时暂停');
        } else if (state === 'hold') {
            world.feedback = '驻军已到位，守矿计时继续。';
            logEvent(world, 'point', '驻军守矿，计时继续');
        }
    }
}

// R3-3 侦察：夜袭关先看黑雾，发现目标才开放点位命令；这里只报真实侦察状态，不把未发现的目标当成可选目标。
function updateScout(world) {
    if (!world || !world.level || world.level.fog !== 'dense') { world.scoutInfo = null; return; }
    const outpost = world.structures.find(item => item.kind === 'outpost' && item.team === 'enemy' && item.alive);
    const nest = world.structures.find(item => item.kind === 'nest' && item.team === 'enemy' && item.alive);
    const outpostSeen = Boolean(outpost && campaignTargetVisible(world, outpost));
    const nestSeen = Boolean(nest && campaignTargetVisible(world, nest));
    const spotted = world.enemies.filter(enemy => enemy.alive && campaignEnemyVisible(world, enemy)).length;
    let text;
    if (!outpostSeen) text = '侦察：敌军前哨还在黑雾里，先带英雄或跟随部队往东北探路';
    else text = '侦察：已发现敌军前哨，选中它才能下令进攻' + (nestSeen ? '（敌主寨也已发现）' : '');
    if (spotted > 0) text += ' · 视野内敌兵 ' + spotted + ' 名';
    const wasSeen = world.scoutInfo ? world.scoutInfo.outpostSeen : false;
    world.scoutInfo = { outpostSeen, nestSeen, spotted, text };
    // 刚发现目标时解释一句，不每帧刷屏。
    if (outpostSeen && !wasSeen) {
        world.feedback = '已侦察到敌军前哨，现在可以选中它下达进攻命令。';
        logEvent(world, 'scout', '侦察发现敌军前哨');
    }
}

// R5-1 点位种类：商路遗迹只做一次性探索；英雄靠近或非工人士兵在场就推进度，英雄独自搜也算。
// 在场人数/一次性奖励/经济台账/stats 统一走共享 ruinsCore.stepRuinsProgress（战役瞬发 exploreSeconds:0）；反馈/日志/info 仍由本模式保留。
function updateRuins(world) {
    const ruins = world.ruins;
    if (!ruins) { world.ruinsInfo = null; return; }
    const cfg = RUINS_RULES;
    const result = stepRuinsProgress(world, ruins, 0, {
        presenceRadius: cfg.presenceRadius,
        exploreSeconds: 0,
        onExplored: () => {
            world.feedback = '商路遗迹已探明：搜出金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone + '，直接记入库存（不算采集入库，也不走背货）。';
            logEvent(world, 'point', '探索商路遗迹：得金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone);
        },
    });
    const soldiers = result ? result.soldiers : 0;
    world.ruinsInfo = {
        state: ruins.explored ? 'explored' : 'unknown',
        soldiers,
        text: ruins.explored
            ? '遗迹：商路遗迹已探明 · 搜出金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone
            : '遗迹：商路遗迹还没探明 · 英雄靠近或派兵走到旁边搜索（一次得金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone + '）',
    };
}

// R5-1 第二个点位：河湾林场。英雄靠近或非工人部队在场就推占领进度（英雄可独自占下），
// 敌方在场时进度不增；占下后每趟木材 +25%，仍由工人真砍真背。
function updateLumber(world, dt) {
    const camp = findStructure(world, 'lumberCamp');
    if (!camp) { world.lumberInfo = null; return; }
    const cfg = LUMBER_RULES;
    // 林场口径：占下后不衰减/不掉进度（ownedDecay/neutralDecay false），不写 garrison/contested（track false）；敌方边界与旧一致（<=）。
    const result = stepPointCapture(world, camp, dt, {
        radius: cfg.captureRadius, captureRate: cfg.captureRate, decayRate: cfg.captureRate, lossTeam: 'neutral',
        ownedDecay: false, neutralDecay: false, track: false, enemyInclusive: true,
        hooks: {
            onCaptured: () => {
                world.feedback = '林场已占领：每趟背回的木料 +' + Math.round(cfg.bonusAdd * 100) + '%，仍要工人真砍真背。';
                logEvent(world, 'point', '占领河湾林场');
            },
        },
    });
    const allies = result.friendly;
    const enemies = result.enemies;
    const owned = camp.team === 'player';
    const progress = Math.floor((Number(camp.capture) || 0) * 100);
    world.lumberInfo = {
        state: owned ? 'owned' : 'neutral',
        progress, allies, enemies,
        text: owned
            ? '林场：河湾林场已占领 · 每趟木材 +' + Math.round(cfg.bonusAdd * 100) + '%（仍要工人真砍真背）'
            : '林场：未占领 · 占领 ' + progress + '%' + (allies > 0 && enemies === 0 ? ' · 在场 ' + allies + ' 名' : '（英雄靠近或派兵站进点内即可占领）'),
    };
}

// R5-1 第三个点位：商路关隘。英雄靠近或非工人部队在场就推占领进度；占下后之后出动的敌军行军速度打折。
function passOwned(world) {
    const pass = world.structures.find(item => item.kind === 'pass');
    return Boolean(pass && pass.alive && pass.team === 'player');
}
/** 关隘减速：占下就 -20%；再修成关隘工事后合起来 -36%。敌军出生时读这同一份。 */
function passWorksDone(world) {
    const dev = world.develop || {};
    return Boolean(dev.subBaseWorks && dev.subBaseWorks.pass && dev.subBaseWorks.pass.done);
}
function passSpeedMul(world) {
    if (!passOwned(world)) return 1;
    return passWorksDone(world) ? PASS_RULES.enemySpeedMul * PASS_RULES.worksMul : PASS_RULES.enemySpeedMul;
}
function updatePass(world, dt) {
    const pass = world.structures.find(item => item.kind === 'pass');
    if (!pass) { world.passInfo = null; return; }
    const cfg = PASS_RULES;
    // 关隘口径：占下后不衰减/不掉进度（ownedDecay/neutralDecay false），不写 garrison/contested（track false）；敌方边界与旧一致（<=）。
    const result = stepPointCapture(world, pass, dt, {
        radius: cfg.captureRadius, captureRate: cfg.captureRate, decayRate: cfg.captureRate, lossTeam: 'neutral',
        ownedDecay: false, neutralDecay: false, track: false, enemyInclusive: true,
        hooks: {
            onLost: () => {
                if (world.objective.type === 'fortify') noteFortifyLost(world);
                if (world.objective.type === 'multihold') resetMultiholdHold(world);
            },
            onCaptured: () => {
                if (world.objective.type === 'multihold') noteMultiholdProgress(world);
                if (world.objective.type === 'fortify') {
                    noteFortifyCaptured(world);
                    logEvent(world, 'point', '占领商路关隘');
                } else if (world.objective.type === 'multihold') {
                    logEvent(world, 'point', '占领商路关隘');
                    world.feedback = '关隘已占领：矿点+关隘须同时驻军才会累加守备计时。';
                } else {
                    world.feedback = '商路关隘已占领：之后出动的敌军行军速度 -' + Math.round((1 - cfg.enemySpeedMul) * 100) + '%，守城更从容。';
                    logEvent(world, 'point', '占领商路关隘');
                }
            },
        },
    });
    const allies = result.friendly;
    const enemies = result.enemies;
    const owned = pass.team === 'player';
    const progress = Math.floor((Number(pass.capture) || 0) * 100);
    // R5-6 情报边界：只报视野内敌军的真实行军速度；看不见敌军时不报数字。
    const aliveFoes = world.enemies.filter(unit => unit.alive);
    const spotted = aliveFoes.filter(unit => campaignEnemyVisible(world, unit));
    const slowest = spotted.length ? Math.round(Math.min.apply(null, spotted.map(unit => unit.speed || 0))) : 0;
    const intel = spotted.length ? '（视野内敌军行军 ' + slowest + '/秒）' : '（视野外敌情不明）';
    world.passInfo = {
        state: owned ? 'owned' : 'neutral', progress, allies, enemies,
        spotted: spotted.length, slowest,
        text: owned
            ? '关隘：商路关隘已占领 · 之后出动的敌军行军 -' + Math.round((1 - passSpeedMul(world)) * 100) + '%' + (passWorksDone(world) ? '（含工事）' : '') + intel
            : '关隘：未占领 · 占领 ' + progress + '%' + (allies > 0 && enemies === 0 ? ' · 在场 ' + allies + ' 名' : '（英雄靠近或派兵站进点内即可占领）'),
    };
}

// R5-6 可破坏环境：挡路岩石。到矩形碰撞盒的最近距离，站到石头边上就能砸，不必贴到中心。
// 英雄交互攻击的障碍：挡路岩石（含不可砸巨岩）。可砸开的优先，其次最近的那块；不再自动触发。
function findCampaignHeroObstacle(world, x, y, range, obstacleId) {
    let best = null, bestScore = Infinity;
    for (const rock of world.rockObstacles || []) {
        if (!rock.alive) continue;
        if (obstacleId && rock.id !== obstacleId) continue;
        const d = rockBoxDistance(x, y, rock);
        if (d > range) continue;
        const score = d + (rock.destructible ? 0 : 1000);
        if (score >= bestScore) continue;
        best = rock; bestScore = score;
    }
    if (!best) return null;
    return {
        id: best.id, name: best.name || best.id, kind: 'rockObstacle',
        destructible: Boolean(best.destructible), hp: Number(best.hp) || 0, maxHp: Number(best.maxHp) || 0,
        x: best.colX, y: best.colY, radius: 0,
    };
}

// 点位（矿/林场/关隘）、遗迹、中立商店/营地/泉水只能占领，不能被英雄自动攻击拆掉；只有敌方建筑可拆。
const CAMPAIGN_NON_TARGET_STRUCTURES = new Set(['mine', 'lumberCamp', 'pass', 'market', 'mercenaryCamp', 'spring', 'ruins']);
function isCampaignAttackableEnemyStructure(structure) {
    return Boolean(structure && structure.alive && structure.team === 'enemy' && !CAMPAIGN_NON_TARGET_STRUCTURES.has(structure.kind));
}

// 英雄自动攻击的敌方建筑：仅存活、team==='enemy'、且英雄当前看得见并通视；范围按结构边缘算。
function findCampaignEnemyStructure(world, x, y, range, targetId) {
    let best = null, bestGap = Infinity;
    for (const structure of world.structures || []) {
        if (!isCampaignAttackableEnemyStructure(structure)) continue;
        if (targetId && structure.id !== targetId) continue;
        if (!campaignEnemyVisible(world, structure)) continue;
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

// 英雄命中敌方建筑：结算前再验一次可见/LOS，按英雄当前地形伤害倍率结算。
function damageCampaignEnemyStructure(world, structureId, amount) {
    const structure = (world.structures || []).find(item => item.id === structureId);
    if (!structure || !isCampaignAttackableEnemyStructure(structure) || !(amount > 0)) return false;
    const hero = world.hero;
    if (!hero || hero.down || !(hero.health > 0)) return false;
    if (!findCampaignEnemyStructure(world, hero.x, hero.y, Infinity, structureId)) return false;
    const scale = damageScale(world, hero.x, hero.y, structure.x, structure.y, hero);
    damageStructure(world, structure, amount * scale * combatMultiplier(hero, { armorType: 'building' }), 'hero');
    return true;
}
function hitRockObstacle(world, rockId, amount) {
    const rock = (world.rockObstacles || []).find(item => item.id === rockId && item.alive);
    if (!rock) return false;
    rock.hurtTime = 0.3;
    rock.tried = true;
    if (!rock.destructible) {
        // 巨岩砸不动：只留一次提示，避免每一下普攻都刷屏。
        if (world.elapsed - (rock.noticeAt || -99) >= ROCK_OBSTACLE_RULES.solidFeedbackInterval) {
            rock.noticeAt = world.elapsed;
            world.feedback = rock.name + '太硬，砸不动，只能绕路。';
            logEvent(world, 'point', '试砸' + rock.name + '：纹丝不动');
        }
        updateRockObstacleInfo(world);
        return false;
    }
    rock.hp = Math.max(0, rock.hp - amount);
    if (rock.hp > 0) { updateRockObstacleInfo(world); return false; }
    breakRockObstacle(world, rock);
    return true;
}
function breakRockObstacle(world, rock, announce = true) {
    rock.alive = false;
    // 去路打通直接改 Scene 派生的那份碰撞体：下一帧碰撞与寻路一起放开，不另建可通行表。
    const colliders = world.map && world.map.colliders;
    const at = colliders ? colliders.findIndex(node => node.id === rock.id) : -1;
    if (at >= 0) colliders.splice(at, 1);
    world.terrain.rockRevision = (world.terrain.rockRevision || 0) + 1;
    if (announce) {
        world.feedback = rock.name + '已砸开，去路打通。';
        logEvent(world, 'point', '砸开' + rock.name + '，去路打通');
    }
    updateRockObstacleInfo(world);
}
// R5-6 第七项：树干挡路——树被砍光后撤掉它那份碰撞体并换一份寻路缓存，路立刻通。
function fellTree(world, tree, visible = true) {
    if (!tree || tree.trunkReleased) return;
    tree.trunkReleased = true;
    const colliders = world.map && world.map.colliders;
    const at = colliders ? colliders.findIndex(node => node.id === tree.id + ':trunk') : -1;
    if (at >= 0) colliders.splice(at, 1);
    world.terrain.treeRevision = (world.terrain.treeRevision || 0) + 1;
    if (visible) logEvent(world, 'point', (tree.node && tree.node.name ? tree.node.name : '杉树') + (tree.felled ? '已伐倒，通路打通，剩余木材仍需采运' : '砍光，树干不再挡路'));
}
// 岩石只报告当前可见或最后所见状态；真实耐久与碰撞仍由原拆除流程持有。
function updateRockObstacleInfo(world) {
    const obstacles = world.rockObstacles || [];
    if (!obstacles.length) { world.rockInfo = null; return; }
    const parts = [];
    let intact = 0, broken = 0, hp = 0, visible = 0, remembered = 0;
    for (const item of obstacles) {
        const seenNow = campaignEnemyVisible(world, item);
        if (seenNow) {
            item.knownSeen = true;
            item.knownAlive = item.alive;
            item.knownHp = item.hp;
            item.knownTried = item.tried;
        }
        if (!item.knownSeen) continue;
        if (seenNow) visible++; else remembered++;
        if (item.knownAlive) {
            intact++;
            if (item.destructible) hp += item.knownHp;
        } else if (item.destructible) broken++;
        const status = item.knownAlive
            ? (item.destructible ? ' 耐久 ' + item.knownHp + '/' + item.maxHp + '（挡路，可砸开）'
                : item.knownTried ? ' 坚固（挡路，砸不动，已试砸过）' : ' 坚固（挡路，砸不动）')
            : ' 已砸开（通路恢复）';
        parts.push(item.name + status + (seenNow ? '' : '〔上次所见〕'));
    }
    world.rockInfo = {
        text: parts.length ? '岩石：' + parts.join(' · ') : '岩石：尚未侦察到挡路岩石',
        intact, broken, hp, visible, remembered,
    };
}

// R5-6 情报边界：玩家能拿到的敌情只有“此刻看得见的那些”，看不见的数量和行军速度一律不报。
function updateEnemyIntel(world) {
    const alive = world.enemies.filter(enemy => enemy.alive);
    const spotted = alive.filter(enemy => campaignEnemyVisible(world, enemy));
    // 已探索但失去视野的树林保留最后已知外观，不从敌方隐蔽伐木泄露实时状态。
    for (const tree of world.trees || []) {
        if (!campaignEnemyVisible(world, tree)) continue;
        tree.knownChopped = tree.chopped;
        tree.knownWood = tree.woodRemaining || 0;
    }
    let chasing = 0, chasingAllies = 0;
    for (const enemy of spotted) {
        if (!enemy.chasing) continue;
        if (enemy.targetKind === 'hero') chasing++;
        else if (enemy.targetKind === 'ally') chasingAllies++;
    }
    // 遮挡只描述英雄附近树冠，不查询任何敌人的位置或数量。
    const hero = world.hero;
    const cover = Boolean(hero && !hero.down && nearbyTrees(world, hero.x, hero.y, 140).length);
    world.enemyIntel = {
        spotted: spotted.length, chasing, chasingAllies, cover,
        slowest: spotted.length ? Math.round(Math.min.apply(null, spotted.map(enemy => enemy.speed || 0))) : 0,
    };
}

function updateTower(world, dt) {
    // 王城箭塔与分点箭塔共用同一套射击：范围内最近的敌兵，冷却好了就打一发。
    for (const tower of world.structures) {
        if (!tower.alive) continue;
        const isPoint = tower.kind === 'pointTower';
        if (tower.kind !== 'tower' && !isPoint) continue;
        // 分点箭塔跟着点位走：分点不在手里或工事没建成就哑火。
        if (isPoint && pointBuildOf(world, tower.postKind) !== 'tower') continue;
        tower.cooldown = Math.max(0, tower.cooldown - dt);
        if (tower.cooldown > 0) continue;
        const range = isPoint ? POINT_BUILD_RULES.towerRange : KEEP_TOWER_RULES.range;
        const avoidId = world.avoidTargetId || '';
        const focus = world.focusTargetId && world.focusTargetId !== avoidId
            ? world.enemies.find(enemy => enemy.id === world.focusTargetId && enemy.alive
                && campaignEnemyVisible(world, enemy) && Math.hypot(enemy.x - tower.x, enemy.y - tower.y) <= range)
            : null;
        const found = focus && campaignLineOfSight(world, tower.x, tower.y, focus.x, focus.y)
            ? { enemy: focus }
            : enemyNear(world, tower.x, tower.y, range, true, tower, avoidId);
        if (!found) continue;
        const intervalBase = isPoint ? POINT_BUILD_RULES.towerInterval : KEEP_TOWER_RULES.interval;
        tower.cooldown = scaledTowerInterval(world, intervalBase);
        if (!campaignLineOfSight(world, tower.x, tower.y, found.enemy.x, found.enemy.y)) continue;
        fireShot(world, tower, found.enemy, { style: 'bolt' });
        const dmgBase = isPoint ? POINT_BUILD_RULES.towerDamage : KEEP_TOWER_RULES.damage;
        world.hooks.damageEnemy(found.enemy, scaledTowerDamage(world, dmgBase), 'tower-hit', tower);
        if (isPoint) world.stats.pointTowerShots = (world.stats.pointTowerShots || 0) + 1;
    }
}

// 王城旁落成箭塔：手动按钮与城防科技共用同一份建造，不各写一遍。
function placeTower(world) {
    const existing = findStructure(world, 'tower');
    if (existing && existing.alive) return false;
    const keep = findStructure(world, 'keep');
    if (!keep) return false;
    const rule = KEEP_TOWER_RULES;
    if (existing) {
        // 被拆掉的箭塔保留原地废墟，重修后原址恢复耐久。
        existing.alive = true; existing.rubble = false; existing.hp = existing.maxHp; existing.hurtTime = 0; existing.settlement = true;
        world.stats.built++;
        return true;
    }
    const tower = {
        id: 'tower', kind: 'tower', name: '箭塔', team: 'player', settlement: true,
        x: keep.x + rule.offset.x, y: keep.y + rule.offset.y,
        w: 90, h: 140, hp: rule.hp, maxHp: rule.hp, radius: rule.radius, alive: true, hurtTime: 0, capture: 0, cooldown: 0,
    };
    applyFactionTowerHp(world, tower);
    world.structures.push(tower);
    world.stats.built++;
    return true;
}

function maybeBuild(world) {
    const tower = findStructure(world, 'tower');
    if (tower && tower.alive) return false;
    // 玩家手动修王城箭塔：金币按（金库+公共库存）判断，金库优先；AI 的发展/训练仍只看公共库存。
    const towerCost = scaledTowerCost(world, KEEP_TOWER_RULES.cost);
    if (!playerAffordable(world, towerCost)) return false;
    const keep = findStructure(world, 'keep');
    if (!keep) return false;
    payPlayerResources(world, towerCost);
    placeTower(world);
    setLedger(world, '正在修箭塔', '主城防线要人守', '塔成后守备压力小些');
    return true;
}

function updateBridge(world, step) {
    const bridge = world.terrain.bridge;
    if (!bridge || bridge.broken || world.elapsed < bridge.breakAt) return;
    let attackers = 0;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !enemy.external || !enemy.demolishBridge || enemy.chasing || enemy.stunRemaining > 0) continue;
        if (Math.hypot(enemy.x - bridge.x, enemy.y - bridge.y) < 200) attackers++;
    }
    if (!attackers) return;
    bridge.hp = Math.max(0, bridge.hp - attackers * world.enemyStats.attack * 3 * step);
    if (bridge.hp <= 0) {
        bridge.broken = true;
        world.feedback = '木桥被敌军炸断，部队只能绕浅滩过河。';
        setLedger(world, '正在绕浅滩过河', '木桥已断', '过河后再推前哨');
        return;
    }
    if (bridge.hp <= bridge.maxHp * 0.3) world.feedback = '木桥快被炸断了，过河会变慢。';
}

/** 把英雄当前所在地形与倍率同步给界面和移动，机制与显示用同一份判定。 */
function updateTerrainReadout(world) {
    const hero = world.hero;
    const speedMul = terrainSpeed(world, hero.x, hero.y);
    world.heroSpeedMul = speedMul;
    const bridge = world.terrain.bridge;
    world.terrainInfo = {
        speedMul,
        // R5-5：本关有没有水域、悬崖，面板据此把规则写出来。
        hasWater: (world.terrain.water || []).length > 0,
        hasCliff: (world.terrain.cliff || []).length > 0,
        hasRush: (world.terrain.rush || []).length > 0,
        hasTree: (world.trees || []).length > 0,
        treeBlocked: world.treeBlockedAt !== undefined && world.elapsed - world.treeBlockedAt <= 1.5,
        ramp: campaignRampAt(world, hero.x, hero.y),
        mud: inMud(world, hero.x, hero.y),
        hasMud: (world.terrain.mud || []).length > 0,
        heroHigh: highGround(world, hero.x, hero.y),
        // 高度修正视野：面板与读数都读这一份真实格数。
        heroVision: world.fog ? world.fog.heroRadius + (highGround(world, hero.x, hero.y) ? FOG_RULES.highHeroBonus : 0) : 0,
        heroVisionBonus: world.fog && highGround(world, hero.x, hero.y) ? FOG_RULES.highHeroBonus : 0,
        highBonus: world.stats.highBonus,
        lowPenalty: world.stats.lowPenalty,
        bridge: bridge ? { hp: Math.round(bridge.hp), maxHp: bridge.maxHp, broken: bridge.broken } : null,
    };
}

export function updateCampaign(world, config, dt) {
    if (!world || world.mode !== 'campaign' || !finite(dt) || dt <= 0) return;
    // 外层固定 30Hz tick（上限 120）、elapsed 递增与 outcome 中断统一走共享 battleLoop；
    // 阶段内容与顺序仍由战役自己提供（AI 决策/目标选择/工事/迷雾/目标都在下面）。
    runBattleLoop(world, dt, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true }, step => {
        tickRoster(world, step);
        tickChapter(world, step);
        const escortFail = tickCampaignEscort(world, step);
        if (escortFail === 'defeat' && !world.outcome) {
            logEvent(world, 'loss', '辎重车被毁');
            world.feedback = '辎重车被毁，护送失败。';
            finish(world, 'defeat');
        }
        const evacFail = tickEvacuatePressure(world);
        if (evacFail === 'defeat' && !world.outcome) {
            logEvent(world, 'loss', '突围超时');
            world.feedback = '王城陷落后未能及时撤出，突围失败。';
            finish(world, 'defeat');
        }
        const trialFail = tickTrialDefeat(world);
        if (trialFail === 'defeat' && !world.outcome) {
            logEvent(world, 'loss', '试炼失败');
            world.feedback = '英雄倒地且试炼部队全灭，试炼失败。';
            finish(world, 'defeat');
        }
        updateEconomy(world, config, step);
        updateTraining(world, step);
        updateLocalRecruit(world, step);
        updateDevelop(world, step);
        updateAI(world, config, step);
        updateWaves(world);
        updateBridge(world, step);
        prepareCampaignCrowd(world);
        // 友军/敌方阶段遍历统一走共享 stepAllyUnits/stepEnemyUnits（战役只打 external 敌兵）；末尾 compact 仍由本函数收尾。
        stepEngineerRepair(world, step);
        stepEngineerTrapWork(world, step);
        stepShamanTotemWork(world, step);
        tickFieldTraps(world, step);
        stepStealthDetection(world, step);
        stepAllyUnits(world, step, { stepUnit: updateAlly });
        stepEnemyUnits(world, step, { stepUnit: updateEnemyCampaign, include: enemy => enemy.external });
        updateNeutralCamps(world, step);
        // 敌方技能/DoT 的计时与伤害统一在这里推进（不依赖是否有中立营地，英雄/友军/带队官都覆盖）。
        tickCombatStatusEffects(world, step);
        resolveCampaignCrowd(world, campaignCanWalk);
        updateCapture(world, step);
        updateNeutralFacilities(world, step);
        updateTower(world, step);
        updateFog(world, step);
        updateObjective(world);
        if (!world.outcome && world.elapsed > 12 && world.structures.find(item => item.kind === 'keep' && !item.alive)) finish(world, 'defeat');
        if (world.hero.down) {
            // 英雄倒地不影响整局胜负，但部队照常打。
            world.hero.respawnRemaining = Math.max(0, world.hero.respawnRemaining);
        }
    });
    tickShots(world, dt);
    tickTactics(world);
    if (world.scoutEye && world.scoutEye.remaining > 0) {
        world.scoutEye.remaining = Math.max(0, world.scoutEye.remaining - dt);
        if (world.scoutEye.remaining <= 0) world.scoutEye = null;
    }
    updateTutorial(world);
    updateMineInfo(world);
    updateScout(world);
    updateRuins(world);
    updateLumber(world, dt);
    updatePass(world, dt);
    tickFortifyHold(world, dt);
    tickMultiholdHold(world, dt);
    tickBloodrage(world, dt);
    tickTotems(world, dt);
    tickCorpseHarvest(world, dt);
    tickWoodlandStealth(world, dt);
    tickWoodlandRoot(world, dt);
    tickWoodlandBark(world, dt);
    const ambushAlarm = tickAmbushAlarm(world, dt);
    if (ambushAlarm === 'alarm') spawnAmbushReinforcements(world);
    // 分基地投资读数每帧重算：城主忙着招工/转编时不会跳回排程那一步，面板与读数不再滞后。
    world.subbaseInfo = subBaseInfo(world);
    world.pointBuildInfo = pointBuildInfo(world);
    updateRockObstacleInfo(world);
    updateEnemyIntel(world);
    // 死亡不再占永久实体槽；长局补兵和后续波次仍能正常生成。
    compactAlive(world.allies);
    compactAlive(world.enemies);
    for (const structure of world.structures) structure.hurtTime = Math.max(0, structure.hurtTime - dt);
    updateTerrainReadout(world);
    if (world.outcome) {
        world.outcomeAge += dt;
        world.complete = world.outcome === 'victory';
    }
    // 目标指挥由玩家明确下达；建筑摧毁不再自动改为下一座敌寨。
}

export function setQuota(world, guard) {
    if (!world || world.mode !== 'campaign') return;
    // R5-3：王城守备要给各分点守备留位，王城守备＋各分点守备＋机动正好等于总编制。
    const postTotal = postGuardTotal(world, pointGuardLimit);
    world.quotas.guard = clamp(Math.round(Number(guard) || 0), world.bonus.mobileMarch ? 2 : 0, Math.max(world.bonus.mobileMarch ? 2 : 0, world.cap - postTotal));
    world.stats.quotaChanges++;
    const mobile = Math.max(0, world.cap - world.quotas.guard - postTotal);
    world.feedback = '守备 ' + world.quotas.guard + ' 名' + (postTotal ? '、分点守备 ' + postTotal + ' 名' : '') + '，机动 ' + mobile + ' 名。';
    logEvent(world, 'quota', '守备额度改为 ' + world.quotas.guard + ' 名');
}

// R5-3 分点守备：矿点、关隘、林场各自设守备额度，与主城守备、机动共用同一份总编制，不会凭空多出兵。
export function setPointQuota(world, kind, count) {
    // 随机对战也用同一套分点守备额度，两种模式都收。
    if (!world || (world.mode !== 'campaign' && world.mode !== 'random')) return;
    const post = pointGuardPost(kind);
    if (!post) { world.feedback = '没有这个分点。'; return; }
    if (!pointPostOwned(world, kind)) {
        world.feedback = post.short + '还没占下来：先用部队占下' + post.short + '，再给' + post.short + '设守备额度。';
        return;
    }
    const limit = pointGuardLimit(world, kind);
    const raw = Math.round(Number(count) || 0);
    const value = clamp(raw, 0, limit);
    world.quotas[kind] = value;
    world.stats.quotaChanges++;
    const modeRule = POINT_GUARD_RULES.modes.find(item => item.id === pointGuardMode(world, kind)) || POINT_GUARD_RULES.modes[0];
    const mobile = Math.max(0, world.cap - world.quotas.guard - postGuardTotal(world, pointGuardLimit));
    const others = POINT_GUARD_RULES.posts.filter(item => item.kind !== kind && pointGuardTarget(world, item.kind) > 0)
        .map(item => item.name + ' ' + pointGuardTarget(world, item.kind) + ' 名');
    world.feedback = post.name + ' ' + value + ' 名（' + modeRule.name + '）：主城守备 ' + world.quotas.guard + ' 名'
        + (others.length ? '、' + others.join('、') : '') + '、机动 ' + mobile + ' 名。'
        + (raw > limit ? post.name + '最多 ' + limit + ' 名（要给王城守备留位）。' : '');
    logEvent(world, 'quota', post.name + '额度改为 ' + value + ' 名');
}

/**
 * 分点驻守回归机动部队：玩家明确下令才把这批驻军放回机动，额度同步归零。
 * 其余指令（跟随英雄、集合回城、进攻）都不会动分点驻军，和主城守备一个口径。
 */
export function recallPointQuota(world, kind) {
    if (!world || (world.mode !== 'campaign' && world.mode !== 'random')) return '不在对局中';
    if (world.outcome) return '这一局已经结束';
    const post = pointGuardPost(kind);
    if (!post) return '没有这个分点。';
    world.quotas[kind] = 0;
    let moved = 0;
    (world.allies || []).forEach(unit => {
        if (!unit.alive || unit.kind === 'worker' || unit.role !== post.role) return;
        unit.role = 'mobile';
        unit.state = 'march';
        unit.navigationRoute = null;
        moved++;
    });
    world.stats.quotaChanges++;
    world.feedback = moved
        ? post.name + '的 ' + moved + ' 名驻守已回归机动部队，跟现在的指挥行动。'
        : post.name + '眼下没有驻守兵，额度归零。';
    logEvent(world, 'quota', post.name + '驻守回归机动部队 ' + moved + ' 名');
    return '';
}

// R5-3 死守 / 就近支援：只改该分点守备的出手范围与救不救附近己方单位，不改编制、伤害和速度。
/**
 * R5-3 分点建筑偏好：玩家给占下的分点选一座工事（箭塔 / 兵营 / 拒马）。
 * 只存偏好，真正动工与扣费由城主按同一套条件走建造位；建成前不产生任何效果。
 */
export function setPointBuild(world, kind, choiceId) {
    if (!world || world.mode !== 'campaign') return '不在战役中';
    if (world.outcome) return '这一局已经结束';
    const post = pointGuardPost(kind);
    if (!post) { world.feedback = '没有这个分点。'; return ''; }
    const choice = pointBuildChoice(choiceId);
    if (!choice) { world.feedback = post.name + '只能选「箭塔」「兵营」「拒马」三种工事。'; return ''; }
    if (!pointPostOwned(world, kind)) {
        world.feedback = post.short + '还没占下来：先用部队占下' + post.short + '，才能在' + post.short + '选工事。';
        return '';
    }
    const dev = world.develop || (world.develop = {});
    const builds = dev.pointBuilds || (dev.pointBuilds = {});
    const current = builds[kind] || null;
    if (current && current.done) {
        const built = pointBuildChoice(current.choice) || choice;
        world.feedback = post.short + '已经有' + built.name + '了，一处分点只建一座工事。';
        return '';
    }
    const building = developProjects(dev).find(item => item.kind === 'pointbuild' && item.postKind === kind);
    if (building) {
        world.feedback = post.short + '的' + building.name + '已经在建（还 ' + Math.max(1, Math.ceil(building.remaining)) + ' 秒），等它完工再换。';
        return '';
    }
    if (current && current.choice === choice.id) {
        world.feedback = post.short + '已经选定「' + choice.name + '」：' + choice.brief + '；城主会在主城 ' + POINT_BUILD_RULES.minKeepLevel + ' 级、资源达成本 1.5 倍时动工。';
        return '';
    }
    builds[kind] = { choice: choice.id, done: false };
    world.feedback = post.short + '工事选为「' + choice.name + '」：' + choice.brief + '（' + costParts(choice.cost) + '，' + choice.seconds + ' 秒）'
        + '；城主会在主城 ' + POINT_BUILD_RULES.minKeepLevel + ' 级、资源够成本 1.5 倍时在' + post.short + '动工，建成前不生效。';
    logEvent(world, 'develop', post.short + '工事选为 ' + choice.name);
    return '';
}

export function setPointGuardMode(world, kind, modeId) {
    if (!world || (world.mode !== 'campaign' && world.mode !== 'random')) return;
    const post = pointGuardPost(kind);
    if (!post) { world.feedback = '没有这个分点。'; return; }
    const rule = POINT_GUARD_RULES.modes.find(item => item.id === modeId);
    if (!rule) { world.feedback = post.name + '只有「就近支援」和「死守」两种。'; return; }
    if (pointGuardMode(world, kind) === rule.id) {
        world.feedback = post.name + '已经是「' + rule.name + '」：' + rule.brief + '。';
        return;
    }
    world.pointGuard = Object.assign({}, world.pointGuard, { [kind]: rule.id });
    world.feedback = post.name + '改为「' + rule.name + '」：' + rule.brief + '。';
    logEvent(world, 'quota', post.name + '改为' + rule.name);
}

// 旧四档预设：阵营配置 priorityOptions（人族沿用原盾/弓四档）优先；
// 新阵营未提供时用本族前两个基础兵种自动生成，不再套用人族盾/弓。
function priorityOptionsFor(world) {
    const declared = factionConfigOf(world).priorityOptions;
    if (Array.isArray(declared) && declared.length) return declared;
    const units = factionUnits(world);
    const ids = Object.keys(units).filter(id => id !== 'worker' && !units[id].unlock).slice(0, 2);
    if (!ids.length) return [];
    const [a, b] = ids;
    const preset = (first, second) => (b ? { [a]: first, [b]: second } : { [a]: first });
    if (!b) return [{ id: 'all-' + a, label: '全练' + units[a].name, mix: { [a]: 3 } }];
    return [
        { id: 'all-' + a, label: '全练' + units[a].name, mix: preset(3, 0) },
        { id: 'lean-' + a, label: '偏向' + units[a].name, mix: preset(2, 1) },
        { id: 'balanced', label: units[a].name + units[b].name + '均衡', mix: preset(1, 1) },
        { id: 'lean-' + b, label: '偏向' + units[b].name, mix: preset(1, 2) },
    ];
}
function mixFromOption(world, source) {
    const mix = trainingMix(world);
    const own = source && typeof source === 'object' ? source : {};
    Object.keys(own).forEach(kind => {
        if (mix[kind] === undefined) return;
        const value = Number(own[kind]);
        if (Number.isFinite(value)) mix[kind] = clamp(Math.round(value), 0, 3);
    });
    return mix;
}
function mixText(world, mix) {
    const units = factionUnits(world);
    return Object.keys(mix)
        .filter(kind => kind !== 'worker' && units[kind] && mix[kind] !== undefined)
        .map(kind => (units[kind].name || kind) + MIX_LEVELS[clamp(Math.round(Number(mix[kind]) || 0), 0, 3)].label)
        .join('、');
}
export function setPriority(world, index) {
    if (!world || world.mode !== 'campaign') return;
    const options = priorityOptionsFor(world);
    if (!options.length) return;
    world.priorityIndex = clamp(index, 0, options.length - 1);
    const option = options[world.priorityIndex];
    world.priority = option.id;
    world.mix = mixFromOption(world, option.mix);
    world.feedback = '兵种比例改为：' + option.label + '（' + mixText(world, world.mix) + '）。';
    logEvent(world, 'mix', '兵种比例改为 ' + option.label);
}
// 单独调某一兵种的档位：只改目标占比，不销毁单位、不动已付款训练。
export function setMix(world, kind, level) {
    if (!world || world.mode !== 'campaign') return;
    const type = factionUnits(world)[kind];
    if (!type || kind === 'worker') return;
    // 未解锁的兵种直说还缺哪项科技（读本族科技表），不默默存下一个用不上的档位。
    if (!unitUnlocked(world, kind)) {
        const node = type.unlock ? techNodeFor(world, type.unlock) : null;
        world.feedback = (type.name || kind) + '还没解锁：先排「' + (node ? node.name : (type.unlock || '前置')) + '」科技' + (node && node.line ? '（' + node.line + '线）' : '') + '。';
        return;
    }
    const value = clamp(Math.round(Number(level) || 0), 0, 3);
    const mix = trainingMix(world);
    mix[kind] = value;
    world.mix = mix;
    world.priority = 'custom';
    const text = mixText(world, mix);
    world.feedback = text + '：档位越高越优先补编。';
    logEvent(world, 'mix', text);
}

export function useKingOrder(world) {
    if (!world || world.mode !== 'campaign' || world.outcome) return '战役已结束';
    if (world.kingOrders <= 0) return '国王令已用完';
    world.kingOrders--;
    world.stats.orders++;
    // 已付款的训练订单必须保留；临时增援也占编制，不能绕过人口上限。
    const kind = priorityUnit(world);
    if (!kind) { world.feedback = '没有可训练的兵种，先检查本族 units 配置。'; return ''; }
    let recruited = 0;
    for (let i = 0; i < 2; i++) {
        if (spawnUnit(world, kind, newUnitRole(world))) recruited++;
    }
    // 回血候选统一走共享 kingOrderUnits：所有存活友军（含工人/雇佣兵/AI 盟友）+ officer，仍不含英雄。
    for (const unit of kingOrderUnits(world)) unit.hp = unit.maxHp;
    // 岗位重算只作用于 world.allies（officer 不在其中，role 不被改动）。
    world.allies.forEach(unit => {
        if (unit.alive) {
            unit.role = unit.kind === 'worker' || pointGuardPostByRole(unit.role) ? unit.role : (countRoles(world).guard < world.quotas.guard ? 'guard' : unit.role);
        }
    });
    world.feedback = '国王令：增援 ' + recruited + ' 名' + factionUnits(world)[kind].name + '，全体回满血' + (recruited < 2 ? '（其余编制已被部队或训练订单占用）' : '') + '。';
    logEvent(world, 'order', '国王令增援 ' + recruited + ' 名' + factionUnits(world)[kind].name);
    return '';
}

export function buildTower(world) {
    if (!world || world.mode !== 'campaign') return '不在战役中';
    if (world.outcome) return '这一局已经结束';
    const towerNow = findStructure(world, 'tower');
    if (towerNow && towerNow.alive) return '王城箭塔已经建好了。';
    const towerCost = scaledTowerCost(world, KEEP_TOWER_RULES.cost);
    if (!playerAffordable(world, towerCost)) {
        return '修箭塔还' + playerShortageText(world, towerCost) + '（需要 ' + costParts(towerCost) + '）。';
    }
    if (!maybeBuild(world)) return '修箭塔没开工：王城已经不在了。';
    // 成功也要给一句回话：以前这里什么都不写，玩家点完看不到任何反馈。
    world.feedback = '箭塔已在王城旁落成：' + KEEP_TOWER_RULES.brief + '。';
    logEvent(world, 'build', '修建箭塔');
    return '';
}

export function surrenderCampaign(world) {
    if (!world || world.mode !== 'campaign' || world.outcome) return '这一局已经结束';
    world.feedback = '已下令撤军，本局判负。';
    logEvent(world, 'end', '玩家下令撤军');
    finish(world, 'defeat');
    return '';
}

export function settleCampaign(world, progress) {
    if (!world || !world.report || world.settled) return null;
    world.settled = true;
    const report = Object.assign({}, world.report);
    if (world.outcome === 'victory') {
        const medals = world.report.keepRate >= 70 ? world.level.reward.medals + 1 : world.level.reward.medals;
        const result = recordClear(progress, world.levelId, medals, world.report.seconds);
        report.medals = result.medalsAwarded;
        report.first = result.first;
        report.allCleared = result.allCleared;
        report.cause = campaignVictoryCause(world);
        report.ledger = (world.log || []).slice(-8);
    } else {
        const keep = findStructure(world, 'keep');
        report.medals = 0;
        report.first = false;
        // 日报只陈述实际发生的事，不再固定把失败归因于守备低或国王令晚。
        const facts = '用时 ' + report.seconds + ' 秒，击退 ' + (world.waves.cleared || 0) + ' 波，阵亡 ' + report.lost + ' 名，收尾时金 ' + Math.floor(world.resources.gold) + ' 木 ' + Math.floor(world.resources.wood) + ' 石 ' + Math.floor(Number(world.resources.stone) || 0) + ' 粮 ' + Math.floor(Number(world.resources.food) || 0) + '。';
        report.cause = (keep && keep.hp <= 0 ? '王城生命归零。' : '本局以非胜利方式结束。') + facts + '最后记录：' + lastLogText(world) + '。';
        report.ledger = (world.log || []).slice(-8);
    }
    settleRoster(world, progress, report);
    return report;
}

export { PRIORITY_OPTIONS };
