/**
 * V1.1 护送目标：第 10 关 escort 目标 + 民兵征召留 1 工人
 * 运行：node tests/self-test-v1-escort.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-escort-test';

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

const state = { pass: 0, fail: 0 };
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(a, b, message) { if (a !== b) throw new Error(`${message}：期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}`); }
async function test(name, fn) {
    try {
        await fn();
        state.pass += 1;
        console.log('  ✓ ' + name);
    } catch (error) {
        state.fail += 1;
        console.log('  ✗ ' + name + ' — ' + (error && error.message ? error.message : String(error)));
    }
}

const { LEVELS, CHAPTER_SIDE_MISSIONS } = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { metaWhitelistOf } = await import('../src/config/factions/registry.js');
const campaign = await import('../src/systems/campaign.js');
const objectives = await import('../src/systems/campaignObjectives.js');
const escortMod = await import('../src/systems/campaignEscort.js');
const { enemyTargetUnits } = await import('../src/systems/battleRules.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6, 7, 8, 9], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
});

console.log('\n## A. 配置');
await test('关卡 10 为 escort 目标', () => {
    const level = LEVELS.find(item => item.id === 10);
    assert(level, '存在第 10 关');
    eq(level.objective.type, 'escort', '目标类型');
    eq(level.objective.target, 'pass', '终点关隘');
    eq(CHAPTER_SIDE_MISSIONS.length, LEVELS.length, '支线条数与关卡一致');
});

console.log('\n## B. 护送运行时');
await test('开局生成辎重车', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 10, CAMP_MAP);
    assert(w.escort && w.escort.alive, '有 escort');
    assert(w.escort.hp > 0 && w.escort.maxHp >= 760, '血量配置');
    const pass = w.structures.find(s => s.kind === 'pass');
    assert(pass, '有 pass 建筑');
    assert(Math.hypot(w.escort.destX - pass.x, w.escort.destY - pass.y) < 40, '目的地对齐关隘');
});

await test('贴近护送才移动，抵达判胜', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 10, CAMP_MAP);
    w.enemies.length = 0;
    w.allies = [];
    w.hero.x = 9999; w.hero.y = 9999;
    const e = w.escort;
    e.x = 4000; e.y = 1600;
    const before = e.x;
    escortMod.tickCampaignEscort(w, 2);
    eq(e.x, before, '无护卫不移动');
    w.hero.x = e.x; w.hero.y = e.y;
    for (let i = 0; i < 80; i++) escortMod.tickCampaignEscort(w, 0.5);
    assert(e.x !== before || e.arrived, '有护卫应推进或抵达');
    e.x = e.destX; e.y = e.destY; e.arrived = true;
    assert(objectives.updateCampaignObjective(w), '抵达后目标完成');
});

await test('敌军索敌包含辎重车', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 10, CAMP_MAP);
    const targets = enemyTargetUnits(w);
    assert(targets.some(t => t.kind === 'escort'), 'escort 在索敌列表');
});

console.log('\n## C. 民兵征召');
await test('仅 1 名工人时不可征召', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    w.enemies.length = 0;
    w.develop.done = (w.develop.done || []).concat(['defense-militia']);
    w.allies = w.allies.filter(u => !(u.alive && u.kind === 'worker'));
    w.allies.push({ id: 'w1', kind: 'worker', alive: true, hp: 80, state: 'waitDispatch', carry: 0 });
    const msg = campaign.mobilizeMilitia(w);
    eq(msg, '', '拒绝征召');
    assert((w.feedback || '').indexOf('保留') !== -1, '反馈提示');
    eq(w.allies.filter(u => u.alive && u.kind === 'worker').length, 1, '工人仍在');
});

await test('2 名工人可征召 1 名民兵', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    w.enemies.length = 0;
    w.develop.done = (w.develop.done || []).concat(['defense-militia']);
    w.resources.gold = 500;
    w.resources.wood = 500;
    w.allies = w.allies.filter(u => !(u.alive && u.kind === 'worker'));
    w.allies.push(
        { id: 'w1', kind: 'worker', alive: true, hp: 80, state: 'waitDispatch', carry: 0 },
        { id: 'w2', kind: 'worker', alive: true, hp: 80, state: 'idle', carry: 0 },
    );
    campaign.mobilizeMilitia(w);
    eq(w.allies.filter(u => u.alive && u.kind === 'worker').length, 1, '剩 1 工人');
    assert(w.allies.some(u => u.alive && u.kind === 'militia'), '民兵出现');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
process.exit(state.fail > 0 ? 1 : 0);