/**
 * DoT 每秒结算回归（修复“沼泽喷吐者每帧 -1 飘字”）。
 *
 * 运行：node tests/self-test-dot-ticks.mjs
 * 退出码：0 全部通过；1 任一失败。
 *
 * 修复语义：DoT 不再每物理步扣 dotRate*step 并每步调 damageHero（每帧生成 hurt effect，
 * Math.ceil(0.067) 显示 -1），而是每满 1 秒结算一次整秒伤害（显示 -4）；尾段不足 1 秒在结束时
 * 一次性结算；总伤害不变；续毒保留不足 1 秒余量；healReduce 保持至 DoT 结束。
 *
 * 覆盖：
 *   A. 无 DoT 不产生 hurt；4/s 3s 在 1/2/3 秒各一次 4 点（总 12，hp 100→88，无每帧 hurt）。
 *   B. healReduce 保持至 DoT 结束；伤害仍按 rate 结算。
 *   C. 尾段不足 1 秒：结束时一次结算（4/s × 0.5s = 2）。
 *   D. 续毒保留不足 1 秒余量（0.6s + 续 0.5s：不丢整秒，总伤害 4）。
 *   E. 友军/带队官同样按秒结算；3A 方案 A 下 officer 不在 allies（仅权威别名）仍结算一次；旧夹具 allies+roster 别名去重保留；worker 不受。
 *   F. 英雄重生清 dotAccum；驱散（回春术）清 dotAccum（静态 + 重生函数级）。
 *   G. 随机战复用共享 tick；地面区 aoe 每目标只结算一次（检查其它每帧 hurt 来源）。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const mem = new Map();
globalThis.localStorage = {
    getItem: (key) => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, value) => { mem.set(key, String(value)); },
    removeItem: (key) => { mem.delete(key); },
    clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: 'dot-tick-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};

const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function close(actual, expected, epsilon, message) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > epsilon) throw new Error(`${message}：期望 ≈${expected}，实际 ${actual}`);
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
function printSummary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

const campaign = await import('../src/systems/campaign.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { applyEnemySkillStatus, tickCombatStatusEffects, tickNeutralZones } = campaign;
const STEP = 1 / 60;
const BATTLE_CONFIG = readBattleConfig();

function dotHeroWorld(healReduce = 1) {
    const hero = {
        health: 100, maxHealth: 100, down: false, x: 0, y: 0,
        dotTimer: 0, dotRate: 0, dotAccum: 0, healReduce, hurtTime: 0,
    };
    const world = {
        mode: 'campaign', hero, allies: [], enemies: [], roster: { officer: null }, hooks: {},
        combat: { deaths: 0, revives: 0 }, combatConfig: {}, elapsed: 0, outcome: null,
        heroHits: [], allyHits: [],
    };
    world.hooks.damageHero = (amount) => {
        world.heroHits.push(amount);
        hero.health = Math.max(0, hero.health - amount);
        if (hero.health <= 0) hero.down = true;
    };
    world.hooks.damageAlly = (unit, amount) => {
        world.allyHits.push({ unit, amount });
        unit.hp = Math.max(0, unit.hp - amount);
    };
    return world;
}
function tickFor(world, seconds, step = STEP) {
    const steps = Math.round(seconds / step);
    for (let i = 0; i < steps; i++) tickCombatStatusEffects(world, step);
}
function makeUnit(id, kind, hp = 100, maxHp = 100) {
    return { id, kind, role: 'guard', alive: true, down: false, hp, maxHp, x: 0, y: 0, team: 'player' };
}

// =========================================================================
// A. 核心：4/s 3s → t=1/2/3 各一次 -4；无每帧 hurt
// =========================================================================
async function runMainTickTests() {
    section('A. 核心：4/s 3s 在 1/2/3 秒各一次 4 点；无 DoT 无 hurt；总伤害 12');
    await test('无 DoT：tickCombatStatusEffects 不产生任何伤害/hurt', () => {
        const world = dotHeroWorld();
        tickFor(world, 2);
        eq(world.heroHits.length, 0, '无 DoT 不应生成 hurt'); eq(world.hero.health, 100, 'hp 不变');
        eq(world.hero.dotTimer, 0, 'dotTimer 0');
    });
    await test('4/s 持续 3 秒：1 秒前无伤害；t=1/2/3 各一次 4 点；总伤害 12，hp 100→88；结束时字段归零', () => {
        const world = dotHeroWorld();
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 3, rate: 4, healReduce: 1 });
        // 59 步（<1s）无伤害
        for (let i = 0; i < 59; i++) tickCombatStatusEffects(world, STEP);
        eq(world.heroHits.length, 0, '1 秒前不应有 hurt'); eq(world.hero.health, 100, '1 秒前 hp 不变');
        // 第 60 步 → 第 1 次 4
        tickCombatStatusEffects(world, STEP);
        eq(world.heroHits.length, 1, 't=1s 第一次 hurt'); eq(world.heroHits[0], 4, 't=1s 伤害 4'); eq(world.hero.health, 96, 'hp 100→96');
        // 再 1 秒 → 第二次 4
        tickFor(world, 1);
        eq(world.heroHits.length, 2, 't=2s 第二次 hurt'); eq(world.heroHits[1], 4, 't=2s 伤害 4'); eq(world.hero.health, 92, 'hp 96→92');
        // 再 1 秒 → 第三次 4；结束归零
        tickFor(world, 1);
        eq(world.heroHits.length, 3, 't=3s 第三次 hurt（不是 180 次）'); eq(world.heroHits[2], 4, 't=3s 伤害 4');
        eq(world.hero.health, 88, '总伤害 12，hp 100→88');
        eq(world.heroHits.reduce((a, b) => a + b, 0), 12, '总伤害 12');
        eq(world.hero.dotTimer, 0, 'DoT 结束 dotTimer=0'); eq(world.hero.dotRate, 0, 'dotRate=0'); eq(world.hero.dotAccum, 0, 'dotAccum=0'); eq(world.hero.healReduce, 1, 'healReduce 归 1');
        // 结束后再 tick 不再伤害
        tickFor(world, 1);
        eq(world.heroHits.length, 3, 'DoT 结束后不再产生 hurt');
    });
}

// =========================================================================
// B. healReduce 保持至 DoT 结束
// =========================================================================
async function runHealReduceTests() {
    section('B. healReduce 保持至 DoT 结束（伤害仍按 rate，不被 healReduce 缩小）');
    await test('healReduce=0.5：t=1/2 时仍为 0.5，DoT 结束才归 1；伤害仍 4/次', () => {
        const world = dotHeroWorld(0.5);
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 3, rate: 4, healReduce: 0.5 });
        eq(world.hero.healReduce, 0.5, '挂毒后 healReduce=0.5');
        tickFor(world, 1);
        eq(world.hero.healReduce, 0.5, 't=1 时 healReduce 仍 0.5'); eq(world.heroHits[0], 4, 'DoT 伤害不被 healReduce 缩小');
        tickFor(world, 1);
        eq(world.hero.healReduce, 0.5, 't=2 时 healReduce 仍 0.5');
        tickFor(world, 1);
        eq(world.hero.healReduce, 1, 'DoT 结束 healReduce 归 1');
        eq(world.hero.health, 88, '总伤害仍 12');
    });
}

// =========================================================================
// C. 尾段不足 1 秒
// =========================================================================
async function runTailTests() {
    section('C. 尾段不足 1 秒：结束时结算一次（4/s × 0.5s = 2）');
    await test('duration=0.5s：前 29 步无伤害；结束时一次 2；无后续每帧伤害', () => {
        const world = dotHeroWorld();
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 0.5, rate: 4, healReduce: 1 });
        for (let i = 0; i < 29; i++) tickCombatStatusEffects(world, STEP);
        eq(world.heroHits.length, 0, '0.5 秒前无 hurt'); eq(world.hero.health, 100, 'hp 不变');
        tickCombatStatusEffects(world, STEP);
        eq(world.heroHits.length, 1, '结束时一次 hurt'); close(world.heroHits[0], 2, 1e-9, '尾段伤害 4×0.5=2');
        close(world.hero.health, 98, 1e-9, 'hp 100→98'); eq(world.hero.dotTimer, 0, 'dotTimer 归零'); close(world.hero.dotAccum, 0, 1e-9, 'dotAccum 归零');
        tickFor(world, 1);
        eq(world.heroHits.length, 1, '尾段结算后不再产生 hurt');
    });
}

// =========================================================================
// D. 续毒保留不足 1 秒余量
// =========================================================================
async function runReapplyTests() {
    section('D. 续毒保留不足 1 秒余量（不丢整秒、总伤害正确）');
    await test('0.6s 毒先跑 0.5s（无伤害、余量 0.5），续 0.5s 后 0.5s → 4 点伤害一次；总伤害 4', () => {
        const world = dotHeroWorld();
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 0.6, rate: 4, healReduce: 1 });
        tickFor(world, 0.5);
        eq(world.heroHits.length, 0, '0.5 秒无 hurt'); close(world.hero.dotAccum, 0.5, 1e-6, '已累计 0.5 秒余量'); close(world.hero.dotTimer, 0.1, 1e-6, '原毒剩 0.1s');
        // 续毒：重置持续时间，但保留 dotAccum 余量
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 0.5, rate: 4, healReduce: 1 });
        close(world.hero.dotAccum, 0.5, 1e-6, '续毒保留 dotAccum 余量'); eq(world.hero.dotTimer, 0.5, '续毒持续时间 0.5');
        tickFor(world, 0.5);
        eq(world.heroHits.length, 1, '满 1 秒时结算一次 hurt（余量未丢）');
        eq(world.heroHits[0], 4, '整秒伤害 4');
        eq(world.hero.health, 96, '总伤害 4（若丢余量会少一次整秒）');
        eq(world.hero.dotTimer, 0, '结束'); eq(world.hero.dotAccum, 0, '余量清零');
        tickFor(world, 1);
        eq(world.heroHits.length, 1, '结束后无额外伤害');
    });
}

// =========================================================================
// E. 友军/带队官（含别名去重）/ worker
// =========================================================================
async function runAllyTests() {
    section('E. 友军/带队官按秒结算（A：officer 不在 allies、仅别名；旧夹具 allies+roster 仍只一次）；worker 不受');
    await test('ally + officer（allies 且 roster）+ worker：各 3 次 4 点；officer 不重复；worker 无伤', () => {
        const world = dotHeroWorld();
        const ally = makeUnit('ally-1', 'shield');
        const officer = makeUnit('officer-1', 'officer');
        const worker = makeUnit('worker-1', 'worker');
        world.allies = [ally, officer, worker];
        world.roster = { officer };
        applyEnemySkillStatus(world, ally, { type: 'dot', duration: 3, rate: 4, healReduce: 0.5 });
        applyEnemySkillStatus(world, officer, { type: 'dot', duration: 3, rate: 4, healReduce: 0.5 });
        applyEnemySkillStatus(world, worker, { type: 'dot', duration: 3, rate: 4, healReduce: 0.5 });
        eq(worker.dotTimer || 0, 0, 'worker 不可被挂 DoT');
        tickFor(world, 3);
        const allyHits = world.allyHits.filter((h) => h.unit === ally);
        const officerHits = world.allyHits.filter((h) => h.unit === officer);
        const workerHits = world.allyHits.filter((h) => h.unit === worker);
        eq(allyHits.length, 3, '友军 3 次 hurt（不是 180 次）'); allyHits.forEach((h) => close(h.amount, 4, 1e-9, '友军每次 4'));
        eq(officerHits.length, 3, '带队官 3 次 hurt（allies+roster 别名不重复）'); officerHits.forEach((h) => close(h.amount, 4, 1e-9, '带队官每次 4'));
        eq(workerHits.length, 0, 'worker 不受 DoT'); eq(worker.hp, 100, 'worker hp 不变');
        eq(ally.hp, 88, '友军 100→88'); eq(officer.hp, 88, '带队官 100→88');
        eq(ally.healReduce, 1, '友军 DoT 结束 healReduce 归 1'); eq(officer.healReduce, 1, '带队官 healReduce 归 1');
    });
    await test('3A 方案 A：officer 不在 allies（仅 world.officer/roster.officer 权威别名）仍按秒结算 3 次 4 点，只一次', () => {
        const world = dotHeroWorld();
        const ally = makeUnit('ally-2', 'shield');
        const officer = makeUnit('officer-2', 'officer');
        // A：officer 不进 allies，只保留权威别名（两个别名指向同一对象）。
        world.allies = [ally];
        world.officer = officer; world.roster = { officer };
        assert(world.allies.indexOf(officer) === -1, '前置：officer 不在 allies');
        applyEnemySkillStatus(world, officer, { type: 'dot', duration: 3, rate: 4, healReduce: 0.5 });
        eq(officer.dotTimer, 3, 'officer 可被挂 DoT（权威别名）');
        tickFor(world, 3);
        const officerHits = world.allyHits.filter((h) => h.unit === officer);
        eq(officerHits.length, 3, 'officer 不在 allies 仍 3 次 hurt（经 friendlyUnits 权威别名；不是 0 次或 6 次）');
        officerHits.forEach((h) => close(h.amount, 4, 1e-9, 'officer 每次 4'));
        eq(officer.hp, 88, 'officer 100→88');
        eq(ally.hp, 100, '未挂 DoT 的 ally hp 不变');
        eq(officer.healReduce, 1, 'officer DoT 结束 healReduce 归 1');
        assert(world.allies.indexOf(officer) === -1, '结算后 officer 仍不在 allies');
    });
}

// =========================================================================
// F. 重生 / 驱散清 dotAccum
// =========================================================================
async function runResetTests() {
    section('F. 英雄重生清 dotAccum；回春术驱散清 dotAccum；源码/函数级');
    await test('英雄死亡重生：dotAccum/dotTimer/dotRate 清零、healReduce 归 1', () => {
        const config = readBattleConfig();
        const world = heroCombat.createCombatState(config, null);
        world.mode = 'campaign'; world.terrain = {}; world.map = null; world.outcome = null;
        world.combatConfig = config; world.bonus = {}; world.allies = []; world.roster = { officer: null }; world.hooks = {};
        world.hero.dotAccum = 0.6; world.hero.dotTimer = 1.2; world.hero.dotRate = 4; world.hero.healReduce = 0.5;
        heroCombat.applyDamageToHero(world, 99999, config);
        eq(world.hero.down, true, '英雄应倒地');
        world.hero.respawnRemaining = 0;
        heroCombat.updateHeroCombat(world, {}, config, 0.1);
        eq(world.hero.down, false, '重生后 down=false');
        eq(world.hero.dotAccum, 0, '重生清 dotAccum');
        eq(world.hero.dotTimer, 0, '重生清 dotTimer'); eq(world.hero.dotRate, 0, '重生清 dotRate'); eq(world.hero.healReduce, 1, '重生 healReduce 归 1');
    });
    await test('回春术驱散分支清 dotAccum；重生分支也清（静态）；campaign tickDotDamage 共用', () => {
        const heroSrc = readSource('src/systems/heroCombat.js');
        // 重生：resetHeroAtSpawn 内 dotAccum 清零
        const resetAt = heroSrc.indexOf('function resetHeroAtSpawn');
        const resetBlock = heroSrc.slice(resetAt, heroSrc.indexOf('function ', resetAt + 10));
        assert(/hero\.dotAccum = 0/.test(resetBlock), '英雄重生分支应清 dotAccum');
        // 驱散：treat 分支（友军/带队官）dotAccum 清零
        const castAt = heroSrc.indexOf('function castRejuvenation');
        const castBlock = heroSrc.slice(castAt, heroSrc.indexOf('function castIronQuake', castAt));
        assert(/unit\.dotTimer = 0; unit\.dotRate = 0; unit\.dotAccum = 0/.test(castBlock), '回春术驱散分支应清 dotAccum');
        // 共享入口：campaign.tickCombatStatusEffects 走 tickDotDamage（实现已抽离至 combatStatusCore.js）
        const campSrc = readSource('src/systems/campaign.js') + readSource('src/systems/combatStatusCore.js');
        assert(/function tickDotDamage/.test(campSrc) && /tickDotDamage\(world, hero, step\)/.test(campSrc) && /tickDotDamage\(world, unit, step\)/.test(campSrc), '英雄/友军/带队官共用 tickDotDamage');
        assert(/if \(whole > 0 && rate > 0\) damageCombatTarget\(world, target, rate \* whole\)/.test(campSrc), '整秒才结算伤害');
    });
}

// =========================================================================
// G. 随机复用 + 其它每帧 hurt 来源（zone）
// =========================================================================
async function runOtherSourcesTests() {
    section('G. 随机战复用共享 tick；地面区 aoe 每目标只结算一次（无每帧 hurt）');
    await test('随机战调用共享 tickCombatStatusEffects；无自己的 per-step dot 伤害循环', () => {
        const rb = readSource('src/systems/randomBattle.js');
        const camp = readSource('src/systems/campaign.js') + readSource('src/systems/combatStatusCore.js');
        assert(/tickCombatStatusEffects\(world, step\)/.test(rb), '随机战 updateRandomBattle 应调用共享 tickCombatStatusEffects');
        assert(/tickCombatStatusEffects/.test(camp), 'campaign 提供共享入口');
        assert(!/dotRate\s*\*\s*step/.test(rb) && !/dotRate\s*\*\s*dt/.test(rb), '随机战不应保留每步 dotRate*step 伤害循环');
        // 共享函数本身按整秒（damageCombatTarget rate * whole）
        assert(/let accum = \(Number\(target\.dotAccum\) \|\| 0\) \+ used/.test(camp), '共享 tick 使用 dotAccum');
    });
    await test('地面区 aoe：连续 tick 下每个目标只吃一次伤害（appliedTo 去重，不每帧 hurt）', () => {
        const world = dotHeroWorld();
        const ally = makeUnit('ally-zone', 'shield');
        const officer = makeUnit('officer-zone', 'officer');
        world.allies = [ally]; world.roster = { officer };
        world.effects = [{
            kind: 'neutral-zone', zone: 'aoe', life: 2, radius: 100, x: 0, y: 0, damage: 25, knockback: 0,
            slowMul: 0.5, appliedTo: new Set(), sourceX: 0, sourceY: 0,
        }];
        const heroBefore = world.hero.health;
        const zone = world.effects[0];
        for (let i = 0; i < 30; i++) tickNeutralZones(world, 0.1);
        eq(world.heroHits.length, 1, '英雄只吃一次 aoe（不是 30 次）'); eq(world.heroHits[0], 25, 'aoe 伤害 25');
        eq(world.allyHits.filter((h) => h.unit === ally).length, 1, '友军只吃一次 aoe');
        eq(world.allyHits.filter((h) => h.unit === officer).length, 1, '带队官只吃一次 aoe');
        eq(world.hero.health, heroBefore - 25, '英雄 hp -25'); eq(ally.hp, 75, '友军 hp 75'); eq(officer.hp, 75, '带队官 hp 75');
        eq(zone.appliedTo.size, 3, 'appliedTo 记录 hero+ally+officer');
    });
}

await runMainTickTests();
await runHealReduceTests();
await runTailTests();
await runReapplyTests();
await runAllyTests();
await runResetTests();
await runOtherSourcesTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
