/**
 * Phase 3C 共享战斗阶段主循环/治疗/占点/遗迹验证脚本（docs/design/22-phase3c-battle-loop-capture.md）。
 *
 * 运行：node tests/self-test-battle-loop-3c.mjs
 * 退出码：0 全部契约通过；1 任一失败。
 *
 * 覆盖（设计 22 §5.1 A-H）：
 *   A. runBattleLoop：战役 30Hz tick / ceil / 上限 120 / elapsed 先加 / outcome 中断；随机 0.05s 子步 / 0.5s 上限 /
 *      不增 elapsed / outcome 中断；回调次数与步长；非法入参。
 *   B. stepAllyUnits / stepEnemyUnits：跳过死亡、include 过滤、顺序、after 压缩；两模式调用共享；随机薄包装
 *      （stepAllyUnits/stepEnemyUnits 无独立遍历体，逐单位逻辑在 stepRandomAllyUnit/stepRandomEnemyUnit）；
 *      战役 updateCampaign 无本地 ally/enemy 循环、末尾 compact 保留。
 *   C. healing.healNearby：友方/敌方最低血比例、0.999 阈值、healReduce/上限、范围、healTimer/无目标 0.4s、
 *      hero/officer/worker/merc/AI ally、officer 权威别名（假 officer 忽略）、stats.heals/enemyHeals、
 *      onEffect/fireShot；两模式真实 update 治疗一次（薄包装）。
 *   D. captureCore.stepPointCapture：中立→成长→占领；己方衰减/失守/lossTeam/ownedDecay/neutralDecay/enemyInclusive/
 *      maxCount/track/hooks；与 3A capturePresence（英雄独立、officer/工人不计）一致。
 *   E. 两模式真实占点：战役矿点/林场/关隘/市场/佣兵营 + 随机 mine/lumber/pass；固定位置/兵力，逐 tick 对照旧数值公式、
 *      失守队伍、garrison/contested、提示、heldSeconds、波次启动；officer/工人不计；随机点位文案。
 *   F. ruinsCore.stepRuinsProgress：战役瞬发/随机 6s、无人不衰减、一次性、soldiers 刷新、奖励/台账/统计/onExplored；
 *      两模式真实 update 遗迹路径。
 *   G. 3C 固定种子真实对局基线：固定 Math.random + heroCombat + 真实 update 120s。基线 clean hash 以当前代码现状
 *      内嵌（PRE_3C_BASELINE / PHASE4_RATIO20_3C_BASELINE），不读临时快照文件。
 *      按 lead 裁决 A：逐字段一致；仅 random 的 stats.heals 拆为 heals(友方)+enemyHeals(敌方)，总量守恒；
 *      其余字段（含 campaign.stats.heals 与全部世界/点位/遗迹/单位/目标/资源）必须一致。3B 固定种子 hash 由 task-15 另验。
 *      ratio=0 与 ratio=20 两组金库比例各录一条 clean hash；断言 random heals=0/enemyHeals 总量守恒、campaign heals=0。
 *   H. 双模式冒烟（真实敌人/波次/英雄，短时）无异常/无 NaN/officer 不在 allies；静态接入矩阵 + 既有测试更新说明。
 *
 * Phase4 当前：27 项通过（3C 26 项 + ratio20 新基线 1 项）。
 *
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。测试不依赖 %TEMP% 或 scripts/_tmp_3c_probe.mjs。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'battle-loop-3c-test';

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
        if (process.env.BATTLE_3C_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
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
const battleRules = await import('../src/systems/battleRules.js');
const battleLoop = await import('../src/systems/battleLoop.js');
const healing = await import('../src/systems/healing.js');
const captureCore = await import('../src/systems/captureCore.js');
const ruinsCore = await import('../src/systems/ruinsCore.js');
const { setVaultRatio } = await import('../src/systems/vaultCore.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { RANDOM_BATTLE } = await import('../src/config/randomBattle.js');
const { RUINS_RULES, LUMBER_RULES, PASS_RULES, MARKET_RULES, MERCENARY_RULES } = await import('../src/config/campaign.js');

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
// 3C 固定种子探针使用原样 p（meta 原样 {}，与 pre 快照同一世界）。
function probeP() {
    return { factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [], runs: 0, medals: 0, officerRole: 'guard', meta: {} };
}
function newRandomWorld(p, seed = 77777, options = { enemies: 4, allies: 2 }) {
    const generated = generateRandomBattleMap(seed, options);
    assert(generated && generated.map, '随机地图生成失败');
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generated.map);
}
function newCampaignWorld(p) {
    return campaign.createCampaignWorld(BATTLE_CONFIG, p, 2, CAMP_MAP);
}
// 冻结随机世界（清敌人/中立营地/波次/生产/订单），供点位与遗迹定向夹具使用。
function quietRandom(world, { clearAllies = false, clearEnemies = true, clearOrders = true } = {}) {
    if (clearEnemies) world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: 99999, spawned: 0 };
    world.neutralCamps = [];
    for (const faction of world.factions || []) if (faction.team !== 'player') faction.cap = 0;
    for (const faction of world.factions || []) faction.timer = 99999;
    if (clearOrders) {
        if (world.training) world.training.length = 0;
        if (world.builds) world.builds.length = 0;
    }
    if (clearAllies) world.allies.length = 0;
    return world;
}
// 冻结战役世界（清敌人/中立营地/波次/订单），供点位与遗迹定向夹具使用。
function quietCampaign(world, { clearAllies = false, clearEnemies = true, clearOrders = true } = {}) {
    if (clearEnemies) world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: null };
    world.neutralCamps = [];
    if (clearOrders) {
        if (world.training) world.training.length = 0;
        if (world.localRecruit) world.localRecruit.length = 0;
        if (world.builds) world.builds.length = 0;
    }
    if (clearAllies) world.allies.length = 0;
    return world;
}
// 取出并清空现有 allies（返回原单位对象池：真实单位，避免造不完整夹具）。
function takeAllies(world) {
    const all = (world.allies || []).slice();
    world.allies.length = 0;
    return { all, combat: all.filter((u) => u.kind !== 'worker'), workers: all.filter((u) => u.kind === 'worker') };
}
function placeHero(world, x, y) {
    world.hero.x = x; world.hero.y = y; world.hero.down = false; world.hero.health = world.hero.maxHealth;
}
function placeOfficer(world, x, y) {
    const o = world.officer;
    if (!o) return null;
    o.x = x; o.y = y; o.alive = true; o.down = false; o.hp = o.maxHp;
    return o;
}
function placeUnit(unit, x, y) {
    unit.x = x; unit.y = y; unit.alive = true;
    if ('down' in unit) unit.down = false;
    if (Number.isFinite(unit.hp) || Number.isFinite(unit.maxHp)) unit.hp = unit.maxHp;
    if (unit.health != null) unit.health = unit.maxHealth;
    return unit;
}
function takeEnemy(world) {
    const list = world.enemies || [];
    return list.find((e) => e && e.alive) || list[0] || null;
}
function placeEnemy(world, enemy, x, y) {
    assert(enemy, '前置：应有可复用的真实敌方单位');
    enemy.alive = true; enemy.x = x; enemy.y = y;
    enemy.stunRemaining = 999; // 冻结移动/攻击；仅作为占点在场计数/失守来源。
    if (enemy.maxHp != null) enemy.hp = enemy.maxHp;
    if (enemy.maxHealth != null) enemy.health = enemy.maxHealth;
    if (!world.enemies.includes(enemy)) world.enemies.push(enemy);
    return enemy;
}
function findPoint(world, kind) {
    return (world.structures || []).find((s) => s.kind === kind && s.alive) || null;
}
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const roundMap = (obj, keys) => Object.fromEntries(keys.map((k) => [k, round2(obj && obj[k])]));
const sum = (arr) => arr.reduce((a, b) => a + (Number(b) || 0), 0);

// 冒烟/基线用：检查数值有限与非负（资源/血量/机制/台账）。
function assertFiniteWorld(world, label) {
    const bad = [];
    const add = (path, value) => { if (typeof value === 'number' && !Number.isFinite(value)) bad.push(path + '=' + value); };
    add(label + '.elapsed', world.elapsed);
    for (const [kind, value] of Object.entries(world.resources || {})) {
        add(label + '.resources.' + kind, value);
        assert(Number.isFinite(value) && value >= -1e-6, label + '：资源 ' + kind + ' 必须有限且非负，实际 ' + value);
    }
    const e = world.economy || {};
    for (const key of ['deliveredGold', 'deliveredWood', 'deliveredStone', 'deliveredFood', 'spentGold', 'spentWood', 'spentStone', 'spentFood', 'workerLosses', 'workerCap']) add(label + '.economy.' + key, e[key]);
    for (const point of world.structures || []) {
        if (['mine', 'lumberCamp', 'pass', 'market', 'mercenaryCamp', 'spring'].includes(point.kind)) {
            add(label + '.point.' + point.id + '.capture', point.capture);
            assert(!Number.isFinite(point.capture) || (point.capture >= -1e-9 && point.capture <= 1 + 1e-9), label + '：' + point.id + ' capture 越界 ' + point.capture);
        }
        add(label + '.structure.' + point.id + '.hp', point.hp);
    }
    if (world.ruins) { add(label + '.ruins.progress', world.ruins.progress); add(label + '.ruins.soldiers', world.ruins.soldiers); }
    const o = world.officer;
    if (o) { for (const key of ['hp', 'maxHp', 'x', 'y']) add(label + '.officer.' + key, o[key]); }
    const hero = world.hero || {};
    for (const key of ['health', 'maxHealth', 'x', 'y']) add(label + '.hero.' + key, hero[key]);
    for (const unit of world.allies || []) { add(label + '.ally.' + unit.id + '.hp', unit.hp); add(label + '.ally.' + unit.id + '.x', unit.x); add(label + '.ally.' + unit.id + '.y', unit.y); }
    for (const unit of world.enemies || []) { add(label + '.enemy.' + unit.id + '.health', unit.health); add(label + '.enemy.' + unit.id + '.x', unit.x); add(label + '.enemy.' + unit.id + '.y', unit.y); }
    for (const job of world.training || []) add(label + '.training.remaining', job.remaining);
    for (const job of world.localRecruit || []) add(label + '.localRecruit.remaining', job.remaining);
    for (const job of world.builds || []) add(label + '.builds.remaining', job.remaining);
    for (const project of (world.develop && world.develop.projects) || []) add(label + '.develop.remaining', project.remaining);
    for (const [key, value] of Object.entries(world.stats || {})) if (typeof value === 'number') add(label + '.stats.' + key, value);
    if (world.objective) {
        for (const key of ['heldSeconds', 'progress', 'done']) if (key !== 'done') add(label + '.objective.' + key, world.objective[key]);
    }
    assert(bad.length === 0, label + '：出现非有限数字 → ' + bad.slice(0, 12).join(', '));
    assert(o === undefined || o === null || (o.hp >= -1e-6 && o.hp <= o.maxHp + 1e-6), label + '：officer 生命越界');
    assert(hero.health === undefined || (hero.health >= -1e-6 && hero.health <= hero.maxHealth + 1e-6), label + '：英雄生命越界');
    assert(!(world.allies || []).some((unit) => unit === o), label + '：officer 不应在 allies');
}

// =========================================================================
// A. battleLoop.runBattleLoop
// =========================================================================
async function runBattleLoopTests() {
    section('A. battleLoop.runBattleLoop：战役 30Hz tick/上限/elapsed/outcome；随机 0.05s 子步/0.5s 上限/不增 elapsed/outcome');
    await test('战役口径：ceil(dt/stepSeconds)、maxTicks 上限、每 tick 先加 elapsed、返回实际步数、非法入参安全', () => {
        const seen = [];
        const world = { elapsed: 0, outcome: '' };
        const ran = battleLoop.runBattleLoop(world, 1, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true }, (dt, index) => {
            seen.push({ dt, elapsedBefore: world.elapsed, index });
        });
        eq(ran, 30, 'dt=1 → ceil(30)=30 tick');
        eq(seen.length, 30, '回调 30 次');
        eq(seen[0].index, 0, '回调第 2 参 index=0');
        eq(seen[29].index, 29, '回调第 2 参 index=29');
        for (const item of seen) close(item.dt, 1 / 30, 1e-12, '每 tick dt=1/30');
        close(world.elapsed, 1, 1e-9, 'elapsed 累计 1');
        close(seen[0].elapsedBefore, 1 / 30, 1e-12, '回调前 elapsed 已加第一 tick');
        close(seen[29].elapsedBefore, 1, 1e-12, '回调前 elapsed 已加第 30 tick');
        // 上限 120：dt=10 → ceil(300) 被截到 120，sub=10/120。
        const w2 = { elapsed: 0 };
        const dts2 = [];
        const ran2 = battleLoop.runBattleLoop(w2, 10, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true }, (dt) => dts2.push(dt));
        eq(ran2, 120, 'dt=10 → 上限 120 tick');
        eq(dts2.length, 120, '回调 120 次');
        close(dts2[0], 10 / 120, 1e-12, '每 tick dt=10/120');
        close(w2.elapsed, 10, 1e-9, 'elapsed 累计 10');
        // 小 dt：ceil(0.3)=1。
        const w3 = { elapsed: 0 };
        eq(battleLoop.runBattleLoop(w3, 0.01, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true }, () => {}), 1, 'dt=0.01 → 1 tick');
        close(w3.elapsed, 0.01, 1e-12, 'elapsed 累计 0.01');
        // repeat: elapsed 累加而非覆盖
        const w4 = { elapsed: 7 };
        battleLoop.runBattleLoop(w4, 0.2, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true }, () => {});
        close(w4.elapsed, 7.2, 1e-9, 'elapsed 在原值上累计');
        // 非法入参
        eq(battleLoop.runBattleLoop(null, 1, { stepSeconds: 1 / 30, maxTicks: 120 }, () => {}), 0, 'null world → 0');
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 0, { stepSeconds: 1 / 30, maxTicks: 120 }, () => {}), 0, 'dt=0 → 0');
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 1, { stepSeconds: 1 / 30, maxTicks: 120 }, null), 0, 'step 非函数 → 0');
        const w5 = { elapsed: 0 };
        eq(battleLoop.runBattleLoop(w5, 1, { stepSeconds: 0, maxTicks: 120, incrementElapsed: true }, () => {}), 20, '非法 stepSeconds(0) → 默认 0.05，dt=1 → 20 tick');
        close(w5.elapsed, 1, 1e-9, '非法 stepSeconds 仍按 20 tick 推满 1s');
    });
    await test('战役 outcome 中断：已有 outcome 不跑 tick；回调中产生 outcome 立即停；breakOnOutcome:false 可跑满；incrementElapsed:false 不改 elapsed', () => {
        // 回调第 2 次产生 outcome。
        const w = { elapsed: 0 };
        let calls = 0;
        const ran = battleLoop.runBattleLoop(w, 1, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true }, () => {
            calls++;
            if (calls === 2) w.outcome = 'victory';
        });
        eq(ran, 2, '第 2 次回调后中断，返回 2');
        eq(calls, 2, '只回调 2 次');
        close(w.elapsed, 2 / 30, 1e-12, 'elapsed 只累计 2 tick');
        // 一开始已有 outcome。
        const w2 = { elapsed: 5, outcome: 'defeat' };
        let calls2 = 0;
        eq(battleLoop.runBattleLoop(w2, 1, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true }, () => { calls2++; }), 0, '已有 outcome → 0 tick');
        eq(calls2, 0, '已有 outcome 不回调');
        eq(w2.elapsed, 5, '已有 outcome 不改 elapsed');
        // breakOnOutcome:false 跑满。
        const w3 = { elapsed: 0 };
        let calls3 = 0;
        const ran3 = battleLoop.runBattleLoop(w3, 1 / 30, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true, breakOnOutcome: false }, () => {
            calls3++;
            if (calls3 === 1) w3.outcome = 'victory';
        });
        eq(ran3, 1, '1 tick 场景返回 1');
        eq(calls3, 1, '回调 1 次');
        const w4 = { elapsed: 0 };
        let calls4 = 0;
        const ran4 = battleLoop.runBattleLoop(w4, 1, { stepSeconds: 1 / 30, maxTicks: 120, incrementElapsed: true, breakOnOutcome: false }, () => {
            calls4++;
            if (calls4 === 1) w4.outcome = 'victory';
        });
        eq(ran4, 30, 'breakOnOutcome:false → 跑满 30 tick');
        eq(calls4, 30, 'breakOnOutcome:false → 回调 30 次');
        // incrementElapsed:false。
        const w5 = { elapsed: 2 };
        battleLoop.runBattleLoop(w5, 0.1, { stepSeconds: 1 / 30, maxTicks: 120 }, () => {});
        eq(w5.elapsed, 2, 'incrementElapsed 缺省 false → elapsed 不变');
    });
    await test('随机口径：0.05s 子步 + maxDt 0.5 上限、剩余时间逐段消耗、不修改 elapsed、返回子步数、outcome 中断', () => {
        const world = { elapsed: 5, outcome: '' };
        const dts = [];
        const ran = battleLoop.runBattleLoop(world, 0.12, { stepSeconds: 0.05, maxDt: 0.5 }, (dt) => dts.push(dt));
        eq(ran, 3, '0.12 → 0.05+0.05+0.02 共 3 步');
        deepEq(dts.map((x) => round2(x)), [0.05, 0.05, 0.02], '子步 0.05/0.05/0.02');
        eq(world.elapsed, 5, '随机不在此加 elapsed');
        // 1.0 → 被 maxDt 截到 0.5 → 10×0.05。
        const w2 = { elapsed: 0 };
        const dts2 = [];
        eq(battleLoop.runBattleLoop(w2, 1.0, { stepSeconds: 0.05, maxDt: 0.5 }, (dt) => dts2.push(dt)), 10, 'dt=1 → maxDt 0.5 → 10 子步');
        eq(dts2.length, 10, '回调 10 次');
        close(sum(dts2), 0.5, 1e-12, '总推进 0.5');
        eq(w2.elapsed, 0, 'elapsed 保持 0');
        // 0.05 → 1 步；0.5 → 10 步；0.13 → 3 步。
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 0.05, { stepSeconds: 0.05, maxDt: 0.5 }, () => {}), 1, '0.05 → 1 步');
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 0.5, { stepSeconds: 0.05, maxDt: 0.5 }, () => {}), 10, '0.5 → 10 步');
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 0.13, { stepSeconds: 0.05, maxDt: 0.5 }, () => {}), 3, '0.13 → 3 步');
        // maxDt 缺省：按 dt 上限。
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 0.12, { stepSeconds: 0.05 }, () => {}), 3, 'maxDt 缺省 → dt 不截断');
        // outcome 回调产生 / 已存在。
        const w3 = { elapsed: 0, outcome: '' };
        let calls = 0;
        const ran3 = battleLoop.runBattleLoop(w3, 1, { stepSeconds: 0.05, maxDt: 0.5 }, () => { calls++; if (calls === 2) w3.outcome = 'defeat'; });
        eq(ran3, 2, '第 2 步产生 outcome → 返回 2');
        eq(calls, 2, '只回调 2 次');
        eq(w3.elapsed, 0, '仍不改 elapsed');
        const w4 = { elapsed: 0, outcome: 'victory' };
        let calls4 = 0;
        eq(battleLoop.runBattleLoop(w4, 1, { stepSeconds: 0.05, maxDt: 0.5 }, () => { calls4++; }), 0, '已有 outcome → 0 步');
        eq(calls4, 0, '已有 outcome 不回调');
        // dt <= 0 / null。
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 0, { stepSeconds: 0.05, maxDt: 0.5 }, () => {}), 0, 'dt=0 → 0');
        eq(battleLoop.runBattleLoop(null, 1, { stepSeconds: 0.05, maxDt: 0.5 }, () => {}), 0, 'null world → 0');
        // 浮点剩余：0.11 → 0.05+0.05+0.01（不应因 1e-6 残留多跑一步）。
        const dts5 = [];
        eq(battleLoop.runBattleLoop({ elapsed: 0 }, 0.11, { stepSeconds: 0.05, maxDt: 0.5 }, (dt) => dts5.push(dt)), 3, '0.11 → 3 步');
        deepEq(dts5.map((x) => round2(x)), [0.05, 0.05, 0.01], '0.11 子步 0.05/0.05/0.01');
    });
}

// =========================================================================
// B. 共享 stepAllyUnits / stepEnemyUnits（函数级；静态接入在 G/H）
// =========================================================================
async function runSharedUnitLoopTests() {
    section('B. stepAllyUnits/stepEnemyUnits：跳过死亡/include/顺序/after 压缩；不越权过滤；非法入参');
    await test('stepAllyUnits：只跳过 !alive；include 过滤；调用顺序；after 在循环后压缩；返回调用数；worker/officer 不在共享层过滤', () => {
        const order = [];
        const world = {
            allies: [
                { id: 'a', alive: true, kind: 'shield' },
                { id: 'dead', alive: false, kind: 'shield' },
                { id: 'worker', alive: true, kind: 'worker' },
                { id: 'officerLike', alive: true, kind: 'officer' },
                { id: 'c', alive: true, kind: 'archer' },
            ],
        };
        let afterCalls = 0, afterDt = 0;
        const ran = battleLoop.stepAllyUnits(world, 0.25, {
            stepUnit: (w, unit, dt) => {
                order.push(unit.id);
                close(dt, 0.25, 1e-12, 'stepUnit dt');
                if (unit.id === 'a') unit.alive = false;
            },
            include: (unit) => unit.kind !== 'worker' && unit.kind !== 'officer',
            after: (w, dt) => {
                afterCalls++;
                afterDt = dt;
                w.allies = w.allies.filter((unit) => unit.alive);
            },
        });
        eq(ran, 2, '调用数=2（a、c；dead 跳过；worker/officer 由 include 排除）');
        deepEq(order, ['a', 'c'], '顺序 a→c');
        eq(afterCalls, 1, 'after 调 1 次');
        eq(afterDt, 0.25, 'after 收到 dt');
        deepEq(world.allies.map((u) => u.id), ['worker', 'officerLike', 'c'], 'after 后仅移除死亡 a/dead（c 存活；worker/officerLike 未被共享层过滤）');
        // 默认无 include：worker/officer-like 也会进入 stepUnit（过滤留给逐单位适配）。
        const world2 = { allies: [{ id: 'w', alive: true, kind: 'worker' }, { id: 'o', alive: true, kind: 'officer' }, { id: 's', alive: true, kind: 'shield' }] };
        const seen2 = [];
        eq(battleLoop.stepAllyUnits(world2, 0.1, { stepUnit: (w, u) => seen2.push(u.id) }), 3, '无 include → 3 个存活都调用');
        deepEq(seen2, ['w', 'o', 's'], '共享循环不自行跳过 worker/officer');
        // include 全部排除：stepUnit 0 次，但 after 仍调用。
        let after2 = 0, unitCalls = 0;
        const ran3 = battleLoop.stepAllyUnits(world2, 0.1, { stepUnit: () => { unitCalls++; }, include: () => false, after: () => { after2++; } });
        eq(ran3, 0, 'include 全排除 → 调用数 0');
        eq(unitCalls, 0, 'stepUnit 不调用');
        eq(after2, 1, '即使 0 单位 after 仍调用 1 次');
        // 非法/缺省安全。
        eq(battleLoop.stepAllyUnits(null, 0.1, { stepUnit: () => {} }), 0, 'null world → 0');
        eq(battleLoop.stepAllyUnits({}, 0.1, { stepUnit: () => {} }), 0, '无 allies 数组 → 0');
        eq(battleLoop.stepAllyUnits({ allies: [] }, 0.1, {}), 0, '缺 stepUnit → 0');
        let after3 = 0;
        eq(battleLoop.stepAllyUnits({ allies: [] }, 0.1, { stepUnit: () => {}, after: () => { after3++; } }), 0, '空 allies → 0');
        eq(after3, 1, '空 allies 也执行 after');
    });
    await test('stepEnemyUnits：跳过死亡；include 过滤（战役 external）；after 压缩；顺序；返回调用数；不自行过滤 external', () => {
        const order = [];
        const world = {
            enemies: [
                { id: 'e1', alive: true, external: true },
                { id: 'eDead', alive: false, external: true },
                { id: 'eInternal', alive: true, external: false },
                { id: 'e2', alive: true, external: true },
            ],
        };
        let afterCalls = 0;
        const ran = battleLoop.stepEnemyUnits(world, 0.2, {
            stepUnit: (w, enemy, dt) => {
                order.push(enemy.id);
                close(dt, 0.2, 1e-12, 'stepUnit dt');
                if (enemy.id === 'e1') enemy.alive = false;
            },
            include: (enemy) => enemy.external,
            after: (w) => { afterCalls++; w.enemies = w.enemies.filter((e) => e.alive); },
        });
        eq(ran, 2, '调用数=2（e1、e2；dead 跳过；internal 由 include 排除）');
        deepEq(order, ['e1', 'e2'], '顺序 e1→e2');
        eq(afterCalls, 1, 'after 调 1 次');
        deepEq(world.enemies.map((e) => e.id), ['eInternal', 'e2'], 'after 后移除死亡 e1/eDead；eInternal 保留（共享层不自行过滤 external）');
        // 默认无 include：所有存活（含 internal）都调用。
        const world2 = { enemies: [{ id: 'i', alive: true, external: false }, { id: 'e', alive: true, external: true }] };
        const seen = [];
        eq(battleLoop.stepEnemyUnits(world2, 0.1, { stepUnit: (w, e) => seen.push(e.id) }), 2, '无 include → 2 个存活都调用');
        deepEq(seen, ['i', 'e'], '共享循环不自行按 external 过滤');
        // 非法/缺省安全。
        eq(battleLoop.stepEnemyUnits(null, 0.1, { stepUnit: () => {} }), 0, 'null world → 0');
        eq(battleLoop.stepEnemyUnits({}, 0.1, { stepUnit: () => {} }), 0, '无 enemies 数组 → 0');
        eq(battleLoop.stepEnemyUnits({ enemies: [] }, 0.1, {}), 0, '缺 stepUnit → 0');
        let after2 = 0;
        eq(battleLoop.stepEnemyUnits({ enemies: [] }, 0.1, { stepUnit: () => {}, after: () => { after2++; } }), 0, '空 enemies → 0');
        eq(after2, 1, '空 enemies 也执行 after');
    });
}

// =========================================================================
// C. healing.healNearby（函数级 + 两模式真实 update 薄包装）
// =========================================================================
function healFixture(target = 'merc') {
    const ratios = { hero: 0.6, officer: 0.7, worker: 0.5, merc: 0.4, ai: 0.8, soldier: 0.9 };
    if (target) ratios[target] = 0.2;
    const hero = { x: 100, y: 100, health: ratios.hero * 100, maxHealth: 100, down: false };
    const officer = { x: 100, y: 100, kind: 'officer', role: 'guard', hp: ratios.officer * 100, maxHp: 100, alive: true, down: false, healReduce: 1 };
    const doctor = { id: 'doctor', kind: 'medic', x: 100, y: 100, hp: 5, maxHp: 100, alive: true, down: false, team: 'player', healReduce: 1, heal: { radius: 200, amount: 10, interval: 2 }, healTimer: 0 };
    const soldier = { id: 'soldier', kind: 'shield', x: 110, y: 100, hp: ratios.soldier * 100, maxHp: 100, alive: true, down: false, team: 'player', healReduce: 1 };
    const worker = { id: 'worker', kind: 'worker', x: 120, y: 100, hp: ratios.worker * 100, maxHp: 100, alive: true, down: false, team: 'player', healReduce: 1 };
    const merc = { id: 'merc', kind: 'archer', x: 130, y: 100, hp: ratios.merc * 100, maxHp: 100, alive: true, down: false, team: 'player', merc: true, healReduce: 1 };
    const ai = { id: 'ai', kind: 'shield', x: 140, y: 100, hp: ratios.ai * 100, maxHp: 100, alive: true, down: false, team: 'ally', healReduce: 1 };
    const dead = { id: 'dead', kind: 'shield', x: 100, y: 100, hp: 1, maxHp: 100, alive: false, down: false, team: 'player', healReduce: 1 };
    const downed = { id: 'downed', kind: 'shield', x: 100, y: 100, hp: 5, maxHp: 100, alive: true, down: true, team: 'player', healReduce: 1 };
    const world = { hero, allies: [doctor, soldier, worker, merc, ai, dead, downed], officer, roster: { officer }, enemies: [], stats: {}, shots: [] };
    return { world, hero, officer, doctor, soldier, worker, merc, ai, dead, downed };
}
async function runHealingTests() {
    section('C. healing.healNearby：选最低血比例/阈值/范围/healReduce/上限/计时/候选/统计/特效；两模式真实薄包装');
    await test('友方：选最低血比例；排除自己/死亡/倒地；只有 merc 被治疗；healTimer/onEffect/fireShot/stats.heals；间隔内不重复', () => {
        const { world, hero, officer, doctor, merc, worker, ai, dead, downed } = healFixture('merc');
        const effects = [];
        const result = healing.healNearby(world, doctor, 0.1, { side: 'ally', onEffect: (target, amount) => effects.push({ target, amount }) });
        assert(result && result.target === merc, '目标应为 merc（20%，最低；自己 5%、dead/downed 更低但排除）');
        close(result.amount, 10, 1e-12, '治疗量 10');
        eq(merc.hp, 30, 'merc hp 20→30');
        eq(hero.health, 60, 'hero 未被治疗');
        eq(officer.hp, 70, 'officer 未被治疗');
        eq(worker.hp, 50, 'worker 未被治疗');
        eq(ai.hp, 80, 'AI ally 未被治疗');
        eq(doctor.hp, 5, 'healer 自身不被治疗');
        eq(dead.hp, 1, '死亡单位不被治疗');
        eq(downed.hp, 5, '倒地单位不被治疗');
        eq(doctor.healTimer, 2, 'healTimer=interval(2)');
        eq(world.stats.heals, 1, 'stats.heals +1');
        eq(world.stats.enemyHeals, undefined, '不写 enemyHeals');
        eq(effects.length, 1, 'onEffect 调 1 次');
        assert(effects[0].target === merc, 'onEffect 目标=merc');
        close(effects[0].amount, 10, 1e-12, 'onEffect amount=10');
        assert(exportsShot(world, { foe: false, x: 130 }), 'fireShot 产生 1 发 mote（友方，目标 merc）');
        // 间隔内（timer 1.9）再调用：不治疗、不调 onEffect、不增 stats。
        const before = merc.hp;
        const again = healing.healNearby(world, doctor, 0.1, { side: 'ally', onEffect: () => { throw new Error('间隔内不应 onEffect'); } });
        eq(again, null, 'healTimer>0 返回 null');
        eq(merc.hp, before, '间隔内不回血');
        eq(doctor.healTimer, 1.9, 'healTimer 递减 0.1');
        eq(world.stats.heals, 1, '间隔内 stats 不变');
        // 无目标（所有人满血）：healTimer=0.4，返回 null，不增 stats。
        const full = healFixture(null);
        for (const u of full.world.allies) { u.hp = u.maxHp; if (u.heal) u.hp = u.maxHp; }
        full.hero.health = full.hero.maxHealth; full.officer.hp = full.officer.maxHp;
        full.doctor.healTimer = 0;
        eq(healing.healNearby(full.world, full.doctor, 0.01, { side: 'ally' }), null, '无目标返回 null');
        eq(full.doctor.healTimer, 0.4, '无目标 healTimer=0.4');
        eq(full.world.stats.heals || 0, 0, '无目标不计 stats');
        assert(!full.world.shots || full.world.shots.length === 0, '无目标不发 fireShot');
    });
    await test('友方候选遍历：hero(health/maxHealth)、officer(权威别名；allies 假 officer 忽略)、worker、merc、AI ally 均可成为目标', () => {
        // hero
        {
            const { world, hero, doctor, officer } = healFixture('hero');
            const effects = [];
            const r = healing.healNearby(world, doctor, 0.1, { side: 'ally', onEffect: (t, a) => effects.push([t, a]) });
            assert(r && r.target === hero, '目标=hero');
            eq(hero.health, 30, 'hero 使用 health 20→30');
            eq(officer.hp, 70, 'officer hp 未变');
            eq(effects[0][0], hero, 'onEffect 目标 hero');
        }
        // officer（权威）+ 假 officer
        {
            const f = healFixture('officer');
            const fake = { id: 'fake-officer', kind: 'officer', role: 'guard', x: 100, y: 100, hp: 1, maxHp: 100, alive: true, down: false, team: 'player', healReduce: 1 };
            f.world.allies.push(fake);
            f.hero.health = f.hero.maxHealth; // hero 满血
            const r = healing.healNearby(f.world, f.doctor, 0.1, { side: 'ally' });
            assert(r && r.target === f.officer, '目标应为权威 world.officer（假 officer 1% 应被忽略）');
            eq(f.officer.hp, 30, 'officer hp 20→30（hp/maxHp）');
            eq(fake.hp, 1, 'allies 里假 officer 不被治疗');
        }
        // worker
        {
            const { world, worker, doctor, officer, hero } = healFixture('worker');
            hero.health = hero.maxHealth; officer.hp = officer.maxHp;
            const r = healing.healNearby(world, doctor, 0.1, { side: 'ally' });
            assert(r && r.target === worker, '目标=worker');
            eq(worker.hp, 30, 'worker hp 20→30');
        }
        // merc
        {
            const { world, merc, doctor, officer, hero } = healFixture('merc');
            hero.health = hero.maxHealth; officer.hp = officer.maxHp;
            const r = healing.healNearby(world, doctor, 0.1, { side: 'ally' });
            assert(r && r.target === merc, '目标=merc');
            eq(merc.hp, 30, 'merc hp 20→30');
        }
        // AI ally
        {
            const { world, ai, doctor, officer, hero } = healFixture('ai');
            hero.health = hero.maxHealth; officer.hp = officer.maxHp;
            const r = healing.healNearby(world, doctor, 0.1, { side: 'ally' });
            assert(r && r.target === ai, '目标=AI ally');
            eq(ai.hp, 30, 'AI ally hp 20→30');
        }
    });
    await test('healReduce / 上限 / 0.999 阈值 / 范围：amount=min(amount*healReduce, max-health)；ratio==0.999 不治；超范围不算目标', () => {
        // healReduce=0.5：merc 20/100 → +5；healReduce 来自目标。
        {
            const { world, doctor, merc, hero, officer } = healFixture('merc');
            hero.health = hero.maxHealth; officer.hp = officer.maxHp;
            merc.healReduce = 0.5;
            const effects = [];
            const r = healing.healNearby(world, doctor, 0.1, { side: 'ally', onEffect: (t, a) => effects.push(a) });
            assert(r && r.target === merc, '目标 merc');
            close(r.amount, 5, 1e-12, 'amount=10*0.5=5');
            eq(merc.hp, 25, 'merc 20→25');
            close(effects[0], 5, 1e-12, 'onEffect 实际量 5');
        }
        // 上限：目标 96/100，amount 10 → +4。
        {
            const { world, doctor, merc, hero, officer } = healFixture('merc');
            hero.health = hero.maxHealth; officer.hp = officer.maxHp;
            for (const u of world.allies) if (u !== doctor) u.hp = u.maxHp;
            merc.hp = 96;
            const r = healing.healNearby(world, doctor, 0.1, { side: 'ally' });
            assert(r && r.target === merc, '目标 merc(96%)');
            close(r.amount, 4, 1e-12, 'amount=min(10, 100-96)=4');
            eq(merc.hp, 100, 'merc 96→100（不超上限）');
        }
        // 0.999 阈值：999/1000 不治；998/1000 → +2（上限）。
        {
            const f = healFixture(null);
            f.hero.health = f.hero.maxHealth;
            f.officer.hp = f.officer.maxHp;
            for (const u of f.world.allies) { if (u !== f.doctor) { u.hp = u.maxHp; } }
            f.merc.maxHp = 1000; f.merc.hp = 999;
            let r = healing.healNearby(f.world, f.doctor, 0.1, { side: 'ally' });
            eq(r, null, 'ratio==0.999 不治（阈值严格 <0.999）');
            eq(f.merc.hp, 999, '999 不涨');
            eq(f.doctor.healTimer, 0.4, '无目标 healTimer=0.4');
            f.doctor.healTimer = 0;
            f.merc.hp = 998;
            r = healing.healNearby(f.world, f.doctor, 0.1, { side: 'ally' });
            assert(r && r.target === f.merc, 'ratio=0.998 → 目标 merc');
            close(r.amount, 2, 1e-12, 'amount=min(10, 1000-998)=2');
            eq(f.merc.hp, 1000, '998→1000');
            eq(f.world.stats.heals, 1, 'stats.heals 1');
        }
        // 范围：目标刚超 radius 不算；刚好 == radius 算（<=）。
        {
            const f = healFixture('merc');
            f.hero.health = f.hero.maxHealth; f.officer.hp = f.officer.maxHp;
            for (const u of f.world.allies) if (u !== f.doctor) u.hp = u.maxHp;
            f.merc.hp = 20;
            f.merc.x = f.doctor.x + f.doctor.heal.radius + 0.01;
            eq(healing.healNearby(f.world, f.doctor, 0.1, { side: 'ally' }), null, '超范围 → 无目标');
            eq(f.merc.hp, 20, '超范围不回血');
            f.doctor.healTimer = 0;
            f.merc.x = f.doctor.x + f.doctor.heal.radius;
            const r = healing.healNearby(f.world, f.doctor, 0.1, { side: 'ally' });
            assert(r && r.target === f.merc, '正好在 radius 上计入（<=）');
        }
    });
    await test('敌方：只扫 world.enemies（health/maxHealth）；排除自身/死亡；healReduce/上限；stats.enemyHeals（不写 heals）；fireShot foe；onEffect', () => {
        const healer = { x: 0, y: 0, kind: 'enemy-medic', alive: true, health: 10, maxHealth: 100, heal: { radius: 200, amount: 12, interval: 2 }, healTimer: 0, healReduce: 1 };
        const e1 = { id: 'e1', kind: 'footman', alive: true, health: 30, maxHealth: 100, x: 30, y: 0, healReduce: 0.5 };
        const e2 = { id: 'e2', kind: 'footman', alive: true, health: 60, maxHealth: 100, x: 40, y: 0, healReduce: 1 };
        const dead = { id: 'eDead', kind: 'footman', alive: false, health: 1, maxHealth: 100, x: 10, y: 0, healReduce: 1 };
        const far = { id: 'eFar', kind: 'footman', alive: true, health: 5, maxHealth: 100, x: 500, y: 0, healReduce: 1 };
        // 一个友方英雄/单位在攻击范围里也不应进入敌方候选；enemy 侧只看 enemies。
        const hero = { x: 5, y: 0, health: 1, maxHealth: 100, down: false };
        const world = { hero, allies: [], enemies: [healer, e1, e2, dead, far], stats: {}, shots: [] };
        const effects = [];
        const r = healing.healNearby(world, healer, 0.1, { side: 'enemy', onEffect: (t, a) => effects.push({ t, a }) });
        assert(r && r.target === e1, '目标应为 e1（30%*0.5；healer 自身 10% 排除；far 超范围；dead 排除；hero 不在敌方候选）');
        close(r.amount, 6, 1e-12, 'amount=12*0.5=6');
        eq(e1.health, 36, 'e1 30→36');
        eq(healer.health, 10, 'healer 自身不回血');
        eq(e2.health, 60, 'e2 未治');
        eq(far.health, 5, 'far 未治');
        eq(hero.health, 1, '英雄未被敌方治疗');
        eq(healer.healTimer, 2, 'healTimer=interval');
        eq(world.stats.enemyHeals, 1, 'stats.enemyHeals +1');
        eq(world.stats.heals, undefined, '敌方治疗不写 stats.heals（3C 统一口径）');
        eq(effects.length, 1, 'onEffect 调 1 次');
        close(effects[0].a, 6, 1e-12, 'onEffect 量 6');
        assert(exportsShot(world, { foe: true, x: 30 }), 'enemy 侧 fireShot foe=true');
        // 间隔内不治。
        const hpBefore = e1.health;
        eq(healing.healNearby(world, healer, 0.1, { side: 'enemy' }), null, '间隔内返回 null');
        eq(e1.health, hpBefore, '间隔内不回血');
        eq(world.stats.enemyHeals, 1, '间隔内 stats 不变');
        // 上限：e2 96/100，amount 12 → +4（先设置 e1 满血、healer 自身低血仍排除）。
        e1.health = e1.maxHealth;
        e2.health = 96;
        healer.healTimer = 0;
        const r2 = healing.healNearby(world, healer, 0.1, { side: 'enemy' });
        assert(r2 && r2.target === e2, '目标 e2(96%)');
        close(r2.amount, 4, 1e-12, 'amount=min(12, 4)=4');
        eq(e2.health, 100, 'e2 96→100');
        // 无目标（全满/超范围）→ 0.4。
        e2.health = e2.maxHealth;
        healer.healTimer = 0;
        eq(healing.healNearby(world, healer, 0.01, { side: 'enemy' }), null, '无目标返回 null');
        eq(healer.healTimer, 0.4, '敌方无目标 healTimer=0.4');
    });
    await test('两模式真实 update 治疗一次（薄包装）：战役/随机各一；officer 回血 +12，间隔内不重复', () => {
        // 战役：真实 updateCampaign（30Hz 子步 3 次）；取一个真实友军当医疗兵，officer 50/100。
        {
            const w = quietCampaign(newCampaignWorld(makeP()));
            const { combat, workers } = takeAllies(w);
            const doctor = combat[0];
            const friends = [combat[1], combat[2], workers[0]].filter(Boolean);
            for (const u of friends) { w.allies.push(placeUnit(u, w.hero.x, w.hero.y)); }
            doctor.heal = { radius: 170, amount: 12, interval: 1.5 };
            doctor.healTimer = 0; doctor.hp = doctor.maxHp; doctor.down = false; doctor.alive = true;
            const officer = w.officer;
            placeUnit(doctor, officer.x + 10, officer.y);
            w.allies.push(doctor);
            placeHero(w, w.hero.x, w.hero.y);
            // 所有其他可治疗单位满血；officer 50%。
            w.hero.health = w.hero.maxHealth;
            for (const u of w.allies) if (u !== doctor) { if ('hp' in u) u.hp = u.maxHp; }
            officer.hp = 50;
            const healBefore = w.stats.heals || 0;
            campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
            eq(officer.hp, 62, '战役 officer 50→62（只治疗一次 +12）');
            eq(w.stats.heals, healBefore + 1, '战役 stats.heals +1');
            const after = officer.hp;
            campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
            eq(officer.hp, after, '战役间隔内不重复治疗');
            eq(w.stats.heals, healBefore + 1, '战役后续 stats.heals 不变');
        }
        // 随机：真实 updateRandomBattle（0.05s 子步 2 次）；取一个真实战斗友军当医疗兵，officer 50/100。
        {
            const w = quietRandom(newRandomWorld(makeP()));
            const { combat, workers } = takeAllies(w);
            const doctor = combat.find((u) => u.kind !== 'worker');
            const friends = [workers[0], combat.find((u) => u !== doctor)].filter(Boolean);
            for (const u of friends) w.allies.push(placeUnit(u, w.hero.x, w.hero.y));
            doctor.heal = { radius: 170, amount: 12, interval: 1.5 };
            doctor.healTimer = 0; doctor.hp = doctor.maxHp; doctor.down = false; doctor.alive = true;
            const officer = w.officer;
            placeUnit(doctor, officer.x + 10, officer.y);
            w.allies.push(doctor);
            w.hero.health = w.hero.maxHealth;
            for (const u of w.allies) if (u !== doctor) { if ('hp' in u) u.hp = u.maxHp; }
            officer.hp = 50;
            const healBefore = w.stats.heals || 0;
            w.elapsed = 0;
            randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.1);
            eq(officer.hp, 62, '随机 officer 50→62（只治疗一次 +12）');
            eq(w.stats.heals, healBefore + 1, '随机 stats.heals +1（友方）');
            const after = officer.hp;
            randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.1);
            eq(officer.hp, after, '随机间隔内不重复治疗');
            eq(w.stats.heals, healBefore + 1, '随机后续 stats.heals 不变');
        }
    });
}
function exportsShot(world, { foe, x }) {
    const shots = world.shots || [];
    return shots.some((shot) => shot && shot.style === 'mote' && Boolean(shot.foe) === Boolean(foe) && Math.abs(shot.x1 - x) < 0.01);
}

// =========================================================================
// D. captureCore.stepPointCapture（函数级）
// =========================================================================
function capWorld({ heroAt = true, x = 100, y = 100, extraAllies = 0 } = {}) {
    const hero = { x: heroAt ? x : 1000, y: heroAt ? y : 1000, health: 100, maxHealth: 100, down: false };
    const soldier = { id: 'soldier', kind: 'shield', alive: true, hp: 100, maxHp: 100, x, y, team: 'player', healReduce: 1 };
    const merc = { id: 'merc', kind: 'archer', alive: true, hp: 100, maxHp: 100, x, y, team: 'player', merc: true, healReduce: 1 };
    const worker = { id: 'worker', kind: 'worker', alive: true, hp: 100, maxHp: 100, x, y, team: 'player', healReduce: 1 };
    const officer = { kind: 'officer', role: 'guard', alive: true, down: false, hp: 100, maxHp: 100, x, y };
    const allies = [soldier, merc, worker];
    for (let i = 0; i < extraAllies; i++) allies.push({ id: 'extra' + i, kind: 'shield', alive: true, hp: 100, maxHp: 100, x, y, team: 'player', healReduce: 1 });
    return { world: { hero, allies, officer, roster: { officer }, enemies: [], stats: {} }, hero, soldier, merc, worker, officer };
}
function capPoint(overrides = {}) {
    return Object.assign({ id: 'point-test', kind: 'mine', x: 100, y: 100, team: 'neutral', capture: 0, alive: true, garrison: 0, contested: false }, overrides);
}
function capEnemy(id, x, y) {
    return { id, kind: 'footman', alive: true, health: 100, maxHealth: 100, hp: 100, maxHp: 100, x, y, stunRemaining: 999 };
}
async function runCaptureCoreTests() {
    section('D. captureCore.stepPointCapture：中立增长→占领；己方衰减/失守/lossTeam/ownedDecay/neutralDecay/enemyInclusive/maxCount/track/hooks；capturePresence 口径');
    await test('中立→成长→占领：friendly=capturePresence（英雄+非工人/非officer友军，含佣兵；工人/officer 不计）；maxCount=3；hooks 时机/返回值；占领后 onOwnedTick', () => {
        const { world, officer } = capWorld();
        const point = capPoint();
        const events = [];
        let capturedSeen = null;
        const options = {
            radius: 180, captureRate: 0.08, decayRate: 0.08, maxCount: 3, lossTeam: 'neutral',
            ownedDecay: true, neutralDecay: true, track: true, enemyInclusive: true,
            hooks: {
                onCaptured: ({ friendly, enemies }) => { capturedSeen = { friendly, enemies, team: point.team, capture: point.capture }; events.push('captured'); },
                onLost: () => events.push('lost'),
                onOwnedTick: () => events.push('ownedTick'),
            },
        };
        // 英雄+soldier+merc=3；worker/officer 在点内但不计。
        let r = battleLoopResult(captureCore.stepPointCapture(world, point, 1, options));
        deepEq(r, { friendly: 3, enemies: 0, captured: false, lost: false, capture: 0.08 * 3 }, '1s：capture=0.08*min(3,3)=0.24');
        eq(point.garrison, 3, ' garrison=3（worker/officer 不计）');
        eq(point.contested, false, 'contested=false');
        eq(point.team, 'neutral', '未占领仍 neutral');
        deepEq(events, [], '中立成长阶段无 hooks（无 onOwnedTick）');
        r = battleLoopResult(captureCore.stepPointCapture(world, point, 2, options));
        close(r.capture, 0.72, 1e-9, '再 2s：0.24+2*0.08*3=0.72');
        eq(r.captured, false, '未到 1 不占领');
        r = battleLoopResult(captureCore.stepPointCapture(world, point, 1.2, options));
        eq(r.captured, true, '1.2s 后越过 1 → captured');
        eq(r.capture, 1, 'capture 钳到 1');
        eq(point.team, 'player', 'team=player');
        eq(point.capture, 1, 'point.capture=1');
        eq(point.contested, false, '占领后 contested=false');
        eq(point.garrison, 3, 'garrison 仍 3');
        deepEq(events, ['captured'], 'onCaptured 调 1 次');
        deepEq(capturedSeen, { friendly: 3, enemies: 0, team: 'player', capture: 1 }, 'onCaptured 在 team/capture 更新后调用');
        // 再走 1s（无敌军）：己方持有 → capture 保持 1，onOwnedTick 每次调用。
        r = battleLoopResult(captureCore.stepPointCapture(world, point, 1, options));
        eq(r.captured, false, '已占领不再报 captured');
        eq(r.capture, 1, 'owned+无敌军 capture 维持 1');
        deepEq(events, ['captured', 'ownedTick'], '己方且无敌军 → onOwnedTick');
        // 英雄独自：friendly=1，1s 增长 .08。
        {
            const f = capWorld();
            f.world.allies.length = 0; // 仅英雄（officer 独立也在点，但不计）
            const p = capPoint();
            const rr = battleLoopResult(captureCore.stepPointCapture(f.world, p, 1, { radius: 180, captureRate: 0.08, maxCount: 3 }));
            deepEq(rr, { friendly: 1, enemies: 0, captured: false, lost: false, capture: 0.08 }, '英雄独自：friendly=1，capture=.08');
        }
        // 仅 officer + worker 在点：friendly=0，不增长。
        {
            const f = capWorld({ heroAt: false });
            f.world.allies = [f.worker];
            const p = capPoint();
            const rr = battleLoopResult(captureCore.stepPointCapture(f.world, p, 5, { radius: 180, captureRate: 0.08, maxCount: 3 }));
            eq(rr.friendly, 0, '仅 officer+worker → friendly=0');
            eq(rr.capture, 0, 'capture 不增长');
            eq(p.capture, 0, 'point.capture 仍 0');
        }
        // maxCount=3：英雄+3 友军=4，但只按 3 计。
        {
            const f = capWorld({ extraAllies: 1 });
            // 原 soldier+merc+extra=3 + hero = 4。
            const p = capPoint();
            const rr = battleLoopResult(captureCore.stepPointCapture(f.world, p, 1, { radius: 180, captureRate: 0.08, maxCount: 3 }));
            eq(rr.friendly, 4, 'friendly 返回 4');
            close(rr.capture, 0.24, 1e-9, '增长按 min(3,4)=3 → .24');
        }
        assert(officer !== null, '夹具 officer 存在');
    });
    await test('己方持有分支：无敌军回涨/onOwnedTick；敌军在场且 friendly=0 → 衰减；friendly>0 → 僵持；ownedDecay:false 不衰减；lossTeam 生效；失守仅一次', () => {
        // 无敌军：capture 回涨。
        {
            const f = capWorld();
            const point = capPoint({ team: 'player', capture: 0.5 });
            const events = [];
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 0.5, {
                radius: 180, captureRate: 0.08, decayRate: 0.08, lossTeam: 'enemy',
                hooks: { onOwnedTick: ({ friendly, enemies }) => events.push({ friendly, enemies }), onLost: () => events.push('lost') },
            }));
            close(r.capture, 0.54, 1e-9, 'owned+无敌军：0.5+0.5*0.08=0.54');
            eq(r.captured, false, '不报 captured');
            deepEq(events, [{ friendly: 3, enemies: 0 }], 'onOwnedTick 收到 friendly/enemies（hero+soldier+merc=3）');
            eq(point.team, 'player', '仍 player');
        }
        // 敌军 2、friendly=0、capture .1 → 1s 衰减 .08*2=.16 → 0 失守归敌。
        {
            const f = capWorld({ heroAt: false });
            f.world.allies.length = 0;
            f.world.enemies.push(capEnemy('e1', 100, 100), capEnemy('e2', 105, 100));
            const point = capPoint({ team: 'player', capture: 0.1 });
            const events = [];
            let lostSeen = null;
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, {
                radius: 180, captureRate: 0.08, decayRate: 0.08, maxCount: 3, lossTeam: 'enemy',
                hooks: {
                    onLost: ({ friendly, enemies }) => { lostSeen = { friendly, enemies, team: point.team, capture: point.capture }; events.push('lost'); },
                    onOwnedTick: () => events.push('ownedTick'),
                },
            }));
            eq(r.lost, true, '衰减到 0 → lost');
            eq(r.capture, 0, 'capture=0');
            eq(point.capture, 0, 'point.capture=0');
            eq(point.team, 'enemy', 'lossTeam:enemy → team=enemy');
            eq(point.garrison, 0, 'garrison 写 0');
            eq(point.contested, true, 'contested 写 true');
            deepEq(events, ['lost'], '只调 onLost，不调 onOwnedTick');
            deepEq(lostSeen, { friendly: 0, enemies: 2, team: 'enemy', capture: 0 }, 'onLost 在 team/capture 更新后调用且敌人计数 2');
            // 已失守（team=enemy）后再调用：非己方分支，无敌军/无己方 → 不增长。
            const r2 = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, { radius: 180, captureRate: 0.08, decayRate: 0.08, maxCount: 3, lossTeam: 'enemy' }));
            eq(r2.lost, false, '已失守后不重复 lost');
            eq(r2.capture, 0, 'capture 保持 0');
        }
        // 敌军在场但有己方（hero）：不衰减、不失守；onOwnedTick 不调。
        {
            const f = capWorld();
            f.world.enemies.push(capEnemy('e1', 100, 100));
            const point = capPoint({ team: 'player', capture: 0.5 });
            const events = [];
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, {
                radius: 180, captureRate: 0.08, decayRate: 0.08, maxCount: 3, lossTeam: 'enemy',
                hooks: { onLost: () => events.push('lost'), onOwnedTick: () => events.push('ownedTick') },
            }));
            eq(r.lost, false, '有己方在场 → 不失守');
            eq(r.capture, 0.5, 'capture 不变');
            eq(point.team, 'player', 'team 不变');
            eq(point.contested, true, 'contested=true');
            eq(point.garrison, 3, 'garrison=3（hero+soldier+merc）');
            deepEq(events, [], '僵持阶段无 onLost/onOwnedTick');
        }
        // ownedDecay:false：即使无敌军在场也不衰减。
        {
            const f = capWorld({ heroAt: false });
            f.world.allies.length = 0;
            f.world.enemies.push(capEnemy('e1', 100, 100));
            const point = capPoint({ kind: 'lumberCamp', team: 'player', capture: 0.5 });
            const events = [];
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, {
                radius: 180, captureRate: 0.08, decayRate: 0.08, maxCount: 3, ownedDecay: false,
                hooks: { onLost: () => events.push('lost') },
            }));
            eq(r.lost, false, 'ownedDecay:false → 不失守');
            eq(r.capture, 0.5, 'capture 不衰减');
            eq(point.capture, 0.5, 'point.capture 保持');
            eq(point.team, 'player', 'team 保持');
            deepEq(events, [], '不调 onLost');
        }
        // 默认 lossTeam=neutral（未传 lossTeam）。
        {
            const f = capWorld({ heroAt: false });
            f.world.allies.length = 0;
            f.world.enemies.push(capEnemy('e1', 100, 100));
            const point = capPoint({ team: 'player', capture: 0.01 });
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, { radius: 180, captureRate: 0.08, decayRate: 0.08 }));
            eq(r.lost, true, '默认衰减到 0 → lost');
            eq(point.team, 'neutral', '默认 lossTeam=neutral');
            eq(point.capture, 0, 'capture=0');
        }
    });
    await test('非己方分支/参数：enemyInclusive 边界（< vs <=）、neutralDecay、无己方/有敌人在场不增长、track:false 不写 garrison/contested、默认 radius/captureRate', () => {
        // enemyInclusive：敌人正好在 radius 上。neutral + hero 在点（清掉其他友军，仅英雄）。
        {
            const f = capWorld();
            f.world.allies.length = 0;
            f.world.enemies.push(capEnemy('eEdge', 100 + 100, 100));
            const point = capPoint();
            const rTrue = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, { radius: 100, captureRate: 0.08, enemyInclusive: true }));
            eq(rTrue.enemies, 1, 'enemyInclusive:true → 边界敌人计入');
            eq(rTrue.capture, 0, '有敌军在场 → 不增长');
            eq(point.contested, true, 'contested=true');
            const point2 = capPoint();
            const rFalse = battleLoopResult(captureCore.stepPointCapture(f.world, point2, 1, { radius: 100, captureRate: 0.08, enemyInclusive: false }));
            eq(rFalse.enemies, 0, 'enemyInclusive:false → 边界敌人不计');
            close(rFalse.capture, 0.08, 1e-9, '无敌军 → 增长 .08');
            eq(point2.contested, false, 'contested=false');
            // 默认 enemyInclusive=true：传 100 半径，边界敌人计入。
            const point3 = capPoint();
            const rDefault = battleLoopResult(captureCore.stepPointCapture(f.world, point3, 1, { radius: 100, captureRate: 0.08 }));
            eq(rDefault.enemies, 1, '默认 enemyInclusive=true → 边界敌人计入');
        }
        // neutralDecay：中立 capture .5，无己方无敌军。
        {
            const f = capWorld({ heroAt: false });
            f.world.allies.length = 0;
            const point = capPoint({ capture: 0.5 });
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, { radius: 180, captureRate: 0.08, decayRate: 0.08, neutralDecay: true }));
            close(r.capture, 0.42, 1e-9, '中立无己方无敌军 → 衰减 .08（1s）');
            eq(r.friendly, 0, 'friendly 0');
            eq(r.enemies, 0, 'enemies 0');
            const point2 = capPoint({ capture: 0.5 });
            const r2 = battleLoopResult(captureCore.stepPointCapture(f.world, point2, 1, { radius: 180, captureRate: 0.08, decayRate: 0.08, neutralDecay: false }));
            eq(r2.capture, 0.5, 'neutralDecay:false → 不衰减');
            // 默认 decayRate=captureRate。
            const point3 = capPoint({ capture: 0.5 });
            const r3 = battleLoopResult(captureCore.stepPointCapture(f.world, point3, 1, { radius: 180, captureRate: 0.1 }));
            close(r3.capture, 0.4, 1e-9, '缺省 decayRate=captureRate=.1 → .4');
        }
        // 无己方但有敌人：中立不增长也不衰减（僵持）。
        {
            const f = capWorld({ heroAt: false });
            f.world.allies.length = 0;
            f.world.enemies.push(capEnemy('e1', 100, 100));
            const point = capPoint({ capture: 0.3 });
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, { radius: 180, captureRate: 0.08, decayRate: 0.08 }));
            eq(r.capture, 0.3, '有敌军在场 → neutral 不衰减');
            eq(r.friendly, 0, 'friendly 0');
            eq(r.enemies, 1, 'enemies 1');
            eq(point.team, 'neutral', 'team 仍 neutral');
        }
        // track:false 不写 garrison/contested；track:true 写。
        {
            const f = capWorld();
            f.world.enemies.push(capEnemy('e1', 100, 100));
            const point = capPoint({ team: 'player', capture: 0.5, garrison: 7, contested: false });
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 0.5, { radius: 180, captureRate: 0.08, decayRate: 0.08, track: false, ownedDecay: false }));
            eq(r.friendly, 3, 'track:false 仍返回 friendly');
            eq(r.enemies, 1, 'track:false 仍返回 enemies');
            eq(point.garrison, 7, 'track:false 不覆盖 garrison（保持 7）');
            eq(point.contested, false, 'track:false 不覆盖 contested（保持 false）');
            const point2 = capPoint({ team: 'player', capture: 0.5, garrison: 7, contested: false });
            battleLoopResult(captureCore.stepPointCapture(f.world, point2, 0.5, { radius: 180, captureRate: 0.08, decayRate: 0.08, track: true, ownedDecay: false }));
            eq(point2.garrison, 3, 'track:true 写 garrison=3');
            eq(point2.contested, true, 'track:true 写 contested=true');
        }
        // 默认 radius=180：英雄在 179 计入、181 不计（capturePresence <= radius）。
        {
            const f = capWorld();
            f.world.allies.length = 0;
            f.hero.x = 100 + 179;
            const point = capPoint();
            const r = battleLoopResult(captureCore.stepPointCapture(f.world, point, 1, { captureRate: 0.08 }));
            eq(r.friendly, 1, '默认 radius=180：179 计入');
            f.hero.x = 100 + 181;
            const point2 = capPoint();
            const r2 = battleLoopResult(captureCore.stepPointCapture(f.world, point2, 1, { captureRate: 0.08 }));
            eq(r2.friendly, 0, '默认 radius=180：181 不计');
            eq(r2.capture, 0, '无己方 → 不增长');
        }
    });
}
// 只取 captureCore 返回对象的关键字段做 deepEq（对象含额外字段/原型时避免误伤）。
function battleLoopResult(result) {
    return { friendly: result.friendly, enemies: result.enemies, captured: result.captured, lost: result.lost, capture: result.capture };
}

// =========================================================================
// F. ruinsCore.stepRuinsProgress（函数级；真实 update 路径见 E）
// =========================================================================
function ruinsFixture({ heroAt = true, elapsed = 12.4 } = {}) {
    const x = 100, y = 100;
    const hero = { x: heroAt ? x : 1000, y: heroAt ? y : 1000, health: 100, maxHealth: 100, down: false };
    const officer = { kind: 'officer', role: 'guard', alive: true, down: false, hp: 100, maxHp: 100, x, y };
    const worker = { id: 'worker', kind: 'worker', alive: true, hp: 100, maxHp: 100, x, y };
    const soldier = { id: 'soldier', kind: 'shield', alive: true, hp: 100, maxHp: 100, x: x + 110, y };
    const merc = { id: 'merc', kind: 'archer', alive: true, hp: 100, maxHp: 100, x: x + 120, y, merc: true };
    const world = { elapsed, resources: { gold: 5, stone: 7 }, economy: {}, stats: {}, hero, allies: [worker, soldier, merc], officer, roster: { officer }, enemies: [] };
    const ruins = { id: 'ruins', x, y, explored: false, team: 'neutral', soldiers: 0, progress: 0 };
    return { world, ruins, hero, officer, worker, soldier, merc };
}
async function runRuinsCoreTests() {
    section('F. ruinsCore.stepRuinsProgress：战役瞬发/随机 6s、无人不衰减、一次性、soldiers 刷新、奖励/台账/统计/onExplored；两模式真实 update');
    await test('战役瞬发(exploreSeconds:0)：仅 officer+worker 不探索；英雄独自立即探索；默认奖励 60/30、treasure、stats、at/team/progress；一次性且已探索仍刷新 soldiers', () => {
        const f = ruinsFixture();
        const explored = [];
        // 仅 officer+worker 在遗迹；士兵/佣兵/英雄都移到范围外（默认 presenceRadius 240）。
        f.hero.x = 1000; f.hero.y = 1000;
        f.soldier.x = 1000; f.soldier.y = 1000; f.merc.x = 1010; f.merc.y = 1000;
        let r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 1, { exploreSeconds: 0, onExplored: (info) => explored.push(info) });
        eq(r.soldiers, 0, '仅 officer+worker → soldiers=0');
        eq(r.justExplored, false, '不探索');
        eq(f.ruins.explored, false, 'explored=false');
        deepEq(f.world.resources, { gold: 5, stone: 7 }, '资源不变');
        eq(explored.length, 0, 'onExplored 不调');
        // 士兵走到 x+110（范围内）→ soldiers=1；但无人有英雄/工人？worker 在点内不计，officer 不计；soldier 计入。
        f.soldier.x = 100 + 110; f.soldier.y = 100;
        r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 1, { exploreSeconds: 0, onExplored: (info) => explored.push(info) });
        eq(r.soldiers, 1, 'soldier 在范围 → soldiers=1（officer/worker 不计）');
        eq(f.ruins.explored, true, 'exploreSeconds:0 → 立即 explore');
        eq(f.ruins.team, 'player', 'team=player');
        eq(f.ruins.progress, 1, 'progress=1（战役瞬发）');
        eq(f.ruins.at, 12, 'at=Math.round(elapsed 12.4)=12');
        deepEq(f.world.resources, { gold: 65, stone: 37 }, '资源 +60/+30');
        eq(f.world.economy.treasureGold, 60, 'economy.treasureGold=60');
        eq(f.world.economy.treasureStone, 30, 'economy.treasureStone=30');
        eq(f.world.stats.explored, 1, 'stats.explored=1');
        eq(explored.length, 1, 'onExplored 1 次');
        deepEq(explored[0], { soldiers: 1 }, 'onExplored info={soldiers:1}');
        eq(r.justExplored, true, 'justExplored=true');
        // 再调：已探索 → 不重复奖励；soldiers 仍刷新（英雄离开后 0）。
        f.hero.x = 1000; f.hero.y = 1000; f.soldier.x = 1000; f.soldier.y = 1000;
        r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 1, { exploreSeconds: 0, onExplored: (info) => explored.push(info) });
        eq(r.soldiers, 0, '已探索仍刷新 soldiers=0');
        eq(r.justExplored, false, '不重复探索');
        deepEq(f.world.resources, { gold: 65, stone: 37 }, '不重复奖励');
        eq(f.world.economy.treasureGold, 60, 'treasureGold 不重复');
        eq(f.world.stats.explored, 1, 'stats.explored 不重复');
        eq(explored.length, 1, 'onExplored 不重复');
        eq(f.ruins.progress, 1, 'progress 保持 1');
    });
    await test('随机计时(exploreSeconds:6)：进度按 dt/6 增长；无人不衰减；完成才发奖一次；onExplored/at/奖励；自定义 reward/presenceRadius；已探索不再发奖', () => {
        const f = ruinsFixture({ elapsed: 7.6 });
        const explored = [];
        const opts = { exploreSeconds: 6, onExplored: (info) => explored.push(info) };
        let r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 1, opts);
        close(f.ruins.progress, 1 / 6, 1e-12, '1s → progress 1/6');
        eq(r.soldiers, 3, 'soldiers=3（hero+soldier+merc；officer/worker 不计）');
        eq(r.justExplored, false, '未完成');
        eq(f.ruins.explored, false, 'explored=false');
        deepEq(f.world.resources, { gold: 5, stone: 7 }, '未完成不发奖');
        r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 0.5, opts);
        close(f.ruins.progress, 0.25, 1e-12, '再 .5s → 1/6+1/12=.25');
        // 英雄离开；soldier/merc 也移到范围外，无人在场。
        f.hero.x = 1000; f.hero.y = 1000; f.soldier.x = 1000; f.soldier.y = 1000; f.merc.x = 1000; f.merc.y = 1000;
        r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 2, opts);
        eq(r.soldiers, 0, '无人 → soldiers=0');
        close(f.ruins.progress, 0.25, 1e-12, '无人时进度不衰减/不清零');
        eq(f.ruins.explored, false, '未完成');
        // 英雄回来；再推进 5s → 总 6.5s → 完成。
        f.hero.x = 100; f.hero.y = 100;
        r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 5, opts);
        eq(f.ruins.explored, true, '累计 6.5s → 完成');
        eq(f.ruins.team, 'player', 'team=player');
        eq(f.ruins.progress, 1, 'progress=1');
        eq(f.ruins.at, 8, 'at=Math.round(7.6)=8');
        deepEq(f.world.resources, { gold: 65, stone: 37 }, '完成奖励 +60/+30');
        eq(f.world.economy.treasureGold, 60, 'treasureGold=60');
        eq(f.world.economy.treasureStone, 30, 'treasureStone=30');
        eq(f.world.stats.explored, 1, 'stats.explored=1');
        deepEq(explored, [{ soldiers: 1 }], 'onExplored 1 次 {soldiers:1}');
        eq(r.justExplored, true, 'justExplored=true');
        // 再调：已探索，不重复奖励。
        f.hero.x = 100; f.hero.y = 100;
        r = ruinsCore.stepRuinsProgress(f.world, f.ruins, 1, opts);
        eq(r.justExplored, false, '已探索不再 justExplored');
        deepEq(f.world.resources, { gold: 65, stone: 37 }, '已探索不重复奖励');
        eq(f.world.stats.explored, 1, 'stats.explored 不重复');
        eq(explored.length, 1, 'onExplored 不重复');
        // 自定义 reward/presenceRadius：soldier 在 70px；radius 30 不计；radius 80 计；exploreSeconds 0 瞬发；自定义奖励 11/13。
        const c = ruinsFixture({ elapsed: 3.2 });
        c.hero.x = 1000; c.hero.y = 1000; c.worker.x = 1000; c.worker.y = 1000; c.officer.x = 1000; c.officer.y = 1000;
        c.soldier.x = 100 + 70; c.soldier.y = 100; c.merc.x = 1000; c.merc.y = 1000;
        let rr = ruinsCore.stepRuinsProgress(c.world, c.ruins, 1, { presenceRadius: 30, exploreSeconds: 0, reward: { gold: 11, stone: 13 } });
        eq(rr.soldiers, 0, 'presenceRadius:30 → soldier 70px 不计');
        eq(c.ruins.explored, false, '不探索');
        rr = ruinsCore.stepRuinsProgress(c.world, c.ruins, 1, { presenceRadius: 80, exploreSeconds: 0, reward: { gold: 11, stone: 13 } });
        eq(rr.soldiers, 1, 'presenceRadius:80 → soldier 70px 计入');
        eq(rr.justExplored, true, 'exploreSeconds:0 瞬发');
        deepEq(c.world.resources, { gold: 16, stone: 20 }, '自定义奖励 +11/+13');
        eq(c.world.economy.treasureGold, 11, 'treasureGold=11');
        eq(c.world.economy.treasureStone, 13, 'treasureStone=13');
        c.world.resources.gold += 1; // 已探索后再调不重复
        ruinsCore.stepRuinsProgress(c.world, c.ruins, 1, { presenceRadius: 80, exploreSeconds: 0, reward: { gold: 11, stone: 13 } });
        eq(c.world.resources.gold, 17, '已探索后不再加奖励');
    });
}

// =========================================================================
// E. 两模式真实占点/遗迹（固定位置/兵力；真实 updateCampaign / updateRandomBattle）
// =========================================================================
// 战役定向夹具：保留真实单位对象池；清空 allies（按需放回）；保留 officer/hero；资源归零避免 AI 干扰；
// 取一个真实 enemy 供失守/边界用（stun 冻结，stunRemaining=999）。
function campaignRig() {
    const raw = newCampaignWorld(makeP());
    const enemy = takeEnemy(raw);
    const w = quietCampaign(raw);
    const { combat, workers } = takeAllies(w);
    Object.assign(w.resources, { gold: 0, wood: 0, stone: 0, food: 0 });
    w.elapsed = 0;
    w.hero.down = false; w.hero.health = w.hero.maxHealth;
    w.objective.heldSeconds = 0;
    w.waves.startedAt = null;
    return { w, combat, workers, enemy, officer: w.officer };
}
function randomRig() {
    const raw = newRandomWorld(makeP());
    const enemy = takeEnemy(raw);
    const w = quietRandom(raw);
    const { combat, workers } = takeAllies(w);
    Object.assign(w.resources, { gold: 0, wood: 0, stone: 0, food: 0 });
    w.elapsed = 0;
    w.hero.down = false; w.hero.health = w.hero.maxHealth;
    return { w, combat, workers, enemy, officer: w.officer };
}
function pushCampaignFighters(rig, x, y, count = 2) {
    const units = [rig.combat[0], rig.combat[1]].slice(0, count).filter(Boolean);
    for (const u of units) rig.w.allies.push(placeUnit(u, x, y));
    return units;
}
async function runRealCaptureTests() {
    section('E1. 战役矿点真实 updateCampaign：在场口径/成长/enemyInclusive(<)/失守归敌/heldSeconds/波次启动/文案日志');
    await test('战役矿点：英雄+2战斗友军=3（officer/工人不计）→ capture=.1*.08*3；garrison/contested；敌兵正好 180 不计、179 计入使成长停滞；失守归敌且 heldSeconds 清零', () => {
        const rig = campaignRig();
        const { w, combat, workers, enemy, officer } = rig;
        const mine = findPoint(w, 'mine');
        assert(mine, '真实战役世界应有矿点');
        placeHero(w, mine.x, mine.y);
        const fighters = pushCampaignFighters(rig, mine.x, mine.y, 2);
        const worker = placeUnit(workers[0], mine.x, mine.y);
        w.allies.push(worker);
        placeOfficer(w, mine.x, mine.y);
        mine.team = 'neutral'; mine.capture = 0; mine.garrison = 0; mine.contested = false;
        w.objective.heldSeconds = 0;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
        close(mine.capture, 0.1 * 0.08 * 3, 1e-9, '矿点 0.1s：capture=.1*.08*min(3,3)=.024（hero+2 战斗友军；worker/officer 不计）');
        eq(mine.garrison, 3, 'mine.garrison=3');
        eq(mine.contested, false, 'mine.contested=false');
        eq(mine.team, 'neutral', '未满仍 neutral');
        eq(fighters.length, 2, '2 个真实战斗友军');
        // enemyInclusive:false —— 敌兵正好在 180 不计；移到 179 计入并阻止成长。
        placeEnemy(w, enemy, mine.x + 180, mine.y);
        mine.capture = 0; mine.team = 'neutral'; mine.contested = false;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
        close(mine.capture, 0.05 * 0.08 * 3, 1e-9, '敌兵在正 180：enemyInclusive false → 不计，仍按 3 人成长 .012');
        eq(mine.contested, false, '正 180 不计 → contested=false');
        const before = mine.capture;
        enemy.x = mine.x + 179;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
        eq(mine.contested, true, '敌兵在 179 → 计入，contested=true');
        close(mine.capture, before, 1e-9, '敌兵在场（有己方）→ 中立不成长，capture 保持');
        eq(mine.team, 'neutral', '仍 neutral');
        // 失守：己方持有、无己方在场、1 敌兵；capture .01 在 .2s 内衰减到 0 → team=enemy。
        w.allies.length = 0;
        placeHero(w, 100, 100);
        placeOfficer(w, 100, 100);
        placeEnemy(w, enemy, mine.x + 50, mine.y);
        mine.team = 'player'; mine.capture = 0.01;
        w.objective.heldSeconds = 5;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.2);
        eq(mine.team, 'enemy', '矿点失守归敌（lossTeam:enemy）');
        eq(mine.capture, 0, '失守后 capture=0');
        eq(w.objective.heldSeconds, 0, '失守 heldSeconds 清零');
        assert((w.log || []).some((l) => /银脉矿点失守/.test(l.text || '')), '日志应有“银脉矿点失守”');
    });
    await test('战役矿点：heldSeconds 按 tick 累加（英雄+战斗友军在点）；占领当 tick 归 0 并启动第一波（startedAt/nextAt），后续同帧继续累加', () => {
        // heldSeconds 累加：.1s → 3 tick × .1/3 = .1。
        {
            const rig = campaignRig();
            const { w } = rig;
            const mine = findPoint(w, 'mine');
            placeHero(w, mine.x, mine.y);
            pushCampaignFighters(rig, mine.x, mine.y, 1);
            placeOfficer(w, 100, 100);
            mine.team = 'player'; mine.capture = 1; mine.contested = false;
            w.objective.type = 'capture'; w.objective.seconds = 90; w.objective.heldSeconds = 0;
            campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
            close(w.objective.heldSeconds, 0.1, 1e-9, 'heldSeconds 累加 .1（hero+soldier 在矿点，无敌军）');
            eq(mine.garrison, 2, 'garrison=2（hero+soldier）');
        }
        // 占领启动波次：capture .999 → 第一 tick 占领；startedAt=当时 elapsed；nextAt=startedAt+at[0]；
        // onCaptured 先归 0，同一次 updateCampaign 的后续 tick 继续累加 heldSeconds。
        {
            const rig = campaignRig();
            const { w } = rig;
            const mine = findPoint(w, 'mine');
            const at0 = w.level.waves.at[0];
            assert(Number.isFinite(at0), '关卡应有首波时间');
            placeHero(w, mine.x, mine.y);
            pushCampaignFighters(rig, mine.x, mine.y, 2);
            w.allies.push(placeUnit(rig.workers[0], mine.x, mine.y)); // 工人不计
            placeOfficer(w, mine.x, mine.y); // officer 不计
            mine.team = 'neutral'; mine.capture = 0.999; mine.contested = false;
            w.elapsed = 10;
            w.objective.type = 'capture'; w.objective.heldSeconds = 0;
            w.waves.startedAt = null; w.waves.nextAt = Infinity;
            campaign.updateCampaign(w, BATTLE_CONFIG, 0.2);
            eq(mine.team, 'player', '占领成功：team=player');
            eq(mine.capture, 1, 'capture=1');
            eq(mine.contested, false, 'contested=false');
            const sub = 0.2 / 6;
            assert(w.waves.startedAt !== null && Math.abs(w.waves.startedAt - (10 + sub)) < 1e-9, 'waves.startedAt=占领 tick 的 elapsed（10+0.2/6），实际 ' + w.waves.startedAt);
            close(w.waves.nextAt, w.waves.startedAt + at0, 1e-9, 'waves.nextAt=startedAt+首波间隔');
            close(w.objective.heldSeconds, 0.2 - sub, 1e-9, '占领当 tick 归 0，其余 5 tick 累加（.2-.2/6）');
            assert((w.log || []).some((l) => /占领银脉矿点/.test(l.text || '')), '日志应有“占领银脉矿点”');
        }
    });
    await test('战役市场/佣兵营（updateNeutralFacilities）：英雄+2友军=3 成长 .08*3*dt；enemyInclusive false（180 不计/179 计入）；失守回中立/文案；占领文案', () => {
        for (const rule of [MARKET_RULES, MERCENARY_RULES]) {
            const rig = campaignRig();
            const { w, workers, enemy, officer } = rig;
            const point = findPoint(w, rule.kind);
            assert(point, '真实战役世界应有 ' + rule.kind);
            placeHero(w, point.x, point.y);
            pushCampaignFighters(rig, point.x, point.y, 2);
            w.allies.push(placeUnit(workers[0], point.x, point.y));
            placeOfficer(w, point.x, point.y);
            point.team = 'neutral'; point.capture = 0; point.garrison = 0; point.contested = false;
            campaign.updateNeutralFacilities(w, 0.1);
            close(point.capture, 0.1 * rule.captureRate * 3, 1e-9, rule.name + '：0.1s 成长 .1*.08*3');
            eq(point.garrison, 3, rule.name + '：garrison=3（officer/worker 不计）');
            eq(point.contested, false, rule.name + '：contested=false');
            // 敌兵在正 180：enemyInclusive false → 不计，仍成长。
            placeEnemy(w, enemy, point.x + rule.captureRadius, point.y);
            const before = point.capture;
            campaign.updateNeutralFacilities(w, 0.05);
            close(point.capture, before + 0.05 * rule.captureRate * 3, 1e-9, rule.name + '：敌兵正 180 不计，仍成长');
            eq(point.contested, false, rule.name + '：正 180 contested=false');
            // 敌兵进 179：计入 → contested，成长停。
            enemy.x = point.x + rule.captureRadius - 1;
            campaign.updateNeutralFacilities(w, 0.05);
            eq(point.contested, true, rule.name + '：179 计入 contested=true');
            close(point.capture, before + 0.05 * rule.captureRate * 3, 1e-9, rule.name + '：有敌兵 → 不成长');
            // 失守回中立。
            w.allies.length = 0; placeHero(w, 100, 100); placeOfficer(w, 100, 100);
            placeEnemy(w, enemy, point.x + 50, point.y);
            point.team = 'player'; point.capture = 0.01;
            campaign.updateNeutralFacilities(w, 0.2);
            eq(point.team, 'neutral', rule.name + '：失守回 neutral');
            eq(point.capture, 0, rule.name + '：失守 capture=0');
            eq(w.feedback, rule.name + '失守，回到中立状态。', rule.name + '：失守文案');
            assert((w.log || []).some((l) => l.text === rule.name + '失守'), rule.name + '：失守日志');
            // 占领。
            w.enemies.length = 0; w.allies.length = 0;
            point.team = 'neutral'; point.capture = 0.999; point.garrison = 0; point.contested = false;
            placeHero(w, point.x, point.y); placeOfficer(w, 100, 100);
            campaign.updateNeutralFacilities(w, 0.2);
            eq(point.team, 'player', rule.name + '：占领 team=player');
            eq(point.capture, 1, rule.name + '：capture=1');
            eq(point.garrison, 1, rule.name + '：英雄独自占点 garrison=1');
            eq(w.feedback, rule.name + '已占领：' + rule.brief + '。', rule.name + '：占领文案');
            assert((w.log || []).some((l) => l.text === '占领' + rule.name), rule.name + '：占领日志');
        }
    });
    await test('战役林场/关隘（updateLumber/updatePass）：英雄+2友军=3 成长 .08*3*dt；track:false 不写 garrison/contested；enemyInclusive true（180 计入/181 不计）；中立/己方均不衰减；占领文案与 info', () => {
        for (const [kind, rule, infoKey] of [['lumberCamp', LUMBER_RULES, 'lumberInfo'], ['pass', PASS_RULES, 'passInfo']]) {
            // 成长 + track:false + info。
            {
                const rig = campaignRig();
                const { w, workers } = rig;
                const point = findPoint(w, kind);
                assert(point, '真实战役世界应有 ' + kind);
                placeHero(w, point.x, point.y);
                pushCampaignFighters(rig, point.x, point.y, 2);
                w.allies.push(placeUnit(workers[0], point.x, point.y));
                placeOfficer(w, point.x, point.y);
                point.team = 'neutral'; point.capture = 0; point.garrison = 77; point.contested = true;
                campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
                close(point.capture, 0.1 * rule.captureRate * 3, 1e-9, kind + '：占位 0.1s → capture=.1*.08*3（track:false 但成长照旧）');
                eq(point.garrison, 77, kind + '：track:false → 不覆盖 garrison（保持哨兵 77）');
                eq(point.contested, true, kind + '：track:false → 不覆盖 contested（保持哨兵 true）');
                const info = w[infoKey];
                assert(info, kind + '：应生成 ' + infoKey);
                eq(info.state, 'neutral', kind + '：info.state=neutral');
                eq(info.allies, 3, kind + '：info.allies=3（officer/工人不计）');
                eq(info.enemies, 0, kind + '：info.enemies=0');
                eq(info.progress, 2, kind + '：info.progress=floor(.024*100)=2');
            }
            // 敌兵正好在半径：enemyInclusive true → 计入，不成长；移出 1px → 成长。
            {
                const rig = campaignRig();
                const { w, enemy } = rig;
                const point = findPoint(w, kind);
                placeHero(w, point.x, point.y);
                pushCampaignFighters(rig, point.x, point.y, 2);
                placeOfficer(w, 100, 100);
                placeEnemy(w, enemy, point.x + rule.captureRadius, point.y);
                point.team = 'neutral'; point.capture = 0;
                campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
                eq(w[infoKey].enemies, 1, kind + '：敌兵正 180 计入（enemyInclusive true）');
                close(point.capture, 0, 1e-12, kind + '：有敌兵 → 不成长');
                enemy.x = point.x + rule.captureRadius + 1;
                campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
                eq(w[infoKey].enemies, 0, kind + '：敌兵 181 不计');
                close(point.capture, 0.1 * rule.captureRate * 3, 1e-9, kind + '：敌兵移出 → 开始成长 .024');
            }
            // 中立不衰减（neutralDecay:false）：capture .5，无己方无敌军，不涨不落。
            {
                const rig = campaignRig();
                const { w } = rig;
                const point = findPoint(w, kind);
                placeHero(w, 100, 100); placeOfficer(w, 100, 100);
                w.allies.length = 0;
                point.team = 'neutral'; point.capture = 0.5;
                campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
                close(point.capture, 0.5, 1e-12, kind + '：中立无己方 → 不衰减（neutralDecay:false）');
            }
            // 己方持有 + 敌兵在场 + 无己方：不衰减/不失守（ownedDecay:false）。
            {
                const rig = campaignRig();
                const { w, enemy } = rig;
                const point = findPoint(w, kind);
                placeHero(w, 100, 100); placeOfficer(w, 100, 100);
                w.allies.length = 0;
                placeEnemy(w, enemy, point.x + 50, point.y);
                point.team = 'player'; point.capture = 0.5;
                campaign.updateCampaign(w, BATTLE_CONFIG, 0.5);
                eq(point.team, 'player', kind + '：己方持有 + 敌兵 → 不失守（ownedDecay:false）');
                eq(point.capture, 0.5, kind + '：capture 不衰减');
                eq(w[infoKey].state, 'owned', kind + '：info.state=owned');
            }
            // 占领：capture .999 + 英雄+2友军 → team=player，文案/日志/info。
            {
                const rig = campaignRig();
                const { w } = rig;
                const point = findPoint(w, kind);
                placeHero(w, point.x, point.y);
                pushCampaignFighters(rig, point.x, point.y, 2);
                placeOfficer(w, 100, 100);
                point.team = 'neutral'; point.capture = 0.999;
                campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
                eq(point.team, 'player', kind + '：占领 team=player');
                eq(point.capture, 1, kind + '：capture=1');
                assert(w[infoKey].state === 'owned', kind + '：info.state=owned');
                assert(/已占领/.test(w[infoKey].text || ''), kind + '：info.text 应含已占领');
                const expectedLog = kind === 'lumberCamp' ? '占领河湾林场' : '占领商路关隘';
                assert((w.log || []).some((l) => l.text === expectedLog), kind + '：日志应为 ' + expectedLog);
                const expectedFeedback = kind === 'lumberCamp'
                    ? '林场已占领：每趟背回的木料 +25%，仍要工人真砍真背。'
                    : '商路关隘已占领：之后出动的敌军行军速度 -20%，守城更从容。';
                eq(w.feedback, expectedFeedback, kind + '：占领 feedback 文案');
            }
        }
    });
    section('E2. 随机 mine/lumber/pass 真实 updateRandomBattle：在场口径/capturePresence/enemyInclusive(<=)/失守/capture 文案与 info');
    await test('随机矿点：英雄+2战斗友军=3（worker/officer 不计）→ capture=.05*.08*3；敌兵正 180 计入（<=）→ 停滞；移出 181 → 成长；失守回中立与日志', () => {
        const rig = randomRig();
        const { w, workers, enemy, officer } = rig;
        const mine = findPoint(w, 'mine');
        assert(mine, '随机真实世界应有矿点');
        placeHero(w, mine.x, mine.y);
        pushCampaignFighters(rig, mine.x, mine.y, 2);
        w.allies.push(placeUnit(workers[0], mine.x, mine.y));
        placeOfficer(w, mine.x, mine.y);
        mine.team = 'neutral'; mine.capture = 0; mine.garrison = 0; mine.contested = false;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        close(mine.capture, 0.05 * 0.08 * 3, 1e-9, '随机矿点：单步 0.05 → capture=.05*.08*3=.012（hero+2 战斗友军；worker/officer 不计）');
        eq(mine.garrison, 3, '随机矿点 garrison=3');
        eq(mine.contested, false, '随机矿点 contested=false');
        // 敌兵正好在 180：enemyInclusive true → 计入，停滞。
        placeEnemy(w, enemy, mine.x + 180, mine.y);
        const before = mine.capture;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        eq(mine.contested, true, '随机矿点：敌兵正 180 计入（enemyInclusive true）');
        close(mine.capture, before, 1e-9, '随机矿点：有敌兵 → 不成长');
        enemy.x = mine.x + 181;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        eq(mine.contested, false, '随机矿点：敌兵 181 不计');
        close(mine.capture, before + 0.05 * 0.08 * 3, 1e-9, '随机矿点：敌兵移出 181 → 再成长 .012');
        // 失守：己方持有、无己方、1 敌兵；.2s（4×.05）内 .01 衰减到 0。
        w.allies.length = 0; placeHero(w, 100, 100); placeOfficer(w, 100, 100);
        placeEnemy(w, enemy, mine.x + 50, mine.y);
        mine.team = 'player'; mine.capture = 0.01;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.2);
        eq(mine.team, 'neutral', '随机矿点失守回 neutral（lossTeam:neutral）');
        eq(mine.capture, 0, '随机矿点失守 capture=0');
        assert((w.log || []).some((l) => /失守/.test(l.text || '')), '随机矿点失守日志');
    });
    await test('随机 mine/lumber/pass 占领：英雄独自在点、capture .999 → team=player/capture=1/garrison=1/contested=false；文案按点位（含关隘视野/减速后缀）与日志', () => {
        const cases = [
            ['mine', '工人会来这里采金', '已占领：工人会来这里采金。'],
            ['lumberCamp', '工人会来这里伐木', '已占领：工人会来这里伐木。'],
            ['pass', '工人会来这里收粮', '已占领：工人会来这里收粮，视野外扩且敌军行军变慢。'],
        ];
        for (const [kind, gain, suffix] of cases) {
            const rig = randomRig();
            const { w, officer } = rig;
            const point = findPoint(w, kind);
            assert(point, '随机真实世界应有 ' + kind);
            placeHero(w, point.x, point.y);
            placeOfficer(w, 100, 100);
            point.team = 'neutral'; point.capture = 0.999; point.garrison = 0; point.contested = true;
            randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
            eq(point.team, 'player', '随机 ' + kind + '：team=player');
            eq(point.capture, 1, '随机 ' + kind + '：capture=1');
            eq(point.garrison, 1, '随机 ' + kind + '：garrison=1（英雄独自占点；officer 不计）');
            eq(point.contested, false, '随机 ' + kind + '：contested=false');
            eq(w.feedback, point.name + suffix, '随机 ' + kind + '：feedback 文案');
            assert((w.log || []).some((l) => l.text === '占领' + point.name), '随机 ' + kind + '：占领日志');
            assert(String(gain).length > 0, '文案片段占位');
        }
    });
    section('E3. 两模式真实遗迹 update：战役瞬发/随机 6s；officer/工人不计、英雄可独自、一次性奖励与 info');
    await test('战役真实 update：仅 officer+worker 在遗迹不探索；英雄到点立即探索（+60/+30、treasure、explored、feedback/log/info）；移走英雄后 soldiers=0 且不重复奖励', () => {
        const { w, workers, officer } = campaignRig();
        const ruins = w.ruins;
        assert(ruins, '真实战役世界应有遗迹');
        const worker = placeUnit(workers[0], ruins.x, ruins.y);
        w.allies.push(worker);
        placeOfficer(w, ruins.x, ruins.y);
        placeHero(w, 100, 100);
        ruins.explored = false; ruins.team = 'neutral'; ruins.progress = 0; ruins.soldiers = 0;
        w.economy.treasureGold = 0; w.economy.treasureStone = 0; w.stats.explored = 0;
        w.resources.gold = 0; w.resources.stone = 0;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(ruins.soldiers, 0, '战役遗迹：仅 officer+worker → soldiers=0');
        eq(ruins.explored, false, '战役遗迹：仅 officer+worker 不探索');
        deepEq([w.resources.gold, w.resources.stone], [0, 0], '未探索资源不变');
        // 英雄到遗迹。
        placeHero(w, ruins.x, ruins.y);
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(ruins.soldiers, 1, '战役遗迹：仅英雄在点 → soldiers=1（officer/worker 不计）');
        eq(ruins.explored, true, '战役遗迹：英雄独自立即探索（exploreSeconds:0）');
        eq(ruins.team, 'player', 'team=player');
        eq(ruins.progress, 1, 'progress=1（新附加字段）');
        eq(w.resources.gold, 60, '资源 +60 金');
        eq(w.resources.stone, 30, '资源 +30 石');
        eq(w.economy.treasureGold, 60, 'treasureGold=60');
        eq(w.economy.treasureStone, 30, 'treasureStone=30');
        eq(w.stats.explored, 1, 'stats.explored=1');
        eq(w.ruinsInfo.state, 'explored', 'ruinsInfo.state=explored');
        eq(w.ruinsInfo.soldiers, 1, 'ruinsInfo.soldiers=1');
        assert(/已探明/.test(w.ruinsInfo.text || ''), 'ruinsInfo.text 已探明');
        assert((w.log || []).some((l) => /探索商路遗迹：得金 60、石 30/.test(l.text || '')), '探索日志');
        // 英雄移走；已探索仍刷新 soldiers，不重复奖励。
        placeHero(w, 100, 100); placeOfficer(w, 100, 100);
        w.allies.length = 0;
        campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(ruins.soldiers, 0, '已探索英雄移走 → soldiers 刷新 0');
        eq(ruins.explored, true, '保持 explored');
        eq(w.resources.gold, 60, '不重复奖励（金）');
        eq(w.resources.stone, 30, '不重复奖励（石）');
        eq(w.stats.explored, 1, 'stats.explored 不重复');
        eq(w.economy.treasureGold, 60, 'treasureGold 不重复');
    });
    await test('随机真实 update：仅 officer+worker 在遗迹不涨进度；英雄在点 6s 计时（.5s→进度 .5/6）；离点不衰减；累计满 6s 才探索并发奖一次；之后不重复', () => {
        const { w, workers, officer } = randomRig();
        const ruins = w.ruins;
        assert(ruins, '随机真实世界应有遗迹');
        const worker = placeUnit(workers[0], ruins.x, ruins.y);
        w.allies.push(worker);
        placeOfficer(w, ruins.x, ruins.y);
        placeHero(w, 100, 100);
        ruins.explored = false; ruins.team = 'neutral'; ruins.progress = 0; ruins.soldiers = 0;
        w.economy.treasureGold = 0; w.economy.treasureStone = 0; w.stats.explored = 0;
        w.resources.gold = 0; w.resources.stone = 0;
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(ruins.soldiers, 0, '随机遗迹：仅 officer+worker → soldiers=0');
        eq(ruins.progress, 0, '随机遗迹：仅 officer+worker 进度不涨');
        eq(ruins.explored, false, '随机遗迹：不探索');
        // 英雄到点 0.5s → 进度 .5/6。
        placeHero(w, ruins.x, ruins.y);
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(ruins.soldiers, 1, '随机遗迹：英雄到点 → soldiers=1');
        close(ruins.progress, 0.5 / RANDOM_BATTLE.ruins.exploreSeconds, 1e-9, '随机遗迹：0.5s → 进度 .5/6');
        eq(ruins.explored, false, '未满 6s 不探索');
        deepEq([w.resources.gold, w.resources.stone], [0, 0], '未探索不发奖');
        // 英雄离开 0.5s → 不衰减/不清零。
        placeHero(w, 100, 100);
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(ruins.soldiers, 0, '随机遗迹：英雄离开 → soldiers=0');
        close(ruins.progress, 0.5 / RANDOM_BATTLE.ruins.exploreSeconds, 1e-9, '随机遗迹：离点进度不衰减');
        // 英雄回来；再推进 5.5s（11×0.5s）→ 总 6s：进度到 1；浮点最后一位若仍差一 tick，再补 0.5s 完成。
        placeHero(w, ruins.x, ruins.y);
        for (let i = 0; i < 11; i++) randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        close(ruins.progress, 1, 1e-9, '随机遗迹：累计 6s 进度到 1（浮点边界）');
        if (!ruins.explored) randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(ruins.explored, true, '随机遗迹：累计满 6s（含浮点补齐 tick）→ explored');
        eq(ruins.progress, 1, 'progress=1');
        eq(ruins.team, 'player', 'team=player');
        eq(w.resources.gold, 60, '完成奖励 +60 金');
        eq(w.resources.stone, 30, '完成奖励 +30 石');
        eq(w.economy.treasureGold, 60, 'treasureGold=60');
        eq(w.economy.treasureStone, 30, 'treasureStone=30');
        eq(w.stats.explored, 1, 'stats.explored=1');
        eq(w.ruinsInfo.state, 'explored', 'ruinsInfo.state=explored');
        assert(/已探明/.test(w.ruinsInfo.text || ''), 'ruinsInfo.text 已探明');
        assert((w.log || []).some((l) => /探索商路遗迹：得金 60、石 30/.test(l.text || '')), '探索日志');
        // 再跑不重复。
        randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(w.resources.gold, 60, '已探索不重复奖励（金）');
        eq(w.resources.stone, 30, '已探索不重复奖励（石）');
        eq(w.stats.explored, 1, 'stats.explored 不重复');
    });
}

// =========================================================================
// G. 3C 固定种子真实对局基线（内嵌 pre 摘要；不依赖 temp/临时探针）
// =========================================================================
// 场景=lead 3C 探针（scripts/_tmp_3c_probe.mjs，本测试不读取它）：
//   Math.random 固定 0x9e3779b9 的 mulberry 序列；随机 seed 77777 的真实 4敌/2盟世界 + 英雄战斗 + 真实 update 120s；
//   战役 borderlands 关卡 2 真实世界 + heroCombat + 真实 update 120s；30/60/120s 快照（结构与探针逐字段一致）。
// 3C pre 基线 %TEMP%\tieguan-3c-pre.json（24,230 bytes，SHA256 3FB95E45C1FE...）只有 stats.heals（随机=友方+敌方治疗合计；
// 战役旧已区分 heals/enemyHeals，快照仅存 heals）。按 lead 裁决 A：共享 healing 统一为 ally→heals、enemy→enemyHeals；
// 该场景随机治疗全部来自敌方医疗（runtime-random 对照：after heals=0、enemyHeals=2/2/36）。
// 2026-12-25 标签 AI 驱动后随机站位/接战变化，随机 clean hash 与治疗合计按现行快照重记；战役 hash 未变。
// 判定：
//   1) 除 stats.heals/enemyHeals 外，每个快照的规范化 hash（移除这两个键后 SHA256）必须与记录基线完全一致；
//   2) 随机：after.heals + after.enemyHeals === 记录合计（2/2/36），且 heals=0（治疗记 enemyHeals）；
//   3) 战役：after.heals === 0，enemyHeals 不影响快照。
const PRE_3C_BASELINE = {
    random: {
        t30: { cleanHash: '6ba9cc4080b2dc4c6b526ab0f6b8137965fedf9327d24d0bcc27b47a6c4c4702', heals: 2 },
        t60: { cleanHash: '3180bd22fd48068cd0f934b7681cfb76ceef3efa2a87145eeabaed61a47c3f68', heals: 2 },
        t120: { cleanHash: '34357a28e0783f0905386f5be3321c852c5fcc3007b653405ba3bf8e377f5276', heals: 36 },
    },
    campaign: {
        t30: { cleanHash: '8d64737b2662326167cd59d7c92e9a37826bc4bdc5ac7ffcc38b93addfaa147d', heals: 0 },
        t60: { cleanHash: 'c99adaf67c3f8fe018cd55f6e860ac4dfc891cdb99cf8e148fd324f5f5b5310c', heals: 0 },
        t120: { cleanHash: '107c550568494464697b336f688616ad0a8b998e5d2f1b72b7d48312bf1e1936', heals: 0 },
    },
};
// Phase4 金库默认 20% 的新基线（ratio=0 仍使用上方 PRE_3C_BASELINE 旧 hash）。
const PHASE4_RATIO20_3C_BASELINE = {
    random: {
        t30: '7b002898eae43009564cdf339834242b9981fd226301bf00cf38bf996de8c748',
        t60: 'af5a43f87560958450216084c4d6121d071e95c40915f17e44c5a9d304f0585c',
        t120: 'd45615fe8538d2b07c753f229d2efffe3e6a5367b83744469ec65be7f58ac93e',
    },
    campaign: {
        t30: 'af612dbb3157a9900d48acd756a64587d62729d2e71de38eef680ed1aece23f6',
        t60: '45527e22cf9126177015b845777bc749cfd2310e7e11558b76fb2dd1d7bd11b9',
        t120: '16b8f4ac4ce90361ccfc13f2116f7dfa689ab110cf466c5c62e00c3719982260',
    },
};
// 与 scripts/_tmp_3c_probe.mjs 的 snapRandom/snapCampaign 一致（含 enemyTargets 前 8 个、points、ruins、stats 键）。
function snap3CRandom(w) {
    const e = w.economy || {};
    return {
        elapsed: round2(w.elapsed), outcome: w.outcome || '', outcomeAge: round2(w.outcomeAge),
        resources: roundMap(w.resources || {}, ['gold', 'wood', 'stone', 'food']),
        economy: { delivered: roundMap(e, ['deliveredGold', 'deliveredWood', 'deliveredStone', 'deliveredFood']), spent: roundMap(e, ['spentGold', 'spentWood', 'spentStone', 'spentFood']), workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length },
        develop: { done: ((w.develop && w.develop.done) || []).slice(), projects: (((w.develop && w.develop.projects) || []).map((x) => ({ id: x.id, remaining: round2(x.remaining) }))) },
        training: (w.training || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        builds: (w.builds || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        points: (w.structures || []).filter((s) => ['mine', 'lumberCamp', 'pass', 'market', 'mercenaryCamp', 'spring'].includes(s.kind)).map(pointSnap3C),
        ruins: w.ruins ? { explored: Boolean(w.ruins.explored), progress: round2(w.ruins.progress), soldiers: w.ruins.soldiers || 0, team: w.ruins.team || '' } : null,
        units: {
            playerSquad: (w.allies || []).filter((u) => u.alive && u.team === 'player' && u.kind !== 'worker' && u.kind !== 'officer').length,
            workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length,
            allies: (w.allies || []).filter((u) => u.alive && u.team === 'ally').length,
            enemies: (w.enemies || []).filter((u) => u.alive).length,
        },
        stats: { kills: w.stats.kills || 0, unitsLost: w.stats.unitsLost || 0, heals: w.stats.heals || 0, explored: w.stats.explored || 0, buildingsDestroyed: w.stats.buildingsDestroyed || 0 },
        officer: w.officer ? { hp: round2(w.officer.hp), down: Boolean(w.officer.down), x: round2(w.officer.x), y: round2(w.officer.y) } : null,
        hero: { hp: round2(w.hero.health), down: Boolean(w.hero.down) },
        enemyTargets: (w.enemies || []).filter((u) => u.alive).slice(0, 8).map((u) => ({ id: u.id, targetKind: u.targetKind || '', chasing: Boolean(u.chasing), hp: round2(u.health), x: round2(u.x), y: round2(u.y) })),
    };
}
function snap3CCampaign(w) {
    const e = w.economy || {};
    return {
        elapsed: round2(w.elapsed), outcome: w.outcome || '', outcomeAge: round2(w.outcomeAge),
        resources: roundMap(w.resources || {}, ['gold', 'wood', 'stone', 'food']),
        economy: { delivered: roundMap(e, ['deliveredGold', 'deliveredWood', 'deliveredStone', 'deliveredFood']), spent: roundMap(e, ['spentGold', 'spentWood', 'spentStone', 'spentFood']), workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length },
        develop: { done: ((w.develop && w.develop.done) || []).slice(), projects: (((w.develop && w.develop.projects) || []).map((x) => ({ id: x.id, remaining: round2(x.remaining) }))) },
        training: (w.training || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        localRecruit: (w.localRecruit || []).map((x) => ({ kind: x.kind, remaining: round2(x.remaining) })),
        points: (w.structures || []).filter((s) => ['mine', 'lumberCamp', 'pass', 'market', 'mercenaryCamp', 'spring'].includes(s.kind)).map(pointSnap3C),
        ruins: w.ruins ? { explored: Boolean(w.ruins.explored), progress: round2(w.ruins.progress), soldiers: w.ruins.soldiers || 0, team: w.ruins.team || '' } : null,
        units: {
            playerSquad: (w.allies || []).filter((u) => u.alive && u.team === 'player' && u.kind !== 'worker' && u.kind !== 'officer').length,
            workers: (w.allies || []).filter((u) => u.alive && u.kind === 'worker').length,
            mercs: (w.allies || []).filter((u) => u.alive && u.merc).length,
            enemies: (w.enemies || []).filter((u) => u.alive).length,
        },
        stats: { trained: w.stats.trained || 0, lost: w.stats.lost || 0, heals: w.stats.heals || 0, explored: w.stats.explored || 0, kills: w.combat.kills || 0 },
        objective: { type: w.objective && w.objective.type, done: Boolean(w.objective && w.objective.done), heldSeconds: round2(w.objective && w.objective.heldSeconds), progress: round2(w.objective && w.objective.progress) },
        officer: w.officer ? { hp: round2(w.officer.hp), down: Boolean(w.officer.down), x: round2(w.officer.x), y: round2(w.officer.y) } : null,
        hero: { hp: round2(w.hero.health), down: Boolean(w.hero.down) },
        enemyTargets: (w.enemies || []).filter((u) => u.alive).slice(0, 8).map((u) => ({ id: u.id, targetKind: u.targetKind || '', chasing: Boolean(u.chasing), hp: round2(u.health), x: round2(u.x), y: round2(u.y) })),
    };
}
function pointSnap3C(s) {
    return { id: s.id, kind: s.kind, team: s.team, alive: s.alive, capture: round2(s.capture), garrison: s.garrison || 0, contested: Boolean(s.contested) };
}
function clean3CHash(snap) {
    const clean = JSON.parse(JSON.stringify(snap));
    delete clean.stats.heals;
    delete clean.stats.enemyHeals;
    return createHash('sha256').update(JSON.stringify(clean)).digest('hex');
}
async function runFixedSeedProbeTests() {
    section('G. 3C 固定种子真实 120s 基线：除 random.stats.heals 拆分外全字段一致；random heals+enemyHeals==基线合计；campaign heals 保持');
    await test('固定种子 120s（heroCombat+真实 update，随机+战役）：规范化快照 hash 与基线全一致；随机 heals/enemyHeals 总量守恒（2/2/36）；战役 heals=0', () => {
        const originalRandom = Math.random;
        let seed = 0x9e3779b9;
        Math.random = () => {
            seed |= 0; seed = seed + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
        let probes;
        try {
            const p = probeP();
            const options = { enemies: 4, allies: 2 };
            const rw = randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generateRandomBattleMap(77777, options).map);
            setVaultRatio(rw, 0); // 旧共享内核基线：金库不拆分（与 3C pre 快照同口径）
            const map = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
            map.images = {};
            const cw = campaign.createCampaignWorld(BATTLE_CONFIG, p, 2, map);
            setVaultRatio(cw, 0);
            const out = { random: {}, campaign: {} };
            const enemyHeals = { random: {}, campaign: {} };
            const times = [600, 1200, 2400];
            for (let i = 1; i <= 2400; i++) {
                heroCombat.updateHeroCombat(rw, {}, BATTLE_CONFIG, 0.05);
                randomBattle.updateRandomBattle(rw, BATTLE_CONFIG, 0.05);
                if (times.includes(i)) {
                    const key = 't' + Math.round(i * 0.05);
                    out.random[key] = snap3CRandom(rw);
                    enemyHeals.random[key] = rw.stats.enemyHeals || 0;
                }
            }
            for (let i = 1; i <= 2400; i++) {
                heroCombat.updateHeroCombat(cw, {}, BATTLE_CONFIG, 0.05);
                campaign.updateCampaign(cw, BATTLE_CONFIG, 0.05);
                if (times.includes(i)) {
                    const key = 't' + Math.round(i * 0.05);
                    out.campaign[key] = snap3CCampaign(cw);
                    enemyHeals.campaign[key] = cw.stats.enemyHeals || 0;
                }
            }
            probes = { out, enemyHeals };
        } finally {
            Math.random = originalRandom;
        }
        const { out, enemyHeals } = probes;
        for (const mode of ['random', 'campaign']) {
            for (const key of ['t30', 't60', 't120']) {
                const snap = out[mode][key];
                const expected = PRE_3C_BASELINE[mode][key];
                assert(snap, mode + ' ' + key + ' 快照存在');
                eq(clean3CHash(snap), expected.cleanHash, mode + ' ' + key + '：除 stats.heals/enemyHeals 外全部字段与 3C 基线一致（规范化 hash）');
                const heals = snap.stats.heals || 0;
                const enemy = enemyHeals[mode][key] || 0;
                if (mode === 'random') {
                    eq(heals + enemy, expected.heals, 'random ' + key + '：after.heals(' + heals + ')+enemyHeals(' + enemy + ')=基线合计(' + expected.heals + ')（统计键拆分总量守恒）');
                    assert(heals <= expected.heals && enemy >= 0, 'random ' + key + '：heals 不增、enemyHeals 非负');
                } else {
                    eq(heals, expected.heals, 'campaign ' + key + '：heals 保持基线（' + expected.heals + '；敌方治疗旧已记 enemyHeals）');
                }
            }
        }
    });
    await test('Phase4 ratio=20 新固定种子基线：默认金库 20% 下 clean hash 与 Phase4 记录一致；random heals/enemyHeals 守恒、campaign heals=0', () => {
        const originalRandom = Math.random;
        let seed = 0x9e3779b9;
        Math.random = () => {
            seed |= 0; seed = seed + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
        let probes;
        try {
            const p = probeP();
            const options = { enemies: 4, allies: 2 };
            const rw = randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generateRandomBattleMap(77777, options).map);
            setVaultRatio(rw, 0.2);
            const map = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
            map.images = {};
            const cw = campaign.createCampaignWorld(BATTLE_CONFIG, p, 2, map);
            setVaultRatio(cw, 0.2);
            const out = { random: {}, campaign: {} };
            const enemyHeals = { random: {}, campaign: {} };
            const times = [600, 1200, 2400];
            for (let i = 1; i <= 2400; i++) {
                heroCombat.updateHeroCombat(rw, {}, BATTLE_CONFIG, 0.05);
                randomBattle.updateRandomBattle(rw, BATTLE_CONFIG, 0.05);
                if (times.includes(i)) {
                    const key = 't' + Math.round(i * 0.05);
                    out.random[key] = snap3CRandom(rw);
                    enemyHeals.random[key] = rw.stats.enemyHeals || 0;
                }
            }
            for (let i = 1; i <= 2400; i++) {
                heroCombat.updateHeroCombat(cw, {}, BATTLE_CONFIG, 0.05);
                campaign.updateCampaign(cw, BATTLE_CONFIG, 0.05);
                if (times.includes(i)) {
                    const key = 't' + Math.round(i * 0.05);
                    out.campaign[key] = snap3CCampaign(cw);
                    enemyHeals.campaign[key] = cw.stats.enemyHeals || 0;
                }
            }
            probes = { out, enemyHeals };
        } finally {
            Math.random = originalRandom;
        }
        const { out, enemyHeals } = probes;
        for (const mode of ['random', 'campaign']) {
            for (const key of ['t30', 't60', 't120']) {
                const snap = out[mode][key];
                const expected = PRE_3C_BASELINE[mode][key];
                const heals = snap.stats.heals || 0;
                const enemy = enemyHeals[mode][key] || 0;
                eq(clean3CHash(snap), PHASE4_RATIO20_3C_BASELINE[mode][key], mode + ' ' + key + '：ratio20 新 clean hash 与 Phase4 记录一致');
                if (mode === 'random') {
                    eq(heals + enemy, expected.heals, 'random ' + key + '：ratio20 heals+enemyHeals=基线合计（总量守恒）');
                    eq(heals, 0, 'ratio20 random ' + key + '：heals 应为 0（敌方治疗记 enemyHeals）');
                } else {
                    eq(heals, expected.heals, 'ratio20 campaign ' + key + '：heals 保持基线（0）');
                }
            }
        }
    });
}

// =========================================================================
// H. 静态接入 + 双模式冒烟
// =========================================================================
function topFnBody(src, signature) {
    const start = src.indexOf(signature);
    assert(start >= 0, '应能定位函数：' + signature);
    const rest = src.slice(start + signature.length);
    const m = rest.search(/\n(?:export\s+)?function\s+[A-Za-z_$]/);
    return src.slice(start, m >= 0 ? start + signature.length + m : src.length);
}
function assertCount(src, regex, expected, message) {
    const count = (src.match(regex) || []).length;
    eq(count, expected, message + '（实际 ' + count + '）');
}
async function runStaticAndSmokeTests() {
    section('H. 静态接入矩阵（共享循环/薄包装/无本地循环与复制）+ 双模式真实 10s 冒烟');
    await test('静态：battleLoop/healing/captureCore/ruinsCore 入口；campaign 用共享循环/医疗/占点/遗迹且无旧循环/本地选择；随机薄包装转发且无独立遍历体；两模式无 capturePresence/healableUnits 本地直调', () => {
        const loopSrc = readSource('src/systems/battleLoop.js');
        const healSrc = readSource('src/systems/healing.js');
        const capSrc = readSource('src/systems/captureCore.js');
        const ruinSrc = readSource('src/systems/ruinsCore.js');
        const campSrc = readSource('src/systems/campaign.js');
        const randomSrc = readSource('src/systems/randomBattle.js');
        // 共享模块
        assert(/export function runBattleLoop\(world, dt, options = \{\}, step\)/.test(loopSrc), 'battleLoop 导出 runBattleLoop');
        assert(/export function stepAllyUnits\(world, dt, \{ stepUnit, include, after \} = \{\}\)/.test(loopSrc), 'battleLoop 导出 stepAllyUnits');
        assert(/export function stepEnemyUnits\(world, dt, \{ stepUnit, include, after \} = \{\}\)/.test(loopSrc), 'battleLoop 导出 stepEnemyUnits');
        assert(/export function healNearby\(world, healer, dt, \{ side = 'ally', onEffect \} = \{\}\)/.test(healSrc), 'healing 导出 healNearby');
        assert(/from '\.\/battleRules\.js'/.test(healSrc) && /healableUnits\(world\)/.test(healSrc), 'healing 候选走共享 healableUnits');
        assert(/fireShot\(world, healer, best, \{ style: 'mote', foe: enemySide \}\)/.test(healSrc), 'healing 走 fireShot(mote, foe=enemySide)');
        assert(/stats\.heals = \(world\.stats\.heals \|\| 0\) \+ 1/.test(healSrc) && /stats\.enemyHeals = \(world\.stats\.enemyHeals \|\| 0\) \+ 1/.test(healSrc), 'healing 统计 heals/enemyHeals 分离');
        assert(/export function stepPointCapture\(world, point, dt, options = \{\}\)/.test(capSrc), 'captureCore 导出 stepPointCapture');
        assert(/from '\.\/battleRules\.js'/.test(capSrc) && /capturePresence\(world, point\.x, point\.y, radius\)/.test(capSrc), 'captureCore 在场人数走共享 capturePresence');
        assert(/export function stepRuinsProgress\(world, ruins, dt, options = \{\}\)/.test(ruinSrc), 'ruinsCore 导出 stepRuinsProgress');
        assert(/capturePresence\(world, ruins\.x, ruins\.y, radius\)/.test(ruinSrc), 'ruinsCore 在场人数走共享 capturePresence');
        assert(/world\.stats\.explored = \(world\.stats\.explored \|\| 0\) \+ 1/.test(ruinSrc), 'ruinsCore 记 stats.explored');
        // 战役：import + 外层循环 + 共享阶段循环
        assert(/import \{ runBattleLoop, stepAllyUnits, stepEnemyUnits \} from '\.\/battleLoop\.js'/.test(campSrc), 'campaign import 共享 battleLoop');
        assert(/import \{ healNearby \} from '\.\/healing\.js'/.test(campSrc), 'campaign import healNearby');
        assert(/import \{ stepPointCapture \} from '\.\/captureCore\.js'/.test(campSrc), 'campaign import stepPointCapture');
        assert(/import \{ stepRuinsProgress \} from '\.\/ruinsCore\.js'/.test(campSrc), 'campaign import stepRuinsProgress');
        const updateCampaignBody = topFnBody(campSrc, 'export function updateCampaign(');
        assert(/runBattleLoop\(world, dt, \{ stepSeconds: 1 \/ 30, maxTicks: 120, incrementElapsed: true \}, step => \{/.test(updateCampaignBody), '战役外层 runBattleLoop 30Hz/120/elapsed');
        assert(/stepAllyUnits\(world, step, \{ stepUnit: updateAlly \}\)/.test(updateCampaignBody), '战役友军阶段调用共享 stepAllyUnits（stepUnit: updateAlly）');
        assert(/stepEnemyUnits\(world, step, \{ stepUnit: updateEnemyCampaign, include: enemy => enemy\.external \}\)/.test(updateCampaignBody), '战役敌方阶段调用共享 stepEnemyUnits（include external）');
        assert(!/for \(const ally of world\.allies\)/.test(updateCampaignBody) && !/for \(const enemy of world\.enemies\)/.test(updateCampaignBody), '战役 updateCampaign 不再保留本地 ally/enemy 循环');
        assert(/compactAlive\(world\.allies\)/.test(updateCampaignBody) && /compactAlive\(world\.enemies\)/.test(updateCampaignBody), '战役末尾 compact 仍保留');
        // 战役医疗薄包装
        const allyHealBody = topFnBody(campSrc, 'function stepAllyHeal(');
        const enemyHealBody = topFnBody(campSrc, 'function stepEnemyHeal(');
        assert(/healNearby\(world, healer, dt, \{ side: 'ally', onEffect: \(target, amount\) => world\.hooks\.effect\('heal', target, 0\.5, amount\) \}\)/.test(allyHealBody), '战役 stepAllyHeal 薄包装（side ally / hooks effect）');
        assert(/healNearby\(world, healer, dt, \{ side: 'enemy', onEffect: \(target, amount\) => world\.hooks\.effect\('heal', target, 0\.5, amount\) \}\)/.test(enemyHealBody), '战役 stepEnemyHeal 薄包装（side enemy / hooks effect）');
        assert(!/bestRatio|healableUnits|stats\.heals|stats\.enemyHeals/.test(allyHealBody + enemyHealBody), '战役医疗不再保留本地选择/回血/统计');
        // 战役占点/遗迹入口与模式选项
        const captureBody = topFnBody(campSrc, 'function updateCapture(');
        assert(/stepPointCapture\(world, mine, dt, \{/.test(captureBody), '战役矿点走 stepPointCapture');
        assert(/lossTeam: 'enemy'/.test(captureBody) && /enemyInclusive: false/.test(captureBody), '矿点 lossTeam:enemy / enemyInclusive:false');
        assert(/onOwnedTick:/.test(captureBody) && /heldSeconds/.test(captureBody) && /waves\.startedAt === null/.test(captureBody) && /onCaptured:/.test(captureBody), '矿点 hooks：heldSeconds/波次启动');
        assert(/onLost:/.test(captureBody) && /银脉矿点失守/.test(captureBody), '矿点 onLost 文案/日志');
        const neutralCaptureBody = topFnBody(campSrc, 'function updateNeutralCapture(');
        assert(/stepPointCapture\(world, point, dt, \{/.test(neutralCaptureBody) && /lossTeam: 'neutral'/.test(neutralCaptureBody) && /enemyInclusive: false/.test(neutralCaptureBody), '市场/佣兵营走 stepPointCapture（neutral / enemyInclusive:false）');
        assert(/rule\.name \+ '失守，回到中立状态。'/.test(neutralCaptureBody) && /rule\.name \+ '已占领：' \+ rule\.brief/.test(neutralCaptureBody), '市场/佣兵营 hooks 文案保留');
        const lumberBody = topFnBody(campSrc, 'function updateLumber(');
        assert(/stepPointCapture\(world, camp, dt, \{/.test(lumberBody) && /ownedDecay: false/.test(lumberBody) && /neutralDecay: false/.test(lumberBody) && /track: false/.test(lumberBody) && /enemyInclusive: true/.test(lumberBody), '林场 options：ownedDecay/neutralDecay false、track false、enemyInclusive true');
        assert(/onCaptured:/.test(lumberBody) && /河湾林场/.test(lumberBody) && /lumberInfo/.test(lumberBody), '林场 onCaptured/info');
        const passBody = topFnBody(campSrc, 'function updatePass(');
        assert(/stepPointCapture\(world, pass, dt, \{/.test(passBody) && /ownedDecay: false/.test(passBody) && /neutralDecay: false/.test(passBody) && /track: false/.test(passBody) && /enemyInclusive: true/.test(passBody), '关隘 options：ownedDecay/neutralDecay false、track false、enemyInclusive true');
        assert(/onCaptured:/.test(passBody) && /商路关隘/.test(passBody) && /passInfo/.test(passBody), '关隘 onCaptured/info');
        const ruinBody = topFnBody(campSrc, 'function updateRuins(');
        assert(/stepRuinsProgress\(world, ruins, 0, \{/.test(ruinBody) && /presenceRadius: cfg\.presenceRadius/.test(ruinBody) && /exploreSeconds: 0/.test(ruinBody) && /onExplored:/.test(ruinBody), '战役遗迹走 stepRuinsProgress（exploreSeconds:0）');
        assert(/已探明/.test(ruinBody) && /ruinsInfo/.test(ruinBody), '战役遗迹反馈/info 保留');
        assertCount(campSrc, /capturePresence\(/g, 1, 'campaign 仅 updateMineInfo 保留 1 处 capturePresence');
        assert(!/healableUnits\(/.test(campSrc), 'campaign 不再直接调用 healableUnits');
        assert(!/heroNearPoint/.test(campSrc), 'campaign 无旧 heroNearPoint');
        // 随机：import + 外层循环 + 薄包装/逐单位
        assert(/import \{ runBattleLoop, stepAllyUnits as stepAllyUnitsShared, stepEnemyUnits as stepEnemyUnitsShared \} from '\.\/battleLoop\.js'/.test(randomSrc), 'randomBattle import 共享 battleLoop（别名）');
        assert(/import \{ healNearby \} from '\.\/healing\.js'/.test(randomSrc) && /import \{ stepPointCapture \} from '\.\/captureCore\.js'/.test(randomSrc) && /import \{ stepRuinsProgress \} from '\.\/ruinsCore\.js'/.test(randomSrc), 'randomBattle import healing/captureCore/ruinsCore');
        const updateRandomBody = topFnBody(randomSrc, 'export function updateRandomBattle(');
        assert(/runBattleLoop\(world, dt, \{ stepSeconds: STEP, maxDt: 0\.5 \}, step => \{/.test(updateRandomBody), '随机外层 runBattleLoop（STEP/maxDt .5）');
        const auraAt = updateRandomBody.indexOf('applyRandomAuras(world, step)');
        const officerAt = updateRandomBody.indexOf('stepRandomOfficer(world, step)');
        const allyAt = updateRandomBody.indexOf('stepAllyUnits(world, step)');
        const enemyAt = updateRandomBody.indexOf('stepEnemyUnits(world, config, step)');
        assert(auraAt > 0 && officerAt > auraAt && allyAt > officerAt && enemyAt > allyAt, '随机阶段顺序：applyRandomAuras → stepRandomOfficer → stepAllyUnits → stepEnemyUnits');
        assert(!/world\.elapsed\s*\+=/.test(updateRandomBody), '随机 updateRandomBattle 不自行增加 elapsed');
        const allyUnitBody = topFnBody(randomSrc, 'function stepRandomAllyUnit(');
        assert(/if \(!unit \|\| !unit\.alive\) return;/.test(allyUnitBody), 'stepRandomAllyUnit 跳过死亡');
        assert(/if \(isOfficer\(unit\)\) return;/.test(allyUnitBody) && /if \(unit\.kind === 'worker'\) return;/.test(allyUnitBody), 'stepRandomAllyUnit 跳过 officer/worker（逐单位适配）');
        const enemyUnitBody = topFnBody(randomSrc, 'function stepRandomEnemyUnit(');
        assert(/function stepRandomEnemyUnit\(world, enemy, dt, config\)/.test(enemyUnitBody), 'stepRandomEnemyUnit(world, enemy, dt, config) 存在');
        const allyWrapper = topFnBody(randomSrc, 'function stepAllyUnits(');
        assert(/stepAllyUnitsShared\(world, dt, \{/.test(allyWrapper) && /stepUnit: stepRandomAllyUnit/.test(allyWrapper) && /after: w => compactUnits\(w\.allies\)/.test(allyWrapper), '随机 stepAllyUnits 薄包装转发 shared（after compact）');
        assert(!/for \(/.test(allyWrapper) && !/isOfficer/.test(allyWrapper), '随机 stepAllyUnits 无独立遍历体/无 officer 分支');
        const enemyWrapper = topFnBody(randomSrc, 'function stepEnemyUnits(');
        assert(/stepEnemyUnitsShared\(world, dt, \{/.test(enemyWrapper) && /stepRandomEnemyUnit/.test(enemyWrapper) && /after: w => compactUnits\(w\.enemies\)/.test(enemyWrapper), '随机 stepEnemyUnits 薄包装转发 shared（after compact）');
        assert(!/for \(/.test(enemyWrapper), '随机 stepEnemyUnits 无独立遍历体');
        const medicBody = topFnBody(randomSrc, 'function stepMedicHeal(');
        assert(/healNearby\(world, healer, dt, \{/.test(medicBody) && /side: side === 'enemy' \? 'enemy' : 'ally'/.test(medicBody) && /spawnEffect\(world, 'heal'/.test(medicBody), '随机 stepMedicHeal 薄包装（healNearby + 飘字）');
        assert(!/bestRatio|healableUnits|healTimer\s*=|stats\.heals/.test(medicBody), '随机治疗不再保留本地选择/回血/统计');
        const pointsBody = topFnBody(randomSrc, 'function stepPoints(');
        assert(/stepPointCapture\(world, point, dt, \{/.test(pointsBody), '随机 stepPoints 走 stepPointCapture');
        assert(/radius: rule\.presenceRadius/.test(pointsBody) && /captureRate: rule\.captureRate/.test(pointsBody) && /decayRate: rule\.decayRate/.test(pointsBody), '随机点位 radius/captureRate/decayRate 取配置');
        assert(/lossTeam: 'neutral'/.test(pointsBody) && /track: true/.test(pointsBody) && /enemyInclusive: true/.test(pointsBody), '随机点位 lossTeam neutral/track true/enemyInclusive true');
        assert(/pointGainText\(point\.kind\)/.test(pointsBody) && /失守：守军被打散/.test(pointsBody), '随机点位文案/日志保留');
        assert(!/capturePresence\(|Math\.hypot\(foe\.x - point\.x|point\.team === 'player'/.test(pointsBody), '随机 stepPoints 不再有本地在场/队伍增长逻辑');
        const ruinRandomBody = topFnBody(randomSrc, 'function stepRuins(');
        assert(/stepRuinsProgress\(world, ruins, dt, \{/.test(ruinRandomBody), '随机 stepRuins 走 stepRuinsProgress');
        assert(/presenceRadius: RANDOM_BATTLE\.ruins\.presenceRadius/.test(ruinRandomBody) && /exploreSeconds: RANDOM_BATTLE\.ruins\.exploreSeconds/.test(ruinRandomBody), '随机遗迹 presenceRadius/exploreSeconds 取配置');
        assert(/onExplored:/.test(ruinRandomBody) && /商路遗迹已探明/.test(ruinRandomBody), '随机遗迹反馈/日志保留');
        assert(!/capturePresence\(|ruins\.progress\s*=|ruins\.explored\s*=/.test(ruinRandomBody), '随机 stepRuins 不再本地计数/进度/奖励');
        assert(!/healableUnits\(/.test(randomSrc) && !/capturePresence\(/.test(randomSrc), 'randomBattle.js 不再直接调用 healableUnits/capturePresence');
        // 两模式都调用共享 loop / 共享阶段（随机经薄包装）
        assert(/runBattleLoop\(/.test(campSrc) && /runBattleLoop\(/.test(randomSrc), '两模式都调用 runBattleLoop');
        assert(/stepAllyUnitsShared\(/.test(randomSrc) && /stepEnemyUnitsShared\(/.test(randomSrc), '随机包装转发共享阶段循环');
        assert(/stepAllyUnits\(world, step, \{ stepUnit: updateAlly \}\)/.test(campSrc) && /stepEnemyUnits\(world, step, \{ stepUnit: updateEnemyCampaign/.test(campSrc), '战役直接调用共享阶段循环');
    });
    await test('双模式真实 10s 冒烟（真实敌人/波次/英雄；非固定种子）：无异常、无 NaN、资源非负、officer 不在 allies、资源别名一致、outcome 状态合法', () => {
        // 随机 10s。
        {
            const w = newRandomWorld(makeP());
            let outcome = '';
            for (let i = 0; i < 200; i++) {
                heroCombat.updateHeroCombat(w, {}, BATTLE_CONFIG, 0.05);
                randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
                if (i % 40 === 0) {
                    assert(w.officer === w.roster.officer, '随机冒烟：officer 别名同对象');
                    assert(w.allies.indexOf(w.officer) === -1, '随机冒烟：officer 不在 allies');
                    assertFiniteWorld(w, '随机冒烟@' + i);
                }
                if (w.outcome) { outcome = w.outcome; break; }
            }
            assert(outcome === '' || outcome === 'victory' || outcome === 'defeat', '随机冒烟：outcome 合法，实际 ' + outcome);
            assertFiniteWorld(w, '随机冒烟结束');
            eq(w.supply, w.resources, '随机冒烟：supply/resources 仍同一库存对象');
            assert(w.allies.indexOf(w.officer) === -1, '随机冒烟结束：officer 仍不在 allies');
        }
        // 战役 10s。
        {
            const w = newCampaignWorld(makeP());
            let outcome = '';
            for (let i = 0; i < 200; i++) {
                heroCombat.updateHeroCombat(w, {}, BATTLE_CONFIG, 0.05);
                campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
                if (i % 40 === 0) {
                    assert(w.officer === w.roster.officer, '战役冒烟：officer 别名同对象');
                    assert(w.allies.indexOf(w.officer) === -1, '战役冒烟：officer 不在 allies');
                    assertFiniteWorld(w, '战役冒烟@' + i);
                }
                if (w.outcome) { outcome = w.outcome; break; }
            }
            assert(outcome === '' || outcome === 'victory' || outcome === 'defeat', '战役冒烟：outcome 合法，实际 ' + outcome);
            assertFiniteWorld(w, '战役冒烟结束');
            assert(w.allies.indexOf(w.officer) === -1, '战役冒烟结束：officer 仍不在 allies');
        }
    });
}

// 入口
await runBattleLoopTests();
await runSharedUnitLoopTests();
await runHealingTests();
await runCaptureCoreTests();
await runRuinsCoreTests();
await runRealCaptureTests();
await runFixedSeedProbeTests();
await runStaticAndSmokeTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);

