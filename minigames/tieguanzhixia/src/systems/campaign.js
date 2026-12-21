// 战役玩法：经济、编制、城主 AI、部队、建筑、波次、地形、迷雾与胜负。
// 英雄本体仍由 heroCombat 更新；战役敌人标记 external，由本模块驱动。
import { createCombatState, applyDamageToEnemy, applyDamageToHero, spawnEffect } from './heroCombat.js';
import { fireShot, tickShots } from './projectiles.js';
import { moveCampaignUnit, campaignCanWalk, campaignRampAt, campaignDeepWaterAt } from '../world/campaignNavigation.js';
import { prepareCampaignCrowd, resolveCampaignCrowd } from '../world/campaignCrowd.js';
import { HERO_ARCHETYPES, UNIT_TYPES, canStrikeFlying, PRIORITY_OPTIONS, MIX_LEVELS, mixFromPreset, levelById, LEVELS, DEVELOP_PLANS, DEVELOP_RULES, SUBBASE_RULES, SUBBASE_WORKS, subBaseWork, POINT_GUARD_RULES, pointGuardPost, pointGuardPostByRole, POINT_BUILD_RULES, pointBuildChoice, KEEP_TOWER_RULES, UNIT_UPGRADE_RULES, RUINS_RULES, LUMBER_RULES, PASS_RULES, ROCK_OBSTACLE_RULES, TREE_OBSTACLE_RULES, ENEMY_BASE, FOG_RULES, ENEMY_SIGHT_RULES, CLIFF_RULES, MUD_RULES, KEEP_UPGRADES, TECH_LINES, techNodeById } from '../config/campaign.js';
import { progressBonus, recordClear, saveProgress } from './progress.js';
import { createWorkerEconomy, initializeWorker, updateWorkerEconomy, tickWorkerEconomy, updateWorkerDispatch, recordWorkerSpending, recordWorkerLoss, subBasePayback } from './workerEconomy.js';
import { campaignOrderAnchor, campaignStation, campaignEnemyVisible, campaignTargetVisible, getFollowAttackTarget } from './campaignOrders.js';
import { updateCampaignObjective, campaignVictoryCause } from './campaignObjectives.js';
export { getCampaignTargets, canCampaignCommand, setCampaignCommand, defaultCampaignCommandTarget, getFollowAttackTarget } from './campaignOrders.js';

import { campaignLineOfSight, treeBlocksSight } from '../world/campaignSight.js';
import { applySceneCampaignTerrain } from '../world/campaignTerrain.js';
import { deriveCampaignLayout } from '../world/campaignLayout.js';
import { initializeTactics, announceTacticalWave, tacticalLane, tacticalRouteTarget, tickTactics } from './chapterTactics.js';
import { initializeRoster, tickRoster, rosterKill, settleRoster, officerTarget } from './campaignRoster.js';
import { sceneNodeActive, initializeChapter, tickChapter, chapterKill, chapterMissionTarget } from './campaignChapters.js';

const CELL = 48;
const AI_INTERVAL = 0.5;
// 同一条卡点按“原因类别”重记的最小间隔：缺金数额每秒都在变，不去重会把日报刷满。
const BLOCKED_LOG_GAP = 8;
const FOG_INTERVAL = 0.2;
const MAX_ALLIES = 40;
const MAX_ENEMIES = 40;
const EPS = 0.000001;
const LOG_LIMIT = 60;
// 跟随兵原地卡住多久后先停下待命，不再反复侧身让路；与英雄拉开这个距离后重新跟上。
const REST_STALL_SECONDS = 3.0;
const REFOLLOW_DIST = 180;
// 徘徊判定：每过 ROAM_WINDOW 回看一次净位移，窗口内挪不出 ROAM_LIMIT 像素就算原地打转；
// 累计 REST_ROAM_SECONDS 后停下，避免小步来回晃动把卡住计时反复清零。
const ROAM_WINDOW = 2.0;
const ROAM_LIMIT = 26;
const REST_ROAM_SECONDS = 2.5;

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// 原地压缩存活单位：不每帧新建数组，减少垃圾回收。
function compactAlive(list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) { const item = list[i]; if (item.alive) list[n++] = item; }
    list.length = n;
    return list;
}
const finite = value => typeof value === 'number' && Number.isFinite(value);
/** 台账与日报共用的真实事件记录：只写已经发生的事实，供面板和结算解释因果。 */
function logEvent(world, kind, text) {
    if (!world.log) world.log = [];
    world.log.push({ t: Math.max(0, Math.round(world.elapsed || 0)), kind, text });
    if (world.log.length > LOG_LIMIT) world.log.shift();
}
function lastLogText(world) {
    const list = world.log || [];
    const item = list[list.length - 1];
    return item ? item.t + ' 秒：' + item.text : '没有记录';
}
// 第一关强引导：一屏只教一个动作，界面会高亮对应控件并用遮罩挡住其他入口，可随时跳过。
// 文案对应新版界面：底部四个常用按钮、右侧「更多」二级页与右侧抽屉。
export const TUTORIAL_STEPS = [
    { id: 'move', text: '按住左下摇杆拖动（或按 WASD／方向键），把英雄往右前方带。' },
    { id: 'quota', text: '拖动左上角兵力条改守备与出战人数，或点「兵种」打开配比弹窗，城防和机动部队会按额度分批转编。' },
    { id: 'order', text: '在「指挥」里把目标选成「敌军前哨」，再点「进攻/占领目标」发令。' },
    { id: 'follow', text: '再点左上角「跟随英雄」，部队只打英雄身边的敌人，不会自己推图。' },
    { id: 'more', text: '点右侧「更多」，分点、发展、英雄、军需都收在这个二级页里。' },
    { id: 'dev', text: '在「更多」里点「发展」，建造计划、排程和台账都在这里。' },
    { id: 'ledger', text: '点「台账」：正在做、卡在哪、预计多久都写在这；金币木材运回王城才入库。' },
    { id: 'fight', text: '靠近野怪会自动普攻，按「盾击」清兵开路；拆建筑交给部队，别让英雄硬拆。' },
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
    if (id === 'quota') return world.stats.quotaChanges >= 1;
    if (id === 'order') return world.command.type === 'attack' && world.command.targetId === 'outpost';
    if (id === 'follow') return world.command.type === 'follow';
    if (id === 'more') return guideCount(world, 'more') > 0;
    if (id === 'dev') return guideCount(world, 'dev') > 0;
    if (id === 'ledger') return guideCount(world, 'ledger') > 0 || ((world.economy.deliveredWood || 0) + (world.economy.deliveredGold || 0)) > 0;
    if (id === 'fight') {
        const heroHit = (world.combat.normalHits || 0) + (world.combat.shieldHits || 0) + (world.combat.skillHits || 0);
        // 已击杀、英雄已出手命中过敌人，或身边近处有可见野怪，都算完成“清兵开路”这一步。
        return world.combat.kills >= 1 || heroHit > 0 || Boolean(enemyNear(world, world.hero.x, world.hero.y, 180));
    }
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
        world.feedback = '引导完成：清兵、调守备、发令、看台账都能继续用。';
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

export function heroEffectiveConfig(config, heroId, bonus) {
    const hero = HERO_ARCHETYPES[heroId] || HERO_ARCHETYPES.guard;
    const b = bonus || {};
    const c = Object.assign({}, config);
    c.heroId = hero.id;
    c.heroName = hero.name;
    c.heroSkill = Object.assign({ name: hero.skillName }, hero.skill);
    c.heroHealth = config.heroHealth * hero.hpMul * (1 + (b.heroHealthMul || 0));
    c.heroSpeed = config.heroSpeed * hero.speedMul;
    c.heroAttack = config.heroAttack * hero.attackMul * (1 + (b.heroAttackMul || 0));
    c.heroAttackRange = config.heroAttackRange * hero.rangeMul;
    c.heroAttackInterval = config.heroAttackInterval * (1 - Math.min(0.5, b.heroAttackSpeed || 0));
    c.shieldDamage = config.shieldDamage * hero.skillMul * (1 + (b.heroSkillMul || 0));
    c.dashDistance = config.dashDistance * (1 + (b.dashMul || 0));
    c.heroRespawnSeconds = config.heroRespawnSeconds * (1 - Math.min(0.6, b.respawnCut || 0));
    c.shieldStun = config.shieldStun * (1 + (b.shieldStunMul || 0));
    return c;
}

function structureFrom(node, kind, team, hp, radius) {
    const t = node.transform;
    return {
        id: kind, kind, team, x: t.x, y: t.y, w: t.width, h: t.height,
        hp, maxHp: hp, radius: radius || Math.max(t.width, t.height) * 0.5,
        alive: true, hurtTime: 0, capture: 0, cooldown: 0,
        // 建筑在地图里的原节点标识：摧毁后据此撤掉原地标碰撞体。
        nodeId: node.id || '',
    };
}

export function createCampaignWorld(config, progress, levelId, map) {
    const level = levelById(levelId);
    map = deriveCampaignLayout(map, level.id);
    const hero = HERO_ARCHETYPES[progress.hero] || HERO_ARCHETYPES.guard;
    const bonus = progressBonus(progress, progress.threat);
    const combatConfig = heroEffectiveConfig(config, hero.id, bonus);
    const world = createCombatState(combatConfig, map);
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

    // R5-1 第二个点位：河湾林场开局中立，要有真部队在场才能占领；占下来后每趟木材 +25%。
    // 只加一个可占领的目标，不改寻路、不充当攻城目标。
    if (lumberNode && lumberNode.transform) {
        world.structures.push(structureFrom(lumberNode, 'lumberCamp', 'neutral', 700, 90));
    }
    // R5-1 第三个点位：商路关隘开局中立，占下后之后出动的敌军行军速度 -20%。
    if (passNode && passNode.transform) {
        world.structures.push(structureFrom(passNode, 'pass', 'neutral', 700, 90));
    }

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
            id: 'farm', kind: 'farm', team: 'player', x: farmSpot.x, y: farmSpot.y,
            w: 86, h: 62, hp: 400, maxHp: 400, radius: 40, alive: true, hurtTime: 0, capture: 0, cooldown: 0,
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
    world.income = { gold: 0, wood: 0, mine: false };
    world.training = [];
    // R5-3 当地招募：占下的分点各有一个本地队列，招出来直接在分点旁到岗，仍占同一份总编制。
    world.localRecruit = [];
    world.cap = config.formationLimits[0] + (bonus.capBonus || 0);
    world.workerCap = Math.min(12, config.workerLimit + (bonus.workerCap || 0));
    // R4 城内发展：玩家只选纲领，主城升级、建筑与三线科技由城主排程。
    world.develop = {
        plan: 'balanced',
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
    world.quotas = { guard: Math.min(world.cap, 4), mine: 0, pass: 0, lumber: 0 };
    world.pointGuard = { mine: POINT_GUARD_RULES.defaultMode, pass: POINT_GUARD_RULES.defaultMode, lumber: POINT_GUARD_RULES.defaultMode };
    world.priority = 'balanced';
    world.priorityIndex = 2;
    // 默认中/中：与旧“盾弓均衡”预设等效，老入口改档时再重新映射。
    world.mix = mixFromPreset(2);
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
    world.serial = 0;
    world.outcome = null;
    world.outcomeAge = 0;
    world.report = null;
    const objectiveSeconds = level.objective.type === 'capture' ? (level.objective.seconds || 90) : (level.objective.seconds || 0);
    world.objective = {
        type: level.objective.type,
        target: level.objective.target,
        seconds: objectiveSeconds,
        progress: 0,
        heldSeconds: 0,
        done: false,
        text: '',
    };
    const waitsForCapture = level.objective.type === 'capture';
    world.waves = { index: 0, nextAt: waitsForCapture ? Infinity : (level.waves.at[0] || 60), spawned: 0, cleared: 0, startedAt: waitsForCapture ? null : 0 };
    world.command = level.objective.type === 'survive'
        ? { type: 'defend', targetId: 'keep', label: '驻守王城', revision: 0 }
        : { type: 'follow', targetId: '', label: '跟随英雄', revision: 0 };
    world.stats = { kills: 0, trained: 0, lost: 0, quotaChanges: 0, commandChanges: 0, blocked: 0, orders: 0, chopped: 0, built: 0, highBonus: 0, lowPenalty: 0, explored: 0, localRecruited: 0, localRefunded: 0, pointTowerShots: 0 };
    world.feedback = level.tip || '机动部队默认跟随；选择点位后下令，城主只负责按编制补兵。';

    const fog = level.fog === 'dense' ? 3 : 5;
    const cols = Math.ceil(map.width / CELL);
    const rows = Math.ceil(map.height / CELL);
    world.fog = { cols, rows, cell: CELL, state: new Uint8Array(cols * rows), timer: 0, heroRadius: fog, allyRadius: 3, baseRadius: 5, sparse: level.fog === 'dense', unknown: cols * rows, seenCells: 0, visibleCells: 0, version: 0 };

    // 世界会由战役系统浅拷贝进现有Store；命中记录须提前创建并保持共享引用。
    world.lastTerrainHit = { source: '', scale: 1, base: 0, damage: 0 };
    // 远程攻击的可见投射物；与世界一起创建，Store 原地改同一份数组，不必每帧重建。
    world.shots = [];
    world.hooks = {
        damageHero: amount => applyDamageToHero(world, amount * (1 - Math.min(.5, bonus.damageTakenCut || 0)) * (bonus.cliffRelic && !highGround(world, world.hero.x, world.hero.y) ? 1.1 : 1), combatConfig),
        attackRange: (source, target, base) => base * (source.id === 'ranger' && highGround(world, source.x, source.y) && !highGround(world, target.x, target.y) ? 1.15 : 1),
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
            const result = applyDamageToEnemy(world, enemy, amount, kind, combatConfig, source || world.hero);
            if (alive && !enemy.alive) rosterKill(world, enemy, source || world.hero);
            return result;
        },
        // R5-6：英雄普攻砸挡路岩石——落石堆掉耐久，砸开后拆掉它那份碰撞体；巨岩只给“砸不动”的反馈。
        findBlockingRock: (x, y, range) => findBlockingRock(world, x, y, range),
        damageRock: (rockId, amount) => hitRockObstacle(world, rockId, amount),
        treeFelled: tree => fellTree(world, tree),
        effect: (kind, unit, duration, damage, extra) => spawnEffect(world, kind, unit, duration, damage, extra),
    };

    world.hooks.onEnemyDefeated = (enemy, source) => { rosterKill(world, enemy, source); chapterKill(world, enemy); };
    initializeRoster(world, progress, config, heroEffectiveConfig);
    initializeChapter(world);
    initializeTactics(world);
    // 开局部署：2 名工人 + 2 名守备兵，前哨常驻 2 名敌兵。
    for (let i = 0; i < level.start.workers; i++) spawnUnit(world, 'worker', 'worker');
    spawnUnit(world, 'shield', 'guard');
    spawnUnit(world, 'archer', 'guard');
    // 常驻守军人数从关卡配置读（enemy.outpostGuard / enemy.nestGuard），不再是固定前哨 2 名、主寨一个不派。
    spawnGarrison(world, world.structures.find(item => item.kind === 'outpost'), level.enemy.outpostGuard, ENEMY_BASE.defaultOutpostGuard);
    spawnGarrison(world, world.structures.find(item => item.kind === 'nest'), level.enemy.nestGuard, ENEMY_BASE.defaultNestGuard);
    // 第一关教学野怪：按场景 wild_spawn 出生点摆在英雄出门的商路上，配合引导收尾“清兵开路”。
    // 守在原位、不属于进攻波次，不影响摧毁前哨的关卡目标；其余关卡不额外放野怪。
    if (level.id === 1) {
        // wild_spawn 出生点在场景文档里是 visible:false 的逻辑节点，map.nodes 已被过滤，
        // 必须回到 map.document.nodes 取坐标（与练习场景读野怪出生点的来源一致）。
        const sourceNodes = (map.document && map.document.nodes) || map.nodes || [];
        const wildNodes = sourceNodes.filter(node => {
            const tags = (node.gameplay && node.gameplay.tags) || [];
            const t = node.transform;
            return tags.includes('wild_spawn') && sceneNodeActive(node, level.id) && t && Number.isFinite(t.x) && Number.isFinite(t.y);
        });
        wildNodes.forEach(node => {
            const spot = walkableSpot(world, node.transform.x, node.transform.y);
            spawnEnemy(world, spot.x, spot.y, 'grunt');
        });
    }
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
    return world;
}

function spawnUnit(world, kind, role, spawnAt) {
    if (world.allies.filter(unit => unit.alive).length >= MAX_ALLIES) return null;
    const roles = countRoles(world);
    const queued = world.training.filter(item => (item.kind === 'worker') === (kind === 'worker')).length;
    if (kind === 'worker' ? roles.worker + queued >= world.workerCap : roles.total + queued >= world.cap) return null;
    const type = UNIT_TYPES[kind];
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
        speed: type.speed,
        range: kind === 'archer' ? type.range * (1 + (world.bonus.archerRangeMul || 0)) : type.range,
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
    };
    if (kind === 'worker') initializeWorker(world, unit);
    else unit.state = role === 'guard' || Boolean(pointGuardPostByRole(role)) ? 'guard' : 'march';
    world.allies.push(unit);
    return unit;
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

function spawnEnemy(world, x, y, kind, waveId = 0, squad = '') {
    if (world.enemies.filter(enemy => enemy.alive).length >= MAX_ENEMIES) return null;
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
    };
    world.enemies.push(enemy);
    return enemy;
}

function findStructure(world, kind) {
    return world.structures.find(item => item.kind === kind);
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
    // 每个分点最多 5 名驻守；兵营加成只在这个硬上限内生效，不会顶破 5 名。
    return Math.min(POINT_GUARD_RULES.maxPerPost || 5, post.max + bonus, room);
}
function pointGuardTarget(world, kind) {
    if (!pointPostOwned(world, kind)) return 0;
    return clamp(Math.round(Number(world.quotas[kind]) || 0), 0, pointGuardLimit(world, kind));
}
/** 所有分点守备额度合计：和主城守备一起占同一份总编制。 */
function postGuardTotal(world) {
    return POINT_GUARD_RULES.posts.reduce((sum, post) => sum + pointGuardTarget(world, post.kind), 0);
}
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

function inZone(zone, x, y) {
    return zone && x >= zone.x - zone.w / 2 && x <= zone.x + zone.w / 2 && y >= zone.y - zone.h / 2 && y <= zone.y + zone.h / 2;
}

// 逐个比对地形区：热路径上每帧调上百次，不再为每次判定新建闭包。
function zoneHit(zones, x, y) {
    if (!zones) return false;
    for (let i = 0; i < zones.length; i++) {
        const zone = zones[i];
        if (zone && x >= zone.x - zone.w / 2 && x <= zone.x + zone.w / 2 && y >= zone.y - zone.h / 2 && y <= zone.y + zone.h / 2) return true;
    }
    return false;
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
        world.feedback = '箭塔被拆掉了，守备压力变大。';
        logEvent(world, 'structure', '箭塔被拆');
    }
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

function updateObjective(world) {
    if (updateCampaignObjective(world) && !world.outcome && (world.levelId !== 9 || (world.chapter && world.chapter.commanderDefeated))) {
        world.feedback = campaignVictoryCause(world);
        finish(world, 'victory');
    }
}

function enemyNear(world, x, y, radius, requireSight = false, attacker = undefined) {
    let best = null, bestD = radius;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !campaignEnemyVisible(world, enemy)) continue;
        // 传了出手方就按飞行规则过滤：近战兵打不到飞行兵不会白追，箭塔等工事火力可以。
        if (attacker !== undefined && enemy.flying && !canStrikeFlying(attacker, world.hero)) continue;
        const d = Math.hypot(enemy.x - x, enemy.y - y);
        if (d < bestD) { bestD = d; best = enemy; }
    }
    return best ? { enemy: best, distance: bestD } : null;
}

// R5-3 就近支援：矿点附近（支援半径内）有己方单位被敌人贴身时，矿点守备可以去救。
function nearbyAllyThreat(world, x, y, radius) {
    let best = null, bestD = radius;
    for (const ally of world.allies) {
        if (!ally.alive || ally.hp <= 0) continue;
        const d = Math.hypot(ally.x - x, ally.y - y);
        if (d > bestD) continue;
        const foe = enemyNear(world, ally.x, ally.y, POINT_GUARD_RULES.rescueRange, true);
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
    updateWorkerEconomy(world, unit, dt);
}

function allyAttack(world, unit, target, dt) {
    if (!campaignEnemyVisible(world, target) || !campaignLineOfSight(world, unit.x, unit.y, target.x, target.y)) return;
    if (target.flying && !canStrikeFlying(unit, world.hero)) return;
    unit.cooldown -= dt;
    if (unit.cooldown > EPS) {
        unit.state = 'attack';
        return;
    }
    unit.cooldown = unit.interval * (unit.auraInterval || 1);
    // 弓手放箭、飞行兵投掷：近战兵 shotStyle 返回空串，这里自然什么都不画。
    fireShot(world, unit, target);
    const scale = damageScale(world, unit.x, unit.y, target.x, target.y, unit);
    if (target.health !== undefined) {
        world.hooks.damageEnemy(target, unit.attack * (unit.auraCrit > 0 && Math.random() < unit.auraCrit ? 1.5 : 1), unit.kind === 'archer' ? 'arrow-hit' : 'unit-hit', unit);
        if (target.alive === false) { world.stats.kills++; }
    } else if (target.hp !== undefined) {
        damageStructure(world, target, unit.attack * scale * 1.4, 'unit');
    }
    unit.state = 'attack';
}

function pickUnitTarget(world, unit) {
    const command = world.command;
    const post = Boolean(unitPostRule(unit));
    const postKind = post ? unitPostRule(unit).kind : '';
    const anchored = unit.role === 'guard' || post || world.ai.defend || command.type !== 'attack' || command.targetId === 'mine';
    if (unit.role === 'mobile' && command.type === 'regroup' && !world.ai.defend) return null;
    const anchor = anchored ? campaignOrderAnchor(world, unit) : unit;
    if (!anchor || (anchored && dist(unit, anchor) > (anchor.kind === 'keep' ? 600 : 420))) return null;
    // R5-3：分点守备按本点的死守/就近支援换出手范围；就近支援还会去救分点附近被围的己方单位。
    const postMode = postKind ? pointGuardMode(world, postKind) : '';
    const radius = post
        ? (postMode === 'hold' ? POINT_GUARD_RULES.holdLeash : POINT_GUARD_RULES.supportLeash)
        : unit.role === 'guard' ? 340 : 240;
    const found = enemyNear(world, anchor.x, anchor.y, radius, true, unit);
    if (found) return found.enemy;
    if (post && postMode === 'support') {
        const rescue = nearbyAllyThreat(world, anchor.x, anchor.y, POINT_GUARD_RULES.supportRadius);
        if (rescue) return rescue;
    }
    if (unit.role === 'mobile' && command.type === 'follow' && !world.ai.defend) {
        const nearby = getFollowAttackTarget(world);
        if (nearby) return nearby;
    }
    if (unit.role === 'mobile' && !world.ai.defend && command.type === 'attack' && command.targetId !== 'mine') {
        const target = findStructure(world, command.targetId);
        if (target && target.alive && target.team === 'enemy') return target;
    }
    return null;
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
    // 飞行兵无视地形：不会因为停在墙面/水面上被判成非法站位而原地罚站。
    if (!unit.flying && !campaignCanWalk(world, unit.x, unit.y, unit)) {
        moveUnit(world, unit, unit.x, unit.y, unit.speed, dt, 0);
        return;
    }
    const target = pickUnitTarget(world, unit);
    // 建筑碰撞体比命中半径大，按目标半径补足，避免部队贴着墙永远打不到。
    const rangedBonus = target && unit.kind === 'archer' && highGround(world, unit.x, unit.y) && !highGround(world, target.x, target.y) ? 1.15 : 1;
    const range = unit.range * rangedBonus + (target && target.radius ? target.radius : 0);
    if (target) {
        unit.resting = false;
        const d = dist(unit, target);
        if (d > range) {
            unit.state = 'march';
            moveUnit(world, unit, target.x, target.y, unit.speed, dt, range);
        } else if (!campaignEnemyVisible(world, target) || !campaignLineOfSight(world, unit.x, unit.y, target.x, target.y)) {
            const flank = firingPosition(world, unit, target, range);
            unit.state = 'march';
            if (flank) moveUnit(world, unit, flank.x, flank.y, unit.speed, dt, 3);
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

function updateAlly(world, unit, dt) {
    if (!unit.alive) return;
    if (unit.hp <= 0) {
        // 工人倒下前先把背上的货记成损耗，未采出的储量不算交付。
        if (unit.kind === 'worker') recordWorkerLoss(world, unit);
        unit.alive = false; unit.carry = 0; unit.carryKind = '';
        world.stats.lost++;
        return;
    }
    unit.cooldown = Math.max(0, unit.cooldown - dt);
    unit.hurtTime = Math.max(0, unit.hurtTime - dt);
    if (unit.kind === 'worker') { updateWorker(world, unit, dt); return; }
    // 医疗兵先给附近受伤的同伴与英雄回血，再照常跟着军令走。
    if (unit.heal) stepAllyHeal(world, unit, dt);
    updateSoldier(world, unit, dt);
    // R5-5 两栖：记录涉水佣兵真的进了深水（汬渡）的次数，供面板写“汬渡 N 次”。
    if (unit.kind === 'wader') {
        const wet = campaignDeepWaterAt(world, unit.x, unit.y);
        if (wet && !unit.swimming) {
            unit.swimming = true;
            world.stats.waderSwims = (world.stats.waderSwims || 0) + 1;
        } else if (!wet) unit.swimming = false;
    }
    if (unit.hp <= 0) {
        unit.alive = false;
        world.stats.lost++;
    }
}

function enemySightRadius(world, enemy) {
    const base = highGround(world, enemy.x, enemy.y) ? ENEMY_SIGHT_RULES.high : ENEMY_SIGHT_RULES.base;
    const dense = world.level && world.level.fog === 'dense';
    return dense ? base * ENEMY_SIGHT_RULES.denseFogMul : base;
}
function enemyTarget(world, enemy) {
    const home = { x: enemy.homeX, y: enemy.homeY };
    if (!enemy.waveId && dist(enemy, home) > 420) { enemy.chasing = false; enemy.targetKind = ''; return { kind: 'rally', ref: null, x: home.x, y: home.y }; }
    const hero = world.hero;
    // R5-6 锁敌边界：敌军只锁自己看得见的距离——基础 210 像素，站上高地 240；看不见就不追也不打。
    // 以前不管看不看得见都硬追 300 像素，玩家退进黑雾也会被前哨守军摸到。
    const sight = enemySightRadius(world, enemy);
    const trees = nearbyTrees(world, enemy.x, enemy.y, sight + 120);
    const sees = (x, y) => campaignLineOfSight(world, enemy.x, enemy.y, x, y, trees);
    let best = hero && !hero.down && campaignCanWalk(world, hero.x, hero.y) && sees(hero.x, hero.y) ? { kind: 'hero', ref: hero, x: hero.x, y: hero.y } : null;
    let bestD = best ? dist(enemy, best) : sight;
    for (const ally of world.allies) {
        if (!ally.alive || ally.hp <= 0 || ally.kind === 'worker') continue;
        // 敌方近战兵与医疗兵打不到我方飞行兵，不会去追。
        if (ally.flying && !canStrikeFlying(enemy, world.hero)) continue;
        const d = dist(enemy, ally);
        if (d < bestD && sees(ally.x, ally.y)) { bestD = d; best = { kind: 'ally', ref: ally, x: ally.x, y: ally.y }; }
    }
    const officer = officerTarget(world);
    if (officer && dist(enemy, officer) < bestD && sees(officer.x, officer.y)) { best = { kind: 'ally', ref: officer, x: officer.x, y: officer.y }; bestD = dist(enemy, officer); }
    if (best && bestD <= sight) {
        enemy.chasing = true;
        enemy.targetKind = best.kind;
        enemy.lostSight = false;
        return best;
    }
    // 刚丢掉目标：前哨守军退回原位，并在台账记一条原因（同一次丢失只记一条）。
    if (enemy.chasing) {
        enemy.chasing = false;
        if (!enemy.lostSight && !enemy.waveId && campaignEnemyVisible(world, enemy)) {
            enemy.lostSight = true;
            logEvent(world, 'intel', '视野内敌军丢失目标，退回原处待命');
        }
    }
    enemy.targetKind = '';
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

// 我方医疗兵：给附近伤得最重的己方单位（包括英雄）回血，飘一个绿色 +N。
function stepAllyHeal(world, healer, dt) {
    const rule = healer.heal;
    healer.healTimer = Math.max(0, (healer.healTimer || 0) - dt);
    if (healer.healTimer > 0) return;
    let best = null, bestRatio = 0.999, bestHealth = 0, bestMax = 0;
    const consider = (target, health, max) => {
        if (!(max > 0) || !(health > 0)) return;
        if (dist(healer, target) > rule.radius) return;
        const ratio = health / max;
        if (ratio < bestRatio) { bestRatio = ratio; best = target; bestHealth = health; bestMax = max; }
    };
    for (const other of world.allies) {
        if (!other.alive || other === healer) continue;
        consider(other, other.hp, other.maxHp);
    }
    // 英雄不在 world.allies 名单里，以前只遍历兵导致医疗兵从来治不到英雄；
    // 这里单独算一份，倒地时不能靠回血站起来（得等自动回城复活）。
    const hero = world.hero;
    if (hero && !hero.down) consider(hero, hero.health, hero.maxHealth);
    if (!best) { healer.healTimer = 0.4; return; }
    healer.healTimer = rule.interval;
    const amount = Math.min(rule.amount, bestMax - bestHealth);
    if (amount <= 0) return;
    if (best === hero) best.health = bestHealth + amount;
    else best.hp = bestHealth + amount;
    fireShot(world, healer, best, { style: 'mote' });
    world.hooks.effect('heal', best, 0.5, amount);
    world.stats.heals = (world.stats.heals || 0) + 1;
}

// 敌方医疗兵：同样给附近伤得最重的敌兵回血。
function stepEnemyHeal(world, healer, dt) {
    const rule = healer.heal;
    healer.healTimer = Math.max(0, (healer.healTimer || 0) - dt);
    if (healer.healTimer > 0) return;
    let best = null, bestRatio = 0.999;
    for (const other of world.enemies) {
        if (!other.alive || other === healer) continue;
        if (!(other.maxHealth > 0) || !(other.health > 0)) continue;
        if (dist(healer, other) > rule.radius) continue;
        const ratio = other.health / other.maxHealth;
        if (ratio < bestRatio) { bestRatio = ratio; best = other; }
    }
    if (!best) { healer.healTimer = 0.4; return; }
    healer.healTimer = rule.interval;
    const amount = Math.min(rule.amount, best.maxHealth - best.health);
    if (amount <= 0) return;
    best.health += amount;
    fireShot(world, healer, best, { style: 'mote', foe: true });
    world.hooks.effect('heal', best, 0.5, amount);
    world.stats.enemyHeals = (world.stats.enemyHeals || 0) + 1;
}

function updateEnemyCampaign(world, enemy, dt) {
    if (!enemy.alive) return;
    enemy.hurtTime = Math.max(0, enemy.hurtTime - dt);
    if (enemy.stunRemaining > EPS) { enemy.stunRemaining -= dt; return; }
    if (enemy.heal) stepEnemyHeal(world, enemy, dt);
    if (!enemy.flying && !campaignCanWalk(world, enemy.x, enemy.y)) {
        moveUnit(world, enemy, enemy.x, enemy.y, enemy.speed, dt, 0);
        return;
    }
    const missionTarget = enemyTarget(world, enemy);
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
        moveUnit(world, enemy, target.x, target.y, enemy.speed * pointSlowMul(world, enemy.x, enemy.y), dt, range);
        return;
    }
    if (target.kind === 'rally') return;
    if (Math.max(0, d - (target.ref.radius || 0)) > enemySightRadius(world, enemy) || !campaignLineOfSight(world, enemy.x, enemy.y, target.x, target.y)) return;
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    if (enemy.attackCooldown > EPS) return;
    enemy.attackCooldown = enemy.attackInterval;
    // 敌方飞行兵在 120 像素外开火，先飞一发再结算，避免「凭空掉血」；近战敌兵不画。
    fireShot(world, enemy, target, { foe: true });
    const scale = damageScale(world, enemy.x, enemy.y, target.x, target.y);
    if (target.kind === 'hero') {
        world.hooks.damageHero(enemy.attackDamage * scale);
    } else if (target.kind === 'ally') {
        target.ref.hp -= enemy.attackDamage * scale * (target.ref.auraTaken || 1) * (world.bonus.cliffRelic && !highGround(world, target.ref.x, target.ref.y) ? 1.1 : 1);
        target.ref.hurtTime = 0.3;
        world.hooks.effect('enemy-attack', target.ref, 0.3, enemy.attackDamage);
    } else {
        damageStructure(world, target.ref, enemy.attackDamage * scale, 'enemy');
    }

}

function updateEconomy(world, config, dt) {
    // 不再凭工人数按秒发钱；这里只维护实际交付的只读统计与入库浮字。
    tickWorkerEconomy(world, dt);
    // 城主每半秒重算一次派工：基础伐木、家矿容纳、外矿路线与收益。
    updateWorkerDispatch(world, dt);
}

function countRoles(world) {
    // R5-3：分点守备也是岗位之一，没人在岗时计 0，不能用 undefined 参与比较。
    const result = { guard: 0, mobile: 0, worker: 0, total: 0 };
    POINT_GUARD_RULES.posts.forEach(post => { result[post.role] = 0; });
    for (const ally of world.allies) {
        if (!ally.alive) continue;
        result[ally.role] = (result[ally.role] || 0) + 1;
        if (ally.kind !== 'worker') result.total++;
    }
    return result;
}

// 单一资源池：金、木、石、口粮；判定与扣费走同一份表，不单独给某种资源开后门。
const RESOURCE_KINDS = ['gold', 'wood', 'stone', 'food'];
const RESOURCE_NAMES = { gold: '金', wood: '木', stone: '石', food: '粮' };
function resourceShortage(world, cost) {
    const parts = [];
    RESOURCE_KINDS.forEach(kind => {
        const need = (cost[kind] || 0) - (Number(world.resources[kind]) || 0);
        if (need > 0) parts.push('缺' + RESOURCE_NAMES[kind] + ' ' + Math.ceil(need));
    });
    return parts;
}

function affordable(world, cost) {
    return RESOURCE_KINDS.every(kind => (Number(world.resources[kind]) || 0) >= (cost[kind] || 0));
}

function pay(world, cost) {
    RESOURCE_KINDS.forEach(kind => { if (cost[kind]) world.resources[kind] = (Number(world.resources[kind]) || 0) - cost[kind]; });
    recordWorkerSpending(world, cost);
}

function shortageText(world, cost) {
    return resourceShortage(world, cost).join(' / ');
}

/** 每兵种四档权重：停0/低1/中2/高3；按“目标占比－实际占比”的缺口挑下一个开训兵种。 */
export function chooseTrainKind(world, role = newUnitRole(world)) {
    // 船坞建成后涉水佣兵才进候选；没解锁时只有盾兵与弓手。马廐建成后游骑才进候选。
    // 医疗兵与飞行兵是基础兵种，一直在候选里；游骑与涉水佣兵要先建对应科技。
    const kinds = ['shield', 'archer', 'medic', 'flyer'];
    if (world.develop && world.develop.dock) kinds.push('wader');
    if (world.develop && world.develop.stable) kinds.push('rider');
    const mix = world.mix || { shield: 2, archer: 2 };
    const preference = role === 'mobile' ? { shield: 0.9, archer: 1, rider: 1.35, wader: 1.1, medic: 0.8, flyer: 1.15 } : { shield: 1.3, archer: 1.25, rider: 0.75, wader: 0.85, medic: 1, flyer: 0.9 };
    const weightOf = kind => Math.max(0, mix[kind] || 0) * preference[kind];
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
    return chooseTrainKind(world) || 'shield';
}
/** 预计时间只看真实订单与真实运回速度；速度不够时明确说估不出。 */
function estimateEta(world, blocked, kind) {
    const head = (world.training || [])[0];
    if (head) return '当前订单约 ' + Math.max(1, Math.ceil(head.remaining)) + ' 秒出队列';
    if (blocked && blocked !== '缺资源') return '要等编制腾出来，暂不确定';
    const target = kind || chooseTrainKind(world);
    if (!target) return '训练已停，等你调档';
    const type = UNIT_TYPES[target];
    if (!type) return '—';
    const needGold = Math.max(0, (type.cost.gold || 0) - (Number(world.resources.gold) || 0));
    const needWood = Math.max(0, (type.cost.wood || 0) - (Number(world.resources.wood) || 0));
    const needFood = Math.max(0, (type.cost.food || 0) - (Number(world.resources.food) || 0));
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

function train(world, kind) {
    const type = UNIT_TYPES[kind];
    if (!type) return '未知兵种';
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
    if (!affordable(world, type.cost)) return '缺资源';
    pay(world, type.cost);
    world.training.push({ kind, role: kind === 'worker' ? 'worker' : newUnitRole(world), remaining: type.train / (1 + (world.bonus.trainSpeed || 0)) * (world.bonus.medicRelic ? 1.08 : 1) * (world.bonus.starRelic ? 1.05 : 1) });
    return '';
}

function updateTraining(world, dt) {
    if (!world.training.length) return;
    // 兵营落成后两条队列并行推进；没有兵营时还是一条。
    const slots = Math.max(1, Math.min(2, world.develop && world.develop.slots ? world.develop.slots : 1));
    const active = Math.min(slots, world.training.length);
    for (let i = 0; i < active; i++) world.training[i].remaining -= dt;
    while (world.training.length && world.training[0].remaining <= EPS) {
        const item = world.training.shift();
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
    const type = UNIT_TYPES[kind] || {};
    const speedUp = 1 + ((world.bonus && world.bonus.trainSpeed) || 0);
    const mul = pointBuildOf(world, postKind) === 'barracks' ? 1 : POINT_GUARD_RULES.localSecondsMul;
    return Math.max(0.1, (type.train || 1) * mul / speedUp);
}
/** 玩家点分点的「本地招兵」：真实扣费、真实工期；分点丢了就自动退单退款。 */
export function recruitLocal(world, kind) {
    if (!world || world.mode !== 'campaign') return '不在战役中';
    if (world.outcome) return '这一局已经结束';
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
    const troop = post.localTroop || 'shield';
    const type = UNIT_TYPES[troop];
    if (!type) return '没有可招的兵种';
    if (!affordable(world, type.cost)) {
        world.feedback = post.short + '本地招兵缺材料：' + shortageText(world, type.cost) + '。';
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
    pay(world, type.cost);
    const seconds = localRecruitSeconds(world, troop, kind);
    list.push({ post: kind, kind: troop, remaining: seconds, seconds });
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
        const type = UNIT_TYPES[item.kind] || {};
        // 分点不在手里：本地招兵取消，材料原价退回，不留空单也不扣人。
        if (!post || !pointPostOwned(world, post.kind) || !structure) {
            list.splice(i, 1);
            refundCost(world, type.cost || {});
            world.stats.localRefunded = (world.stats.localRefunded || 0) + 1;
            world.feedback = (post ? post.short : '分点') + '不在手里，本地招兵取消，' + costParts(type.cost || {}) + ' 已退回。';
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
            refundCost(world, type.cost || {});
            world.stats.localRefunded = (world.stats.localRefunded || 0) + 1;
            world.feedback = post.short + '本地招兵没能落编（编制被占满），' + costParts(type.cost || {}) + ' 已退回。';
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
const DEVELOP_LINES = ['arms', 'defense', 'economy'];
const PLAN_LINES = {
    military: ['arms', 'defense', 'economy'],
    economy: ['economy', 'arms', 'defense'],
    defense: ['defense', 'arms', 'economy'],
};

function techDone(world, id) {
    return world.develop.done.indexOf(id) !== -1;
}

/** 玩家只改方向：正在做的工程不中断，后续排队按新纲领重排。 */
export function setPlan(world, planId) {
    if (!world || world.mode !== 'campaign' || !world.develop) return '不在战役中';
    const plan = DEVELOP_PLANS.find(item => item.id === planId);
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
function refundCost(world, cost) {
    RESOURCE_KINDS.forEach(kind => {
        if (cost && cost[kind]) world.resources[kind] = (Number(world.resources[kind]) || 0) + cost[kind];
    });
}
/** 国王令插一票：花一次国王令让一件在建工程立刻完工；费用开工时已扣，这里不再重复扣。 */
export function setTechPriority(world, id) {
    if (!world || world.mode !== 'campaign' || world.outcome) return '当前不能调整科技。';
    const node = techNodeById(id);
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
    refundCost(world, cost);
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
    const type = UNIT_TYPES[item.kind] || {};
    const cost = type.cost || {};
    const back = costParts(cost);
    refundCost(world, cost);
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
    if (dev.plan !== 'balanced') {
        const order = PLAN_LINES[dev.plan] || PLAN_LINES.military;
        for (const lineId of order) {
            const line = TECH_LINES.find(item => item.id === lineId);
            if (line && line.nodes.some(node => !planned(node.id))) return line;
        }
        return null;
    }
    // 均衡：先推剩得最多的那条线，平手时按 军备→城防→民生。
    let best = null, bestLeft = 0;
    DEVELOP_LINES.forEach(id => {
        const line = TECH_LINES.find(item => item.id === id);
        const left = line.nodes.filter(node => !planned(node.id)).length;
        if (left > bestLeft) { bestLeft = left; best = line; }
    });
    return best;
}

function keepTarget(world) {
    const upgrade = KEEP_UPGRADES.find(item => item.level === world.develop.keepLevel + 1);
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
    if ((dev.unitUpgrade || 0) >= 1) return null;
    if ((dev.keepLevel || 1) < UNIT_UPGRADE_RULES.minKeepLevel) return null;
    const projects = developProjects(dev);
    if (projects.some(item => item.id === UNIT_UPGRADE_RULES.id)) return null;
    return {
        tier: 'P6', kind: 'upgrade', id: UNIT_UPGRADE_RULES.id, name: UNIT_UPGRADE_RULES.name,
        cost: UNIT_UPGRADE_RULES.cost, seconds: UNIT_UPGRADE_RULES.seconds, brief: UNIT_UPGRADE_RULES.brief,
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
        const enough = RESOURCE_KINDS.every(kind => (Number(world.resources[kind]) || 0) >= Math.ceil((cost[kind] || 0) * work.surplus));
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
        const cost = choice.cost;
        const enough = RESOURCE_KINDS.every(kind => (Number(world.resources[kind]) || 0) >= Math.ceil((cost[kind] || 0) * POINT_BUILD_RULES.surplus));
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
        } else {
            const cost = choice.cost;
            const need = {};
            RESOURCE_KINDS.forEach(kind => { need[kind] = Math.max(0, Math.ceil((cost[kind] || 0) * POINT_BUILD_RULES.surplus) - (Number(world.resources[kind]) || 0)); });
            const short = RESOURCE_KINDS.filter(kind => need[kind] > 0);
            let etaSeconds = null;
            if (short.length) {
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
            if (short.length) text = post.short + '已选「' + choice.name + '」 · 还差 ' + short.map(kind => need[kind] + ' ' + RESOURCE_NAMES[kind]).join(' / ') + (etaSeconds ? '，按本局入库速度约 ' + etaSeconds + ' 秒后动工' : '，入库还不够快，暂估不出动工时间');
            else text = post.short + '已选「' + choice.name + '」 · 资源够了，城主马上动工（' + costParts(cost) + '，' + choice.seconds + ' 秒）';
        }
        parts[post.kind] = {
            owned, choice: choice ? choice.id : '', done, building: Boolean(building),
            remaining: building ? building.remaining : 0, text,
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

function costParts(cost) {
    return RESOURCE_KINDS.filter(kind => cost[kind]).map(kind => cost[kind] + ' ' + RESOURCE_NAMES[kind]).join(' / ');
}
/** 分基地投资读数：每个占下的分点各报自己的状态——等主城、还差多少、在建、已建成。 */
function subBaseInfo(world) {
    const dev = world.develop || {};
    const config = (world.economy && world.economy.config) || {};
    const projects = developProjects(dev);
    const stock = kind => Number(world.resources && world.resources[kind]) || 0;
    const e = world.economy || {};
    const parts = {};
    const lines = [];
    SUBBASE_WORKS.forEach(work => {
        const owned = pointPostOwned(world, work.kind);
        const done = subBaseWorkDone(world, work.kind);
        const building = projects.some(item => item.id === work.id);
        const name = (pointGuardPost(work.kind) || {}).short || work.kind;
        const cost = work.cost;
        const need = {};
        RESOURCE_KINDS.forEach(kind => { need[kind] = Math.max(0, Math.ceil((cost[kind] || 0) * work.surplus) - stock(kind)); });
        const short = RESOURCE_KINDS.filter(kind => need[kind] > 0);
        let etaSeconds = null;
        if (owned && !done && !building && short.length) {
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
        } else if (short.length) {
            text = name + '已占 · 投「' + work.name + '」还差 ' + short.map(kind => need[kind] + ' ' + RESOURCE_NAMES[kind]).join(' / ') + (etaSeconds ? '，按本局入库速度约 ' + etaSeconds + ' 秒后开工' : '，入库还不够快，暂估不出开工时间') + paybackText;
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
    const wantedLine = dev.preferredTech && TECH_LINES.find(item => item.nodes.some(node => node.id === dev.preferredTech));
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

function markDevelopDone(world, id, name, silent) {
    const dev = world.develop;
    if (dev.done.indexOf(id) !== -1) return;
    dev.done.push(id);
    if (dev.preferredTech === id) dev.preferredTech = '';
    applyDevelopEffect(world, id);
    const node = techNodeById(id);
    dev.note = name + '已完成' + (node ? '：' + node.brief : '');
    if (!silent) {
        world.stats.built++;
        logEvent(world, 'develop', name + '完成');
        world.feedback = name + '完成：' + (node ? node.brief : '') + '。';
    }
}

function applyDevelopEffect(world, id) {
    const keep = findStructure(world, 'keep');
    if (id === 'arms-1') {
        world.develop.slots = 2;
        addBuilding(world, 'barracks');
    } else if (id === 'arms-wader') {
        // 船坞：解锁涉水佣兵（两栖），王城旁落一座船坞标记（不改寻路与碰撞）。
        world.develop.dock = true;
        addBuilding(world, 'dock');
    } else if (id === 'arms-stable') {
        // 马廐：解锁游骑，王城旁落一座马廐标记（不改寻路与碰撞）。
        world.develop.stable = true;
        addBuilding(world, 'stable');
    } else if (id === 'arms-2') {
        // 已上场的兵一起变强，新兵按同一份额加成生成。
        world.bonus.unitAttackMul = (world.bonus.unitAttackMul || 0) + 0.15;
        world.allies.forEach(unit => { if (unit.alive && unit.kind !== 'worker') unit.attack *= 1.15; });
    } else if (id === 'arms-3') {
        world.bonus.heroAttackMul = (world.bonus.heroAttackMul || 0) + 0.12;
        if (world.combatConfig) world.combatConfig.heroAttack *= 1.12;
    } else if (id === 'defense-1') {
        placeTower(world);
    } else if (id === 'defense-2') {
        if (keep) {
            keep.maxHp = Math.round(keep.maxHp * 1.25);
            keep.hp = Math.min(keep.maxHp, Math.round(keep.hp * 1.25));
        }
    } else if (id === 'defense-3') {
        world.develop.repair = true;
    } else if (id === 'economy-1') {
        world.workerCap = Math.min(12, world.workerCap + 2);
        addBuilding(world, 'house');
    } else if (id === 'economy-2') {
        if (world.economy && world.economy.config) world.economy.config.goldLoad = Math.max(1, Math.round(world.economy.config.goldLoad * 1.15));
    } else if (id === 'economy-3') {
        // 粮仓：每趟运回的口粮 +25%，只加到口粮上，不隔空增强其它货物。
        if (world.economy && world.economy.config) world.economy.config.foodLoad = Math.max(1, Math.round(world.economy.config.foodLoad * 1.25));
    }
}

/** 城内新建筑：只做可见标记，不改寻路与碰撞（地图碰撞仍是场景真源）。 */
function addBuilding(world, kind) {
    const keep = findStructure(world, 'keep');
    if (!keep) return;
    const existing = world.structures.filter(item => item.kind === kind).length;
    if (existing >= 2) return;
    const offsets = { barracks: { x: 120, y: 120 }, stable: { x: 175, y: -75 }, dock: { x: -185, y: 90 } };
    const offset = offsets[kind] || { x: -170, y: 60 };
    world.structures.push({
        id: kind + '-' + (existing + 1), kind, team: 'player',
        x: keep.x + offset.x - existing * 80, y: keep.y + offset.y + existing * 60,
        w: 76, h: 92, hp: 300, maxHp: 300, radius: 42, alive: true, hurtTime: 0, capture: 0, cooldown: 0,
    });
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
        // R4 余项 兵种升级Ⅰ：只在这一秒生效——已在场的兵立刻涨，新兵走同一份 bonus 按新档生成。
        dev.unitUpgrade = (dev.unitUpgrade || 0) + 1;
        world.bonus.unitAttackMul = (world.bonus.unitAttackMul || 0) + UNIT_UPGRADE_RULES.attackMul;
        world.bonus.unitHealthMul = (world.bonus.unitHealthMul || 0) + UNIT_UPGRADE_RULES.healthMul;
        (world.allies || []).forEach(unit => {
            if (!unit.alive || unit.kind === 'worker') return;
            unit.attack *= 1 + UNIT_UPGRADE_RULES.attackMul;
            unit.maxHp *= 1 + UNIT_UPGRADE_RULES.healthMul;
            unit.hp = Math.min(unit.maxHp, unit.hp * (1 + UNIT_UPGRADE_RULES.healthMul));
        });
        dev.note = UNIT_UPGRADE_RULES.name + '完成：' + UNIT_UPGRADE_RULES.brief;
        world.feedback = UNIT_UPGRADE_RULES.name + '完成：' + UNIT_UPGRADE_RULES.brief + '。';
        logEvent(world, 'develop', UNIT_UPGRADE_RULES.name + '完成：全部兵种生命 +' + Math.round(UNIT_UPGRADE_RULES.healthMul * 100) + '%、攻击 +' + Math.round(UNIT_UPGRADE_RULES.attackMul * 100) + '%');
        world.stats.built++;
        return;
    }
    if (project.kind === 'keep') {
        const upgrade = KEEP_UPGRADES.find(item => item.level === dev.keepLevel + 1);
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
    projects.forEach(item => { item.remaining = Math.max(0, item.remaining - dt); });
    const finished = projects.filter(item => item.remaining <= EPS);
    if (!finished.length) return;
    dev.projects = projects.filter(item => item.remaining > EPS);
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
    if (findStructure(world, 'tower') && !techDone(world, 'defense-1')) markDevelopDone(world, 'defense-1', '箭塔', true);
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
            if (resourceShortage(world, item.cost || {}).length) continue;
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
            const parts = resourceShortage(world, cost);
            dev.pending = {
                id: top.id, name: top.name,
                gold: Math.max(0, (cost.gold || 0) - (Number(world.resources.gold) || 0)),
                wood: Math.max(0, (cost.wood || 0) - (Number(world.resources.wood) || 0)),
                stone: Math.max(0, (cost.stone || 0) - (Number(world.resources.stone) || 0)),
                food: Math.max(0, (cost.food || 0) - (Number(world.resources.food) || 0)),
                text: parts.join(' / '),
            };
            if (!projects.length) {
                dev.note = '攒资源做' + top.name + '：' + parts.join(' / ');
                setLedger(world, '正在攒资源做' + top.name, parts.join(' / '), '补齐后开工，做完再继续补兵');
                saving = true;
            } else {
                // 已经有工程在推进时不算“攒资源”，照常补兵；只把下一个空位差多少写清。
                setLedger(world, '正在做 ' + projects.map(item => item.name).join('、'), '下一件' + top.name + '：' + parts.join(' / '), '补齐后占用空的建造位');
            }
            break;
        }
        dev.pending = null;
        const paidCost = Object.assign({}, target.cost || {});
        pay(world, paidCost);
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

    // P2 经济底盘：招工排在发展之前——攒资源期间也要先把工人补满，工人倒下后还能补回来。
    // 招工预算跟随派工需求：基础伐木＋家矿岗位＋已占领外矿岗位＋采石/收粮，不先招满再闲置。
    const demand = world.dispatch && world.dispatch.target > 0 ? world.dispatch.target : world.workerCap;
    const workerNeed = Math.min(world.workerCap, demand);
    if (roles.worker < workerNeed && affordable(world, UNIT_TYPES.worker.cost)) {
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
            setLedger(world, '训练已暂停', '盾兵与弓手都设为“停”', '把任一兵种调到低档就会继续开工');
            world.ai.eta = '训练已停，等你调档';
            return;
        }
        const blocked = train(world, kind);
        if (!blocked) {
            setLedger(world, '正在训练' + UNIT_TYPES[kind].name, '队列有空位', '下一批继续' + UNIT_TYPES[kind].name);
            world.ai.eta = estimateEta(world);
            return;
        }
        world.stats.blocked++;
        const reason = blocked === '缺资源' ? (shortageText(world, UNIT_TYPES[kind].cost) || blocked) : blocked;
        setLedger(world, '训练卡住了', reason, blocked === '缺资源' ? '等采金伐木收粮补齐再开工' : '等编制腾出来');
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


function markFog(world, x, y, radiusCells, blockedSet) {
    const fog = world.fog;
    const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
    const r = radiusCells;
    const trees = nearbyTrees(world, x, y, r * fog.cell + 120);
    for (let gy = cy - r; gy <= cy + r; gy++) {
        if (gy < 0 || gy >= fog.rows) continue;
        for (let gx = cx - r; gx <= cx + r; gx++) {
            if (gx < 0 || gx >= fog.cols) continue;
            if ((gx - cx) * (gx - cx) + (gy - cy) * (gy - cy) > r * r) continue;
            const index = gy * fog.cols + gx;
            // 被树挡住就不点亮这一格，并记进被挡清单，面板直接报数。
            if (!campaignLineOfSight(world, x, y, (gx + 0.5) * fog.cell, (gy + 0.5) * fog.cell, trees)) {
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
    for (const ally of world.allies) if (ally.alive && ally.hp > 0) markFog(world, ally.x, ally.y, fog.allyRadius + (highGround(world, ally.x, ally.y) ? FOG_RULES.highAllyBonus : 0), blockedSet);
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

// 英雄本人也算在场单位：靠近点位即可参与占领/搜索（倒地回城期间不计）。
function heroNearPoint(world, point, radius) {
    const h = world.hero;
    return Boolean(h && !h.down && Math.hypot(h.x - point.x, h.y - point.y) <= radius);
}

function updateCapture(world, dt) {
    const mine = findStructure(world, 'mine');
    if (!mine || !mine.alive) return;
    const allies = world.allies.filter(unit => unit.alive && unit.hp > 0 && unit.kind !== 'worker' && dist(unit, mine) < 180).length
        + (heroNearPoint(world, mine, 180) ? 1 : 0);
    const enemies = world.enemies.filter(unit => unit.alive && dist(unit, mine) < 180).length;
    mine.garrison = allies;
    mine.contested = enemies > 0;
    if (mine.team === 'player') {
        if (enemies > 0) {
            if (!allies) mine.capture = Math.max(0, mine.capture - dt * 0.08 * Math.min(3, enemies));
            if (mine.capture <= 0) {
                mine.team = 'enemy';
                world.objective.heldSeconds = 0;
                world.feedback = '矿点失守，守矿计时重置；工人已停止外矿采集并回撤，重新占领后会重新派工。矿点守备会先并回守备与机动，再占下矿点后按原额度自动回岗。';
                logEvent(world, 'point', '银脉矿点失守');
            }
        } else {
            mine.capture = Math.min(1, mine.capture + dt * 0.08);
            if (allies > 0 && world.objective.type === 'capture') world.objective.heldSeconds = Math.min(world.objective.seconds, world.objective.heldSeconds + dt);
        }
        return;
    }
    if (allies <= 0 || enemies > 0) {
        if (!enemies) mine.capture = Math.max(0, mine.capture - dt * 0.08);
        return;
    }
    // 英雄能清守军和带路，但不能独自占矿，必须有真实部队在场。
    mine.capture = Math.min(1, mine.capture + dt * 0.08 * Math.min(3, allies));
    if (mine.capture >= 1) {
        mine.team = 'player'; mine.contested = false;
        world.objective.heldSeconds = 0;
        if (world.objective.type === 'capture' && world.waves.startedAt === null) {
            world.waves.startedAt = world.elapsed;
            world.waves.nextAt = world.elapsed + world.level.waves.at[0];
        }
        world.feedback = '矿点已占领：留下驻军计时，争夺中暂停，击退反扑后才能完成本关；城主开始派工采金。守备滑块旁多了一行「矿点守备」，可以单独设额度并选死守或就近支援。';
        logEvent(world, 'point', '占领银脉矿点');
    }
}

// R3-2 扩矿取舍：矿点状态只报真实事实——谁占、几个兵在看、是不是在打、计了几秒。
function updateMineInfo(world) {
    const mine = findStructure(world, 'mine');
    if (!mine || !world.objective || world.objective.type !== 'capture') { world.mineInfo = null; return; }
    const allies = world.allies.filter(unit => unit.alive && unit.hp > 0 && unit.kind !== 'worker' && dist(unit, mine) < 180).length
        + (heroNearPoint(world, mine, 180) ? 1 : 0);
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

// R5-1 点位种类：商路遗迹只做一次性探索，要有真实部队在场才能搜出物资；英雄独自搜不算。
function updateRuins(world) {
    const ruins = world.ruins;
    if (!ruins) { world.ruinsInfo = null; return; }
    const cfg = RUINS_RULES;
    const soldiers = world.allies.filter(unit => unit.alive && unit.hp > 0 && unit.kind !== 'worker' && dist(unit, ruins) <= cfg.presenceRadius).length
        + (heroNearPoint(world, ruins, cfg.presenceRadius) ? 1 : 0);
    ruins.soldiers = soldiers;
    if (!ruins.explored && soldiers > 0) {
        ruins.explored = true; ruins.team = 'player'; ruins.at = Math.round(world.elapsed || 0);
        world.resources.gold = (Number(world.resources.gold) || 0) + cfg.reward.gold;
        world.resources.stone = (Number(world.resources.stone) || 0) + cfg.reward.stone;
        if (world.economy) {
            world.economy.treasureGold = (world.economy.treasureGold || 0) + cfg.reward.gold;
            world.economy.treasureStone = (world.economy.treasureStone || 0) + cfg.reward.stone;
        }
        world.stats.explored = (world.stats.explored || 0) + 1;
        world.feedback = '商路遗迹已探明：搜出金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone + '，直接记入库存（不算采集入库，也不走背货）。';
        logEvent(world, 'point', '探索商路遗迹：得金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone);
    }
    world.ruinsInfo = {
        state: ruins.explored ? 'explored' : 'unknown',
        soldiers,
        text: ruins.explored
            ? '遗迹：商路遗迹已探明 · 搜出金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone
            : '遗迹：商路遗迹还没探明 · 带至少 1 名士兵走到旁边搜索（一次得金 ' + cfg.reward.gold + '、石 ' + cfg.reward.stone + '）',
    };
}

// R5-1 第二个点位：河湾林场。要有真部队在场才推占领进度（英雄独自占不下），
// 敌方在场时进度不增；占下后每趟木材 +25%，仍由工人真砍真背。
function updateLumber(world, dt) {
    const camp = findStructure(world, 'lumberCamp');
    if (!camp) { world.lumberInfo = null; return; }
    const cfg = LUMBER_RULES;
    const allies = world.allies.filter(unit => unit.alive && unit.hp > 0 && unit.kind !== 'worker' && dist(unit, camp) <= cfg.captureRadius).length
        + (heroNearPoint(world, camp, cfg.captureRadius) ? 1 : 0);
    const enemies = world.enemies.filter(unit => unit.alive && dist(unit, camp) <= cfg.captureRadius).length;
    if (camp.team !== 'player' && allies > 0 && enemies === 0) {
        camp.capture = Math.min(1, (Number(camp.capture) || 0) + dt * cfg.captureRate * Math.min(3, allies));
        if (camp.capture >= 1) {
            camp.team = 'player'; camp.capture = 1;
            world.feedback = '林场已占领：每趟背回的木料 +' + Math.round(cfg.bonusAdd * 100) + '%，仍要工人真砍真背。';
            logEvent(world, 'point', '占领河湾林场');
        }
    }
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

// R5-1 第三个点位：商路关隘。要有真部队在场才推占领进度；占下后之后出动的敌军行军速度打折。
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
    const allies = world.allies.filter(unit => unit.alive && unit.hp > 0 && unit.kind !== 'worker' && dist(unit, pass) <= cfg.captureRadius).length
        + (heroNearPoint(world, pass, cfg.captureRadius) ? 1 : 0);
    const enemies = world.enemies.filter(unit => unit.alive && dist(unit, pass) <= cfg.captureRadius).length;
    if (pass.team !== 'player' && allies > 0 && enemies === 0) {
        pass.capture = Math.min(1, (Number(pass.capture) || 0) + dt * cfg.captureRate * Math.min(3, allies));
        if (pass.capture >= 1) {
            pass.team = 'player'; pass.capture = 1;
            world.feedback = '商路关隘已占领：之后出动的敌军行军速度 -' + Math.round((1 - cfg.enemySpeedMul) * 100) + '%，守城更从容。';
            logEvent(world, 'point', '占领商路关隘');
        }
    }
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
function rockBoxDistance(x, y, rock) {
    const dx = Math.max(Math.abs(x - rock.colX) - rock.colW / 2, 0);
    const dy = Math.max(Math.abs(y - rock.colY) - rock.colH / 2, 0);
    return Math.hypot(dx, dy);
}
// 附近没有敌人时，英雄顺手砸挡路岩石：可砸开的优先，其次最近的那块。
function findBlockingRock(world, x, y, range) {
    let best = null, bestScore = Infinity;
    for (const rock of world.rockObstacles || []) {
        if (!rock.alive) continue;
        const d = rockBoxDistance(x, y, rock);
        if (d > range) continue;
        const score = d + (rock.destructible ? 0 : 1000);
        if (score >= bestScore) continue;
        best = rock; bestScore = score;
    }
    if (!best) return null;
    return { id: 'rock:' + best.id, rockId: best.id, name: best.name, x: best.colX, y: best.colY };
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
        const found = enemyNear(world, tower.x, tower.y, range, true, tower);
        if (!found) continue;
        tower.cooldown = isPoint ? POINT_BUILD_RULES.towerInterval : KEEP_TOWER_RULES.interval;
        if (!campaignLineOfSight(world, tower.x, tower.y, found.enemy.x, found.enemy.y)) continue;
        fireShot(world, tower, found.enemy, { style: 'bolt' });
        world.hooks.damageEnemy(found.enemy, isPoint ? POINT_BUILD_RULES.towerDamage : KEEP_TOWER_RULES.damage, 'tower-hit', tower);
        if (isPoint) world.stats.pointTowerShots = (world.stats.pointTowerShots || 0) + 1;
    }
}

// 王城旁落成箭塔：手动按钮与城防科技共用同一份建造，不各写一遍。
function placeTower(world) {
    if (findStructure(world, 'tower')) return false;
    const keep = findStructure(world, 'keep');
    if (!keep) return false;
    const rule = KEEP_TOWER_RULES;
    world.structures.push({
        id: 'tower', kind: 'tower', team: 'player', x: keep.x + rule.offset.x, y: keep.y + rule.offset.y,
        w: 90, h: 140, hp: rule.hp, maxHp: rule.hp, radius: rule.radius, alive: true, hurtTime: 0, capture: 0, cooldown: 0,
    });
    world.stats.built++;
    return true;
}

function maybeBuild(world) {
    if (findStructure(world, 'tower')) return false;
    if (!affordable(world, KEEP_TOWER_RULES.cost)) return false;
    const keep = findStructure(world, 'keep');
    if (!keep) return false;
    pay(world, KEEP_TOWER_RULES.cost);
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
    const ticks = Math.min(120, Math.max(1, Math.ceil(dt / (1 / 30))));
    const step = dt / ticks;
    for (let i = 0; i < ticks; i++) {
        if (world.outcome) break;
        world.elapsed += step;
        tickRoster(world, step);
        tickChapter(world, step);
        updateEconomy(world, config, step);
        updateTraining(world, step);
        updateLocalRecruit(world, step);
        updateDevelop(world, step);
        updateAI(world, config, step);
        updateWaves(world);
        updateBridge(world, step);
        prepareCampaignCrowd(world);
        for (const ally of world.allies) updateAlly(world, ally, step);
        for (const enemy of world.enemies) if (enemy.external) updateEnemyCampaign(world, enemy, step);
        resolveCampaignCrowd(world, campaignCanWalk);
        updateCapture(world, step);
        updateTower(world, step);
        updateFog(world, step);
        updateObjective(world);
        if (!world.outcome && world.elapsed > 12 && world.structures.find(item => item.kind === 'keep' && !item.alive)) finish(world, 'defeat');
        if (world.hero.down) {
            // 英雄倒地不影响整局胜负，但部队照常打。
            world.hero.respawnRemaining = Math.max(0, world.hero.respawnRemaining);
        }
    }
    tickShots(world, dt);
    tickTactics(world);
    updateTutorial(world);
    updateMineInfo(world);
    updateScout(world);
    updateRuins(world);
    updateLumber(world, dt);
    updatePass(world, dt);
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
    const postTotal = postGuardTotal(world);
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
    const mobile = Math.max(0, world.cap - world.quotas.guard - postGuardTotal(world));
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

export function setPriority(world, index) {
    if (!world || world.mode !== 'campaign') return;
    world.priorityIndex = clamp(index, 0, PRIORITY_OPTIONS.length - 1);
    world.priority = PRIORITY_OPTIONS[world.priorityIndex].id;
    // 旧预设映射成每兵种四档，老界面和老取值仍然可用。
    world.mix = mixFromPreset(world.priorityIndex);
    world.feedback = '兵种比例改为：' + PRIORITY_OPTIONS[world.priorityIndex].label + '（盾兵' + MIX_LEVELS[world.mix.shield].label + '、弓手' + MIX_LEVELS[world.mix.archer].label + '）。';
    logEvent(world, 'mix', '兵种比例改为 ' + PRIORITY_OPTIONS[world.priorityIndex].label);
}
// 单独调某一兵种的档位：只改目标占比，不销毁单位、不动已付款训练。
export function setMix(world, kind, level) {
    if (!world || world.mode !== 'campaign') return;
    if (!UNIT_TYPES[kind] || kind === 'worker') return;
    const unlocked = Boolean(world.develop && world.develop.stable);
    const docked = Boolean(world.develop && world.develop.dock);
    // 游骑要先有马廐、涉水佣兵要先有船坞；没解锁就直说，不默默存下一个用不上的档位。
    if (kind === 'rider' && !unlocked) { world.feedback = '游骑还没解锁：先排「马廐」科技（军备线）。'; return; }
    if (kind === 'wader' && !docked) { world.feedback = '涉水佣兵还没解锁：先排「船坞」科技（军备线第二格）。'; return; }
    const value = clamp(Math.round(Number(level) || 0), 0, 3);
    const mix = Object.assign({ shield: 2, archer: 2, rider: 0, wader: 0, medic: 0, flyer: 0 }, world.mix);
    mix[kind] = value;
    world.mix = mix;
    world.priority = 'custom';
    const text = '盾兵' + MIX_LEVELS[mix.shield].label + '、弓手' + MIX_LEVELS[mix.archer].label + (unlocked ? '、游骑' + MIX_LEVELS[mix.rider || 0].label : '') + '、涉水佣兵' + MIX_LEVELS[mix.wader || 0].label + '、医疗兵' + MIX_LEVELS[mix.medic || 0].label + '、飞行兵' + MIX_LEVELS[mix.flyer || 0].label;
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
    let recruited = 0;
    for (let i = 0; i < 2; i++) {
        if (spawnUnit(world, kind, newUnitRole(world))) recruited++;
    }
    world.allies.forEach(unit => {
        if (unit.alive) {
            unit.hp = unit.maxHp;
            unit.role = unit.kind === 'worker' || pointGuardPostByRole(unit.role) ? unit.role : (countRoles(world).guard < world.quotas.guard ? 'guard' : unit.role);
        }
    });
    world.feedback = '国王令：增援 ' + recruited + ' 名' + UNIT_TYPES[kind].name + '，全体回满血' + (recruited < 2 ? '（其余编制已被部队或训练订单占用）' : '') + '。';
    logEvent(world, 'order', '国王令增援 ' + recruited + ' 名' + UNIT_TYPES[kind].name);
    return '';
}

export function buildTower(world) {
    if (!world || world.mode !== 'campaign') return '不在战役中';
    if (world.outcome) return '这一局已经结束';
    if (findStructure(world, 'tower')) return '王城箭塔已经建好了。';
    if (!affordable(world, KEEP_TOWER_RULES.cost)) {
        return '修箭塔还' + shortageText(world, KEEP_TOWER_RULES.cost) + '（需要 ' + costParts(KEEP_TOWER_RULES.cost) + '）。';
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
