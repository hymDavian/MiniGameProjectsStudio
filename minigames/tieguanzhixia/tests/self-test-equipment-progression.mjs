/**
 * 装备跨局养成 / 合成（docs/design/17-equipment-progression.md）验证脚本。
 *
 * 运行：node tests/self-test-equipment-progression.mjs
 * 退出码：0 全部契约通过；1 任一失败。
 *
 * 覆盖：
 *   A. 持久读取：initializeRoster 从 meta.inventory/equipment/nextItemId 载入工作副本；
 *      装备属性 + 槽位强化生效；工作副本与 meta 隔离；旧 blueprints / debrief.items 迁移后载入。
 *   B. 进程语义：战斗内拾取/装备/出售只改内存；胜利写回 inventory/equipment/nextItemId；
 *      失败不写回；debrief 仅 {runId,studyDone}；无 blueprints/forge/engrave 旧路径。
 *   C. 大厅装备操作：metaAction('equip'/'unequip') 穿脱、旧装备回背包、槽位交换、满包卸下拒绝、
 *      未解锁英雄拒绝、立即保存并可重读。
 *   D. 合成：T2 2原料、T3 4原料（含T2原料）、顺序无关、配方自动取料、已穿戴原料被拒、
 *      不足/重复/未知/配方不匹配拒绝、产物新持久ID/nextItemId递增/容量校验；保存后重读。
 *   E. 随机战边界：随机战不读取/不写持久 gear；临时 gear 每局从空开始。
 *   F. UI 静态/headless：大厅「装备」页、4 合成槽+合成/清空/放入、无「铭刻/锻造/图纸」残留；
 *      HUD 等级经验位置；结算/收藏/背包文案；grep UI 无 blueprints/engrave/forge。
 *
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'equipment-progression-test';

// ---- 0. 浏览器最小环境（早于业务模块 import） ----
const mem = new Map();
globalThis.localStorage = {
    getItem: (key) => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, value) => { mem.set(key, String(value)); },
    removeItem: (key) => { mem.delete(key); },
    clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = { 'src/runtime/project-meta.json': { projectId: PROJECT_ID } };
if (typeof globalThis.CustomEvent !== 'function') {
    globalThis.CustomEvent = class CustomEvent {
        constructor(type, options) { this.type = type; this.detail = options && options.detail; }
    };
}
globalThis.dispatchEvent = () => true;

// ---- 1. 测试运行器 ----
const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function close(actual, expected, epsilon, message) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > epsilon) throw new Error(`${message}：期望 ≈${expected}，实际 ${actual}`);
}
function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
    return JSON.stringify(value);
}
function deepEq(actual, expected, message) {
    const a = stable(actual), b = stable(expected);
    if (a !== b) throw new Error(`${message}：\n    期望 ${b}\n    实际 ${a}`);
}
const clone = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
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
        if (process.env.EQUIPMENT_TEST_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
    }
}
function readSource(relativePath) { return readFileSync(join(ROOT, relativePath), 'utf8'); }
function printSummary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

// ---- 2. 业务模块 ----
const reg = await import('../src/config/factions/registry.js');
const exp = await import('../src/config/campaignExpansion.js');
const svc = await import('../src/systems/progressService.js');
const roster = await import('../src/systems/campaignRoster.js');
const { heroEffectiveConfig } = await import('../src/systems/campaign.js');
const wl = reg.metaWhitelistOf('iron-crown');
const resetStorage = () => { mem.clear(); svc.reloadProgress(); };

const BASE_CONFIG = {
    skillCooldowns: [8, 16, 24], heroHealth: 100, heroSpeed: 100, heroAttack: 10, heroAttackRange: 90,
    heroAttackInterval: 1, shieldDamage: 50, heroRespawnSeconds: 10, shieldStun: 1,
};
const makeConfig = (base, id, bonus) => heroEffectiveConfig(base, id, bonus, 'iron-crown');

/** 新格式 progress（meta 已归一化）；cleared 6 关可解锁 guard/ranger/mage，lancer 仍锁。 */
function makeP(rawMeta = {}, extra = {}) {
    return Object.assign({
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], runs: 0, medals: 0,
        officerRole: 'guard', hero: 'guard', standby: '', meta: exp.normalizeMeta(rawMeta, wl),
    }, extra);
}
/** 最小战役世界；initializeRoster 会建 roster、读取持久 gear、refreshHero。 */
function makeWorld(p) {
    const w = {
        faction: { id: 'iron-crown' }, levelId: 1, heroId: 'guard',
        hero: { x: 0, y: 0, spawnX: 0, spawnY: 0, health: 100, maxHealth: 100, down: false },
        bonus: {}, combatConfig: {}, structures: [], map: { nodes: [] }, elapsed: 0, log: [], feedback: '',
        enemies: [], allies: [], kingOrders: 3, stats: { orders: 0, trained: 0, lost: 0, commandChanges: 0, quotaChanges: 0 },
        outcome: null, threat: 0, chapter: null, combat: { kills: 0, deaths: 0 },
        resources: { gold: 0, wood: 0, stone: 0, food: 0 },
    };
    roster.initializeRoster(w, p, BASE_CONFIG, makeConfig);
    return w;
}
function item(id, definition, grade = 0) { return { id, definition, grade }; }
function prepareSettle(w, outcome) {
    w.outcome = outcome;
    w.combat = { kills: 1, deaths: 0 };
    w.stats = { trained: 0, lost: 0, commandChanges: 0, quotaChanges: 0 };
    w.allies = []; w.enemies = []; w.threat = 0; w.chapter = null;
    return { first: true, seconds: 60, keepRate: 100, medals: 0 };
}

// =========================================================================
// A. 持久读取（initializeRoster）
// =========================================================================
async function runPersistentReadTests() {
    section('A. 持久读取：initializeRoster 载入 gear / 槽位强化 / 旧数据迁移 / 副本隔离');
    await test('initializeRoster 从 meta 载入 inventory/equipment/nextItemId；装备属性与槽位强化生效', () => {
        const raw = {
            inventory: [item('item:3', 'ash-bow'), item('item:4', 'linen-coat')],
            equipment: {
                guard: { weapon: item('item:1', 'iron-sword'), armor: item('item:2', 'iron-mail'), trinket: null },
                ranger: { weapon: null, armor: null, trinket: item('item:7', 'copper-ring') },
            },
            nextItemId: 8,
            slotUpgrades: { weapon: 1, armor: 2, trinket: 0 },
        };
        const p = makeP(raw);
        const w = makeWorld(p);
        const r = w.roster;
        deepEq(r.inventory, raw.inventory, 'r.inventory 来自 meta.inventory');
        eq(r.itemSerial, 8, 'r.itemSerial 来自 meta.nextItemId');
        eq(r.entries.guard.equipment.weapon.id, 'item:1', 'guard.weapon 载入');
        eq(r.entries.guard.equipment.armor.id, 'item:2', 'guard.armor 载入');
        eq(r.entries.guard.equipment.trinket, null, 'guard.trinket 空槽');
        eq(r.entries.ranger.equipment.trinket.id, 'item:7', 'ranger 的持久装备也载入（后续换人可用）');
        assert(!('forge' in r) && !('forgePreference' in r), 'roster 不再有 forge/forgePreference 字段');
        assert(!('blueprints' in w.metaSnapshot), 'metaSnapshot 不再含 blueprints');
        // 数值：guard 裸装 vs 带 1 档武器强化 + 2 档护甲强化
        const baseWorld = makeWorld(makeP({}));
        const weaponMul = exp.slotUpgradeMul(1), armorMul = exp.slotUpgradeMul(2);
        const expectedAttackRatio = 1 + 0.06 * weaponMul;
        const expectedHealthRatio = 1 + 0.15 * armorMul;
        close(w.combatConfig.heroAttack / baseWorld.combatConfig.heroAttack, expectedAttackRatio, 1e-9, 'heroAttack 吃武器属性×槽位强化');
        close(w.hero.maxHealth / baseWorld.hero.maxHealth, expectedHealthRatio, 1e-9, 'maxHealth 吃护甲属性×槽位强化');
        close(w.combatConfig.heroAttack, baseWorld.combatConfig.heroAttack * expectedAttackRatio, 1e-9, 'heroAttack 数值');
        close(w.hero.maxHealth, baseWorld.hero.maxHealth * expectedHealthRatio, 1e-9, 'hero.maxHealth 数值');
        // 工作副本隔离：改 r 不影响 meta / metaSnapshot
        r.inventory[0].definition = 'vanguard-blade';
        r.entries.guard.equipment.weapon.definition = 'ash-bow';
        eq(p.meta.inventory[0].definition, 'ash-bow', '改局内背包不污染 p.meta');
        eq(p.meta.equipment.guard.weapon.definition, 'iron-sword', '改局内装备不污染 p.meta');
        eq(w.metaSnapshot.inventory[0].definition, 'ash-bow', '改局内背包不污染 w.metaSnapshot');
        eq(w.metaSnapshot.equipment.guard.weapon.definition, 'iron-sword', '改局内装备不污染 w.metaSnapshot');
    });
    await test('旧 blueprints / debrief.items 经迁移进入持久背包，initializeRoster 能读取；旧字段不出现', () => {
        const raw = {
            blueprints: [{ id: 'iron-sword', definition: 'iron-sword', grade: 0 }, { id: 'x', definition: 'not-a-gear', grade: 0 }],
            debrief: {
                runId: 'run-old', studyDone: true, engravingDone: true,
                items: [{ id: 'gear:1', definition: 'ash-bow', grade: 1 }, { id: 'gear:2', definition: 'nope', grade: 0 }],
            },
            nextItemId: 1,
        };
        const p = { factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], runs: 0, medals: 0, officerRole: 'guard', hero: 'guard', standby: '', meta: raw };
        const w = makeWorld(p);
        deepEq(w.roster.inventory, [
            { id: 'legacy-bp:iron-sword', definition: 'iron-sword', grade: 0 },
            { id: 'legacy-debrief:gear:1', definition: 'ash-bow', grade: 1 },
        ], '旧图纸/旧 debrief 物品迁移为持久背包并载入本局');
        eq(w.roster.itemSerial, 1, 'legacy 物品不占用 item:<n> 序号，nextItemId 保持 1');
        assert(!('blueprints' in w.metaSnapshot), 'metaSnapshot 不再含 blueprints');
        deepEq(w.metaSnapshot.debrief, { runId: 'run-old', studyDone: true }, '旧 debrief 只保留 runId/studyDone');
        assert(!('items' in w.metaSnapshot.debrief) && !('engravingDone' in w.metaSnapshot.debrief), '旧 debrief.items/engravingDone 被清掉');
    });
}

// =========================================================================
// B. 进程语义（战斗内工作副本 → 胜利写回 / 失败不写回）
// =========================================================================
async function runLifecycleTests() {
    section('B. 进程语义：战斗内只改工作副本；胜利写回、失败不写回；无旧图纸/锻造');
    await test('战斗内拾取/装备/出售只改工作副本（meta 未立即变化）；持久 item:<n> 由 itemSerial 分配', () => {
        const p = makeP({
            inventory: [item('item:10', 'iron-sword'), item('item:11', 'vanguard-blade')],
            equipment: { guard: { weapon: item('item:9', 'ash-bow'), armor: null, trinket: null } },
            nextItemId: 12,
        });
        const before = clone(p.meta);
        const w = makeWorld(p);
        const r = w.roster;
        r.loot = [{ id: 'loot:1', definition: 'cliff-spear', grade: 0, x: w.hero.x + 10, y: w.hero.y + 10 }];
        const pickup = roster.rosterAction(w, p, 'pickup', { id: 'loot:1' });
        assert(/已拾取/.test(pickup), '拾取成功，实际：' + pickup);
        const picked = r.inventory.find((entry) => entry.definition === 'cliff-spear');
        assert(picked && picked.id === 'item:12', '拾取物使用持久 id item:<itemSerial>');
        eq(r.itemSerial, 13, 'itemSerial 递增');
        eq(r.loot.length, 0, '地面掉落移除');
        const equip = roster.rosterAction(w, p, 'equip', { hero: 'guard', id: picked.id });
        assert(/已装备/.test(equip), '装备成功，实际：' + equip);
        eq(r.entries.guard.equipment.weapon.id, 'item:12', '新武器进入 guard.weapon');
        assert(r.inventory.some((entry) => entry.id === 'item:9'), '旧武器回本局背包');
        const sell = roster.rosterAction(w, p, 'sell', { id: 'item:10' });
        assert(/已出售/.test(sell), '出售成功，实际：' + sell);
        assert(!r.inventory.some((entry) => entry.id === 'item:10'), '出售物离开本局背包');
        assert(w.resources.gold > 0, '出售给本局金币');
        // 以上均未写回 meta
        deepEq(p.meta.inventory, before.inventory, '战斗内拾取/装备/出售不立即写 meta.inventory');
        deepEq(p.meta.equipment, before.equipment, '战斗内穿脱不立即写 meta.equipment');
        eq(p.meta.nextItemId, before.nextItemId, '战斗内拾取不立即写 meta.nextItemId');
    });
    await test('胜利写回 inventory/equipment/nextItemId；debrief 仅 {runId,studyDone}；无 blueprints；下一局可读回', () => {
        const p = makeP({
            inventory: [item('item:10', 'iron-sword'), item('item:11', 'vanguard-blade')],
            equipment: { guard: { weapon: item('item:9', 'ash-bow'), armor: null, trinket: null } },
            nextItemId: 12,
        });
        const w = makeWorld(p);
        const r = w.roster;
        r.loot = [{ id: 'loot:1', definition: 'cliff-spear', grade: 0, x: w.hero.x + 10, y: w.hero.y + 10 }];
        roster.rosterAction(w, p, 'pickup', { id: 'loot:1' });
        const picked = r.inventory.find((entry) => entry.definition === 'cliff-spear');
        roster.rosterAction(w, p, 'equip', { hero: 'guard', id: picked.id });
        roster.rosterAction(w, p, 'sell', { id: 'item:10' });
        const report = prepareSettle(w, 'victory');
        roster.settleRoster(w, p, report);
        deepEq(p.meta.inventory, clone(r.inventory), '胜利写回背包（= 本局工作副本）');
        deepEq(p.meta.equipment.guard, clone(r.entries.guard.equipment), '胜利写回 guard 三槽');
        eq(p.meta.nextItemId, r.itemSerial, '胜利写回 nextItemId = r.itemSerial');
        eq(p.meta.nextItemId, 13, 'nextItemId 递增结果');
        deepEq(p.meta.debrief, { runId: r.runId, studyDone: false }, 'debrief 仅 runId/studyDone');
        assert(!('items' in p.meta.debrief) && !('engravingDone' in p.meta.debrief), 'debrief 不再有 items/engravingDone');
        assert(!('blueprints' in p.meta), 'meta 不含 blueprints');
        assert(!/图纸|铭刻|锻造/.test(report.growth || ''), 'report.growth 不再有图纸/铭刻/锻造旧引导，实际：' + report.growth);
        assert(/装备与背包已跨局保留/.test(report.growth || ''), 'report.growth 说明装备背包跨局保留');
        // 下一局 initializeRoster 能读回
        const w2 = makeWorld(p);
        deepEq(w2.roster.inventory, clone(r.inventory), '下一局读到胜利写回的背包');
        eq(w2.roster.entries.guard.equipment.weapon.id, picked.id, '下一局读到胜利写回的装备');
        eq(w2.roster.itemSerial, 13, '下一局读到 nextItemId');
        // 进修仍可用，且只消费 studyDone
        const study = roster.metaAction(p, 'study', { hero: 'guard', key: 'power' });
        assert(/进修完成/.test(study), 'debrief 仍服务进修，实际：' + study);
        eq(p.meta.debrief.studyDone, true, 'studyDone 置 true');
        eq(roster.metaAction(p, 'study', { hero: 'guard', key: 'vitality' }), '本次结算已进修或没有可用次数。', '每次结算只能进修一次');
    });
    await test('失败不写回：本局拾取/穿脱/出售后失败，meta 的 inventory/equipment/nextItemId/debrief 保持进入前', () => {
        const p = makeP({
            inventory: [item('item:10', 'iron-sword')],
            equipment: { guard: { weapon: item('item:9', 'ash-bow'), armor: null, trinket: null } },
            nextItemId: 12,
        });
        const before = { inventory: clone(p.meta.inventory), equipment: clone(p.meta.equipment), nextItemId: p.meta.nextItemId, debrief: clone(p.meta.debrief) };
        const w = makeWorld(p);
        const r = w.roster;
        r.loot = [{ id: 'loot:1', definition: 'cliff-spear', grade: 0, x: w.hero.x + 10, y: w.hero.y + 10 }];
        roster.rosterAction(w, p, 'pickup', { id: 'loot:1' });
        roster.rosterAction(w, p, 'sell', { id: 'item:10' });
        const picked = r.inventory.find((entry) => entry.definition === 'cliff-spear');
        roster.rosterAction(w, p, 'equip', { hero: 'guard', id: picked.id });
        const report = prepareSettle(w, 'defeat');
        roster.settleRoster(w, p, report);
        deepEq(p.meta.inventory, before.inventory, '失败后 inventory 保持进入前');
        deepEq(p.meta.equipment, before.equipment, '失败后 equipment 保持进入前');
        eq(p.meta.nextItemId, before.nextItemId, '失败后 nextItemId 保持');
        deepEq(p.meta.debrief, before.debrief, '失败不生成新 debrief');
        // 下一局读回失败前装备，而不是本局战利品
        const w2 = makeWorld(p);
        eq(w2.roster.entries.guard.equipment.weapon.id, 'item:9', '失败后下一局仍是原装备');
        deepEq(w2.roster.inventory, before.inventory, '失败后下一局仍是原背包');
        assert(!('blueprints' in p.meta), '失败后也无 blueprints');
    });
    await test('旧铭刻/锻造路径已移除：无 forgeBlockers/blueprints/forge 字段；旧动作不产图纸、不写 gear 之外状态', () => {
        eq(typeof roster.forgeBlockers, 'undefined', '不再导出 forgeBlockers');
        const p = makeP({ inventory: [item('item:1', 'iron-sword')], nextItemId: 2 });
        const w = makeWorld(p);
        const engrave = roster.metaAction(p, 'engrave', { id: 'item:1' });
        assert(typeof engrave === 'string' && !/铭刻|图纸/.test(engrave), '旧 engrave 动作不应成功，实际：' + engrave);
        const forge = roster.rosterAction(w, p, 'forge', { id: 'iron-sword' });
        assert(typeof forge === 'string' && !/锻造|图纸/.test(forge), '旧 forge 动作不应成功，实际：' + forge);
        assert(!('blueprints' in p.meta), 'meta 无 blueprints');
        assert(!('forgePreference' in w.roster) && !('forge' in w.roster), 'roster 无 forge 字段');
    });
}

// =========================================================================
// C. 大厅装备操作（metaAction equip/unequip）
// =========================================================================
async function runEquipActionTests() {
    section('C. 大厅装备操作：equip/unequip（穿脱、槽位交换、满包/未解锁拒绝、立即保存）');
    await test('equip：背包装备进入对应槽；旧装备回背包；再 unequip 回背包', () => {
        const p = makeP({
            inventory: [item('item:10', 'iron-sword'), item('item:11', 'vanguard-blade')],
            equipment: { guard: { weapon: item('item:9', 'ash-bow'), armor: null, trinket: null } },
            nextItemId: 12,
        });
        const equip = roster.metaAction(p, 'equip', { hero: 'guard', itemId: 'item:10' });
        assert(/装备/.test(equip), 'equip 成功提示，实际：' + equip);
        eq(p.meta.equipment.guard.weapon.id, 'item:10', '新装备进入 guard.weapon');
        deepEq(p.meta.inventory.map((entry) => entry.id), ['item:11', 'item:9'], '新装备离包，旧装备进包');
        const unequip = roster.metaAction(p, 'unequip', { hero: 'guard', slot: 'weapon' });
        assert(/已卸下/.test(unequip) && /放回背包/.test(unequip), 'unequip 成功提示应含卸下/放回背包，实际：' + unequip);
        eq(p.meta.equipment.guard.weapon, null, 'guard.weapon 空槽');
        deepEq(p.meta.inventory.map((entry) => entry.id), ['item:11', 'item:9', 'item:10'], '卸下物回背包');
    });
    await test('equip 拒绝：未解锁英雄 / 物品不在背包 / 未知物品；状态不变', () => {
        const p = makeP({
            inventory: [item('item:10', 'iron-sword')],
            equipment: { guard: { weapon: item('item:9', 'ash-bow'), armor: null, trinket: null } },
            nextItemId: 12,
        });
        const before = clone(p.meta);
        const locked = roster.metaAction(p, 'equip', { hero: 'lancer', itemId: 'item:10' });
        assert(/尚未解锁|未解锁/.test(locked), '未解锁英雄应被拒绝，实际：' + locked);
        deepEq(p.meta.inventory, before.inventory, '未解锁拒绝后背包不变');
        deepEq(p.meta.equipment, before.equipment, '未解锁拒绝后装备不变');
        const missing = roster.metaAction(p, 'equip', { hero: 'guard', itemId: 'item:missing' });
        assert(/不在背包|没有/.test(missing), '不在背包的物品应被拒绝，实际：' + missing);
        deepEq(p.meta.inventory, before.inventory, '物品不存在拒绝后背包不变');
    });
    await test('unequip 满包拒绝；非法槽位/空槽拒绝；状态不变', () => {
        const fillers = Array.from({ length: 24 }, (_, i) => item('item:' + (100 + i), i % 2 ? 'ash-bow' : 'iron-sword'));
        const p = makeP({
            inventory: fillers,
            equipment: { guard: { weapon: item('item:1', 'iron-sword'), armor: null, trinket: null } },
            nextItemId: 200,
        });
        eq(p.meta.inventory.length, 24, '前置：背包 24 件');
        const before = clone(p.meta);
        const full = roster.metaAction(p, 'unequip', { hero: 'guard', slot: 'weapon' });
        assert(/背包已满/.test(full), '满包卸下应拒绝，实际：' + full);
        deepEq(p.meta.inventory, before.inventory, '满包拒绝后背包不变');
        eq(p.meta.equipment.guard.weapon.id, 'item:1', '满包拒绝后装备仍在槽中');
        const badSlot = roster.metaAction(p, 'unequip', { hero: 'guard', slot: 'boots' });
        assert(typeof badSlot === 'string' && /没有这个装备栏/.test(badSlot), '非法槽位拒绝');
        const empty = roster.metaAction(p, 'unequip', { hero: 'guard', slot: 'armor' });
        assert(typeof empty === 'string' && /空/.test(empty), '空槽拒绝');
    });
    await test('metaAction 立即保存并可重读（equip + unequip 经 progressService 真实读写）', () => {
        resetStorage();
        svc.saveFactionProgress('iron-crown', {
            version: 3, factionId: 'iron-crown', hero: 'guard', cleared: [1], unlocked: 2,
            meta: {
                inventory: [item('item:10', 'iron-sword')],
                equipment: { guard: { weapon: item('item:9', 'ash-bow'), armor: null, trinket: null } },
                nextItemId: 12,
            },
        });
        svc.reloadProgress();
        let p = svc.getFactionProgress('iron-crown');
        roster.metaAction(p, 'equip', { hero: 'guard', itemId: 'item:10' });
        svc.reloadProgress();
        p = svc.getFactionProgress('iron-crown');
        eq(p.meta.equipment.guard.weapon.id, 'item:10', 'equip 保存后重读武器');
        deepEq(p.meta.inventory.map((entry) => entry.id), ['item:9'], 'equip 保存后重读背包');
        roster.metaAction(p, 'unequip', { hero: 'guard', slot: 'weapon' });
        svc.reloadProgress();
        p = svc.getFactionProgress('iron-crown');
        eq(p.meta.equipment.guard.weapon, null, 'unequip 保存后重读空槽');
        deepEq(p.meta.inventory.map((entry) => entry.id).sort(), ['item:10', 'item:9'].sort(), 'unequip 保存后重读背包');
    });
}

// =========================================================================
// D. 合成
// =========================================================================
async function runSynthesisTests() {
    section('D. 合成：T2/T3、顺序无关、配方取料、已穿戴拒绝、缺料/重复/未知拒绝、持久 ID/容量/保存');
    await test('T2：2 原料合成 oathblade；itemIds 顺序无关；产物 item:<next>、nextItemId+1、不耗材料', () => {
        const p = makeP({
            inventory: [item('item:10', 'iron-sword'), item('item:11', 'vanguard-blade')],
            nextItemId: 12, materials: 7,
        });
        const msg = roster.metaAction(p, 'synthesize', { itemIds: ['item:11', 'item:10'] });
        assert(/合成成功/.test(msg), 'T2 合成成功，实际：' + msg);
        deepEq(p.meta.inventory, [{ id: 'item:12', definition: 'oathblade', grade: 0 }], 'T2 产物进背包且原料消耗');
        eq(p.meta.nextItemId, 13, 'nextItemId 递增');
        eq(p.meta.materials, 7, '合成不消耗强化材料');
        assert(!('blueprints' in p.meta), '合成不产生 blueprints');
    });
    await test('4 槽 T3 + T2→T3：先用 2 原料合成 oathblade，再与 3 件 T1 合成 crown-judgement（4 原料）', () => {
        const p = makeP({
            inventory: [
                item('item:30', 'iron-sword'), item('item:31', 'vanguard-blade'),
                item('item:32', 'crown-edge'), item('item:33', 'sun-seal'), item('item:34', 'cliff-spear'),
            ],
            nextItemId: 35,
        });
        // T2：自动按配方从背包取料
        const t2 = roster.metaAction(p, 'synthesize', { recipeId: 'oathblade' });
        assert(/合成成功/.test(t2), 'T2 自动取料合成，实际：' + t2);
        const t2Item = p.meta.inventory.find((entry) => entry.definition === 'oathblade');
        assert(t2Item && t2Item.id === 'item:35', 'T2 产物 item:35');
        eq(p.meta.nextItemId, 36, 'T2 后 nextItemId=36');
        eq(p.meta.inventory.length, 4, 'T2 后背包 4 件（3 个 T1 + 1 个 oathblade）');
        // T3：4 槽，itemIds 故意打乱顺序（oathblade 是 T2 产物）
        const t3Ids = ['item:34', t2Item.id, 'item:32', 'item:33'];
        const t3 = roster.metaAction(p, 'synthesize', { itemIds: t3Ids });
        assert(/合成成功/.test(t3), 'T3 4 原料合成，实际：' + t3);
        deepEq(p.meta.inventory, [{ id: 'item:36', definition: 'crown-judgement', grade: 0 }], 'T3 产物进背包、4 原料消耗');
        eq(p.meta.nextItemId, 37, 'T3 后 nextItemId=37');
    });
    await test('配方自动取料用 recipeId；已穿戴原料被拒（itemIds 与自动配方两条路径）', () => {
        const p = makeP({
            inventory: [item('item:2', 'vanguard-blade')],
            equipment: { guard: { weapon: item('item:1', 'iron-sword'), armor: null, trinket: null } },
            nextItemId: 10,
        });
        const before = clone(p.meta);
        const explicit = roster.metaAction(p, 'synthesize', { itemIds: ['item:1', 'item:2'] });
        assert(/已穿戴/.test(explicit), 'itemIds 指向已穿戴原料应提示已穿戴，实际：' + explicit);
        deepEq(p.meta.inventory, before.inventory, '已穿戴拒绝后背包不变');
        eq(p.meta.equipment.guard.weapon.id, 'item:1', '已穿戴拒绝后装备仍在槽');
        const auto = roster.metaAction(p, 'synthesize', { recipeId: 'oathblade' });
        assert(/缺少|已穿戴/.test(auto), '自动配方缺料应返回原因，实际：' + auto);
        deepEq(p.meta.inventory, before.inventory, '自动缺料拒绝后背包不变');
        eq(p.meta.equipment.guard.weapon.id, 'item:1', '自动缺料拒绝后装备不变');
        // 同一物品在背包 + 已穿戴：itemIds 指向背包中的那件可合成（允许；用背包的那件）
        const p2 = makeP({
            inventory: [item('item:1', 'iron-sword'), item('item:2', 'vanguard-blade')],
            equipment: { guard: { weapon: item('item:50', 'iron-sword'), armor: null, trinket: null } },
            nextItemId: 10,
        });
        const ok = roster.metaAction(p2, 'synthesize', { itemIds: ['item:1', 'item:2'] });
        assert(/合成成功/.test(ok), '背包里另有同定义物品时可用背包装备合成，实际：' + ok);
        eq(p2.meta.equipment.guard.weapon.id, 'item:50', '已穿戴的旧装备不受影响');
        eq(p2.meta.inventory[0].definition, 'oathblade', '产物进背包');
    });
    await test('拒绝：缺料 / 重复原料 / 未知配方 / 槽位与配方不匹配；状态均不变', () => {
        const p = makeP({
            inventory: [item('item:10', 'iron-sword'), item('item:11', 'vanguard-blade')],
            nextItemId: 20, materials: 3,
        });
        const before = clone(p.meta);
        const cases = [
            ['缺料(itemIds)', { itemIds: ['item:10'] }],
            ['重复原料', { itemIds: ['item:10', 'item:10'] }],
            ['未知配方', { recipeId: 'no-such-recipe' }],
            ['槽位与配方不匹配', { itemIds: ['item:10', 'item:11'], recipeId: 'crown-aegis' }],
            ['无匹配配方', { itemIds: ['item:10', 'item:10'] }],
            ['空槽且无配方', { itemIds: [] }],
        ];
        for (const [label, payload] of cases) {
            const msg = roster.metaAction(p, 'synthesize', payload);
            assert(typeof msg === 'string' && !/合成成功/.test(msg), label + ' 应失败，实际：' + msg);
            deepEq(p.meta.inventory, before.inventory, label + ' 失败后背包不变');
            eq(p.meta.nextItemId, before.nextItemId, label + ' 失败后 nextItemId 不变');
            eq(p.meta.materials, before.materials, label + ' 失败后材料不变');
        }
        // 缺料（自动配方）
        const p2 = makeP({ inventory: [item('item:10', 'iron-sword')], nextItemId: 20 });
        const before2 = clone(p2.meta);
        const missing = roster.metaAction(p2, 'synthesize', { recipeId: 'oathblade' });
        assert(/缺少合成原料/.test(missing), '自动缺料应失败，实际：' + missing);
        deepEq(p2.meta.inventory, before2.inventory, '自动缺料后背包不变');
    });
    await test('已穿戴原料卸下后自动回包，可继续合成（UI 提示对应的数据链）', () => {
        const p = makeP({
            inventory: [item('item:2', 'vanguard-blade')],
            equipment: { guard: { weapon: item('item:1', 'iron-sword'), armor: null, trinket: null } },
            nextItemId: 10,
        });
        const blocked = roster.metaAction(p, 'synthesize', { itemIds: ['item:1', 'item:2'] });
        assert(/已穿戴/.test(blocked), '已穿戴原料未卸下时应被拒绝，实际：' + blocked);
        assert(!p.meta.inventory.some((entry) => entry.id === 'item:1'), '被拒后铁剑仍不在背包');
        const off = roster.metaAction(p, 'unequip', { hero: 'guard', slot: 'weapon' });
        assert(/已卸下/.test(off) && /放回背包/.test(off), '卸下应回背包，实际：' + off);
        assert(p.meta.inventory.some((entry) => entry.id === 'item:1'), '卸下后铁剑进入背包');
        eq(p.meta.equipment.guard.weapon, null, '卸下后槽位为空');
        const ok = roster.metaAction(p, 'synthesize', { itemIds: ['item:1', 'item:2'] });
        assert(/合成成功/.test(ok), '卸下后可继续合成，实际：' + ok);
        assert(p.meta.inventory.some((entry) => entry.id === 'item:10' && entry.definition === 'oathblade'), '合成产物 item:10 在背包');
        eq(p.meta.nextItemId, 11, '合成后 nextItemId=11');
        eq(p.meta.equipment.guard.weapon, null, '合成后装备槽仍为空');
    });
    await test('容量：背包 24 件时合成仍可成功（消耗 2 加入 1 = 23，不超 24）；产物/ID 正确', () => {
        const fillers = Array.from({ length: 22 }, (_, i) => item('item:' + (200 + i), i % 2 ? 'ash-bow' : 'iron-sword'));
        const p = makeP({
            inventory: [item('item:100', 'iron-sword'), item('item:101', 'vanguard-blade'), ...fillers],
            nextItemId: 300, materials: 5,
        });
        eq(p.meta.inventory.length, 24, '前置：背包 24 件');
        const msg = roster.metaAction(p, 'synthesize', { itemIds: ['item:100', 'item:101'] });
        assert(/合成成功/.test(msg), '满包合成应成功，实际：' + msg);
        eq(p.meta.inventory.length, 23, '消耗 2 加入 1 → 23 件（≤24）');
        assert(p.meta.inventory.some((entry) => entry.id === 'item:300' && entry.definition === 'oathblade'), '产物 item:300 在背包');
        eq(p.meta.nextItemId, 301, 'nextItemId 递增');
        assert(p.meta.inventory.every((entry) => entry.id !== 'item:100' && entry.id !== 'item:101'), '原料已消耗');
    });
    await test('合成立即保存并可重读（真实 progressService 往返）', () => {
        resetStorage();
        svc.saveFactionProgress('iron-crown', {
            version: 3, factionId: 'iron-crown', hero: 'guard', cleared: [1], unlocked: 2,
            meta: {
                inventory: [item('item:10', 'iron-sword'), item('item:11', 'vanguard-blade')],
                equipment: { guard: { weapon: item('item:9', 'ash-bow'), armor: null, trinket: null } },
                nextItemId: 12, materials: 1,
            },
        });
        svc.reloadProgress();
        let p = svc.getFactionProgress('iron-crown');
        const msg = roster.metaAction(p, 'synthesize', { itemIds: ['item:10', 'item:11'] });
        assert(/合成成功/.test(msg), '合成成功，实际：' + msg);
        svc.reloadProgress();
        p = svc.getFactionProgress('iron-crown');
        deepEq(p.meta.inventory, [{ id: 'item:12', definition: 'oathblade', grade: 0 }], '合成结果保存后重读');
        eq(p.meta.nextItemId, 13, 'nextItemId 保存后重读');
        eq(p.meta.equipment.guard.weapon.id, 'item:9', '合成不改变已穿戴装备');
        // materials 属全局层（metaGlobal），不在阵营层往返中比较；合成不耗材料已在内存测试（D1/D4）断言。
    });
}

// =========================================================================
// E. 随机战边界（静态；随机战自己的掉落/满包测试在 self-test-hero-rules）
// =========================================================================
async function runRandomBoundaryTests() {
    section('E. 随机战边界：不读取/不写战役持久 gear；临时装备每局重置');
    await test('随机战关键模块无 inventory/equipment/nextItemId/配方/槽位强化引用', () => {
        const files = [
            'src/systems/randomBattle.js', 'src/systems/randomBattleHeroes.js',
            'src/systems/randomBattleOrders.js', 'src/systems/randomBattleEconomy.js',
        ];
        const hits = [];
        const forbidden = [/\.inventory\b/, /\.equipment\b/, /\bnextItemId\b/, /\bINVENTORY_LIMIT\b/, /\bEQUIPMENT_RECIPES\b/, /\bEQUIPMENT_DROPS\b/, /\bslotUpgrades\b/, /\bmetaSnapshot\.(inventory|equipment)\b/];
        for (const file of files) {
            const source = readSource(file);
            for (const pattern of forbidden) if (pattern.test(source)) hits.push(file + ' :: ' + pattern);
        }
        deepEq(hits, [], '随机战不应引用战役持久 gear 字段/配方/槽位强化');
    });
    await test('随机战装备账本每局从空 items 开始；仍用 RANDOM_BATTLE.gear / 临时 item', () => {
        const src = readSource('src/systems/randomBattleHeroes.js');
        assert(/world\.gear = \{[\s\S]{0,120}?items: \[\]/.test(src), 'createBattleHeroes 应每局新建空 gear.items');
        assert(/hero: emptyGearSlots\(\), officer: emptyGearSlots\(\)/.test(src), 'createBattleHeroes 应初始化英雄/带队官各 3 个空槽（2B；不受战役持久 gear 影响）');
        assert(/noteBattleKill/.test(src), '随机战仍保留自己的击杀掉落逻辑');
    });
}

// =========================================================================
// F. UI 静态断言
// =========================================================================
async function runUiTests() {
    section('F. UI：大厅装备页/4合成槽/无旧铭刻锻造；HUD等级经验位置；结算与收藏新文案');
    await test('UI 全量 grep 无 blueprints/engrave/forge/铭刻/图纸/锻造残留（src/ui 所有 JS）', () => {
        const uiFiles = readdirSync(join(ROOT, 'src/ui'), { recursive: true }).filter((name) => name.endsWith('.js'));
        const hits = [];
        for (const name of uiFiles) {
            const source = readFileSync(join(ROOT, 'src/ui', name), 'utf8').replace(/forge-prince/gi, '');
            if (/blueprint|engrave|forge|铭刻|图纸|锻造/i.test(source)) hits.push(name);
        }
        deepEq(hits, [], 'UI 仍有旧铭刻/图纸/锻造/blueprints/engrave/forge 引用');
        assert(uiFiles.length > 0, '应扫描到 UI 文件');
    });
    await test('大厅：成长页签为「熟练/进修/装备/槽位强化/军功/周目」；装备页有 4 合成槽+放入配方/清空/合成', () => {
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        const layout = readSource('src/ui/game/campaignLayout.js');
        assert(/\[\s*'equipment'\s*,\s*'装备'\s*\]/.test(expUi), '大厅成长页应有「装备」页签');
        assert(/\[\s*'slot'\s*,\s*'槽位强化'\s*\]/.test(expUi), '旧「装备强化」应改名「槽位强化」');
        assert(!/\[\s*'engrave'\s*,\s*'铭刻'\s*\]/.test(expUi), '大厅不再有「铭刻」页签');
        for (const id of ['campaign-equip-hero', 'campaign-equip-summary', 'campaign-equip-slots', 'campaign-equip-bag', 'campaign-equip-detail', 'campaign-synth-slots', 'campaign-synth-status', 'campaign-synth-actions']) {
            assert(expUi.includes(id) || layout.includes(id), '装备页缺少容器 #' + id);
        }
        assert(/\[0,\s*1,\s*2,\s*3\]\.map/.test(expUi), '合成槽应固定渲染 4 格');
        assert(/'synth-clear'/.test(expUi) && /'synth-confirm'/.test(expUi), '合成槽应有「清空」「合成」按钮');
        assert(/'recipe-fill'/.test(expUi) && /'synth-add'/.test(expUi), '应支持「放入合成槽」与「加入合成槽」');
        assert(/装备与背包跨局保留/.test(expUi), '大厅装备页应说明装备/背包跨局保留');
        assert(/本页穿脱、合成立即保存/.test(expUi), '应说明大厅操作立即保存');
        assert(/失败不结算本局装备变化/.test(expUi), '应说明失败不结算战斗内装备变化');
        assert(/report\.growth/.test(readSource('src/ui/game/CampaignUi.js')), '结算面板应展示 report.growth');
    });
    await test('战斗内：页签为「队伍/技能装备/背包/营地」（无锻造）；背包标题「持久背包」+ 持久提示', () => {
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        assert(/chips\(\[\['team', '队伍'\], \['gear', '技能装备'\], \['bag', '背包'\], \['camp', '营地'\]\]\)/.test(expUi), '战斗内页签应无「锻造」');
        assert(!/\[\[.*'forge'.*\]\]/.test(expUi), '战斗内不应再注册 forge 页签');
        assert(expUi.includes('campaign-bag-persist-note'), '战斗背包应有持久化提示元素');
        assert(/胜利结算后本局拾取\/调整会保留；失败不结算本局装备变化/.test(expUi), '战斗背包应写明胜利保留/失败不结算');
        assert(/setText\(this\.refs\['campaign-bag-title'\], '持久背包 ' \+/.test(expUi), '战斗背包标题应为「持久背包 n/24」');
    });
    await test('HUD 等级经验：左上英雄血条区徽章+经验条；可见文本仅 Lv+经验 A/B；完整信息在 aria/队伍页；随机战隐藏', () => {
        const layout = readSource('src/ui/game/campaignLayout.js');
        const ui = readSource('src/ui/game/CampaignUi.js');
        assert(/cc-left-stack.*HERO_STATUS/s.test(layout) && /cc-sketch-panel/.test(layout) && /VITALS/.test(layout), '等级挂英雄卡；减益左列；守备在草图面板');
        assert(/id="campaign-level-xp"/.test(layout) && /cc-level-hud/.test(layout), '应为高亮徽章容器 #campaign-level-xp');
        assert(/id="hero-level-slot"/.test(readSource('src/ui/game/DrillUi.js')), '英雄状态卡应预留等级挂载槽 #hero-level-slot');
        assert(/heroLevelSlot[\s\S]{0,160}appendChild\(levelXpEl\)/.test(ui), 'CampaignUi 挂载时把等级/经验节点搬进英雄状态卡');
        assert(/data-level-pill/.test(layout) && /data-level-bar/.test(layout), '应有等级徽章与经验进度条');
        assert(/data-level-text> · 经验 0\/40</.test(layout), '初始可见文本应仅为“ · 经验 0/40”');
        const mainBlock = ui.slice(ui.indexOf('const mainText = info.maxLevel'), ui.indexOf('set(this.els.levelPill'));
        assert(mainBlock.length > 0 && /已满级/.test(mainBlock) && /经验 ' \+ info\.xp \+ '\/' \+ info\.threshold/.test(mainBlock), '可见 mainText 应为“ · 已满级”/“ · 经验 A/B”');
        assert(!/距下一级|技能点/.test(mainBlock), '可见 mainText 不应含“距下一级/技能点”');
        const fullStart = ui.indexOf('const fullInfo = info.maxLevel');
        const fullBlock = ui.slice(fullStart, ui.indexOf('const label =', fullStart));
        const labelAt = ui.indexOf('const label =', fullStart);
        assert(/距下一级/.test(fullBlock) && /技能点 ' \+ points/.test(ui.slice(labelAt, ui.indexOf('aria-label', labelAt))), '完整信息应保留在 aria/title（非可见文本）');
        assert(/rosterLevelInfo/.test(ui) && /skillPointsLeft\(world\.roster/.test(ui), 'HUD 应用 rosterLevelInfo/skillPointsLeft 计算');
        assert(/els\.levelXp\.hidden = true/.test(ui) || /els\.levelXp\.hidden\s*=\s*true/.test(ui), '随机战应隐藏等级经验');
    });
    await test('结算/收藏：report.growth/mastery + 装备跨局保留；收藏摘要「装备」计数；无旧图纸/铭刻引导', () => {
        const campaignUi = readSource('src/ui/game/CampaignUi.js');
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        assert(/report\.growth/.test(campaignUi) && /report\.mastery/.test(campaignUi), '结算面板应展示 report.growth/mastery');
        const growth = (readSource('src/systems/campaignRoster.js').match(/report\.growth='([^']*)'/) || [])[1] || '';
        assert(/装备与背包已跨局保留/.test(growth), 'report.growth 应说明装备与背包已跨局保留，实际：' + growth);
        assert(/成长 → 装备/.test(growth), 'report.growth 应指向大厅「成长 → 装备」，实际：' + growth);
        assert(!/图纸|铭刻|锻造/.test(growth), 'report.growth 不得再出现旧图纸/铭刻/锻造引导');
        assert(!/图纸|铭刻|锻造|blueprint|engrave|forge/i.test(campaignUi.replace(/forge-prince/gi, '')), '结算面板不得再出现旧图纸/铭刻/锻造引导');
        assert(/countOwnedEquipment\(m\)/.test(expUi), '收藏摘要应使用 countOwnedEquipment 计算装备数量');
        assert(/· 装备 ' \+ countOwnedEquipment/.test(expUi), '收藏摘要应显示装备数量');
        assert(!/图纸|铭刻|锻造/.test(expUi), '大厅 UI 不得再出现旧图纸/铭刻/锻造文案');
        const summary = readSource('src/systems/campaignCollection.js');
        assert(/master-smith/.test(summary) && /军械收藏家/.test(summary) && /拥有10件装备/.test(summary), 'master-smith 称号应改为军械收藏家/拥有10件装备');
    });
    await test('科技优先研究仍在科技页（campaign:tech-priority）；旧锻造页的 campaign-tech-choice 已移除', () => {
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        const campaignUi = readSource('src/ui/game/CampaignUi.js');
        const layout = readSource('src/ui/game/campaignLayout.js');
        assert(!expUi.includes('campaign-tech-choice') && !layout.includes('campaign-tech-choice'), '旧锻造页的 campaign-tech-choice 选择器应移除');
        assert(/data-tech-action="priority"/.test(campaignUi) && /campaign:tech-priority/.test(campaignUi), '科技树「优先」按钮与 campaign:tech-priority 事件仍保留');
        assert(/id="campaign-tech-detail"/.test(layout), '科技详情容器仍保留');
    });
    await test('已穿戴槽位也可点击查看配方（task-13）：槽卡 select-item/aria-pressed、装备槽查找、已穿戴禁用提示、卸下不误触并回包', () => {
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        const css = readSource('src/ui/game/campaign.css');
        const selectedSlotAt = expUi.indexOf('const selectedSlot = this.equipSelected === item.id;');
        const nonEmpty = expUi.slice(selectedSlotAt, expUi.indexOf("}).join('');", selectedSlotAt));
        assert(selectedSlotAt > 0 && /ce-equip-slot\$\{selectedSlot \? ' is-selected' : ''\}/.test(nonEmpty), '非空槽卡应有 is-selected 高亮');
        assert(/role="button"/.test(nonEmpty) && /aria-pressed="\$\{selectedSlot\}"/.test(nonEmpty), '非空槽卡应 role=button 且带 aria-pressed');
        assert(/data-ce-action="select-item"/.test(nonEmpty) && /data-id="\$\{esc\(item\.id\)\}"/.test(nonEmpty), '非空槽卡应可 select-item 并带物品 id');
        // 空槽仍是信息卡：在空槽分支内不得有 data-ce-action/aria-pressed
        const emptyAt = expUi.lastIndexOf('if (!item || !d) {', selectedSlotAt);
        const emptyBlock = expUi.slice(emptyAt, selectedSlotAt);
        assert(/ce-equip-slot is-empty/.test(emptyBlock), '空槽仍是 is-empty 信息卡');
        assert(!/data-ce-action/.test(emptyBlock) && !/aria-pressed/.test(emptyBlock), '空槽不应绑定 select-item/aria-pressed');
        // select-item 允许在背包或装备槽中找到；选中清理同时查两处
        assert(/const inBag = m\.inventory\.some\(item => item\.id === id\)/.test(expUi), 'select-item 应查背包');
        assert(/const equipped = findEquippedItem\(m, id\)/.test(expUi), 'select-item 应查装备槽');
        assert(/if \(!inBag && !equipped\)/.test(expUi), 'select-item 应接受“在背包或在装备槽”的物品');
        assert(/const ownedIds = new Set\(bagIds\)/.test(expUi) && /Object\.values\(m\.equipment \|\| \{\}\)\.forEach\(slotsOfHero =>/.test(expUi), '选中清理应同时查背包与装备槽');
        assert(/const equippedAt = selectedBag \? null : findEquippedItem\(m, this\.equipSelected\)/.test(expUi), '详情可从已穿戴槽位解析');
        // 已穿戴详情/禁用
        assert(/data-selected-equipped="\$\{selectedEquipped \? '1' : '0'\}"/.test(expUi), '详情应带 data-selected-equipped');
        assert(/'已穿戴（' \+ name\(factionId, equippedAt\.hero\) \+ ' · ' \+/.test(expUi), '详情文本应显示“已穿戴（英雄 · 槽位）”');
        assert(/已穿戴，需先卸下才能加入合成槽/.test(expUi), '已穿戴时加入合成槽提示先卸下');
        assert(/addDisabled = inSlots \|\| this\.synthSlots\.length >= 4 \|\| selectedEquipped/.test(expUi), '已穿戴时 synth-add 应禁用');
        assert(/selectedEquipped \? '' : button\('装备', 'equip'/.test(expUi), '已穿戴时详情不显示“装备”按钮');
        assert(/button\('放入合成槽', 'recipe-fill',[\s\S]{0,140}?!info\.ok\)/.test(expUi), 'recipe-fill 应以 !info.ok 禁用');
        assert(/ce-recipe-why/.test(expUi) && /已穿戴的需先卸下/.test(expUi), '已穿戴缺料时显示 .ce-recipe-why 的“已穿戴的需先卸下”');
        // 卸下独立于选中：closest 取最近动作；unequip 走 metaAction 并把回包物品设为选中
        assert(/const b = e\.target\.closest\('\[data-ce-action\]'\)/.test(expUi), '点击内层“卸下”应优先取最近的 data-ce-action，而非外层槽卡 select-item');
        assert(/if \(action === 'unequip'\)[\s\S]{0,800}?metaAction\(p, 'unequip'/.test(expUi), 'unequip 应执行 metaAction 而非只选中');
        assert(expUi.includes('if (beforeItem && after.inventory.some(item => item.id === beforeItem.id)) this.equipSelected = beforeItem.id;'), '卸下后应自动选中回包物品');
        assert(/\.ce-equip-slot\.is-selected/.test(css), '选中槽卡应有高亮样式');
    });
}

// =========================================================================
// 入口
// =========================================================================
await runPersistentReadTests();
await runLifecycleTests();
await runEquipActionTests();
await runSynthesisTests();
await runRandomBoundaryTests();
await runUiTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
