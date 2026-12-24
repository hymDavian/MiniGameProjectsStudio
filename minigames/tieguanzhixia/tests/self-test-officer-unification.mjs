/**
 * 带队官统一 Phase 2A（docs/design/18-officer-unification.md）验证脚本。
 *
 * 运行：node tests/self-test-officer-unification.mjs
 * 退出码：0 全部契约通过；1 任一失败。
 *
 * 覆盖：
 *   A. 共享 officerUnit：chooseStandbyHeroId / createOfficer / assignOfficer / officerOf / isOfficer / isSquadCombatant。
 *   B. 随机战真实 standby：guard active + ranger standby → officer=真实 ranger、同对象别名、不在 allies（3A 方案 A）、非 officer:1；
 *      ranger rapid-volley / lancer lancer-charge / mage rejuvenation 通过随机 hooks.damageEnemy 真实生效；
 *      无待命/一英雄 → 无 officer、空态 feedback、heroSummary.officer=null、equipGear/setOfficerMode 拒绝；
 *      p.standby 指向未拥有英雄不被选中；随机 officer 装备/岗位回归；不继承战役成长仍成立。
 *   C. 战役：真实 standby、world.officer===roster.officer、不在 allies、属性/装备/光环/复活/swap/retire/rejoin
 *      与 levelId<2/无 standby/未拥有 standby 行为不回归；真实 ranger 副技能可经共享自动技能造成伤害。
 *   D. UI：随机带队官行显示真实名/无 officer 空态（不出现“装给带队官/带队官 未装备”误导）、岗位禁用、
 *      装备行条件；渲染层用真实 heroId/name；战役 officer 行保持“待命+机动官/守备官”；无 officer:1 残留。
 *
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'officer-unification-test';

// ---- 0. 浏览器最小环境（早于业务模块 import） ----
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
        if (process.env.OFFICER_TEST_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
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
const officerUnit = await import('../src/systems/officerUnit.js');
const roster = await import('../src/systems/campaignRoster.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const randomHeroes = await import('../src/systems/randomBattleHeroes.js');
const autoSkills = await import('../src/systems/heroAutoSkills.js');
const randomConfig = await import('../src/config/randomBattle.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { heroEffectiveConfig } = campaign;
const RANDOM_BATTLE = randomConfig.RANDOM_BATTLE;
const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const BASE_CONFIG = {
    skillCooldowns: [8, 16, 24], heroHealth: 100, heroSpeed: 100, heroAttack: 10, heroAttackRange: 90,
    heroAttackInterval: 1, shieldDamage: 50, heroRespawnSeconds: 10, shieldStun: 1,
};
const makeConfig = (base, id, bonus) => heroEffectiveConfig(base, id, bonus, 'iron-crown');
const MAP = { width: 1000, height: 1000, player: { collider: { width: 28, height: 24, offsetX: 0, offsetY: -10 } }, colliders: [], nodes: [] };
const TERRAIN = { cliff: [], rush: [], water: [], ford: [], bridge: null };

function makeP({ cleared = [1, 2, 3, 4, 5, 6], hero = 'guard', standby = 'ranger', recruited = [], meta = {} } = {}) {
    return {
        factionId: 'iron-crown', cleared, hero, standby, recruited, runs: 0, medals: 0, officerRole: 'guard',
        meta: exp.normalizeMeta(Object.assign({ recruited }, meta), WL),
    };
}
function makeCampaignWorld(p, levelId = 2) {
    const w = {
        faction: { id: 'iron-crown' }, levelId, heroId: p.hero || 'guard',
        hero: { x: 500, y: 500, spawnX: 500, spawnY: 500, health: 100, maxHealth: 100, down: false },
        bonus: {}, combatConfig: {}, structures: [{ id: 'keep', kind: 'keep', team: 'player', alive: true, x: 500, y: 500, radius: 90 }],
        map: MAP, terrain: TERRAIN, elapsed: 0, log: [], feedback: '', enemies: [], allies: [],
        kingOrders: 3, cooldowns: [0, 0, 0], stats: { orders: 0, trained: 0, lost: 0, commandChanges: 0, quotaChanges: 0 },
        outcome: null, threat: 0, chapter: null, combat: { kills: 0, deaths: 0 }, ai: { defend: false }, develop: { keepLevel: 1 },
        resources: { gold: 0, wood: 0, stone: 0, food: 0 },
    };
    roster.initializeRoster(w, p, BASE_CONFIG, makeConfig);
    return w;
}
function makeRandomWorld(p, seed = 77777) {
    const options = { enemies: 4, allies: 2 };
    const generated = generateRandomBattleMap(seed, options);
    assert(generated && generated.map, '随机地图生成失败');
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generated.map);
}
function enemyNear(world, officer, x = 100) {
    const enemy = (world.enemies || []).find((item) => item.alive && !item.flying) || world.enemies[0];
    assert(enemy, '随机世界应有可攻击敌人');
    enemy.x = officer.x + x; enemy.y = officer.y; enemy.health = 500; enemy.maxHealth = 500; enemy.alive = true; enemy.stunRemaining = 0;
    return enemy;
}

// =========================================================================
// A. 共享 officerUnit
// =========================================================================
async function runSharedHelperTests() {
    section('A. 共享 officerUnit：chooseStandbyHeroId / createOfficer / 别名 / 编制判定');
    await test('chooseStandbyHeroId：优先 standby（必须拥有且 ≠ active）→ fallback 第一个 owned 非 active → 空', () => {
        eq(officerUnit.chooseStandbyHeroId({ activeHeroId: 'guard', standby: 'ranger', ownedHeroIds: ['guard', 'ranger'] }), 'ranger', '优先合法 standby');
        eq(officerUnit.chooseStandbyHeroId({ activeHeroId: 'guard', standby: '', ownedHeroIds: ['guard', 'ranger'] }), 'ranger', 'standby 为空 → fallback 第一个非 active');
        eq(officerUnit.chooseStandbyHeroId({ activeHeroId: 'guard', standby: 'guard', ownedHeroIds: ['guard', 'ranger'] }), 'ranger', 'standby=active → fallback');
        eq(officerUnit.chooseStandbyHeroId({ activeHeroId: 'guard', standby: 'lancer', ownedHeroIds: ['guard', 'ranger'] }), 'ranger', 'standby 未拥有 → fallback，不选 lancer');
        eq(officerUnit.chooseStandbyHeroId({ activeHeroId: 'guard', standby: 'lancer', ownedHeroIds: ['guard'] }), '', '唯一英雄 → 空');
        eq(officerUnit.chooseStandbyHeroId({ activeHeroId: 'guard', standby: 'ranger', ownedHeroIds: [] }), '', '无 owned → 空');
        eq(officerUnit.chooseStandbyHeroId({ activeHeroId: 'guard', standby: 'mage', ownedHeroIds: ['ranger', 'mage', 'guard'] }), 'mage', 'standby 优先于 fallback 顺序');
    });
    await test('createOfficer：真实身份/名字/kind/role/mode 与两模式 base 字段', () => {
        const ranger = reg.resolveHero('iron-crown', 'ranger');
        const o = officerUnit.createOfficer({
            heroId: 'ranger', factionId: 'iron-crown', role: 'officer', mode: 'follow', team: 'player', x: 10, y: 20,
            base: { hp: 240, attack: 26, range: 58, interval: 1.1, speed: 112, radius: 14 },
        });
        eq(o.id, 'ranger', 'id=真实英雄 id'); eq(o.heroId, 'ranger', 'heroId=真实英雄 id'); eq(o.name, ranger.name, 'name 来自英雄表');
        eq(o.kind, 'officer', 'kind=officer'); eq(o.role, 'officer', 'role'); eq(o.mode, 'follow', 'mode'); eq(o.team, 'player', 'team');
        eq(o.faction, 'iron-crown', 'faction=真实阵营 id（Phase 2A 统一后的口径）');
        eq(o.hp, 240, 'hp'); eq(o.maxHp, 240, 'maxHp'); eq(o.attack, 26, 'attack'); eq(o.attackDamage, 26, 'attackDamage 同步');
        eq(o.range, 58, 'range'); eq(o.interval, 1.1, 'interval'); eq(o.attackInterval, 1.1, 'attackInterval 同步'); eq(o.speed, 112, 'speed'); eq(o.radius, 14, 'radius');
        eq(o.alive, true, 'alive'); eq(o.down, false, 'down'); eq(o.x, 10, 'x'); eq(o.y, 20, 'y');
        assert('skillCooldown' in o && 'stanceRemaining' in o && 'stanceRadius' in o && 'stanceReduce' in o && 'stanceAllyReduce' in o, '应带技能状态字段');
        const camp = officerUnit.createOfficer({ heroId: 'guard', factionId: 'iron-crown', role: 'guard', mode: 'guard', x: 1, y: 2, base: { hp: 180, attack: 16, interval: 1.3, speed: 110, radius: 13 } });
        eq(camp.name, reg.resolveHero('iron-crown', 'guard').name, '战役 base 名字');
        eq(camp.hp, 180, '战役 hp'); eq(camp.attackDamage, 16, '战役 attackDamage'); eq(camp.attackInterval, 1.3, '战役 interval'); eq(camp.speed, 110, '战役 speed'); eq(camp.radius, 13, '战役 radius');
    });
    await test('assignOfficer / officerOf：world.officer 与 world.roster.officer 永远同一对象或都 null', () => {
        const world = { roster: {} };
        const officer = { id: 'ranger', heroId: 'ranger', kind: 'officer' };
        officerUnit.assignOfficer(world, officer);
        eq(world.officer, officer, 'world.officer'); eq(world.roster.officer, officer, 'world.roster.officer'); eq(officerUnit.officerOf(world), officer, 'officerOf');
        const none = {};
        officerUnit.assignOfficer(none, null);
        eq(none.officer, null, '清空 world.officer'); eq(none.roster.officer, null, '清空 roster.officer'); eq(officerUnit.officerOf(none), null, 'officerOf null');
        eq(officerUnit.officerOf({ officer }), officer, '旧对象只有 world.officer 时 officerOf 兼容');
        eq(officerUnit.officerOf({ roster: { officer } }), officer, '旧对象只有 roster.officer 时 officerOf 兼容');
        eq(officerUnit.officerOf(null), null, 'null 安全');
    });
    await test('isOfficer / isSquadCombatant：officer、worker、merc、dead 不进编制（与旧过滤一致）', () => {
        eq(officerUnit.isOfficer({ kind: 'officer' }), true, 'kind=officer'); eq(officerUnit.isOfficer({ role: 'officer' }), true, 'role=officer');
        eq(officerUnit.isOfficer({ kind: 'shield' }), false, '普通兵不是 officer'); eq(officerUnit.isOfficer(null), false, 'null 不是 officer');
        const shield = { alive: true, kind: 'shield' };
        eq(officerUnit.isSquadCombatant(shield), true, '存活普通兵计入');
        eq(officerUnit.isSquadCombatant({ alive: true, kind: 'officer' }), false, 'officer 不计');
        eq(officerUnit.isSquadCombatant({ alive: true, kind: 'worker' }), false, 'worker 不计');
        eq(officerUnit.isSquadCombatant({ alive: true, kind: 'shield', merc: true }), false, 'mercenary 不计');
        eq(officerUnit.isSquadCombatant({ alive: false, kind: 'shield' }), false, '死亡不计');
        eq(officerUnit.isSquadCombatant(null), false, 'null 不计');
        eq(officerUnit.isSquadCombatant({ alive: true, kind: 'shield', isOfficer: true }), true, '仅按 kind/role 判定，不看无关字段');
    });
}

// =========================================================================
// B. 随机战：真实 standby / 真实技能 / 无 officer 空态
// =========================================================================
async function runRandomOfficerTests() {
    section('B. 随机战：真实待命英雄、技能来自真实 skill2、无待命则无带队官');
    await test('guard active + ranger standby：officer 真实 ranger、同对象别名、不在 allies（3A 方案 A）、非 officer:1、heroSummary 真实名', () => {
        const p = makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger' });
        const world = makeRandomWorld(p);
        const o = world.officer;
        assert(o, '应有带队官');
        eq(o.id, 'ranger', 'id == ranger'); eq(o.heroId, 'ranger', 'heroId == ranger');
        eq(o.name, reg.resolveHero('iron-crown', 'ranger').name, '真实名 游侠·艾琳');
        eq(o.kind, 'officer', 'kind'); eq(o.role, 'officer', 'role'); eq(o.mode, 'follow', 'mode');
        eq(o.id === 'officer:1', false, '不再是通用 officer:1');
        eq(world.officer, world.roster.officer, 'world.officer === world.roster.officer');
        // Phase 3A 方案 A：两种模式的 officer 都不进 world.allies，唯一权威是 world.officer / world.roster.officer。
        assert(world.allies.indexOf(o) === -1, '随机战 officer 不在 allies（3A 方案 A）');
        assert(!world.allies.some((unit) => unit.kind === 'officer' || unit.id === 'officer:1'), 'allies 无 officer/通用 officer:1');
        // Phase 2B：随机/战役带队官共享 OFFICER_BASE = 180/16/1.3/110/13（range 110）
        eq(o.hp, 180, '随机基础 hp=180'); eq(o.maxHp, 180, 'maxHp=180'); eq(o.attack, 16, 'attack=16'); eq(o.attackDamage, 16, 'attackDamage=16');
        eq(o.attackInterval, 1.3, 'interval=1.3'); eq(o.speed, 110, 'speed=110'); eq(o.radius, 13, 'radius=13'); eq(o.range, 110, 'range=110');
        const summary = randomHeroes.heroSummary(world);
        assert(summary.officer, 'heroSummary.officer 存在');
        eq(summary.officer.heroId, 'ranger', 'summary.heroId'); eq(summary.officer.name, o.name, 'summary.name');
        eq(summary.officer.mode, 'follow', 'summary.mode'); eq(summary.officer.attack, 16, 'summary.attack');
        deepEq(world.bonus, {}, '随机战 bonus 仍为空'); deepEq(world.metaSnapshot, {}, '随机战 metaSnapshot 仍为空');
    });
    await test('ranger rapid-volley 通过随机 hooks.damageEnemy 真实造成伤害（非只记录）', () => {
        const world = makeRandomWorld(makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger' }));
        const o = world.officer; assert(o && o.id === 'ranger', '前置 ranger 带队官');
        assert(typeof world.hooks.damageEnemy === 'function', '随机战应提供 hooks.damageEnemy');
        const enemy = enemyNear(world, o, 100);
        const before = enemy.health;
        o.skillCooldown = 0;
        randomHeroes.updateBattleHeroes(world, 0.1);
        close(before - enemy.health, 16 * 0.75 * 5, 1e-6, 'rapid-volley 5×75%×16 = 60 实际伤害');
        eq(o.skillCooldown, 14, 'rapid-volley 冷却 14');
    });
    await test('lancer standby：lancer-charge 真实造成伤害并眩晕；不再用未拥有的 guarding-stance 英雄', () => {
        const p = makeP({ cleared: [], hero: 'guard', standby: 'lancer', recruited: ['lancer'] });
        const world = makeRandomWorld(p);
        const o = world.officer; assert(o && o.id === 'lancer' && o.heroId === 'lancer', 'officer 应为真实 lancer');
        eq(o.name, reg.resolveHero('iron-crown', 'lancer').name, '枪骑·赛琳');
        const enemy = enemyNear(world, o, 100);
        const before = enemy.health;
        o.skillCooldown = 0;
        randomHeroes.updateBattleHeroes(world, 0.1);
        close(before - enemy.health, 16 * 1.4, 1e-6, 'lancer-charge 伤害 22.4');
        assert(enemy.stunRemaining >= 0.8, 'lancer-charge 眩晕 ≥0.8s');
        eq(o.skillCooldown, 22, 'lancer-charge 冷却 22');
    });
    await test('mage standby：rejuvenation 治疗英雄 + 带队官（真实 mage skill2）；officer 不在 allies；冷却 18', () => {
        const p = makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'mage' });
        const world = makeRandomWorld(p);
        const o = world.officer; assert(o && o.id === 'mage' && o.heroId === 'mage', 'officer 应为真实 mage');
        assert(world.allies.indexOf(o) === -1, '3A 方案 A：随机 officer 不在 allies，只由 world.officer/roster.officer 权威别名提供');
        world.hero.x = o.x; world.hero.y = o.y;
        const heroMax = world.hero.maxHealth;
        world.hero.health = Math.floor(heroMax * 0.4);
        o.hp = Math.floor(o.maxHp * 0.5);
        const hb = world.hero.health, ob = o.hp;
        o.skillCooldown = 0;
        randomHeroes.updateBattleHeroes(world, 0.1);
        close(world.hero.health, Math.min(heroMax, hb + heroMax * 0.35), 1e-6, '英雄回复 35% 最大生命');
        // 3A 方案 A：officer 不在 allies，仅由权威别名进入治疗候选；回春术按对象只回一次 35%，不是两次。
        close(o.hp, Math.min(o.maxHp, ob + o.maxHp * 0.35), 1e-6, '带队官只回一次 35%（officer 不在 allies，权威别名只加入一次）');
        assert(o.hp < o.maxHp, '若重复治疗会直接顶满；当前应低于满血（50%+35%=85%）');
        eq(o.skillCooldown, 18, 'rejuvenation 冷却 18');
    });
    await test('无待命/仅一名英雄：officer=null、allies 无 officer、空态 feedback、heroSummary.officer=null、不崩溃', () => {
        const p = makeP({ cleared: [], hero: 'guard', standby: '' });
        const world = makeRandomWorld(p);
        eq(world.officer, null, 'world.officer=null'); eq(world.roster.officer, null, 'roster.officer=null');
        assert(!world.allies.some((unit) => unit.kind === 'officer' || unit.id === 'officer:1'), 'allies 无 officer/通用 officer:1');
        assert(/本局无带队官/.test(world.feedback || '') && /没有可用的待命英雄/.test(world.feedback || ''), '应给出无带队官 feedback，实际：' + world.feedback);
        eq(randomHeroes.heroSummary(world).officer, null, 'heroSummary.officer=null');
        assert(randomHeroes.heroSummary(world).gear, 'heroSummary.gear 仍存在');
        world.gear.items.push({ id: 'gear:1', definition: RANDOM_BATTLE.gear.defs[0].id, grade: 0 });
        const refused = randomHeroes.equipGear(world, 'gear:1', 'officer');
        assert(/没有带队官|不能装备/.test(refused), '无 officer 时 equipGear 装给带队官应拒绝，实际：' + refused);
        deepEq(world.gear.officer, { weapon: '', armor: '', trinket: '' }, '拒绝后 officer 三槽仍为空');
        assert(/没有带队官/.test(randomHeroes.setOfficerMode(world, 'hold')), '无 officer 时 setOfficerMode 应拒绝');
        assert(typeof world.feedback === 'string', 'feedback 安全');
    });
    await test('p.standby 指向未拥有英雄（lancer 未招募）：不被选中，fallback 到已拥有的 ranger', () => {
        const p = makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'lancer' });
        const world = makeRandomWorld(p);
        assert(world.officer, '应回退到已拥有的非 active 英雄');
        eq(world.officer.id, 'ranger', '回退 ranger'); eq(world.officer.heroId, 'ranger', 'heroId ranger');
        eq(world.officer.id === 'lancer', false, '不选未拥有的 lancer');
        eq(world.officer.name, reg.resolveHero('iron-crown', 'ranger').name, '名字 ranger');
    });
    await test('随机 officer 装备同步 attackDamage / 岗位切换回归（装备与按钮数据）', () => {
        const world = makeRandomWorld(makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger' }));
        const o = world.officer;
        const def = RANDOM_BATTLE.gear.defs[0];
        world.gear.items.push({ id: 'gear:1', definition: def.id, grade: 0 });
        const msg = randomHeroes.equipGear(world, 'gear:1', 'officer');
        assert(/已装备给带队官/.test(msg), '装备给带队官应成功，实际：' + msg);
        close(o.attack, 16 * (1 + def.attack), 1e-9, 'officer.attack 乘装备');
        close(o.attackDamage, o.attack, 1e-9, 'officer.attackDamage 必须同步 attack（自动技能伤害读它）');
        eq(world.gear.officer[def.slot], 'gear:1', 'gear.officer 对应槽位记录（2B 三槽）');
        const hold = randomHeroes.setOfficerMode(world, 'hold');
        assert(/守城/.test(hold), 'setOfficerMode hold 成功');
        eq(world.officerMode, 'hold', 'world.officerMode=hold');
        eq(o.mode, 'hold', 'officer.mode=hold');
        const summary = randomHeroes.heroSummary(world);
        eq(summary.officer.mode, 'hold', 'summary.mode=hold');
        eq(summary.officer.modeName, '守城', 'summary.modeName=守城');
        eq(summary.officer.attack, Math.round(o.attack), 'summary.attack 同步');
    });
}

// =========================================================================
// C. 战役：真实 standby / alias / 不在 allies / 属性装备光环复活 / 换人退役归队
// =========================================================================
async function runCampaignOfficerTests() {
    section('C. 战役：真实 standby、alias、不在 allies、属性/装备/光环/复活/换人/退役归队不回归');
    await test('levelId=2 + ranger standby：真实 ranger、同对象别名、不在 allies、属性 180/16/1.3/110/13、id 非通用', () => {
        const p = makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger' });
        const w = makeCampaignWorld(p, 2);
        const o = w.officer;
        assert(o, '应有战役带队官');
        eq(o.id, 'ranger', 'id=ranger'); eq(o.heroId, 'ranger', 'heroId=ranger'); eq(o.name, reg.resolveHero('iron-crown', 'ranger').name, 'name=游侠·艾琳');
        eq(o.kind, 'officer', 'kind'); eq(o.role, 'guard', 'role'); eq(o.mode, 'guard', 'mode');
        eq(w.officer, w.roster.officer, 'world.officer === roster.officer');
        eq(officerUnit.officerOf(w), o, 'officerOf 可取');
        eq(roster.officerTarget(w), o, 'officerTarget 返回同一对象');
        assert(w.allies.indexOf(o) === -1, '战役 officer 仍不在 allies');
        eq(o.id === 'officer:1', false, '不是通用 officer:1');
        eq(o.hp, 180, 'hp=180'); eq(o.maxHp, 180, 'maxHp=180'); eq(o.attackDamage, 16, 'attackDamage=16'); eq(o.attackInterval, 1.3, 'interval=1.3'); eq(o.speed, 110, 'speed=110'); eq(o.radius, 13, 'radius=13'); eq(o.range, 110, 'range=110');
        eq(w.roster.standby, 'ranger', 'standby=ranger');
        // 真实 ranger 副技能经共享自动技能可对敌人造成伤害（战役 officer 对象字段回归）
        const foe = { x: o.x + 60, y: o.y, alive: true };
        const hits = [];
        w.hooks = { damageEnemy: (enemy, amount, kind, source) => { hits.push({ enemy, amount, kind, source }); } };
        o.skillCooldown = 0;
        const result = autoSkills.tryOfficerAutoSkill(w, o, reg.resolveHero('iron-crown', 'ranger'), { foe, foeGap: 60 });
        eq(result.ok, true, 'ranger 副技能自动施放');
        assert(hits.length === 1, 'rapid-volley 应调用 damageEnemy 一次');
        close(hits[0].amount, 16 * 0.75 * 5, 1e-9, '战役 officer 16×0.75×5=60');
        eq(o.skillCooldown, 14, 'rapid-volley 冷却 14');
    });
    await test('战役装备/槽位强化作用到 officer 属性；officer 光环只作用于同 role 友军；10 秒后撤复活不回归', () => {
        const p = makeP({
            cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger',
            meta: {
                equipment: { ranger: { weapon: { id: 'item:1', definition: 'iron-sword', grade: 0 }, armor: null, trinket: null } },
                slotUpgrades: { weapon: 1, armor: 0, trinket: 0 },
            },
        });
        const w = makeCampaignWorld(p, 2);
        const o = w.officer;
        close(o.attackDamage / 16, 1 + 0.06 * exp.slotUpgradeMul(1), 1e-9, 'officer.attackDamage 吃 ranger 装备×槽位强化');
        // ranger 光环 aura.move=0.15；把 ally 放在 officer 旁、hero 放远
        w.roster.fade = 20;
        w.hero.x = 0; w.hero.y = 0;
        const ally = { alive: true, kind: 'shield', role: w.roster.role, x: o.x + 10, y: o.y, hp: 100, maxHp: 100, range: 40 };
        w.allies.push(ally);
        roster.tickRoster(w, 0.1);
        close(ally.auraMove, 1 + 0.15, 1e-6, 'ranger officer 光环 move=+15% 作用到同 role 友军');
        // 倒地后 10 秒计时归零 → 王城满血复活
        o.down = true; o.retreat = 0.05; o.hp = 0; o.x = 700; o.y = 700;
        roster.tickRoster(w, 0.2);
        eq(o.down, false, '带队官复活 down=false'); eq(o.hp, o.maxHp, '满血复活'); eq(o.alive, true, 'alive=true');
        assert(Math.hypot(o.x - 500, o.y - 500) < 140, '复活后回到王城附近');
    });
    await test('战役换人：swap（国王令）后旧 active 成为 officer、身份同步；officer 仍不在 allies', () => {
        const p = makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger' });
        const w = makeCampaignWorld(p, 2);
        w.kingOrders = 3; w.stats.orders = 0; w.cooldowns = [0, 0, 0];
        const msg = roster.rosterAction(w, p, 'swap-instant');
        eq(msg, '', '国王令立即换人应成功');
        eq(w.roster.active, 'ranger', 'active=ranger'); eq(w.roster.standby, 'guard', 'standby=guard');
        const o = w.officer;
        eq(o.id, 'guard', 'officer 身份变为旧 active guard'); eq(o.heroId, 'guard', 'officer.heroId=guard');
        eq(o.name, reg.resolveHero('iron-crown', 'guard').name, 'officer 名字随 guard');
        eq(w.officer, w.roster.officer, 'swap 后别名仍同对象');
        assert(w.allies.indexOf(o) === -1, 'swap 后 officer 仍不在 allies');
        eq(w.kingOrders, 2, '消耗一次国王令');
    });
    await test('战役退役/重新归队：retire 清空两别名；rejoin 恢复真实 standby 与别名；仍不在 allies', () => {
        const p = makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger' });
        const w = makeCampaignWorld(p, 2);
        const retireMsg = roster.rosterAction(w, p, 'retire');
        assert(/退队/.test(retireMsg), 'retire 成功，实际：' + retireMsg);
        eq(w.roster.standby, '', 'standby 清空'); eq(w.officer, null, 'world.officer=null'); eq(w.roster.officer, null, 'roster.officer=null');
        const rejoinMsg = roster.rosterAction(w, p, 'rejoin');
        assert(/归队/.test(rejoinMsg), 'rejoin 成功，实际：' + rejoinMsg);
        eq(w.roster.standby, 'ranger', 'standby=ranger');
        assert(w.officer && w.officer.id === 'ranger' && w.officer.heroId === 'ranger', 'rejoin 恢复 ranger officer');
        eq(w.officer, w.roster.officer, 'rejoin 后同对象别名');
        assert(w.allies.indexOf(w.officer) === -1, 'rejoin 后 officer 仍不在 allies');
    });
    await test('战役 levelId<2 / 无 standby / p.standby 未拥有：不产生 officer（两别名 null），不选未拥有英雄', () => {
        const lv1 = makeCampaignWorld(makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger' }), 1);
        eq(lv1.officer, null, 'level1 无 officer'); eq(lv1.roster.officer, null, 'level1 roster.officer=null'); eq(lv1.roster.standby, '', 'level1 standby 空');
        const one = makeCampaignWorld(makeP({ cleared: [], hero: 'guard', standby: '' }), 2);
        eq(one.officer, null, '仅 guard 无 officer'); eq(one.roster.officer, null, '仅 guard roster.officer=null');
        const bad = makeCampaignWorld(makeP({ cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'lancer' }), 2);
        assert(bad.officer, '未拥有 standby 应 fallback 到已拥有非 active');
        eq(bad.officer.id, 'ranger', 'fallback ranger，不是 lancer'); eq(bad.officer.id === 'lancer', false, '不选未拥有 lancer');
        eq(bad.officer, bad.roster.officer, 'fallback 后 alias 同对象');
    });
}

// =========================================================================
// D. UI 静态（真实名/空态/渲染/战役不变）
// =========================================================================
async function runOfficerUiTests() {
    section('D. UI：随机带队官真实名/无 officer 空态/渲染真实造型；战役显示不回归；无 officer:1');
    await test('CampaignUi 随机带队官行：真实名 + 空态文案；装备行/按钮不误导；岗位在无 officer 时禁用', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        assert(/const officerName = officer \? \(officer\.name \|\| officer\.heroId \|\| '带队官'\) : ''/.test(ui), '随机带队官行取真实名字/heroId');
        assert(/'带队官：' \+ officerName/.test(ui), '有 officer 时显示“带队官：真实名”');
        assert(/带队官：无 · 没有可用的待命英雄（需在战役中解锁第二名英雄并设为待命）/.test(ui), '无 officer 空态文案');
        assert(/本局无带队官/.test(ui), '装备行无 officer 时显示“本局无带队官”');
        assert(/const officerGearText = officer/.test(ui) && /'本局无带队官'/.test(ui), '装备行只在有 officer 时显示带队官装备（2B 三槽摘要）');
        assert(/if \(officer\) \{[\s\S]{0,500}?装给带队官/.test(ui), '“装给带队官”按钮只在有 officer 时出现');
        assert(/officerFollow\.disabled = !officer/.test(ui) && /officerHold\.disabled = !officer/.test(ui), '无 officer 时岗位按钮禁用');
        assert(/isSquadCombatant\(unit\)/.test(ui) && /from '\.\.\/\.\.\/systems\/officerUnit\.js'/.test(ui), '随机编制使用共享 isSquadCombatant');
        assert(!/'officer:1'/.test(ui), '随机 UI 不再有通用 officer:1');
        assert(/officerRow\.hidden = false/.test(ui), '空态仍显示带队官行（可发现）');
    });
    await test('渲染层按真实 heroId/name 画带队官；随机/战役都可用', () => {
        const renderer = readSource('src/adapters/drillRenderer.js');
        assert(/o\.heroId\|\|o\.id/.test(renderer), '渲染用 officer.heroId||id 取真实英雄造型');
        assert(/const officerName=o\.name\|\|''/.test(renderer) || /officerName\s*=\s*o\.name/.test(renderer), '渲染读取 officer.name');
        assert(/officerName \? officerName\s*\+\s*' · '/.test(renderer), '渲染标签显示真实名');
        assert(/world\.mode==='random'\?'带队官 · '/.test(renderer), '随机无名字时保留“带队官 · ”兜底');
        assert(!/officer:1/.test(renderer), '渲染不再写死 officer:1');
    });
    await test('战役 officer UI 保持“待命英雄 + 机动官/守备官”；系统无 officer:1 通用生成残留', () => {
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        assert(/'待命 ' \+ name\(factionId, r\.standby\)/.test(expUi), '战役队伍页仍显示待命英雄真实名');
        assert(/机动官.*守备官/.test(expUi), '战役岗位仍显示机动官/守备官');
        const files = ['src/systems/randomBattleHeroes.js', 'src/systems/randomBattle.js', 'src/systems/campaignRoster.js', 'src/ui/game/RandomBattleUi.js'];
        const hits = [];
        for (const file of files) if (/officer:1/.test(readSource(file))) hits.push(file);
        deepEq(hits, [], '系统/UI 不应再残留通用 officer:1');
    });
}

// =========================================================================
// 入口
// =========================================================================
await runSharedHelperTests();
await runRandomOfficerTests();
await runCampaignOfficerTests();
await runOfficerUiTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
