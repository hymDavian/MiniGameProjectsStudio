/**
 * 带队官统一 Phase 2B（docs/design/19-officer-unification-2b.md）验证脚本。
 *
 * 运行：node tests/self-test-officer-unification-2b.mjs
 * 退出码：0 全部契约通过；1 任一失败。
 *
 * 覆盖：
 *   A. 共享 OFFICER_BASE / OFFICER_REVIVE_SECONDS；两模式 180/16/110/1.3/110/13、10 秒复活。
 *   B. 随机 3 槽装备（空槽/自动槽/同槽替换/跨目标/点击卸下/丢掉/倍率回落/attackDamage/不继承/无 officer/heroSummary）。
 *   C. heroAura 共享 helper（taken/takenByKind/move/crit/interval/regen+healReduce）。
 *   D. 随机光环 applyRandomAuras（英雄/带队官来源、岗位映射、英雄优先、半径、自身/worker/AI ally/倒下、效果字段与消费者）。
 *   E. 战役光环回归（渐入/指挥/风遗物/岗位/英雄优先/stance/oath/lastRelic/medicRelic/regen+healReduce）。
 *   F. 医疗兵/泉水 officer 只治一次（战役/随机；3A 方案 A 下 officer 不在 allies，仅权威别名）；中立市场/雇佣兵占领排除 officer（两模式）；随机 officer DoT 不重复。
 *   G. UI 随机 3 槽摘要/按钮/缓存 + 2A 真实名空态 + HUD 短文本回归（静态；ui-entry headless 另记文档）。
 *
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'officer-unification-2b-test';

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
        if (process.env.OFFICER2B_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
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

const reg = await import('../src/config/factions/registry.js');
const exp = await import('../src/config/campaignExpansion.js');
const officerUnit = await import('../src/systems/officerUnit.js');
const heroAura = await import('../src/systems/heroAura.js');
const roster = await import('../src/systems/campaignRoster.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const randomHeroes = await import('../src/systems/randomBattleHeroes.js');
const randomConfig = await import('../src/config/randomBattle.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { heroEffectiveConfig, updateCampaign, updateNeutralFacilities, applyEnemySkillStatus, tickCombatStatusEffects } = campaign;
const { OFFICER_BASE, OFFICER_REVIVE_SECONDS } = officerUnit;
const { AURA_RADIUS, resetAuraFields, applyAuraToUnit } = heroAura;
const { applyRandomAuras, updateRandomBattle } = randomBattle;
const RANDOM_BATTLE = randomConfig.RANDOM_BATTLE;
const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const HERO_AURA = {
    guard: reg.resolveHero('iron-crown', 'guard').aura,
    ranger: reg.resolveHero('iron-crown', 'ranger').aura,
    mage: reg.resolveHero('iron-crown', 'mage').aura,
    lancer: reg.resolveHero('iron-crown', 'lancer').aura,
};
const BASE_CONFIG = {
    skillCooldowns: [8, 16, 24], heroHealth: 100, heroSpeed: 100, heroAttack: 10, heroAttackRange: 90,
    heroAttackInterval: 1, shieldDamage: 50, heroRespawnSeconds: 10, shieldStun: 1,
};
const makeConfig = (base, id, bonus) => heroEffectiveConfig(base, id, bonus, 'iron-crown');
const MAP = { width: 1000, height: 1000, player: { collider: { width: 28, height: 24, offsetX: 0, offsetY: -10 } }, colliders: [], nodes: [] };
const TERRAIN = { cliff: [], rush: [], water: [], ford: [], bridge: null };
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};

function makeP({ cleared = [1, 2, 3, 4, 5, 6], hero = 'guard', standby = 'ranger', recruited = [], meta = {}, officerRole = 'guard' } = {}) {
    return {
        factionId: 'iron-crown', cleared, hero, standby, recruited, runs: 0, medals: 0, officerRole,
        meta: exp.normalizeMeta(Object.assign({ recruited }, meta), WL),
    };
}
function makeCampaignWorld(p, levelId = 2) {
    const w = {
        faction: { id: 'iron-crown' }, levelId, heroId: p.hero || 'guard',
        hero: { x: 500, y: 500, spawnX: 500, spawnY: 500, health: 100, maxHealth: 100, down: false },
        bonus: {}, combatConfig: {}, structures: [{ id: 'keep', kind: 'keep', team: 'player', alive: true, x: 500, y: 500, radius: 90, hp: 1000, maxHp: 1000 }],
        map: MAP, terrain: TERRAIN, elapsed: 0, log: [], feedback: '', enemies: [], allies: [],
        kingOrders: 3, cooldowns: [0, 0, 0], stats: { orders: 0, trained: 0, lost: 0, commandChanges: 0, quotaChanges: 0, heals: 0 },
        outcome: null, threat: 0, chapter: null, combat: { kills: 0, deaths: 0 }, ai: { defend: false }, develop: { keepLevel: 1 },
        resources: { gold: 0, wood: 0, stone: 0, food: 0 },
    };
    roster.initializeRoster(w, p, BASE_CONFIG, makeConfig);
    return w;
}
function makeFullCampaignWorld(p) {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, p, 2, CAMP_MAP);
    w.enemies.length = 0;
    if (w.waves) w.waves = { index: 0, nextAt: 99999, spawned: 0, cleared: 0, startedAt: 0 };
    return w;
}
function makeRandomWorld(p, seed = 77777) {
    const options = { enemies: 4, allies: 2 };
    const generated = generateRandomBattleMap(seed, options);
    assert(generated && generated.map, '随机地图生成失败');
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generated.map);
}
const makeTarget = (kind, role, x, y, extra = {}) => Object.assign({
    id: 'test-' + kind + '-' + role + '-' + Math.round(x) + '-' + Math.round(y), kind, role, team: 'player', alive: true,
    hp: 100, maxHp: 100, x, y, range: 40, healReduce: 1, dotTimer: 0, dotRate: 0, slowTimer: 0, slowMul: 1,
}, extra);
function setPos(unit, x, y) { unit.x = x; unit.y = y; }
function grabItem(world, id, definition) {
    world.gear.items.push({ id, definition, grade: 0 });
    return id;
}
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

// =========================================================================
// A. 共享基础值 / 复活读秒
// =========================================================================
async function runBaseReviveTests() {
    section('A. 共享 OFFICER_BASE / OFFICER_REVIVE_SECONDS、两模式基础值与 10 秒复活');
    await test('OFFICER_BASE = 180/16/110/1.3/110/13、OFFICER_REVIVE_SECONDS = 10；随机/战役 officer 与 config 对齐', () => {
        deepEq(OFFICER_BASE, { hp: 180, attack: 16, range: 110, interval: 1.3, speed: 110, radius: 13 }, '共享 OFFICER_BASE');
        eq(OFFICER_REVIVE_SECONDS, 10, '共享复活读秒 10s');
        eq(RANDOM_BATTLE.gear.officer.hp, 180, 'config officer.hp 对齐'); eq(RANDOM_BATTLE.gear.officer.attack, 16, 'config officer.attack 对齐');
        eq(RANDOM_BATTLE.gear.officer.range, 110, 'config officer.range 对齐'); eq(RANDOM_BATTLE.gear.officer.interval, 1.3, 'config officer.interval 对齐');
        eq(RANDOM_BATTLE.gear.officer.speed, 110, 'config officer.speed 对齐'); eq(RANDOM_BATTLE.gear.officer.radius, 13, 'config officer.radius 对齐');
        eq(RANDOM_BATTLE.gear.officer.reviveSeconds, 10, 'config officer.reviveSeconds 对齐');
        // 随机
        const rw = makeRandomWorld(makeP());
        const ro = rw.officer;
        eq(ro.hp, 180, '随机 hp'); eq(ro.maxHp, 180, '随机 maxHp'); eq(ro.attack, 16, '随机 attack'); eq(ro.attackDamage, 16, '随机 attackDamage');
        eq(ro.range, 110, '随机 range'); eq(ro.interval, 1.3, '随机 interval'); eq(ro.attackInterval, 1.3, '随机 attackInterval');
        eq(ro.speed, 110, '随机 speed'); eq(ro.radius, 13, '随机 radius');
        const rs = randomHeroes.heroSummary(rw);
        eq(rs.officer.hp, 180, '随机 summary hp'); eq(rs.officer.maxHp, 180, '随机 summary maxHp'); eq(rs.officer.attack, 16, '随机 summary attack');
        // 战役（无装备，基础值）
        const cw = makeCampaignWorld(makeP());
        const co = cw.officer;
        eq(co.hp, 180, '战役 hp'); eq(co.attackDamage, 16, '战役 attackDamage'); eq(co.range, 110, '战役 range');
        eq(co.attackInterval, 1.3, '战役 interval'); eq(co.speed, 110, '战役 speed'); eq(co.radius, 13, '战役 radius');
        // 共享 createOfficer 在无 base 时仍给 180/16/1.3/110/13（旧默认半径/攻速）；显式 base=OFFICER_BASE 才带 range 110
        const def = officerUnit.createOfficer({ heroId: 'ranger', factionId: 'iron-crown' });
        eq(def.hp, 180, 'createOfficer 默认 hp'); eq(def.attack, 16, 'createOfficer 默认 attack'); eq(def.speed, 110, 'createOfficer 默认 speed'); eq(def.radius, 13, 'createOfficer 默认 radius');
    });
    await test('随机带队官倒下 10 秒读秒/回城；战役 10 秒后撤满血复活；feedback 秒数同步', () => {
        const rw = makeRandomWorld(makeP());
        const ro = rw.officer;
        randomHeroes.officerDown(rw, ro);
        eq(ro.retreat, 10, '随机 officerDown retreat=10'); eq(ro.alive, false, 'alive=false'); eq(ro.down, true, 'down=true');
        assert(/10 秒/.test(rw.feedback || ''), '随机 feedback 应提示 10 秒，实际：' + rw.feedback);
        randomHeroes.updateBattleHeroes(rw, 9.9);
        eq(ro.down, true, '9.9 秒时仍倒地'); eq(ro.alive, false, '9.9 秒未归队');
        randomHeroes.updateBattleHeroes(rw, 0.2);
        eq(ro.down, false, '10 秒后归队 down=false'); eq(ro.alive, true, 'alive=true'); eq(ro.hp, ro.maxHp, '回城满血');
        // 战役：hp 归零 → 10 秒后撤；9.8 秒仍倒；再 0.3 复活
        const cw = makeCampaignWorld(makeP());
        const co = cw.officer;
        co.hp = 0; co.down = false;
        roster.tickRoster(cw, 0.01);
        eq(co.down, true, '战役 hp=0 触发倒地'); assert(co.retreat > 9.9 && co.retreat <= 10, '战役 retreat 约 10，实际：' + co.retreat);
        roster.tickRoster(cw, 9.8);
        eq(co.down, true, '战役 9.8 秒时仍倒地');
        roster.tickRoster(cw, 0.3);
        eq(co.down, false, '战役 10 秒后复活'); eq(co.hp, co.maxHp, '战役复活满血'); eq(co.alive, true, '战役 alive');
    });
}

// =========================================================================
// B. 随机 3 槽临时装备
// =========================================================================
async function runRandomGearTests() {
    section('B. 随机 3 槽临时装备：空槽/自动槽/替换/跨目标/卸下/丢掉/倍率回落/不继承/无 officer/heroSummary');
    await test('初始 3 槽为空；不继承战役持久装备/槽位强化；heroSummary 计数与槽位名', () => {
        const p = makeP({
            meta: {
                equipment: { guard: { weapon: { id: 'item:9', definition: 'iron-sword', grade: 0 }, armor: null, trinket: null }, ranger: { weapon: null, armor: null, trinket: null } },
                slotUpgrades: { weapon: 5, armor: 5, trinket: 5 },
            },
        });
        const world = makeRandomWorld(p);
        deepEq(world.gear.hero, { weapon: '', armor: '', trinket: '' }, '英雄初始三槽空');
        deepEq(world.gear.officer, { weapon: '', armor: '', trinket: '' }, '带队官初始三槽空');
        eq(world.gear.items.length, 0, '初始无 item');
        eq(world.gear.heroAttack, 1, 'heroAttack=1'); eq(world.gear.heroHealth, 1, 'heroHealth=1'); eq(world.gear.officerAttack, 1, 'officerAttack=1'); eq(world.gear.officerHealth, 1, 'officerHealth=1');
        eq(world.officer.hp, 180, '不继承战役装备/槽位强化：officer hp 180'); eq(world.officer.attack, 16, 'officer attack 16');
        const summary = randomHeroes.heroSummary(world);
        deepEq(summary.gear.hero, { weapon: '未装备', armor: '未装备', trinket: '未装备' }, 'summary hero 空槽名');
        deepEq(summary.gear.officer, { weapon: '未装备', armor: '未装备', trinket: '未装备' }, 'summary officer 空槽名');
        eq(summary.gear.heroCount, 0, 'heroCount=0'); eq(summary.gear.officerCount, 0, 'officerCount=0'); eq(summary.gear.count, 0, 'count=0'); eq(summary.gear.max, 12, 'max=12');
        // 下一局（新世界）仍为空：随机每局重置
        const world2 = makeRandomWorld(makeP(), 54321);
        eq(world2.gear.items.length, 0, '下一局 items 空'); deepEq(world2.gear.hero, { weapon: '', armor: '', trinket: '' }, '下一局 hero 空槽');
    });
    await test('三槽装备：自动按 def.slot 入槽；英雄/带队官各自 3 件；属性倍率按三件合计；跨目标移动与 attackDamage 同步', () => {
        const world = makeRandomWorld(makeP());
        const baseAttack = world.combatConfig.heroAttack, baseHeroMax = world.hero.maxHealth, baseOfficerHp = world.officer.maxHp;
        grabItem(world, 'g1', 'blade'); grabItem(world, 'g2', 'leather'); grabItem(world, 'g3', 'charm');
        eq(randomHeroes.equipGear(world, 'g1', 'hero'), '铁刃战剑已装备给英雄。', '装备武器提示');
        eq(randomHeroes.equipGear(world, 'g2', 'hero'), '硬皮甲已装备给英雄。', '装备护甲提示');
        eq(randomHeroes.equipGear(world, 'g3', 'hero'), '行军护符已装备给英雄。', '装备饰品提示');
        deepEq(world.gear.hero, { weapon: 'g1', armor: 'g2', trinket: 'g3' }, '英雄三槽自动入槽');
        deepEq(world.gear.officer, { weapon: '', armor: '', trinket: '' }, '带队官未受影响');
        close(world.gear.heroAttack, 1 + 0.16 + 0.08, 1e-9, '英雄攻击倍率 1+0.16+0.08');
        close(world.gear.heroHealth, 1 + 0.18 + 0.12, 1e-9, '英雄生命倍率 1+0.18+0.12');
        close(world.combatConfig.heroAttack, baseAttack * 1.24, 1e-6, '英雄实际攻击乘 3 槽合计');
        close(world.hero.maxHealth, baseHeroMax * 1.30, 1e-6, '英雄最大生命乘 3 槽合计');
        eq(world.officer.attack, 16, '带队官攻击仍未变');
        let summary = randomHeroes.heroSummary(world);
        eq(summary.gear.heroCount, 3, 'summary heroCount=3'); eq(summary.gear.officerCount, 0, 'summary officerCount=0');
        deepEq(summary.gear.hero, { weapon: '铁刃战剑', armor: '硬皮甲', trinket: '行军护符' }, 'summary 英雄槽位名');
        eq(summary.gear.items.find((i) => i.id === 'g1').equippedBy, 'hero', 'g1 equippedBy=hero');
        eq(summary.gear.items.find((i) => i.id === 'g2').slot, 'armor', 'g2 slot=armor');
        // 跨目标：三件依次移动到带队官（同一物品从英雄槽移除）
        eq(randomHeroes.equipGear(world, 'g1', 'officer'), '铁刃战剑已装备给带队官。', '跨目标武器提示');
        eq(randomHeroes.equipGear(world, 'g2', 'officer'), '硬皮甲已装备给带队官。', '跨目标护甲提示');
        eq(randomHeroes.equipGear(world, 'g3', 'officer'), '行军护符已装备给带队官。', '跨目标饰品提示');
        deepEq(world.gear.hero, { weapon: '', armor: '', trinket: '' }, '跨目标后英雄三槽空');
        deepEq(world.gear.officer, { weapon: 'g1', armor: 'g2', trinket: 'g3' }, '跨目标后带队官三槽');
        close(world.gear.heroAttack, 1, 1e-9, '英雄攻击倍率回落 1'); close(world.gear.heroHealth, 1, 1e-9, '英雄生命倍率回落 1');
        close(world.combatConfig.heroAttack, baseAttack, 1e-6, '英雄实际攻击回落'); close(world.hero.maxHealth, baseHeroMax, 1e-6, '英雄最大生命回落');
        close(world.gear.officerAttack, 1.24, 1e-9, '带队官攻击倍率 1.24'); close(world.gear.officerHealth, 1.30, 1e-9, '带队官生命倍率 1.30');
        close(world.officer.attack, 16 * 1.24, 1e-9, '带队官攻击 16×1.24'); close(world.officer.attackDamage, 16 * 1.24, 1e-9, 'attackDamage 同步');
        close(world.officer.maxHp, baseOfficerHp * 1.30, 1e-6, '带队官最大生命 180×1.30');
        summary = randomHeroes.heroSummary(world);
        eq(summary.gear.heroCount, 0, '移动后 heroCount=0'); eq(summary.gear.officerCount, 3, '移动后 officerCount=3');
        deepEq(summary.gear.officer, { weapon: '铁刃战剑', armor: '硬皮甲', trinket: '行军护符' }, 'summary 带队官槽位名');
        assert(summary.gear.items.every((item) => item.equippedBy === 'officer'), '三件 equippedBy 均为 officer');
    });
    await test('同槽替换/点击同物品卸下/丢掉清空：旧装备留包、倍率与 attackDamage 回落、heroSummary 一致', () => {
        const world = makeRandomWorld(makeP());
        const baseHeroAttack = world.combatConfig.heroAttack, baseHeroMax = world.hero.maxHealth, baseOfficerHp = world.officer.maxHp;
        grabItem(world, 'g1', 'blade'); grabItem(world, 'g4', 'maul'); grabItem(world, 'g2', 'leather'); grabItem(world, 'g3', 'charm');
        randomHeroes.equipGear(world, 'g1', 'hero');
        randomHeroes.equipGear(world, 'g4', 'hero');
        eq(world.gear.hero.weapon, 'g4', '同槽替换：武器为 maul');
        assert(world.gear.items.some((item) => item.id === 'g1'), '被替换的 blade 仍留 items 背包');
        eq(world.gear.items.find((item) => item.id === 'g1').definition, 'blade', '旧装备仍在背包');
        close(world.gear.heroAttack, 1.26, 1e-9, '替换后攻击倍率 1.26'); close(world.combatConfig.heroAttack, baseHeroAttack * 1.26, 1e-6, '英雄实际攻击按 1.26');
        let summary = randomHeroes.heroSummary(world);
        eq(summary.gear.items.find((item) => item.id === 'g1').equippedBy, '', '被替换装备 equippedBy 空');
        eq(summary.gear.items.find((item) => item.id === 'g4').equippedBy, 'hero', 'maul equippedBy=hero');
        // 点击已装备在目标上的同一物品 = 卸下
        eq(randomHeroes.equipGear(world, 'g4', 'hero'), '破阵战锤已卸下。', '点击已装备卸下提示');
        eq(world.gear.hero.weapon, '', '卸下后武器空'); assert(world.gear.items.some((item) => item.id === 'g4'), '卸下后装备仍留背包');
        close(world.gear.heroAttack, 1, 1e-9, '卸下后攻击倍率 1'); close(world.combatConfig.heroAttack, baseHeroAttack, 1e-6, '卸下后英雄攻击回落');
        // 丢掉清空：装备 armor 后 scrap
        randomHeroes.equipGear(world, 'g2', 'hero');
        close(world.gear.heroHealth, 1.18, 1e-9, '装护甲后生命倍率 1.18');
        eq(randomHeroes.scrapGear(world, 'g2'), '硬皮甲已丢掉。', '丢掉提示');
        eq(world.gear.hero.armor, '', '丢掉后护甲槽空');
        assert(!world.gear.items.some((item) => item.id === 'g2'), '丢掉后 items 删除');
        close(world.gear.heroHealth, 1, 1e-9, '丢掉护甲后生命倍率回落 1'); close(world.hero.maxHealth, baseHeroMax, 1e-6, '丢掉护甲后英雄最大生命回落');
        // 带队官三件 + 点击卸下/丢掉，attribute 回落
        randomHeroes.equipGear(world, 'g1', 'officer'); randomHeroes.equipGear(world, 'g3', 'officer');
        close(world.officer.attack, 16 * 1.24, 1e-9, 'officer 吃 blade+charm 攻击 1.24'); close(world.officer.attackDamage, world.officer.attack, 1e-9, 'attackDamage 同步');
        eq(randomHeroes.equipGear(world, 'g3', 'officer'), '行军护符已卸下。', '带队官卸下饰品');
        close(world.officer.attack, 16 * 1.16, 1e-9, '卸下饰品后带队官攻击 16×1.16'); close(world.officer.attackDamage, 16 * 1.16, 1e-9, 'attackDamage 同步 16×1.16');
        eq(randomHeroes.scrapGear(world, 'g1'), '铁刃战剑已丢掉。', '丢掉带队官武器');
        eq(world.gear.officer.weapon, '', '丢掉后带队官武器空');
        deepEq(world.gear.hero, { weapon: '', armor: '', trinket: '' }, '最后英雄槽保持空');
        summary = randomHeroes.heroSummary(world);
        eq(summary.gear.count, 2, 'summary count 与 items 一致（g1/g2 已删，g3/g4 在包）');
        eq(summary.gear.items.find((item) => item.id === 'g3').equippedBy, '', 'g3 卸下后 equippedBy 空');
        assert(summary.gear.items.every((item) => item.equippedBy === ''), '所有剩余装备均未装备');
    });
    await test('无 officer：装给带队官拒绝；world.gear.officer 仍空槽但 summary.gear.officer=null（3A A 口径）；hero 3 槽仍可用', () => {
        const world = makeRandomWorld(makeP({ cleared: [], hero: 'guard', standby: '' }));
        eq(world.officer, null, '前置无 officer');
        grabItem(world, 'g1', 'blade'); grabItem(world, 'g2', 'leather');
        eq(randomHeroes.equipGear(world, 'g1', 'hero'), '铁刃战剑已装备给英雄。', '无 officer 仍可给英雄装备');
        eq(randomHeroes.equipGear(world, 'g1', 'officer'), '本局没有带队官，不能装备给带队官。', '无 officer 装给带队官拒绝');
        deepEq(world.gear.officer, { weapon: '', armor: '', trinket: '' }, 'world.gear.officer 内部仍空槽（不删除）');
        eq(world.gear.officerAttack, 1, 'officerAttack=1'); eq(world.gear.officerHealth, 1, 'officerHealth=1');
        const summary = randomHeroes.heroSummary(world);
        eq(summary.officer, null, 'summary.officer=null');
        // 3A 方案 A / 设计 20 §4.9：无 officer 时 heroSummary.gear.officer 返回 null（UI 以 officer===null 判空），
        // world.gear.officer 内部空槽对象仍保留（上面已断言），二者不矛盾。
        eq(summary.gear.officer, null, '无 officer 时 summary.gear.officer=null');
        deepEq(summary.gear.hero, { weapon: '铁刃战剑', armor: '未装备', trinket: '未装备' }, 'summary.gear.hero 仍为 3 槽名对象（g1 已装英雄武器）');
        eq(summary.gear.officerCount, 0, 'officerCount=0'); eq(summary.gear.heroCount, 1, 'heroCount=1');
        assert(summary.gear.items.every((item) => item.equippedBy !== 'officer'), '无装备 equippedBy=officer');
    });
}

// =========================================================================
// C. heroAura helper
// =========================================================================
async function runHeroAuraHelperTests() {
    section('C. heroAura 共享 helper：reset / taken / takenByKind / move / crit / interval / regen+healReduce');
    await test('AURA_RADIUS=280；resetAuraFields 归位；applyAuraToUnit 对 guard/ranger/mage/lancer 数值正确', () => {
        eq(AURA_RADIUS, 280, 'AURA_RADIUS=280');
        const u = { kind: 'shield', hp: 100, maxHp: 100 };
        resetAuraFields(u);
        deepEq({ move: u.auraMove, taken: u.auraTaken, interval: u.auraInterval, crit: u.auraCrit }, { move: 1, taken: 1, interval: 1, crit: 0 }, 'reset 归位');
        applyAuraToUnit(u, HERO_AURA.guard, 1, 1);
        close(u.auraTaken, 1 - (0.12 + 0.08), 1e-9, 'guard 对 shield：taken 0.12 + takenByKind.shield 0.08');
        const grunt = { kind: 'grunt', hp: 100, maxHp: 100 }; resetAuraFields(grunt); applyAuraToUnit(grunt, HERO_AURA.guard, 1, 1); close(grunt.auraTaken, 0.88, 1e-9, 'guard 对非 shield：taken 0.12');
        resetAuraFields(u); applyAuraToUnit(u, HERO_AURA.guard, 0.5, 1); close(u.auraTaken, 1 - 0.2 * 0.5, 1e-9, 'strength 0.5 时 guard shield 0.90');
        resetAuraFields(u); applyAuraToUnit(u, HERO_AURA.ranger, 1, 1);
        close(u.auraMove, 1.15, 1e-9, 'ranger move +15%'); eq(u.auraCrit, 0, 'ranger 对 shield 无 crit');
        const rider = { kind: 'rider', hp: 100, maxHp: 100 }; resetAuraFields(rider); applyAuraToUnit(rider, HERO_AURA.ranger, 1, 1);
        close(rider.auraMove, 1.15, 1e-9, 'rider move +15%'); close(rider.auraCrit, 0.1, 1e-9, 'ranger 对 rider crit 0.10');
        resetAuraFields(u); applyAuraToUnit(u, HERO_AURA.lancer, 1, 1);
        close(u.auraMove, 1.08, 1e-9, 'lancer move +8%'); close(u.auraTaken, 1 - 0.07, 1e-9, 'lancer taken 7%');
        // mage interval + regen；healReduce 半量；上限 clamp
        const m = { kind: 'shield', hp: 500, maxHp: 1000, healReduce: 0.5 };
        resetAuraFields(m); applyAuraToUnit(m, HERO_AURA.mage, 1, 2);
        close(m.auraInterval, 1 - 0.12, 1e-9, 'mage interval -12%');
        close(m.hp, 500 + 1000 * 0.015 * 2 * 0.5, 1e-9, 'mage regen 1.5%/s × dt2 × healReduce0.5 = +15');
        close(m.auraTaken, 1, 1e-9, 'mage 无 taken 时保持 1');
        const near = { kind: 'shield', hp: 995, maxHp: 1000, healReduce: 1 }; resetAuraFields(near); applyAuraToUnit(near, HERO_AURA.mage, 1, 10);
        eq(near.hp, 1000, 'regen 不超过 maxHp');
        // hero 风格 health/maxHealth 也支持
        const h = { kind: 'hero', health: 90, maxHealth: 100 }; resetAuraFields(h); applyAuraToUnit(h, HERO_AURA.mage, 1, 1);
        close(h.health, 90 + 100 * 0.015, 1e-9, 'health/maxHealth 形态 regen 生效');
        // 空值/strength 0 不改变
        resetAuraFields(u); applyAuraToUnit(u, null, 1, 1); eq(u.auraTaken, 1, 'null aura 不改变');
        resetAuraFields(u); applyAuraToUnit(u, HERO_AURA.guard, 0, 1); eq(u.auraTaken, 1, 'strength=0 不改变');
    });
}

// =========================================================================
// D. 随机战光环
// =========================================================================
async function runRandomAuraTests() {
    section('D. 随机战光环 applyRandomAuras：来源/英雄优先/岗位映射/半径/倒下/自身/worker/AI ally + 效果与消费者');
    await test('英雄光环来源 + 英雄优先于带队官；自身/worker/AI ally/敌人不吃', () => {
        const world = makeRandomWorld(makeP());
        const o = world.officer;
        // 3A 方案 A：officer 不在 allies，只由权威别名提供；光环夹具不再靠 allies=[officer]。
        world.allies = [];
        assert(world.allies.indexOf(o) === -1, '夹具前置：随机 officer 不在 allies');
        setPos(world.hero, 500, 500); setPos(o, 520, 500);
        world.officerMode = 'follow'; o.mode = 'follow';
        const heroTarget = makeTarget('shield', 'mobile', 510, 500); // shield：guard 的 takenByKind 生效
        const gruntTarget = makeTarget('grunt', 'mobile', 510, 500);
        const worker = makeTarget('worker', 'mobile', 510, 500);
        const aiAlly = makeTarget('shield', 'mobile', 510, 500, { team: 'ally' });
        const enemy = makeTarget('shield', 'mobile', 510, 500, { team: 'enemy' });
        world.allies.push(heroTarget, gruntTarget, worker, aiAlly);
        world.enemies.push(enemy);
        applyRandomAuras(world, 0.1);
        close(heroTarget.auraTaken, 0.80, 1e-9, '英雄 guard 对 shield：0.80'); close(heroTarget.auraMove, 1, 1e-9, '英雄优先：不吃 ranger officer 的 +15% move');
        close(gruntTarget.auraTaken, 0.88, 1e-9, '英雄 guard 对非 shield：0.88');
        eq(worker.auraTaken, 1, 'worker 不吃光环'); eq(worker.auraMove, 1, 'worker 移速 1');
        eq(aiAlly.auraTaken, 1, 'AI ally 不吃光环'); eq(aiAlly.auraMove, 1, 'AI ally 移速 1');
        assert(enemy.auraTaken === undefined || enemy.auraTaken === 1, '敌人不吃玩家光环');
        // 英雄/带队官自身不吃；3A 方案 A 下 officer 不在 allies、applyRandomAuras 不再遍历它，字段可为 undefined 或保持 1。
        assert(o.auraTaken === undefined || o.auraTaken === 1, 'officer 自身 auraTaken 不被加成为 1（undefined 或 1）');
        assert(o.auraMove === undefined || o.auraMove === 1, 'officer 自身 auraMove 不被加成（undefined 或 1）');
        assert(world.hero.auraTaken === undefined || world.hero.auraTaken === 1, 'hero 自身不吃光环');
    });
    await test('带队官来源与岗位映射（follow→mobile/hold→guard）；半径 280；英雄倒下/带队官倒下不生效；英雄优先', () => {
        const world = makeRandomWorld(makeP());
        const o = world.officer;
        // 3A 方案 A：officer 不在 allies（仅 world.officer/roster.officer 权威别名）。
        world.allies = [];
        setPos(world.hero, 0, 0); setPos(o, 500, 500);
        world.officerMode = 'follow'; o.mode = 'follow';
        const mobile = makeTarget('shield', 'mobile', 500, 500);
        const guard = makeTarget('shield', 'guard', 500, 500);
        world.allies.push(mobile, guard);
        applyRandomAuras(world, 0.1);
        close(mobile.auraMove, 1.15, 1e-9, 'follow→mobile 吃 ranger officer +15% move');
        eq(guard.auraMove, 1, 'follow→guard 角色不吃 officer 光环');
        world.officerMode = 'hold'; o.mode = 'hold';
        applyRandomAuras(world, 0.1);
        eq(mobile.auraMove, 1, 'hold→mobile 不吃'); close(guard.auraMove, 1.15, 1e-9, 'hold→guard 吃 ranger officer +15%');
        // 半径边界：279 生效 / 281 不生效（英雄远离）
        world.officerMode = 'follow'; o.mode = 'follow';
        setPos(mobile, 500 + 279, 500); setPos(guard, 500 + 281, 500);
        applyRandomAuras(world, 0.1);
        close(mobile.auraMove, 1.15, 1e-9, '距离 279 ≤ 280 生效'); eq(guard.auraMove, 1, '距离 281 > 280 不生效');
        // 英雄倒下：officer 光环仍可生效
        world.hero.down = true;
        setPos(guard, 500, 500); setPos(mobile, 500, 500);
        applyRandomAuras(world, 0.1);
        close(mobile.auraMove, 1.15, 1e-9, '英雄倒下后 officer 光环仍生效');
        // 带队官倒下：officer 光环不生效；英雄仍在则英雄光环生效
        world.hero.down = false; o.down = true;
        setPos(world.hero, 500, 500);
        applyRandomAuras(world, 0.1);
        eq(mobile.auraMove, 1, 'officer 倒下不生效');
        close(guard.auraTaken, 0.80, 1e-9, '英雄 guard 光环仍生效（对 shield 0.80）');
        // 英雄优先：both in range → 只吃英雄 guard，不吃 officer ranger
        world.hero.down = false; o.down = false; o.alive = true;
        setPos(world.hero, 500, 500); o.x = 520; o.y = 500;
        const both = makeTarget('shield', 'mobile', 510, 500);
        world.allies = [both];
        assert(world.allies.indexOf(o) === -1, '英雄优先夹具：officer 不在 allies');
        applyRandomAuras(world, 0.1);
        close(both.auraTaken, 0.80, 1e-9, '英雄优先 guard taken 0.80'); eq(both.auraMove, 1, '英雄优先不叠加 officer move');
    });
    await test('光环效果字段：ranger move+crit、lancer move+taken、mage interval+regen(healReduce)；随机消费者读取 auraTaken/auraMove/auraInterval/auraCrit', () => {
        // ranger 英雄：rider 吃 crit .1；shield 不吃 crit
        let world = makeRandomWorld(makeP({ hero: 'ranger', standby: 'guard' }));
        world.allies = [];
        setPos(world.hero, 500, 500);
        const rider = makeTarget('rider', 'guard', 510, 500);
        const shield = makeTarget('shield', 'guard', 510, 500);
        world.allies.push(rider, shield);
        applyRandomAuras(world, 0.1);
        close(rider.auraMove, 1.15, 1e-9, 'hero ranger move +15%'); close(rider.auraCrit, 0.1, 1e-9, 'hero ranger rider crit 0.1');
        close(shield.auraMove, 1.15, 1e-9, 'shield 也吃 move'); eq(shield.auraCrit, 0, 'shield 不吃 rider crit');
        // lancer 英雄：move +8%、taken 7%
        world = makeRandomWorld(makeP({ hero: 'lancer', standby: 'guard' }));
        world.allies = []; setPos(world.hero, 500, 500);
        const lt = makeTarget('shield', 'guard', 510, 500); world.allies.push(lt);
        applyRandomAuras(world, 0.1);
        close(lt.auraMove, 1.08, 1e-9, 'lancer move +8%'); close(lt.auraTaken, 0.93, 1e-9, 'lancer taken 7%');
        // mage 英雄：interval -12%、regen 1.5%/s、healReduce 半量
        world = makeRandomWorld(makeP({ hero: 'mage', standby: 'guard' }));
        world.allies = []; setPos(world.hero, 500, 500);
        const mt = makeTarget('shield', 'guard', 510, 500, { hp: 50, maxHp: 1000, healReduce: 0.5 }); world.allies.push(mt);
        applyRandomAuras(world, 2);
        close(mt.auraInterval, 0.88, 1e-9, 'mage interval 0.88'); close(mt.hp, 50 + 1000 * 0.015 * 2 * 0.5, 1e-9, 'mage regen 受 healReduce 减半');
        // 消费者静态：受击/移速/攻速/暴击/调用顺序
        const rb = readSource('src/systems/randomBattle.js');
        assert(/unit\.auraTaken \|\| 1/.test(rb), 'hitAllyUnit 伤害应乘 auraTaken');
        assert(/unit\.speed \* \(unit\.auraMove \|\| 1\)/.test(rb), 'stepAllyUnits 移速应乘 auraMove');
        assert(/unit\.interval \* \(unit\.auraInterval \|\| 1\)/.test(rb), 'stepAllyUnits 攻击冷却应乘 auraInterval');
        assert(/unit\.auraCrit > 0 && Math\.random\(\) < unit\.auraCrit \? 1\.5 : 1/.test(rb), 'stepAllyUnits 暴击应读 auraCrit（1.5 倍）');
        const auraCall = rb.indexOf('applyRandomAuras(world, step)');
        const allyStep = rb.indexOf('stepAllyUnits(world, step)');
        const enemyStep = rb.indexOf('stepEnemyUnits(world, config, step)');
        assert(auraCall > 0 && allyStep > auraCall && enemyStep > auraCall, 'applyRandomAuras 应在 units/enemy 行动前调用');
    });
}

// =========================================================================
// E. 战役光环回归
// =========================================================================
async function runCampaignAuraTests() {
    section('E. 战役光环回归：渐入/英雄优先/岗位/指挥/风遗物/半径 + stance/oath/lastRelic/medicRelic/regen healReduce');
    await test('渐入（0→10→20）、英雄优先于带队官、岗位映射、指挥/风遗物扩大半径', () => {
        const p = makeP();
        let w = makeCampaignWorld(p);
        let o = w.officer;
        setPos(w.hero, 500, 500); setPos(o, 730, 680);
        const t = makeTarget('shield', 'guard', 510, 500);
        w.allies = [t];
        w.roster.fade = 0; roster.tickRoster(w, 0); eq(t.auraTaken, 1, 'fade=0 不生效');
        w.roster.fade = 10; roster.tickRoster(w, 0); close(t.auraTaken, 0.90, 1e-9, 'fade=10（strength 0.5）guard shield → 0.90');
        w.roster.fade = 20; roster.tickRoster(w, 0); close(t.auraTaken, 0.80, 1e-9, 'fade=20 满强度 → 0.80');
        // 英雄优先：hero guard + officer ranger；target shield mobile near both
        setPos(w.hero, 500, 500); setPos(o, 520, 500);
        const both = makeTarget('shield', 'mobile', 510, 500);
        w.allies = [both]; w.roster.fade = 20; roster.tickRoster(w, 0);
        close(both.auraTaken, 0.80, 1e-9, '英雄优先：guard taken 0.80'); eq(both.auraMove, 1, '英雄优先：不吃 officer ranger move');
        // 岗位映射：ranger officer role guard → 只有 guard 角色吃 move；英雄放远
        setPos(w.hero, 0, 0); setPos(o, 500, 500);
        const mobile = makeTarget('shield', 'mobile', 500, 500);
        const guard = makeTarget('shield', 'guard', 500, 500);
        w.allies = [mobile, guard]; roster.tickRoster(w, 0);
        eq(mobile.auraMove, 1, 'officer role guard → mobile 不吃'); close(guard.auraMove, 1.15, 1e-9, 'officer role guard → guard 吃 ranger +15%');
        // 岗位为 mobile 的新局
        const wm = makeCampaignWorld(makeP({ officerRole: 'mobile' }));
        setPos(wm.hero, 0, 0); setPos(wm.officer, 500, 500);
        const mm = makeTarget('shield', 'mobile', 500, 500), gm = makeTarget('shield', 'guard', 500, 500);
        wm.allies = [mm, gm]; roster.tickRoster(wm, 0);
        close(mm.auraMove, 1.15, 1e-9, 'officer role mobile → mobile 吃 ranger +15%'); eq(gm.auraMove, 1, 'officer role mobile → guard 不吃');
        // 指挥/风遗物扩大半径：目标距英雄 300 > 280；无遗物/无指挥不生效；windRelic +20% 或 command=5 +20% 生效
        const radiusCase = (bonus, command) => {
            const ww = makeCampaignWorld(makeP());
            setPos(ww.hero, 500, 500); setPos(ww.officer, 100, 100);
            const tt = makeTarget('shield', 'guard', 800, 500); // 距英雄 300
            ww.allies = [tt]; ww.roster.fade = 20; ww.bonus = bonus || {};
            if (command) ww.roster.entries[ww.roster.active].skills.command = command;
            roster.tickRoster(ww, 0);
            return tt.auraTaken;
        };
        eq(radiusCase({}, 0), 1, '距 300、无指挥/无风遗物：不生效');
        close(radiusCase({ windRelic: true }, 0), 0.80, 1e-9, '风遗物：半径 ×1.2=336 → 生效');
        close(radiusCase({}, 5), 0.80, 1e-9, '指挥 5 点：半径 ×1.2=336 → 生效');
    });
    await test('stance/oath/lastRelic/medicRelic/regen+healReduce 与岗位过滤不回归', () => {
        // stance：hero guard(0.80) + officer ranger stance .4 → 近战友军 .80×.6=.48
        let w = makeCampaignWorld(makeP());
        setPos(w.hero, 500, 500); setPos(w.officer, 500, 500);
        const ts = makeTarget('shield', 'guard', 505, 500, { range: 40 });
        w.allies = [ts]; w.roster.fade = 20;
        w.officer.stanceRemaining = 2; w.officer.stanceRadius = 190; w.officer.stanceAllyReduce = 0.4;
        roster.tickRoster(w, 0.01);
        close(ts.auraTaken, 0.80 * 0.6, 1e-9, 'stance 近战友军减伤 ×0.6（0.80→0.48）');
        // oathRelic：mobile move×.95；guard taken×.92
        w = makeCampaignWorld(makeP());
        setPos(w.hero, 500, 500); setPos(w.officer, 730, 680);
        const om = makeTarget('shield', 'mobile', 510, 500), og = makeTarget('shield', 'guard', 510, 500);
        w.allies = [om, og]; w.roster.fade = 20; w.bonus = { oathRelic: true };
        roster.tickRoster(w, 0);
        close(om.auraMove, 0.95, 1e-9, 'oathRelic mobile move ×0.95'); close(og.auraTaken, 0.80 * 0.92, 1e-9, 'oathRelic guard taken ×0.92');
        // lastRelic：keep 半血以下，mobile taken×.92
        w = makeCampaignWorld(makeP());
        setPos(w.hero, 500, 500); setPos(w.officer, 730, 680);
        const lr = makeTarget('shield', 'mobile', 510, 500);
        w.allies = [lr]; w.roster.fade = 20; w.bonus = { lastRelic: true };
        w.structures[0].hp = w.structures[0].maxHp * 0.4;
        roster.tickRoster(w, 0);
        close(lr.auraTaken, 0.80 * 0.92, 1e-9, 'lastRelic mobile taken ×0.92');
        // medicRelic：王城附近每秒回 0.5% 最大生命；healReduce 半量
        w = makeCampaignWorld(makeP());
        setPos(w.hero, 500, 500); setPos(w.officer, 730, 680);
        const mr = makeTarget('shield', 'guard', 510, 500, { hp: 50, maxHp: 1000, healReduce: 0.5 });
        w.allies = [mr]; w.roster.fade = 20; w.bonus = { medicRelic: true };
        roster.tickRoster(w, 1);
        close(mr.hp, 50 + 1000 * 0.005 * 1 * 0.5, 1e-9, 'medicRelic 回血 ×healReduce（+2.5）');
        // mage regen + interval：hero mage；目标 healReduce .5；1 秒 +7.5；interval .88
        w = makeCampaignWorld(makeP({ hero: 'mage' }));
        setPos(w.hero, 500, 500); setPos(w.officer, 730, 680);
        const mg = makeTarget('shield', 'guard', 510, 500, { hp: 50, maxHp: 1000, healReduce: 0.5 });
        w.allies = [mg]; w.roster.fade = 20;
        roster.tickRoster(w, 1);
        close(mg.hp, 50 + 1000 * 0.015 * 1 * 0.5, 1e-9, 'mage regen 吃 healReduce（+7.5）');
        close(mg.auraInterval, 0.88, 1e-9, 'mage auraInterval 0.88');
    });
}

// =========================================================================
// F. 医疗 / 泉水 / 占领 / DoT
// =========================================================================
async function runHealCaptureTests() {
    section('F. 医疗兵/泉水 officer 只治一次（两模式；3A A 口径 officer 不在 allies）；中立市场/雇佣兵占领排除 officer；随机 officer DoT 不重复');
    await test('随机医疗兵：治 officer 一次（12）；officer 不在 allies，仅权威别名仍被 healableUnits 纳入', () => {
        const w = makeRandomWorld(makeP());
        const o = w.officer;
        o.hp = 50;
        w.enemies.length = 0;
        // 3A 方案 A：officer 不进 allies；随机医疗兵走 healableUnits（权威别名）仍应治 officer 一次。
        w.allies = [];
        assert(w.allies.indexOf(o) === -1, '前置：随机 officer 不在 allies');
        if (w.waves) w.waves.nextAt = 99999;
        const medic = {
            id: 'test-medic', kind: 'medic', role: 'mobile', team: 'player', alive: true, x: o.x + 10, y: o.y,
            hp: 100, maxHp: 100, range: 56, attack: 10, attackDamage: 10, interval: 1.5, attackInterval: 1.5, speed: 80, radius: 12,
            cooldown: 0, heal: { radius: 170, amount: 12, interval: 1.5 }, healTimer: 0, slowMul: 1, slowTimer: 0, dotTimer: 0, dotRate: 0, healReduce: 1,
        };
        w.allies.push(medic);
        updateRandomBattle(w, BATTLE_CONFIG, 0.1);
        eq(o.hp, 62, '随机医疗兵只回 12（50→62，不是 74）');
        assert(w.allies.indexOf(o) === -1, '医疗后 officer 仍不在 allies');
    });
    await test('战役医疗兵：治 officer 一次（12）；officer 不在 allies 仍被纳入', () => {
        const w = makeFullCampaignWorld(makeP());
        const o = w.officer;
        assert(o && o.id === 'ranger', '战役应有 ranger officer');
        assert(w.allies.indexOf(o) === -1, '战役 officer 不在 allies');
        o.hp = 50; o.x = w.hero.x + 20; o.y = w.hero.y;
        w.enemies.length = 0;
        const medic = {
            id: 'test-medic', kind: 'medic', role: 'mobile', team: 'player', alive: true, x: o.x + 10, y: o.y,
            hp: 100, maxHp: 100, range: 56, attack: 10, attackDamage: 10, interval: 1.5, attackInterval: 1.5, speed: 80, radius: 12,
            cooldown: 0, heal: { radius: 170, amount: 12, interval: 1.5 }, healTimer: 0, swim: false, slowMul: 1, slowTimer: 0, dotTimer: 0, dotRate: 0, healReduce: 1,
        };
        w.allies.push(medic);
        updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(o.hp, 62, '战役医疗兵只回 12（50→62，不是 74）');
        assert((w.stats.heals || 0) >= 1, '战役治疗统计 +1');
    });
    await test('泉水：officer 不在 allies（A 口径）仍只回一次；旧夹具 allies+别名也去重；healReduce 生效', () => {
        const mkWorld = (legacyAllies, healReduce) => {
            const o = { id: 'ranger', kind: 'officer', team: 'player', alive: true, down: false, hp: 50, maxHp: 180, x: 500, y: 500, healReduce };
            const w = {
                hero: { x: 0, y: 0, down: false, health: 100, maxHealth: 100, healReduce: 1 },
                allies: legacyAllies ? [o] : [], enemies: [], officer: o, roster: { officer: o },
                structures: [{ kind: 'spring', alive: true, x: 500, y: 500, auraRadius: 170 }], feedback: '', log: [], stats: {},
            };
            updateNeutralFacilities(w, 1);
            return o.hp;
        };
        // 3A 方案 A 主口径：officer 只在权威别名，不在 allies → 泉水仍回一次 9。
        close(mkWorld(false, 1), 50 + 180 * 0.05, 1e-9, 'A：officer 不在 allies（仅别名）只回一次 9 → 59');
        // 防御性：旧夹具把同一 officer 对象同时放进 allies 与别名，friendlyUnits 按对象去重，仍只回一次。
        close(mkWorld(true, 1), 50 + 180 * 0.05, 1e-9, '防御性：officer 同时在 allies+别名仍只回一次 9 → 59');
        close(mkWorld(false, 0.5), 50 + 180 * 0.05 * 0.5, 1e-9, 'A：officer 泉水 healReduce .5 → +4.5');
        close(mkWorld(true, 0.5), 50 + 180 * 0.05 * 0.5, 1e-9, '防御性：allies+别名 healReduce .5 → +4.5');
    });
    await test('中立市场/雇佣兵营地占领计数排除 officer（两模式均不在 allies；两处设施）', () => {
        const run = (legacyAllies, withAllies) => {
            const o = { id: 'ranger', kind: 'officer', team: 'player', alive: true, hp: 100, maxHp: 180, x: 500, y: 500 };
            const allyA = { id: 'ally-a', kind: 'shield', team: 'player', alive: true, hp: 100, maxHp: 100, x: 500, y: 500 };
            const allyB = { id: 'ally-b', kind: 'shield', team: 'player', alive: true, hp: 100, maxHp: 100, x: 700, y: 500 };
            const w = {
                hero: { x: 0, y: 0, down: false, health: 100, maxHealth: 100 },
                allies: legacyAllies ? [o] : [], enemies: [], officer: o, roster: { officer: o },
                structures: [
                    { id: 'market', kind: 'market', team: 'neutral', alive: true, x: 500, y: 500, captureRadius: 180, capture: 0 },
                    { id: 'mercenaryCamp', kind: 'mercenaryCamp', team: 'neutral', alive: true, x: 700, y: 500, captureRadius: 180, capture: 0 },
                ],
                feedback: '', log: [], stats: {},
            };
            if (withAllies) w.allies.push(allyA, allyB);
            updateNeutralFacilities(w, 1);
            return w.structures.map((s) => ({ kind: s.kind, garrison: s.garrison, capture: s.capture, team: s.team }));
        };
        let r = run(false, false);
        deepEq(r.map((x) => x.garrison), [0, 0], 'A：仅 officer（不在 allies，仅别名）：两处 garrison 均 0，officer 不计占领人口');
        deepEq(r.map((x) => x.capture), [0, 0], 'A：仅 officer：两处 capture 不增长');
        r = run(false, true);
        deepEq(r.map((x) => x.garrison), [1, 1], 'A：officer（不在 allies）+两名友军：两处 garrison 各 1（officer 不计）');
        assert(r.every((x) => x.capture > 0), 'A：有友军时两处 capture 增长');
        // 防御性：旧夹具把 officer 同时放进 allies 与别名，仍按 isOfficer 排除、不重复计。
        r = run(true, false);
        deepEq(r.map((x) => x.garrison), [0, 0], '防御性：仅 officer（旧 allies 夹具）：两处 garrison 0');
        r = run(true, true);
        deepEq(r.map((x) => x.garrison), [1, 1], '防御性：旧 allies 夹具 officer+两名友军：两处 garrison 各 1');
        // 既有 enemy skills/zone：hero-rules G 覆盖 hero/ally/officer 与去重；此处补随机 officer 不在 allies（仅别名）时 DoT 只结算一次。
        const rw = makeRandomWorld(makeP());
        const o = rw.officer;
        assert(rw.allies.indexOf(o) === -1, '前置：随机 officer 不在 allies');
        o.hp = 100;
        applyEnemySkillStatus(rw, o, { type: 'dot', duration: 1, rate: 10, healReduce: 0.5 });
        tickCombatStatusEffects(rw, 1);
        eq(o.hp, 90, '随机 officer 不在 allies（仅权威别名）：DoT 只结算一次（100→90，不是 80）');
        // 3A：DoT 入口改为共享 friendlyUnits（worker/倒地排除），不再是手写 seen/officer 去重；地面区仍按 appliedTo 去重。
        // 共享状态实现已抽离至 combatStatusCore.js，地面区 appliedTo 仍在 campaign.js。
        const gateSrc = readSource('src/systems/campaign.js') + readSource('src/systems/combatStatusCore.js');
        const coreSrc = readSource('src/systems/combatStatusCore.js');
        const tickAt = coreSrc.indexOf('export function tickCombatStatusEffects');
        const tickBlock = coreSrc.slice(tickAt, coreSrc.indexOf('function tickUnitStatus', tickAt));
        assert(tickAt > 0 && tickBlock.length > 0, '应能定位 tickCombatStatusEffects');
        assert(/friendlyUnits\(world, \{ workers: false \}\)/.test(tickBlock), 'DoT 入口改用共享 friendlyUnits(world, { workers: false }) 去重（含 officer 别名、排除 worker/倒地）');
        assert(!/seen\.has\(officer\)/.test(tickBlock) && !/officerOf\(/.test(tickBlock), 'DoT 入口不再手写 seen/officer 去重');
        assert(/appliedTo/.test(gateSrc), '地面区仍按 appliedTo 去重');
    });
}

// =========================================================================
// G. UI 静态
// =========================================================================
async function runUiTests() {
    section('G. UI：随机 3 槽摘要/按钮/缓存；2A 真实名/空态；HUD 短文本；无 officer 不生成 officer 按钮');
    await test('CampaignUi 随机装备行：英雄/带队官各 3 槽摘要、件数、槽位名、title 提示', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        assert(/import \{ gearDefinition, gearSellPrice, rankName, SLOT_NAMES \} from '\.\.\/\.\.\/config\/campaignExpansion\.js'/.test(ui), '应使用共享 SLOT_NAMES');
        assert(/const slotSummary = slots => slotOrder\.map\(slot => \(SLOT_NAMES\[slot\] \|\| slot\) \+ ' ' \+ slotName\(slots, slot\)\)\.join\('\/'\)/.test(ui), '槽位摘要用 SLOT_NAMES + 槽位名');
        assert(/const heroGearText = heroSlots/.test(ui) && /'英雄 ' \+ heroCount \+ '\/3（' \+ slotSummary\(heroSlots\) \+ '）'/.test(ui), '英雄 3 槽摘要');
        assert(/const officerGearText = officer/.test(ui) && /'带队官 ' \+ officerName \+ ' ' \+ officerCount \+ '\/3（' \+ slotSummary\(officerSlots\) \+ '）'/.test(ui), '带队官 3 槽摘要（真实名）');
        assert(/gear\.heroCount/.test(ui) && /gear\.officerCount/.test(ui), '读取 heroCount/officerCount');
        assert(/heroCount = countSlots\(heroSlots, gear\.heroCount\)/.test(ui) && /officerCount = countSlots\(officerSlots, gear\.officerCount\)/.test(ui), '槽位计数兼容 summary');
        assert(/set\(this\.els\.gearLine, '装备：' \+ gearTotal \+ '\/' \+ gearMax \+ ' 件 · ' \+ heroGearText \+ ' · ' \+ officerGearText/.test(ui), '装备行=件数+英雄3槽+带队官3槽');
        assert(/本局无带队官/.test(ui) && /const officerGearText = officer[\s\S]{0,400}?'本局无带队官'/.test(ui), '无 officer 装备行仍显示本局无带队官');
        assert(/武器\/护甲\/饰品各 1 件；装到对应槽位，同槽自动替换，点击已装备可卸下/.test(ui), 'gearLine title 说明 3 槽与替换/卸下');
        assert(/武器\/护甲\/饰品各 1 件，带英雄/.test(ui), '空装备提示说明 3 槽');
    });
    await test('CampaignUi 3 槽按钮：已装备/装给按 equippedBy；slot 标签；同槽替换/卸下/丢掉；无 officer 不生成 officer 按钮；gearKey 含槽位与全部状态', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        assert(/const heroEquipped = item\.equippedBy === 'hero'/.test(ui) && /const officerEquipped = item\.equippedBy === 'officer'/.test(ui), '按 equippedBy 判断目标已装备');
        assert(/'英雄已装备' : '装给英雄'/.test(ui) && /'带队官已装备' : '装给带队官'/.test(ui), '按钮文案：已装备/装给英雄/带队官');
        assert(/data-gear="hero"/.test(ui) && /data-gear="officer"/.test(ui) && /data-gear="scrap"/.test(ui), '保留 data-gear 命令名（hero/officer/scrap）');
        assert(/if \(officer\) \{[\s\S]{0,700}?'带队官已装备' : '装给带队官'/.test(ui), 'officer 按钮只在有 officer 时生成');
        assert(/const slotLabel = item\.slot && SLOT_NAMES\[item\.slot\] \? '（' \+ SLOT_NAMES\[item\.slot\] \+ '）' : ''/.test(ui), '装备行显示槽位标签');
        assert(/title="' \+ \(heroEquipped \? '点击卸下该装备' : '放入英雄对应装备槽（同槽会替换）'\) \+ '"/.test(ui), '英雄按钮 title 说明点击卸下/同槽替换');
        assert(/title="' \+ \(officerEquipped \? '点击卸下该装备' : '放入带队官对应装备槽（同槽会替换）'\) \+ '"/.test(ui), '带队官按钮 title 说明点击卸下/同槽替换');
        assert(/buttons\.push\('<button class="cc-order cc-danger" type="button" data-gear="scrap"/.test(ui), '保留丢掉按钮');
        assert(/const key = gearItems\.map\(item => item\.id \+ ':' \+ item\.name \+ ':' \+ \(item\.slot \|\| ''\) \+ ':' \+ item\.equippedBy\)\.join\('\|'\)/.test(ui), 'gearKey 含物品 id/名字/槽位/equippedBy');
        assert(/officerKey = officer \? 'off:' \+ \(officer\.heroId \|\| officer\.id \|\| ''\) \+ ':' \+ officerName \+ ':' \+ officerCount : 'no-officer'/.test(ui), 'gearKey 含 officer 存在/身份/槽数');
        assert(/heroCount \+ ':' \+ gearTotal/.test(ui), 'gearKey 含 heroCount/gearTotal');
    });
    await test('2A 回归：随机真实名/无 officer 空态/岗位禁用/真实造型；HUD 短经验；无 officer:1；装备页/合成未改', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        assert(/const officerName = officer \? \(officer\.name \|\| officer\.heroId \|\| '带队官'\) : ''/.test(ui), '随机带队官真实名');
        assert(/带队官：无 · 没有可用的待命英雄（需在战役中解锁第二名英雄并设为待命）/.test(ui), '无 officer 空态');
        assert(/officerFollow\.disabled = !officer/.test(ui) && /officerHold\.disabled = !officer/.test(ui), '无 officer 岗位按钮禁用');
        assert(/isSquadCombatant\(unit\)/.test(ui) && !/'officer:1'/.test(ui), '共享编制 helper；无通用 officer:1');
        const renderer = readSource('src/adapters/drillRenderer.js');
        assert(/o\.heroId\|\|o\.id/.test(renderer) && /officerName/.test(renderer), '渲染真实 heroId/name');
        // HUD 短经验（2A/task-16 回归）：可见 mainText 不含距下一级/技能点；初始只有 · 经验 0/40
        const layout = readSource('src/ui/game/campaignLayout.js');
        assert(/data-level-text> · 经验 0\/40</.test(layout), 'HUD 初始可见文本仍为 · 经验 0/40');
        const mainBlock = ui.slice(ui.indexOf('const mainText = info.maxLevel'), ui.indexOf('set(this.els.levelPill'));
        assert(mainBlock.length > 0 && !/距下一级|技能点/.test(mainBlock), 'HUD 可见 mainText 仍不含距下一级/技能点');
        assert(/距下一级/.test(ui) && /技能点 ' \+ points/.test(ui), '完整信息仍保留在 aria');
        // 装备页/合成：2B 只动随机装账，不改大厅装备页/合成（现有 equipment 26 项另跑；此处抽查关键入口仍在）
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        for (const id of ['campaign-equip-slots', 'campaign-synth-slots', 'campaign-equip-bag', 'campaign-synth-actions']) {
            assert(expUi.includes(id) || layout.includes(id), '大厅装备/合成入口仍存在 #' + id);
        }
        assert(/'recipe-fill'/.test(expUi) && /'synth-confirm'/.test(expUi), '大厅配方/合成命令未改');
    });
}

await runBaseReviveTests();
await runRandomGearTests();
await runHeroAuraHelperTests();
await runRandomAuraTests();
await runCampaignAuraTests();
await runHealCaptureTests();
await runUiTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
