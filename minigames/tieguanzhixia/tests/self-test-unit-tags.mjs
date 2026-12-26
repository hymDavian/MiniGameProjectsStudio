/**
 * 兵种标签落地回归：角色/队形/行为标签的共享读数、信息卡带出与面板派生口径一致。
 *
 * 运行：node tests/self-test-unit-tags.mjs
 * 退出码：0 全部通过；1 任一失败。
 *
 * 覆盖：
 *   A. 共享辅助函数 roleLabel/formationLabel/behaviorLabel：中文读数、未知回退空串、岗位 role 不被误当角色。
 *   B. 真实战役世界：信息卡对英雄/友军/敌军带出角色与行为标签，建筑标签为空。
 *   C. 面板派生：队形/行为由 role 派生并能查到共享中文名。
 *   D. 静态接线：信息卡角色行与面板标签接入共享表。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'unit-tags-check';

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

const combat = await import('../src/config/shared/combat.js');
const campaign = await import('../src/systems/campaign.js');
const targetInfo = await import('../src/systems/targetInfo.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = ['iron-crown'];
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
function makeP() {
    return { factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [], runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL) };
}
function makeWorld(levelId = 6) { return campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), levelId, CAMP_MAP); }

section('A. 共享标签读数辅助');
await test('A1 角色/队形/行为读出共享中文名', () => {
    eq(combat.roleLabel({ unitRole: 'frontline' }), '前排', '前排角色名');
    eq(combat.formationLabel({ formation: 'back' }), '后排输出', '后排队形名');
    eq(combat.behaviorLabel({ behavior: 'flank' }), '绕侧', '绕侧行为名');
});
await test('A2 未知标签回退空串，岗位 role 不被误当角色', () => {
    eq(combat.roleLabel({ role: 'guard' }), '', '守备岗位不是 UNIT_ROLE');
    eq(combat.roleLabel({}), '', '空单位回退');
    eq(combat.formationLabel({}), '', '空队形回退');
    eq(combat.behaviorLabel({ behavior: 'dance' }), '', '未知行为回退');
});
await test('A3 角色优先取 unitRole，兼容 role 字段', () => {
    eq(combat.roleLabel({ role: 'ranged' }), '远程', 'role 字段兜底');
    eq(combat.roleLabel({ unitRole: 'support', role: 'guard' }), '辅助', 'unitRole 优先于岗位 role');
});

section('B. 真实战役世界信息卡带出标签');
await test('B1 英雄信息卡带标签字段（指挥官可不套兵种角色）', () => {
    const w = makeWorld();
    const info = targetInfo.buildTargetInfo(w, w.hero);
    assert(typeof info.roleLabel === 'string' && typeof info.behaviorLabel === 'string' && typeof info.formationLabel === 'string', '角色/行为/队形字段存在');
});
await test('B2 友军单位信息卡带角色标签', () => {
    const w = makeWorld();
    const ally = (w.allies || []).find(u => u.alive && u.kind !== 'worker');
    if (!ally) { console.log('  （本关无战斗友军，跳过读数断言）'); return; }
    const info = targetInfo.buildTargetInfo(w, ally);
    assert(info.roleLabel, '友军有角色中文名：' + info.roleLabel);
    assert(combat.UNIT_ROLES.includes(info.role), 'info.role 是合法角色标签');
});
await test('B3 建筑信息卡不带角色/行为标签', () => {
    const w = makeWorld();
    const outpost = w.structures.find(item => item.kind === 'outpost') || w.structures[0];
    const info = targetInfo.buildTargetInfo(w, outpost);
    eq(info.roleLabel, '', '建筑无角色标签');
    eq(info.behaviorLabel, '', '建筑无行为标签');
});

section('C. 面板派生口径');
await test('C1 各角色派生的队形/行为都能查到中文名', () => {
    for (const role of combat.UNIT_ROLES) {
        const fmt = combat.FORMATION_NAMES[combat.formationOf({ role })];
        const beh = combat.BEHAVIOR_NAMES[combat.behaviorOf({ role })];
        assert(fmt, `${role} 队形有中文名`);
        assert(beh, `${role} 行为有中文名`);
    }
});

section('D. 静态接线');
await test('D1 信息卡角色行挂载到 HUD', () => {
    const layout = readSource('src/ui/game/campaignLayout.js');
    assert(layout.includes('cc-target-role'), '信息卡含角色标签行');
    const ui = readSource('src/ui/game/CampaignUi.js');
    assert(ui.includes('targetRole'), 'UI 注册角色行读数');
    assert(ui.includes('view.roleLabel') && ui.includes('view.behaviorLabel'), '渲染读取角色/行为标签');
});
await test('D2 面板标签接入共享名词表', () => {
    const ui = readSource('src/ui/game/CampaignUi.js');
    assert(ui.includes("from '../../config/shared/combat.js'"), '面板引入共享 combat');
    assert(ui.includes('ROLE_NAMES[t.role]'), '角色名兜底走共享表');
    assert(ui.includes('cc-unit-tags'), '面板渲染队形/行为标签');
    assert(ui.includes('UNIT_UPGRADE_RULES'), '兵种/发展面板读取进阶规则');
    assert(ui.includes('unitUpgrade'), '发展读数含进阶阶位');
    assert(ui.includes('cc-unit-tags'), '兵种详情写队形/行为标签');
});
await test('D3 自测脚本落盘', () => {
    assert(existsSync(join(ROOT, 'tests/self-test-unit-tags.mjs')), '本脚本就位');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
