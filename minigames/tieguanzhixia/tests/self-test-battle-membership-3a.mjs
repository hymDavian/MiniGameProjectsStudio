/**
 * 带队官统一 Phase 3A（docs/design/20-phase3a-battle-membership.md）验证脚本。
 *
 * 运行：node tests/self-test-battle-membership-3a.mjs
 * 退出码：0 全部契约通过；1 任一失败。
 *
 * 方案 A：战役与随机战的 officer 都不在 world.allies，唯一权威是 world.officer / world.roster.officer；
 * 需要包含 officer 的系统显式调用 battleRules 的共享 helper，随机 officer 由 stepRandomOfficer 独立驱动。
 *
 * 覆盖（对应设计 20 §6.1 A-H）：
 *   A. battleRules 函数矩阵（isFieldCombatant/isSquadCombatant/friendlyUnits/enemyTargetUnits/healableUnits/kingOrderUnits/capturePresence）。
 *   B. A 成员：两模式真实世界 officer 不在 allies、别名同对象、无待命空态；randomInfo.factions/playerUnits 不含 officer。
 *   C. 治疗/目标：两模式医疗/泉水/王令/回春术/DoT/地面区在 officer 不在 allies 时仍命中/治疗一次；王令不治英雄；回春术对 officer 同一驱散路径。
 *   D. 占点/遗迹/中立市场/佣兵营：仅 officer 时 0；加士兵/雇佣兵/英雄后计数正确；officer 不增加 presence。
 *   E. 普通索敌：两模式普通敌兵与中立怪可锁 officer；工人/倒地 officer 不被选；飞行过滤保持。
 *   F. 随机 officer 独立更新：stepRandomOfficer 导出/调用；移动/普攻/拆建筑/自动技能/复活；aura 生效；10s 复活不 push allies。
 *   G. 小问题与静态：heroSummary.gear.officer=null、world.gear.officer 空槽、无 allies.push(officer)、共享 helper 调用/无 kind officer 特判。
 *   H. 双模式真实对局冒烟：真实地图/随机世界运行若干秒，无异常/无 NaN/officer 不混入 allies；无 officer 空态不崩溃。
 *
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'battle-membership-3a-test';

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
        if (process.env.BATTLE_3A_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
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
const battleRules = await import('../src/systems/battleRules.js');
const officerControl = await import('../src/systems/officerControl.js');
const roster = await import('../src/systems/campaignRoster.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const randomHeroes = await import('../src/systems/randomBattleHeroes.js');
const randomOrders = await import('../src/systems/randomBattleOrders.js');
const randomDevelop = await import('../src/systems/randomBattleDevelop.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const autoSkills = await import('../src/systems/heroAutoSkills.js');
const randomConfig = await import('../src/config/randomBattle.js');
const campaignConfig = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { campaignCanWalk, campaignTreeAt } = await import('../src/world/campaignNavigation.js');
const { campaignLineOfSight } = await import('../src/world/campaignSight.js');
const { prepareCampaignCrowd, resolveCampaignCrowd } = await import('../src/world/campaignCrowd.js');

const { heroEffectiveConfig, createCampaignWorld, updateCampaign, updateNeutralFacilities } = campaign;
const { applyEnemySkillStatus, tickCombatStatusEffects, tickNeutralZones, useKingOrder } = campaign;
const { updateRandomBattle } = randomBattle;
const { updateHeroCombat } = heroCombat;
const { RANDOM_BATTLE } = randomConfig;
const { SPRING_RULES } = campaignConfig;
const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');

// 真实战役地图（borderlands）：与 self-test-officer-unification-2b 相同的派生方式。
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};

// ---- 3. 夹具 ----
function makeP({ cleared = [1, 2, 3, 4, 5, 6], hero = 'guard', standby = 'ranger', recruited = [], meta = {}, officerRole = 'guard' } = {}) {
    return {
        factionId: 'iron-crown', cleared, hero, standby, recruited, runs: 0, medals: 0, officerRole,
        meta: exp.normalizeMeta(Object.assign({ recruited }, meta), WL),
    };
}
function newRandomWorld(p, seed = 77777) {
    const options = { enemies: 4, allies: 2 };
    const generated = generateRandomBattleMap(seed, options);
    assert(generated && generated.map, '随机地图生成失败');
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generated.map);
}
function newCampaignWorld(p) {
    return createCampaignWorld(BATTLE_CONFIG, p, 2, CAMP_MAP);
}
// 冻结随机世界：清敌人/中立营地/生产/波次/训练/施工，避免测试受时序与随机援军干扰。
function quietRandom(world, { clearAllies = false } = {}) {
    world.enemies.length = 0;
    if (world.waves) world.waves.nextAt = 99999;
    world.neutralCamps = [];
    for (const faction of world.factions || []) faction.timer = 99999;
    if (world.training) world.training.length = 0;
    if (world.builds) world.builds.length = 0;
    if (clearAllies) world.allies.length = 0;
    return world;
}
// 冻结战役世界：清敌人/波次/训练/施工；保留 neutralCamps（地面区 tick 依赖它）但阻止补员。
function quietCampaign(world, { clearAllies = false } = {}) {
    world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: null };
    if (world.neutralCamps) {
        for (const camp of world.neutralCamps) { camp.respawnLeft = 0; camp.respawnAt = 99999; }
    }
    if (world.training) world.training.length = 0;
    if (world.builds) world.builds.length = 0;
    if (clearAllies) world.allies.length = 0;
    return world;
}
function farSpot(world, x, y) {
    const dx = x + 1000 <= world.map.width - 60 ? 1000 : -1000;
    const dy = y + 500 <= world.map.height - 60 ? 500 : -500;
    return { x: x + dx, y: y + dy };
}
function resetHero(world, x, y) {
    world.hero.x = x; world.hero.y = y;
    world.hero.down = false;
    world.hero.health = world.hero.maxHealth;
    return world.hero;
}
function resetHeroFar(world, x, y) {
    const spot = farSpot(world, x, y);
    return resetHero(world, spot.x, spot.y);
}
function resetOfficer(world, x, y) {
    const officer = world.officer;
    assert(officer, '真实世界应有 officer（待命 ranger）');
    officer.x = x; officer.y = y;
    officer.alive = true; officer.down = false; officer.hp = officer.maxHp; officer.retreat = 0;
    assert(world.allies.indexOf(officer) === -1, 'A：officer 不在 allies');
    return officer;
}
// 通用单位夹具（仅供本测试内存世界使用，不写回产品）。
function makeUnit({ id = 'probe-unit', kind = 'shield', role = 'guard', merc = false, flying = false, x = 0, y = 0, hp = 100, maxHp = 100, range = 40, extra = {} } = {}) {
    return Object.assign({
        id, kind, role, team: 'player', faction: 'player', alive: true, hp, maxHp, x, y, spawnX: x, spawnY: y,
        radius: 12, speed: 80, attack: 10, attackDamage: 10, range, interval: 1.4, cooldown: 0, hurtTime: 0,
        facing: { x: 1, y: 0 }, moving: false, targetId: '', navigationRoute: null, state: 'idle',
        flying, merc, slowTimer: 0, slowMul: 1, dotTimer: 0, dotRate: 0, dotAccum: 0, dotSource: '', slowSource: '', healReduce: 1,
    }, extra);
}
function makeMedic(x, y) {
    return makeUnit({
        id: 'probe-medic', kind: 'medic', role: 'mobile', range: 56, x, y,
        extra: { heal: { radius: 170, amount: 12, interval: 1.5 }, healTimer: 0 },
    });
}
function makeFlying(x, y) {
    return makeUnit({ id: 'probe-flyer', kind: 'archer', role: 'guard', flying: true, range: 150, x, y, hp: 100, maxHp: 100 });
}
function makeWorkerFixture(x, y) {
    return makeUnit({ id: 'probe-worker', kind: 'worker', role: 'worker', range: 0, x, y, hp: 60, maxHp: 60 });
}
// ── 可重复的开放场地查找 ──
function walkable(world, x, y, unit) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (x < 30 || y < 30 || x > world.map.width - 30 || y > world.map.height - 30) return false;
    return campaignCanWalk(world, x, y, unit);
}
function clearSight(world, x1, y1, x2, y2) {
    if (!campaignLineOfSight(world, x1, y1, x2, y2)) return false;
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 10));
    for (let k = 1; k < n; k++) {
        if (campaignTreeAt(world, x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n)) return false;
    }
    return true;
}
function findOpenSpot(world, x, y, unit) {
    if (walkable(world, x, y, unit)) return { x, y };
    for (let r = 40; r <= 600; r += 40) {
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2;
            const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
            if (walkable(world, px, py, unit)) return { x: px, y: py };
        }
    }
    return null;
}
// 战役普通/中立敌兵索敌用：在 officer/hero 附近找一对“敌兵可站 + 单位可站 + 通视”的位置。
function findCampaignTargetPair(world) {
    const bases = [{ x: world.officer.x, y: world.officer.y }, { x: world.hero.x, y: world.hero.y }];
    for (const base of bases) {
        for (let ring = 0; ring <= 640; ring += 40) {
            for (let i = 0; i < 16; i++) {
                const a = i / 16 * Math.PI * 2;
                const ex = base.x + Math.cos(a) * ring, ey = base.y + Math.sin(a) * ring;
                if (!walkable(world, ex, ey)) continue;
                for (let j = 0; j < 16; j++) {
                    const b = j / 16 * Math.PI * 2;
                    const ox = ex + Math.cos(b) * 70, oy = ey + Math.sin(b) * 70;
                    if (!walkable(world, ox, oy)) continue;
                    if (clearSight(world, ex, ey, ox, oy)) return { enemy: { x: ex, y: ey }, unit: { x: ox, y: oy } };
                }
            }
        }
    }
    return null;
}
// 在 (cx,cy) 附近找一处可站、通视、距离在 [minD,maxD] 的位置。
function findCampaignSpot(world, cx, cy, minD, maxD) {
    for (let d = minD; d <= maxD; d += 3) {
        for (let i = 0; i < 24; i++) {
            const a = i / 24 * Math.PI * 2;
            const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
            if (!walkable(world, x, y)) continue;
            if (!clearSight(world, cx, cy, x, y)) continue;
            return { x, y };
        }
    }
    return null;
}
// 随机 officer 移动测试用：从 base 附近找一条直线可走的 300px 通道。
function findOpenLane(world, base, length = 300) {
    for (let r = 0; r <= 640; r += 40) {
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2;
            const sx = base.x + Math.cos(a) * r, sy = base.y + Math.sin(a) * r;
            if (!walkable(world, sx, sy)) continue;
            for (let j = 0; j < 16; j++) {
                const b = j / 16 * Math.PI * 2;
                const ex = sx + Math.cos(b) * length, ey = sy + Math.sin(b) * length;
                let ok = true;
                for (let k = 1; k <= 5; k++) {
                    if (!walkable(world, sx + (ex - sx) * k / 5, sy + (ey - sy) * k / 5)) { ok = false; break; }
                }
                if (ok) return { start: { x: sx, y: sy }, end: { x: ex, y: ey } };
            }
        }
    }
    return null;
}
// 合成敌兵（随机 stepRandomOfficer 函数级测试；足够 hitEnemyUnit 使用）。
function makeProbeEnemy(x, y, extra = {}) {
    return Object.assign({
        id: 'probe-foe', faction: 'enemy', factionName: '测试敌兵', kind: 'grunt', kindName: '步卒',
        x, y, homeX: x, homeY: y, spawnX: x, spawnY: y, health: 5000, maxHealth: 5000, alive: true,
        radius: 12, facing: { x: -1, y: 0 }, mode: 'idle', stunRemaining: 0, hurtTime: 0, attack: null,
        attackCooldown: 0, cooldown: 0, attackPower: 45, range: 40, interval: 1.25, speed: 60,
        role: 'assault', waveId: 0, external: true, flying: false, heal: null, healTimer: 0,
    }, extra);
}

// 冒烟用：检查字段有限与血量/损耗不越界，提前暴露 NaN/无穷。
function assertFiniteWorld(world, label) {
    const bad = [];
    const add = (path, value) => { if (typeof value === 'number' && !Number.isFinite(value)) bad.push(path + '=' + value); };
    const hero = world.hero || {};
    add(label + '.hero.health', hero.health); add(label + '.hero.maxHealth', hero.maxHealth);
    add(label + '.hero.x', hero.x); add(label + '.hero.y', hero.y); add(label + '.hero.respawnRemaining', hero.respawnRemaining);
    if (typeof hero.health === 'number' && typeof hero.maxHealth === 'number') {
        assert(hero.health >= -1e-6 && hero.health <= hero.maxHealth + 1e-6, label + '：英雄生命越界 ' + hero.health + '/' + hero.maxHealth);
    }
    for (const unit of world.allies || []) {
        add(label + '.ally.' + unit.id + '.hp', unit.hp); add(label + '.ally.' + unit.id + '.maxHp', unit.maxHp);
        add(label + '.ally.' + unit.id + '.x', unit.x); add(label + '.ally.' + unit.id + '.y', unit.y);
        if (typeof unit.hp === 'number' && typeof unit.maxHp === 'number') {
            assert(unit.hp >= -1e-6 && unit.hp <= unit.maxHp + 1e-6, label + '：友军 ' + unit.id + ' 生命越界 ' + unit.hp + '/' + unit.maxHp);
        }
    }
    for (const unit of world.enemies || []) {
        add(label + '.enemy.' + unit.id + '.health', unit.health); add(label + '.enemy.' + unit.id + '.maxHealth', unit.maxHealth);
        add(label + '.enemy.' + unit.id + '.x', unit.x); add(label + '.enemy.' + unit.id + '.y', unit.y);
        if (typeof unit.health === 'number' && typeof unit.maxHealth === 'number') {
            assert(unit.health >= -1e-6 && unit.health <= unit.maxHealth + 1e-6, label + '：敌兵 ' + unit.id + ' 生命越界 ' + unit.health + '/' + unit.maxHealth);
        }
    }
    for (const structure of world.structures || []) {
        add(label + '.structure.' + structure.id + '.hp', structure.hp); add(label + '.structure.' + structure.id + '.maxHp', structure.maxHp);
        add(label + '.structure.' + structure.id + '.x', structure.x); add(label + '.structure.' + structure.id + '.y', structure.y);
        if (typeof structure.hp === 'number' && typeof structure.maxHp === 'number') {
            assert(structure.hp >= -1e-6 && structure.hp <= structure.maxHp + 1e-6, label + '：建筑 ' + structure.id + ' 耐久越界 ' + structure.hp + '/' + structure.maxHp);
        }
    }
    const o = world.officer;
    if (o) {
        for (const key of ['hp', 'maxHp', 'x', 'y', 'cooldown', 'skillCooldown', 'retreat', 'stanceRemaining']) add(label + '.officer.' + key, o[key]);
        assert(o.hp >= -1e-6 && o.hp <= o.maxHp + 1e-6, label + '：officer 生命越界 ' + o.hp + '/' + o.maxHp);
    }
    for (const key of Object.keys(world.stats || {})) add(label + '.stats.' + key, world.stats[key]);
    if (world.randomInfo) {
        const info = world.randomInfo;
        for (const key of ['playerUnits', 'allyUnits', 'enemyUnits', 'guard', 'mobile', 'postGuards', 'workers', 'cap', 'keepHp', 'keepMaxHp', 'waveIndex']) add(label + '.randomInfo.' + key, info[key]);
        for (const entry of info.factions || []) add(label + '.randomInfo.faction.' + entry.id + '.units', entry.units);
        for (const entry of info.points || []) { add(label + '.point.' + entry.id + '.capture', entry.capture); add(label + '.point.' + entry.id + '.garrison', entry.garrison); }
        if (info.supply) for (const key of Object.keys(info.supply)) add(label + '.supply.' + key, info.supply[key]);
    }
    assert(bad.length === 0, label + '：出现非有限数字 → ' + bad.slice(0, 12).join(', '));
}

// =========================================================================
// A. battleRules 函数矩阵
// =========================================================================
async function runBattleRulesTests() {
    section('A. battleRules 函数矩阵：成员/编制/友好集合/敌方目标/治疗/王令/占点 presence');
    await test('isOfficer / isFieldCombatant / isSquadCombatant：存活、未倒地、hp>0、非工人、非 officer；雇佣兵进前线不进编制', () => {
        eq(battleRules.isOfficer({ kind: 'officer' }), true, 'kind=officer');
        eq(battleRules.isOfficer({ role: 'officer' }), true, 'role=officer');
        eq(battleRules.isOfficer({ kind: 'shield' }), false, '普通兵不是 officer');
        eq(battleRules.isFieldCombatant({ alive: true, kind: 'shield' }), true, '存活普通兵是前线战斗单位');
        eq(battleRules.isFieldCombatant({ alive: true, kind: 'shield', merc: true }), true, '雇佣兵是前线战斗单位（含 merc）');
        eq(battleRules.isFieldCombatant({ alive: true, kind: 'shield', down: false, hp: 1 }), true, 'hp>0 可计入');
        eq(battleRules.isFieldCombatant({ alive: true, kind: 'worker' }), false, '工人不计');
        eq(battleRules.isFieldCombatant({ alive: true, kind: 'officer' }), false, 'officer 不计');
        eq(battleRules.isFieldCombatant({ alive: true, kind: 'shield', down: true }), false, '倒地不计');
        eq(battleRules.isFieldCombatant({ alive: false, kind: 'shield' }), false, '死亡不计');
        eq(battleRules.isFieldCombatant({ alive: true, kind: 'shield', hp: 0 }), false, 'hp=0 不计');
        eq(battleRules.isFieldCombatant(null), false, 'null 不计');
        // 编制口径：存活普通士兵；雇佣兵/工人/officer/死亡都不进编制。
        eq(battleRules.isSquadCombatant({ alive: true, kind: 'shield' }), true, '存活普通兵进编制');
        eq(battleRules.isSquadCombatant({ alive: true, kind: 'shield', merc: true }), false, '雇佣兵不进编制');
        eq(battleRules.isSquadCombatant({ alive: true, kind: 'worker' }), false, '工人不进编制');
        eq(battleRules.isSquadCombatant({ alive: true, kind: 'officer' }), false, 'officer 不进编制');
        eq(battleRules.isSquadCombatant({ alive: false, kind: 'shield' }), false, '死亡不进编制');
        eq(officerUnit.isSquadCombatant({ alive: true, kind: 'shield' }), true, '复用 officerUnit.isSquadCombatant');
        // heroAvailable / officerReady
        eq(battleRules.heroAvailable({ hero: { down: false, health: 5 } }), true, '英雄可用');
        eq(battleRules.heroAvailable({ hero: { down: false, health: 0 } }), false, '英雄 0 血不可用');
        eq(battleRules.heroAvailable({ hero: { down: true, health: 100 } }), false, '英雄倒地不可用');
        eq(battleRules.heroAvailable({ hero: null }), false, '无英雄不可用');
        eq(battleRules.officerReady({ alive: true, down: false, hp: 10 }), true, 'officer 可用');
        eq(battleRules.officerReady({ alive: false, down: false, hp: 10 }), false, 'officer 死亡不可用');
        eq(battleRules.officerReady({ alive: true, down: true, hp: 10 }), false, 'officer 倒地不可用');
        eq(battleRules.officerReady({ alive: true, down: false, hp: 0 }), false, 'officer 0 血不可用');
        eq(battleRules.officerReady(null), false, 'null 不可用');
    });
    await test('friendlyUnits：hero+存活友军(含工人/雇佣兵/AI 盟友)+权威 officer；options 可关；旧 officer 混入 allies 仍去重', () => {
        const hero = { id: 'hero', kind: 'hero', x: 0, y: 0, down: false, health: 100, maxHealth: 100 };
        const soldier = makeUnit({ id: 'soldier', x: 1, y: 1 });
        const worker = makeUnit({ id: 'worker', kind: 'worker', role: 'worker', x: 1, y: 1, hp: 60, maxHp: 60 });
        const merc = makeUnit({ id: 'merc', merc: true, x: 1, y: 1 });
        const aiAlly = makeUnit({ id: 'ai-ally', team: 'ally', faction: 'ally1', x: 1, y: 1 });
        const dead = makeUnit({ id: 'dead', alive: false, hp: 0, x: 1, y: 1 });
        const downed = makeUnit({ id: 'downed', down: true, hp: 0, x: 1, y: 1 });
        const officer = makeUnit({ id: 'officer', kind: 'officer', role: 'officer', x: 2, y: 2, hp: 180, maxHp: 180 });
        const world = { hero, allies: [soldier, worker, merc, aiAlly, dead, downed, officer], officer, roster: { officer }, enemies: [] };
        const ids = list => list.map((unit) => unit.id).sort();
        deepEq(ids(battleRules.friendlyUnits(world)), ['ai-ally', 'hero', 'merc', 'officer', 'soldier', 'worker'], '默认：hero + 存活友军(含工/佣/AI) + officer；倒地/死亡排除');
        assert(battleRules.friendlyUnits(world).indexOf(hero) !== -1, '默认包含可用英雄');
        eq(battleRules.friendlyUnits(world).filter((unit) => unit === officer).length, 1, '旧 allies 里混入 officer 时也只出现一次');
        deepEq(ids(battleRules.friendlyUnits(world, { hero: false })), ['ai-ally', 'merc', 'officer', 'soldier', 'worker'], 'hero:false 去掉英雄');
        deepEq(ids(battleRules.friendlyUnits(world, { officer: false })), ['ai-ally', 'hero', 'merc', 'soldier', 'worker'], 'officer:false 去掉 officer');
        deepEq(ids(battleRules.friendlyUnits(world, { workers: false })), ['ai-ally', 'hero', 'merc', 'officer', 'soldier'], 'workers:false 去掉工人');
        deepEq(ids(battleRules.friendlyUnits(world, { mercs: false })), ['ai-ally', 'hero', 'officer', 'soldier', 'worker'], 'mercs:false 去掉雇佣兵');
        deepEq(ids(battleRules.friendlyUnits(world, { hero: false, officer: false, workers: false, mercs: false })), ['ai-ally', 'soldier'], '全部开关组合');
        // hero 倒地/0 血不入列；officer 倒地/死亡不入列（只经别名）。
        const heroDown = Object.assign({}, hero, { down: true });
        const world2 = { hero: heroDown, allies: [soldier], officer: null, roster: { officer: null } };
        deepEq(ids(battleRules.friendlyUnits(world2)), ['soldier'], '英雄倒地时不出现在 friendlyUnits');
        const officerDown = Object.assign({}, officer, { down: true, hp: 0 });
        deepEq(ids(battleRules.friendlyUnits({ hero, allies: [soldier], officer: officerDown, roster: { officer: officerDown } })), ['hero', 'soldier'], 'officer 倒地时不出现在 friendlyUnits');
        // 兼容：只有 world.officer 或只有 roster.officer 时也能取到权威别名。
        assert(battleRules.friendlyUnits({ hero, allies: [], officer, roster: {} }).indexOf(officer) !== -1, '仅 world.officer 别名可纳入');
        assert(battleRules.friendlyUnits({ hero, allies: [], roster: { officer } }).indexOf(officer) !== -1, '仅 roster.officer 别名可纳入');
        deepEq(battleRules.friendlyUnits(null), [], 'null world 返回空数组');
    });
    await test('enemyTargetUnits / healableUnits / kingOrderUnits：各集合按设计表包含/排除', () => {
        const hero = { id: 'hero', kind: 'hero', x: 0, y: 0, down: false, health: 100, maxHealth: 100 };
        const soldier = makeUnit({ id: 'soldier', x: 1, y: 1 });
        const worker = makeUnit({ id: 'worker', kind: 'worker', role: 'worker', x: 1, y: 1, hp: 60, maxHp: 60 });
        const merc = makeUnit({ id: 'merc', merc: true, x: 1, y: 1 });
        const aiAlly = makeUnit({ id: 'ai-ally', team: 'ally', faction: 'ally1', x: 1, y: 1 });
        const downed = makeUnit({ id: 'downed', down: true, hp: 0, x: 1, y: 1 });
        const officer = makeUnit({ id: 'officer', kind: 'officer', role: 'officer', x: 2, y: 2, hp: 180, maxHp: 180 });
        const world = { hero, allies: [soldier, worker, merc, aiAlly, downed], officer, roster: { officer }, enemies: [] };
        const ids = list => list.map((unit) => unit.id).sort();
        eq(battleRules.enemyTargetUnits(world).indexOf(hero) !== -1, true, 'enemyTargetUnits 含英雄');
        deepEq(ids(battleRules.enemyTargetUnits(world)), ['ai-ally', 'hero', 'merc', 'officer', 'soldier'], 'enemyTargetUnits=英雄+非工人友军(含佣/AI)+officer；工/倒地排除');
        deepEq(ids(battleRules.healableUnits(world)), ['ai-ally', 'hero', 'merc', 'officer', 'soldier', 'worker'], 'healableUnits 默认含英雄/工人/佣兵/AI/officer');
        deepEq(ids(battleRules.healableUnits(world, { hero: false, workers: false })), ['ai-ally', 'merc', 'officer', 'soldier'], 'healableUnits opts 原样透传 friendlyUnits');
        deepEq(ids(battleRules.kingOrderUnits(world)), ['ai-ally', 'merc', 'officer', 'soldier', 'worker'], 'kingOrderUnits 含 officer/工人/佣兵/AI，不含英雄');
        assert(battleRules.kingOrderUnits(world).indexOf(hero) === -1, '国王令不治英雄');
        // 倒地 officer 不入 kingOrderUnits（officerReady 过滤）。
        const officerDown = Object.assign({}, officer, { down: true, hp: 0 });
        deepEq(ids(battleRules.kingOrderUnits({ hero, allies: [soldier], officer: officerDown, roster: { officer: officerDown } })), ['soldier'], '倒地 officer 不入王令候选');
    });
    await test('capturePresence：英雄 1 + 范围内 isFieldCombatant 友军（含雇佣兵）；工人/officer/倒地排除；边界 <= radius', () => {
        const hero = { x: 0, y: 0, down: false, health: 100, maxHealth: 100 };
        const soldier = makeUnit({ id: 'soldier', x: 5, y: 0 });
        const merc = makeUnit({ id: 'merc', merc: true, x: 10, y: 0 });
        const worker = makeUnit({ id: 'worker', kind: 'worker', role: 'worker', x: 5, y: 0, hp: 60, maxHp: 60 });
        const aiAlly = makeUnit({ id: 'ai-ally', team: 'ally', faction: 'ally1', x: 5, y: 0 });
        const dead = makeUnit({ id: 'dead', alive: false, hp: 0, x: 5, y: 0 });
        const downed = makeUnit({ id: 'downed', down: true, hp: 0, x: 5, y: 0 });
        const officer = makeUnit({ id: 'officer', kind: 'officer', role: 'officer', x: 0, y: 0 });
        const world = { hero, allies: [soldier, merc, worker, aiAlly, dead, downed, officer], officer, roster: { officer } };
        eq(battleRules.capturePresence(world, 0, 0, 100), 4, 'hero 1 + soldier/merc/AI ally 3（worker/officer/dead/downed 不计）');
        // 仅 officer 在场：0（officer 即使站在点中心也不计）。
        eq(battleRules.capturePresence({ hero: { x: 1000, y: 1000, down: false, health: 100, maxHealth: 100 }, allies: [], officer, roster: { officer } }, 0, 0, 100), 0, '仅 officer 在场：presence=0');
        // 边界：正好等于 radius 计入；超出 0.01 不计。
        const atEdge = makeUnit({ id: 'edge', x: 100, y: 0 });
        const justOut = makeUnit({ id: 'out', x: 100.01, y: 0 });
        const farHero = { x: 1000, y: 1000, down: false, health: 100, maxHealth: 100 };
        eq(battleRules.capturePresence({ hero: farHero, allies: [atEdge], officer: null, roster: { officer: null } }, 0, 0, 100), 1, '距离 == radius 计入（<=）');
        eq(battleRules.capturePresence({ hero: farHero, allies: [justOut], officer: null, roster: { officer: null } }, 0, 0, 100), 0, '距离 > radius 不计');
        eq(battleRules.capturePresence({ hero: { x: 100, y: 0, down: false, health: 100, maxHealth: 100 }, allies: [], officer: null, roster: { officer: null } }, 0, 0, 100), 1, '英雄正好在 radius 上计入');
        eq(battleRules.capturePresence({ hero: { x: 0, y: 0, down: true, health: 100, maxHealth: 100 }, allies: [soldier], officer: null, roster: { officer: null } }, 0, 0, 100), 1, '英雄倒地不计；普通兵仍在');
        eq(battleRules.capturePresence(null, 0, 0, 100), 0, 'null world 安全');
    });
}

// =========================================================================
// B. A 成员：两模式真实世界 + 无待命空态 + diagnostics
// =========================================================================
async function runMembershipTests() {
    section('B. A 成员：两模式 officer 都不在 allies；别名同对象；无待命空态；randomInfo.factions/playerUnits 不含 officer');
    await test('随机真实世界：officer 存在且不在 allies，world.officer===roster.officer；allies 无 officer 对象', () => {
        const world = newRandomWorld(makeP());
        const o = world.officer;
        assert(o, '应有随机带队官（standby ranger）');
        eq(world.officer, o, 'world.officer'); eq(world.roster.officer, o, 'world.roster.officer');
        eq(officerUnit.officerOf(world), o, 'officerOf 同对象');
        assert(world.allies.indexOf(o) === -1, 'A：随机 officer 不在 world.allies');
        assert(!world.allies.some((unit) => unit.kind === 'officer' || unit === o || unit.id === 'officer:1'), 'allies 无 officer/通用 officer:1');
        eq(o.mode, 'follow', '默认跟随英雄');
        eq(o.team, 'player', 'officer team=player');
        // 初始士兵/工人照常在 allies。
        assert(world.allies.some((unit) => unit.kind === 'worker'), '工人仍在 allies（A 只移出 officer）');
        assert(world.allies.some((unit) => unit.team === 'player' && unit.kind !== 'worker'), '普通友军仍在 allies');
    });
    await test('战役真实世界：officer 存在且不在 allies，world.officer===roster.officer；allies 无 officer 对象', () => {
        const world = newCampaignWorld(makeP());
        const o = world.officer;
        assert(o, '应有战役带队官');
        eq(world.officer, o, 'world.officer'); eq(world.roster.officer, o, 'world.roster.officer');
        eq(officerUnit.officerOf(world), o, 'officerOf 同对象');
        eq(roster.officerTarget(world), o, 'campaignRoster.officerTarget 同对象');
        assert(world.allies.indexOf(o) === -1, 'A：战役 officer 不在 world.allies');
        assert(!world.allies.some((unit) => unit.kind === 'officer' || unit === o), 'allies 无 officer');
    });
    await test('无待命随机世界：officer/roster.officer 均 null，allies 无 officer，空态 feedback 仍在', () => {
        const world = newRandomWorld(makeP({ cleared: [], hero: 'guard', standby: '' }));
        eq(world.officer, null, 'world.officer=null');
        eq(world.roster.officer, null, 'world.roster.officer=null');
        eq(officerUnit.officerOf(world), null, 'officerOf=null');
        assert(!world.allies.some((unit) => unit.kind === 'officer' || unit.id === 'officer:1'), 'allies 无 officer');
        assert(/本局无带队官/.test(world.feedback || ''), '空态 feedback 保留，实际：' + world.feedback);
    });
    await test('randomInfo.factions[].units / playerUnits / playerKinds / guard / mobile 诊断口径不含 officer', () => {
        const world = newRandomWorld(makeP());
        const o = world.officer;
        assert(o && world.allies.indexOf(o) === -1, '前置：真实随机 officer 不在 allies');
        const info = world.randomInfo;
        assert(info && Array.isArray(info.factions), 'randomInfo.factions 存在');
        // factions[].units 只看 allies（officer 不在其中，自然不计）；玩家/盟友阵营 = 存活友军（含工人/雇佣兵旧口径）。
        for (const faction of world.factions.filter((item) => item.team !== 'enemy')) {
            const infoEntry = info.factions.find((item) => item.id === faction.id);
            assert(infoEntry, 'randomInfo.factions 含 ' + faction.id);
            const expected = world.allies.filter((unit) => unit.alive && unit.faction === faction.id).length;
            eq(infoEntry.units, expected, 'factions[' + faction.id + '].units 与 allies 口径一致（不含 officer）');
            assert(infoEntry.units >= 0 && Number.isFinite(infoEntry.units), 'factions[' + faction.id + '].units 为有限非负数');
        }
        for (const entry of info.factions.filter((item) => world.factions.find((faction) => faction.id === item.id).team === 'enemy')) {
            assert(Number.isFinite(entry.units) && entry.units >= 0, '敌方 factions[' + entry.id + '].units 为有限非负数');
        }
        const playerFaction = world.factions.find((faction) => faction.team === 'player');
        const playerInfo = info.factions.find((item) => item.id === playerFaction.id);
        eq(playerInfo.units, info.playerUnits + info.workers, '玩家 factions.units = playerUnits + workers（officer 不计）');
        const fieldPlayer = world.allies.filter((unit) => battleRules.isFieldCombatant(unit) && unit.team === 'player');
        eq(info.playerUnits, fieldPlayer.length, 'playerUnits = isFieldCombatant(team=player)');
        eq(info.playerUnits, world.allies.filter((unit) => unit.alive && unit.kind !== 'worker' && unit.kind !== 'officer' && unit.team === 'player').length, 'playerUnits 与旧口径一致（不含 officer）');
        eq(info.allyUnits, world.allies.filter((unit) => battleRules.isFieldCombatant(unit) && unit.team === 'ally').length, 'allyUnits = isFieldCombatant(team=ally)');
        assert(!Object.prototype.hasOwnProperty.call(info.playerKinds, 'officer'), 'playerKinds 无 officer 键');
        eq(Object.values(info.playerKinds).reduce((sum, n) => sum + n, 0), info.playerUnits, 'playerKinds 合计 = playerUnits');
        const squad = world.allies.filter((unit) => battleRules.isSquadCombatant(unit) && unit.team === 'player');
        eq(info.guard, squad.filter((unit) => unit.role === 'guard').length, 'guard 用 isSquadCombatant（merc/worker/officer 不计）');
        eq(info.mobile, squad.filter((unit) => unit.role !== 'guard' && unit.role !== 'mine' && unit.role !== 'lumber' && unit.role !== 'pass').length, 'mobile 用 isSquadCombatant');
        eq(info.postGuards, squad.filter((unit) => ['mine', 'lumber', 'pass'].includes(unit.role)).length, 'postGuards 用 isSquadCombatant');
        eq(info.workers, world.allies.filter((unit) => unit.alive && unit.kind === 'worker').length, 'workers 独立统计工人数');
        // 更新一帧后诊断仍一致（officer 仍不进 allies）。
        updateRandomBattle(world, BATTLE_CONFIG, 0.05);
        assert(world.allies.indexOf(o) === -1, '更新后 officer 仍不在 allies');
        eq(world.randomInfo.playerUnits, world.allies.filter((unit) => battleRules.isFieldCombatant(unit) && unit.team === 'player').length, '更新后 playerUnits 仍一致');
    });
}

// =========================================================================
// C. 治疗 / 目标：officer 不在 allies 仍命中/治疗一次
// =========================================================================
async function runHealingTargetTests() {
    section('C. 治疗/目标：两模式医疗/泉水/王令/回春术/DoT/地面区在 officer 不在 allies 时仍命中一次；王令不治英雄');
    await test('随机医疗兵：officer 不在 allies，healableUnits 仍治一次 12（50→62）', () => {
        const w = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        o.hp = 50;
        const medic = makeMedic(o.x + 10, o.y);
        w.allies.push(medic);
        assert(w.allies.indexOf(o) === -1, '前置：officer 不在 allies');
        updateRandomBattle(w, BATTLE_CONFIG, 0.1);
        eq(o.hp, 62, '随机医疗兵只回 12（50→62；officer 不在 allies 但经 healableUnits 纳入）');
        assert(w.allies.indexOf(o) === -1, '治疗后 officer 仍不在 allies');
    });
    await test('战役医疗兵：officer 不在 allies，healableUnits 仍治一次 12（50→62），治疗统计 +1', () => {
        const w = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        assert(o && w.allies.indexOf(o) === -1, '战役 officer 不在 allies');
        o.hp = 50;
        resetHero(w, w.hero.x, w.hero.y);
        o.x = w.hero.x + 20; o.y = w.hero.y;
        const medic = makeMedic(o.x + 10, o.y);
        w.allies.push(medic);
        const healsBefore = w.stats.heals || 0;
        updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(o.hp, 62, '战役医疗兵只回 12（50→62；officer 不在 allies 仍被 healableUnits 纳入）');
        eq(w.stats.heals, healsBefore + 1, '战役治疗统计 +1（只治一次）');
        assert(w.allies.indexOf(o) === -1, '治疗后 officer 仍不在 allies');
    });
    await test('泉水：随机/战役真实 update 中 officer（不在 allies，仅权威别名）只回一次；healReduce 生效', () => {
        const expected = (rate, maxHp) => 50 + maxHp * rate * 0.05;
        // 随机真实世界：把 officer 放到泉水上（officer 不在 allies），跑 0.05s。
        const rw = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const springR = rw.structures.find((s) => s.kind === 'spring');
        assert(springR, '随机真实地图应有泉水');
        const ro = rw.officer;
        ro.hp = 50; ro.x = springR.x; ro.y = springR.y;
        resetHeroFar(rw, springR.x, springR.y);
        assert(rw.allies.indexOf(ro) === -1, '随机 officer 不在 allies');
        updateRandomBattle(rw, BATTLE_CONFIG, 0.05);
        close(ro.hp, expected(SPRING_RULES.healPerSecond, ro.maxHp), 1e-6, '随机泉水对 officer（仅别名）只回一次 5%×0.05s');
        assert(rw.allies.indexOf(ro) === -1, '随机泉水后 officer 仍不在 allies');
        // 战役真实世界：把 officer 放到泉水上，跑 0.05s。
        const cw = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const springC = cw.structures.find((s) => s.kind === 'spring');
        assert(springC, '战役真实地图应有泉水');
        const co = cw.officer;
        co.hp = 50; co.x = springC.x; co.y = springC.y;
        cw.roster.fade = 0;
        resetHeroFar(cw, springC.x, springC.y);
        updateCampaign(cw, BATTLE_CONFIG, 0.05);
        close(co.hp, expected(SPRING_RULES.healPerSecond, co.maxHp), 1e-6, '战役泉水对 officer（不在 allies）只回一次 5%×0.05s');
        assert(cw.allies.indexOf(co) === -1, '战役泉水后 officer 仍不在 allies');
    });
    await test('国王令：随机/战役都治疗 officer 与友军，不治英雄；officer 不在 allies 且 role 不变', () => {
        // 随机
        const rw = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const ro = rw.officer;
        const rSoldier = makeUnit({ id: 'probe-king-soldier', x: ro.x + 10, y: ro.y, hp: 40, maxHp: 100 });
        rw.allies.push(rSoldier);
        ro.hp = 50; ro.role = 'officer';
        rw.hero.health = 50;
        const rHeroMax = rw.hero.maxHealth;
        const rOrders = rw.kingOrders;
        const rMsg = randomOrders.useRandomKingOrder(rw, randomBattle.spawnBattleUnit);
        eq(rMsg, '', '随机国王令成功');
        eq(ro.hp, ro.maxHp, '随机国王令满血 officer');
        eq(rSoldier.hp, rSoldier.maxHp, '随机国王令满血友军');
        eq(rw.hero.health, 50, '随机国王令不治英雄（仍为 50）');
        eq(rw.kingOrders, rOrders - 1, '随机国王令消耗一次');
        eq(ro.role, 'officer', '随机 officer role 不被王令岗位重算改动');
        assert(rw.allies.indexOf(ro) === -1, '随机王令后 officer 仍不在 allies');
        // 战役
        const cw = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const co = cw.officer;
        const cSoldier = makeUnit({ id: 'probe-king-soldier-c', x: co.x + 10, y: co.y, hp: 40, maxHp: 100 });
        cw.allies.push(cSoldier);
        co.hp = 50; co.role = 'guard';
        cw.hero.health = 50;
        const cOrders = cw.kingOrders;
        const cMsg = useKingOrder(cw);
        eq(cMsg, '', '战役国王令成功');
        eq(co.hp, co.maxHp, '战役国王令满血 officer（新行为：3A 起王令治疗 officer）');
        eq(cSoldier.hp, cSoldier.maxHp, '战役国王令满血友军');
        eq(cw.hero.health, 50, '战役国王令仍不治英雄（两模式一致）');
        eq(cw.kingOrders, cOrders - 1, '战役国王令消耗一次');
        eq(co.role, 'guard', '战役 officer role 保持 guard（不在 allies 岗位重算范围）');
        assert(cw.allies.indexOf(co) === -1, '战役王令后 officer 仍不在 allies');
    });
    await test('回春术（随机 officer 自动技）：officer 不在 allies，经 healableUnits 治疗 hero/officer/范围内友军各一次；范围外不治；冷却 18', () => {
        const w = quietRandom(newRandomWorld(makeP({ hero: 'guard', standby: 'mage' })), { clearAllies: true });
        const o = w.officer;
        assert(o && o.heroId === 'mage' && w.allies.indexOf(o) === -1, '前置：mage officer 且不在 allies');
        o.x = 500; o.y = 500;
        resetHero(w, 500, 500);
        w.hero.health = Math.floor(w.hero.maxHealth * 0.4);
        o.hp = 90;
        const near = makeUnit({ id: 'probe-rejuv-near', x: 520, y: 500, hp: 10, maxHp: 100 });
        const far = makeUnit({ id: 'probe-rejuv-far', x: 1500, y: 1500, hp: 10, maxHp: 100 });
        w.allies.push(near, far);
        const heroBefore = w.hero.health, nearBefore = near.hp, farBefore = far.hp, officerBefore = o.hp;
        o.skillCooldown = 0;
        randomHeroes.updateBattleHeroes(w, 0.1);
        const heroHeal = Math.min(w.hero.maxHealth, heroBefore + w.hero.maxHealth * 0.35);
        close(w.hero.health, heroHeal, 1e-6, '英雄回 35% 最大生命');
        close(o.hp, Math.min(o.maxHp, officerBefore + o.maxHp * 0.35), 1e-6, 'officer 只回一次 35%（权威别名只加入一次）');
        close(near.hp, Math.min(near.maxHp, nearBefore + near.maxHp * 0.35), 1e-6, '范围内友军回 35%');
        eq(far.hp, farBefore, '范围外友军不回');
        eq(o.skillCooldown, 18, 'rejuvenation 冷却 18');
        assert(w.allies.indexOf(o) === -1, '回春术后 officer 仍不在 allies');
    });
    await test('回春术（战役英雄主动技，updateHeroCombat 真实施放）：officer 不在 allies 也回血并走同一驱散路径；倒地 officer 不参与', () => {
        const config = heroEffectiveConfig(BATTLE_CONFIG, 'mage', {}, 'iron-crown');
        const world = heroCombat.createCombatState(config, null);
        world.mode = 'campaign'; world.terrain = {}; world.map = null; world.outcome = null;
        world.combatConfig = config; world.bonus = {}; world.allies = []; world.enemies = []; world.structures = [];
        world.hooks = {};
        world.hero.x = 500; world.hero.y = 500; world.hero.down = false;
        world.hero.health = Math.floor(world.hero.maxHealth * 0.4);
        const officer = {
            id: 'ranger', heroId: 'ranger', kind: 'officer', role: 'officer', team: 'player', alive: true, down: false,
            x: 520, y: 500, hp: 90, maxHp: 180, healReduce: 1,
            dotTimer: 2, dotRate: 5, dotAccum: 0.3, dotSource: '测试毒', slowTimer: 2, slowMul: 0.6, slowSource: '测试减速',
            slowRemaining: 2, burnRemaining: 2,
        };
        world.officer = officer; world.roster = { officer };
        const ally = makeUnit({
            id: 'probe-rejuv-ally', x: 540, y: 500, hp: 20, maxHp: 100,
            extra: { dotTimer: 2, dotRate: 5, dotAccum: 0.2, dotSource: '测试毒', slowTimer: 2, slowMul: 0.7, slowSource: '测试减速' },
        });
        world.allies.push(ally);
        assert(world.allies.indexOf(officer) === -1, '前置：战役 officer 不在 allies');
        assert(world.hero.skill2 && world.hero.skill2.kind === 'rejuvenation', 'mage 英雄 skill2 为 rejuvenation');
        const amount = Math.max(1, Number(config.heroHealth) * (Number(world.hero.skill2.amount) || 0.35) * (Number(config.skill2Mul) > 0 ? config.skill2Mul : 1));
        const heroBefore = world.hero.health;
        world.cooldowns = [0, 0, 0];
        updateHeroCombat(world, { actions: { skill2: { pressed: true } } }, config, 0.1);
        close(world.hero.health, Math.min(world.hero.maxHealth, heroBefore + amount), 1e-6, '英雄自身回春回血');
        close(officer.hp, Math.min(officer.maxHp, 90 + amount), 1e-6, 'officer 不在 allies 也回血（同一 treat 路径）');
        close(ally.hp, Math.min(ally.maxHp, 20 + amount), 1e-6, '友军回血');
        // 同一 treat 路径：officer 的 DoT/减速被驱散（旧实现单独分支只回血不驱散）。
        eq(officer.dotTimer, 0, 'officer dotTimer 清 0'); eq(officer.dotRate, 0, 'officer dotRate 清 0'); eq(officer.dotAccum, 0, 'officer dotAccum 清 0');
        eq(officer.dotSource, '', 'officer dotSource 清空'); eq(officer.slowTimer, 0, 'officer slowTimer 清 0');
        eq(officer.slowMul, 1, 'officer slowMul 归 1'); eq(officer.slowSource, '', 'officer slowSource 清空');
        eq(officer.healReduce, 1, 'officer healReduce 归 1');
        eq(ally.dotTimer, 0, '友军 dotTimer 清 0'); eq(ally.slowTimer, 0, '友军 slowTimer 清 0'); eq(ally.healReduce, 1, '友军 healReduce 归 1');
        eq(world.combat.skill2Cleansed, 2, '驱散计数 2（officer + ally 各一次）');
        eq(world.combat.skill2Healed, 3, '治疗计数 3（hero + officer + ally）');
        assert(world.allies.indexOf(officer) === -1, '施放后 officer 仍不在 allies');
        // 倒地 officer 不参与治疗/驱散（friendlyUnits 排除倒地）。
        world.cooldowns = [0, 0, 0];
        world.hero.health = Math.floor(world.hero.maxHealth * 0.4);
        officer.down = true; officer.alive = false; officer.hp = 0; // 真实倒地/死亡态
        officer.dotTimer = 2; officer.dotRate = 5; officer.dotAccum = 0.5; officer.slowTimer = 2; officer.slowMul = 0.6; officer.healReduce = 0.5;
        updateHeroCombat(world, { actions: { skill2: { pressed: true } } }, config, 0.1);
        eq(officer.hp, 0, '倒地 officer 不被治疗');
        eq(officer.dotTimer, 2, '倒地 officer 的 DoT 不被驱散');
        eq(officer.slowTimer, 2, '倒地 officer 的减速不被驱散');
        eq(officer.slowMul, 0.6, '倒地 officer slowMul 不变');
        eq(officer.healReduce, 0.5, '倒地 officer healReduce 不变');
    });
    await test('DoT：战役/随机真实 update 中 officer（不在 allies）只结算一次；倒地 officer 不结算', () => {
        // 战役
        const cw = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const co = cw.officer;
        co.hp = 100;
        applyEnemySkillStatus(cw, co, { type: 'dot', duration: 1, rate: 10, healReduce: 0.5 });
        applyEnemySkillStatus(cw, co, { type: 'slow', duration: 1, amount: 0.4 });
        updateCampaign(cw, BATTLE_CONFIG, 1.1);
        eq(co.hp, 90, '战役 DoT：officer 不在 allies 仍只结算一次（100→90，不是 80）');
        eq(co.slowMul, 1, '战役 slow 结算完归 1');
        eq(co.healReduce, 1, '战役 DoT 结束 healReduce 归 1');
        // 随机
        const rw = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const ro = rw.officer;
        ro.hp = 100;
        applyEnemySkillStatus(rw, ro, { type: 'dot', duration: 1, rate: 10, healReduce: 0.5 });
        applyEnemySkillStatus(rw, ro, { type: 'slow', duration: 1, amount: 0.4 });
        updateRandomBattle(rw, BATTLE_CONFIG, 0.5);
        updateRandomBattle(rw, BATTLE_CONFIG, 0.5);
        updateRandomBattle(rw, BATTLE_CONFIG, 0.5);
        eq(ro.hp, 90, '随机 DoT：officer 不在 allies 仍只结算一次（100→90，不是 80）');
        eq(ro.slowMul, 1, '随机 slow 结算完归 1');
        eq(ro.healReduce, 1, '随机 DoT 结束 healReduce 归 1');
        // 倒地 officer 不结算 DoT（战役真实 update）。
        const cw2 = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const co2 = cw2.officer;
        co2.hp = 100;
        applyEnemySkillStatus(cw2, co2, { type: 'dot', duration: 1, rate: 10, healReduce: 0.5 });
        co2.down = true; co2.alive = false; co2.retreat = 5; // officerDown 后的真实态：alive=false + down=true
        updateCampaign(cw2, BATTLE_CONFIG, 0.5);
        eq(co2.hp, 100, '倒地/死亡 officer 不结算 DoT（hp 不变）');
        assert((Number(co2.dotTimer) || 0) > 0, '倒地 officer 的 DoT 计时保留，不与存活单位混淆');
    });
    await test('地面区：战役/随机中 officer（不在 allies）与友军各吃一次 aoe，不重复；英雄在范围外不吃', () => {
        const zone = (x, y) => ({
            kind: 'neutral-zone', zone: 'aoe', life: 2, duration: 2, radius: 100, x, y, damage: 25, knockback: 0,
            slowMul: 0.5, appliedTo: new Set(), sourceX: x, sourceY: y,
        });
        // 战役
        const cw = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const co = cw.officer;
        const cSpot = findOpenSpot(cw, co.x, co.y);
        assert(cSpot, '战役找不到 officer 可站位置');
        co.x = cSpot.x; co.y = cSpot.y; co.hp = 180;
        const cAlly = makeUnit({ id: 'probe-zone-ally-c', x: cSpot.x, y: cSpot.y, hp: 100, maxHp: 100 });
        cw.allies.push(cAlly);
        cw.roster.fade = 0;
        resetHeroFar(cw, cSpot.x, cSpot.y);
        const cHeroBefore = cw.hero.health;
        cw.effects = [zone(cSpot.x, cSpot.y)];
        updateCampaign(cw, BATTLE_CONFIG, 0.2);
        eq(co.hp, 155, '战役地面区：officer（不在 allies）只吃一次 25（180→155）');
        eq(cAlly.hp, 75, '战役地面区：友军只吃一次 25（100→75）');
        eq(cw.hero.health, cHeroBefore, '战役地面区：英雄在范围外不吃');
        eq(cw.effects[0].appliedTo.size, 2, '战役 appliedTo 记录 officer+ally 两个目标');
        // 随机
        const rw = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const ro = rw.officer;
        const rSpot = findOpenSpot(rw, ro.x, ro.y);
        assert(rSpot, '随机找不到 officer 可站位置');
        ro.x = rSpot.x; ro.y = rSpot.y; ro.hp = 180;
        const rAlly = makeUnit({ id: 'probe-zone-ally-r', x: rSpot.x, y: rSpot.y, hp: 100, maxHp: 100 });
        rw.allies.push(rAlly);
        resetHeroFar(rw, rSpot.x, rSpot.y);
        const rHeroBefore = rw.hero.health;
        rw.effects = [zone(rSpot.x, rSpot.y)];
        updateRandomBattle(rw, BATTLE_CONFIG, 0.2);
        eq(ro.hp, 155, '随机地面区：officer（不在 allies）只吃一次 25（180→155）');
        eq(rAlly.hp, 75, '随机地面区：友军只吃一次 25（100→75）');
        eq(rw.hero.health, rHeroBefore, '随机地面区：英雄在范围外不吃');
        eq(rw.effects[0].appliedTo.size, 2, '随机 appliedTo 记录 officer+ally 两个目标');
        assert(rw.allies.indexOf(ro) === -1, '随机地面区后 officer 仍不在 allies');
    });
}

// =========================================================================
// D. 占点 / 遗迹 / 中立市场 / 佣兵营
// =========================================================================
async function runCaptureTests() {
    section('D. 占点/遗迹/市场/佣兵营：仅 officer 为 0；加士兵/雇佣兵/英雄后计数正确；officer 不增加 presence');
    await test('战役：矿点与遗迹仅 officer 为 0；英雄+士兵+雇佣兵混合计数 3', () => {
        const w = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        const mine = w.structures.find((s) => s.kind === 'mine');
        const ruins = w.ruins;
        assert(mine, '战役真实地图应有矿点');
        assert(ruins, '战役真实地图应有商路遗迹');
        // ── 矿点：仅 officer ──
        mine.team = 'neutral'; mine.capture = 0; mine.garrison = 0;
        let far = farSpot(w, mine.x, mine.y);
        resetHero(w, far.x, far.y);
        resetOfficer(w, mine.x, mine.y);
        updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(mine.garrison, 0, '战役仅 officer 在场：矿点 garrison=0（officer 不计占点）');
        eq(mine.capture, 0, '战役仅 officer 在场：矿点 capture 不增长');
        // ── 矿点：英雄 + 普通兵 + 雇佣兵（混合）──
        const soldier = makeUnit({ id: 'probe-mine-soldier', x: mine.x, y: mine.y });
        const merc = makeUnit({ id: 'probe-mine-merc', merc: true, x: mine.x, y: mine.y });
        w.allies.push(soldier, merc);
        resetHero(w, mine.x, mine.y);
        resetOfficer(w, mine.x, mine.y);
        mine.team = 'neutral'; mine.capture = 0;
        updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(mine.garrison, 3, '战役矿点：英雄 1 + 士兵 1 + 雇佣兵 1 = 3；officer 不计');
        assert(mine.capture > 0, '战役矿点：混合在场 capture 增长，实际 ' + mine.capture);
        assert(w.allies.indexOf(o) === -1, '战役矿点后 officer 仍不在 allies');
        // ── 遗迹：仅 officer ──
        w.allies.length = 0;
        ruins.explored = false; ruins.team = 'neutral'; ruins.soldiers = 0;
        far = farSpot(w, ruins.x, ruins.y);
        resetHero(w, far.x, far.y);
        resetOfficer(w, ruins.x, ruins.y);
        updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(ruins.soldiers, 0, '战役仅 officer 在遗迹：soldiers=0');
        eq(ruins.explored, false, '战役仅 officer 在遗迹：不触发探索');
        // ── 遗迹：英雄 + 普通兵 + 雇佣兵（混合）──
        const soldier2 = makeUnit({ id: 'probe-ruins-soldier', x: ruins.x, y: ruins.y });
        const merc2 = makeUnit({ id: 'probe-ruins-merc', merc: true, x: ruins.x, y: ruins.y });
        w.allies.push(soldier2, merc2);
        resetHero(w, ruins.x, ruins.y);
        resetOfficer(w, ruins.x, ruins.y);
        updateCampaign(w, BATTLE_CONFIG, 0.1);
        eq(ruins.soldiers, 3, '战役遗迹：英雄 1 + 士兵 1 + 雇佣兵 1 = 3；officer 不计');
        eq(ruins.explored, true, '战役遗迹：混合在场即探索（英雄/士兵/佣兵均可参与）');
        assert(w.allies.indexOf(o) === -1, '战役遗迹后 officer 仍不在 allies');
    });
    await test('战役：中立市场/佣兵营仅 officer 为 0；英雄+士兵+雇佣兵=3；工人与 officer 均不计', () => {
        const w = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        const market = w.structures.find((s) => s.kind === 'market');
        const mercCamp = w.structures.find((s) => s.kind === 'mercenaryCamp');
        assert(market, '战役真实地图应有中立市场');
        assert(mercCamp, '战役真实地图应有雇佣兵营地');
        const setNeutral = () => {
            for (const p of [market, mercCamp]) { p.team = 'neutral'; p.capture = 0; p.garrison = 0; }
        };
        // 仅 officer（不在 allies，仅别名）：
        setNeutral();
        let far = farSpot(w, market.x, market.y);
        resetHero(w, far.x, far.y);
        resetOfficer(w, market.x, market.y);
        updateNeutralFacilities(w, 0.1);
        eq(market.garrison, 0, '战役仅 officer 在市场：garrison=0（officer 不计）');
        eq(market.capture, 0, '战役仅 officer 在市场：capture 不增长');
        eq(mercCamp.garrison, 0, '战役仅 officer：佣兵营 garrison=0');
        eq(mercCamp.capture, 0, '战役仅 officer：佣兵营 capture 不增长');
        // 混合：英雄 + 士兵 + 雇佣兵 + 工人 + officer 都在市场；worker/officer 不计。
        const soldier = makeUnit({ id: 'probe-market-soldier', x: market.x, y: market.y });
        const merc = makeUnit({ id: 'probe-market-merc', merc: true, x: market.x, y: market.y });
        const worker = makeWorkerFixture(market.x, market.y);
        w.allies = [soldier, merc, worker];
        resetHero(w, market.x, market.y);
        resetOfficer(w, market.x, market.y);
        setNeutral();
        updateNeutralFacilities(w, 0.1);
        eq(market.garrison, 3, '战役市场：英雄 1 + 士兵 1 + 雇佣兵 1 = 3（工人、officer 不计）');
        assert(market.capture > 0, '战役市场：混合在场 capture 增长，实际 ' + market.capture);
        eq(mercCamp.garrison, 0, '战役市场测试时佣兵营无人 garrison=0');
        // 同一批人移到佣兵营；市场清空后归 0。
        for (const u of [soldier, merc, worker, o]) { u.x = mercCamp.x; u.y = mercCamp.y; }
        resetHero(w, mercCamp.x, mercCamp.y);
        setNeutral();
        updateNeutralFacilities(w, 0.1);
        eq(mercCamp.garrison, 3, '战役佣兵营：英雄 1 + 士兵 1 + 雇佣兵 1 = 3（工人、officer 不计）');
        assert(mercCamp.capture > 0, '战役佣兵营：混合在场 capture 增长，实际 ' + mercCamp.capture);
        eq(market.garrison, 0, '人马移走后市场 garrison=0');
        assert(w.allies.indexOf(o) === -1, '战役市场/佣兵营处理后 officer 仍不在 allies');
    });
    await test('随机：矿点/遗迹/市场/佣兵营仅 officer 为 0；英雄+士兵+雇佣兵=3', () => {
        const w = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        const point = w.structures.find((s) => s.kind === 'mine');
        const ruins = w.ruins;
        const market = w.structures.find((s) => s.kind === 'market');
        const mercCamp = w.structures.find((s) => s.kind === 'mercenaryCamp');
        assert(point, '随机真实地图应有矿点');
        assert(ruins, '随机真实地图应有遗迹');
        assert(market, '随机真实地图应有中立市场');
        assert(mercCamp, '随机真实地图应有雇佣兵营地');
        // ── 矿点：仅 officer ──
        point.team = 'neutral'; point.capture = 0; point.garrison = 0;
        let far = farSpot(w, point.x, point.y);
        resetHero(w, far.x, far.y);
        resetOfficer(w, point.x, point.y);
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(point.garrison, 0, '随机仅 officer 在场：矿点 garrison=0（officer 不计占点）');
        eq(point.capture, 0, '随机仅 officer 在场：矿点 capture 不增长');
        // ── 矿点：英雄 + 普通兵 + 雇佣兵 ──
        const soldier = makeUnit({ id: 'probe-r-mine-soldier', x: point.x, y: point.y });
        const merc = makeUnit({ id: 'probe-r-mine-merc', merc: true, x: point.x, y: point.y });
        w.allies = [soldier, merc];
        resetHero(w, point.x, point.y);
        resetOfficer(w, point.x, point.y);
        point.team = 'neutral'; point.capture = 0;
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(point.garrison, 3, '随机矿点：英雄 1 + 士兵 1 + 雇佣兵 1 = 3；officer 不计');
        assert(point.capture > 0, '随机矿点：混合在场 capture 增长，实际 ' + point.capture);
        // ── 遗迹：仅 officer ──
        w.allies.length = 0;
        ruins.explored = false; ruins.progress = 0; ruins.soldiers = 0;
        far = farSpot(w, ruins.x, ruins.y);
        resetHero(w, far.x, far.y);
        resetOfficer(w, ruins.x, ruins.y);
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(ruins.soldiers, 0, '随机仅 officer 在遗迹：soldiers=0');
        eq(Number(ruins.progress) || 0, 0, '随机仅 officer 在遗迹：进度不涨');
        eq(ruins.explored, false, '随机仅 officer 在遗迹：不触发探索');
        // ── 遗迹：英雄 + 普通兵 + 雇佣兵 ──
        const soldier2 = makeUnit({ id: 'probe-r-ruins-soldier', x: ruins.x, y: ruins.y });
        const merc2 = makeUnit({ id: 'probe-r-ruins-merc', merc: true, x: ruins.x, y: ruins.y });
        w.allies = [soldier2, merc2];
        resetHero(w, ruins.x, ruins.y);
        resetOfficer(w, ruins.x, ruins.y);
        ruins.explored = false; ruins.progress = 0;
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(ruins.soldiers, 3, '随机遗迹：英雄 1 + 士兵 1 + 雇佣兵 1 = 3；officer 不计');
        assert((Number(ruins.progress) || 0) > 0, '随机遗迹：混合在场进度增长，实际 ' + ruins.progress);
        // ── 中立市场：仅 officer → 0；混合 → 3 ──
        w.allies.length = 0;
        market.team = 'neutral'; market.capture = 0; market.garrison = 0;
        mercCamp.team = 'neutral'; mercCamp.capture = 0; mercCamp.garrison = 0;
        far = farSpot(w, market.x, market.y);
        resetHero(w, far.x, far.y);
        resetOfficer(w, market.x, market.y);
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(market.garrison, 0, '随机仅 officer 在市场：garrison=0');
        eq(market.capture, 0, '随机仅 officer 在市场：capture 不增长');
        eq(mercCamp.garrison, 0, '随机仅 officer：佣兵营 garrison=0');
        eq(mercCamp.capture, 0, '随机仅 officer：佣兵营 capture 不增长');
        const soldier3 = makeUnit({ id: 'probe-r-market-soldier', x: market.x, y: market.y });
        const merc3 = makeUnit({ id: 'probe-r-market-merc', merc: true, x: market.x, y: market.y });
        w.allies = [soldier3, merc3];
        resetHero(w, market.x, market.y);
        resetOfficer(w, market.x, market.y);
        market.team = 'neutral'; market.capture = 0;
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(market.garrison, 3, '随机市场：英雄 1 + 士兵 1 + 雇佣兵 1 = 3；officer 不计');
        assert(market.capture > 0, '随机市场：混合在场 capture 增长，实际 ' + market.capture);
        // ── 佣兵营：同一批人移过去 → 3 ──
        for (const u of [soldier3, merc3, o]) { u.x = mercCamp.x; u.y = mercCamp.y; }
        resetHero(w, mercCamp.x, mercCamp.y);
        mercCamp.team = 'neutral'; mercCamp.capture = 0;
        market.team = 'neutral'; market.capture = 0;
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(mercCamp.garrison, 3, '随机佣兵营：英雄 1 + 士兵 1 + 雇佣兵 1 = 3；officer 不计');
        assert(mercCamp.capture > 0, '随机佣兵营：混合在场 capture 增长，实际 ' + mercCamp.capture);
        eq(market.garrison, 0, '随机人马移走后市场 garrison=0');
        assert(w.allies.indexOf(o) === -1, '随机占点/设施处理后 officer 仍不在 allies');
    });
}

// =========================================================================
// E. 普通索敌：敌兵/中立怪可锁 officer；工人/倒地/飞行过滤
// =========================================================================
async function runTargetingTests() {
    section('E. 普通索敌：两模式普通敌兵+中立怪可锁 officer；工人/倒地 officer 不被选；飞行过滤保持');
    await test('战役：普通敌兵与中立怪都可锁定 officer（不在 allies）；officer 倒地/工人时不再被选', () => {
        const w = newCampaignWorld(makeP());
        const normal = w.enemies.find((e) => e.alive && !e.neutral && !e.flying && (e.attackRange || e.range || 40) <= 60 && e.waveId === 0);
        const neutral = w.enemies.find((e) => e.alive && e.neutral && !e.flying && (e.attackRange || e.range || 40) <= 60);
        const workers = w.allies.filter((u) => u.kind === 'worker');
        assert(normal, '战役真实世界应有近战普通敌兵');
        assert(neutral, '战役真实世界应有近战中立怪');
        assert(workers.length > 0, '战役真实世界应有工人');
        w.allies.length = 0;
        w.hero.down = true;
        if (w.waves) w.waves.nextAt = Infinity;
        if (w.neutralCamps) for (const camp of w.neutralCamps) { camp.respawnLeft = 0; camp.respawnAt = 99999; }
        const o = w.officer;
        const pair = findCampaignTargetPair(w);
        assert(pair, '找不到战役索敌测试的开放位置');
        const setEnemy = (enemy) => {
            w.enemies = [enemy];
            enemy.x = pair.enemy.x; enemy.y = pair.enemy.y; enemy.homeX = pair.enemy.x; enemy.homeY = pair.enemy.y;
            enemy.health = 5000; enemy.maxHealth = 5000; enemy.stunRemaining = 0; enemy.attackCooldown = 0; enemy.attack = null;
            o.x = pair.unit.x; o.y = pair.unit.y; o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0;
        };
        // 普通敌兵
        setEnemy(normal);
        updateCampaign(w, BATTLE_CONFIG, 0.05);
        eq(normal.targetKind, 'ally', '战役普通敌兵锁 officer（不在 allies，officer 以 kind=ally 被锁）');
        eq(normal.chasing, true, '战役普通敌兵进入追击');
        // officer 倒地（仍在 allies 之外，不是候选）
        o.down = true; o.retreat = 5; o.hp = 0;
        normal.x = pair.enemy.x; normal.y = pair.enemy.y; normal.attack = null; normal.attackCooldown = 0;
        updateCampaign(w, BATTLE_CONFIG, 0.05);
        eq(normal.targetKind, '', '战役普通敌兵不锁倒地 officer');
        eq(normal.chasing, false, '战役普通敌兵不再追击');
        // 工人不是候选
        const worker = workers[0];
        worker.x = pair.enemy.x + 10; worker.y = pair.enemy.y;
        const workerHp = worker.hp;
        w.allies = [worker];
        normal.x = pair.enemy.x; normal.y = pair.enemy.y; normal.attackCooldown = 0;
        updateCampaign(w, BATTLE_CONFIG, 0.05);
        assert(normal.targetKind !== 'ally', '战役普通敌兵不锁工人，实际 targetKind=' + normal.targetKind);
        eq(worker.hp, workerHp, '战役普通敌兵不伤害工人');
        // 中立怪
        w.allies.length = 0;
        o.down = false; o.retreat = 0; o.hp = o.maxHp;
        setEnemy(neutral);
        updateCampaign(w, BATTLE_CONFIG, 0.05);
        eq(neutral.targetKind, 'ally', '战役中立怪也可锁 officer（3A 行为统一：此前战役中立怪不锁 officer）');
        eq(neutral.chasing, true, '战役中立怪进入追击');
        // 中立怪：officer 倒地不锁
        o.down = true; o.retreat = 5; o.hp = 0;
        neutral.x = pair.enemy.x; neutral.y = pair.enemy.y; neutral.attack = null; neutral.attackCooldown = 0;
        updateCampaign(w, BATTLE_CONFIG, 0.05);
        eq(neutral.targetKind, '', '战役中立怪不锁倒地 officer');
        eq(neutral.chasing, false, '战役中立怪不再追击');
        // 中立怪：工人不锁
        const worker2 = workers[workers.length - 1];
        worker2.x = pair.enemy.x + 10; worker2.y = pair.enemy.y;
        const worker2Hp = worker2.hp;
        w.allies = [worker2];
        neutral.x = pair.enemy.x; neutral.y = pair.enemy.y; neutral.attackCooldown = 0;
        updateCampaign(w, BATTLE_CONFIG, 0.05);
        assert(neutral.targetKind !== 'ally', '战役中立怪不锁工人，实际 targetKind=' + neutral.targetKind);
        eq(worker2.hp, worker2Hp, '战役中立怪不伤害工人');
        assert(w.allies.indexOf(o) === -1, '索敌测试后 officer 仍不在 allies');
        // 静态：普通敌兵与中立怪两条分支都走共享 enemyTargetUnits（不再直接遍历 allies 或单独 officerTarget）。
        const campSrc = readSource('src/systems/campaign.js');
        const block = campSrc.slice(campSrc.indexOf('function enemyTarget(world, enemy, dt)'), campSrc.indexOf('function missionBlockingRock('));
        assert(block.length > 0, '应能定位 enemyTarget');
        assert((block.match(/enemyTargetUnits\(world\)/g) || []).length >= 2, '战役普通敌兵与中立怪分支都应调用 enemyTargetUnits');
        assert(!/officerTarget\(/.test(block), '战役 enemyTarget 不再单独调用 officerTarget');
    });
    await test('战役：飞行过滤保持——更近的飞行友军不被近战敌兵选中，仍锁 officer', () => {
        const w = newCampaignWorld(makeP());
        const enemy = w.enemies.find((e) => e.alive && !e.neutral && !e.flying && (e.attackRange || e.range || 40) <= 60 && e.waveId === 0);
        assert(enemy, '战役真实世界应有近战普通敌兵');
        w.allies.length = 0;
        w.hero.down = true;
        if (w.waves) w.waves.nextAt = Infinity;
        if (w.neutralCamps) for (const camp of w.neutralCamps) { camp.respawnLeft = 0; camp.respawnAt = 99999; }
        const o = w.officer;
        const pair = findCampaignTargetPair(w);
        assert(pair, '找不到战役飞行过滤测试的开放位置');
        enemy.x = pair.enemy.x; enemy.y = pair.enemy.y; enemy.homeX = pair.enemy.x; enemy.homeY = pair.enemy.y;
        enemy.health = 5000; enemy.maxHealth = 5000; enemy.stunRemaining = 0; enemy.attackCooldown = 0; enemy.attack = null;
        // officer 在 26~34 像素，飞行友军更近（10~20 像素）；都在近战敌兵攻击范围内。
        const officerSpot = findCampaignSpot(w, pair.enemy.x, pair.enemy.y, 26, 34);
        const flySpot = findCampaignSpot(w, pair.enemy.x, pair.enemy.y, 10, 20);
        assert(officerSpot && flySpot, '找不到飞行过滤测试的近身位置：officer=' + JSON.stringify(officerSpot) + ' fly=' + JSON.stringify(flySpot));
        o.x = officerSpot.x; o.y = officerSpot.y; o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0;
        const fly = makeFlying(flySpot.x, flySpot.y);
        w.allies = [fly];
        const officerBefore = o.hp;
        updateCampaign(w, BATTLE_CONFIG, 0.2);
        eq(enemy.targetKind, 'ally', '近战敌兵候选仍有 officer（飞行友军被过滤）');
        eq(fly.hp, 100, '更近的飞行友军不被近战敌兵选中/伤害');
        assert(o.hp < officerBefore, 'officer 被近战敌兵选中并受伤，实际 ' + officerBefore + ' → ' + o.hp);
        assert(w.allies.indexOf(o) === -1, '飞行过滤测试后 officer 仍不在 allies');
    });
    await test('随机：普通敌兵与中立怪都可锁定 officer（不在 allies）；倒地 officer/工人不被选；飞行过滤保持', () => {
        for (const kind of ['normal', 'neutral']) {
            const w = newRandomWorld(makeP());
            const candidates = w.enemies.filter((e) => e.alive && !e.flying && (e.range || 40) <= 60
                && (kind === 'neutral' ? e.neutral : (!e.neutral && e.role !== 'guard' && e.kind !== 'medic')));
            const enemy = candidates[0];
            const worker = w.allies.find((u) => u.kind === 'worker');
            assert(enemy, kind + '：应有近战候选敌兵');
            assert(worker, '随机真实世界应有工人');
            quietRandom(w);
            w.enemies = [enemy];
            w.allies.length = 0;
            w.hero.down = true;
            const o = w.officer;
            const spot = findOpenSpot(w, o.x, o.y);
            assert(spot, kind + '：找不到可站位置');
            o.x = spot.x; o.y = spot.y; o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0;
            const placeEnemy = () => {
                enemy.x = spot.x + 30; enemy.y = spot.y;
                enemy.health = 5000; enemy.maxHealth = 5000;
                enemy.attackPower = 45; enemy.cooldown = 0; enemy.attack = null; enemy.stunRemaining = 0;
                if (kind === 'normal') enemy.role = 'assault';
            };
            // 正常：敌兵锁 officer，officer 受伤（officer 不在 allies）。
            placeEnemy();
            updateRandomBattle(w, BATTLE_CONFIG, 0.3);
            assert(o.hp < o.maxHp, kind + '：随机敌兵可锁定 officer 并造成伤害（officer 不在 allies），hp=' + o.hp);
            eq(w.allies.indexOf(o), -1, kind + '：officer 仍不在 allies');
            // 倒地 officer 不被选。
            o.down = true; o.retreat = 5; o.hp = 0;
            placeEnemy();
            updateRandomBattle(w, BATTLE_CONFIG, 0.3);
            eq(o.hp, 0, kind + '：倒地 officer 不被选/不受伤');
            eq(o.down, true, kind + '：倒地 officer 未提前复活');
            assert(o.retreat > 0, kind + '：倒地 officer 仍在读秒');
            // 工人不被选。
            w.allies = [worker];
            worker.x = spot.x + 50; worker.y = spot.y;
            const workerHp = worker.hp;
            placeEnemy();
            updateRandomBattle(w, BATTLE_CONFIG, 0.3);
            eq(worker.hp, workerHp, kind + '：工人不被选（hp 不变）');
            // 飞行过滤：飞行友军更近，但近战敌兵打不到，仍锁 officer。
            o.down = false; o.alive = true; o.hp = o.maxHp; o.retreat = 0;
            const fly = makeFlying(spot.x + 15, spot.y);
            w.allies = [fly];
            placeEnemy();
            const before = o.hp;
            updateRandomBattle(w, BATTLE_CONFIG, 0.3);
            eq(fly.hp, 100, kind + '：更近的飞行友军不被近战敌兵选中/伤害');
            assert(o.hp < before, kind + '：跳过飞行友军后仍锁 officer（受伤），实际 ' + before + ' → ' + o.hp);
            assert(w.allies.indexOf(o) === -1, kind + '：飞行过滤后 officer 仍不在 allies');
        }
        // 静态：随机 nearestIntruder 统一走 enemyTargetUnits（含 officer；工人/倒地/飞行过滤由候选与模式过滤处理）。
        const randomSrc = readSource('src/systems/randomBattle.js');
        const block = randomSrc.slice(randomSrc.indexOf('function nearestIntruder('), randomSrc.indexOf('function pickEnemyTarget('));
        assert(block.length > 0, '应能定位 nearestIntruder');
        assert(/enemyTargetUnits\(world\)/.test(block), '随机 nearestIntruder 应调用共享 enemyTargetUnits');
        assert(!/kind\s*[!=]==\s*'officer'/.test(block), '随机 nearestIntruder 不再手写 officer 特判');
    });
}

// =========================================================================
// F. 随机 officer 独立更新
// =========================================================================
async function runRandomOfficerStepTests() {
    section('F. 随机 officer 独立更新：stepRandomOfficer 导出/调用；移动/普攻/拆建筑/自动技能/复活；aura；不在 allies');
    await test('stepRandomOfficer 导出；updateRandomBattle 在 updateBattleHeroes 之后、stepAllyUnits 之前调用；技能计时不双扣；无 allies.push(officer)', () => {
        assert(typeof randomBattle.stepRandomOfficer === 'function', 'randomBattle 应导出 stepRandomOfficer');
        assert(typeof officerControl.stepOfficerAssault === 'function' && typeof officerControl.tickOfficerCooldown === 'function', 'officerControl 应导出 stepOfficerAssault/tickOfficerCooldown');
        const rb = readSource('src/systems/randomBattle.js');
        const rbh = readSource('src/systems/randomBattleHeroes.js');
        assert(/export function stepRandomOfficer\(world, dt\)/.test(rb), 'stepRandomOfficer 应导出为 function (world, dt)');
        const updateBody = rb.slice(rb.indexOf('export function updateRandomBattle'));
        const heroAt = updateBody.indexOf('updateBattleHeroes(world, step)');
        const officerAt = updateBody.indexOf('stepRandomOfficer(world, step)');
        const allyAt = updateBody.indexOf('stepAllyUnits(world, step)');
        assert(heroAt > 0 && officerAt > heroAt && allyAt > officerAt, '调用顺序应为 updateBattleHeroes → stepRandomOfficer → stepAllyUnits');
        eq((updateBody.match(/stepRandomOfficer\(world, step\)/g) || []).length, 1, 'updateRandomBattle 每步只调用一次 stepRandomOfficer');
        // 共享控制：随机普攻冷却只由 stepRandomOfficer 扣；技能/坚壁阵计时只由 updateBattleHeroes 扣。
        assert(/tickOfficerCooldown\(officer, dt\)/.test(rb) && /stepOfficerAssault\(/.test(rb), 'stepRandomOfficer 用 tickOfficerCooldown + stepOfficerAssault');
        assert(!/tickOfficerSkillTimers\(/.test(rb), 'randomBattle.js 不扣技能/坚壁阵计时（避免与 updateBattleHeroes 双扣）');
        assert(/tickOfficerSkillTimers\(officer, dt\)/.test(rbh), 'randomBattleHeroes 负责技能/坚壁阵计时');
        assert(/castOfficerAutoSkill\(world, officer/.test(rbh), 'randomBattleHeroes 使用共享 castOfficerAutoSkill');
        assert(!/tryOfficerAutoSkill\(/.test(rbh), 'randomBattleHeroes 不直接调用 tryOfficerAutoSkill');
        // 旧的“officer 作为 ally 更新”清理：3C 起随机 stepAllyUnits 为薄包装转发共享循环；officer 跳过移到逐单位适配 stepRandomAllyUnit。
        const allyUnitAt = rb.indexOf('function stepRandomAllyUnit(');
        const allyUnitNext = rb.indexOf('\nfunction ', allyUnitAt + 1);
        const allyUnitBody = rb.slice(allyUnitAt, allyUnitNext > allyUnitAt ? allyUnitNext : undefined);
        assert(allyUnitAt > 0 && /if \(isOfficer\(unit\)\) return;/.test(allyUnitBody), 'stepRandomAllyUnit 应跳过旧夹具混入的 officer');
        const allyWrapAt = rb.indexOf('function stepAllyUnits(');
        const allyWrapNext = rb.indexOf('\nfunction ', allyWrapAt + 1);
        const allyWrapBody = rb.slice(allyWrapAt, allyWrapNext > allyWrapAt ? allyWrapNext : undefined);
        assert(/stepAllyUnitsShared\(/.test(allyWrapBody) && /stepRandomAllyUnit/.test(allyWrapBody) && !/isOfficer/.test(allyWrapBody), 'stepAllyUnits 应为转发共享循环的薄包装（officer skip 在 stepRandomAllyUnit）');
        assert(!/allies\.push\(officer\)/.test(rb) && !/allies\.push\(officer\)/.test(rbh), '随机侧不再 allies.push(officer)');
        assert(!/allies\.indexOf\(officer\)/.test(rb) && !/allies\.indexOf\(officer\)/.test(rbh), '随机侧不再检查 officer 是否在 allies');
    });
    await test('stepRandomOfficer（函数级）：officer 不在 allies 仍移动/普攻/冷却；auraMove/auraInterval/auraCrit 生效', () => {
        const w = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        const lane = findOpenLane(w, { x: w.hero.x, y: w.hero.y }, 300);
        assert(lane, '找不到随机开放通道（300px）');
        w.terrain.high = []; // 去掉高低差，让普攻/暴击伤害可精确断言。
        w.enemies.length = 0;
        const spot = lane.start;
        w.hero.x = spot.x; w.hero.y = spot.y; w.hero.down = false; w.hero.health = w.hero.maxHealth;
        o.x = spot.x; o.y = spot.y; o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0;
        // ── 普攻 + auraCrit + auraInterval ──
        o.cooldown = 0; o.auraCrit = 1; o.auraInterval = 0.5; o.auraMove = 1;
        let enemy = makeProbeEnemy(o.x + 60, o.y);
        w.enemies = [enemy];
        let result = randomBattle.stepRandomOfficer(w, 0.1);
        eq(result, 'attack', 'officer 在射程内出手（officer 不在 allies 仍被独立驱动）');
        close(5000 - enemy.health, 16 * 1.5, 1e-9, 'auraCrit=1：普攻 16×1.5=24');
        close(o.cooldown, 1.3 * 0.5, 1e-9, 'auraInterval=0.5：攻击冷却 1.3×0.5=0.65');
        eq(w.allies.indexOf(o), -1, '普攻过程中 officer 不在 allies');
        // ── 冷却中：每 tick 递减（旧实现只在射程内扣）；射程内返回 wait 不出手 ──
        o.cooldown = 1.0; o.auraCrit = 0; o.auraInterval = 1;
        enemy = makeProbeEnemy(o.x + 60, o.y);
        w.enemies = [enemy];
        result = randomBattle.stepRandomOfficer(w, 0.2);
        eq(result, 'wait', '冷却中返回 wait');
        close(o.cooldown, 0.8, 1e-9, 'cooldown 每 tick 递减 0.2 → 0.8');
        eq(enemy.health, 5000, '冷却中不出手');
        // ── 移动 + auraMove ──
        enemy = makeProbeEnemy(lane.end.x, lane.end.y);
        w.enemies = [enemy];
        w.hero.x = lane.start.x; w.hero.y = lane.start.y; w.hero.down = false; w.hero.health = w.hero.maxHealth;
        o.x = lane.start.x; o.y = lane.start.y; o.cooldown = 0.5; o.navigationRoute = null; o.auraMove = 1;
        result = randomBattle.stepRandomOfficer(w, 0.1);
        eq(result, 'march', '目标 300px 外：officer 接近');
        close(o.cooldown, 0.4, 1e-9, '目标在射程外也每 tick 递减普攻冷却（0.5→0.4，旧实现只在射程内扣）');
        const moved1 = Math.hypot(o.x - lane.start.x, o.y - lane.start.y);
        assert(moved1 > 3, 'auraMove=1：officer 有移动，实际 ' + moved1);
        o.x = lane.start.x; o.y = lane.start.y; o.cooldown = 0; o.navigationRoute = null; o.auraMove = 2;
        enemy.x = lane.end.x; enemy.y = lane.end.y; enemy.health = 5000; enemy.alive = true;
        result = randomBattle.stepRandomOfficer(w, 0.1);
        eq(result, 'march', '再次接近');
        const moved2 = Math.hypot(o.x - lane.start.x, o.y - lane.start.y);
        assert(moved2 > moved1 * 1.5, 'auraMove=2 时移动显著更快：' + moved1 + ' → ' + moved2);
        // ── 无目标：回岗位并返回 hold；无 officer 返回空串 ──
        w.enemies.length = 0;
        o.x = lane.start.x; o.y = lane.start.y;
        result = randomBattle.stepRandomOfficer(w, 0.1);
        eq(result, 'hold', '无目标回岗位返回 hold');
        eq(randomBattle.stepRandomOfficer({}, 0.1), '', '无 officer 时返回空串');
    });
    await test('随机真实 update：officer 不在 allies 仍拆敌方建筑（无友军/敌兵，仅 officer 能造成结构伤害）', () => {
        const w = quietRandom(newRandomWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        w.hero.down = true;
        const target = w.structures.find((s) => s.team === 'enemy' && s.alive && s.kind === 'outpost')
            || w.structures.find((s) => s.team === 'enemy' && s.alive && s.kind !== 'barricade');
        assert(target, '随机真实地图应有敌方建筑');
        // 让 hero/officer 贴近目标建筑（hero 作跟随锚点；updateRandomBattle 不结算英雄攻击）。
        w.hero.x = target.x - 140; w.hero.y = target.y;
        o.x = target.x - 110; o.y = target.y;
        o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0; o.cooldown = 0; o.navigationRoute = null;
        const totalBefore = w.structures.filter((s) => s.team === 'enemy' && s.alive).reduce((sum, s) => sum + s.hp, 0);
        updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        const totalAfter = w.structures.filter((s) => s.team === 'enemy' && s.alive).reduce((sum, s) => sum + s.hp, 0);
        assert(totalAfter < totalBefore, 'officer 不在 allies 仍普攻敌方建筑：敌方建筑总耐久应下降，' + totalBefore + ' → ' + totalAfter);
        eq(w.allies.indexOf(o), -1, '拆建筑后 officer 仍不在 allies');
        assert(o.alive || o.down, 'officer 仍存活或倒地读秒');
    });
    await test('随机真实 update：officer 自动技能仍由 updateBattleHeroes 负责（rapid-volley 60 伤害、冷却 14），officer 不在 allies', () => {
        const raw = newRandomWorld(makeP());
        const enemy = raw.enemies.find((e) => e.alive && !e.neutral && !e.flying && e.kind !== 'medic');
        assert(enemy, '随机真实世界应有可用敌兵');
        const w = quietRandom(raw, { clearAllies: true });
        w.terrain.high = [];
        const o = w.officer;
        const spot = findOpenSpot(w, o.x, o.y);
        assert(spot, '找不到 officer 可站位置');
        o.x = spot.x; o.y = spot.y; o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0;
        o.skillCooldown = 0; o.cooldown = 0;
        w.hero.x = spot.x; w.hero.y = spot.y; w.hero.down = false; w.hero.health = w.hero.maxHealth;
        w.enemies = [enemy];
        enemy.x = spot.x + 200; enemy.y = spot.y; enemy.health = 5000; enemy.maxHealth = 5000;
        enemy.role = 'guard'; enemy.stunRemaining = 0; enemy.cooldown = 0; enemy.attack = null;
        const before = enemy.health;
        // 只跑一个 0.05s 子步：updateBattleHeroes 先扣计时再施放，冷却写入 14 后本子步不再递减。
        updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        close(before - enemy.health, 16 * 0.75 * 5, 1e-9, 'ranger rapid-volley 自动技能造成 60 伤害（officer 不在 allies）');
        eq(o.skillCooldown, 14, 'rapid-volley 冷却 14');
        eq(w.allies.indexOf(o), -1, '自动技能后 officer 仍不在 allies');
    });
    await test('随机 officer 控制边界：军令换路线不重置 officer 路线；技能计时只在 updateBattleHeroes 扣，stepRandomOfficer 只扣普攻冷却', () => {
        const w = quietRandom(newRandomWorld(makeP()));
        const o = w.officer;
        const mobile = w.allies.find((u) => u.alive && u.team === 'player' && u.role === 'mobile');
        assert(o && mobile, '前置：随机世界应有 officer 与机动友军');
        // §4.10：resetMobileRoutes 仍只扫 world.allies，officer 不在 allies → 路线不被军令重置。
        o.navigationRoute = 'officer-route-sentinel';
        mobile.navigationRoute = 'ally-route-sentinel';
        const msg = randomOrders.setRandomCommand(w, 'follow', '');
        eq(msg, '', '随机军令 follow 成功');
        eq(o.navigationRoute, 'officer-route-sentinel', '军令换路线不重置 officer（不在 allies）');
        eq(mobile.navigationRoute, null, '普通机动友军路线仍按旧行为重置');
        // §4.11：stepRandomOfficer 只扣普攻 cooldown；updateBattleHeroes 才算技能/坚壁阵计时。
        o.cooldown = 0.5; o.skillCooldown = 0.5; o.stanceRemaining = 0.5;
        w.enemies.length = 0;
        randomBattle.stepRandomOfficer(w, 0.2);
        close(o.cooldown, 0.3, 1e-9, 'stepRandomOfficer 扣普攻冷却 0.5→0.3');
        eq(o.skillCooldown, 0.5, 'stepRandomOfficer 不扣 skillCooldown');
        eq(o.stanceRemaining, 0.5, 'stepRandomOfficer 不扣 stanceRemaining');
        randomHeroes.updateBattleHeroes(w, 0.1);
        close(o.skillCooldown, 0.4, 1e-9, 'updateBattleHeroes 扣 skillCooldown 0.5→0.4');
        close(o.stanceRemaining, 0.4, 1e-9, 'updateBattleHeroes 扣 stanceRemaining 0.5→0.4');
        close(o.cooldown, 0.3, 1e-9, 'updateBattleHeroes 不扣普攻冷却（避免双扣）');
        assert(w.allies.indexOf(o) === -1, 'officer 仍不在 allies');
    });
    await test('随机真实 update：officer 被击杀 → officerDown 10s 复活（复活不 push allies、不计 unitsLost）', () => {
        const raw = newRandomWorld(makeP());
        const enemy = raw.enemies.find((e) => e.alive && !e.flying && e.kind !== 'medic' && (e.range || 40) <= 60);
        assert(enemy, '随机真实世界应有近战敌兵');
        const w = quietRandom(raw, { clearAllies: true });
        const o = w.officer;
        const spot = findOpenSpot(w, o.x, o.y);
        assert(spot, '找不到 officer 可站位置');
        o.x = spot.x; o.y = spot.y; o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0; o.cooldown = 0;
        w.hero.down = true;
        w.enemies = [enemy];
        enemy.x = spot.x + 30; enemy.y = spot.y;
        enemy.role = 'assault'; enemy.health = 5000; enemy.maxHealth = 5000;
        enemy.attackPower = 500; enemy.cooldown = 0; enemy.attack = null; enemy.stunRemaining = 0;
        const lostBefore = w.stats.unitsLost || 0;
        updateRandomBattle(w, BATTLE_CONFIG, 1 / 60);
        eq(o.down, true, 'officer 被击杀：down=true');
        eq(o.alive, false, 'officer 被击杀：alive=false');
        close(o.retreat, 10, 1e-9, 'officerDown 设 10 秒读秒');
        assert(w.allies.indexOf(o) === -1, '被击杀时 officer 不在 allies');
        eq(w.stats.unitsLost || 0, lostBefore, 'officer 倒地不计入 unitsLost');
        assert(/10 秒/.test(w.feedback || ''), 'feedback 提示 10 秒，实际：' + w.feedback);
        // 移除敌兵，跑过 10 秒：officer 在王城复活且仍不 push allies。
        w.enemies.length = 0;
        for (let i = 0; i < 21; i++) updateRandomBattle(w, BATTLE_CONFIG, 0.5);
        eq(o.down, false, '10 秒后 down=false');
        eq(o.alive, true, '10 秒后 alive=true');
        eq(o.hp, o.maxHp, '复活回满血');
        eq(o.retreat, 0, 'retreat 归 0');
        assert(w.allies.indexOf(o) === -1, '复活后 officer 仍不在 allies');
        assert(!w.allies.some((unit) => unit.kind === 'officer' || unit === o), 'allies 无 officer');
    });
}

// =========================================================================
// G. 小问题与静态
// =========================================================================
async function runSmallFixAndStaticTests() {
    section('G. 小问题与静态：heroSummary.gear.officer=null、world.gear.officer 空槽、无 allies.push(officer)、共享 helper 调用矩阵');
    await test('无 officer：heroSummary.officer=null 且 heroSummary.gear.officer=null；world.gear.officer 仍空槽；randomInfo.hero 同步', () => {
        const world = newRandomWorld(makeP({ cleared: [], hero: 'guard', standby: '' }));
        eq(world.officer, null, '前置无 officer');
        const summary = randomHeroes.heroSummary(world);
        eq(summary.officer, null, 'heroSummary.officer=null');
        eq(summary.gear.officer, null, 'heroSummary.gear.officer=null（设计 20 §4.9）');
        eq(summary.gear.officerCount, 0, 'officerCount=0');
        deepEq(summary.gear.hero, { weapon: '未装备', armor: '未装备', trinket: '未装备' }, 'summary.gear.hero 仍为 3 槽名对象');
        deepEq(world.gear.officer, { weapon: '', armor: '', trinket: '' }, 'world.gear.officer 内部仍保留空槽对象');
        eq(world.gear.officerAttack, 1, 'officerAttack=1'); eq(world.gear.officerHealth, 1, 'officerHealth=1');
        assert(world.randomInfo && world.randomInfo.hero, 'randomInfo.hero 存在');
        eq(world.randomInfo.hero.officer, null, 'randomInfo.hero.officer=null');
        eq(world.randomInfo.hero.gear.officer, null, 'randomInfo.hero.gear.officer=null（UI 以 officer===null 判空）');
        // 有 officer 时 gear.officer 仍是 3 槽名对象，world.gear.officer 槽为空。
        const world2 = newRandomWorld(makeP());
        const summary2 = randomHeroes.heroSummary(world2);
        assert(summary2.officer, '有 officer');
        deepEq(summary2.gear.officer, { weapon: '未装备', armor: '未装备', trinket: '未装备' }, '有 officer 时 gear.officer 为 3 槽名对象');
        deepEq(world2.gear.officer, { weapon: '', armor: '', trinket: '' }, '有 officer 时 world.gear.officer 仍空槽');
        eq(world2.randomInfo.hero.gear.officer.weapon, '未装备', 'randomInfo.hero.gear.officer 同步');
    });
    await test('战役人群碰撞：campaignCrowd 显式纳入 officer（不在 allies 也会被友军阻挡/推开；§4.6）', () => {
        const w = quietCampaign(newCampaignWorld(makeP()), { clearAllies: true });
        const o = w.officer;
        const spot = findOpenSpot(w, o.x, o.y);
        assert(spot, '找不到战役碰撞测试的开放位置');
        o.x = spot.x; o.y = spot.y; o.alive = true; o.down = false; o.navigationRoute = null;
        w.hero.down = true; // 排除 heroBody 干扰，只验证 officer + 友军
        const ally = makeUnit({ id: 'probe-crowd-ally', x: spot.x, y: spot.y, hp: 100, maxHp: 100 });
        w.allies = [ally];
        prepareCampaignCrowd(w);
        const before = Math.hypot(o.x - ally.x, o.y - ally.y);
        resolveCampaignCrowd(w, campaignCanWalk);
        const after = Math.hypot(o.x - ally.x, o.y - ally.y);
        assert(after > before + 5, 'officer 与友军重叠应被碰撞分离（officer 纳入碰撞体）：' + before + ' → ' + after);
        assert(w.crowd && w.crowd.bodies >= 2, '碰撞体应包含 officer + 友军（bodies≥2），实际 ' + (w.crowd && w.crowd.bodies));
        assert(w.allies.indexOf(o) === -1, '碰撞处理后 officer 仍不在 allies');
    });
    await test('UI 小地图（lead 裁决）：随机 paintRandomMinimap 显式读 world.roster.officer 画 officer 圆点；战役不新增', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        const start = ui.indexOf('paintRandomMinimap(world) {');
        const end = ui.indexOf('renderEconomy(world) {', start);
        assert(start > 0 && end > start, '应能定位 paintRandomMinimap');
        const block = ui.slice(start, end);
        assert(/const officer = world\.roster && world\.roster\.officer;/.test(block), '随机小地图显式读取 world.roster.officer');
        assert(/if \(officer && officer\.alive\) dot\(officer\.x, officer\.y/.test(block), '随机小地图对存活 officer 显式画圆点（不依赖 allies 循环）');
    });
    await test('battleRules / officerControl 导出与依赖边界：battleRules 只依赖 officerUnit；officer 控制 5 个导出齐全', () => {
        for (const name of ['isOfficer', 'isSquadCombatant', 'isFieldCombatant', 'heroAvailable', 'officerReady', 'friendlyUnits', 'enemyTargetUnits', 'healableUnits', 'kingOrderUnits', 'capturePresence']) {
            assert(typeof battleRules[name] === 'function', 'battleRules 导出 ' + name);
        }
        for (const name of ['tickOfficerTimers', 'tickOfficerCooldown', 'tickOfficerSkillTimers', 'castOfficerAutoSkill', 'stepOfficerAssault']) {
            assert(typeof officerControl[name] === 'function', 'officerControl 导出 ' + name);
        }
        const rulesSrc = readSource('src/systems/battleRules.js');
        assert(/from '\.\/officerUnit\.js'/.test(rulesSrc), 'battleRules 依赖 officerUnit');
        assert(!/from '\.\.\/systems\/(campaign|randomBattle)/.test(rulesSrc) && !/from '\.\/(campaign|randomBattle|campaignRoster|randomBattleHeroes)/.test(rulesSrc), 'battleRules 不依赖 campaign/random（避免循环依赖）');
        const controlSrc = readSource('src/systems/officerControl.js');
        assert(/from '\.\/heroAutoSkills\.js'/.test(controlSrc) && /tryOfficerAutoSkill\(/.test(controlSrc), 'officerControl 桥接共享 tryOfficerAutoSkill');
        assert(/tickOfficerTimers[\s\S]{0,500}?tickOfficerCooldown\(officer, dt\)[\s\S]{0,500}?tickOfficerSkillTimers\(officer, dt\)/.test(controlSrc), 'tickOfficerTimers = 普攻冷却 + 技能计时');
    });
    await test('静态：两模式无 allies.push(officer)、无循环内 kind officer 特判；目标/治疗/占点/编制/光环/迷雾/碰撞/科技都接共享 helper', () => {
        const src = {
            campaign: readSource('src/systems/campaign.js'),
            roster: readSource('src/systems/campaignRoster.js'),
            heroCombat: readSource('src/systems/heroCombat.js'),
            heroAuto: readSource('src/systems/heroAutoSkills.js'),
            crowd: readSource('src/world/campaignCrowd.js'),
            random: readSource('src/systems/randomBattle.js'),
            randomHeroes: readSource('src/systems/randomBattleHeroes.js'),
            randomOrders: readSource('src/systems/randomBattleOrders.js'),
            randomDevelop: readSource('src/systems/randomBattleDevelop.js'),
        };
        // 1) 不再 anywhere push officer 进 allies；不再用 kind==='officer'/kind!=='officer' 做循环特判（允许 isOfficer）。
        for (const [name, source] of Object.entries(src)) {
            assert(!/allies\.push\(officer\)/.test(source), name + ' 不应 allies.push(officer)');
            assert(!/allies\.unshift\(officer\)/.test(source), name + ' 不应 allies.unshift(officer)');
            assert(!/\bkind\s*[!=]==\s*['"]officer['"]/.test(source), name + ' 不应再写 kind ===/!== \'officer\' 特判（统一用 isOfficer/共享 helper）');
            assert(!/allies\.indexOf\(officer\)/.test(source), name + ' 不应再检查 officer 是否在 allies');
        }
        // 2) 战役侧共享 helper 接入。
        const sharedC = {
            healing: readSource('src/systems/healing.js'),
            captureCore: readSource('src/systems/captureCore.js'),
            ruinsCore: readSource('src/systems/ruinsCore.js'),
        };
        assert(/from '\.\/battleRules\.js'/.test(src.campaign), 'campaign import battleRules');
        for (const token of ['enemyTargetUnits(', 'capturePresence(', 'kingOrderUnits(', 'friendlyUnits(', 'healNearby(', 'stepPointCapture(', 'stepRuinsProgress(', 'runBattleLoop(', 'stepAllyUnits(world, step,', 'stepEnemyUnits(world, step,']) {
            assert(src.campaign.includes(token), 'campaign.js 应调用 ' + token);
        }
        // 3C：campaign 不再直接调用 healableUnits（改 healing.healNearby）；capturePresence 仅 updateMineInfo 读数保留。
        assert(!/healableUnits\(/.test(src.campaign), 'campaign.js 不再直接调用 healableUnits（改 healing.healNearby）');
        assert(!/heroNearPoint/.test(src.campaign), 'campaign.js 旧 heroNearPoint 已删除');
        // 状态候选/DoT 推进实现已抽离至 combatStatusCore.js。
        const statusCore = readSource('src/systems/combatStatusCore.js');
        assert(/function zoneTargets\(world\)[\s\S]{0,300}?friendlyUnits\(world, \{ workers: false, mercs: true, hero: true, officer: true \}\)/.test(statusCore), 'campaign zoneTargets 走 friendlyUnits（含 officer、排除 worker）');
        assert(/for \(const unit of friendlyUnits\(world, \{ workers: false \}\)\)/.test(statusCore), 'campaign tickCombatStatusEffects 走 friendlyUnits(workers:false)');
        // 编制：countRoles 的 total 用共享 isSquadCombatant（worker/merc 的 role 计数保持旧口径，不在 total 中）。
        assert(/import \{[^}]*isSquadCombatant[^}]*\} from '\.\/battleRules\.js'/.test(src.campaign), 'campaign.js 应从 battleRules import isSquadCombatant');
        // 3B：campaign 的本地 resourceShortage/pay 等已搬 economyCore；用“下一个顶层 function”作 countRoles 块边界，避免依赖已删除的函数名。
        const countStart = src.campaign.indexOf('function countRoles(world)');
        const nextFn = src.campaign.indexOf('\nfunction ', countStart + 1);
        const countBlock = src.campaign.slice(countStart, nextFn > countStart ? nextFn : undefined);
        assert(countStart > 0 && countBlock.length > 0, '应能定位 campaign countRoles 函数块');
        assert(/isSquadCombatant\(ally\)/.test(countBlock) && /result\.total\+\+/.test(countBlock), 'campaign countRoles 的编制 total 应使用共享 isSquadCombatant');
        assert(!/kind !== 'worker'/.test(countBlock), 'campaign countRoles 不再手写 kind !== worker 判定编制');
        assert(/from '\.\/officerControl\.js'/.test(src.roster), 'campaignRoster import officerControl');
        for (const token of ['tickOfficerTimers(', 'castOfficerAutoSkill(', 'stepOfficerAssault(']) {
            assert(src.roster.includes(token), 'campaignRoster.js 应调用 ' + token);
        }
        assert(!/tickOfficerCooldown\(/.test(src.roster) && !/tickOfficerSkillTimers\(/.test(src.roster), 'campaignRoster 不使用随机专用单计时器（避免重复/漏扣）');
        assert(/from '\.\/battleRules\.js'/.test(src.heroCombat) && /for \(const unit of friendlyUnits\(world, \{ hero: false \}\)\) treat\(unit\)/.test(src.heroCombat), 'heroCombat.castRejuvenation 非英雄目标走 friendlyUnits({hero:false})');
        assert(!/officerOf/.test(src.heroCombat), 'heroCombat 不再保留 officer 特殊分支/import');
        assert(/from '\.\/battleRules\.js'/.test(src.heroAuto) && /for \(const unit of healableUnits\(world\)\)/.test(src.heroAuto), 'heroAutoSkills.rejuvenation 走 healableUnits');
        assert(/import \{ officerOf \} from '\.\.\/systems\/officerUnit\.js'/.test(src.crowd) && /cache\.order\.has\(officer\)/.test(src.crowd), 'campaignCrowd 显式纳入 officer 并按对象去重');
        // 3) 随机侧共享 helper 接入。
        assert(/from '\.\/battleRules\.js'/.test(src.random) && /from '\.\/officerControl\.js'/.test(src.random), 'randomBattle import battleRules/officerControl');
        for (const token of ['enemyTargetUnits(', 'stepOfficerAssault(', 'friendlyUnits(', 'isFieldCombatant(', 'isSquadCombatant(', 'tickOfficerCooldown(', 'healNearby(', 'stepPointCapture(', 'stepRuinsProgress(', 'runBattleLoop(']) {
            assert(src.random.includes(token), 'randomBattle.js 应调用 ' + token);
        }
        // 3C：随机治疗候选/占点在场移入共享 healing/captureCore/ruinsCore，不再在 randomBattle.js 直接调用。
        assert(!/healableUnits\(/.test(src.random) && !/capturePresence\(/.test(src.random), 'randomBattle.js 不再直接调用 healableUnits/capturePresence（改共享 healing/captureCore/ruinsCore）');
        assert(/healableUnits\(world\)/.test(sharedC.healing), 'healing.js 使用共享 healableUnits 选治疗候选');
        assert(/capturePresence\(world, point\.x, point\.y, radius\)/.test(sharedC.captureCore), 'captureCore.js 使用共享 capturePresence');
        assert(/capturePresence\(world, ruins\.x, ruins\.y, radius\)/.test(sharedC.ruinsCore), 'ruinsCore.js 使用共享 capturePresence');
        assert(!/tickOfficerSkillTimers\(/.test(src.random) && !/tickOfficerTimers\(/.test(src.random), 'randomBattle.js 只扣普攻冷却（技能计时在 updateBattleHeroes）');
        assert(/export function stepRandomOfficer\(world, dt\)/.test(src.random), 'randomBattle 导出 stepRandomOfficer');
        assert(/stepRandomOfficer\(world, step\)/.test(src.random), 'updateRandomBattle 调用 stepRandomOfficer');
        assert(/friendlyUnits\(world, \{ hero: false \}\)/.test(src.random), '随机迷雾/结算使用 friendlyUnits({hero:false}) 显式含 officer');
        assert(/friendlyUnits\(world\)/.test(src.random), '随机工事火力使用 friendlyUnits(world) 显式含 officer');
        assert(/from '\.\/officerControl\.js'/.test(src.randomHeroes) && /tickOfficerSkillTimers\(officer, dt\)/.test(src.randomHeroes) && /castOfficerAutoSkill\(world, officer/.test(src.randomHeroes), 'randomBattleHeroes 负责技能计时与共享自动技能');
        assert(!/tryOfficerAutoSkill\(/.test(src.randomHeroes), 'randomBattleHeroes 不直接调用 tryOfficerAutoSkill');
        assert(/from '\.\/battleRules\.js'/.test(src.randomOrders) && /kingOrderUnits\(world\)/.test(src.randomOrders), 'randomBattleOrders 国王令走 kingOrderUnits');
        assert(/isSquadCombatant\(unit\)/.test(src.randomOrders) && /isOfficer\(unit\)/.test(src.randomOrders), 'randomBattleOrders 编制/带队官分支走 isSquadCombatant/isOfficer');
        assert(/friendlyUnits\(world, \{ hero: false, workers: false \}\)/.test(src.randomDevelop), 'randomBattleDevelop 科技增益走 friendlyUnits({hero:false,workers:false})');
        // 4) 随机不再把 officer 当 ally 更新：3C 起 stepAllyUnits 薄包装转发共享循环；officer skip 在 stepRandomAllyUnit。
        const allyStep = src.random.slice(src.random.indexOf('function stepAllyUnits('), src.random.indexOf('function enemyHome('));
        assert(/stepAllyUnitsShared\(/.test(allyStep) && /stepRandomAllyUnit/.test(allyStep), 'stepAllyUnits 薄包装转发共享阶段循环（stepUnit: stepRandomAllyUnit）');
        assert(!/for \(/.test(allyStep) && !/isOfficer/.test(allyStep), 'stepAllyUnits 不再有独立循环体/officer 分支');
        const allyUnitAt = src.random.indexOf('function stepRandomAllyUnit(');
        const allyUnitNext = src.random.indexOf('\nfunction ', allyUnitAt + 1);
        const allyUnit = src.random.slice(allyUnitAt, allyUnitNext > allyUnitAt ? allyUnitNext : undefined);
        assert(/if \(isOfficer\(unit\)\) return;/.test(allyUnit), 'stepRandomAllyUnit 跳过 officer（不再作为 ally 更新）');
    });
}

// =========================================================================
// H. 双模式真实对局冒烟
// =========================================================================
async function runSmokeTests() {
    section('H. 双模式真实对局冒烟：真实地图/随机世界跑若干秒（含接战）；无异常/无 NaN/officer 不混入 allies；空态不崩溃');
    await test('战役真实对局冒烟（真实 borderlands 地图/敌人，约 5 秒）：含接战；officer 存活或倒地读秒；无 NaN；不在 allies', () => {
        const w = newCampaignWorld(makeP());
        const o = w.officer;
        assert(o && w.allies.indexOf(o) === -1, '前置：战役 officer 不在 allies');
        // 把一个真实近战中立怪挪到 officer 附近（保留真实数值），确保敌我接战。
        const enemy = w.enemies.find((e) => e.alive && e.neutral && !e.flying && (e.attackRange || e.range || 40) <= 60);
        assert(enemy, '应有近战中立怪用于接战');
        const pair = findCampaignTargetPair(w);
        assert(pair, '找不到战役冒烟接战位置');
        enemy.x = pair.enemy.x; enemy.y = pair.enemy.y; enemy.homeX = pair.enemy.x; enemy.homeY = pair.enemy.y;
        resetOfficer(w, pair.unit.x, pair.unit.y);
        const frames = 150, dt = 1 / 30;
        let combat = false;
        for (let i = 0; i < frames; i++) {
            updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {} }, w.combatConfig || BATTLE_CONFIG, dt);
            updateCampaign(w, BATTLE_CONFIG, dt);
            assert(w.officer === w.roster.officer, '帧 ' + i + '：officer 别名必须同对象');
            assert(w.allies.indexOf(o) === -1, '帧 ' + i + '：officer 不得混入 allies');
            assert(!w.allies.some((unit) => unit.kind === 'officer' || unit === o), '帧 ' + i + '：allies 无 officer');
            assert(Number.isFinite(o.hp) && Number.isFinite(w.hero.health), '帧 ' + i + '：officer/英雄生命必须有限');
            if (enemy.health < enemy.maxHealth || !enemy.alive || o.hp < o.maxHp || w.hero.health < w.hero.maxHealth || (w.combat && w.combat.kills > 0)) combat = true;
            if (w.outcome) break;
        }
        assert(combat, '约 5 秒内应发生敌我接战（enemy/officer/hero 受伤或击杀）');
        assert(o.alive || (o.down && o.retreat > 0), 'officer 应存活或倒地读秒，实际 alive=' + o.alive + ' down=' + o.down + ' retreat=' + o.retreat);
        assert(o.hp >= 0 && o.hp <= o.maxHp + 1e-6, 'officer hp 必须在 [0,maxHp]');
        assertFiniteWorld(w, '战役冒烟');
    });
    await test('战役无 officer 空态冒烟（无待命，约 3 秒）：不崩溃；两别名 null；allies 无 officer；无 NaN', () => {
        const w = newCampaignWorld(makeP({ cleared: [], hero: 'guard', standby: '' }));
        eq(w.officer, null, 'world.officer=null'); eq(w.roster.officer, null, 'roster.officer=null');
        const frames = 90, dt = 1 / 30;
        for (let i = 0; i < frames; i++) {
            updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {} }, w.combatConfig || BATTLE_CONFIG, dt);
            updateCampaign(w, BATTLE_CONFIG, dt);
            assert(w.officer === null && w.roster.officer === null, '帧 ' + i + '：无 officer 空态保持 null');
            assert(!w.allies.some((unit) => unit.kind === 'officer'), '帧 ' + i + '：allies 无 officer');
            if (w.outcome) break;
        }
        assertFiniteWorld(w, '战役无 officer 冒烟');
    });
    await test('随机真实对局冒烟（真实随机世界/敌人，约 4 秒）：含接战；officer 存活或倒地读秒；诊断不含 officer；无 NaN', () => {
        const w = newRandomWorld(makeP());
        const o = w.officer;
        assert(o && w.allies.indexOf(o) === -1, '前置：随机 officer 不在 allies');
        // 把一个真实近战突击敌兵放到 officer 附近（保留真实数值），确保接战。
        const enemy = w.enemies.find((e) => e.alive && !e.neutral && !e.flying && e.kind !== 'medic' && (e.range || 40) <= 60);
        assert(enemy, '应有近战突击敌兵用于接战');
        const spot = findOpenSpot(w, o.x, o.y);
        assert(spot, '找不到随机冒烟接战位置');
        o.x = spot.x; o.y = spot.y; o.alive = true; o.down = false; o.hp = o.maxHp; o.retreat = 0;
        enemy.x = spot.x + 40; enemy.y = spot.y; enemy.role = 'assault';
        const playerFaction = w.factions.find((faction) => faction.team === 'player');
        const frames = 120, dt = 1 / 30;
        let combat = false;
        for (let i = 0; i < frames; i++) {
            updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {} }, w.combatConfig || BATTLE_CONFIG, dt);
            updateRandomBattle(w, BATTLE_CONFIG, dt);
            assert(w.officer === w.roster.officer, '帧 ' + i + '：officer 别名必须同对象');
            assert(w.allies.indexOf(o) === -1, '帧 ' + i + '：officer 不得混入 allies');
            assert(!w.allies.some((unit) => unit.kind === 'officer' || unit === o), '帧 ' + i + '：allies 无 officer');
            assert(Number.isFinite(o.hp) && Number.isFinite(w.hero.health), '帧 ' + i + '：officer/英雄生命必须有限');
            if (enemy.health < enemy.maxHealth || !enemy.alive || o.hp < o.maxHp || w.hero.health < w.hero.maxHealth || (w.stats && w.stats.kills > 0)) combat = true;
            if (w.outcome) break;
        }
        assert(combat, '约 4 秒内应发生接战（enemy/officer/hero 受伤或击杀）');
        assert(o.alive || (o.down && o.retreat >= 0), 'officer 应存活或倒地读秒，实际 alive=' + o.alive + ' down=' + o.down + ' retreat=' + o.retreat);
        // 冒烟后诊断仍不含 officer：player factions.units == 玩家存活友军（officer 不在 allies）；playerUnits 用 isFieldCombatant。
        const info = w.randomInfo;
        assert(info && Array.isArray(info.factions), 'randomInfo.factions 存在');
        const infoPlayer = info.factions.find((entry) => entry.id === playerFaction.id);
        assert(infoPlayer, 'randomInfo.factions 含玩家阵营');
        eq(infoPlayer.units, w.allies.filter((unit) => unit.alive && unit.faction === playerFaction.id).length, '冒烟后玩家 factions.units 仍只数 allies（不含 officer）');
        eq(info.playerUnits, w.allies.filter((unit) => battleRules.isFieldCombatant(unit) && unit.team === 'player').length, '冒烟后 playerUnits 用 isFieldCombatant');
        assert(!Object.prototype.hasOwnProperty.call(info.playerKinds, 'officer'), '冒烟后 playerKinds 无 officer');
        assert(info.hero && info.hero.officer && info.hero.officer.heroId === o.heroId, '冒烟后 randomInfo.hero.officer 与权威一致');
        assertFiniteWorld(w, '随机冒烟');
    });
    await test('随机无 officer 空态冒烟（无待命，约 3 秒）：不崩溃；两别名 null；allies 无 officer；heroSummary 空态；无 NaN', () => {
        const w = newRandomWorld(makeP({ cleared: [], hero: 'guard', standby: '' }));
        eq(w.officer, null, 'world.officer=null'); eq(w.roster.officer, null, 'roster.officer=null');
        const frames = 90, dt = 1 / 30;
        for (let i = 0; i < frames; i++) {
            updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {} }, w.combatConfig || BATTLE_CONFIG, dt);
            updateRandomBattle(w, BATTLE_CONFIG, dt);
            assert(w.officer === null && w.roster.officer === null, '帧 ' + i + '：无 officer 空态保持 null');
            assert(!w.allies.some((unit) => unit.kind === 'officer'), '帧 ' + i + '：allies 无 officer');
            if (w.outcome) break;
        }
        eq(w.randomInfo.hero.officer, null, '空态 randomInfo.hero.officer=null');
        eq(w.randomInfo.hero.gear.officer, null, '空态 randomInfo.hero.gear.officer=null');
        assertFiniteWorld(w, '随机无 officer 冒烟');
    });
}

// 入口
await runBattleRulesTests();
await runMembershipTests();
await runHealingTargetTests();
await runCaptureTests();
await runTargetingTests();
await runRandomOfficerStepTests();
await runSmallFixAndStaticTests();
await runSmokeTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
