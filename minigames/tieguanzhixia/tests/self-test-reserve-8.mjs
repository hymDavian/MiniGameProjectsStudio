/**
 * Phase 8（B）城主储备线 + 暂停城主花费 验证（docs/design/26-city-reserve-and-spend-pause.md）。
 *
 * 运行：node tests/self-test-reserve-8.mjs
 * 覆盖：
 *   A. reserveCore 函数级：默认 0/未暂停、旧夹具懒建、夹取、四项可动用余额、AI 缺口/锁定文案、
 *      aiPayResources 不越线、与英雄金库/玩家支付隔离、不新增存档字段（静态）。
 *   B. 战役集成：储备线挡住城主自动训练/招工/发展；储备线以上可花；暂停只停新付费；
 *      分点工事/分基地读数在储备/暂停下不再说“马上动工”。
 *   C. 随机集成：城主自动发展受储备线/暂停约束；关闭时与旧路径一致。
 *   D. UI 静态：金库弹窗两页签、四项储备线、暂停开关、默认/写入口；旧 F3 金库断言保持。
 *   E. 默认基线：两模式真实开局 reserve=0/未暂停；旧 3B/3C 由各自脚本复核。
 *
 * 只写内存 localStorage；不改产品源码；不运行 build。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'reserve-8-test';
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
if (typeof globalThis.CustomEvent !== 'function') {
    globalThis.CustomEvent = class CustomEvent {
        constructor(type, options) { this.type = type; this.detail = options && options.detail; }
    };
}
globalThis.dispatchEvent = () => true;

const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
async function test(name, fn) {
    try { await fn(); state.pass += 1; console.log('  ✓ ' + name); }
    catch (error) {
        state.fail += 1;
        const message = error && error.message ? error.message : String(error);
        state.failed.push({ name, message });
        console.log('  ✗ ' + name + ' — ' + message.replace(/\n/g, '\n      '));
    }
}
function readSource(relativePath) { return readFileSync(join(ROOT, relativePath), 'utf8'); }
function printSummary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

const reg = await import('../src/config/factions/registry.js');
const exp = await import('../src/config/campaignExpansion.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const reserveCore = await import('../src/systems/reserveCore.js');
const economyCore = await import('../src/systems/economyCore.js');
const vaultCore = await import('../src/systems/vaultCore.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { pointBuildChoice, KEEP_TOWER_RULES } = await import('../src/config/campaign.js');
const { scaledTowerCost } = await import('../src/systems/factionSpecialization.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};
const { createCampaignWorld, updateCampaign } = campaign;
const { createRandomBattleWorld, updateRandomBattle } = randomBattle;

function makeP() {
    return {
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [], runs: 0, medals: 0, officerRole: 'guard',
        meta: exp.normalizeMeta({ recruited: [] }, WL),
    };
}
function newCampaignWorld() { return createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP); }
function newRandomWorld() {
    const generated = generateRandomBattleMap(77777, { enemies: 3, allies: 2 });
    assert(generated && generated.map, '随机地图生成失败');
    return createRandomBattleWorld(BATTLE_CONFIG, makeP(), { enemies: 3, allies: 2 }, generated.map);
}
// 安静世界：去掉敌人/波次/中立营地，避免测试被战斗/波次干扰；不打玩法数值补丁。
function quietCampaign(world) {
    world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: null };
    world.neutralCamps = [];
    world.allies = world.allies.filter(unit => unit.kind !== 'worker');
    world.workerCap = 0;
    world.training.length = 0;
    if (Array.isArray(world.localRecruit)) world.localRecruit.length = 0;
    return world;
}
function quietRandom(world) {
    world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: 99999, spawned: 0 };
    for (const faction of world.factions || []) if (faction.team !== 'player') faction.cap = 0;
    world.neutralCamps = [];
    world.allies = world.allies.filter(unit => unit.kind !== 'worker');
    // 随机自动补工是免费行为；测试静态资源时关掉补工，避免测试期间库存被新工人改变。
    if (world.economy) {
        world.economy.config.workerBase = 0;
        world.economy.config.workerMax = 0;
        world.economy.config.capPerPoint = 0;
        world.economy.workerCap = 0;
        world.economy.hireTimer = 0;
    }
    world.training.length = 0;
    world.builds.length = 0;
    return world;
}
function setReserveAll(world, value, paused = false) {
    reserveCore.RESERVE_KINDS.forEach(kind => reserveCore.setReserve(world, kind, value));
    reserveCore.setReservePaused(world, paused);
}
function runCampaign(world, seconds, dt = 0.1) {
    world.elapsed = world.elapsed || 0;
    world.ai.timer = 0;
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) updateCampaign(world, BATTLE_CONFIG, dt);
}
function runRandom(world, seconds, dt = 0.05) {
    world.elapsed = Math.max(100, world.elapsed || 0);
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) {
        world.elapsed += dt;
        updateRandomBattle(world, BATTLE_CONFIG, dt);
    }
}

// =========================================================================
// A. reserveCore 函数级
// =========================================================================
async function runCoreTests() {
    section('A. reserveCore：默认值/夹取/四项余额/缺口文案/扣费隔离/无存档');
    await test('A1 默认：initReserve 四项 0、未暂停；旧夹具 lazy 全 0；无 reserve 时 citySpendPaused=false；setReserve 夹取 0..999', () => {
        const w = {};
        reserveCore.initReserve(w);
        eq(JSON.stringify(w.reserve), JSON.stringify({ gold: 0, wood: 0, stone: 0, food: 0, paused: false }), '默认四项 0/未暂停');
        const old = { resources: { gold: 3, wood: 4, stone: 5, food: 6 } };
        eq(reserveCore.aiSpendable(old, 'gold'), 3, '旧夹具默认可动用=库存');
        eq(reserveCore.aiAffordable(old, { gold: 3 }), true, '旧夹具默认与旧 affordable 一致');
        eq(reserveCore.citySpendPaused(old), false, '无 reserve 时未暂停');
        eq(reserveCore.setReserve(w, 'gold', -5), 0, '下限 0');
        eq(reserveCore.setReserve(w, 'wood', 5000), 999, '上限 999');
        eq(reserveCore.setReserve(w, 'stone', 'bad'), 0, '非法值保持当前 0');
        eq(reserveCore.setReserve(w, 'nope', 5), 0, '未知项返回 0');
        eq(reserveCore.setReservePaused(w, 1), true, '暂停 true');
        eq(reserveCore.citySpendPaused(w), true, '读取暂停');
        eq(reserveCore.setReservePaused(w, 0), false, '恢复 false');
    });
    await test('A2 城主可用余额/缺口：四项按库存-储备线；储备线挡住时 aiShortageText 明确“城主储备线锁定”；足够时为空', () => {
        const w = { resources: { gold: 80, wood: 60, stone: 20, food: 10 }, reserve: { gold: 50, wood: 0, stone: 0, food: 0, paused: false } };
        eq(reserveCore.aiSpendable(w, 'gold'), 30, '金可动用 80-50');
        eq(reserveCore.aiAffordable(w, { gold: 30 }), true, '金 30 可付');
        eq(reserveCore.aiAffordable(w, { gold: 31 }), false, '金 31 不可付');
        eq(reserveCore.aiAffordable(w, { gold: 30, wood: 60, food: 10 }), true, '四项都够');
        eq(reserveCore.aiShortage(w, { gold: 40 }).join('|'), '缺金 10', '缺口=需求-线以上余额');
        eq(reserveCore.aiShortageText(w, { gold: 40 }), '缺金 10（城主储备线锁定）', '库存 80≥40 但被储备线挡住');
        eq(reserveCore.aiShortageText(w, { gold: 100 }), '缺金 70', '实际库存不足时不加储备锁定后缀');
        eq(reserveCore.aiShortageText(w, { gold: 30 }), '', '足够时无缺口');
        const locked = { resources: { gold: 80, wood: 80, stone: 80, food: 80 }, reserve: { gold: 50, wood: 50, stone: 50, food: 50, paused: false } };
        eq(reserveCore.reserveBlocks(locked, { gold: 40 }), true, '库存够但线以上不够');
        eq(reserveCore.reserveBlocks(locked, { gold: 30 }), false, '线以上够');
    });
    await test('A3 aiPayResources 不越线；旧 affordable/payResources 语义不变；金库不参与储备线；玩家支付仍可用金库', () => {
        const w = { resources: { gold: 80, wood: 20, stone: 0, food: 0 }, economy: { spentGold: 0, spentWood: 0, spentStone: 0, spentFood: 0 }, reserve: { gold: 50, wood: 0, stone: 0, food: 0, paused: false } };
        eq(reserveCore.aiPayResources(w, { gold: 31 }), false, '金 31 越线，不扣');
        eq(w.resources.gold, 80, '越线不扣库存');
        eq(w.economy.spentGold, 0, '越线不记台账');
        eq(reserveCore.aiPayResources(w, { gold: 30, wood: 20 }), true, '金 30/木 20 可付');
        eq(w.resources.gold, 50, '扣到储备线 50');
        eq(w.resources.wood, 0, '木扣完');
        eq(w.economy.spentGold, 30, '记 spentGold 30');
        eq(w.economy.spentWood, 20, '记 spentWood 20');
        eq(economyCore.affordable(w, { gold: 50 }), true, '旧 affordable 仍只看库存 50');
        eq(reserveCore.aiAffordable(w, { gold: 1 }), false, '城主线以上为 0');
        // 金库仍独立：增加金库不会让 AI 多花。
        vaultCore.initVault(w, 0.2);
        w.vault.gold = 500;
        eq(reserveCore.aiAffordable(w, { gold: 1 }), false, '金库不参与城主储备/可用余额');
        w.resources.gold = 0;
        w.resources.wood = 10;
        eq(vaultCore.payPlayerResources(w, { gold: 10, wood: 4 }).gold, 10, '玩家支付仍可用金库');
        eq(w.vault.gold, 490, '金库扣 10');
        eq(w.resources.wood, 6, '玩家木照常扣公共库存');
    });
    await test('A4 不新增存档字段：progressService/progress 不引用 reserve/contextTips；reserveCore 不 import save/progress', () => {
        const progressService = readSource('src/systems/progressService.js');
        const progress = readSource('src/systems/progress.js');
        const reserveSrc = readSource('src/systems/reserveCore.js');
        assert(!/reserve|contextTips|onboarding|spendPaused/.test(progressService), 'progressService 不应出现新存档字段');
        assert(!/reserve|contextTips|onboarding|spendPaused/.test(progress), 'progress 不应出现新存档字段');
        assert(!/saveJson|loadJson|progress/.test(reserveSrc), 'reserveCore 不读写存档');
        assert(/每局重置、不写存档/.test(reserveSrc), '注释锁定局内语义');
    });
}

// =========================================================================
// B. 战役集成
// =========================================================================
async function runCampaignTests() {
    section('B. 战役集成：储备线挡住 AI/以上可花/暂停/分点读数/真实完成');
    await test('B1 真实开局：reserve={四项0,paused:false}；资源在储备线内时城主不训练/不招工/不发展/不扣费', () => {
        const w = quietCampaign(newCampaignWorld());
        assert(w.reserve, '真实世界应有 reserve');
        eq(JSON.stringify(w.reserve), JSON.stringify({ gold: 0, wood: 0, stone: 0, food: 0, paused: false }), '开局 reserve 形状');
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(w, 999);
        w.elapsed = 100;
        runCampaign(w, 8);
        eq(Number(w.economy.spentGold || 0), 0, '金未扣');
        eq(Number(w.economy.spentWood || 0), 0, '木未扣');
        eq(Number(w.economy.spentStone || 0), 0, '石未扣');
        eq(Number(w.economy.spentFood || 0), 0, '粮未扣');
        eq(w.training.length, 0, '没有训练');
        eq(w.develop.projects.length, 0, '没有工程');
    });
    await test('B2 储备线以上可花：reserve=0、资源充足时城主正常训练/发展；与 B1 同资源同世界对比', () => {
        const w = quietCampaign(newCampaignWorld());
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(w, 0);
        w.elapsed = 100;
        runCampaign(w, 8);
        const spent = Number(w.economy.spentGold || 0) + Number(w.economy.spentWood || 0) + Number(w.economy.spentStone || 0) + Number(w.economy.spentFood || 0);
        assert(spent > 0 || w.training.length > 0 || w.develop.projects.length > 0, '资源充足时城主应开始花费/训练/发展');
        const wLocked = quietCampaign(newCampaignWorld());
        wLocked.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(wLocked, 999);
        wLocked.elapsed = 100;
        runCampaign(wLocked, 8);
        assert(spent > 0, '对照组有花费');
        eq(Number(wLocked.economy.spentGold || 0), 0, '锁线组金 0');
    });
    await test('B3 暂停城主花费：只停新付费；在建工程继续；恢复后继续；玩家命令不受影响（player helper 仍可付）', () => {
        const w = quietCampaign(newCampaignWorld());
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(w, 0, true);
        w.elapsed = 100;
        runCampaign(w, 8);
        eq(Number(w.economy.spentGold || 0), 0, '暂停期间金 0');
        eq(w.training.length, 0, '暂停期间不训练');
        eq(w.develop.projects.length, 0, '暂停期间不发展');
        assert(/暂停花费/.test(w.ai.action + '|' + w.ai.blocker), '台账写暂停花费');
        // 玩家真实入口不受暂停影响：暂停中仍可花自己的钱修王城箭塔（金币优先金库）。
        vaultCore.initVault(w, 0.2);
        w.resources = { gold: 100, wood: 200, stone: 0, food: 0 };
        w.vault.gold = 30;
        const beforeBuild = Number(w.economy.spentGold || 0);
        const buildMsg = campaign.buildTower(w);
        eq(buildMsg, '', '暂停中玩家仍可修箭塔');
        assert(w.structures.some(item => item.kind === 'tower' && item.alive), '王城箭塔已落成');
        const towerCost = scaledTowerCost(w, KEEP_TOWER_RULES.cost);
        const publicGold = Math.max(0, towerCost.gold - 30);
        eq(w.vault.gold, 0, '玩家修塔先用金库 30');
        eq(w.resources.gold, 100 - publicGold, '剩余造价走公共库存（含铁冠箭塔折扣）');
        assert(Number(w.economy.spentGold || 0) > beforeBuild, '玩家修塔扣费记台账');
        // 恢复后继续花钱：给足资源让 AI 能重新开工（玩家刚修塔消耗后的库存本来就不够训练/发展）。
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        const beforeResume = Number(w.economy.spentGold || 0) + Number(w.economy.spentWood || 0) + Number(w.economy.spentStone || 0) + Number(w.economy.spentFood || 0);
        reserveCore.setReservePaused(w, false);
        runCampaign(w, 8);
        const afterResume = Number(w.economy.spentGold || 0) + Number(w.economy.spentWood || 0) + Number(w.economy.spentStone || 0) + Number(w.economy.spentFood || 0);
        assert(afterResume > beforeResume || w.training.length > 0 || w.develop.projects.length > 0, '恢复后应重新训练/发展/花费');
    });
    await test('B4 暂停期间已付款在建工程继续推进：preset 一项真实工程，暂停后 remaining 下降并完工', () => {
        const w = quietCampaign(newCampaignWorld());
        setReserveAll(w, 0, true);
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        w.elapsed = 100;
        w.develop.projects = [{ kind: 'tech', id: 'arms-1', name: '军备Ⅰ', tier: 'P3', lane: 'workshop-0', laneName: '工匠区', cost: {}, remaining: 1, total: 1, brief: '' }];
        runCampaign(w, 2);
        assert(!w.develop.projects.some(item => item.id === 'arms-1'), '预置工程在暂停中也应完工');
        assert(w.develop.done.includes('arms-1'), '完工后记入 done');
        eq(Number(w.economy.spentGold || 0), 0, '暂停期间未新付费');
    });
    await test('B5 分点工事读数：储备线挡住时写“城主储备线锁定”；暂停时写“城主暂停花费中”；不再误报马上动工', () => {
        const w = quietCampaign(newCampaignWorld());
        const point = w.structures.find(item => item.kind === 'lumberCamp');
        assert(point, 'level 2 应有林场');
        point.team = 'player';
        w.develop.keepLevel = 2;
        w.develop.pointBuilds = { lumberCamp: { choice: 'tower', done: false, at: 0 } };
        w.resources = { gold: 200, wood: 200, stone: 200, food: 200 };
        setReserveAll(w, 190);
        w.elapsed = 100;
        runCampaign(w, 0.2);
        let part = w.pointBuildInfo && w.pointBuildInfo.parts && w.pointBuildInfo.parts.lumberCamp;
        assert(part, '应有分点工事读数');
        assert(/储备线锁定/.test(part.text), '储备线挡住读数应写储备线锁定，实际：' + part.text);
        assert(!/马上动工/.test(part.text), '储备线挡住不应说马上动工');
        // 暂停：恢复线以上资源但仍不应说马上动工。
        setReserveAll(w, 0, true);
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        runCampaign(w, 0.2);
        part = w.pointBuildInfo.parts.lumberCamp;
        assert(/暂停花费/.test(part.text), '暂停读数应写暂停花费，实际：' + part.text);
        assert(!/马上动工/.test(part.text), '暂停时不应说马上动工');
    });
    await test('B5b 分基地读数：储备线挡住时写“城主储备线锁定”；暂停时写“暂停花费中”；不误报“马上扩建”', () => {
        const w = quietCampaign(newCampaignWorld());
        const mine = w.structures.find(item => item.kind === 'mine');
        assert(mine, 'level 2 应有矿点');
        mine.team = 'player';
        w.develop.keepLevel = 2;
        w.resources = { gold: 200, wood: 200, stone: 200, food: 200 };
        setReserveAll(w, 190);
        w.elapsed = 100;
        runCampaign(w, 0.2);
        let sub = w.subbaseInfo && w.subbaseInfo.parts && w.subbaseInfo.parts.mine;
        assert(sub, '应有分基地读数');
        assert(/储备线锁定/.test(sub.text), '分基地储备线锁定读数，实际：' + sub.text);
        assert(!/马上扩建/.test(sub.text), '储备线挡住不应说马上扩建');
        setReserveAll(w, 0, true);
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        runCampaign(w, 0.2);
        sub = w.subbaseInfo.parts.mine;
        assert(/暂停花费/.test(sub.text), '分基地暂停读数，实际：' + sub.text);
        assert(!/马上扩建/.test(sub.text), '暂停时不应说马上扩建');
    });
    await test('B6 真实分点工事：资源在线以上时动工，pointBuildInfo 暴露 remaining/total（15s 塔），真实推进后建成；暂停/储备时不动工', () => {
        const w = quietCampaign(newCampaignWorld());
        const point = w.structures.find(item => item.kind === 'lumberCamp');
        assert(point, 'level 2 应有林场');
        point.team = 'player';
        w.develop.keepLevel = 2;
        w.develop.pointBuilds = { lumberCamp: { choice: 'tower', done: false, at: 0 } };
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(w, 0);
        w.elapsed = 100;
        runCampaign(w, 3);
        let part = w.pointBuildInfo.parts.lumberCamp;
        assert(part.building, '应动工；实际 text=' + part.text);
        eq(part.total, pointBuildChoice('tower').seconds, 'total 应等于工事工期 15');
        assert(part.remaining > 0 && part.remaining <= 15, 'remaining 应在 (0,15]');
        runCampaign(w, 16);
        part = w.pointBuildInfo.parts.lumberCamp;
        assert(part.done, '真实推进 16s 后应建成；实际 text=' + part.text);
        assert(!part.building, '建成后不再 building');
        // 暂停/储备下新建另一座工事（pass 没有预置）不应动工。
        const pass = w.structures.find(item => item.kind === 'pass');
        if (pass) {
            pass.team = 'player';
            w.develop.pointBuilds.pass = { choice: 'tower', done: false, at: 0 };
            w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
            setReserveAll(w, 0, true);
            runCampaign(w, 2);
            const pausedPart = w.pointBuildInfo.parts.pass;
            assert(pausedPart && !pausedPart.building, '暂停时不新动工');
            assert(/暂停花费/.test(pausedPart.text), '暂停读数');
            w.resources = { gold: 200, wood: 200, stone: 200, food: 200 };
            setReserveAll(w, 190, false);
            runCampaign(w, 2);
            const lockedPart = w.pointBuildInfo.parts.pass;
            assert(lockedPart && !lockedPart.building, '储备线内不新动工');
            assert(/储备线锁定/.test(lockedPart.text), '储备线锁定读数');
        }
    });
}

// =========================================================================
// C. 随机集成
// =========================================================================
async function runRandomTests() {
    section('C. 随机集成：城主自动发展受储备线/暂停约束');
    await test('C1 随机真实开局：reserve 默认 0/未暂停；线内不发展/不扣费；线以上会发展/扣费', () => {
        const a = quietRandom(newRandomWorld());
        assert(a.reserve, '随机真实世界应有 reserve');
        eq(JSON.stringify(a.reserve), JSON.stringify({ gold: 0, wood: 0, stone: 0, food: 0, paused: false }), '随机 reserve 形状');
        a.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(a, 999);
        runRandom(a, 6);
        eq(a.develop.projects.length, 0, '线内无新工程');
        eq(Number(a.economy.spentGold || 0), 0, '线内金 0');
        eq(Number(a.economy.spentWood || 0), 0, '线内木 0');
        const b = quietRandom(newRandomWorld());
        b.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(b, 0);
        runRandom(b, 6);
        const spent = Number(b.economy.spentGold || 0) + Number(b.economy.spentWood || 0) + Number(b.economy.spentStone || 0) + Number(b.economy.spentFood || 0);
        assert(spent > 0 || b.develop.projects.length > 0, '线以上应开始发展/扣费');
    });
    await test('C2 随机暂停：暂停时不新开工；已付款工程继续；恢复后继续排程', () => {
        const w = quietRandom(newRandomWorld());
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        setReserveAll(w, 0, true);
        runRandom(w, 6);
        eq(w.develop.projects.length, 0, '暂停时无新工程');
        eq(Number(w.economy.spentGold || 0) + Number(w.economy.spentWood || 0), 0, '暂停时未付费');
        assert(/暂停花费/.test(w.develop.note), '随机发展提示暂停花费，实际：' + w.develop.note);
        w.develop.projects = [{ id: 'arms-1', name: '军备Ⅰ', line: 'arms', lane: 'keep-0', cost: {}, remaining: 1, total: 1 }];
        runRandom(w, 1.5);
        assert(w.develop.projects.length === 0, '暂停中已付款工程仍应完工');
        reserveCore.setReservePaused(w, false);
        runRandom(w, 6);
        assert(w.develop.projects.length > 0 || Number(w.economy.spentGold || 0) + Number(w.economy.spentWood || 0) > 0, '恢复后应继续发展');
    });
}

// =========================================================================
// D. UI 静态
// =========================================================================
async function runUiTests() {
    section('D. UI 静态：金库弹窗页签/四项储备线/暂停开关/写入口/默认值');
    const layout = readSource('src/ui/game/campaignLayout.js');
    const ui = readSource('src/ui/game/CampaignUi.js');
    const css = readSource('src/ui/game/campaign.css');
    const contract = readSource('src/self-test/projectSelfTestContract.js');
    await test('D1 布局：保留 hero vault 全部旧 ID；双栏同屏 + 四项储备行 + 暂停开关；0 = 不设文案', () => {
        assert(/id="campaign-vault"/.test(layout) && /id="campaign-vault-pop"/.test(layout), '保留金库 chip/pop');
        assert(/id="campaign-vault-slider"/.test(layout) && /id="campaign-vault-ratio"/.test(layout), '保留金库滑条/标签');
        assert(/data-vault-ratio="0"/.test(layout) && /data-vault-ratio="100"/.test(layout), '保留比例预设');
        assert(!/data-vault-tab=/.test(layout), '已移除顶部页签');
        assert(/cc-vault-bodies/.test(layout), '金库双栏容器');
        assert(/data-vault-pane="gold"/.test(layout) && /data-vault-pane="reserve"/.test(layout) && !/data-vault-pane="reserve" hidden/.test(layout), '两 pane 同屏可见');
        assert(/data-reserve-row="' \+ item\[0\] \+ '"/.test(layout), '储备行由 item[0] 生成');
        assert(/id="campaign-reserve-value-' \+ item\[0\] \+ '"/.test(layout), '储备值由 item[0] 生成');
        assert(/id="campaign-reserve-stock-' \+ item\[0\] \+ '"/.test(layout), '公共库存由 item[0] 生成');
        const reserveSrc = readSource('src/ui/game/campaignLayout.js');
        for (const kind of ['gold', 'wood', 'stone', 'food']) assert(new RegExp("\\['" + kind + "', '[金木石粮]'").test(reserveSrc), 'RESERVE_RES 含 ' + kind);
        assert(/id="campaign-reserve-pause"/.test(layout), '暂停开关');
        assert(/RESERVE_RES\.map\(reserveRow\)/.test(layout), '四项行由 RESERVE_RES 生成');
        assert(/0 = 不设/.test(layout), '文案写 0=不设');
        assert(/城主只花储备线以上的公共库存/.test(layout), '文案写城主线语义');
    });
    await test('D2 接线：CampaignUi import reserveCore；step/pause 绑定；renderVault 实时回填；store.mutate 改局内状态', () => {
        assert(/from '\.\.\/\.\.\/systems\/reserveCore\.js'/.test(ui), 'import reserveCore');
        assert(!/showVaultTab/.test(ui) && !/data-vault-tab/.test(ui), '无页签切换逻辑');
        assert(/data-reserve-step/.test(ui) && /applyReserveStep/.test(ui), '储备步进绑定');
        assert(/applyReservePause/.test(ui) && /campaign-reserve-pause/.test(ui), '暂停绑定');
        assert(/setReserve\(world, kind, current \+ delta\)/.test(ui), '步进写入 setReserve');
        assert(/setReservePaused\(world, Boolean\(paused\)\)/.test(ui), '暂停写入 setReservePaused');
        assert(/this\.app\.store\.mutate/.test(ui), '通过 store.mutate 改局内 world');
        assert(/aiAffordable/.test(ui) && /reserveBlocks/.test(ui) && /const paused = citySpendPaused\(world\);/.test(ui) && /blockedReason\(node\.cost\)/.test(ui), '科技树/读数使用城主线/暂停判断');
        // 回归：.cc-layer 自身也带 data-vault-ratio 调试读数，点击弹窗内任意位置不能被误当成比例预设。
        assert(/closest\('button\[data-vault-ratio\]'\)/.test(ui) && !/closest\('\[data-vault-ratio\]'\)/.test(ui), '比例预设只匹配弹窗按钮，不匹配 .cc-layer 祖先');
        assert(/closest\('button\[data-reserve-step\]'\)/.test(ui), '储备步进只匹配按钮');
        assert(/campaign-reserve-foot|reserveFoot/.test(ui), '储备状态脚注');
        assert(!/saveJson|loadJson/.test(ui), 'UI 不写新存档');
    });
    await test('D3 CSS/契约：双栏/储备网格/暂停/步进/390 短屏紧凑；contract 新目标；无新存档键', () => {
        assert(/\.cc-vault-bodies \{/.test(css), '金库双栏布局');
        assert(/\.cc-reserve-grid \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/.test(css), '2x2 储备网格');
        assert(/\.cc-reserve-pause \{/.test(css) && /\.cc-reserve-stepper button \{/.test(css), '暂停/步进样式');
        assert(/@media \(max-height: 560px\) \{[\s\S]{0,500}\.cc-reserve-grid/.test(css), '短屏紧凑');
        assert(/campaign\.vault_reserve_tab/.test(contract) && /campaign\.reserve_gold/.test(contract) && /campaign\.reserve_pause/.test(contract), 'contract 新目标');
        const progressService = readSource('src/systems/progressService.js');
        assert(!/reserve|contextTips|onboarding|spendPaused/.test(progressService), 'progressService 不新增存档字段');
    });
    await test('D4 默认关闭保持旧行为：默认 reserve 0、paused false；旧断言/旧金库比例/旧基线不重录', () => {
        const w = quietCampaign(newCampaignWorld());
        eq(w.reserve.gold, 0, '默认 0');
        eq(w.reserve.wood, 0, '默认 0');
        eq(w.reserve.paused, false, '默认未暂停');
    });
}

await runCoreTests();
await runCampaignTests();
await runRandomTests();
await runUiTests();
printSummary();
process.exit(state.fail ? 1 : 0);
