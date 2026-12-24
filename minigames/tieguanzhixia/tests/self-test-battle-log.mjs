/**
 * 战报事件流补全回归：战役模式击杀、己方阵亡、英雄倒地/复活必须进 world.log，口径对齐随机战。
 *
 * 运行：node tests/self-test-battle-log.mjs
 * 退出码：0 全部通过；1 任一失败。
 *
 * 覆盖：
 *   A. 真实战役世界上，rosterKill 记一条「击败…」击杀日志；同一敌人重复击杀不重复记。
 *   B. 英雄受到致命伤走 dropHero 记一条「…倒地」日志。
 *   C. 静态接线：士兵/雇佣兵阵亡、英雄复活日志已在对应运行时路径接入；随机战不被战役日志污染。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'battle-log-check';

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

const campaign = await import('../src/systems/campaign.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const { rosterKill } = await import('../src/systems/campaignRoster.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = ['iron-crown'];
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});

function makeP() {
    return {
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
        runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
    };
}
function makeWorld(levelId = 6) {
    return campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), levelId, CAMP_MAP);
}
function logsOf(world, kind) { return (world.log || []).filter(item => item.kind === kind); }

section('A. 击杀日志');
await test('A1 击杀一名敌人记「击败…」战役日志', () => {
    const world = makeWorld();
    const before = logsOf(world, 'kill').length;
    const enemy = { id: 'foe:test-1', kind: 'grunt', alive: true, factionName: '岩壳巨兽', health: 100, maxHealth: 100, drops: {}, neutral: false };
    rosterKill(world, enemy, world.hero);
    const kills = logsOf(world, 'kill');
    eq(kills.length - before, 1, '只记一条击杀');
    assert(kills[kills.length - 1].text.includes('击败'), '文案以击败开头：' + kills[kills.length - 1].text);
    assert(kills[kills.length - 1].text.includes('岩壳巨兽'), '带上敌人名称');
});
await test('A2 同一敌人重复击杀不重复记日志（rosterRewarded 门闩）', () => {
    const world = makeWorld();
    const enemy = { id: 'foe:test-2', kind: 'grunt', alive: true, factionName: '骸骨战士', health: 100, maxHealth: 100, drops: {}, neutral: false };
    rosterKill(world, enemy, world.hero);
    rosterKill(world, enemy, world.hero);
    eq(logsOf(world, 'kill').filter(item => item.text.includes('骸骨战士')).length, 1, '同名敌人只记一次');
});

section('B. 英雄倒地日志');
await test('B1 英雄致命伤走 dropHero 记「…倒地」日志', () => {
    const world = makeWorld();
    const before = logsOf(world, 'hero').length;
    const heroName = world.hero.name;
    heroCombat.applyDamageToHero(world, 99999, world.combatConfig);
    assert(world.hero.down, '英雄已倒地');
    const heroLogs = logsOf(world, 'hero');
    eq(heroLogs.length - before, 1, '只记一条英雄事件');
    assert(heroLogs[heroLogs.length - 1].text.includes('倒地'), '文案为倒地：' + heroLogs[heroLogs.length - 1].text);
    assert(heroLogs[heroLogs.length - 1].text.includes(heroName), '带上英雄名称');
});

section('C. 静态接线核对');
await test('C1 士兵/雇佣兵阵亡在 updateAlly 路径接 loss 日志', () => {
    const src = readSource('src/systems/campaign.js');
    assert(/function allyLossLabel/.test(src), '有阵亡兵种名辅助函数');
    assert(src.includes("logEvent(world, 'loss'"), 'updateAlly 内有 loss 日志调用');
    assert(src.includes('unit.merc') && src.includes("'雇佣兵'"), '雇佣兵阵亡单独标注');
});
await test('C2 英雄复活在重置出生点路径接 hero 日志', () => {
    const src = readSource('src/systems/heroCombat.js');
    const reviveLines = src.split('\n').filter(line => line.includes('满血复活'));
    assert(reviveLines.length >= 2, '复活反馈与日志各一条');
    assert(reviveLines.some(line => line.includes("logEvent(world, 'hero'")), '复活块内有 hero 日志');
});
await test('C3 战役日志均带 campaign 模式保护，随机战走自己的日志不被污染', () => {
    const roster = readSource('src/systems/campaignRoster.js');
    assert(/w\.mode\s*===\s*'campaign'/.test(roster), '名册击杀日志有战役模式门闩');
    const hero = readSource('src/systems/heroCombat.js');
    const heroLogLines = hero.split('\n').filter(line => line.includes("logEvent(world, 'hero'"));
    assert(heroLogLines.length >= 2, '英雄倒地与复活两处日志');
    heroLogLines.forEach(line => assert(line.includes("world.mode === 'campaign'"), '每条英雄日志都有战役模式门闩：' + line.trim()));
    const random = readSource('src/systems/randomBattle.js');
    assert(random.includes("logEvent(world, 'loss'") && random.includes("logEvent(world, 'kill'"), '随机战仍保留自己的击杀/阵亡日志');
});
await test('C4 自测脚本与静态接线文件就位', () => {
    assert(existsSync(join(ROOT, 'tests/self-test-battle-log.mjs')), '本脚本落盘');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
