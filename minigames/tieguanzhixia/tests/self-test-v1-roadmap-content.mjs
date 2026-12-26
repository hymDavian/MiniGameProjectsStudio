/**
 * 路线 15 后续批次：铁冠 14–17 关、资源档、荒野氏族注册
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const mem = new Map();
globalThis.localStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: k => { mem.delete(k); },
    clear: () => mem.clear(),
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: 'roadmap-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const state = { pass: 0, fail: 0 };
const assert = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { if (a !== b) throw new Error(m + `：${JSON.stringify(a)} vs ${JSON.stringify(b)}`); };
async function test(name, fn) {
    try { await fn(); state.pass++; console.log('  ✓ ' + name); }
    catch (e) { state.fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message ? e.message : e)); }
}

const { LEVELS, CHAPTER_SIDE_MISSIONS } = await import('../src/config/campaign.js');
const { validateRegistry, listFactions, getFaction } = await import('../src/config/factions/registry.js');
const { listResourceStartOptions, normalizeResourceStart, RESOURCE_START_TIERS } = await import('../src/config/randomBattleMapPool.js');
const { economyThresholdMet } = await import('../src/systems/campaignEconomyGoal.js');
const { multiholdAllOwned } = await import('../src/systems/campaignMultihold.js');
const { weekIdOf, recordCodexClear } = await import('../src/systems/metaContainers.js');

console.log('\n## 铁冠战役扩展');
await test('17 关与支线条数', () => {
    eq(LEVELS.length, 17, '关卡数');
    eq(CHAPTER_SIDE_MISSIONS.length, LEVELS.length, '支线');
    eq(LEVELS.find(l => l.id === 14).objective.type, 'multihold', '14');
    eq(LEVELS.find(l => l.id === 15).objective.type, 'raid', '15');
    eq(LEVELS.find(l => l.id === 16).objective.type, 'economy', '16');
    eq(LEVELS.find(l => l.id === 17).objective.type, 'ambush', '17');
});

console.log('\n## 阵营注册');
await test('validateRegistry 五族', () => {
    const report = validateRegistry();
    assert(report.ok, 'registry ok: ' + JSON.stringify(report.issues));
    const ids = listFactions().map(f => f.id);
    assert(ids.includes('wild-clan') && ids.includes('bone-legion'), '含新阵营');
    const wild = getFaction('wild-clan');
    assert(wild.config.campaign.chapters.length === 6, '荒野 6 关');
});

console.log('\n## 随机战资源档');
await test('资源档解析', () => {
    assert(listResourceStartOptions().length === 3, '三档');
    eq(normalizeResourceStart('rich'), 'rich', 'normalize');
    assert(RESOURCE_START_TIERS.rich.mul > 1, '富裕加成');
});

console.log('\n## 目标逻辑');
await test('经济门槛', () => {
    const w = { objective: { type: 'economy', thresholds: { gold: 100, cap: 2 } }, resources: { gold: 120, wood: 0 }, allies: [{ alive: true, kind: 'shield' }, { alive: true, kind: 'archer' }] };
    assert(economyThresholdMet(w), '达成');
});

await test('双线占领判定', () => {
    const w = { objective: { type: 'multihold', posts: ['mine', 'pass'] }, structures: [
        { kind: 'mine', alive: true, team: 'player' },
        { kind: 'pass', alive: true, team: 'player' },
    ] };
    assert(multiholdAllOwned(w), '双点占下');
});

await test('图鉴容器', () => {
    const meta = recordCodexClear({}, { factionId: 'iron-crown', levelId: 14, heroId: 'guard' });
    assert(meta.codex.levels['iron-crown:14'], '关卡图鉴');
});

console.log('\n合计 通过 ' + state.pass + ' 失败 ' + state.fail);
process.exit(state.fail ? 1 : 0);