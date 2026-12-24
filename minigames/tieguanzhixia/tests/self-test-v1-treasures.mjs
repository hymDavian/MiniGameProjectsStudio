/**
 * V1.1 第二批 B：局内一次性宝物验证（docs/design/15-version-roadmap-and-content.md §3）。
 *
 * 运行：node tests/self-test-v1-treasures.mjs
 * 覆盖：
 *   A. 配置：六件四类、关卡门槛、确定性掉落选取。
 *   B. 内核：加成/光环汇总与夹紧、掉落门槛、拾取不写持久背包、即时效果。
 *   C. 真实战役世界：level 2 零掉落（基线保护）、level 3 掉宝物、拾取后英雄属性与友军光环真实生效、结算不写存档。
 *   D. 静态接线：UI 读数、itemName 兼容、roster 接线。
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-treasures-test';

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

const reg = await import('../src/config/factions/registry.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const treasures = await import('../src/config/battleTreasures.js');
const core = await import('../src/systems/battleTreasureCore.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const campaign = await import('../src/systems/campaign.js');
const roster = await import('../src/systems/campaignRoster.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = (over = {}) => Object.assign({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
}, over);
function makeWorld(levelId = 3) {
    const p = makeP();
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, p, levelId, CAMP_MAP);
    return { w, p };
}
function fakeEnemy(w, over = {}) {
    return Object.assign({
        id: 'foe:treasure-probe', kind: 'commander', x: w.hero.x + 20, y: w.hero.y,
        alive: true, health: 1, maxHealth: 1, rosterRewarded: false,
    }, over);
}

section('A. 宝物配置');
await test('A1 六件四类、字段完整、确定性选取', () => {
    eq(treasures.BATTLE_TREASURES.length, 6, '六件宝物');
    eq(treasures.TREASURE_KINDS.length, 4, '四类');
    const kinds = new Set();
    for (const def of treasures.BATTLE_TREASURES) {
        assert(treasures.TREASURE_KINDS.includes(def.kind), def.id + ' 类型合法');
        assert(def.name && def.brief, def.id + ' 有名称与说明');
        assert(def.bonus || def.aura || def.effect, def.id + ' 至少有一条生效路径');
        assert(!treasures.battleTreasureById(def.id + '-x'), '未知 id 返回 null');
        kinds.add(def.kind);
    }
    eq(kinds.size, 4, '四类都有代表');
    eq(treasures.battleTreasureById('war-banner').bonus.heroAttackMul, 0.12, '战旗攻击加成');
    eq(treasures.TREASURE_MIN_LEVEL, 3, '第三关起开放');
    const world = { levelId: 3, roster: { kills: 1 } };
    const a = treasures.treasureForDrop(world, { kind: 'commander' });
    const b = treasures.treasureForDrop(world, { kind: 'commander' });
    eq(a.id, b.id, '同输入同结果（不引随机）');
    assert(treasures.BATTLE_TREASURES.includes(a), '取到配置内宝物');
});

section('B. 共享内核');
await test('B1 加成/光环汇总与夹紧', () => {
    const w = { roster: { treasures: ['war-banner', 'ember-core', 'iron-buckler', 'march-horn'] } };
    const bonus = core.treasureBonus(w);
    close(bonus.heroAttackMul, 0.12, 1e-6, '英雄攻击 +12%');
    close(bonus.heroSkillMul, 0.15, 1e-6, '技能 +15%');
    close(bonus.heroHealthMul, 0.15, 1e-6, '生命 +15%');
    const aura = core.treasureAura(w);
    close(aura.move, 0.12, 1e-6, '移速光环');
    close(aura.taken, 0.14, 1e-6, '减伤光环累加');
    const empty = core.treasureBonus({ roster: {} });
    eq(empty.heroAttackMul, 0, '无宝物零加成');
    const clamped = core.treasureAura({ roster: { treasures: Array(20).fill('march-horn') } });
    assert(clamped.move <= 0.6 && clamped.taken <= 0.6, '光环累加有上限');
});
await test('B2 掉落门槛：低关卡/普通敌人不掉，第三关首领掉', () => {
    eq(core.treasureDropAllowed({ levelId: 2 }, { kind: 'commander' }), false, 'level 2 不掉（基线保护）');
    eq(core.treasureDropAllowed({ levelId: 3 }, { kind: 'grunt' }), false, '普通敌兵不掉');
    eq(core.treasureDropAllowed({ levelId: 3 }, { kind: 'commander' }), true, '关底敌将掉');
    eq(core.treasureDropAllowed({ levelId: 4 }, { boss: true }), true, '野怪首领掉');
    eq(core.treasureDropAllowed({ levelId: 4 }, { elite: true }), true, '精英野怪掉');
    const w = { levelId: 3, roster: { kills: 0, serial: 0, loot: [] } };
    const item = core.dropBattleTreasure(w, { kind: 'commander', x: 10, y: 20 });
    assert(item && item.treasure && item.name && item.definition, '宝物 loot 结构完整');
    eq(w.roster.loot.length, 1, '进同一条地上掉落列表');
    eq(core.dropBattleTreasure({ levelId: 2, roster: { kills: 0, serial: 0, loot: [] } }, { kind: 'commander', x: 0, y: 0 }), null, '低关卡返回 null');
});
await test('B3 拾取不写持久背包、即时效果只改本局', () => {
    const w = {
        levelId: 3, kingOrders: 2, resources: { gold: 10, wood: 5 },
        roster: { treasures: [], loot: [], inventory: [], serial: 1 },
    };
    const loot = { id: 'treasure:1', treasure: true, definition: 'war-banner', name: '战旗碎片', x: 0, y: 0 };
    w.roster.loot.push(loot);
    const message = core.takeBattleTreasure(w, loot);
    assert(message.includes('战旗碎片') && message.includes('只在本局生效'), '拾取文案说明本局生效');
    eq(w.roster.treasures.join(','), 'war-banner', '写入本局宝物');
    eq(w.roster.inventory.length, 0, '不写持久背包');
    eq(w.roster.loot.length, 0, '地上条目移除');
    const seal = { id: 'treasure:2', treasure: true, definition: 'king-seal', name: '王令密印', x: 0, y: 0 };
    w.roster.loot.push(seal);
    core.takeBattleTreasure(w, seal);
    eq(w.kingOrders, 3, '王令密印补 1 次国王令');
    const cache = { id: 'treasure:3', treasure: true, definition: 'supply-cache', name: '补给密匣', x: 0, y: 0 };
    w.roster.loot.push(cache);
    core.takeBattleTreasure(w, cache);
    eq(w.resources.gold, 90, '补给密匣补金');
    eq(w.resources.wood, 65, '补给密匣补木');
    // 重复拾取同一件只结算即时效果，不重复记入本局清单。
    const before = w.roster.treasures.length;
    const dup = { id: 'treasure:4', treasure: true, definition: 'king-seal', name: '王令密印', x: 0, y: 0 };
    w.roster.loot.push(dup);
    assert(core.takeBattleTreasure(w, dup).includes('已拥有'), '重复宝物有提示');
    eq(w.roster.treasures.length, before, '不重复记入');
    eq(w.kingOrders, 4, '即时效果仍结算');
});

section('C. 真实战役世界');
await test('C1 level 2 零掉落（V0.5 基线隔离），level 3 首领掉宝物', () => {
    const { w: low } = makeWorld(2);
    roster.rosterKill(low, fakeEnemy(low), null);
    eq(low.roster.loot.filter(item => item.treasure).length, 0, '基线关卡不掉宝物');
    const { w } = makeWorld(3);
    roster.rosterKill(w, fakeEnemy(w), null);
    eq(w.roster.loot.filter(item => item.treasure).length, 1, '第三关关底掉一件');
    eq(w.roster.treasures.length, 0, '未拾取时本局清单为空');
});
await test('C2 真实拾取：英雄攻击按宝物提升，且不写跨局存档', () => {
    const { w, p } = makeWorld(3);
    const beforeAttack = w.combatConfig.heroAttack;
    const loot = { id: 'treasure:probe', treasure: true, definition: 'war-banner', name: '战旗碎片', x: w.hero.x, y: w.hero.y };
    w.roster.loot.push(loot);
    const message = roster.rosterAction(w, p, 'pickup', { id: loot.id });
    assert(message.includes('本局宝物'), '拾取走宝物分支');
    eq(w.roster.treasures.join(','), 'war-banner', '本局宝物清单');
    eq(w.roster.inventory.length, 0, '持久背包未增加');
    eq(w.metaSnapshot.inventory.length, 0, 'meta 快照未增加');
    eq(w.roster.loot.some(item => item.id === loot.id), false, '地上条目移除');
    assert(w.combatConfig.heroAttack > beforeAttack, '英雄攻击真实提升');
    close(w.combatConfig.heroAttack / beforeAttack, 1.12, 0.02, '约 +12%');
    // 结算只写持久装备/背包等，宝物不写回 meta。
    w.outcome = 'victory';
    const report = { first: false, medals: 0 };
    roster.settleRoster(w, p, report);
    eq(p.meta.treasures, undefined, '结算不写 treasures 到存档');
    eq(p.meta.inventory.length, 0, '存档背包仍为空');
});
await test('C3 光环宝物在 tickRoster 后叠到友军，且与英雄光环同口径', () => {
    const { w } = makeWorld(3);
    const ally = w.allies.find(unit => unit.alive && unit.kind !== 'worker');
    assert(ally, '需要一名在场友军');
    w.roster.treasures = ['march-horn', 'iron-buckler'];
    roster.tickRoster(w, 0.05);
    assert(ally.auraMove > 1.1, '移速光环叠加生效');
    assert(ally.auraTaken < 0.9, '减伤光环叠加生效');
    const move = ally.auraMove, taken = ally.auraTaken;
    w.roster.treasures = [];
    roster.tickRoster(w, 0.05);
    assert(Math.abs(ally.auraMove - move) > 1e-6 && Math.abs(ally.auraTaken - taken) > 1e-6, '撤掉宝物后光环复位');
});
await test('C4 treasureSummary 供 UI 读数', () => {
    const { w } = makeWorld(3);
    const s = core.treasureSummary(w);
    eq(s.owned.length, 0, '初始无宝物');
    eq(s.total, 6, '配置总数');
    const item = core.dropBattleTreasure(w, { kind: 'commander', x: w.hero.x, y: w.hero.y });
    assert(item, '掉一件');
    eq(core.treasureSummary(w).onGround, 1, '地上一件');
});

section('D. 静态接线');
await test('D1 UI 读数、itemName 兼容与 roster 接线', () => {
    const ui = readSource('src/ui/game/CampaignExpansionUi.js');
    assert(ui.includes('treasureSummary(w)'), '背包页读宝物摘要');
    assert(ui.includes('本局宝物'), '背包页展示本局宝物');
    assert(ui.includes('只在本局生效'), '明确不跨局');
    assert(/const itemName = item => \{ if \(item && item\.name\)/.test(ui), 'itemName 兼容宝物 loot 的 name');
    const src = readSource('src/systems/campaignRoster.js');
    assert(src.includes("from './battleTreasureCore.js'"), '名册导入宝物内核');
    assert(src.includes('treasures:[]'), '本局清单初始化');
    assert(src.includes('dropBattleTreasure(w,enemy)'), '击杀掉落接线');
    assert(src.includes('const tb=treasureBonus(w)'), '英雄加成接线');
    assert(src.includes('const tAura=treasureAura(w)'), '友军光环接线');
    assert(src.includes('if(loot.treasure){const message=takeBattleTreasure(w,loot);refreshHero(w);return message;}'), '拾取分支优先处理宝物');
    const settle = readSource('src/systems/campaignRoster.js');
    assert(!/m\.treasures\s*=/.test(settle), '结算不写 meta.treasures');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
