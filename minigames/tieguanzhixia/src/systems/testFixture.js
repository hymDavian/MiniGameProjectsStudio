/**
 * 功能验证测试场景夹具（仅开发/自测用，不写跨局存档）。
 *
 * 思路：复用 createCampaignWorld 的真实开局链路（阵营解析、地图、英雄/名册/经济/结构/迷雾/钩子全部走真逻辑），
 * 再在返回的 world 上叠加一套「全解锁满配」预置状态，供人工点验 UI 布局与各业务模块、也供 Node 自测读数。
 *
 * 注意：本模块不创建平行世界，不另造战斗循环；所有可复用的生成/结算都直接调用 campaign.js 既有导出函数。
 */
import { heroIdsOf, unitIdsOf, unitsOf } from '../config/factions/registry.js';
import { MARKET_RULES, MERCENARY_RULES, TECH_LINES } from '../config/campaign.js';
import { EQUIPMENT_DROPS, EQUIPMENT_SLOTS } from '../config/campaignExpansion.js';
import { BATTLE_TREASURES } from '../config/battleTreasures.js';
import { spawnUnit, spawnEnemy, markDevelopDone, hireMercenary } from './campaign.js';
import { refreshHero } from './campaignRoster.js';

/** 功能验证底图关卡：第 6 关「双线」——前哨+主寨、矿点/林场/关隘、三波敌军与木桥，覆盖点位、攻城与分线指挥。 */
export const TEST_FIXTURE_LEVEL_ID = 6;

/** 预置倍率：资源/编制/国王令给足，避免验证中途被经济卡住。 */
const PRESET = {
    gold: 99999, wood: 9999, stone: 300, food: 200,
    kingOrders: 9,
    cap: 40, workerCap: 12,
    consumableEach: 3,
    allyPerKind: 2,
    workers: 4,
};

function findStructure(world, kind) {
    return (world.structures || []).find(item => item.kind === kind);
}

function makeItem(serial, definitionId, grade = 0) {
    return { id: 'item:' + serial, definition: definitionId, grade };
}

/** 把整张地图迷雾点亮：UI 可见性验证不被迷雾遮挡（不改动迷雾规则本身）。 */
function lightAllFog(world) {
    if (!world.fog || !world.fog.state) return;
    world.fog.state.fill(2);
    world.fog.visibleCells = world.fog.unknown;
}

/** 解锁全部科技节点（走 markDevelopDone，建筑/数值效果与正常通关一致）。 */
function unlockAllTech(world) {
    const nodes = TECH_LINES.flatMap(line => line.nodes || []);
    world.develop.keepLevel = 3;
    nodes.forEach(node => {
        if (world.develop.done.indexOf(node.id) === -1) markDevelopDone(world, node.id, node.name, true);
    });
}

/** 预置持久装备/背包样本：三槽位各取若干件非合成掉落装备；出战英雄三槽全部穿满。 */
function presetEquipment(world) {
    const roster = world.roster;
    const bySlot = EQUIPMENT_SLOTS.reduce((acc, slot) => { acc[slot] = []; return acc; }, {});
    EQUIPMENT_DROPS.forEach(item => { if (bySlot[item.slot]) bySlot[item.slot].push(item.id); });

    let serial = roster.itemSerial || 1;

    // 背包样本：每槽位留两件（够验证背包/出售/装备交换）。
    const inventory = [];
    EQUIPMENT_SLOTS.forEach(slot => {
        const extras = bySlot[slot].slice(0, 2);
        extras.forEach(def => inventory.push(makeItem(serial++, def)));
    });
    roster.inventory = inventory;

    // 出战英雄三槽穿满：每槽位取数组最后一件（偏高阶）。
    const active = roster.entries[roster.active];
    if (active) {
        EQUIPMENT_SLOTS.forEach(slot => {
            const def = bySlot[slot][bySlot[slot].length - 1];
            if (def) active.equipment[slot] = makeItem(serial++, def);
        });
    }
    roster.itemSerial = serial;
    refreshHero(world, true);
}

/** 预置名册：全部英雄加入、拉满等级；待命岗位保留开局的第二名英雄，带队官随既有逻辑创建。 */
function presetRoster(world) {
    const roster = world.roster;
    const factionId = world.faction ? world.faction.id : 'iron-crown';
    roster.owned = heroIdsOf(factionId).slice();
    roster.level = 10;
    roster.xp = 0;
    // 已拥有的英雄条目在 initializeRoster 里已建好，补齐技能点上限读数即可，不强行加点。
}

/** 预置局内宝物：六件全挂到本局 roster.treasures（不写跨局存档，与真实拾取同口径）。 */
function presetTreasures(world) {
    world.roster.treasures = BATTLE_TREASURES.map(item => item.id);
}

/** 预置消耗品：市场四种各给若干，直接挂 consumables，不依赖商店占领。 */
function presetConsumables(world) {
    world.consumables = {};
    MARKET_RULES.items.forEach(item => { world.consumables[item.id] = PRESET.consumableEach; });
}

/** 补齐在场友军：工人 + 每个作战兵种若干，覆盖兵种标签/克制/能力字段在 HUD 的呈现。 */
function presetAllies(world) {
    const factionId = world.faction ? world.faction.id : 'iron-crown';
    world.cap = PRESET.cap;
    world.workerCap = PRESET.workerCap;

    for (let i = 0; i < PRESET.workers; i++) spawnUnit(world, 'worker', 'worker');

    const combatKinds = unitIdsOf(factionId);
    combatKinds.forEach(kind => {
        for (let i = 0; i < PRESET.allyPerKind; i++) {
            const type = unitsOf(factionId)[kind];
            const role = type && type.role === 'support' ? 'guard' : 'march';
            spawnUnit(world, kind, role);
        }
    });
}

/** 占领中立商店/雇佣兵营地（功能验证需要能打开购买与雇佣面板）。 */
function captureNeutralFacilities(world) {
    const market = findStructure(world, MARKET_RULES.kind);
    if (market) market.team = 'player';
    const camp = findStructure(world, MERCENARY_RULES.kind);
    if (camp) camp.team = 'player';
}

/** 雇佣兵：名额内各雇一名，覆盖雇佣兵图标/名额与不占主城编制的读数。 */
function presetMercenaries(world) {
    MERCENARY_RULES.types.forEach(type => {
        const message = hireMercenary(world, type.id);
        if (message) world.feedback = message;
    });
}

/** 预置敌军：前哨/主寨附近放若干对照单位，覆盖步兵/医疗/飞行/敌将在信息卡与小地图上的呈现。 */
function presetEnemies(world) {
    const outpost = findStructure(world, 'outpost');
    const nest = findStructure(world, 'nest');
    const anchor = outpost || nest;
    if (!anchor) return;
    const near = (base, dx, dy) => ({ x: base.x + dx, y: base.y + dy });

    const grunt = near(anchor, 60, 40);
    spawnEnemy(world, grunt.x, grunt.y, 'grunt', 1, 'fixture');
    spawnEnemy(world, grunt.x - 40, grunt.y + 30, 'grunt', 1, 'fixture');
    const medic = near(anchor, -30, 60);
    spawnEnemy(world, medic.x, medic.y, 'medic', 1, 'fixture');
    const flyer = near(anchor, 80, -30);
    spawnEnemy(world, flyer.x, flyer.y, 'flyer', 1, 'fixture');

    if (nest) {
        const boss = near(nest, 0, 50);
        spawnEnemy(world, boss.x, boss.y, 'commander', 1, 'fixture');
    }
}

/** 关掉自动波次：测试场景以固定预置单位为准，避免验证途中被波次冲散局面。 */
function holdWaves(world) {
    if (world.waves) { world.waves.nextAt = Infinity; world.waves.spawned = 0; }
}

/**
 * 在真实战役世界上叠加全解锁满配预置。
 * @param {object} world createCampaignWorld 返回的战役世界
 */
export function applyTestFixture(world) {
    if (!world || world.mode !== 'campaign') return;

    world.resources.gold = PRESET.gold;
    world.resources.wood = PRESET.wood;
    world.resources.stone = PRESET.stone;
    world.resources.food = PRESET.food;
    world.kingOrders = PRESET.kingOrders;
    world.kingOrdersMax = PRESET.kingOrders;

    unlockAllTech(world);
    presetRoster(world);
    presetTreasures(world);
    presetConsumables(world);
    presetEquipment(world);
    captureNeutralFacilities(world);
    presetAllies(world);
    presetMercenaries(world);
    presetEnemies(world);
    holdWaves(world);
    lightAllFog(world);

    // 不把夹具标记写进跨局存档；仅在本局 world 上留一个可被自测/预览识别的只读标记。
    world.testFixture = { active: true, preset: 'full-unlock' };
    world.feedback = '功能验证场景：全兵种/全英雄/全科技/装备宝物消耗品已预置，可逐项点验界面与业务逻辑。';
}

/** 只读快照：供自动化验证读取预置是否生效，不回写玩法状态。 */
export function testFixtureSnapshot(world) {
    if (!world) return null;
    const roster = world.roster || {};
    const resources = world.resources || {};
    const develop = world.develop || {};
    const allies = (world.allies || []).filter(u => u.alive);
    const enemies = (world.enemies || []).filter(e => e.alive);
    const mercs = allies.filter(u => u.merc);
    return {
        levelId: world.levelId,
        fixture: Boolean(world.testFixture && world.testFixture.active),
        resources: {
            gold: Math.floor(resources.gold || 0), wood: Math.floor(resources.wood || 0),
            stone: Math.floor(resources.stone || 0), food: Math.floor(resources.food || 0),
        },
        kingOrders: world.kingOrders || 0,
        cap: world.cap || 0, workerCap: world.workerCap || 0,
        techDone: (develop.done || []).slice(),
        heroes: (roster.owned || []).slice(),
        activeHero: roster.active,
        standbyHero: roster.standby,
        rosterLevel: roster.level || 0,
        inventory: (roster.inventory || []).map(item => item.definition),
        treasures: (roster.treasures || []).slice(),
        consumables: Object.assign({}, world.consumables || {}),
        allyKinds: Array.from(new Set(allies.map(u => u.kind))).sort(),
        allyCount: allies.length,
        mercKinds: Array.from(new Set(mercs.map(u => u.kind))).sort(),
        mercCount: mercs.length,
        enemyKinds: Array.from(new Set(enemies.map(e => e.kind))).sort(),
        enemyCount: enemies.length,
        structures: (world.structures || []).map(s => ({ kind: s.kind, team: s.team, alive: s.alive })),
    };
}
