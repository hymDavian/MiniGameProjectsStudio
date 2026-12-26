/**
 * V4+ 图鉴/周常容器与计分
 */
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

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
window.__PM_PROJECT_CONFIGS__ = { 'src/runtime/project-meta.json': { projectId: 'meta-v4-test' } };

const state = { pass: 0, fail: 0 };
const assert = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) {
    try { await fn(); state.pass++; console.log('  ✓ ' + name); }
    catch (e) { state.fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message ? e.message : e)); }
}

const {
    weekIdOf, weeklyChallengePayload, computeWeeklyScore, recordWeeklyScore,
    backfillCodex, codexTotals, touchWeeklyWeek,
} = await import('../src/systems/metaContainers.js');

console.log('\n## 周常');
await test('weekId 为周一日期', () => {
    const id = weekIdOf(new Date('2026-12-25T12:00:00'));
    assert(/^\d{4}-\d{2}-\d{2}$/.test(id), '格式');
    assert(id === '2026-12-21', '圣诞当周周一');
});

await test('周常种子稳定', () => {
    const g = { weekly: { weekId: '2026-12-22', seed: 0, bestScore: 0 } };
    const a = weeklyChallengePayload(g);
    const b = weeklyChallengePayload(g);
    assert(a.seed === b.seed && a.mapArchetype === b.mapArchetype, '同周一致');
    assert(a.weeklyChallenge === true, '标记周常');
});

await test('周常计分与最高分', () => {
    const g = touchWeeklyWeek({});
    const score = computeWeeklyScore({ result: 'victory', kills: 10, buildings: 3, keepRate: 90, seconds: 200 });
    assert(score > 0, '胜利有分');
    recordWeeklyScore(g, score);
    recordWeeklyScore(g, score - 50);
    assert(g.weekly.bestScore === score, '保留最高');
});

console.log('\n## 图鉴');
await test('回填与统计', () => {
    const g = {};
    backfillCodex(g, [{
        id: 'iron-crown',
        config: { campaign: { chapters: [{ id: 1, name: '试' }] }, heroes: { guard: { name: '赫兰' } }, units: { shield: { name: '盾' }, worker: {} } },
        progress: { cleared: [1], hero: 'guard', meta: { unitMastery: { shield: 2 } } },
    }]);
    assert(g.codex.levels['iron-crown:1'], '关卡');
    const totals = codexTotals(g, [{
        id: 'iron-crown',
        config: { campaign: { chapters: [{ id: 1 }] }, heroes: { guard: {} }, units: { shield: {}, worker: {} } },
    }]);
    assert(totals.levelsUnlocked === 1 && totals.levelsTotal === 1, '合计');
});

console.log('\n## 全局存档');
await test('读档保留 codex/weekly', async () => {
    const { loadGlobalMeta, reloadProgress, saveGlobalMeta } = await import('../src/systems/progressService.js');
    reloadProgress();
    saveGlobalMeta({
        version: 3,
        selectedFaction: 'iron-crown',
        codex: { levels: { 'wild-clan:1': true }, heroes: {}, units: {} },
        weekly: { weekId: '2026-12-21', seed: 42, bestScore: 100, lastScore: 80 },
    });
    reloadProgress();
    const g = loadGlobalMeta();
    assert(g.codex.levels['wild-clan:1'], '关卡图鉴');
    assert(g.weekly && g.weekly.bestScore === 100, '周常分');
});

console.log('\n## UI 接线');
await test('主菜单入口与面板', () => {
    const drill = readFileSync(join(ROOT, 'src/ui/game/DrillUi.js'), 'utf8');
    const metaUi = readFileSync(join(ROOT, 'src/ui/game/MetaContainersUi.js'), 'utf8');
    assert(drill.includes('data-command="meta"'), '菜单按钮');
    assert(metaUi.includes('meta:open'), '事件监听');
});

console.log('\n合计 通过 ' + state.pass + ' 失败 ' + state.fail);
process.exit(state.fail ? 1 : 0);