/**
 * 克制表建筑口径统一回归：敌我双方打建筑都必须走共享攻防克制矩阵，现有普通/穿刺/魔法敌兵对建筑倍率保持 1，不动既有基线。
 *
 * 运行：node tests/self-test-counter-building.mjs
 * 退出码：0 全部通过；1 任一失败。
 *
 * 覆盖：
 *   A. 共享矩阵纯函数：各类攻击对建筑护甲的倍率；攻城/破甲对建筑增伤，攻城对空仍为 0。
 *   B. 战役运行时接线：敌军拆建筑、友军单位打建筑、英雄拆建筑三处都带建筑克制倍率；现有战役敌军攻击类型对建筑倍率恒为 1。
 *   C. 随机战对照：hitStructure 内部乘矩阵，敌军打建筑复用同一入口。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'counter-building-check';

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
function approx(actual, expected, message) {
    if (Math.abs(actual - expected) > 1e-9) throw new Error(`${message}：期望 ${expected}，实际 ${actual}`);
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

const { combatMultiplier } = await import('../src/config/shared/combat.js');

section('A. 共享矩阵：攻击类型 × 建筑护甲');
await test('A1 现有战役敌兵（普通/穿刺/魔法）对建筑倍率恒为 1', () => {
    for (const attackType of ['normal', 'pierce', 'magic']) {
        approx(combatMultiplier({ attackType }, { armorType: 'building' }), 1, `${attackType} 对建筑`);
    }
});
await test('A2 破甲/攻城对建筑 ×1.5（攻城型增伤链路正确）', () => {
    approx(combatMultiplier({ attackType: 'antiArmor' }, { armorType: 'building' }), 1.5, '破甲对建筑');
    approx(combatMultiplier({ attackType: 'siege' }, { armorType: 'building' }), 1.5, '攻城对建筑');
});
await test('A3 攻城对空仍为 0，矩阵其它口径未被改动', () => {
    approx(combatMultiplier({ attackType: 'siege' }, { armorType: 'air' }), 0, '攻城对空');
    approx(combatMultiplier({ attackType: 'antiArmor' }, { armorType: 'heavy' }), 1.5, '破甲对重甲');
});

section('B. 战役运行时接线');
await test('B1 敌军拆建筑分支接入建筑克制矩阵', () => {
    const src = readSource('src/systems/campaign.js');
    const enemyBranch = src.split('\n').filter(line => line.includes("damageStructure(world, target.ref") && line.includes("'enemy'"));
    assert(enemyBranch.length >= 1, '存在敌军打建筑的 damageStructure 调用');
    assert(src.includes("combatMultiplier(enemy, { armorType: 'building' })"), '敌军打建筑取建筑克制倍率');
});
await test('B2 友军单位与英雄拆建筑同样带建筑倍率', () => {
    const src = readSource('src/systems/campaign.js');
    assert(src.includes('combatMultiplier(unit, structure)'), '友军溅射拆建筑带倍率');
    assert(src.includes("combatMultiplier(hero, { armorType: 'building' })"), '英雄拆建筑带倍率');
});
await test('B3 战役敌军攻击类型集合不引入攻城/破甲，基线伤害不变', () => {
    const src = readSource('src/systems/campaign.js');
    const enemyLine = src.split('\n').find(line => line.includes('attackType: medic ?'));
    assert(enemyLine, '敌军攻击类型赋值行存在');
    for (const attackType of ['antiArmor', 'siege']) {
        assert(!enemyLine.includes(attackType), `敌军攻击类型不含 ${attackType}`);
    }
});

section('C. 随机战口径对照');
await test('C1 hitStructure 内部乘建筑克制矩阵', () => {
    const src = readSource('src/systems/randomBattle.js');
    assert(src.includes("combatMultiplier(source, { armorType: 'building' })"), 'hitStructure 内部取建筑倍率');
});
await test('C2 随机战敌军打建筑复用 hitStructure 入口（source=enemy）', () => {
    const src = readSource('src/systems/randomBattle.js');
    const enemyBuilding = src.split('\n').find(line => line.includes('hitStructure(world, target.ref, enemy.attackPower, enemy)'));
    assert(enemyBuilding, '敌军打建筑走 hitStructure');
});

await test('C3 自测脚本落盘', () => {
    assert(existsSync(join(ROOT, 'tests/self-test-counter-building.mjs')), '本脚本就位');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
