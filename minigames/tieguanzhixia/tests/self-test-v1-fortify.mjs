/**
 * V1.1 占领扩建：第 13 关 fortify 目标 + 关隘工事守备
 * 运行：node tests/self-test-v1-fortify.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-fortify-test';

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
const fortify = await import('../src/systems/campaignFortify.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown',
    cleared: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
});

console.log('\n## A. 配置');
await test('关卡 13 为 fortify 目标', () => {
    const level = LEVELS.find(item => item.id === 13);
    assert(level, '存在第 13 关');
    eq(level.objective.type, 'fortify', '目标类型');
    eq(level.objective.target, 'pass', '关隘分点');
    eq(CHAPTER_SIDE_MISSIONS.length, LEVELS.length, '支线条数与关卡一致');
});

console.log('\n## B. 运行时');
await test('占领前波次不启动', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 13, CAMP_MAP);
    eq(w.waves.startedAt, null, '波次未启动');
    eq(w.waves.nextAt, Infinity, 'nextAt 为无限');
});

await test('占关且工事建成后启动波次并计守备', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 13, CAMP_MAP);
    w.enemies.length = 0;
    const pass = w.structures.find(s => s.kind === 'pass');
    assert(pass, '有关隘');
    pass.team = 'player';
    pass.capture = 1;
    w.develop.pointBuilds = { pass: { choice: 'tower', done: true, at: 10 } };
    fortify.startFortifyWaves(w);
    assert(w.waves.startedAt !== null, '波次已启动');
    w.hero.x = pass.x;
    w.hero.y = pass.y;
    w.objective.heldSeconds = 0;
    for (let i = 0; i < 80; i++) fortify.tickFortifyHold(w, 1);
    assert(w.objective.heldSeconds >= 70, '守备计时满');
    w.waves.index = 3;
    w.waves.pending = false;
    w.waves.cleared = 3;
    objectives.updateCampaignObjective(w);
    assert(w.objective.done, '目标完成');
});

await test('失守清零守备计时', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 13, CAMP_MAP);
    w.objective.heldSeconds = 40;
    fortify.noteFortifyLost(w);
    eq(w.objective.heldSeconds, 0, '计时重置');
});

console.log('\n合计：通过 ' + state.pass + '，失败 ' + state.fail);
process.exit(state.fail > 0 ? 1 : 0);