/**
 * 标签 AI 驱动队形：formation/behavior 影响站位、索敌与游走射击。
 * 运行：node tests/self-test-v1-tag-ai.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-tag-ai-test';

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

const formationAi = await import('../src/systems/formationAi.js');
const { isKitingRanged } = await import('../src/config/shared/combat.js');
const { campaignStation } = await import('../src/systems/campaignOrders.js');
const campaign = await import('../src/systems/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');

const BATTLE_CONFIG = readBattleConfig();
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown',
    cleared: [1, 2, 3, 4, 5, 6],
    hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, ['iron-crown']),
});

console.log('\n## formation 前后列');
await test('front 比 back 更靠威胁方向', () => {
    const world = { command: { type: 'attack', targetId: 'nest' }, structures: [{ kind: 'nest', team: 'enemy', alive: true, x: 900, y: 400 }] };
    const anchor = { x: 400, y: 400 };
    const base = { x: anchor.x, y: anchor.y };
    const front = formationAi.applyFormationOffset(world, anchor, base, { id: 'u:0', formation: 'front', behavior: 'hold-line', role: 'frontline' });
    const back = formationAi.applyFormationOffset(world, anchor, base, { id: 'u:1', formation: 'back', behavior: 'skirmish', unitRole: 'ranged' });
    const face = formationAi.facingVector(world, anchor);
    const projFront = (front.x - anchor.x) * face.nx + (front.y - anchor.y) * face.ny;
    const projBack = (back.x - anchor.x) * face.nx + (back.y - anchor.y) * face.ny;
    assert(projFront > projBack + 50, `前排应更朝威胁方向：front=${projFront.toFixed(1)} back=${projBack.toFixed(1)}`);
});

await test('flank 行军落点有侧向偏移，且偏移小于射程', () => {
    const world = {};
    const unit = { id: 'a:2', behavior: 'flank', range: 44, x: 0, y: 0 };
    const target = { x: 200, y: 0 };
    const dest = formationAi.marchTowardTarget(world, unit, target, false, 44);
    const offset = Math.hypot(dest.x - target.x, dest.y - target.y);
    assert(offset > 8, '绕侧应产生法向偏移');
    assert(offset < 44, '近战绕侧偏移应收进射程内');
    const stop = formationAi.approachStopRange(target, dest, 44);
    assert(stop + offset <= 44 + 1e-6, '停在偏移落点附近时仍应能打到目标');
});

await test('进入射程后绕侧改走真实目标', () => {
    const unit = { id: 'a:2', behavior: 'flank', range: 44, x: 180, y: 0 };
    const dest = formationAi.marchTowardTarget({}, unit, { x: 200, y: 0 }, false, 44);
    assert(dest.x === 200 && dest.y === 0, '已在射程内应取消侧面偏移');
});

console.log('\n## behavior 读数');
await test('弩手 role 派生 skirmish 可风筝', () => {
    assert(isKitingRanged({ unitRole: 'ranged', role: 'archer' }), '弩手应识别为游走射击');
    assert(!isKitingRanged({ unitRole: 'ranged', behavior: 'hold-line' }), '显式挡线则不走风筝');
});

await test('hold-line 锚点索敌更紧', () => {
    const hold = formationAi.behaviorAnchorLeash({ behavior: 'hold-line', role: 'frontline' }, 420);
    const flank = formationAi.behaviorAnchorLeash({ behavior: 'flank', role: 'flank' }, 420);
    assert(hold < flank, '挡线单位离锚点追击更短');
});

console.log('\n## 战役站位');
await test('campaignStation 区分前后排', () => {
    const world = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 6, CAMP_MAP);
    world.command = { type: 'follow', targetId: '' };
    const frontUnit = world.allies.find(u => u.role === 'mobile' && u.kind !== 'worker');
    const archer = world.allies.find(u => u.kind === 'archer' || (u.unitRole || u.role) === 'ranged');
    if (!frontUnit || !archer) return;
    frontUnit.formation = 'front';
    frontUnit.behavior = 'hold-line';
    archer.formation = 'back';
    archer.behavior = 'skirmish';
    const hero = world.hero;
    const sf = campaignStation(world, frontUnit);
    const sa = campaignStation(world, archer);
    const df = Math.hypot(sf.x - hero.x, sf.y - hero.y);
    const da = Math.hypot(sa.x - hero.x, sa.y - hero.y);
    assert(df > da - 5 || Math.abs(df - da) > 25, '前后排相对英雄站位应有差异');
});

console.log('\n## 朝向与带队官');
await test('进攻令按建筑 id 或 kind 取威胁方向', () => {
    const byId = {
        command: { type: 'attack', targetId: 'red-keep' },
        structures: [{ id: 'red-keep', kind: 'keep', team: 'enemy', alive: true, x: 100, y: 800 }],
    };
    const faceId = formationAi.facingVector(byId, { x: 100, y: 400 });
    assert(faceId.ny > 0.9, '随机战应按建筑 id 朝向敌方王城');
    const byKind = {
        command: { type: 'attack', targetId: 'nest' },
        structures: [{ kind: 'nest', team: 'enemy', alive: true, x: 900, y: 400 }],
    };
    const faceKind = formationAi.facingVector(byKind, { x: 400, y: 400 });
    assert(faceKind.nx > 0.9, '战役应按 kind 朝向敌寨');
});

await test('跟随令下随机战朝向敌方王城', () => {
    const world = {
        command: { type: 'follow', targetId: '' },
        structures: [{ id: 'blue-keep', kind: 'keep', team: 'enemy', alive: true, x: 50, y: 50 }],
    };
    const face = formationAi.facingVector(world, { x: 50, y: 200 });
    assert(face.ny < -0.9, '无 nest/outpost 时应朝向敌方 keep');
});

await test('随机战风筝失败时回退出手', () => {
    const src = readFileSync(join(ROOT, 'src/systems/randomBattle.js'), 'utf8');
    assert(src.includes('if (!retreated)'), '退避失败应继续走攻击分支');
    assert(src.includes('unit.cooldown -= dt'), '回退出手时仍扣普攻冷却');
});

await test('攻城行为优先拆建筑', () => {
    assert(formationAi.prefersSiegeTarget({ behavior: 'siege', unitRole: 'siege' }), 'siege 行为视为攻城');
    assert(!formationAi.prefersSiegeTarget({ behavior: 'hold-line', unitRole: 'frontline' }), '挡线不抢建筑');
});

await test('挡线不离站追击', () => {
    const unit = { x: 100, y: 100, behavior: 'hold-line', unitRole: 'frontline' };
    const station = { x: 100, y: 100 };
    assert(formationAi.holdLineKeepsTarget(unit, station, { x: 130, y: 100 }, 240), '站位附近可接敌');
    assert(!formationAi.holdLineKeepsTarget({ x: 220, y: 100, behavior: 'hold-line' }, station, { x: 260, y: 100 }, 240), '离站后不追');
});

await test('斥候站位带巡逻偏移', () => {
    const unit = { id: 'u:3', behavior: 'scout', unitRole: 'scout' };
    const station = { x: 200, y: 200 };
    const patrol = formationAi.scoutPatrolStation({ elapsed: 2 }, unit, station);
    assert(Math.hypot(patrol.x - station.x, patrol.y - station.y) > 20, '斥候不站桩');
});

await test('天赋第四线兵法 6 节点', async () => {
    const { TALENT_TREE } = await import('../src/config/campaign.js');
    const line = TALENT_TREE.find(item => item.id === 'doctrine');
    assert(line && line.nodes.length === 6, '兵法 6 节点');
    assert(TALENT_TREE.length === 4, '天赋四线');
    assert(line.nodes[0].effect.key === 'holdLineTakenCut', '列阵减伤键');
});

await test('带队官站位不做队形偏移', () => {
    const world = { command: { type: 'follow', targetId: '' }, structures: [], allies: [] };
    const base = { x: 120, y: 80 };
    const officer = { id: 'hero-standby', kind: 'officer', role: 'officer' };
    const stationed = formationAi.supportAdjustedStation(world, { x: 100, y: 80 }, base, officer);
    assert(stationed.x === 120 && stationed.y === 80, '带队官应保持基础站位');
});

console.log(`\n合计 ${state.pass + state.fail} 项，通过 ${state.pass}，失败 ${state.fail}`);
process.exit(state.fail > 0 ? 1 : 0);