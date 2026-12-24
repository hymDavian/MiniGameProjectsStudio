/**
 * 核心玩法系统审核修复回归（2026-12-23）：
 *   A. 分点兵营 +2 守备上限（基础 5 → 兵营 7）
 *   B. 随机战英雄装备生命加成经自然复活不丢失，换装比例正确
 *   C. 随机战国王令的编制口径计入在训 training
 *   D. 广告复活与自然复活共用 resetHeroAtSpawn：DoT/减速/减疗/姿态/攻击/地面区全部清理
 *   E. 迷雾预过滤（nearbyCampaignColliders）结果与全量 colliders 逐格一致 + 真实 updateCampaign 刷新态对照
 *   F. 战役初始 quotas/pointGuard 使用 posts.kind（lumberCamp），不再有 lumber 脏 key
 *
 * 运行：node tests/self-test-audit-systems.mjs
 * 只读业务源码；使用内存 localStorage，不写真实存档、不写磁盘。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'audit-systems-fix-test';
const mem = new Map();
globalThis.localStorage = {
    getItem: key => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, value) => { mem.set(key, String(value)); },
    removeItem: key => { mem.delete(key); },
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
function close(actual, expected, tol, message) {
    if (!(Math.abs(actual - expected) <= tol)) throw new Error(`${message}：期望 ${expected}±${tol}，实际 ${actual}`);
}
async function test(name, fn) {
    try { await fn(); state.pass += 1; console.log('  ✓ ' + name); }
    catch (error) {
        state.fail += 1;
        const message = error && error.message ? error.message : String(error);
        state.failed.push({ name, message });
        console.log('  ✗ ' + name + ' — ' + message.replace(/\n/g, '\n      '));
    }
}
function readSource(relativePath) { return readFileSync(join(ROOT, relativePath), 'utf8'); }
function summary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

const reg = await import('../src/config/factions/registry.js');
const exp = await import('../src/config/campaignExpansion.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const randomHeroes = await import('../src/systems/randomBattleHeroes.js');
const randomOrders = await import('../src/systems/randomBattleOrders.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const adRewards = await import('../src/systems/adRewards.js');
const campaignRules = await import('../src/config/campaign.js');
const randomRules = await import('../src/config/randomBattle.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { campaignLineOfSight, nearbyCampaignColliders } = await import('../src/world/campaignSight.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};

function makeP() {
    return {
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
        runs: 0, medals: 0, officerRole: 'guard', tutorialDone: true,
        meta: exp.normalizeMeta({ recruited: [] }, WL),
    };
}
function newCampaignWorld() {
    return campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
}
function newRandomWorld(seed = 77777, options = { enemies: 4, allies: 2 }) {
    const generated = generateRandomBattleMap(seed, options);
    assert(generated && generated.map, '随机地图生成失败');
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, makeP(), options, generated.map);
}
function quietCampaign(world) {
    world.enemies.length = 0;
    world.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: null };
    world.neutralCamps = [];
    return world;
}
function quietRandom(world) {
    world.enemies.length = 0;
    if (world.waves) { world.waves.nextAt = 1e9; world.waves.spawned = 0; }
    world.neutralCamps = [];
    if (Array.isArray(world.training)) world.training.length = 0;
    return world;
}
function highGround(world, x, y) {
    const zones = (world.terrain && world.terrain.high) || [];
    for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        if (z && x >= z.x - z.w / 2 && x <= z.x + z.w / 2 && y >= z.y - z.h / 2 && y <= z.y + z.h / 2) return true;
    }
    return false;
}

// =========================================================================
// A. 兵营 +2 守备上限
// =========================================================================
async function runBarracksCapTests() {
    section('A. 分点兵营：基础 5 → 建成后 7（不再被 maxPerPost 吃掉）');
    await test('A1 config：post.max=5 / barracksCapBonus=2 / maxPerPost=7；工事说明仍写 +2', () => {
        eq(campaignRules.POINT_GUARD_RULES.posts.find(p => p.kind === 'mine').max, 5, '基础矿点守备上限 5');
        eq(campaignRules.POINT_BUILD_RULES.barracksCapBonus, 2, '兵营加成 +2');
        eq(campaignRules.POINT_GUARD_RULES.maxPerPost, 7, '硬上限放到 7');
        const barracks = campaignRules.POINT_BUILD_RULES.choices.find(c => c.id === 'barracks');
        assert(/守备上限 \+2/.test(barracks.brief), '兵营说明保留 +2');
    });
    await test('A2 真实世界 pointGuardLimit：未建兵营 5、建成兵营 7，且受编制余量约束', () => {
        const w = newCampaignWorld();
        const mine = w.structures.find(s => s.kind === 'mine');
        assert(mine, '战役世界应有矿点');
        mine.team = 'player';
        w.quotas.guard = 0;
        w.quotas.mine = 0;
        eq(campaign.pointGuardLimit(w, 'mine'), 5, '未建兵营：矿点守备上限 5');
        w.develop.pointBuilds = { mine: { choice: 'barracks', done: true, at: 1 } };
        eq(campaign.pointGuardLimit(w, 'mine'), 7, '兵营建成：矿点守备上限 7');
        // 王城编制余量不足时仍受 room 约束：cap 12 - guard 9 = 3。
        w.quotas.guard = Math.min(w.cap, 9);
        eq(campaign.pointGuardLimit(w, 'mine'), Math.max(0, w.cap - w.quotas.guard), '守住编制余量下限');
    });
    await test('A3 真实 setPointQuota 可设到 7；random 没有兵营时仍上限 5', () => {
        const w = newCampaignWorld();
        const mine = w.structures.find(s => s.kind === 'mine');
        mine.team = 'player';
        w.develop.pointBuilds = { mine: { choice: 'barracks', done: true, at: 1 } };
        w.quotas.guard = 0;
        campaign.setPointQuota(w, 'mine', 7);
        eq(w.quotas.mine, 7, '矿点守备额度可设为 7');
        const rw = newRandomWorld();
        const rMine = rw.structures.find(s => s.kind === 'mine');
        if (rMine) {
            rMine.team = 'player';
            rw.quotas.guard = 0;
            eq(campaign.pointGuardLimit(rw, 'mine'), 5, '随机战无兵营：仍为 5');
        }
    });
}

// =========================================================================
// B. 随机战装备生命在自然复活后不丢
// =========================================================================
async function runRandomGearHealthTests() {
    section('B. 随机战英雄装备生命：自然复活 + 换装');
    const defs = randomRules.RANDOM_BATTLE.gear.defs || [];
    const leather = defs.find(d => d.slot === 'armor' && d.health > 0 && d.health < 0.25);
    const plate = defs.find(d => d.slot === 'armor' && d.health > 0.25);
    await test('B0 夹具：存在 +18% 与 +30% 护甲定义', () => {
        assert(leather && plate, '随机装备定义应含两件生命护甲');
    });
    if (!leather || !plate) return;
    await test('B1 装备后 combatConfig.heroHealth 与 hero.maxHealth 同步；自然复活后不回落', () => {
        const w = quietRandom(newRandomWorld());
        const baseMax = w.hero.maxHealth;
        const baseConfig = w.combatConfig.heroHealth;
        w.gear.items.push({ id: 'gear:audit-leather', definition: leather.id, grade: 0 });
        const equipMsg = randomHeroes.equipGear(w, 'gear:audit-leather', 'hero');
        assert(/已装备给英雄/.test(equipMsg), '装备成功：' + equipMsg);
        const expected = baseMax * (1 + leather.health);
        close(w.hero.maxHealth, expected, 1e-6, '装备后英雄最大生命');
        close(w.combatConfig.heroHealth, baseConfig * (1 + leather.health), 1e-6, '装备后 combatConfig.heroHealth 同步');
        // 真实走倒地/自然复活链（heroCombat.updateHeroCombat）。
        heroCombat.applyDamageToHero(w, w.hero.maxHealth * 2, w.combatConfig);
        assert(w.hero.down === true, '英雄应进入倒地');
        let guard = 0;
        while (w.hero.down && guard++ < 2000) {
            heroCombat.updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {} }, w.combatConfig, 0.05);
        }
        assert(!w.hero.down, '英雄应自然复活');
        eq(w.gear.hero.armor, 'gear:audit-leather', '护甲仍在装备槽');
        close(w.hero.maxHealth, expected, 1e-6, '自然复活后最大生命保留装备加成');
        close(w.hero.health, expected, 1e-6, '自然复活后满血为有效最大生命');
        close(w.combatConfig.heroHealth, baseConfig * (1 + leather.health), 1e-6, '复活后 combatConfig.heroHealth 保持');
    });
    await test('B2 复活后再换更高生命护甲，倍率以有效生命为基准；卸装可回落基础值', () => {
        const w = quietRandom(newRandomWorld());
        const baseMax = w.hero.maxHealth;
        w.gear.items.push({ id: 'gear:audit-leather', definition: leather.id, grade: 0 }, { id: 'gear:audit-plate', definition: plate.id, grade: 0 });
        randomHeroes.equipGear(w, 'gear:audit-leather', 'hero');
        heroCombat.applyDamageToHero(w, w.hero.maxHealth * 2, w.combatConfig);
        let guard = 0;
        while (w.hero.down && guard++ < 2000) heroCombat.updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {} }, w.combatConfig, 0.05);
        randomHeroes.equipGear(w, 'gear:audit-plate', 'hero');
        close(w.hero.maxHealth, baseMax * (1 + plate.health), 1e-6, '复活后换 +30% 护甲：最大生命按有效值重算');
        close(w.combatConfig.heroHealth, baseMax * (1 + plate.health), 1e-6, '换装后 combatConfig.heroHealth 同步');
        // 同槽再点一次已装备的护甲 = 卸下（事件语义）；应回到基础生命。
        const unequipMsg = randomHeroes.equipGear(w, 'gear:audit-plate', 'hero');
        assert(/已卸下/.test(unequipMsg), '再点已装备护甲应卸下：' + unequipMsg);
        close(w.hero.maxHealth, baseMax, 1e-6, '卸装后最大生命回落基础值');
        close(w.combatConfig.heroHealth, baseMax, 1e-6, '卸装后 combatConfig.heroHealth 回落基础值');
    });
    await test('B3 静态：refreshGear 同步 combatConfig.heroHealth；广告复活复用共享重置', () => {
        const gearSource = readSource('src/systems/randomBattleHeroes.js');
        assert(/combatConfig\.heroHealth\s*=\s*baseHealth \* \(nextHealth \/ prevHealth\)/.test(gearSource), 'refreshGear 应缩放 combatConfig.heroHealth');
        const heroSource = readSource('src/systems/heroCombat.js');
        assert(/export function resetHeroAtSpawn/.test(heroSource), 'heroCombat 应导出 resetHeroAtSpawn');
        const adSource = readSource('src/systems/adRewards.js');
        assert(/import \{ resetHeroAtSpawn \} from '\.\/heroCombat\.js'/.test(adSource) && /resetHeroAtSpawn\(world, config\)/.test(adSource), 'adRewards 广告复活应调用共享重置');
    });
}

// =========================================================================
// C. 随机战国王令编制
// =========================================================================
async function runRandomKingOrderTests() {
    section('C. 随机战国王令：计入在训 training，不能超编');
    function playerSquad(world) {
        return world.allies.filter(u => u.alive && !u.merc && u.kind !== 'worker' && u.kind !== 'officer' && u.team === 'player').length;
    }
    await test('C1 编制已满（含在训）时国王令不增员；无在训且有余量时最多补 2 名', () => {
        const w = quietRandom(newRandomWorld());
        const faction = w.factions.find(f => f.team === 'player');
        assert(faction, '随机世界应有玩家营寨');
        const cap = w.cap;
        const squad0 = playerSquad(w);
        // 先把已付款训练订单塞到"小队 + 在训 == cap"。
        while (squad0 + w.training.length < cap) w.training.push({ id: 'train:audit-' + w.training.length, kind: 'shield', remaining: 999, total: 999 });
        eq(squad0 + w.training.length, cap, '夹具：小队 + 在训 正好占满编制');
        const orders0 = w.kingOrders;
        const msg = randomOrders.useRandomKingOrder(w, randomBattle.spawnBattleUnit);
        eq(msg, '', '国王令可用');
        eq(playerSquad(w), squad0, '国王令不得在编制已满（含在训）时增员');
        eq(w.kingOrders, orders0 - 1, '仍消耗一次国王令（回血效果保留）');
        // 清掉在训，再次使用应补到上限内，且不超编。
        w.training.length = 0;
        randomOrders.useRandomKingOrder(w, randomBattle.spawnBattleUnit);
        assert(playerSquad(w) <= cap, '清掉在训后国王令补充不得超编');
        eq(playerSquad(w), Math.min(cap, squad0 + 2), '清掉在训后补 2 名至上限');
    });
    await test('C2 静态：useRandomKingOrder 的 committed 计入 training（与 recruitRandom/stepProduction 同口径）', () => {
        const source = readSource('src/systems/randomBattleOrders.js');
        assert(/let committed = squadOf\(world, 'player'\)\.length \+ \(Array\.isArray\(world\.training\) \? world\.training\.length : 0\)/.test(source), '国王令编制应计入 training');
        assert(/if \(committed >= world\.cap\) break;/.test(source), '循环应按 committed 截断');
    });
}

// =========================================================================
// D. 广告复活清理
// =========================================================================
async function runAdReviveTests() {
    section('D. 广告复活：与自然复活共用唯一重置，清 DoT/减速/减疗/姿态/攻击/地面区');
    await test('D1 广告复活后 debuff/姿态/攻击/地面区全部清空，且 1 秒后不再被残留 DoT 掉血', () => {
        const w = quietCampaign(newCampaignWorld());
        const hero = w.hero;
        hero.down = true;
        hero.health = 0;
        hero.respawnRemaining = 10;
        hero.slowTimer = 6; hero.slowMul = 0.6; hero.slowSource = 'audit-dot';
        hero.dotTimer = 4; hero.dotRate = 20; hero.dotAccum = 0.5; hero.dotSource = 'audit-dot'; hero.healReduce = 0.7;
        hero.hurtTime = 0.5;
        hero.attackCooldown = 0.5;
        hero.stanceRemaining = 2; hero.stanceReduce = 0.45;
        hero.volley = { remaining: 2 };
        hero.attack = { kind: 'attack', elapsed: 0, duration: 1 };
        hero.recallRemaining = 1;
        w.heroZone = { remaining: 5, timer: 1, effectId: null };
        const quota = adRewards.loadQuota();
        const result = adRewards.commitAdReward('revive', { world: w, progress: makeP(), quota, now: Date.now() });
        assert(result.ok, '广告复活应成功：' + result.message);
        assert(!hero.down, '英雄应复活');
        eq(hero.x, hero.spawnX, '回出生点 x');
        eq(hero.y, hero.spawnY, '回出生点 y');
        close(hero.health, w.combatConfig.heroHealth, 1e-6, '回满当前有效生命');
        close(hero.maxHealth, w.combatConfig.heroHealth, 1e-6, '最大生命与当前配置一致');
        eq(hero.slowTimer, 0, '减速计时清零'); eq(hero.slowMul, 1, '减速倍率复位'); eq(hero.slowSource, '', '减速来源清空');
        eq(hero.dotTimer, 0, 'DoT 计时清零'); eq(hero.dotRate, 0, 'DoT 速率清零'); eq(hero.dotAccum, 0, 'DoT 累计清零');
        eq(hero.dotSource, '', 'DoT 来源清空'); eq(hero.healReduce, 1, '治疗减免复位');
        eq(hero.hurtTime, 0, '受击硬直清零'); eq(hero.attackCooldown, 0, '普攻冷却清零');
        eq(hero.stanceRemaining, 0, '姿态计时清零'); eq(hero.volley, null, '连射清空'); eq(hero.attack, null, '攻击清空');
        eq(hero.recallRemaining, 0, '回城引导清零'); eq(w.heroZone, null, '地面区清空');
        // 1 秒真实 updateCampaign：无残留 DoT；即使有敌方技能字段残留也不应掉血。
        const hp0 = hero.health;
        for (let i = 0; i < 30; i++) campaign.updateCampaign(w, BATTLE_CONFIG, 1 / 30);
        close(hero.health, hp0, 1e-6, '广告复活后 1 秒不再被残留 DoT 掉血');
        assert(w.combat.revives >= 1, '统计广告复活次数');
    });
    await test('D2 对照：自然复活同样清空 debuff（共享 resetHeroAtSpawn，不双标）', () => {
        const w = quietCampaign(newCampaignWorld());
        const hero = w.hero;
        hero.down = true; hero.health = 0; hero.respawnRemaining = 0.01;
        hero.slowTimer = 6; hero.slowMul = 0.6; hero.dotTimer = 4; hero.dotRate = 20; hero.dotAccum = 0.5; hero.healReduce = 0.7;
        hero.attackCooldown = 0.5; hero.stanceRemaining = 2;
        heroCombat.updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {} }, w.combatConfig, 0.05);
        assert(!hero.down, '自然复活');
        for (const [key, expected] of [['slowTimer', 0], ['slowMul', 1], ['dotTimer', 0], ['dotRate', 0], ['dotAccum', 0], ['healReduce', 1], ['attackCooldown', 0], ['stanceRemaining', 0]]) {
            eq(hero[key], expected, '自然复活 ' + key);
        }
    });
}

// =========================================================================
// E. 迷雾预过滤一致性
// =========================================================================
function useCampaignFogReference() {
    // 复制生产口径：视野源 / 半径 / 高地加成 / 附近树；但强制走"全量 colliders"的 campaignLineOfSight（第 7 参数不传）。
    const FOG_RULES = campaignRules.FOG_RULES;
    const cell = 6, baseCell = 48;
    function radiusCells(baseRadius) { return Math.max(1, Math.ceil(baseRadius * baseCell / cell)); }
    function nearbyTrees(world, x, y, radius) {
        return (world.trees || []).filter(tree => !tree.chopped && Math.hypot(tree.x - x, tree.y - y) <= radius);
    }
    function mark(world, x, y, baseRadius, blocked) {
        const fog = world.fog;
        const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
        const r = radiusCells(baseRadius);
        const trees = nearbyTrees(world, x, y, r * cell + 120);
        for (let gy = cy - r; gy <= cy + r; gy++) {
            if (gy < 0 || gy >= fog.rows) continue;
            for (let gx = cx - r; gx <= cx + r; gx++) {
                if (gx < 0 || gx >= fog.cols) continue;
                if ((gx - cx) * (gx - cx) + (gy - cy) * (gy - cy) > r * r) continue;
                const index = gy * fog.cols + gx;
                // 第 6 个参数只传树、不传预过滤 colliders ⇒ 走全量 colliders。
                if (!campaignLineOfSight(world, x, y, (gx + 0.5) * cell, (gy + 0.5) * cell, trees)) {
                    if (blocked) blocked.add(index);
                    continue;
                }
                fog.state[index] = 2;
            }
        }
    }
    return {
        recompute(world, before) {
            const fog = world.fog;
            const state = Uint8Array.from(before);
            for (let i = 0; i < state.length; i++) if (state[i] === 2) state[i] = 1;
            fog.state = state;
            const blocked = new Set();
            if (!world.hero.down) mark(world, world.hero.x, world.hero.y, fog.heroRadius + (highGround(world, world.hero.x, world.hero.y) ? FOG_RULES.highHeroBonus : 0), blocked);
            if (world.scoutEye && world.scoutEye.remaining > 0) mark(world, world.hero.x, world.hero.y, Math.ceil((world.scoutEye.radius || 900) / baseCell), null);
            for (const ally of world.allies) if (ally.alive && ally.hp > 0) mark(world, ally.x, ally.y, fog.allyRadius + (highGround(world, ally.x, ally.y) ? FOG_RULES.highAllyBonus : 0), blocked);
            for (const item of world.structures) if (item.alive && item.team === 'player') mark(world, item.x, item.y, fog.baseRadius + (highGround(world, item.x, item.y) ? FOG_RULES.highBaseBonus : 0), blocked);
            return { state, blocked: blocked.size };
        },
        radiusCells,
    };
}

async function runFogTests() {
    section('E. 迷雾预过滤：等同全量 colliders + 真实刷新态对照');
    await test('E1 nearbyCampaignColliders 对同一视野源的每个可能目标格，LOS 结果与全量逐格一致', () => {
        const w = quietCampaign(newCampaignWorld());
        const fog = w.fog;
        const FOG_RULES = campaignRules.FOG_RULES;
        const sources = [];
        sources.push({ name: 'hero', x: w.hero.x, y: w.hero.y, base: fog.heroRadius + (highGround(w, w.hero.x, w.hero.y) ? FOG_RULES.highHeroBonus : 0) });
        for (const ally of w.allies.filter(u => u.alive && u.hp > 0).slice(0, 2)) {
            sources.push({ name: 'ally:' + ally.id, x: ally.x, y: ally.y, base: fog.allyRadius + (highGround(w, ally.x, ally.y) ? FOG_RULES.highAllyBonus : 0) });
        }
        for (const structure of w.structures.filter(s => s.alive && s.team === 'player')) {
            sources.push({ name: structure.kind + ':' + structure.id, x: structure.x, y: structure.y, base: fog.baseRadius + (highGround(w, structure.x, structure.y) ? FOG_RULES.highBaseBonus : 0) });
        }
        let checked = 0, nonEmpty = 0;
        for (const src of sources) {
            const r = Math.max(1, Math.ceil(src.base * (fog.baseCell || fog.cell) / fog.cell));
            const trees = (w.trees || []).filter(tree => !tree.chopped && Math.hypot(tree.x - src.x, tree.y - src.y) <= r * fog.cell + 120);
            const subset = nearbyCampaignColliders(w, src.x, src.y, (r + 1) * fog.cell + 2);
            assert(subset.length <= (w.map.colliders || []).length, '子集不应大于全量');
            for (let gy = Math.max(0, Math.floor(src.y / fog.cell) - r); gy <= Math.min(fog.rows - 1, Math.floor(src.y / fog.cell) + r); gy++) {
                for (let gx = Math.max(0, Math.floor(src.x / fog.cell) - r); gx <= Math.min(fog.cols - 1, Math.floor(src.x / fog.cell) + r); gx++) {
                    if ((gx - Math.floor(src.x / fog.cell)) ** 2 + (gy - Math.floor(src.y / fog.cell)) ** 2 > r * r) continue;
                    const tx = (gx + 0.5) * fog.cell, ty = (gy + 0.5) * fog.cell;
                    const full = campaignLineOfSight(w, src.x, src.y, tx, ty, trees);
                    const fast = campaignLineOfSight(w, src.x, src.y, tx, ty, trees, subset);
                    if (full !== fast) throw new Error(`${src.name} 目标格(${gx},${gy}) LOS 不一致：full=${full} subset=${fast}`);
                    checked++;
                }
            }
            // 至少一个视野源附近有碰撞体，避免只验证了"子集恒为空"的退化解。
            if (subset.length > 0) nonEmpty++;
        }
        assert(checked > 1000, '至少逐格对比上千个目标（实际 ' + checked + '）');
        assert(nonEmpty > 0, '至少一个视野源的预过滤子集非空（实际非空源 ' + nonEmpty + '/' + sources.length + '）');
    });
    await test('E2 真实 updateCampaign 一次迷雾刷新：优化后的 fog.state 与"全量 colliders"参考实现逐字节一致', () => {
        const w = quietCampaign(newCampaignWorld());
        const before = Uint8Array.from(w.fog.state);
        // 强制下一 tick 触发 updateFog（FOG_INTERVAL=0.20；单个 1/30 tick 只刷新一次）。
        w.fog.timer = 0;
        campaign.updateCampaign(w, BATTLE_CONFIG, 1 / 30);
        const got = Uint8Array.from(w.fog.state);
        const ref = useCampaignFogReference();
        const refResult = ref.recompute(w, before);
        const expected = refResult.state;
        let mismatch = 0, first = '';
        for (let i = 0; i < got.length; i++) {
            if (got[i] !== expected[i]) {
                mismatch++;
                if (!first) first = `index ${i}: got ${got[i]} expected ${expected[i]}`;
            }
        }
        eq(mismatch, 0, 'fog.state 应与全量 colliders 参考实现一致（' + first + '）');
        let unknown = 0, seen = 0, visible = 0;
        for (let i = 0; i < got.length; i++) { if (got[i] === 0) unknown++; else { seen++; if (got[i] === 2) visible++; } }
        eq(w.fog.unknown, unknown, 'unknown 计数一致'); eq(w.fog.seenCells, seen, 'seenCells 计数一致'); eq(w.fog.visibleCells, visible, 'visibleCells 计数一致');
        eq(w.fog.blocked, refResult.blocked, 'blocked（树遮挡记数）一致');
        assert(visible > 0, '本次刷新应有可见格');
    });
    await test('E3 静态：markFog 使用预过滤并在每次刷新只筛一次；未改全量 LOS 语义', () => {
        const campaignSource = readSource('src/systems/campaign.js');
        assert(/const colliders = nearbyCampaignColliders\(world, x, y, \(r \+ 1\) \* fog\.cell \+ 2\)/.test(campaignSource), 'markFog 应按视野源预过滤');
        assert(/campaignLineOfSight\(world, x, y, \(gx \+ 0\.5\) \* fog\.cell, \(gy \+ 0\.5\) \* fog\.cell, trees, colliders\)/.test(campaignSource), 'markFog 应把预过滤集合传给 LOS');
        const sightSource = readSource('src/world/campaignSight.js');
        assert(/export function nearbyCampaignColliders/.test(sightSource), 'campaignSight 应导出 nearbyCampaignColliders');
        assert(/const colliders = nearbyColliders \|\| \(world\.map && world\.map\.colliders \|\| \[\]\)/.test(sightSource), '不传预过滤集合时仍走全量 colliders');
    });
}

// =========================================================================
// F. 初始 quotas/pointGuard key
// =========================================================================
async function runQuotaKeyTests() {
    section('F. 战役初始 quotas/pointGuard：使用 posts.kind（lumberCamp）');
    await test('F1 初始 key 与 POINT_GUARD_RULES.posts 完全一致；没有 lumber 脏 key', () => {
        const w = newCampaignWorld();
        const kinds = campaignRules.POINT_GUARD_RULES.posts.map(p => p.kind);
        assert(kinds.includes('lumberCamp'), '配置的 post kind 应为 lumberCamp');
        for (const kind of kinds) {
            eq(w.quotas[kind], 0, '初始 quotas.' + kind + ' 为 0');
            eq(w.pointGuard[kind], campaignRules.POINT_GUARD_RULES.defaultMode, '初始 pointGuard.' + kind + ' 为默认模式');
        }
        eq(w.quotas.lumber, undefined, '不应再有 quotas.lumber');
        eq(w.pointGuard.lumber, undefined, '不应再有 pointGuard.lumber');
    });
    await test('F2 setPointQuota("lumberCamp")/setPointGuardMode 正常生效（key 不再错位）', () => {
        const w = newCampaignWorld();
        const camp = w.structures.find(s => s.kind === 'lumberCamp');
        assert(camp, '战役世界应有林场');
        camp.team = 'player';
        w.quotas.guard = 0;
        campaign.setPointQuota(w, 'lumberCamp', 2);
        eq(w.quotas.lumberCamp, 2, '林场守备额度写入 lumberCamp');
        campaign.setPointGuardMode(w, 'lumberCamp', 'hold');
        eq(w.pointGuard.lumberCamp, 'hold', '林场模式写入 pointGuard.lumberCamp');
        eq(w.pointGuard.lumber, undefined, '不会新建 lumber 脏 key');
    });
}

// =========================================================================
// 执行
// =========================================================================
await runBarracksCapTests();
await runRandomGearHealthTests();
await runRandomKingOrderTests();
await runAdReviveTests();
await runFogTests();
await runQuotaKeyTests();
summary();
process.exit(state.fail ? 1 : 0);
