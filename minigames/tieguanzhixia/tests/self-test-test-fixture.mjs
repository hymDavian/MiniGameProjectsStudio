/**
 * 功能验证测试场景夹具验证脚本。
 *
 * 运行：node tests/self-test-test-fixture.mjs
 * 覆盖：
 *   A. 真实战役开局世界上叠加全解锁满配夹具：资源/编制/国王令、全科技、全英雄、装备/背包/宝物/消耗品。
 *   B. 在场友军覆盖全部作战兵种，雇佣兵名额内成军；敌军对照单位覆盖步兵/医疗/飞行/敌将。
 *   C. 快照只读可读、关键字段形状正确；未叠加夹具的普通世界不带 testFixture 标记。
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'test-fixture-check';

const mem = new Map();
globalThis.localStorage = {
    getItem: (key) => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, value) => { mem.set(key, String(value)); },
    removeItem: (key) => { mem.delete(key); },
    clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: PROJECT_ID },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
async function test(name, fn) {
    try {
        await fn();
        state.pass += 1;
        console.log('  ✓ ' + name);
    } catch (error) {
        state.fail += 1;
        const message = error && error.message ? error.message : String(error);
        state.failed.push({ name, message });
        console.log('  ✗ ' + name + ' — ' + message.replace(/\n/g, '\n      '));
    }
}
function readSource(relativePath) { return readFileSync(join(ROOT, relativePath), 'utf8'); }

const reg = await import('../src/config/factions/registry.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const campaign = await import('../src/systems/campaign.js');
const { applyTestFixture, testFixtureSnapshot, TEST_FIXTURE_LEVEL_ID } = await import('../src/systems/testFixture.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
});

function makeFixtureWorld() {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), TEST_FIXTURE_LEVEL_ID, CAMP_MAP);
    applyTestFixture(w);
    return w;
}

const FACTION_ID = 'iron-crown';
const ALL_HEROES = reg.heroIdsOf(FACTION_ID);
const COMBAT_KINDS = reg.unitIdsOf(FACTION_ID);
const GACHA = reg.gachaHeroesOf(FACTION_ID).map(h => h.id);

section('A. 满配预置：资源 / 科技 / 英雄 / 物品');
await test('A1 底图为第 6 关，夹具标记与资源/编制/国王令预置生效', () => {
    const w = makeFixtureWorld();
    eq(w.levelId, TEST_FIXTURE_LEVEL_ID, '测试底图关卡');
    assert(w.testFixture && w.testFixture.active, '带夹具标记');
    assert(w.resources.gold >= 90000, '金币给足');
    assert(w.resources.wood >= 900, '木材给足');
    assert(w.resources.stone >= 300, '石料给足');
    assert(w.resources.food >= 200, '口粮给足');
    eq(w.kingOrders, 9, '国王令补满');
    assert(w.cap >= 40, '编制上限放开');
    eq(w.workerCap, 12, '工人上限放开');
});
await test('A2 全部科技节点已完成，新兵种解锁链就绪', () => {
    const w = makeFixtureWorld();
    const lines = reg.techLinesOf(FACTION_ID);
    const nodeIds = lines.flatMap(line => line.nodes.map(n => n.id));
    nodeIds.forEach(id => assert(w.develop.done.indexOf(id) !== -1, '科技已完成：' + id));
    eq(w.develop.done.length, nodeIds.length, '科技条数与配置一致');
    eq(w.develop.keepLevel, 3, '主城等级拉到 3 级');
});
await test('A3 全部英雄加入名册，等级拉满；出战/待命字段齐全', () => {
    const w = makeFixtureWorld();
    eq(w.roster.owned.length, ALL_HEROES.length, '在册英雄数');
    ALL_HEROES.forEach(id => assert(w.roster.owned.indexOf(id) !== -1, '在册：' + id));
    GACHA.forEach(id => assert(w.roster.owned.indexOf(id) !== -1, '卡池英雄也在册：' + id));
    eq(w.roster.level, 10, '名册等级拉满');
    assert(w.roster.active, '有出战英雄');
    assert(w.roster.entries[w.roster.active], '出战英雄有条目');
});
await test('A4 装备/背包/宝物/消耗品预置齐全且形状合法', () => {
    const w = makeFixtureWorld();
    // 出战英雄三槽穿满
    const active = w.roster.entries[w.roster.active];
    ['weapon', 'armor', 'trinket'].forEach(slot => {
        assert(active.equipment[slot], '出战英雄 ' + slot + ' 已装备');
        assert(active.equipment[slot].definition, '装备带定义');
    });
    assert(w.roster.inventory.length >= 4, '背包有样本装备');
    w.roster.inventory.forEach(item => {
        assert(typeof item.id === 'string' && item.id.indexOf('item:') === 0, '持久物品 id 形状');
        assert(item.definition, '背包物品带定义');
    });
    eq(w.roster.treasures.length, 6, '六件局内宝物全挂');
    Object.keys(w.consumables).forEach(id => assert(w.consumables[id] > 0, '消耗品有数量：' + id));
    eq(Object.keys(w.consumables).length, 4, '四种消耗品');
});

section('B. 在场单位与对照敌军');
await test('B1 友军覆盖全部作战兵种 + 工人，状态字段无 NaN', () => {
    const w = makeFixtureWorld();
    const alive = w.allies.filter(u => u.alive);
    const kinds = new Set(alive.map(u => u.kind));
    COMBAT_KINDS.forEach(kind => assert(kinds.has(kind), '在场：' + kind));
    assert(kinds.has('worker'), '有工人');
    alive.forEach(u => {
        assert(Number.isFinite(u.hp) && Number.isFinite(u.maxHp), u.kind + ' 生命为有限值');
        assert(Number.isFinite(u.attack), u.kind + ' 攻击为有限值');
        assert(Number.isFinite(u.speed), u.kind + ' 速度为有限值');
    });
});
await test('B2 雇佣兵名额内成军，不占主城编制', () => {
    const w = makeFixtureWorld();
    const mercs = w.allies.filter(u => u.alive && u.merc);
    assert(mercs.length >= 2, '至少成军两名雇佣兵');
    const slots = mercs.reduce((sum, u) => sum + (Number(u.mercSlots) || 1), 0);
    assert(slots <= 4, '雇佣兵名额不超上限');
});
await test('B3 敌军对照单位覆盖步兵/医疗/飞行/敌将', () => {
    const w = makeFixtureWorld();
    const kinds = new Set(w.enemies.filter(e => e.alive).map(e => e.kind));
    assert(kinds.has('grunt'), '有敌兵');
    assert(kinds.has('medic'), '有医疗兵');
    assert(kinds.has('flyer'), '有飞行兵');
    assert(kinds.has('commander'), '有敌将');
    w.enemies.filter(e => e.alive).forEach(e => {
        assert(Number.isFinite(e.health) && Number.isFinite(e.maxHealth), '敌军生命为有限值');
        assert(Number.isFinite(e.speed), '敌军速度为有限值');
    });
});

section('C. 快照与隔离');
await test('C1 快照只读可读，字段形状与世界一致', () => {
    const w = makeFixtureWorld();
    const snap = testFixtureSnapshot(w);
    assert(snap, '快照非空');
    eq(snap.fixture, true, '快照标记');
    eq(snap.levelId, TEST_FIXTURE_LEVEL_ID, '快照关卡');
    eq(snap.heroes.length, ALL_HEROES.length, '快照英雄数');
    eq(snap.treasures.length, 6, '快照宝物数');
    // 雇佣兵 crossbow 与主城弩手同 kind，清单是并集，不要求精确条数。
    COMBAT_KINDS.concat(['worker']).forEach(kind => assert(snap.allyKinds.indexOf(kind) !== -1, '快照含兵种：' + kind));
    snap.mercKinds.forEach(kind => assert(snap.allyKinds.indexOf(kind) !== -1, '快照含雇佣兵：' + kind));
    assert(snap.enemyKinds.indexOf('commander') !== -1, '快照含敌将');
    assert(Array.isArray(snap.structures), '快照含结构清单');
    // 快照不得回写世界
    snap.treasures.push('__mutate__');
    eq(w.roster.treasures.length, 6, '改快照不影响世界宝物');
});
await test('C2 普通开局世界不带夹具标记、不被预置污染', () => {
    const plain = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    assert(!plain.testFixture, '普通世界无夹具标记');
    assert(plain.roster.treasures.length === 0, '普通世界无预置宝物');
    assert(Object.keys(plain.consumables).length === 0, '普通世界无预置消耗品');
    const snap = testFixtureSnapshot(plain);
    eq(snap.fixture, false, '普通世界快照标记为 false');
});
await test('C2b 快照在缺字段的非战役世界上不抛错且标记关闭', () => {
    assert(testFixtureSnapshot(null) === null, 'null 世界返回 null');
    const bare = testFixtureSnapshot({});
    assert(bare && bare.fixture === false, '空对象快照标记关闭');
    eq(bare.resources.gold, 0, '空资源兜底为 0');
    eq(bare.techDone.length, 0, '空科技兜底为空');
    const drillLike = { hero: {}, allies: [], enemies: [], structures: [] };
    const drillSnap = testFixtureSnapshot(drillLike);
    assert(drillSnap && drillSnap.fixture === false, '演练类世界快照不抛错');
});
await test('C3 夹具接线存在于战役系统与主菜单（静态检查）', () => {
    const system = readSource('src/systems/campaignSystem.js');
    assert(system.includes("campaign:test-fixture"), '系统监听测试场景事件');
    assert(system.includes('applyTestFixture'), '开局后叠加夹具');
    const ui = readSource('src/ui/game/DrillUi.js');
    assert(ui.includes('test-fixture-open'), '主菜单有功能验证按钮');
    assert(ui.includes("campaign:test-fixture"), '按钮派发测试场景事件');
    const runtime = readSource('src/ironCrown.js');
    assert(runtime.includes('testFixtureSnapshot'), '运行时状态读取夹具快照');
    const contract = readSource('src/self-test/projectSelfTestContract.js');
    assert(contract.includes("'test.fixture'"), '自检契约暴露夹具观察项');
    assert(contract.includes('test.fixture_open'), '自检契约暴露入口目标');
    assert(existsSync(join(ROOT, 'src/systems/testFixture.js')), '夹具模块落盘');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
