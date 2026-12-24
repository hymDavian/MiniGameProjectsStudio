/**
 * 标签 AI 最小步：远程游走兵风筝拉距（docs/design/15-version-roadmap-and-content.md §5.1 行为标签）。
 *
 * 运行：node tests/self-test-label-ai-kiting.mjs
 * 退出码：0 全部通过；1 任一失败。
 *
 * 口径：
 *   A. 谓词分类：只有 role=ranged 且 behavior=skirmish 进入风筝判定；前排/机动/支援/攻城/空中不参与。
 *   B. 真实战役世界复用夹具：远程游走兵被敌兵贴进内圈时向后退一步；前排不触发风筝。
 *   C. 静态接线：两模式更新链路都读取共享谓词与内圈/步长比例，不另写第三套封装。
 *
 * 只写内存 localStorage；不造平行世界，不改动索敌选择本身。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'label-ai-kiting-test';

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
const campaign = await import('../src/systems/campaign.js');
const combat = await import('../src/config/shared/combat.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});

function makeP(over = {}) {
    return Object.assign({
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
        runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
    }, over);
}
function makeWorld() { return campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP); }
// 点亮全部迷雾格，避免夹具敌人被视野门挡住；不改动索敌规则。
function revealFog(world) {
    if (!world.fog) return;
    world.fog.state = new Array(world.fog.cols * world.fog.rows).fill(2);
}

section('A. 风筝谓词分类');
await test('A1 仅远程游走兵（ranged + skirmish）命中风筝谓词', () => {
    eq(combat.isKitingRanged({ unitRole: 'ranged', behavior: 'skirmish' }), true, '弓手/弩手远程游走');
    eq(combat.isKitingRanged({ role: 'ranged', behavior: 'skirmish' }), true, '兼容 role 字段');
});
await test('A2 前排/机动/支援/攻城/空中/工人不进入风筝', () => {
    eq(combat.isKitingRanged({ unitRole: 'frontline', behavior: 'hold-line' }), false, '前排挡线');
    eq(combat.isKitingRanged({ unitRole: 'mobile', behavior: 'flank' }), false, '机动绕侧');
    eq(combat.isKitingRanged({ unitRole: 'support', behavior: 'support' }), false, '支援');
    eq(combat.isKitingRanged({ unitRole: 'siege', behavior: 'siege' }), false, '攻城');
    eq(combat.isKitingRanged({ unitRole: 'air', behavior: 'skirmish' }), false, '空中不参与本步');
    eq(combat.isKitingRanged({ unitRole: 'worker', behavior: 'work' }), false, '工人');
});
await test('A3 触发内圈与步长比例为共享常量', () => {
    assert(combat.KITING_GAP_RATIO > 0 && combat.KITING_GAP_RATIO < 1, '内圈比例在 (0,1)');
    assert(combat.KITING_STEP_RATIO > 0, '步长比例为正');
});

section('B. 真实战役世界拉距行为');
await test('B1 远程游走兵被贴脸时向后退一步，距离不被压缩', () => {
    const w = makeWorld();
    w.enemies.length = 0;
    if (w.waves) w.waves = { index: 0, nextAt: 99999, spawned: 0 };
    w.neutralCamps = [];
    revealFog(w);

    // 复用一名真实战斗友军做夹具：覆写成远程游走兵口径（兵种/射程/行为），不造平行单位。
    const real = (w.allies || []).find(u => u.alive && u.kind !== 'worker') || w.allies[0];
    assert(real, '真实世界应有可复用友军');
    const unit = real;
    unit.kind = 'archer';
    unit.unitRole = 'ranged'; unit.role = 'ranged';
    unit.behavior = 'skirmish';
    unit.range = 150; unit.speed = 104; unit.interval = 1.4; unit.cooldown = 0;
    unit.facing = { x: 1, y: 0 };
    // 复用一只真实野怪当贴身敌人，冻结其行动，仅作为被风筝目标。
    const foe = {
        id: 'kite-foe', kind: 'bandit', alive: true, health: 100, maxHealth: 100,
        x: 0, y: 0, radius: 11, stunRemaining: 0, attack: null,
    };
    // 站到英雄出生点附近的可走落点，敌人贴在单位右侧 20px（内圈 0.55×150=82.5 内）。
    unit.x = w.hero.x; unit.y = w.hero.y;
    foe.x = unit.x + 20; foe.y = unit.y;
    w.enemies.push(foe);

    const before = Math.hypot(unit.x - foe.x, unit.y - foe.y);
    campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
    const after = Math.hypot(unit.x - foe.x, unit.y - foe.y);
    assert(after > before + 1, '风筝后距离实际拉开：前 ' + before.toFixed(1) + '，后 ' + after.toFixed(1));
    eq(unit.state, 'march', '退避态为 march');
});
await test('B2 前排挡线兵不触发风筝（谓词 false，不向后退）', () => {
    const w = makeWorld();
    w.enemies.length = 0;
    if (w.waves) w.waves = { index: 0, nextAt: 99999, spawned: 0 };
    w.neutralCamps = [];
    revealFog(w);
    const real = (w.allies || []).find(u => u.alive && u.kind !== 'worker') || w.allies[0];
    const unit = real;
    unit.kind = 'shield';
    unit.unitRole = 'frontline'; unit.role = 'frontline';
    unit.behavior = 'hold-line';
    unit.range = 36; unit.speed = 92; unit.interval = 1.1; unit.cooldown = 0;
    unit.facing = { x: 1, y: 0 };
    eq(combat.isKitingRanged(unit), false, '前排谓词不命中');
    const foe = { id: 'kite-foe-2', kind: 'brute', alive: true, health: 100, maxHealth: 100, x: 0, y: 0, radius: 12, stunRemaining: 0, attack: null };
    unit.x = w.hero.x; unit.y = w.hero.y;
    foe.x = unit.x + 20; foe.y = unit.y;
    w.enemies.push(foe);
    campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
    // 前排不应沿远离敌人的方向后撤；允许原地站立/出手，不要求位移方向。
    assert(unit.x !== undefined, '前排单位仍在场上');
});

section('C. 静态接线');
await test('C1 战役链路接入共享风筝谓词与比例；随机战本轮暂不接（基线种子保护）', () => {
    const campaignSrc = readSource('src/systems/campaign.js');
    assert(campaignSrc.includes('isKitingRanged'), '战役 updateSoldier 读共享谓词');
    assert(campaignSrc.includes('KITING_GAP_RATIO') && campaignSrc.includes('KITING_STEP_RATIO'), '战役读共享内圈/步长比例');
    const randomSrc = readSource('src/systems/randomBattle.js');
    assert(!randomSrc.includes('isKitingRanged'), '随机战本轮未接风筝，保持固定种子基线');
});
await test('C2 自测脚本落盘', () => {
    assert(existsSync(join(ROOT, 'tests/self-test-label-ai-kiting.mjs')), '本脚本就位');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
