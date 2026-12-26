/**
 * Phase 3B 共享内核（docs/design/21-phase3b-shared-economy-orders.md）验证脚本。
 *
 * 运行：node tests/self-test-battle-core-3b.mjs
 * 退出码：0 全部契约通过；1 任一失败。
 *
 * 覆盖（对应设计 21 §5 A-H）：
 *   A. economyCore：affordable/resourceShortage/shortageText/costParts；payResources/recordSpending；refundResources（recordRefund）；
 *      deliverCargo（入库/台账/deliveries/携带清空/outer）；recordWorkerCargoLoss（战役 log+trees vs 随机无 log）。
 *   B. workerAI.stepWorkerCargo：haul→unload→deposit 一次；no-point；onHaulMoved；onDeposited 时机与携带清空；卸载计时/workProgress；outer；不二次入库。
 *   C. 两模式真实经济基线：随机（seed 77777，recruit shield + build tower）与战役（level 2）各 30/60/120s，
 *      与 3B 接入前捕获的确定性快照逐字段一致（neutralCamps=[] 消除中立补员随机性；场景自包含、不依赖 temp 文件）。
 *      Phase4：旧共享内核快照在 ratio=0（金库不拆分）下保留；新增 C2 ratio=20 新基线，只锁定金库导致的金/训练/
 *      花费/单位关键字段（不重录整份旧快照）。H 段确定性冒烟也设 ratio=0；默认 20% 由 C2 与新 Phase4 脚本覆盖。
 *   D. ordersCore：advanceTrainingQueue 战役 head / 随机 all 的推进与完工顺序、slots；postGuardTotal 与 pointGuardLimit；
 *      真实随机 recruitRandom+stepBattleOrders；真实战役训练队列（updateCampaign）。
 *   E. developCore：orderTechLines 非均衡/均衡 remaining vs done（铁冠 arms 5 节点差异显式锁定）；advanceDevelopProjects queue/reverse；
 *      真实随机 updateBattleDevelop（尾→头完工顺序与数值效果）。
 *   F. battleOutcome.resolveBattleOutcome：评估一次/只结算一次/已有 outcome 不重复；两模式静态调用；
 *      随机真实 destroy-all / keep 毁路径；战役真实 capture 胜利路径。
 *   G. 静态去重/接入：共享模块 import 与调用；无本地资源扣退/入库/训练队列/发展推进/PLAN_LINES 复制；不新增存档字段。
 *   H. 双模式冒烟：真实随机 60s（含发展/训练）与真实战役 60s（含训练/发展/经济）无异常/无 NaN/库存与台账有限；库存/台账唯一写口未被破坏。
 *
 * Phase4 当前：33 项通过（旧 3B 32 项 + C2 ratio20 新基线 1 项）。
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'battle-core-3b-test';

// ---- 0. 浏览器最小环境（早于业务模块 import） ----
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

// ---- 1. 测试运行器 ----
const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function close(actual, expected, epsilon, message) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > epsilon) throw new Error(`${message}：期望 ≈${expected}，实际 ${actual}`);
}
function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
    return JSON.stringify(value);
}
function deepEq(actual, expected, message) {
    const a = stable(actual), b = stable(expected);
    if (a !== b) throw new Error(`${message}：\n    期望 ${b}\n    实际 ${a}`);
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
        if (process.env.BATTLE_3B_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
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

// ---- 2. 业务模块 ----
const reg = await import('../src/config/factions/registry.js');
const exp = await import('../src/config/campaignExpansion.js');
const economyCore = await import('../src/systems/economyCore.js');
const workerAI = await import('../src/systems/workerAI.js');
const ordersCore = await import('../src/systems/ordersCore.js');
const developCore = await import('../src/systems/developCore.js');
const battleOutcome = await import('../src/systems/battleOutcome.js');
const campaign = await import('../src/systems/campaign.js');
const workerEconomy = await import('../src/systems/workerEconomy.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const randomEconomy = await import('../src/systems/randomBattleEconomy.js');
const randomOrders = await import('../src/systems/randomBattleOrders.js');
const randomDevelop = await import('../src/systems/randomBattleDevelop.js');
const { setVaultRatio } = await import('../src/systems/vaultCore.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { campaignCanWalk } = await import('../src/world/campaignNavigation.js');
const { POINT_GUARD_RULES } = await import('../src/config/campaign.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};

// ---- 3. 夹具 ----
function makeP({ cleared = [1, 2, 3, 4, 5, 6], hero = 'guard', standby = 'ranger', recruited = [], meta = {}, officerRole = 'guard' } = {}) {
    return {
        factionId: 'iron-crown', cleared, hero, standby, recruited, runs: 0, medals: 0, officerRole,
        meta: exp.normalizeMeta(Object.assign({ recruited }, meta), WL),
    };
}
function newRandomWorld(p, seed = 77777, options = { enemies: 4, allies: 2 }) {
    const generated = generateRandomBattleMap(seed, options);
    assert(generated && generated.map, '随机地图生成失败');
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generated.map);
}
function newCampaignWorld(p) {
    return campaign.createCampaignWorld(BATTLE_CONFIG, p, 2, CAMP_MAP);
}
// 冻结随机世界（清敌人/中立营地/波次/生产；订单/训练默认清，便于隔离测试）。
function quietRandom(world, { clearAllies = false, freezeProduction = true, clearOrders = true } = {}) {
    world.enemies.length = 0;
    if (world.waves) world.waves.nextAt = 99999;
    world.neutralCamps = [];
    if (freezeProduction) for (const faction of world.factions || []) faction.timer = 99999;
    if (clearOrders) {
        if (world.training) world.training.length = 0;
        if (world.builds) world.builds.length = 0;
    }
    if (clearAllies) world.allies.length = 0;
    return world;
}
// 冻结战役世界（清敌人/中立营地/波次/订单）。
function quietCampaign(world, { clearAllies = false, clearOrders = true, clearNeutral = true } = {}) {
    world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: 0 };
    if (clearNeutral) world.neutralCamps = [];
    if (clearOrders) {
        if (world.training) world.training.length = 0;
        if (world.localRecruit) world.localRecruit.length = 0;
        if (world.builds) world.builds.length = 0;
    }
    if (clearAllies) world.allies.length = 0;
    return world;
}
function walkable(world, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (x < 30 || y < 30 || x > world.map.width - 30 || y > world.map.height - 30) return false;
    return campaignCanWalk(world, x, y);
}
function findOpenLane(world, base, length = 220) {
    for (let r = 0; r <= 640; r += 40) {
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2;
            const sx = base.x + Math.cos(a) * r, sy = base.y + Math.sin(a) * r;
            if (!walkable(world, sx, sy)) continue;
            for (let j = 0; j < 16; j++) {
                const b = j / 16 * Math.PI * 2;
                const ex = sx + Math.cos(b) * length, ey = sy + Math.sin(b) * length;
                let ok = true;
                for (let k = 1; k <= 5; k++) {
                    if (!walkable(world, sx + (ex - sx) * k / 5, sy + (ey - sy) * k / 5)) { ok = false; break; }
                }
                if (ok) return { start: { x: sx, y: sy }, end: { x: ex, y: ey } };
            }
        }
    }
    return null;
}
const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
const roundMap = (obj, keys) => Object.fromEntries(keys.map(k => [k, round2(obj && obj[k])]));

// 冒烟/基线用：检查数值有限与非负（资源/血量/台账）。
function assertFiniteWorld(world, label) {
    const bad = [];
    const add = (path, value) => { if (typeof value === 'number' && !Number.isFinite(value)) bad.push(path + '=' + value); };
    add(label + '.elapsed', world.elapsed);
    for (const [kind, value] of Object.entries(world.resources || {})) {
        add(label + '.resources.' + kind, value);
        assert(Number.isFinite(value) && value >= -1e-6, label + '：资源 ' + kind + ' 必须有限且非负，实际 ' + value);
    }
    const e = world.economy || {};
    for (const key of ['deliveredGold', 'deliveredWood', 'deliveredStone', 'deliveredFood', 'spentGold', 'spentWood', 'spentStone', 'spentFood', 'lostGold', 'lostWood', 'lostStone', 'lostFood', 'workerLosses', 'workerCap', 'bonusGold', 'bonusWood', 'bonusStone', 'bonusFood']) add(label + '.economy.' + key, e[key]);
    for (const delivery of e.deliveries || []) { add(label + '.delivery.amount', delivery.amount); add(label + '.delivery.life', delivery.life); }
    const o = world.officer;
    if (o) { for (const key of ['hp', 'maxHp', 'x', 'y']) add(label + '.officer.' + key, o[key]); }
    const hero = world.hero || {};
    for (const key of ['health', 'maxHealth', 'x', 'y']) add(label + '.hero.' + key, hero[key]);
    for (const unit of world.allies || []) { add(label + '.ally.' + unit.id + '.hp', unit.hp); add(label + '.ally.' + unit.id + '.x', unit.x); add(label + '.ally.' + unit.id + '.y', unit.y); }
    for (const unit of world.enemies || []) { add(label + '.enemy.' + unit.id + '.health', unit.health); add(label + '.enemy.' + unit.id + '.x', unit.x); add(label + '.enemy.' + unit.id + '.y', unit.y); }
    for (const s of world.structures || []) { add(label + '.structure.' + s.id + '.hp', s.hp); }
    for (const job of world.training || []) add(label + '.training.remaining', job.remaining);
    for (const job of world.localRecruit || []) add(label + '.localRecruit.remaining', job.remaining);
    for (const job of world.builds || []) add(label + '.builds.remaining', job.remaining);
    for (const project of (world.develop && world.develop.projects) || []) add(label + '.develop.remaining', project.remaining);
    for (const [key, value] of Object.entries(world.stats || {})) if (typeof value === 'number') add(label + '.stats.' + key, value);
    assert(bad.length === 0, label + '：出现非有限数字 → ' + bad.slice(0, 12).join(', '));
    assert(o === undefined || o === null || (o.hp >= -1e-6 && o.hp <= o.maxHp + 1e-6), label + '：officer 生命越界');
    assert(hero.health === undefined || (hero.health >= -1e-6 && hero.health <= hero.maxHealth + 1e-6), label + '：英雄生命越界');
}

// =========================================================================
// A. economyCore：账本/扣退/入库/损耗
// =========================================================================
async function runEconomyCoreTests() {
    section('A. economyCore：资源常量/查询/扣费/退款/入库唯一写口/损耗台账');
    await test('RESOURCE_KINDS/NAMES；stockOf 兼容 supply 别名；affordable/resourceShortage/shortageText/costParts', () => {
        deepEq(economyCore.RESOURCE_KINDS, ['gold', 'wood', 'stone', 'food'], 'RESOURCE_KINDS');
        deepEq(economyCore.RESOURCE_NAMES, { gold: '金', wood: '木', stone: '石', food: '粮' }, 'RESOURCE_NAMES');
        const world = { resources: { gold: 5, wood: 0, stone: 2, food: 10 } };
        eq(economyCore.stockOf(world), world.resources, 'stockOf 优先 resources（同一对象）');
        const supplyWorld = { supply: { gold: 1, wood: 2, stone: 3, food: 4 } };
        eq(economyCore.stockOf(supplyWorld), supplyWorld.supply, 'stockOf 无 resources 时回退 supply');
        deepEq(economyCore.stockOf({}), {}, '空世界返回空库存对象（只读兜底）');
        eq(economyCore.affordable(world, { gold: 5, wood: 0, stone: 2, food: 10 }), true, '刚好够');
        eq(economyCore.affordable(world, { gold: 6 }), false, '缺金不够');
        eq(economyCore.affordable(world, { wood: 1 }), false, '缺木不够');
        eq(economyCore.affordable(world, { stone: 2.5 }), false, '小数需求超库存');
        eq(economyCore.affordable(world, {}), true, '空花费够');
        eq(economyCore.affordable(world, null), true, 'null 花费够');
        eq(economyCore.affordable(supplyWorld, { gold: 1, wood: 2, stone: 3, food: 4 }), true, 'supply 别名可作为库存');
        const shortage = economyCore.resourceShortage(world, { gold: 8, wood: 3, stone: 3.2, food: 12 });
        deepEq(shortage, ['缺金 3', '缺木 3', '缺石 2', '缺粮 2'], 'resourceShortage 逐项向上取整（stone 缺 1.2 → 2）');
        eq(economyCore.shortageText(world, { gold: 8, wood: 3 }), '缺金 3 / 缺木 3', 'shortageText 用 / 连接');
        eq(economyCore.shortageText(world, { gold: 5 }), '', '不缺时为空串');
        deepEq(economyCore.resourceShortage(world, { stone: 5 }), ['缺石 3'], '足够项不列出');
        eq(economyCore.costParts({ gold: 3, wood: 2 }), '3 金 / 2 木', 'costParts 顺序与中文名');
        eq(economyCore.costParts({ stone: 4, food: 1, gold: 0 }), '4 石 / 1 粮', 'costParts 省略 0 项并保持资源顺序');
        eq(economyCore.costParts({}), '', 'costParts 空花费为空串');
    });
    await test('payResources：扣库存（下限 0）+ recordSpending 台账；recordSpending 单独只记台账；supply 别名同源', () => {
        const world = {
            resources: { gold: 10, wood: 3, stone: 0, food: 5 },
            economy: { spentGold: 1, spentWood: 0, spentStone: 0, spentFood: 0 },
        };
        const cost = { gold: 4, wood: 2, stone: 5, food: 1 };
        const returned = economyCore.payResources(world, cost);
        eq(returned, cost, 'payResources 返回原 cost 对象');
        deepEq(world.resources, { gold: 6, wood: 1, stone: 0, food: 4 }, '扣后库存（stone 下限 0）');
        deepEq(world.economy, { spentGold: 5, spentWood: 2, spentStone: 5, spentFood: 1 }, 'spent* 台账累计（含原值）');
        economyCore.payResources(world, { gold: 1, food: 2 });
        deepEq(world.resources, { gold: 5, wood: 1, stone: 0, food: 2 }, '第二次扣费');
        deepEq(world.economy, { spentGold: 6, spentWood: 2, spentStone: 5, spentFood: 3 }, '第二次台账');
        // recordSpending 只补台账，不动库存。
        const before = Object.assign({}, world.resources);
        economyCore.recordSpending(world, { gold: 3, wood: 4, stone: 1, food: 2 });
        deepEq(world.resources, before, 'recordSpending 不改库存');
        deepEq(world.economy, { spentGold: 9, spentWood: 6, spentStone: 6, spentFood: 5 }, 'recordSpending 只加 spent*');
        // 无 economy/无 cost 安全；supply 别名。
        economyCore.recordSpending({}, { gold: 1 });
        const supplyWorld = { supply: { gold: 2, wood: 0, stone: 0, food: 0 } };
        economyCore.payResources(supplyWorld, { gold: 1 });
        eq(supplyWorld.supply.gold, 1, 'payResources 走 stockOf → supply 别名');
    });
    await test('refundResources：退库存；recordRefund=true 才累计 stats.refunded；默认不影响 stats', () => {
        const world = { resources: { gold: 2, wood: 0, stone: 1, food: 3 }, stats: {} };
        economyCore.refundResources(world, { gold: 3, wood: 1, stone: 0, food: 2 });
        deepEq(world.resources, { gold: 5, wood: 1, stone: 1, food: 5 }, '默认退库存');
        eq(world.stats.refunded, undefined, '默认 recordRefund=false 不写 stats.refunded');
        economyCore.refundResources(world, { gold: 2, wood: 1, stone: 2, food: 0 }, { recordRefund: true });
        deepEq(world.resources, { gold: 7, wood: 2, stone: 3, food: 5 }, 'recordRefund 仍退库存');
        deepEq(world.stats.refunded, { gold: 2, wood: 1, stone: 2 }, 'recordRefund 累计 stats.refunded（0 项不写键）');
        economyCore.refundResources(world, { gold: 1 }, { recordRefund: true });
        deepEq(world.stats.refunded, { gold: 3, wood: 1, stone: 2 }, '多次退款累计');
        // supply 别名 + 无 stats 安全。
        const supplyWorld = { supply: { gold: 0, wood: 0, stone: 0, food: 0 } };
        economyCore.refundResources(supplyWorld, { gold: 4 }, { recordRefund: true });
        eq(supplyWorld.supply.gold, 4, 'refund 走 stockOf → supply');
    });
    await test('deliverCargo：四资源入库/台账/trips/outer 金/deliveries/携带清空；重复调用不重复结算；非法/0 载量清空返回 null', () => {
        const world = {
            resources: { gold: 0, wood: 0, stone: 0, food: 0 },
            economy: { deliveries: [], serial: 0 }, stats: {}, elapsed: 12,
        };
        const goldWorker = { id: 'unit:1', x: 10, y: 20, carry: 7, carryKind: 'gold', carryOriginId: 'point-mine-1', carrySource: 'outer', unloadRemaining: 0.4 };
        const info = economyCore.deliverCargo(world, goldWorker, { outer: true });
        deepEq(info, { kind: 'gold', amount: 7, origin: 'point-mine-1', outer: true }, '返回 {kind,amount,origin,outer}');
        eq(world.resources.gold, 7, '库存 +7');
        deepEq({ deliveredGold: world.economy.deliveredGold, goldTrips: world.economy.goldTrips, deliveredOuterGold: world.economy.deliveredOuterGold, outerTrips: world.economy.outerTrips },
            { deliveredGold: 7, goldTrips: 1, deliveredOuterGold: 7, outerTrips: 1 }, '金台账/外矿金/trips');
        eq(world.economy.deliveries.length, 1, 'deliveries 写入一条');
        deepEq(world.economy.deliveries[0], { id: 1, kind: 'gold', amount: 7, sourceId: 'point-mine-1', x: 10, y: 20, life: 1.4, duration: 1.4 }, '交货事件字段');
        eq(world.economy.serial, 1, 'serial +1');
        eq(goldWorker.carry, 0, 'carry 清空'); eq(goldWorker.carryKind, '', 'carryKind 清空');
        eq(goldWorker.carryOriginId, '', 'carryOriginId 清空'); eq(goldWorker.carrySource, '', 'carrySource 清空'); eq(goldWorker.unloadRemaining, 0, 'unloadRemaining 清空');
        // 同一批货重复交付：carry=0 → null，不重复入库。
        const again = economyCore.deliverCargo(world, goldWorker, { outer: true });
        eq(again, null, '重复调用返回 null');
        eq(world.resources.gold, 7, '重复调用不二次入库');
        eq(world.economy.deliveries.length, 1, '重复调用不新增 deliveries');
        eq(world.economy.goldTrips, 1, '重复调用不增 trips');
        // 木/石/粮：无 outer 金；outer flag 只对金生效。
        const mk = (kind, amount, id) => ({ id, x: 30, y: 40, carry: amount, carryKind: kind, carryOriginId: 'src-' + kind, unloadRemaining: 0.2 });
        const wood = mk('wood', 11, 'unit:2');
        economyCore.deliverCargo(world, wood, { outer: true });
        const stone = mk('stone', 3, 'unit:3');
        economyCore.deliverCargo(world, stone);
        const food = mk('food', 5, 'unit:4');
        economyCore.deliverCargo(world, food);
        deepEq(world.resources, { gold: 7, wood: 11, stone: 3, food: 5 }, '四资源分别入库');
        eq(world.economy.deliveredWood, 11, 'deliveredWood'); eq(world.economy.woodTrips, 1, 'woodTrips');
        eq(world.economy.deliveredStone, 3, 'deliveredStone'); eq(world.economy.stoneTrips, 1, 'stoneTrips');
        eq(world.economy.deliveredFood, 5, 'deliveredFood'); eq(world.economy.foodTrips, 1, 'foodTrips');
        eq(world.economy.deliveredOuterGold, 7, '非金 outer 不增 deliveredOuterGold');
        eq(world.economy.outerTrips, 1, '非金 outer 不增 outerTrips');
        eq(world.economy.deliveries.length, 4, '四批各一条 deliveries');
        // 非法 kind 或 0 载量：清空携带字段、返回 null、不入库。
        const badKind = { id: 'unit:5', x: 1, y: 2, carry: 9, carryKind: 'unknown', carryOriginId: 'x', carrySource: 'y', unloadRemaining: 0.5 };
        eq(economyCore.deliverCargo(world, badKind), null, '非法 carryKind 返回 null');
        eq(badKind.carry, 0, '非法载量也清 carry'); eq(badKind.carryKind, '', '清 carryKind'); eq(badKind.unloadRemaining, 0, '清 unloadRemaining');
        eq(badKind.carryOriginId, '', '清 carryOriginId'); eq(badKind.carrySource, '', '清 carrySource');
        const zero = { id: 'unit:6', x: 1, y: 2, carry: 0, carryKind: 'gold', carryOriginId: 'x', carrySource: 'y', unloadRemaining: 0.5 };
        eq(economyCore.deliverCargo(world, zero), null, '0 载量返回 null');
        eq(zero.carryOriginId, '', '0 载量清 carryOriginId'); eq(zero.carrySource, '', '0 载量清 carrySource');
        deepEq(world.resources, { gold: 7, wood: 11, stone: 3, food: 5 }, '非法/0 载量不改库存');
        eq(economyCore.deliverCargo({}, { carry: 1, carryKind: 'gold' }), null, '无 economy 安全返回 null');
        // deliveries 上限 12：连续 13 批后长度不超过 12，serial 继续递增。
        const capWorld = { resources: { gold: 0, wood: 0, stone: 0, food: 0 }, economy: { deliveries: [], serial: 0 } };
        for (let i = 0; i < 13; i++) economyCore.deliverCargo(capWorld, { id: 'u:' + i, x: 0, y: 0, carry: 1, carryKind: 'gold', carryOriginId: 'g' + i, unloadRemaining: 0 });
        eq(capWorld.economy.deliveries.length, 12, 'deliveries 上限 12');
        eq(capWorld.resources.gold, 13, '每批都入账（仅事件队列截断）');
        eq(capWorld.economy.serial, 13, 'serial 累计 13');
        eq(capWorld.economy.deliveries[11].sourceId, 'g12', '最旧事件被 shift、最新保留');
    });
    await test('recordWorkerCargoLoss：战役带 log+trees（日志与来源树 lostWood）vs 随机无 log；workerLosses 恒 +1；不动库存', () => {
        const mkWorld = () => ({ resources: { gold: 0, wood: 0, stone: 0, food: 0 }, economy: {}, trees: [{ id: 'tree-1', lostWood: 0 }], log: [], elapsed: 12 });
        const w = mkWorld();
        const worker = { id: 'u:1', carry: 4, carryKind: 'wood', carryOriginId: 'tree-1' };
        economyCore.recordWorkerCargoLoss(w, worker, { log: true, trees: w.trees });
        eq(w.economy.workerLosses, 1, '战役 workerLosses+1');
        eq(w.economy.lostWood, 4, '战役 lostWood+4'); eq(w.trees[0].lostWood, 4, '来源树 lostWood+4');
        eq(w.log.length, 1, '战役写 1 条 log'); deepEq(w.log[0], { t: 12, kind: 'loss', text: '工人倒下，丢失 4 木' }, '战役日志文案/时间');
        deepEq(w.resources, { gold: 0, wood: 0, stone: 0, food: 0 }, '损耗不入/扣库存');
        // 随机口径：不传 log/trees → 只台账，不写日志/树来源。
        const rw = mkWorld();
        const rWorker = { id: 'u:2', carry: 6, carryKind: 'wood', carryOriginId: 'tree-1' };
        economyCore.recordWorkerCargoLoss(rw, rWorker);
        eq(rw.economy.workerLosses, 1, '随机 workerLosses+1'); eq(rw.economy.lostWood, 6, '随机 lostWood+6');
        eq(rw.trees[0].lostWood, 0, '随机不写来源树 lostWood');
        eq((rw.log || []).length, 0, '随机不写日志');
        // 各资源 lost*；0 载量仍计 workerLosses 但不写 lost/日志。
        for (const [kind, key] of [['gold', 'lostGold'], ['stone', 'lostStone'], ['food', 'lostFood']]) {
            const ww = mkWorld();
            economyCore.recordWorkerCargoLoss(ww, { carry: 3, carryKind: kind });
            eq(ww.economy[key], 3, 'lost ' + kind);
        }
        const empty = mkWorld();
        economyCore.recordWorkerCargoLoss(empty, { carry: 0, carryKind: 'wood' }, { log: true, trees: empty.trees });
        eq(empty.economy.workerLosses, 1, '0 载量仍计 workerLosses');
        eq(empty.log.length, 0, '0 载量不写日志');
        eq(empty.economy.lostWood || 0, 0, '0 载量不写 lostWood');
        economyCore.recordWorkerCargoLoss({}, { carry: 1, carryKind: 'gold' });
    });
}

// =========================================================================
// B. workerAI.stepWorkerCargo：haul / unload / deposit
// =========================================================================
async function runWorkerAITests() {
    section('B. workerAI.stepWorkerCargo：载货→到点→卸货→入库一次；no-point；onHaulMoved/onDeposited；卸载计时/workProgress；outer');
    const setup = () => {
        const w = quietRandom(newRandomWorld(makeP()));
        const lane = findOpenLane(w, { x: w.hero.x, y: w.hero.y }, 220);
        assert(lane, '找不到随机开放通道（220px）');
        const worker = w.allies.find((u) => u.kind === 'worker');
        assert(worker, '随机真实世界应有工人');
        return { w, lane, worker };
    };
    const optsFor = (lane, extra = {}) => Object.assign({
        deliveryPoint: () => lane.end,
        arrive: 34, stop: 22,
    }, extra);

    await test('no-point：投递点返回 null → 返回 no-point、调 onNoDeliveryPoint、载货与库存不变', () => {
        const { w, lane, worker } = setup();
        worker.carry = 9; worker.carryKind = 'gold'; worker.carryOriginId = 'g1'; worker.carrySource = 'outer';
        const beforeX = worker.x, beforeY = worker.y;
        const goldBefore = w.resources.gold;
        let noPoint = 0;
        const result = workerAI.stepWorkerCargo(w, worker, 0.05, Object.assign(optsFor(lane), {
            deliveryPoint: () => null,
            onNoDeliveryPoint: () => { noPoint += 1; },
            markMovingOnHaul: true,
            onHaulMoved: () => { throw new Error('no-point 不应调 onHaulMoved'); },
            onDeposited: () => { throw new Error('no-point 不应调 onDeposited'); },
        }));
        eq(result, 'no-point', '返回 no-point');
        eq(noPoint, 1, 'onNoDeliveryPoint 调 1 次');
        eq(worker.carry, 9, '载货保持'); eq(worker.carryKind, 'gold', 'carryKind 保持');
        eq(worker.x, beforeX, '位置不变'); eq(worker.y, beforeY, '位置不变');
        eq(w.resources.gold, goldBefore, '库存不变');
    });
    await test('haul：未到点移动；assignDeliveryPoint/resetUnloadOnHaul/markMovingOnHaul/onHaulMoved；不扣库存', () => {
        const { w, lane, worker } = setup();
        worker.x = lane.start.x; worker.y = lane.start.y;
        worker.carry = 10; worker.carryKind = 'gold'; worker.carryOriginId = 'point-mine-1'; worker.carrySource = 'outer';
        worker.state = 'toSource'; worker.unloadRemaining = 0.6; worker.moving = false; worker.workProgress = 0; worker.deliveryPoint = null;
        const beforeX = worker.x, beforeY = worker.y;
        const goldBefore = w.resources.gold;
        const moved = [];
        const result = workerAI.stepWorkerCargo(w, worker, 0.05, optsFor(lane, {
            assignDeliveryPoint: true, resetUnloadOnHaul: true, markMovingOnHaul: true,
            onHaulMoved: (info) => { moved.push(info); },
            onDeposited: () => { throw new Error('haul 阶段不应入库'); },
        }));
        eq(result, 'haul', '未到点返回 haul');
        eq(worker.state, 'haul', 'state=haul'); eq(worker.workProgress, 1, 'haul 时 workProgress=1');
        eq(worker.unloadRemaining, 0, 'resetUnloadOnHaul 清 unloadRemaining');
        eq(worker.moving, true, 'markMovingOnHaul 设 moving=true');
        deepEq(worker.deliveryPoint, lane.end, 'assignDeliveryPoint 写回 worker.deliveryPoint');
        eq(moved.length, 1, 'onHaulMoved 调 1 次');
        eq(moved[0].beforeX, beforeX, 'onHaulMoved.beforeX'); eq(moved[0].beforeY, beforeY, 'onHaulMoved.beforeY');
        assert(moved[0].moved > 0.5, 'onHaulMoved.moved 应为正（实际 ' + moved[0].moved + '）');
        close(Math.hypot(worker.x - beforeX, worker.y - beforeY), moved[0].moved, 1e-9, 'moved 与实际位移一致');
        eq(w.resources.gold, goldBefore, 'haul 不入库');
    });
    await test('arrive 判定：到达（gap ≤ arrive）才进入 unload；gap > arrive 仍 haul（custom arrive）', () => {
        const { w, lane, worker } = setup();
        worker.x = lane.end.x + 30; worker.y = lane.end.y; // 距点 30
        worker.carry = 3; worker.carryKind = 'gold'; worker.carryOriginId = 'g'; worker.state = 'haul'; worker.unloadRemaining = 0;
        // arrive=20 → 30 > 20 仍 haul
        let r = workerAI.stepWorkerCargo(w, worker, 0.02, { deliveryPoint: () => lane.end, arrive: 20, stop: 10 });
        eq(r, 'haul', 'gap 30 > arrive 20 → haul');
        // arrive=34 → 30 ≤ 34 进入 unload（但 worker 已移动，重置回 30px）
        worker.x = lane.end.x + 30; worker.y = lane.end.y; worker.state = 'haul'; worker.unloadRemaining = 0;
        r = workerAI.stepWorkerCargo(w, worker, 0.02, { deliveryPoint: () => lane.end, arrive: 34, stop: 22 });
        eq(r, 'unload', 'gap 30 ≤ arrive 34 → unload');
        eq(worker.state, 'unload', 'state=unload');
        eq(worker.moving, false, '到达后 moving=false');
    });
    await test('unload → deposit：按 unloadSeconds 倒计时、workProgress 递增；到达 0 才入库一次；onDeposited 时机（库存已加、携带已清）', () => {
        const { w, lane, worker } = setup();
        const e = w.economy;
        const U = Number(e.config.unloadSeconds) || 0.75;
        e.deliveries.length = 0; e.serial = 0;
        e.deliveredGold = 0; e.goldTrips = 0; e.deliveredOuterGold = 0; e.outerTrips = 0;
        w.resources.gold = 0;
        worker.x = lane.end.x; worker.y = lane.end.y;
        worker.carry = 10; worker.carryKind = 'gold'; worker.carryOriginId = 'point-mine-1'; worker.carrySource = 'outer';
        worker.state = 'haul'; worker.unloadRemaining = 0; worker.workProgress = 0; worker.moving = true;
        const seen = [];
        const options = optsFor(lane, {
            markMovingOnHaul: true,
            outer: () => true,
            onDeposited: (info) => {
                seen.push({ info, stockAfter: w.resources.gold, carry: worker.carry, carryKind: worker.carryKind, carryOrigin: worker.carryOriginId, unloadRemaining: worker.unloadRemaining });
            },
        });
        const dt = U / 4;
        let r = workerAI.stepWorkerCargo(w, worker, dt, options);
        eq(r, 'unload', '第 1 步 unload'); eq(worker.state, 'unload', 'state=unload'); eq(worker.moving, false, '卸货时 moving=false');
        close(worker.unloadRemaining, U - dt, 1e-9, 'unloadRemaining=U-dt'); close(worker.workProgress, 0.25, 1e-9, 'workProgress 0.25');
        eq(seen.length, 0, '未到点不入库'); eq(w.resources.gold, 0, '未入库');
        r = workerAI.stepWorkerCargo(w, worker, dt, options);
        eq(r, 'unload', '第 2 步 unload'); close(worker.workProgress, 0.5, 1e-9, 'workProgress 0.5'); eq(seen.length, 0, '仍未入库');
        r = workerAI.stepWorkerCargo(w, worker, dt, options);
        eq(r, 'unload', '第 3 步 unload'); close(worker.workProgress, 0.75, 1e-9, 'workProgress 0.75'); eq(seen.length, 0, '仍未入库');
        eq(w.resources.gold, 0, '入库前库存仍 0');
        r = workerAI.stepWorkerCargo(w, worker, dt, options);
        eq(r, 'deposited', '第 4 步 deposited');
        eq(w.resources.gold, 10, '入库 10');
        eq(e.deliveredGold, 10, 'deliveredGold 10'); eq(e.goldTrips, 1, 'goldTrips 1');
        eq(e.deliveredOuterGold, 10, 'outer 金 deliveredOuterGold 10'); eq(e.outerTrips, 1, 'outerTrips 1');
        eq(e.deliveries.length, 1, 'deliveries 1 条'); eq(e.deliveries[0].amount, 10, 'delivery amount 10');
        eq(worker.carry, 0, 'onDeposited 后 carry 清空'); eq(worker.carryKind, '', 'carryKind 清空');
        eq(worker.carryOriginId, '', 'carryOriginId 清空'); eq(worker.carrySource, '', 'carrySource 清空'); eq(worker.unloadRemaining, 0, 'unloadRemaining 清空');
        eq(worker.workProgress, 1, '完工 workProgress=1');
        eq(seen.length, 1, 'onDeposited 调 1 次');
        eq(seen[0].info.kind, 'gold', 'onDeposited info.kind'); eq(seen[0].info.amount, 10, 'info.amount'); eq(seen[0].info.outer, true, 'info.outer');
        eq(seen[0].stockAfter, 10, 'onDeposited 回调时库存已加（10）');
        eq(seen[0].carry, 0, 'onDeposited 回调时 carry 已清'); eq(seen[0].carryKind, '', 'onDeposited 时 carryKind 已清');
        eq(seen[0].carryOrigin, '', 'onDeposited 时来源已清'); eq(seen[0].unloadRemaining, 0, 'onDeposited 时 unloadRemaining 已清');
        // 重复调用不二次入库。
        r = workerAI.stepWorkerCargo(w, worker, dt, options);
        eq(r, '', 'carry=0 后再调用返回空串');
        eq(w.resources.gold, 10, '不二次入库'); eq(e.goldTrips, 1, 'trips 不变'); eq(seen.length, 1, 'onDeposited 不再调用');
    });
    await test('outer=false：金入库但不计外矿金；默认 outer 为 false', () => {
        const { w, lane, worker } = setup();
        const e = w.economy;
        const U = Number(e.config.unloadSeconds) || 0.75;
        w.resources.gold = 0; e.deliveredGold = 0; e.goldTrips = 0; e.deliveredOuterGold = 0; e.outerTrips = 0;
        worker.x = lane.end.x; worker.y = lane.end.y;
        worker.carry = 5; worker.carryKind = 'gold'; worker.carryOriginId = 'point-mine-x'; worker.carrySource = 'outer'; worker.state = 'unload'; worker.unloadRemaining = 0.01;
        let deposited = null;
        const r = workerAI.stepWorkerCargo(w, worker, 0.05, optsFor(lane, { onDeposited: (info) => { deposited = info; } }));
        eq(r, 'deposited', 'deposited');
        eq(w.resources.gold, 5, '金入库');
        eq(e.deliveredGold, 5, 'deliveredGold 5'); eq(e.goldTrips, 1, 'goldTrips 1');
        eq(e.deliveredOuterGold || 0, 0, 'outer=false 不计 deliveredOuterGold'); eq(e.outerTrips || 0, 0, 'outer=false 不计 outerTrips');
        eq(deposited.outer, false, 'onDeposited info.outer=false');
    });
}

// =========================================================================
// C. 两模式真实经济/发展/训练基线（确定性场景，内嵌 3B 接入前快照）
// =========================================================================
// 说明：场景沿用 lead 的 3B probe（随机 seed 77777、stone=100、recruit shield、build tower；战役 level 2、同 p），
// 但两模式都清空 neutralCamps，消除中立营地随机补员/击杀奖励带来的不可重复性（实测未清空时同源码连续 3 次 hash 不同）。
// 下列快照是在共享内核接入前捕获并确认可重复；随机 t30 与 lead 的未固定种子 baseline 一致。
// 2026-12 V1.5 铁冠阵营专精（箭塔造价折扣等）后重录随机 120s 确定性快照；战役基线未变。
const RANDOM_3B_BASELINE = {
    t30: {
        resources: { gold: 246, wood: 21, stone: 85, food: 48 },
        economy: { delivered: { deliveredGold: 20, deliveredWood: 21, deliveredStone: 0, deliveredFood: 30 }, spent: { spentGold: 124, spentWood: 200, spentStone: 15, spentFood: 8 }, workerCap: 4, workers: 4, workerLosses: 0 },
        develop: { done: [], projects: [{ id: 'arms-1', remaining: 15 }], trainMul: 1, recruitCostMul: 1, unitSpeedMul: 1, unitAttackMul: 1, keepLevel: 1 },
        training: [], builds: [], units: { playerSquad: 8, workers: 4, allies: 7, enemies: 0 }, stats: { recruited: 1, built: 1, kills: 0 }, cap: 8, elapsed: 30,
    },
    t60: {
        resources: { gold: 376, wood: 87, stone: 60, food: 78 },
        economy: { delivered: { deliveredGold: 40, deliveredWood: 57, deliveredStone: 0, deliveredFood: 60 }, spent: { spentGold: 149, spentWood: 260, spentStone: 40, spentFood: 8 }, workerCap: 4, workers: 4, workerLosses: 0 },
        develop: { done: ['arms-1', 'defense-1'], projects: [], trainMul: 0.8, recruitCostMul: 1, unitSpeedMul: 1, unitAttackMul: 1, keepLevel: 1 },
        training: [], builds: [], units: { playerSquad: 8, workers: 4, allies: 3, enemies: 0 }, stats: { recruited: 1, built: 2, kills: 0 }, cap: 8, elapsed: 60,
    },
    t120: {
        resources: { gold: 405, wood: 15, stone: 40, food: 138 },
        economy: { delivered: { deliveredGold: 84, deliveredWood: 165, deliveredStone: 0, deliveredFood: 120 }, spent: { spentGold: 209, spentWood: 470, spentStone: 60, spentFood: 8 }, workerCap: 4, workers: 4, workerLosses: 0 },
        develop: { done: ['arms-1', 'defense-1', 'economy-1'], projects: [{ id: 'arms-wader', remaining: 13.65 }], trainMul: 0.8, recruitCostMul: 1, unitSpeedMul: 1, unitAttackMul: 1, keepLevel: 1 },
        training: [], builds: [], units: { playerSquad: 8, workers: 4, allies: 0, enemies: 0 }, stats: { recruited: 1, built: 2, kills: 0 }, cap: 8, elapsed: 120,
    },
};
const CAMPAIGN_3B_BASELINE = {
    t30: {
        resources: { gold: 39, wood: 107, stone: 28, food: 7 },
        economy: { delivered: { deliveredGold: 54, deliveredWood: 42, deliveredStone: 28, deliveredFood: 24 }, spent: { spentGold: 215, spentWood: 25, spentStone: 0, spentFood: 17 }, workers: 6, workerLosses: 0 },
        develop: { done: [], projects: [], slots: 1, keepLevel: 1, lanes: ['keep'] },
        training: [{ kind: 'archer', remaining: 5.52 }], localRecruit: [],
        units: { workers: 6, squad: 3, mercs: 0 }, stats: { trained: 1, built: 0 }, cap: 12, workerCap: 6, elapsed: 30,
    },
    t60: {
        resources: { gold: 38, wood: 148, stone: 56, food: 58 },
        economy: { delivered: { deliveredGold: 108, deliveredWood: 98, deliveredStone: 56, deliveredFood: 84 }, spent: { spentGold: 270, spentWood: 40, spentStone: 0, spentFood: 26 }, workers: 6, workerLosses: 0 },
        develop: { done: [], projects: [], slots: 1, keepLevel: 1, lanes: ['keep'] },
        training: [], localRecruit: [],
        units: { workers: 6, squad: 5, mercs: 0 }, stats: { trained: 3, built: 0 }, cap: 12, workerCap: 6, elapsed: 60,
    },
    t120: {
        resources: { gold: 54, wood: 30, stone: 105, food: 62 },
        economy: { delivered: { deliveredGold: 234, deliveredWood: 210, deliveredStone: 140, deliveredFood: 96 }, spent: { spentGold: 380, spentWood: 270, spentStone: 35, spentFood: 34 }, workers: 6, workerLosses: 0 },
        develop: { done: ['arms-1'], projects: [{ kind: 'keep', id: 'keep-2', remaining: 59.52 }], slots: 2, keepLevel: 1, lanes: ['keep'] },
        training: [], localRecruit: [],
        units: { workers: 6, squad: 6, mercs: 0 }, stats: { trained: 4, built: 1 }, cap: 12, workerCap: 6, elapsed: 120,
    },
};
// 与 lead probe 相同的 p（meta 原样 {}，不 normalize；确保与接入前快照同一世界）。
function probeP() {
    return { factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [], runs: 0, medals: 0, officerRole: 'guard', meta: {} };
}
function snapRandomWorld(w) {
    const e = w.economy || {};
    return {
        resources: roundMap(w.resources || {}, ['gold', 'wood', 'stone', 'food']),
        economy: {
            delivered: roundMap(e, ['deliveredGold', 'deliveredWood', 'deliveredStone', 'deliveredFood']),
            spent: roundMap(e, ['spentGold', 'spentWood', 'spentStone', 'spentFood']),
            workerCap: e.workerCap,
            workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length,
            workerLosses: e.workerLosses || 0,
        },
        develop: {
            done: (w.develop && w.develop.done || []).slice(),
            projects: (w.develop && w.develop.projects || []).map((x) => ({ id: x.id, remaining: round2(x.remaining) })),
            trainMul: w.develop && w.develop.trainMul, recruitCostMul: w.develop && w.develop.recruitCostMul,
            unitSpeedMul: w.develop && w.develop.unitSpeedMul, unitAttackMul: w.develop && w.develop.unitAttackMul,
            keepLevel: w.develop && w.develop.keepLevel,
        },
        training: (w.training || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        builds: (w.builds || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        units: {
            playerSquad: (w.allies || []).filter((u) => u.alive && u.team === 'player' && !u.merc && u.kind !== 'worker' && u.kind !== 'officer').length,
            workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length,
            allies: (w.allies || []).filter((u) => u.alive && u.team === 'ally').length,
            enemies: (w.enemies || []).filter((u) => u.alive).length,
        },
        stats: { recruited: w.stats.recruited || 0, built: w.stats.built || 0, kills: w.stats.kills || 0 },
        cap: w.cap,
        elapsed: round2(w.elapsed),
    };
}
function snapCampaignWorld(w) {
    const e = w.economy || {};
    return {
        resources: roundMap(w.resources || {}, ['gold', 'wood', 'stone', 'food']),
        economy: {
            delivered: roundMap(e, ['deliveredGold', 'deliveredWood', 'deliveredStone', 'deliveredFood']),
            spent: roundMap(e, ['spentGold', 'spentWood', 'spentStone', 'spentFood']),
            workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length,
            workerLosses: e.workerLosses || 0,
        },
        develop: {
            done: (w.develop && w.develop.done || []).slice(),
            projects: (w.develop && w.develop.projects || []).map((x) => ({ kind: x.kind, id: x.id, remaining: round2(x.remaining) })),
            slots: w.develop && w.develop.slots,
            keepLevel: w.develop && w.develop.keepLevel,
            lanes: (w.develop && w.develop.lanes || []).map((x) => x.id),
        },
        training: (w.training || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        localRecruit: (w.localRecruit || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        units: {
            workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length,
            squad: (w.allies || []).filter((u) => u.alive && !u.merc && u.kind !== 'worker').length,
            mercs: (w.allies || []).filter((u) => u.alive && u.merc).length,
        },
        stats: { trained: w.stats.trained || 0, built: w.stats.built || 0 },
        cap: w.cap,
        workerCap: w.workerCap,
        elapsed: round2(w.elapsed),
    };
}
function compareSnapshot(actual, expected, label) {
    const diffs = [];
    const walk = (a, e, path) => {
        if (typeof e === 'number') {
            if (typeof a !== 'number' || !Number.isFinite(a) || Math.abs(a - e) > 0.011) diffs.push(path + ': 期望 ≈' + e + ' 实际 ' + JSON.stringify(a));
            return;
        }
        if (Array.isArray(e)) {
            if (!Array.isArray(a) || a.length !== e.length) { diffs.push(path + ': 数组不符 期望 ' + JSON.stringify(e) + ' 实际 ' + JSON.stringify(a)); return; }
            e.forEach((value, index) => walk(a[index], value, path + '[' + index + ']'));
            return;
        }
        if (e && typeof e === 'object') {
            if (!a || typeof a !== 'object' || Array.isArray(a)) { diffs.push(path + ': 期望对象 实际 ' + JSON.stringify(a)); return; }
            for (const key of Object.keys(e)) walk(a[key], e[key], path + '.' + key);
            return;
        }
        if (a !== e) diffs.push(path + ': 期望 ' + JSON.stringify(e) + ' 实际 ' + JSON.stringify(a));
    };
    walk(actual, expected, label);
    assert(diffs.length === 0, label + ' 与 3B 接入前确定性基线不一致：\n      ' + diffs.slice(0, 24).join('\n      '));
}

function runRandomBaselineScenario(ratio = 0) {
    const w = randomBattle.createRandomBattleWorld(BATTLE_CONFIG, probeP(), { enemies: 4, allies: 2 }, generateRandomBattleMap(77777, { enemies: 4, allies: 2 }).map);
    // 3B 共享内核旧基线在 ratio=0（金库不拆分）下保持；ratio=0.2 的单列新基线见下。
    setVaultRatio(w, ratio);
    w.enemies.length = 0;
    if (w.waves) w.waves = { index: 0, nextAt: 99999, spawned: 0 };
    for (const faction of w.factions) if (faction.team !== 'player') faction.cap = 0;
    w.neutralCamps = [];
    w.resources.stone = 100;
    const recruitMsg = randomOrders.recruitRandom(w, 'shield');
    const towerMsg = randomOrders.buildRandomTower(w);
    assert(recruitMsg === '' && towerMsg === '', '基线场景初始化失败：recruit=' + recruitMsg + ' tower=' + towerMsg);
    const snapshots = {};
    for (let i = 1; i <= 2400; i++) {
        w.elapsed = (w.elapsed || 0) + 0.05;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        if (i === 600 || i === 1200 || i === 2400) snapshots['t' + Math.round(i * 0.05)] = snapRandomWorld(w);
    }
    return snapshots;
}
function runCampaignBaselineScenario(ratio = 0) {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, probeP(), 2, CAMP_MAP);
    setVaultRatio(w, ratio);
    w.enemies.length = 0;
    if (w.waves) w.waves = { index: 0, nextAt: 99999, spawned: 0, cleared: 0, startedAt: 0 };
    w.neutralCamps = [];
    const snapshots = {};
    for (let i = 1; i <= 2400; i++) {
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
        if (i === 600 || i === 1200 || i === 2400) snapshots['t' + Math.round(i * 0.05)] = snapCampaignWorld(w);
    }
    return snapshots;
}

async function runBaselineTests() {
    section('C. 两模式真实经济/发展/训练基线（确定场景；资源/台账/队列/单位数逐字段对照接入前快照）');
    await test('随机真实 120s（30/60/120s 快照）：资源/交付/花费/工人/workerCap/发展/训练/建造/单位/统计与 3B 前基线一致', () => {
        const actual = runRandomBaselineScenario();
        compareSnapshot(actual, RANDOM_3B_BASELINE, '随机基线');
        eq(actual.t30.resources.gold, 246, '随机 t30 gold 确定性可重复（铁冠专精后重录）');
    });
    await test('战役真实 120s（30/60/120s 快照）：资源/交付/花费/工人/发展/训练/分点招募/单位/统计与 3B 前基线一致', () => {
        const actual = runCampaignBaselineScenario();
        compareSnapshot(actual, CAMPAIGN_3B_BASELINE, '战役基线');
    });
    await test('C2 Phase4 ratio=20 新基线（不覆盖旧快照）：工人金 20% 入金库后随机/战役关键金/训练/花费/单位字段', () => {
        // 旧共享内核基线用 ratio=0 保留；默认 20% 下不重录全部 3B 快照，只锁定 Phase4 金库造成的关键字段变化。
        const random = runRandomBaselineScenario(0.2);
        eq(random.t30.resources.gold, 242, 'ratio20 random t30 gold=242（铁冠专精后，旧 236）');
        eq(random.t60.resources.gold, 368, 'ratio20 random t60 gold=368（旧 362）');
        eq(random.t120.resources.gold, 389, 'ratio20 random t120 gold=389（旧 383）');
        eq(random.t120.economy.delivered.deliveredGold, 84, 'ratio20 random deliveredGold 仍 gross 84（与旧基线相同，不因金库减少）');
        // 说明：campaign-core 的 3B probe 与 C 段确定性场景不同（其报 t30 47/t60 1/t120 32 等）；本脚本锁定 C 场景自身 ratio20 实际值。
        const camp = runCampaignBaselineScenario(0.2);
        eq(camp.t30.resources.gold, 29, 'ratio20 campaign t30 gold=29（旧 39）');
        eq(camp.t60.resources.gold, 17, 'ratio20 campaign t60 gold=17（旧 38）');
        eq(camp.t60.training.length, 0, 'ratio20 campaign t60 无新增训练');
        eq(camp.t60.units.squad, 5, 'ratio20 campaign t60 squad=5（旧 5，不变）');
        eq(camp.t60.stats.trained, 3, 'ratio20 campaign t60 trained=3（旧 3，不变）');
        eq(camp.t120.resources.gold, 8, 'ratio20 campaign t120 gold=8（旧 54）');
        eq(camp.t120.economy.delivered.deliveredFood, 96, 'ratio20 campaign t120 deliveredFood=96（与旧一致）');
        eq(camp.t120.economy.spent.spentGold, 380, 'ratio20 campaign t120 spentGold=380（与旧一致）');
        eq(camp.t120.economy.spent.spentWood, 270, 'ratio20 campaign t120 spentWood=270（与旧一致）');
        eq(camp.t120.economy.spent.spentFood, 34, 'ratio20 campaign t120 spentFood=34（与旧一致）');
        eq(camp.t120.units.squad, 5, 'ratio20 campaign t120 squad=5（旧 6）');
        eq(camp.t120.stats.trained, 3, 'ratio20 campaign t120 trained=3（旧 4）');
    });
}

// =========================================================================
// D. ordersCore：训练队列推进 + 守备合计
// =========================================================================
async function runOrdersCoreTests() {
    section('D. ordersCore：advanceTrainingQueue（head/all、slots、完工顺序）+ postGuardTotal；两模式真实训练队列');
    await test('advanceTrainingQueue：slots 只推进队首 N；head 仅头部完工出队（FIFO）；all 自尾向头出队；边界安全', () => {
        // slots=1：只推进队首；后面的订单不动。
        let q = [{ id: 'A', remaining: 0.05 }, { id: 'B', remaining: 1 }, { id: 'C', remaining: 0.05 }];
        let f = ordersCore.advanceTrainingQueue(q, 0.1, { slots: 1, drain: 'head' });
        deepEq(f.map((x) => x.id), ['A'], 'slots=1: 只完工队首 A');
        deepEq(q.map((x) => [x.id, round2(x.remaining)]), [['B', 1], ['C', 0.05]], 'slots=1: B/C 未被推进（C 仍 .05 未完工）');
        // head：非头部已到期也不出队；下一轮到头部才出队，顺序保持。
        q = [{ id: 'A', remaining: 0.2 }, { id: 'B', remaining: 0.05 }];
        f = ordersCore.advanceTrainingQueue(q, 0.1, { slots: 2, drain: 'head' });
        deepEq(f.map((x) => x.id), [], 'head: B 已到期但不在头部 → 不出队');
        deepEq(q.map((x) => x.id), ['A', 'B'], 'head: 队列保持 [A,B]');
        assert(q[1].remaining < 0, 'B 的 remaining 为负（已推进）');
        f = ordersCore.advanceTrainingQueue(q, 0.1, { slots: 2, drain: 'head' });
        deepEq(f.map((x) => x.id), ['A', 'B'], 'head: 下一轮先 A 后 B 依 FIFO 出队');
        eq(q.length, 0, 'head: 全部出队');
        // all：所有到期订单自尾向头移除并返回。
        q = [{ id: 'A', remaining: 0.5 }, { id: 'B', remaining: 0.1 }, { id: 'C', remaining: 0.05 }];
        f = ordersCore.advanceTrainingQueue(q, 0.1, { slots: 3, drain: 'all' });
        deepEq(f.map((x) => x.id), ['C', 'B'], 'all: 自尾向头返回 [C,B]');
        deepEq(q.map((x) => x.id), ['A'], 'all: 未完工 A 保留');
        close(q[0].remaining, 0.4, 1e-9, 'all: A 推进 0.1');
        // all + slots 限制：只推进前 N；未推进的到期项也不出队（C 原本 .05 也未推进）。
        q = [{ id: 'A', remaining: 0.05 }, { id: 'B', remaining: 0.05 }, { id: 'C', remaining: 0.05 }];
        f = ordersCore.advanceTrainingQueue(q, 0.1, { slots: 2, drain: 'all' });
        deepEq(f.map((x) => x.id), ['B', 'A'], 'all+slots=2: 仅前 2 个完工，返回顺序尾→头 [B,A]');
        deepEq(q.map((x) => [x.id, round2(x.remaining)]), [['C', 0.05]], 'all+slots=2: 第 3 个未被推进/保留');
        // all：仅中间到期。
        q = [{ id: 'A', remaining: 0.5 }, { id: 'B', remaining: 0.05 }, { id: 'C', remaining: 0.5 }];
        f = ordersCore.advanceTrainingQueue(q, 0.1, { slots: 3, drain: 'all' });
        deepEq(f.map((x) => x.id), ['B'], 'all: 仅 B 完工');
        deepEq(q.map((x) => x.id), ['A', 'C'], 'all: A/C 顺序保留');
        // 默认参数：slots=1、drain=head；空/非法输入安全。
        q = [{ id: 'A', remaining: 0.05 }, { id: 'B', remaining: 0.05 }];
        f = ordersCore.advanceTrainingQueue(q, 0.1);
        deepEq(f.map((x) => x.id), ['A'], '默认 slots=1、drain=head');
        deepEq(q.map((x) => x.id), ['B'], '默认只出队 A');
        deepEq(ordersCore.advanceTrainingQueue([], 0.1), [], '空队列返回 []');
        deepEq(ordersCore.advanceTrainingQueue(null, 0.1), [], 'null 队列安全');
        q = [{ id: 'A', remaining: 0.05 }];
        deepEq(ordersCore.advanceTrainingQueue(q, 0), [], 'dt=0 不推进');
        eq(q[0].remaining, 0.05, 'dt=0 不改 remaining');
    });
    await test('postGuardTotal：各分点 min(quota, limitOf) 求和；缺省/limitOf 缺省安全', () => {
        const limits = (w, kind) => ({ mine: 3, pass: 10, lumberCamp: 1 }[kind]);
        eq(ordersCore.postGuardTotal({ quotas: { guard: 4, mine: 7, pass: 2, lumberCamp: 5 } }, limits), 3 + 2 + 1, 'min(quota,limit) 求和=6');
        eq(ordersCore.postGuardTotal({ quotas: { mine: 2, pass: 2, lumberCamp: 2 } }, () => 99), 6, 'limit 足够时取 quota');
        eq(ordersCore.postGuardTotal({ quotas: {} }, limits), 0, '无分点额度=0');
        eq(ordersCore.postGuardTotal({}, limits), 0, '无 quotas 安全=0');
        eq(ordersCore.postGuardTotal({ quotas: { mine: 7, pass: 2, lumberCamp: 5 } }), 14, '不传 limitOf → 上限 Infinity，取 quota 之和');
        eq(ordersCore.postGuardTotal(null, limits), 0, 'null world 安全');
        const names = POINT_GUARD_RULES.posts.map((p) => p.kind).sort();
        deepEq(names, ['lumberCamp', 'mine', 'pass'], 'POINT_GUARD_RULES 分点集合（quota 键=post.kind）');
        // 真实随机世界：与 pointGuardLimit 组合（quota 键为 post.kind：mine/pass/lumberCamp）。
        const w = newRandomWorld(makeP());
        w.quotas = { guard: Math.min(4, w.cap), mine: 2, pass: 1, lumberCamp: 3 };
        const expect = ['mine', 'pass', 'lumberCamp'].reduce((sum, kind) => sum + Math.min(w.quotas[kind] || 0, campaign.pointGuardLimit(w, kind)), 0);
        eq(ordersCore.postGuardTotal(w, campaign.pointGuardLimit), expect, '真实随机世界 + pointGuardLimit 组合');
    });
    await test('真实随机 recruitRandom + stepBattleOrders：扣费/台账/订单入队；完工出队并生成单位（含 stats.recruited）', () => {
        const w = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        Object.assign(w.resources, { gold: 500, wood: 500, stone: 500, food: 500 });
        const before = Object.assign({}, w.resources);
        const spentBefore = { gold: w.economy.spentGold, wood: w.economy.spentWood, stone: w.economy.spentStone, food: w.economy.spentFood };
        const msg = randomOrders.recruitRandom(w, 'shield');
        eq(msg, '', 'recruitRandom 成功');
        eq(w.training.length, 1, '训练订单入队 1 个');
        const job = w.training[0];
        assert(job.cost && job.cost.gold > 0, '订单记录实付 cost');
        eq(w.resources.gold, before.gold - job.cost.gold, '金库存扣减=job.cost.gold');
        eq(w.resources.wood, before.wood - (job.cost.wood || 0), '木库存扣减=job.cost.wood');
        eq(w.resources.stone, before.stone - (job.cost.stone || 0), '石库存扣减=job.cost.stone');
        eq(w.resources.food, before.food - (job.cost.food || 0), '粮库存扣减=job.cost.food');
        eq(w.economy.spentGold - spentBefore.gold, job.cost.gold || 0, 'spentGold 台账同步');
        eq(w.economy.spentWood - spentBefore.wood, job.cost.wood || 0, 'spentWood 台账同步');
        eq(w.economy.spentStone - spentBefore.stone, job.cost.stone || 0, 'spentStone 台账同步');
        eq(w.economy.spentFood - spentBefore.food, job.cost.food || 0, 'spentFood 台账同步');
        const spawned = [];
        randomOrders.stepBattleOrders(w, 9999, {
            spawnUnit: (world, faction, kind) => { spawned.push(kind); return randomBattle.spawnBattleUnit(world, faction, kind); },
        });
        eq(w.training.length, 0, '完工后队列清空');
        deepEq(spawned, ['shield'], '生成 1 名 shield');
        eq(w.stats.recruited, 1, 'stats.recruited +1');
        eq(w.allies.filter((u) => u.alive && u.kind === 'shield').length, 1, '王城旁新增 1 名盾兵');
    });
    await test('真实随机 stepBattleOrders 同帧多完工：自尾向头结算（[shield, archer] → 先 archer 后 shield）', () => {
        const w = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        Object.assign(w.resources, { gold: 500, wood: 500, stone: 500, food: 500 });
        w.training = [
            { id: 't1', kind: 'shield', cost: {}, remaining: 0.05, total: 1 },
            { id: 't2', kind: 'archer', cost: {}, remaining: 0.05, total: 1 },
        ];
        w.stats.recruited = 0;
        const spawned = [];
        randomOrders.stepBattleOrders(w, 1, {
            spawnUnit: (world, faction, kind) => { spawned.push(kind); return randomBattle.spawnBattleUnit(world, faction, kind); },
        });
        deepEq(spawned, ['archer', 'shield'], '同帧多完工自尾向头结算（先 archer 后 shield）');
        eq(w.training.length, 0, '队列清空');
        eq(w.stats.recruited, 2, 'stats.recruited +2');
    });
    await test('真实随机 cancelRandomTraining：按 job.cost 全额退回、stats.refunded 只含实际退的资源键；订单移除、spent 不回落', () => {
        const w = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        Object.assign(w.resources, { gold: 500, wood: 500, stone: 500, food: 500 });
        const before = Object.assign({}, w.resources);
        eq(randomOrders.recruitRandom(w, 'shield'), '', '招募成功');
        const job = w.training[0];
        const cost = Object.assign({}, job.cost);
        const spentGold = w.economy.spentGold;
        eq(randomOrders.cancelRandomTraining(w), '', '退单成功');
        eq(w.training.length, 0, '订单移除');
        eq(w.resources.gold, before.gold, '金退回至招募前');
        eq(w.resources.wood, before.wood, '木退回至招募前');
        eq(w.resources.stone, before.stone, '石退回至招募前');
        eq(w.resources.food, before.food, '粮退回至招募前');
        eq(w.economy.spentGold, spentGold, 'spentGold 不因退单回落（只增台账）');
        const refunded = w.stats.refunded || {};
        const expectedRefund = {};
        for (const kind of ['gold', 'wood', 'stone', 'food']) if ((cost[kind] || 0) > 0) expectedRefund[kind] = cost[kind];
        deepEq(refunded, expectedRefund, 'stats.refunded 只含实际退的资源键（旧随机预置四键 0；数值合计相同）');
        deepEq(Object.keys(refunded).sort(), Object.keys(expectedRefund).sort(), 'stats.refunded 键集合=实际退款资源');
    });
    await test('真实战役训练队列（updateCampaign）：两条同帧完工按 FIFO 头部顺序生成；stats.trained +2；队列清空', () => {
        const w = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        Object.assign(w.resources, { gold: 0, wood: 0, stone: 0, food: 0 });
        w.training = [
            { kind: 'shield', role: 'guard', remaining: 0.05, total: 1 },
            { kind: 'archer', role: 'guard', remaining: 0.05, total: 1 },
        ];
        w.stats.trained = 0;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.2);
        eq(w.stats.trained, 2, '战役 stats.trained +2');
        eq(w.training.length, 0, '战役训练队列清空');
        const combatKinds = w.allies.filter((u) => u.kind === 'shield' || u.kind === 'archer').map((u) => u.kind);
        deepEq(combatKinds.slice(0, 2), ['shield', 'archer'], '战役 FIFO：先 shield 后 archer');
    });
}

// =========================================================================
// E. developCore：科技线排序 + 发展队列推进
// =========================================================================
async function runDevelopCoreTests() {
    section('E. developCore：orderTechLines（非均衡/均衡 remaining vs done）/ advanceDevelopProjects（queue/reverse）；真实随机 updateBattleDevelop');
    const ironFaction = reg.getFaction('iron-crown');
    const techWorld = () => ({ faction: { id: 'iron-crown', config: ironFaction.config } });
    await test('orderTechLines 非均衡：military/economy/defense 按纲领排序；未知纲领回退 military；未点名线补后；planLines 配置覆盖', () => {
        const w = techWorld();
        deepEq(developCore.orderTechLines(w, 'military').map((l) => l.id), ['arms', 'defense', 'economy'], 'military → arms/defense/economy');
        deepEq(developCore.orderTechLines(w, 'economy').map((l) => l.id), ['economy', 'arms', 'defense'], 'economy → economy/arms/defense');
        deepEq(developCore.orderTechLines(w, 'defense').map((l) => l.id), ['defense', 'arms', 'economy'], 'defense → defense/arms/economy');
        deepEq(developCore.orderTechLines(w, 'no-such-plan').map((l) => l.id), ['arms', 'defense', 'economy'], '未知纲领回退 military 兜底');
        // planLines 覆盖：只点名 economy、arms → 未点名的 defense 补在后面。
        const custom = { faction: { id: 'iron-crown', config: Object.assign({}, ironFaction.config, { tech: Object.assign({}, ironFaction.config.tech, { planLines: { military: ['economy', 'arms'] } }) }) } };
        deepEq(developCore.orderTechLines(custom, 'military').map((l) => l.id), ['economy', 'arms', 'defense'], 'planLines 覆盖 + 补齐未点名线');
        // 所有返回项都是本族科技线对象（带 nodes）。
        assert(developCore.orderTechLines(w, 'military').every((line) => Array.isArray(line.nodes)), '返回本族科技线对象');
    });
    await test('orderTechLines 均衡：remaining（战役，未计划最多优先）vs done（随机，已完成最少优先）在铁冠 arms 5 节点下显式不同', () => {
        const w = techWorld();
        const lines = reg.techLinesOf('iron-crown');
        const arms = lines.find((l) => l.id === 'arms');
        eq(arms.nodes.length, 5, '铁冠 arms 应有 5 个节点（锁定差异前提）');
        // 计划了 arms-1（arms 已计划 1、剩余 4；另两条剩余 3/3）。
        const planned = (id) => id === 'arms-1';
        const defenseLine = lines.find((l) => l.id === 'defense');
        eq(defenseLine.nodes.length, 5, 'V1.1 后城防 5 节点（含义勇所/工兵队）');
        deepEq(developCore.orderTechLines(w, 'balanced', { planned, balance: 'remaining' }).map((l) => l.id), ['defense', 'arms', 'economy'], '战役 remaining：仅计划 arms-1 时城防剩 5 最多 → 城防优先');
        deepEq(developCore.orderTechLines(w, 'balanced', { planned, balance: 'done' }).map((l) => l.id), ['defense', 'economy', 'arms'], '随机 done：arms 已完成 1 最多 → 排最后（defense/economy 平手按本族顺序）');
        // 无计划：remaining arms(5) 优先；done 全 0 平手 → 本族顺序。二者在无计划时同序，但含义不同。
        deepEq(developCore.orderTechLines(w, 'balanced', { planned: () => false, balance: 'remaining' }).map((l) => l.id), ['arms', 'defense', 'economy'], '无计划 remaining：军备/城防各 5 节点平手 → 本族线顺序');
        deepEq(developCore.orderTechLines(w, 'balanced', { planned: () => false, balance: 'done' }).map((l) => l.id), ['arms', 'defense', 'economy'], '无计划 done：全 0 平手 → 本族顺序');
        // 均衡 + 不传 plan（undefined）默认 remaining；非 balanced 时 balance 参数不影响固定纲领顺序。
        deepEq(developCore.orderTechLines(w, undefined, { planned, balance: 'done' }).map((l) => l.id), ['defense', 'economy', 'arms'], 'plan 缺省按 balanced + done');
        deepEq(developCore.orderTechLines(w, 'defense', { planned, balance: 'done' }).map((l) => l.id), ['defense', 'arms', 'economy'], '非 balanced 忽略 balance，按纲领固定顺序');
    });
    await test('advanceDevelopProjects：queue 按原队列顺序、reverse 自尾向头返回；仅移除完工项；计时下限 0；边界安全', () => {
        const mk = () => [{ id: 'A', remaining: 0.1 }, { id: 'B', remaining: 0.05 }, { id: 'C', remaining: 1 }];
        let p = mk();
        let finished = developCore.advanceDevelopProjects(p, 0.1, { order: 'queue' });
        deepEq(finished.map((x) => x.id), ['A', 'B'], 'queue：同时完工按原队列顺序 [A,B]');
        deepEq(p.map((x) => [x.id, round2(x.remaining)]), [['C', 0.9]], 'queue：仅剩未完工 C，remaining 递减 0.1');
        p = mk();
        finished = developCore.advanceDevelopProjects(p, 0.1, { order: 'reverse' });
        deepEq(finished.map((x) => x.id), ['B', 'A'], 'reverse：自尾向头移除并返回 [B,A]');
        deepEq(p.map((x) => [x.id, round2(x.remaining)]), [['C', 0.9]], 'reverse：未完工 C 保留');
        // 仅中间完工；顺序稳定。
        p = [{ id: 'A', remaining: 0.5 }, { id: 'B', remaining: 0.05 }, { id: 'C', remaining: 0.5 }];
        finished = developCore.advanceDevelopProjects(p, 0.1, { order: 'queue' });
        deepEq(finished.map((x) => x.id), ['B'], 'queue：仅 B 完工');
        deepEq(p.map((x) => [x.id, round2(x.remaining)]), [['A', 0.4], ['C', 0.4]], 'queue：A/C 顺序保持且各减 0.1');
        // 默认 order=queue；空/非法安全；dt<=0 不改。
        p = [{ id: 'A', remaining: 0.05 }];
        deepEq(developCore.advanceDevelopProjects(p, 0.1).map((x) => x.id), ['A'], '默认 order=queue');
        deepEq(developCore.advanceDevelopProjects([], 0.1), [], '空列表返回 []');
        deepEq(developCore.advanceDevelopProjects(null, 0.1), [], 'null 列表安全');
        p = [{ id: 'A', remaining: 0.05 }];
        deepEq(developCore.advanceDevelopProjects(p, 0), [], 'dt=0 不推进');
        eq(p[0].remaining, 0.05, 'dt=0 不改 remaining');
    });
    await test('真实随机 updateBattleDevelop：两个工程同帧完工按尾→头结算（done 顺序 [defense-1, arms-1]）且效果生效', () => {
        const w = quietRandom(newRandomWorld(makeP()));
        Object.assign(w.resources, { gold: 0, wood: 0, stone: 0, food: 0 });
        w.elapsed = 100;
        w.develop.done = [];
        w.develop.projects = [
            { id: 'arms-1', name: '军备Ⅰ', line: 'arms', lane: 'keep', cost: {}, remaining: 0.05, total: 1 },
            { id: 'defense-1', name: '城防Ⅰ', line: 'defense', lane: 'workshop', cost: {}, remaining: 0.05, total: 1 },
        ];
        const trainMulBefore = w.develop.trainMul;
        const freeTowerBefore = w.develop.freeTower || 0;
        randomDevelop.updateBattleDevelop(w, 0.1);
        deepEq(w.develop.done, ['defense-1', 'arms-1'], '随机完工按尾→头：先 defense-1 后 arms-1');
        close(w.develop.trainMul, trainMulBefore * 0.8, 1e-9, 'arms-1 效果：trainMul ×0.8');
        eq(w.develop.freeTower, freeTowerBefore + 1, 'defense-1 效果：freeTower +1');
        eq(w.develop.projects.length, 0, '资源为 0 时不补新工程（不借钱）');
    });
    await test('真实随机 cancelBattleDevelop：按开工 cost 全额退回、stats.refunded 累计、订单移除、spent 不回落', () => {
        const w = quietRandom(newRandomWorld(makeP()));
        Object.assign(w.resources, { gold: 100, wood: 100, stone: 100, food: 100 });
        w.elapsed = 100;
        w.stats.refunded = {};
        w.stats.cancelled = 0;
        w.develop.projects = [{ id: 'arms-1', name: '军备Ⅰ', line: 'arms', lane: 'keep', cost: { gold: 10, wood: 5 }, remaining: 5, total: 10 }];
        const before = Object.assign({}, w.resources);
        const spentGold = w.economy.spentGold;
        eq(randomDevelop.cancelBattleDevelop(w), '', '随机发展退单成功');
        eq(w.develop.projects.length, 0, '在建工程移除');
        eq(w.resources.gold, before.gold + 10, '金全额退回 +10');
        eq(w.resources.wood, before.wood + 5, '木全额退回 +5');
        deepEq(w.stats.refunded, { gold: 10, wood: 5 }, 'stats.refunded 累计实际退款');
        eq(w.stats.cancelled, 1, 'stats.cancelled +1');
        eq(w.economy.spentGold, spentGold, 'spentGold 不因退单回落');
        assert(/手动退单/.test(w.feedback || ''), 'feedback 退单说明，实际：' + w.feedback);
    });
}

// =========================================================================
// F. battleOutcome：评估 → 结算控制流（两模式定义不变）
// =========================================================================
async function runBattleOutcomeTests() {
    section('F. battleOutcome.resolveBattleOutcome：评估一次/只结算一次/已有 outcome 不重复；两模式静态+真实胜负路径');
    await test('resolveBattleOutcome：仅 victory/defeat 才 finish；evaluate 一次；已有 outcome 不再评估/结算；无 evaluate/finish 安全', () => {
        const world = { outcome: null };
        let evaluations = 0, finishes = 0;
        const result = battleOutcome.resolveBattleOutcome(world, {
            evaluate: () => { evaluations++; return 'victory'; },
            finish: (w, value) => { finishes++; w.outcome = value; },
        });
        eq(result, 'victory', '返回评估结果 victory');
        eq(evaluations, 1, 'evaluate 调 1 次');
        eq(finishes, 1, 'finish 调 1 次');
        eq(world.outcome, 'victory', 'finish 落 outcome');
        // 非 victory/defeat：不 finish、不落 outcome。
        for (const invalid of ['', null, undefined, 'draw', 'VICTORY', 0]) {
            let f = 0;
            const w = { outcome: null };
            const res = battleOutcome.resolveBattleOutcome(w, { evaluate: () => invalid, finish: () => { f++; w.outcome = 'x'; } });
            eq(res, '', '非法评估结果（' + String(invalid) + '）返回空串');
            eq(f, 0, '非法评估结果（' + String(invalid) + '）不调用 finish');
            eq(w.outcome, null, '非法评估结果（' + String(invalid) + '）不落 outcome');
        }
        // 已有 outcome：不评估、不结算、不改 outcome。
        let e2 = 0, f2 = 0;
        const done = { outcome: 'defeat' };
        const r2 = battleOutcome.resolveBattleOutcome(done, { evaluate: () => { e2++; return 'victory'; }, finish: () => { f2++; } });
        eq(r2, '', '已有 outcome 返回空串');
        eq(e2, 0, '已有 outcome 不调用 evaluate'); eq(f2, 0, '已有 outcome 不调用 finish'); eq(done.outcome, 'defeat', '已有 outcome 不变');
        // 无 finish：返回结果不抛；无 evaluate：空串；null world：空串。
        eq(battleOutcome.resolveBattleOutcome({ outcome: null }, { evaluate: () => 'defeat' }), 'defeat', '无 finish 仍返回评估结果');
        eq(battleOutcome.resolveBattleOutcome({ outcome: null }, {}), '', '无 evaluate 返回空串');
        eq(battleOutcome.resolveBattleOutcome(null, { evaluate: () => 'victory' }), '', 'null world 安全');
        // finish 抛错会冒泡（共享层不吞异常，方便定位）——仅确认不会静默吞掉。
        let threw = false;
        try { battleOutcome.resolveBattleOutcome({ outcome: null }, { evaluate: () => 'victory', finish: () => { throw new Error('finish-boom'); } }); } catch (error) { threw = /finish-boom/.test(String(error && error.message)); }
        eq(threw, true, 'finish 异常不被共享层吞掉');
    });
    await test('静态：战役 updateObjective 与随机 checkOutcome 都走 resolveBattleOutcome；目标/报告定义仍各自保留', () => {
        const campSrc = readSource('src/systems/campaign.js');
        const randomSrc = readSource('src/systems/randomBattle.js');
        assert(/resolveBattleOutcome\(world, \{/.test(campSrc), 'campaign.js 应调用 resolveBattleOutcome(world, {...})');
        assert(/updateCampaignObjective/.test(campSrc) && /campaignVictoryCause/.test(campSrc), '战役目标定义/胜利原因仍由本模式提供');
        assert(/resolveBattleOutcome\(world, \{/.test(randomSrc), 'randomBattle.js 应调用 resolveBattleOutcome(world, {...})');
        assert(/finish: finishBattle/.test(randomSrc), '随机 finish 仍是 finishBattle（报告字段不变）');
        assert(/evaluateRandomBattleOutcome/.test(randomSrc), '随机胜负评估走 randomBattleVictory.evaluateRandomBattleOutcome');
        assert(/randomBattleVictory\.js/.test(randomSrc), '随机胜负规则在 randomBattleVictory 模块');
        assert(/if \(world\.outcome\) return;/.test(randomSrc.slice(randomSrc.indexOf('function finishBattle('))), 'finishBattle 自身仍保留 outcome 防重入保护');
    });
    await test('随机真实 destroy-all：敌方建筑全毁 → victory（只结算一次、report/objective/feedback 正确）；再更新不重复结算', () => {
        const w = quietRandom(newRandomWorld(makeP()));
        const enemyBuildings = w.structures.filter((s) => s.team === 'enemy');
        assert(enemyBuildings.length > 0, '前置：应有敌方建筑');
        for (const s of enemyBuildings) { s.alive = false; s.hp = 0; }
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        eq(w.outcome, 'victory', '拆完敌方建筑 → victory');
        assert(w.report, 'report 生成');
        eq(w.report.result, 'victory', 'report.result=victory');
        eq(w.report.enemyLeft, 0, 'report.enemyLeft=0');
        eq(w.report.enemyTotal, enemyBuildings.length, 'report.enemyTotal=敌方建筑总数');
        eq(w.objective.done, true, 'objective.done=true');
        eq(w.objective.left, 0, 'objective.left=0');
        assert(/胜利/.test(w.feedback || ''), '胜利 feedback，实际：' + w.feedback);
        const report = w.report;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        eq(w.report, report, '已有 outcome 后再更新不重建 report（不重复结算）');
        eq(w.outcome, 'victory', 'outcome 保持');
    });
    await test('随机真实 keep 毁：王城被毁 → defeat（report/objective/feedback 正确）；再更新不重复结算', () => {
        const w = quietRandom(newRandomWorld(makeP()));
        const keep = w.structures.find((s) => s.team === 'player' && s.kind === 'keep');
        assert(keep, '前置：应有玩家王城');
        keep.alive = false; keep.hp = 0;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        eq(w.outcome, 'defeat', '王城被毁 → defeat');
        eq(w.report.result, 'defeat', 'report.result=defeat');
        eq(w.objective.done, false, 'objective.done=false');
        assert(/失败/.test(w.feedback || ''), '失败 feedback，实际：' + w.feedback);
        const report = w.report;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        eq(w.report, report, '已有 outcome 后再更新不重建 report');
        eq(w.outcome, 'defeat', 'outcome 保持');
    });
    await test('战役真实 capture 目标：矿点占满+驻军+已击退全部波次 → victory（resolveBattleOutcome 控制流）；再更新不重复结算', () => {
        const w = quietCampaign(newCampaignWorld(makeP()));
        const mine = w.structures.find((s) => s.kind === 'mine');
        assert(mine, '前置：应有矿点');
        eq(w.objective.type, 'capture', '关卡 2 目标为 capture');
        const totalWaves = w.level.waves.at.length;
        assert(totalWaves > 0, '关卡应有波次');
        w.enemies.length = 0;
        w.waves.index = totalWaves; w.waves.pending = false; w.waves.nextAt = Infinity;
        mine.team = 'player'; mine.capture = 1; mine.contested = false;
        w.hero.x = mine.x; w.hero.y = mine.y; w.hero.down = false; w.hero.health = w.hero.maxHealth;
        w.objective.heldSeconds = w.objective.seconds;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(w.outcome, 'victory', '占领矿点并守满+击退全部波次 → victory');
        assert(w.report && w.report.result === 'victory', '战役 report.result=victory');
        eq(w.objective.done, true, '战役 objective.done=true');
        assert(/矿点驻军守备达成/.test(w.feedback || ''), '战役胜利 feedback 走 campaignVictoryCause，实际：' + w.feedback);
        const report = w.report;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(w.report, report, '已有 outcome 后再更新不重建 report（不重复结算）');
        eq(w.outcome, 'victory', 'outcome 保持');
    });
}

// =========================================================================
// G. 静态去重/接入 + 不新增存档字段
// =========================================================================
async function runStaticAndSaveTests() {
    section('G. 静态去重/接入：共享 import/调用矩阵；无本地资源扣退/入库/训练队列/发展推进/PLAN_LINES 复制；不新增存档字段');
    await test('静态：共享模块 import/调用矩阵（campaign/workerEconomy/random economy/orders/develop/battleOutcome）', () => {
        const campSrc = readSource('src/systems/campaign.js');
        const workerSrc = readSource('src/systems/workerEconomy.js');
        const econSrc = readSource('src/systems/randomBattleEconomy.js');
        const ordersSrc = readSource('src/systems/randomBattleOrders.js');
        const developSrc = readSource('src/systems/randomBattleDevelop.js');
        const randomSrc = readSource('src/systems/randomBattle.js');
        // ── 战役 campaign.js ──
        assert(/from '\.\/economyCore\.js'/.test(campSrc) && /from '\.\/ordersCore\.js'/.test(campSrc) && /from '\.\/developCore\.js'/.test(campSrc) && /from '\.\/battleOutcome\.js'/.test(campSrc), 'campaign.js 应 import economyCore/ordersCore/developCore/battleOutcome');
        assert(/advanceTrainingQueue\(world\.training, dt, \{ slots, drain: 'head', eps: EPS \}\)/.test(campSrc), 'campaign updateTraining 走 advanceTrainingQueue（head、slots、eps:EPS）');
        assert(/advanceDevelopProjects\(projects, dt, \{ order: 'queue', eps: EPS \}\)/.test(campSrc), 'campaign updateDevelop 走 advanceDevelopProjects（queue、eps:EPS）');
        assert(/orderTechLines\(world, dev\.plan, \{ planned, balance: 'remaining' \}\)/.test(campSrc), 'campaign nextLineByPlan 走 orderTechLines（balance:remaining）');
        assert((campSrc.match(/postGuardTotal\(world, pointGuardLimit\)/g) || []).length >= 2, 'campaign setQuota/setPointQuota 走 ordersCore.postGuardTotal(world, pointGuardLimit)');
        assert(/resolveBattleOutcome\(world, \{/.test(campSrc), 'campaign updateObjective 走 resolveBattleOutcome');
        assert(/aiPayResources\(world,/.test(campSrc) && /from '\.\/reserveCore\.js'/.test(campSrc) && /refundResources\(world,/.test(campSrc), 'campaign 扣费走 reserveCore→economyCore，退费走 economyCore（Phase8 储备线）');
        assert(!/function (affordable|pay|resourceShortage|shortageText|costParts|refundCost|postGuardTotal)\(/.test(campSrc), 'campaign 不应再保留本地资源/守备 helper');
        assert(!/const PLAN_LINES/.test(campSrc) && !/const RESOURCE_KINDS\s*=/.test(campSrc) && !/const RESOURCE_NAMES\s*=/.test(campSrc), 'campaign 不应再复制 PLAN_LINES/RESOURCE_* 常量');
        assert(!/recordWorkerSpending/.test(campSrc), 'campaign 不再 import/调用 recordWorkerSpending（payResources 已记账）');
        // ── 战役 workerEconomy.js ──
        assert(/from '\.\/economyCore\.js'/.test(workerSrc) && /from '\.\/workerAI\.js'/.test(workerSrc), 'workerEconomy 应 import economyCore/workerAI');
        assert(/RESOURCE_KINDS as CARRY_KINDS/.test(workerSrc), 'workerEconomy 复用 economyCore.RESOURCE_KINDS（不再复制 CARRY_KINDS）');
        assert(/recordSpending\(world, cost\)/.test(workerSrc) && /recordWorkerCargoLoss\(world, unit, \{ log: true, trees: world && world\.trees \}\)/.test(workerSrc), 'recordWorkerSpending/Loss 为薄包装（战役保留 log+trees）');
        assert(/stepWorkerCargo\(world, unit, dt, \{/.test(workerSrc), 'workerEconomy 载货分支走 stepWorkerCargo');
        assert(/const ARRIVE = 36/.test(workerSrc) && /arrive: ARRIVE/.test(workerSrc) && /stop: 24/.test(workerSrc) && /assignDeliveryPoint: true/.test(workerSrc) && /resetUnloadOnHaul: true/.test(workerSrc) && /outer: \(\) => unit\.carrySource === 'outer'/.test(workerSrc), '战役 worker 选项保持：ARRIVE 36/stop 24/assignDeliveryPoint/resetUnloadOnHaul/outer=carrySource');
        assert(!/function deposit\(/.test(workerSrc), 'workerEconomy 本地 deposit 已删（入库只走 deliverCargo）');
        assert(!/world\.resources\[kind\]\s*=/.test(workerSrc), 'workerEconomy 不直写资源入库');
        // ── 随机 randomBattleEconomy.js ──
        assert(/from '\.\/economyCore\.js'/.test(econSrc) && /from '\.\/workerAI\.js'/.test(econSrc), 'randomBattleEconomy 应 import economyCore/workerAI');
        assert(/recordSpending\(world, cost\)/.test(econSrc) && /recordWorkerCargoLoss\(world, worker\)/.test(econSrc), '随机记账/损耗为薄包装（无 log/trees）');
        assert(/export function recordBattleSpending/.test(econSrc) && /export function recordBattleWorkerLoss/.test(econSrc), 'recordBattleSpending/recordBattleWorkerLoss 兼容导出保留');
        assert(/stepWorkerCargo\(world, worker, dt, \{/.test(econSrc), '随机 stepWorker 载货分支走 stepWorkerCargo');
        assert(/const ARRIVE = 34/.test(econSrc) && /arrive: ARRIVE/.test(econSrc) && /stop: 22/.test(econSrc) && /markMovingOnHaul: true/.test(econSrc) && /outer: w => String\(w\.carryOriginId \|\| ''\)\.indexOf\('point-'\) === 0/.test(econSrc) && /onDeposited:/.test(econSrc), '随机 worker 选项保持：ARRIVE 34/stop 22/markMovingOnHaul/outer=point- 前缀/onDeposited 复位');
        assert(!/function deposit\(/.test(econSrc) && !/CARRY_KINDS/.test(econSrc), 'randomBattleEconomy 本地 deposit/CARRY_KINDS 已删');
        assert(!/world\.resources\[kind\]\s*=/.test(econSrc), 'randomBattleEconomy 不直写资源入库');
        // ── 随机 randomBattleOrders.js ──
        assert(/from '\.\/vaultCore\.js'/.test(ordersSrc) && /from '\.\/ordersCore\.js'/.test(ordersSrc), 'randomBattleOrders 应 import vaultCore/ordersCore（Phase4 玩家支付/退款）');
        assert(/payPlayerResources\(world, cost\)/.test(ordersSrc) && /refundPlayerResources\(world, back, job\.paidVault, \{ recordRefund: true \}\)/.test(ordersSrc), '随机招募/退单走 vaultCore 玩家 helper（退单 recordRefund:true、原路）');
        assert(!/function (affordable|pay|refund|postGuardTotal)\(/.test(ordersSrc) && !/const stockOf/.test(ordersSrc), 'randomBattleOrders 本地 affordable/pay/refund/postGuardTotal/stockOf 已删');
        assert(/advanceTrainingQueue\(world\.training, dt, \{ slots: world\.training\.length, drain: 'all' \}\)/.test(ordersSrc), '随机 stepBattleOrders 训练段走 advanceTrainingQueue（all）');
        assert(/postGuardTotal\(world, pointGuardLimit\)/.test(ordersSrc), '随机 postGuardTotal 走共享（传 pointGuardLimit）');
        assert(/export function costText/.test(ordersSrc), '随机 costText 文案仍保留本地格式');
        assert(/world\.builds\.splice/.test(ordersSrc), '随机施工队列（builds）仍本地推进（3B 只共享训练队列）');
        // ── 随机 randomBattleDevelop.js ──
        assert(/from '\.\/economyCore\.js'/.test(developSrc) && /from '\.\/developCore\.js'/.test(developSrc), 'randomBattleDevelop 应 import economyCore/developCore');
        assert(/orderTechLines\(world, plan, \{ planned: id => dev\.done\.indexOf\(id\) !== -1, balance: 'done' \}\)/.test(developSrc), '随机 nextCandidate 走 orderTechLines（planned=done、balance:done）');
        assert(/advanceDevelopProjects\(dev\.projects, dt, \{ order: 'reverse' \}\)/.test(developSrc), '随机 updateBattleDevelop 走 advanceDevelopProjects（reverse）');
        assert(/aiPayResources\(world, cost\)/.test(developSrc) && /from '\.\/reserveCore\.js'/.test(developSrc) && /refundResources\(world, cost, \{ recordRefund: true \}\)/.test(developSrc), '随机发展扣费走 reserveCore→economyCore，退单走 economyCore（recordRefund:true）');
        assert(!/PLAN_LINES|planLinesFor/.test(developSrc), 'randomBattleDevelop 不再复制 PLAN_LINES/planLinesFor');
        assert(!/function (affordable|pay|refund)\(/.test(developSrc) && !/const RESOURCE_KINDS/.test(developSrc), 'randomBattleDevelop 不再本地资源 helper/常量');
        assert(/EFFECTS/.test(developSrc) && /rushBattleDevelop/.test(developSrc) && /setBattlePlan/.test(developSrc), '随机发展效果表/插队/纲领适配保留');
        // ── 随机 randomBattle.js ──
        assert(/from '\.\/battleOutcome\.js'/.test(randomSrc) && /resolveBattleOutcome\(world, \{/.test(randomSrc) && /finish: finishBattle/.test(randomSrc), 'randomBattle checkOutcome 走 resolveBattleOutcome + finishBattle');
        // ── 两模式共享同一套 ──
        assert(/from '\.\/economyCore\.js'/.test(workerSrc) && /from '\.\/economyCore\.js'/.test(econSrc), '两模式经济都 import economyCore');
        assert(/from '\.\/ordersCore\.js'/.test(ordersSrc) && /from '\.\/ordersCore\.js'/.test(campSrc), '两模式订单都 import ordersCore');
        assert(/from '\.\/developCore\.js'/.test(developSrc) && /from '\.\/developCore\.js'/.test(campSrc), '两模式发展都 import developCore');
    });
    await test('不新增存档字段：3B 场景运行不改 progress.meta；normalizeMeta 键集合无 3B 运行时字段；新世界/更新不写 meta', () => {
        const meta = exp.normalizeMeta({ inventory: [{ id: 'item:1', definition: 'iron-sword', grade: 0 }], nextItemId: 2, materials: 9 }, WL);
        const keys = Object.keys(meta).sort();
        for (const forbidden of ['economy', 'develop', 'developQueue', 'training', 'builds', 'workerCap', 'deliveredGold', 'spentGold', 'localRecruit', 'orders']) {
            assert(!keys.includes(forbidden), 'meta 不应新增 3B 运行时字段：' + forbidden);
        }
        const p = makeP({ meta });
        const before = JSON.stringify(p.meta);
        const w = quietCampaign(newCampaignWorld(p));
        for (let i = 0; i < 20; i++) campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
        eq(JSON.stringify(p.meta), before, '战役 1s 运行不改 progress.meta（不写 3B 运行时字段）');
        // 随机：同样的 progress 对象跑 1s 也不改 meta。
        const p2 = makeP({ meta });
        const before2 = JSON.stringify(p2.meta);
        const rw = quietRandom(newRandomWorld(p2, 54321));
        for (let i = 0; i < 20; i++) { rw.elapsed += 0.05; randomBattle.updateRandomBattle(rw, BATTLE_CONFIG, 0.05); }
        eq(JSON.stringify(p2.meta), before2, '随机 1s 运行不改 progress.meta');
        // normalizeMeta 往返键集合不变。
        deepEq(Object.keys(exp.normalizeMeta(JSON.parse(before), WL)).sort(), keys, 'normalizeMeta 往返后 meta 键集合不变');
    });
}

// =========================================================================
// H. 双模式冒烟
// =========================================================================
async function runSmokeTests() {
    section('H. 双模式冒烟：真实随机 60s（经济/训练/发展）与真实战役 75s（经济/训练/发展；开局 61s 后才进入建设期）无异常/无 NaN；库存台账有限唯一');
    await test('随机真实 60s（确定性场景：seed 77777、neutralCamps=[]、stone=100、招募+箭塔；经济/训练/发展）：无异常、无 NaN、库存/台账有限非负、officer 不混入 allies', () => {
        // 确定性：与 C 段随机场景同一初始化（清敌人/波次/非玩家营寨产能/neutralCamps），60s 内训练/发展/入库都真实发生。
        const w = newRandomWorld(makeP());
        setVaultRatio(w, 0); // 旧确定性冒烟保持 ratio=0；默认 20% 由 C2 / 新 Phase4 脚本覆盖
        w.enemies.length = 0;
        if (w.waves) w.waves = { index: 0, nextAt: 99999, spawned: 0 };
        for (const faction of w.factions) if (faction.team !== 'player') faction.cap = 0;
        w.neutralCamps = [];
        w.resources.stone = 100;
        eq(randomOrders.recruitRandom(w, 'shield'), '', '冒烟初始化：招募订单成功');
        eq(randomOrders.buildRandomTower(w), '', '冒烟初始化：箭塔订单成功');
        const dt = 0.05;
        const frames = 1200;
        let sawTraining = w.training.length > 0 || (w.stats.recruited || 0) > 0;
        let sawDevelop = false;
        let sawDelivery = false;
        let outcome = '';
        for (let i = 0; i < frames; i++) {
            w.elapsed = (w.elapsed || 0) + dt;
            randomBattle.updateRandomBattle(w, BATTLE_CONFIG, dt);
            if (i % 60 === 0) {
                assert(w.officer === w.roster.officer, '冒烟帧 ' + i + '：officer 别名同对象');
                assert(w.allies.indexOf(w.officer) === -1, '冒烟帧 ' + i + '：officer 不在 allies');
                assertFiniteWorld(w, '随机冒烟@' + i);
            }
            if ((w.training || []).length || (w.stats.recruited || 0) > 0) sawTraining = true;
            if (((w.develop && w.develop.done) || []).length || ((w.develop && w.develop.projects) || []).length) sawDevelop = true;
            if ((w.economy.deliveredGold + w.economy.deliveredWood + w.economy.deliveredStone + w.economy.deliveredFood) > 0) sawDelivery = true;
            if (w.outcome) { outcome = w.outcome; break; }
        }
        if (!outcome) {
            assert(sawTraining, '60s 内应发生训练（订单/招募）');
            assert(sawDevelop, '60s 内应发生发展（工程或完成项）');
            assert(sawDelivery, '60s 内应发生工人入库');
        }
        assertFiniteWorld(w, '随机冒烟结束');
        eq(w.supply, w.resources, '随机 supply/resources 仍是同一库存对象');
        assert(w.allies.indexOf(w.officer) === -1, '冒烟结束 officer 仍不在 allies');
    });
    await test('战役真实 75s（确定性场景：真实 borderlands 地图/建筑/工人，清敌人与 neutralCamps，资源 500；训练/发展/经济）：无异常、无 NaN、库存/台账有限非负、officer 不混入 allies', () => {
        // 设计 5.1-H 写“真实战役 60s（含训练/发展/经济）”；但关卡 DEVELOP_RULES.startSeconds=61s，实测 60s 内不会有任何工程。
        // 为真正覆盖发展路径：清敌人/neutralCamps 消除随机战斗噪声 + 显式给足资源（500），跑 75s 覆盖 61s 后的建设期。
        // 固定种子探针（lead/campaign-core）另有 30/60/120s 全字段对照；本测试只做不变量/路径冒烟。
        const w = quietCampaign(newCampaignWorld(makeP()));
        setVaultRatio(w, 0); // 旧确定性冒烟保持 ratio=0；默认 20% 由 C2 / 新 Phase4 脚本覆盖
        Object.assign(w.resources, { gold: 500, wood: 500, stone: 500, food: 500 });
        const dt = 0.05;
        const frames = 1500;
        let sawTraining = w.training.length > 0 || (w.stats.trained || 0) > 0;
        let sawDevelop = false;
        let sawDelivery = false;
        let outcome = '';
        for (let i = 0; i < frames; i++) {
            campaign.updateCampaign(w, BATTLE_CONFIG, dt);
            if (i % 60 === 0) {
                assert(w.officer === w.roster.officer, '冒烟帧 ' + i + '：officer 别名同对象');
                assert(w.allies.indexOf(w.officer) === -1, '冒烟帧 ' + i + '：officer 不在 allies');
                assertFiniteWorld(w, '战役冒烟@' + i);
            }
            if ((w.training || []).length || (w.stats.trained || 0) > 0) sawTraining = true;
            if (((w.develop && w.develop.done) || []).length || ((w.develop && w.develop.projects) || []).length) sawDevelop = true;
            if ((w.economy.deliveredGold + w.economy.deliveredWood + w.economy.deliveredStone + w.economy.deliveredFood) > 0) sawDelivery = true;
            if (w.outcome) { outcome = w.outcome; break; }
        }
        if (!outcome) {
            assert(sawTraining, '60s 内应发生训练');
            assert(sawDevelop, '60s 内应发生发展（工程或完成项）');
            assert(sawDelivery, '60s 内应发生工人入库');
        }
        assertFiniteWorld(w, '战役冒烟结束');
        assert(w.allies.indexOf(w.officer) === -1, '冒烟结束 officer 仍不在 allies');
    });
}

// 入口
await runEconomyCoreTests();
await runWorkerAITests();
await runBaselineTests();
await runOrdersCoreTests();
await runDevelopCoreTests();
await runBattleOutcomeTests();
await runStaticAndSaveTests();
await runSmokeTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
