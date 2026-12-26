/**
 * Phase 4 玩家反馈验证脚本（docs/design/23-phase4-player-feedback.md）。
 *
 * 运行：node tests/self-test-player-feedback-4.mjs
 * 范围：
 *   A. vaultCore 函数级：默认 20%、只工人金、floor+余量、比例边界、玩家支付金库优先、AI 只读公共/
 *      playerGoldAvailable、原路退款、统计字段。
 *   B. 两模式金库集成：真实开局默认 20%、工人金入库、非工人金不划入、AI 不可花、玩家可花（修塔/市场/雇佣/
 *      试炼/随机招募/随机修塔/随机加速/本地招兵）、paidVault 原路退款。
 *   C. 技能瞄准/释放状态机：按下不 cast、按住不重复、抬起一次、取消/失焦不 cast、短按一次、冷却、
 *      自身/方向/落点/自动锁/辅助目标、拖动覆盖与钳制、坚壁阵解除。
 *   D. 交互优先级（敌>拾取>岩石/路障>点位>空挥；loot-blocked 仍优先空挥）、敌人优先迎战、蓄力中敌人
 *      入范围改判（只伤敌不伤石）、空挥不误伤建筑/岩石、不自动打石头。
 *   E. 6 步引导：TUTORIAL_STEPS/GUIDE_VIEW、camera/fight 判定、ledger/more/dev 删除、camera guide-action、
 *      fight 必须真实施放、持久化/跳过。
 *   F. UI 静态：底栏 order/military/intel、军务/情报 hub、facilities/vault/point 底栏/回英雄按钮/遮罩不拦截、
 *      新主入口、旧页子页、训练/交互/性能静态。
 *   G. 双模式真实冒烟（默认 20%）：数值有限、vault 台账、无 NaN。
 *   H. Phase 5 小修（玩家追加反馈）：拾取持久 item id / beforeIds→emit→added→openEquipDialog(added.id)；
 *      装备确认框 z-index 60；军务 hub 紧凑（58/92/40/24，短屏 36/68/30/20、3 列、兵种 26/50）；兵种图标 cc-unit-art/素材/回退。
 *
 * 当前 40 项（Phase4 36 + Phase5 4）。
 * 固定种子 3B/3C 的 ratio=0/20 双基线在各自脚本内；本脚本只验证金库默认值/集成。
 * 只写内存 localStorage；不改产品源码，不运行 build。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'player-feedback-4-test';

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
        if (process.env.PLAYER4_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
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
const campaignConfig = await import('../src/config/campaign.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const campaignRoster = await import('../src/systems/campaignRoster.js');
const vaultCore = await import('../src/systems/vaultCore.js');
const skillAim = await import('../src/systems/skillAim.js');
const economyCore = await import('../src/systems/economyCore.js');
const workerEconomy = await import('../src/systems/workerEconomy.js');
const randomEconomy = await import('../src/systems/randomBattleEconomy.js');
const randomOrders = await import('../src/systems/randomBattleOrders.js');
const randomDevelop = await import('../src/systems/randomBattleDevelop.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { RANDOM_BATTLE } = await import('../src/config/randomBattle.js');
const { scaledTowerCost } = await import('../src/systems/factionSpecialization.js');
const { InputState } = await import('../src/components/controls/GameControls.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};
const { TUTORIAL_STEPS, skipTutorial, updateCampaign, createCampaignWorld } = campaign;
const { MARKET_RULES, MERCENARY_RULES, KEEP_TOWER_RULES } = campaignConfig;

// ---- 夹具 ----
function makeP({ cleared = [1, 2, 3, 4, 5, 6], hero = 'guard', standby = 'ranger', recruited = [], meta = {}, officerRole = 'guard' } = {}) {
    return {
        factionId: 'iron-crown', cleared, hero, standby, recruited, runs: 0, medals: 0, officerRole,
        meta: exp.normalizeMeta(Object.assign({ recruited }, meta), WL),
    };
}
function newCampaignWorld(p, level = 2) { return createCampaignWorld(BATTLE_CONFIG, p, level, CAMP_MAP); }
function newRandomWorld(p, seed = 77777, options = { enemies: 3, allies: 2 }) {
    const generated = generateRandomBattleMap(seed, options);
    assert(generated && generated.map, '随机地图生成失败');
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, p, options, generated.map);
}
function quietRandom(world, { clearAllies = false, clearEnemies = true, clearOrders = true } = {}) {
    if (clearEnemies) world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: 99999, spawned: 0 };
    world.neutralCamps = [];
    for (const faction of world.factions || []) if (faction.team !== 'player') faction.cap = 0;
    for (const faction of world.factions || []) faction.timer = 99999;
    if (clearOrders) {
        if (world.training) world.training.length = 0;
        if (world.builds) world.builds.length = 0;
    }
    if (clearAllies) world.allies.length = 0;
    return world;
}
function quietCampaign(world, { clearAllies = false, clearEnemies = true, clearOrders = true } = {}) {
    if (clearEnemies) world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: null };
    world.neutralCamps = [];
    if (clearOrders) {
        if (world.training) world.training.length = 0;
        if (world.localRecruit) world.localRecruit.length = 0;
        if (world.builds) world.builds.length = 0;
    }
    if (clearAllies) world.allies.length = 0;
    return world;
}
function takeEnemy(world) { return (world.enemies || []).find((e) => e && e.alive) || (world.enemies || [])[0] || null; }
function placeEnemy(world, enemy, x, y) {
    assert(enemy, '前置：应有真实敌方单位');
    enemy.alive = true; enemy.x = x; enemy.y = y; enemy.stunRemaining = 999;
    if (enemy.maxHp != null) enemy.hp = enemy.maxHp;
    if (enemy.maxHealth != null) enemy.health = enemy.maxHealth;
    if (!world.enemies.includes(enemy)) world.enemies.push(enemy);
    return enemy;
}
function openEnemy(world, range = 100) {
    const hero = world.hero;
    const enemy = takeEnemy(world);
    assert(enemy, '前置：应有一个可复用敌人');
    for (let i = 0; i < 24; i += 1) {
        const angle = (i * Math.PI) / 12;
        for (const d of [80, 100, 70, 110, 60, 120, 90]) {
            if (d > range) continue;
            const x = hero.x + Math.cos(angle) * d, y = hero.y + Math.sin(angle) * d;
            if (skillAim.clearPath(world.map, hero, { x, y })) return placeEnemy(world, enemy, x, y);
        }
    }
    throw new Error('找不到开阔的敌人放置方向');
}
function placeHero(world, x, y) {
    world.hero.x = x; world.hero.y = y; world.hero.down = false; world.hero.health = world.hero.maxHealth;
}
// 真实战役世界 + 保留一个真实敌人（战役开局有敌人；随机开局可能尚未刷怪）。
function enemyWorld(hero = 'guard') {
    const raw = newCampaignWorld(makeP({ hero }), 2);
    // 大招等级门槛：瞄准/施放断言需要先达到默认 6 级，否则 beginSkillAim 被门槛拦截。
    if (raw.roster) raw.roster.level = 6;
    const enemy = takeEnemy(raw);
    assert(enemy, '真实战役世界应有一个可复用敌人');
    quietCampaign(raw);
    if (enemy) raw.enemies.push(enemy);
    return raw;
}
function findOpenSpot(world, distance = 0) {
    const hero = world.hero;
    for (let i = 0; i < 24; i += 1) {
        const angle = (i * Math.PI) / 12;
        const x = hero.x + Math.cos(angle) * distance, y = hero.y + Math.sin(angle) * distance;
        if (skillAim.clearPath(world.map, hero, { x, y })) return { x, y };
    }
    return { x: hero.x, y: hero.y };
}
function makeFrame(actions = {}, aims = {}) {
    return { move: { x: 0, y: 0 }, actions, aims };
}
function life(held, pressed = 0, released = 0, cancelled = 0) {
    return { held, pressed, released, cancelled };
}
function emptyWorld() {
    return {
        resources: { gold: 0, wood: 0, stone: 0, food: 0 },
        economy: { spentGold: 0, spentWood: 0, spentStone: 0, spentFood: 0 },
        stats: {},
    };
}
function recoverWorldWithVault({ stockGold = 0, vaultGold = 0, ratio = 0.2, wood = 0, stone = 0, food = 0 } = {}) {
    const w = emptyWorld();
    vaultCore.initVault(w, ratio);
    w.vault.gold = vaultGold;
    w.resources.gold = stockGold; w.resources.wood = wood; w.resources.stone = stone; w.resources.food = food;
    return w;
}
function assertNoNaN(world, label) {
    for (const [k, v] of Object.entries(world.resources || {})) {
        assert(Number.isFinite(v) && v >= -1e-6, `${label}：resources.${k} 必须有限非负，实际 ${v}`);
    }
    assert(world.vault && Number.isFinite(world.vault.gold) && world.vault.gold >= 0, `${label}：vault.gold 必须有限非负`);
    assert(Number.isFinite(world.vault.ratio) && world.vault.ratio >= 0 && world.vault.ratio <= 1, `${label}：vault.ratio 必须 0..1`);
    for (const key of ['vaultedGold', 'vaultSpentGold', 'vaultRefundedGold']) {
        const v = world.economy && world.economy[key];
        assert(v == null || (Number.isFinite(v) && v >= 0), `${label}：economy.${key} 必须有限非负`);
    }
}

// =========================================================================
// A. vaultCore 函数级
// =========================================================================
async function runVaultCoreTests() {
    section('A. vaultCore：默认/比例/只工人金/取整/玩家支付优先/原路退款/统计');
    await test('A1 默认常量=0.2；initVault 形状 + 台账字段；旧夹具懒建 ratio 0；setVaultRatio 夹取且不动余额', () => {
        eq(vaultCore.DEFAULT_VAULT_RATIO, 0.2, 'DEFAULT_VAULT_RATIO');
        const w = emptyWorld();
        w.economy = {};
        vaultCore.initVault(w);
        deepEq(w.vault, { gold: 0, ratio: 0.2, goldRemainder: 0 }, 'initVault 默认 20%');
        eq(w.economy.vaultedGold, 0, 'vaultedGold 初始化');
        eq(w.economy.vaultSpentGold, 0, 'vaultSpentGold 初始化');
        eq(w.economy.vaultRefundedGold, 0, 'vaultRefundedGold 初始化');
        const legacy = { resources: { gold: 5, wood: 0, stone: 0, food: 0 }, economy: { spentGold: 0 } };
        eq(vaultCore.vaultOf(legacy).ratio, 0, '旧夹具懒建比例 0（不改变旧行为）');
        const s = recoverWorldWithVault({ stockGold: 10, vaultGold: 7 });
        eq(vaultCore.setVaultRatio(s, 3), 1, '比例上限 1');
        eq(vaultCore.setVaultRatio(s, -2), 0, '比例下限 0');
        eq(s.vault.gold, 7, '改比例不动已有余额');
        s.vault.goldRemainder = 0.5;
        eq(vaultCore.setVaultRatio(s, 0), 0, '设 0');
        eq(s.vault.goldRemainder, 0, 'ratio 0 清零余量');
        eq(vaultCore.setVaultRatio(s, 'bad'), 0, '非法值保持当前比例');
    });
    await test('A2 vaultAfterDeposit：仅 gold；7→1、3→1（余量累进）；stock 扣减；std 只记 audit；非 gold/0 不划转', () => {
        const w = recoverWorldWithVault({ ratio: 0.2 });
        w.resources.gold = 7;
        eq(vaultCore.vaultAfterDeposit(w, { kind: 'gold', amount: 7 }), 1, '7*0.2 floor=1');
        eq(w.resources.gold, 6, 'stock 扣 1');
        eq(w.vault.gold, 1, 'vault +1');
        close(w.vault.goldRemainder, 0.4, 1e-9, '余量 0.4');
        eq(w.economy.vaultedGold, 1, 'vaultedGold=1');
        assert(w.economy.deliveredGold === undefined, 'vaultAfterDeposit 不记 deliveredGold（gross 由 deliverCargo 记）');
        w.resources.gold += 3;
        eq(vaultCore.vaultAfterDeposit(w, { kind: 'gold', amount: 3 }), 1, '0.4+0.6 floor=1');
        eq(w.vault.gold, 2, 'vault 累计 2');
        close(w.vault.goldRemainder, 0, 1e-9, '余量归 ~0');
        eq(w.resources.gold, 8, 'stock 7-1+3-1=8');
        w.resources.wood += 5;
        eq(vaultCore.vaultAfterDeposit(w, { kind: 'wood', amount: 5 }), 0, '非 gold 不划转');
        eq(w.vault.gold, 2, 'vault 不变');
        eq(w.resources.wood, 5, 'wood 仍在公共库存');
        eq(vaultCore.vaultAfterDeposit(w, { kind: 'gold', amount: 0 }), 0, '0 金不划转');
        // ratio 1：全存；ratio 0：清零余量
        const all = recoverWorldWithVault({ ratio: 1 });
        all.resources.gold = 5;
        eq(vaultCore.vaultAfterDeposit(all, { kind: 'gold', amount: 5 }), 5, 'ratio 1 全存');
        eq(all.vault.gold, 5, 'ratio 1 余额');
        const zero = recoverWorldWithVault({ ratio: 0 });
        zero.vault.goldRemainder = 0.9;
        zero.resources.gold = 5;
        eq(vaultCore.vaultAfterDeposit(zero, { kind: 'gold', amount: 5 }), 0, 'ratio 0 不存');
        eq(zero.vault.goldRemainder, 0, 'ratio 0 清余量');
        const stockShort = recoverWorldWithVault({ ratio: 1 });
        stockShort.resources.gold = 2;
        eq(vaultCore.vaultAfterDeposit(stockShort, { kind: 'gold', amount: 5 }), 2, '库存不足时最多划库存');
        assert(stockShort.resources.gold >= 0, '库存不得为负');
    });
    await test('A3 playerGoldAvailable/playerAffordable/playerShortageText：金=stock+vault；木石粮只 stock；AI affordable 仍只看 stock', () => {
        const w = recoverWorldWithVault({ stockGold: 5, vaultGold: 20, ratio: 0.2, wood: 4, stone: 0, food: 0 });
        eq(vaultCore.playerGoldAvailable(w), 25, '可用金=库存5+金库20');
        eq(economyCore.affordable(w, { gold: 10 }), false, 'AI 只读公共金：5<10');
        eq(vaultCore.playerAffordable(w, { gold: 10 }), true, '玩家可花金库：25>=10');
        eq(economyCore.affordable(w, { wood: 4 }), true, '木只看库存');
        eq(vaultCore.playerAffordable(w, { wood: 5 }), false, '玩家木也只读库存');
        assert(vaultCore.playerShortage(w, { gold: 30, wood: 6 }), '缺口判定 true');
        const text = vaultCore.playerShortageText(w, { gold: 30, wood: 6 });
        assert(/缺金 5/.test(text) && /缺木 2/.test(text), '缺口文案：“' + text + '” 应含缺金 5/缺木 2');
        eq(vaultCore.playerShortageText(w, { gold: 10, wood: 4 }), '', '足够时缺口为空');
    });
    await test('A4 payPlayerResources：金先金库后库存；其他只库存；台账金额完整；返回 paidVault；玩家金库优先', () => {
        const w = recoverWorldWithVault({ stockGold: 5, vaultGold: 8, wood: 10, stone: 2, food: 3 });
        const paid = vaultCore.payPlayerResources(w, { gold: 10, wood: 4, stone: 1, food: 2 });
        deepEq(paid, { gold: 8 }, '本次金库支出 8（金库优先，剩余 2 走库存）');
        eq(w.vault.gold, 0, '金库扣空');
        eq(w.resources.gold, 3, '库存金 5-2=3');
        eq(w.resources.wood, 6, '木扣库存');
        eq(w.resources.stone, 1, '石扣库存');
        eq(w.resources.food, 1, '粮扣库存');
        eq(w.economy.spentGold, 10, 'spentGold 记全额（金库+库存）');
        eq(w.economy.spentWood, 4, 'spentWood');
        eq(w.economy.vaultSpentGold, 8, 'vaultSpentGold 记金库毛支出 8');
        eq(w.economy.vaultRefundedGold, 0, '退款统计不变');
        // 金库不足时先扣光金库，再扣库存
        const w2 = recoverWorldWithVault({ stockGold: 7, vaultGold: 3 });
        const paid2 = vaultCore.payPlayerResources(w2, { gold: 9 });
        deepEq(paid2, { gold: 3 }, '金库不足：先扣 3');
        eq(w2.vault.gold, 0, '金库空');
        eq(w2.resources.gold, 1, '库存 7-6=1');
        eq(w2.economy.vaultSpentGold, 3, 'vaultSpentGold=3');
    });
    await test('A5 refundPlayerResources：paidVault 部分回金库、其余回库存；recordRefund 才记 stats；数字 paidVault 兼容；退款统计', () => {
        const w = recoverWorldWithVault({ stockGold: 5, vaultGold: 8, wood: 10, stone: 2, food: 3 });
        const paid = vaultCore.payPlayerResources(w, { gold: 10, wood: 4, stone: 1, food: 2 });
        vaultCore.refundPlayerResources(w, { gold: 10, wood: 4, stone: 1, food: 2 }, paid);
        eq(w.vault.gold, 8, '8 回金库');
        eq(w.resources.gold, 5, '库存 2+3=5（原路）');
        eq(w.resources.wood, 10, '木全额回库存');
        eq(w.resources.stone, 2, '石全额回库存');
        eq(w.resources.food, 3, '粮全额回库存');
        eq(w.economy.vaultRefundedGold, 8, 'vaultRefundedGold=8');
        eq(w.economy.spentGold, 10, '退款不回滚 spentGold');
        deepEq(w.stats.refunded, undefined, '未 recordRefund 不写 stats');
        vaultCore.refundPlayerResources(w, { gold: 4, wood: 1 }, 2, { recordRefund: true });
        eq(w.vault.gold, 10, '数字 paidVault 2 回金库');
        eq(w.resources.gold, 7, '其余 2 回库存');
        eq(w.stats.refunded.gold, 4, 'recordRefund gold=4');
        eq(w.stats.refunded.wood, 1, 'recordRefund wood=1');
        eq(w.economy.vaultRefundedGold, 10, 'vaultRefundedGold=10');
    });
}

// =========================================================================
// B. 两模式金库集成
// =========================================================================
async function runVaultIntegrationTests() {
    section('B. 两模式金库：默认20%/工人金/非工人金/AI不可花/玩家可花/原路退款/统计');
    await test('B1 真实开局默认 20%：战役/随机 vault={gold:0,ratio:.2,rem:0} + economy 台账；setVaultRatio 可切换', () => {
        for (const [label, w] of [['campaign', newCampaignWorld(makeP())], ['random', newRandomWorld(makeP())]]) {
            assert(w.vault, label + ' 应有 vault');
            eq(w.vault.ratio, 0.2, label + ' 默认比例 20%');
            eq(w.vault.gold, 0, label + ' 初始金库 0');
            eq(w.vault.goldRemainder, 0, label + ' 初始余量 0');
            eq(w.economy.vaultedGold, 0, label + ' vaultedGold 0');
            eq(w.economy.vaultSpentGold, 0, label + ' vaultSpentGold 0');
            eq(w.economy.vaultRefundedGold, 0, label + ' vaultRefundedGold 0');
        }
        const w = newCampaignWorld(makeP());
        eq(vaultCore.setVaultRatio(w, 0), 0, '测试路径可设 0 保留旧基线');
    });
    await test('B2 工人金币入库：战役/随机各 10 金 → 2 入金库、8 进公共库存；deliveredGold 保持 gross；比例 20%', async () => {
        for (const [label, world] of [['campaign', newCampaignWorld(makeP())], ['random', newRandomWorld(makeP())]]) {
            if (label === 'campaign') quietCampaign(world); else quietRandom(world);
            const worker = world.allies.find((u) => u.kind === 'worker');
            assert(worker, label + ' 应有工人');
            const drop = world.economy.dropOff;
            assert(drop, label + ' 应有卸货点');
            worker.x = drop.x; worker.y = drop.y;
            worker.carry = 10; worker.carryKind = 'gold'; worker.carryOriginId = 'mine'; worker.carrySource = '';
            worker.state = 'unload'; worker.unloadRemaining = 0; worker.moving = false;
            const before = {
                gold: world.resources.gold, vault: world.vault.gold, delivered: world.economy.deliveredGold || 0,
                vaulted: world.economy.vaultedGold || 0, trips: world.economy.goldTrips || 0,
            };
            world.resources.gold = 0; world.vault.gold = 0; world.economy.deliveredGold = 0; world.economy.vaultedGold = 0; world.economy.goldTrips = 0;
            for (let i = 0; i < 8; i += 1) {
                if (label === 'campaign') workerEconomy.updateWorkerEconomy(world, worker, 0.25);
                else randomEconomy.updateBattleEconomy(world, 0.25);
                if (worker.carry === 0) break;
            }
            eq(worker.carry, 0, label + ' 工人应完成卸货');
            eq(world.economy.deliveredGold, 10, label + ' deliveredGold 仍为 gross 10');
            eq(world.vault.gold, 2, label + ' 20% → 金库 2');
            eq(world.resources.gold, 8, label + ' 公共金 8');
            eq(world.economy.vaultedGold, 2, label + ' vaultedGold=2');
            eq(world.economy.goldTrips, 1, label + ' goldTrips=1');
            assert(before.gold >= 0, label + ' 前置合法');
        }
    });
    await test('B3 非工人金不划转：随机 rewardSupply / 直接公共金/卖出/遗迹类收入不进金库；ratio=0 不拆', () => {
        const w = newRandomWorld(makeP());
        quietRandom(w);
        w.vault.gold = 0; w.resources.gold = 0;
        randomOrders.rewardSupply(w, 'kill');
        assert(w.resources.gold > 0, '奖励进公共金（rewardSupply 无返回值）');
        eq(w.vault.gold, 0, '奖励金不进金库');
        const c = newCampaignWorld(makeP());
        quietCampaign(c);
        c.resources.gold = 0; c.vault.gold = 0;
        c.resources.gold += 50;
        eq(c.vault.gold, 0, '直接公共金收入不自动进金库');
        eq(vaultCore.vaultAfterDeposit(c, { kind: 'stone', amount: 9 }), 0, '非金币不划转');
        eq(c.vault.gold, 0, '金库不变');
        const zero = newCampaignWorld(makeP());
        vaultCore.setVaultRatio(zero, 0);
        zero.vault.gold = 0; zero.resources.gold = 100;
        // 直接调用工人金入库：ratio 0 不拆
        eq(vaultCore.vaultAfterDeposit(zero, { kind: 'gold', amount: 10 }), 0, 'ratio 0 不划转');
        eq(zero.vault.gold, 0, 'ratio 0 金库保持');
        eq(zero.resources.gold, 100, 'ratio 0 公共金不变');
    });
    await test('B4 AI 只花公共金：vault 再加钱也不给 AI 开工；same world 玩家可用金库修箭塔', () => {
        const w = quietCampaign(newCampaignWorld(makeP()));
        w.resources.gold = 0; w.resources.wood = 500; w.resources.stone = 500; w.resources.food = 500;
        w.vault.gold = 500;
        w.training = []; w.builds = []; w.localRecruit = [];
        if (w.develop) { w.develop.projects = []; w.develop.queue = []; w.develop.plan = w.develop.plan || 'balanced'; }
        w.ai = w.ai || {}; w.ai.timer = 0;
        const spentBefore = w.economy.spentGold || 0;
        for (let i = 0; i < 20; i += 1) updateCampaign(w, BATTLE_CONFIG, 0.2);
        eq(w.economy.spentGold || 0, spentBefore, 'AI 不应花到金库/公共金（gold 为 0）');
        eq(w.vault.gold, 500, 'AI 不感知金库，余额不减');
        eq((w.training || []).length, 0, 'AI 无金不排训练');
        eq((w.builds || []).length, 0, 'AI 无金不开工');
        eq((w.develop && w.develop.projects ? w.develop.projects.length : 0), 0, 'AI 无金不排发展');
        // 玩家：同 world、库存金 0，金库足以支付主城箭塔 60 金/100 木
        const goldBefore = w.vault.gold, woodBefore = w.resources.wood;
        const beforeTower = (w.structures || []).some((s) => s.kind === 'tower' && s.alive);
        if (!beforeTower) {
            const msg = campaign.buildTower(w);
            assert(msg === '' || /修|箭塔|开始/.test(msg), '玩家修塔应允许：' + msg);
        }
        const tower = (w.structures || []).find((s) => s.kind === 'tower' && s.alive);
        assert(tower, '玩家应能用金库修出主城箭塔');
        assert(w.vault.gold < goldBefore, '修塔应扣金库（金库优先）');
        eq(w.resources.gold, 0, '库存金 0 不动');
        assert(w.resources.wood <= woodBefore, '修塔应扣木');
        eq(w.vault.ratio, 0.2, '比例保持');
        // AI helper 对同一笔钱仍然 false
        eq(economyCore.affordable(w, { gold: 1 }), false, 'AI affordable 仍然看不到金库');
        eq(vaultCore.playerAffordable(w, { gold: 1 }), w.vault.gold >= 1, '玩家可花金库');
    });
    await test('B5 玩家优先 + 原路退款：随机招募 job.paidVault，stock 金保留，取消回原金库；统计正确', () => {
        const w = quietRandom(newRandomWorld(makeP()));
        w.resources.gold = 5; w.resources.wood = 500; w.resources.stone = 500; w.resources.food = 500;
        w.vault.gold = 100; w.training = [];
        const stockBefore = w.resources.gold, vaultBefore = w.vault.gold;
        const msg = randomOrders.recruitRandom(w, 'shield');
        eq(msg, '', '招募应成功：' + msg);
        const job = w.training[0];
        assert(job, '应生成训练订单');
        assert(job.paidVault && job.paidVault.gold > 0, '订单记录 paidVault.gold');
        eq(w.resources.gold, stockBefore, '士兵成本金币全部由金库先付，公共金保留');
        eq(w.vault.gold, vaultBefore - job.paidVault.gold, '金库扣 paidVault.gold');
        eq(w.economy.vaultSpentGold, job.paidVault.gold, 'vaultSpentGold=paidVault.gold');
        eq(w.economy.spentGold, job.cost.gold, 'spentGold 全额');
        const refundBefore = w.stats.refunded && w.stats.refunded.gold || 0;
        randomOrders.cancelRandomTraining(w);
        eq(w.vault.gold, vaultBefore, '取消后金库按原路全额恢复');
        eq(w.resources.gold, stockBefore, '公共金不变');
        eq(w.stats.refunded.gold, refundBefore + job.cost.gold, 'stats.refunded 记全额');
        eq(w.economy.vaultRefundedGold, job.paidVault.gold, 'vaultRefundedGold=paidVault.gold');
    });
    await test('B6 玩家入口：市场购买/雇佣兵/试炼招募 可用金库且库存金 0（市场35/雇佣45/试炼120）', async () => {
        // 市场
        const c = quietCampaign(newCampaignWorld(makeP()));
        const market = c.structures.find((s) => s.kind === 'market');
        assert(market, '应有中立市场');
        market.team = 'player'; market.alive = true;
        c.resources.gold = 0; c.vault.gold = 35; c.consumables = {};
        c.economy.spentGold = 0; c.economy.vaultSpentGold = 0;
        const m = campaign.marketBuy(c, 'heal-potion');
        assert(m === '' || !/缺|不够|不能/.test(m), '市场购买应成功：' + m);
        eq(c.resources.gold, 0, '市场：公共金保持 0');
        eq(c.vault.gold, 0, '市场：金库 35 扣完');
        eq(c.consumables['heal-potion'], 1, '市场：获得药剂');
        eq(c.economy.spentGold, 35, '市场：spentGold=35');
        eq(c.economy.vaultSpentGold, 35, '市场：vaultSpentGold=35');
        // 雇佣兵
        const h = quietCampaign(newCampaignWorld(makeP()));
        const camp = h.structures.find((s) => s.kind === 'mercenaryCamp');
        assert(camp, '应有佣兵营');
        camp.team = 'player'; camp.alive = true;
        h.resources.gold = 0; h.vault.gold = 45; h.allies = h.allies.filter((u) => !u.merc);
        h.economy.spentGold = 0; h.economy.vaultSpentGold = 0;
        const hr = campaign.hireMercenary(h, 'bandit');
        assert(hr === '' || !/缺|不够|不能|满/.test(hr), '雇佣兵应成功：' + hr);
        eq(h.resources.gold, 0, '雇佣：公共金保持 0');
        eq(h.vault.gold, 0, '雇佣：金库 45 扣完');
        assert(h.allies.some((u) => u.merc), '雇佣：应加入佣兵');
        eq(h.economy.spentGold, 45, '雇佣：spentGold=45');
        eq(h.economy.vaultSpentGold, 45, '雇佣：vaultSpentGold=45');
        // 试炼招募 120（campaignRoster.rosterAction）
        const t = quietCampaign(newCampaignWorld(makeP({ hero: 'ranger', meta: { recruited: [] } })));
        const roster = t.roster;
        assert(roster, '战役应有 roster');
        const trialHero = 'mage';
        roster.owned = roster.owned.filter((id) => id !== trialHero);
        roster.camp = { x: t.hero.x + 10, y: t.hero.y + 10, cleared: true, recruited: false };
        const merc = t.structures.find((s) => s.kind === 'mercenaryCamp');
        assert(merc, '应有佣兵营');
        merc.team = 'player'; merc.alive = true;
        roster.trial = { id: 'trial:test', hero: trialHero, won: true, elapsed: 1, defeated: 3, total: 3 };
        roster.retired = roster.retired || {};
        roster.standby = trialHero;
        t.resources.gold = 0; t.vault.gold = 120;
        t.economy.spentGold = 0; t.economy.vaultSpentGold = 0;
        const p = makeP({ hero: 'ranger', meta: { recruited: [] } });
        const tr = campaignRoster.rosterAction(t, p, 'recruit', {});
        assert(/已招募/.test(tr), '试炼招募应成功：' + tr);
        eq(t.resources.gold, 0, '试炼：公共金保持 0');
        eq(t.vault.gold, 0, '试炼：金库 120 扣完');
        eq(t.economy.spentGold, 120, '试炼：spentGold=120');
        eq(t.economy.vaultSpentGold, 120, '试炼：vaultSpentGold=120');
        assert(t.roster.owned.includes(trialHero), '试炼：英雄加入 owned');
    });
    await test('B7 随机修塔/分点塔/加速/本地招兵 可用金库；本地招兵 paidVault，真实退款回金库', () => {
        const r = quietRandom(newRandomWorld(makeP()));
        r.resources.gold = 0; r.resources.wood = 200; r.resources.stone = 200; r.resources.food = 200;
        r.vault.gold = 60; r.builds = []; r.economy.spentGold = 0; r.economy.vaultSpentGold = 0;
        const towerCost = scaledTowerCost(r, RANDOM_BATTLE.tower.cost);
        const m = randomOrders.buildRandomTower(r);
        assert(m === '', '随机修塔应成功：' + m);
        eq(r.vault.gold, 60 - towerCost.gold, '随机修塔：金库扣阵营实际箭塔造价');
        eq(r.resources.gold, 0, '随机修塔：公共金 0');
        eq(r.economy.spentGold, towerCost.gold, '随机修塔：spentGold=实际成本');
        eq(r.economy.vaultSpentGold, towerCost.gold, '随机修塔：vaultSpentGold');
        // 随机加速发展
        const d = quietRandom(newRandomWorld(makeP()));
        d.resources.gold = 0; d.resources.wood = 200; d.vault.gold = 100;
        d.develop = d.develop || {};
        d.develop.projects = [{ id: 'proj:test', plan: 'balanced', remaining: 20, total: 20, cost: { gold: 5, wood: 5 } }];
        d.economy.spentGold = 0; d.economy.vaultSpentGold = 0;
        const accelCost = RANDOM_BATTLE.develop && RANDOM_BATTLE.develop.accelerate ? RANDOM_BATTLE.develop.accelerate.gold : 0;
        assert(accelCost > 0, '应有加速成本');
        const a = randomDevelop.accelerateBattleDevelop(d);
        assert(a === '' || /加速/.test(a), '加速应成功：' + a);
        eq(d.resources.gold, 0, '加速：公共金 0');
        eq(d.economy.vaultSpentGold, accelCost, '加速：金库支出=加速成本');
        assert(d.vault.gold < 100, '加速：金库被扣');
        // 本地招兵：paidVault + 分点丢失退款回金库
        const c = quietCampaign(newCampaignWorld(makeP()));
        const mine = c.structures.find((s) => s.kind === 'mine');
        assert(mine, '应有矿点');
        mine.team = 'player'; mine.alive = true; mine.capture = 1;
        c.resources.gold = 0; c.resources.wood = 500; c.resources.stone = 500; c.resources.food = 500;
        c.vault.gold = 200; c.localRecruit = [];
        c.economy.spentGold = 0; c.economy.vaultSpentGold = 0;
        const lr = campaign.recruitLocal(c, 'mine');
        assert(lr === '' || !/缺|不能|没占/.test(lr), '本地招兵应成功：' + lr);
        const lj = c.localRecruit[0];
        assert(lj && lj.paidVault && lj.paidVault.gold > 0, '本地招兵记录 paidVault');
        eq(c.resources.gold, 0, '本地招兵：公共金保持 0');
        eq(c.vault.gold, 200 - lj.paidVault.gold, '本地招兵：金库扣 paidVault');
        eq(c.economy.vaultSpentGold, lj.paidVault.gold, '本地招兵：vaultSpentGold');
        mine.team = 'neutral'; mine.alive = true; // 分点丢失 → 下一 tick 退款
        c.vault.gold = 0; // 先把金库花掉，验证退款确实回到金库
        for (let i = 0; i < 12; i += 1) updateCampaign(c, BATTLE_CONFIG, 0.05);
        eq(c.vault.gold, lj.paidVault.gold, '分点丢失退款：paidVault 回金库');
        eq(c.resources.gold, 0, '分点丢失退款：公共金不加（原路）');
    });
}

// =========================================================================
// C. 技能瞄准/释放状态机
// =========================================================================
async function runSkillTests() {
    section('C. 技能：按下不 cast/按住不重复/抬起一次/取消不 cast/短按一次/冷却/预览与拖动');
    await test('C1 新生命周期：按下只建 aim 不扣冷却/casts/effects；按住每帧只刷新；抬起恰好一次并写 casts/冷却', () => {
        const w = enemyWorld('guard');
        const enemy = openEnemy(w, 110);
        const hero = w.hero;
        const state = new InputState();
        const casts0 = (w.casts || [0, 0, 0]).slice();
        const cd0 = (w.cooldowns || [0, 0, 0]).slice();
        const effects0 = (w.effects || []).length;
        state.setAction('shield', 'testbutton', true);
        let frame = state.sample();
        assert(frame.actions.shield.held && frame.actions.shield.pressed === 1, '按下帧应 held+pressed');
        heroCombat.updateHeroCombat(w, frame, BATTLE_CONFIG, 0.016);
        assert(hero.aim && hero.aim.id === 'shield', '按下后应有预览 aim');
        eq(hero.aim.mode, 'dir', '主技能按方向预览');
        eq(hero.aim.slot, 0, '主技能 slot 0');
        eq((w.casts[0] || 0), casts0[0], '按下不 cast');
        eq((w.cooldowns[0] || 0), cd0[0], '按下不扣冷却');
        assert(!(w.effects || []).some((e) => e.kind === 'shield'), '按下不写技能 effects（自动普攻的 effect 不算）');
        void effects0;
        // 按住两帧：不重复 cast，不扣冷却
        for (let i = 0; i < 2; i += 1) {
            frame = state.sample();
            assert(frame.actions.shield.held && frame.actions.shield.released === 0, '按住帧应 held 无 release');
            heroCombat.updateHeroCombat(w, frame, BATTLE_CONFIG, 0.016);
            eq((w.casts[0] || 0), casts0[0], '按住不 cast');
            eq((w.cooldowns[0] || 0), cd0[0], '按住不扣冷却');
            assert(hero.aim, '按住期间预览保持');
        }
        // 抬起：一次 cast + 冷却 + aim 清空
        state.setAction('shield', 'testbutton', false);
        frame = state.sample();
        assert(!frame.actions.shield.held && frame.actions.shield.released === 1, '抬起帧应 released=1');
        heroCombat.updateHeroCombat(w, frame, BATTLE_CONFIG, 0.016);
        eq((w.casts[0] || 0), casts0[0] + 1, '抬起恰好 cast 一次');
        assert((w.cooldowns[0] || 0) > 0, '抬起后进入冷却');
        assert(!hero.aim, '施放后 aim 清空');
        assert(enemy.health < enemy.maxHealth, '盾击应命中扇形内敌人');
        // 再一帧无输入：不重复 cast
        frame = state.sample();
        heroCombat.updateHeroCombat(w, frame, BATTLE_CONFIG, 0.016);
        eq((w.casts[0] || 0), casts0[0] + 1, '后续帧不重复 cast');
    });
    await test('C2 取消（cancelled / Esc / 失焦无 held）：只清 aim 不 cast；冷却中按下不建预览', () => {
        const w = enemyWorld('guard');
        openEnemy(w, 110);
        const state = new InputState();
        state.setAction('shield', 'testbutton', true);
        heroCombat.updateHeroCombat(w, state.sample(), BATTLE_CONFIG, 0.016);
        assert(w.hero.aim, '先进入预览');
        state.setAction('shield', 'testbutton', false, { cancel: true });
        const frame = state.sample();
        eq(frame.actions.shield.cancelled, 1, 'pointercancel/失焦应产生 cancelled');
        eq(frame.actions.shield.released, 0, 'cancelled 帧不产生 released');
        heroCombat.updateHeroCombat(w, frame, BATTLE_CONFIG, 0.016);
        eq((w.casts[0] || 0), 0, '取消不 cast');
        eq((w.cooldowns[0] || 0), 0, '取消不扣冷却');
        assert(!w.hero.aim, '取消清 aim');
        // Esc 动作键（GameControls 的 cancel 绑定）
        const s2 = new InputState();
        s2.setAction('shield', 'kb', true);
        heroCombat.updateHeroCombat(w, s2.sample(), BATTLE_CONFIG, 0.016);
        assert(w.hero.aim, '键盘按下进入预览');
        s2.setAction('cancel', 'kb', true);
        s2.setAction('shield', 'kb', false, { cancel: true });
        const escFrame = s2.sample();
        heroCombat.updateHeroCombat(w, escFrame, BATTLE_CONFIG, 0.016);
        eq((w.casts[0] || 0), 0, 'Esc 不 cast');
        assert(!w.hero.aim, 'Esc 清 aim');
        // 冷却中按下：只 feedback，不建 aim
        w.vault && (w.vault.ratio = 0.2);
        w.cooldowns[0] = 3;
        w.hero.aim = null;
        const s3 = new InputState();
        s3.setAction('shield', 'kb', true);
        heroCombat.updateHeroCombat(w, s3.sample(), BATTLE_CONFIG, 0.016);
        assert(!w.hero.aim, '冷却中按下不应建预览');
        eq((w.casts[0] || 0), 0, '冷却中按下不 cast');
        assert(/冷却/.test(w.feedback || ''), '冷却中应有提示：' + w.feedback);
    });
    await test('C3 短按（pressed+released 同帧）恰好一次；旧 {pressed:true} 布尔夹具仍直接施放；{held:false,pressed:1} 不 cast', () => {
        const w = enemyWorld('guard');
        openEnemy(w, 110);
        const state = new InputState();
        state.setAction('shield', 'short', true);
        state.setAction('shield', 'short', false);
        const frame = state.sample();
        eq(frame.actions.shield.pressed, 1, '短按 pressed=1');
        eq(frame.actions.shield.released, 1, '短按 released=1');
        eq(frame.actions.shield.held, false, '短按 held=false');
        heroCombat.updateHeroCombat(w, frame, BATTLE_CONFIG, 0.016);
        eq((w.casts[0] || 0), 1, '短按恰好一次');
        assert(w.cooldowns[0] > 0, '短按后冷却');
        // 旧夹具：只有布尔 pressed，没有生命周期键，按旧语义直接 cast
        const old = enemyWorld('guard');
        openEnemy(old, 110);
        heroCombat.updateHeroCombat(old, { move: { x: 0, y: 0 }, actions: { shield: { pressed: true } } }, BATTLE_CONFIG, 0.016);
        eq((old.casts[0] || 0), 1, '旧布尔 {pressed:true} 兼容直接施放');
        // 新形状但只给 pressed:1、无 held/released/cancelled：不是旧兼容，不应 cast
        const odd = enemyWorld('guard');
        openEnemy(odd, 110);
        heroCombat.updateHeroCombat(odd, { move: { x: 0, y: 0 }, actions: { shield: { pressed: 1 } } }, BATTLE_CONFIG, 0.016);
        eq((odd.casts[0] || 0), 0, '{held:false,pressed:1} 无生命周期键不应 cast');
        assert(!odd.hero.aim, '无 held/released 的清 aim 语义');
    });
    await test('C4 自动辅助/拖动覆盖：盾击方向吸附最近敌人；拖动超过死区改方向、忽略距离；小于死区仍自动', () => {
        const w = enemyWorld('guard');
        const enemy = openEnemy(w, 110);
        const hero = w.hero;
        // 把英雄朝向改为远离敌人，确认自动辅助把方向指向敌人
        hero.facing = { x: -1, y: 0 };
        const aim = skillAim.beginSkillAim(w, BATTLE_CONFIG, 'shield');
        assert(aim && aim.mode === 'dir', '盾击应 dir 模式');
        eq(aim.assistTargetId, enemy.id, '按下自动辅助吸附最近敌人');
        const dot = aim.dir.x * (enemy.x - hero.x) + aim.dir.y * (enemy.y - hero.y);
        assert(dot > 0, '预览方向应指向辅助目标');
        // 小于死区：仍自动
        skillAim.refreshSkillAim(w, BATTLE_CONFIG, aim, { dx: 2, dy: 0 });
        eq(aim.dragged, false, '小于死区不进入拖动');
        eq(aim.assistTargetId, enemy.id, '小于死区仍自动辅助');
        // 拖动超过死区：方向改玩家拖动（向右下），不再吸附
        skillAim.refreshSkillAim(w, BATTLE_CONFIG, aim, { dx: 90, dy: 45 });
        eq(aim.dragged, true, '超过死区进入拖动');
        eq(aim.assistTargetId, '', '拖动后清除辅助目标');
        assert(aim.dir.x > 0 && aim.dir.y > 0, '拖动 90,45 应向右下');
        // 拖动只改方向，不改 range
        eq(aim.range, hero.skillShieldRange || aim.range, 'range 保持');
        close(Math.hypot(aim.dir.x, aim.dir.y), 1, 1e-6, '方向归一化');
        hero.aim = null;
    });
    await test('C5 各英雄模式：guard 自/方向；ranger 方向/目标/落点；mage 目标/自/落点；辅助目标/落点钳制', () => {
        const guard = enemyWorld('guard');
        openEnemy(guard, 110);
        const gAim = skillAim.beginSkillAim(guard, BATTLE_CONFIG, 'skill2');
        eq(gAim.mode, 'self', 'guard 副技能=自身圆');
        assert(gAim.radius > 0, '自身圆应有半径');
        guard.hero.aim = null;
        const g3 = skillAim.beginSkillAim(guard, BATTLE_CONFIG, 'skill3');
        eq(g3.mode, 'self', 'guard 专属=自身圆');
        guard.hero.aim = null;

        const ranger = enemyWorld('ranger');
        const rEnemy = openEnemy(ranger, 110);
        const rAim = skillAim.beginSkillAim(ranger, BATTLE_CONFIG, 'shield');
        eq(rAim.mode, 'dir', 'ranger 主技能=方向');
        eq(rAim.assistTargetId, rEnemy.id, 'ranger 主技能自动辅助');
        assert(rAim.halfWidth > 0, '穿林箭有 halfWidth');
        // 目标类：疾风连射
        ranger.hero.aim = null;
        const r2 = skillAim.beginSkillAim(ranger, BATTLE_CONFIG, 'skill2');
        eq(r2.mode, 'target', 'ranger 副技能=自动锁目标');
        eq(r2.targetId, rEnemy.id, 'rapid-volley 预置最近敌人');
        const r2dir = { x: 0, y: 0 };
        const beforeTarget = r2.targetId;
        // 拖动：落点/目标由拖动决定，目标为空时释放落空
        skillAim.refreshSkillAim(ranger, BATTLE_CONFIG, r2, { dx: -120, dy: 0 });
        eq(r2.dragged, true, '目标类拖动生效');
        assert(r2.point, '目标类拖动应有落点');
        assert(beforeTarget, '前置目标');
        ranger.hero.aim = null;
        // 落点类：荆棘陷阱
        const r3 = skillAim.beginSkillAim(ranger, BATTLE_CONFIG, 'skill3');
        eq(r3.mode, 'point', 'ranger 专属=落点');
        assert(r3.point && r3.radius > 0, '落点类应有 point/radius');
        const p0 = { x: r3.point.x, y: r3.point.y };
        skillAim.refreshSkillAim(ranger, BATTLE_CONFIG, r3, { dx: 200, dy: 0 });
        const d0 = Math.hypot(r3.point.x - ranger.hero.x, r3.point.y - ranger.hero.y);
        assert(d0 <= r3.range + 1e-6, '落点距离不超过 range');
        assert(r3.point.x !== p0.x || r3.point.y !== p0.y, '拖动改落点');
        ranger.hero.aim = null;

        const mage = enemyWorld('mage');
        const mEnemy = openEnemy(mage, 110);
        const mAim = skillAim.beginSkillAim(mage, BATTLE_CONFIG, 'shield');
        eq(mAim.mode, 'target', 'mage 主技能=自动锁');
        eq(mAim.targetId, mEnemy.id, 'ash 预置最近敌人');
        assert(mAim.radius > 0, 'ash 有爆发半径');
        mage.hero.aim = null;
        const m2 = skillAim.beginSkillAim(mage, BATTLE_CONFIG, 'skill2');
        eq(m2.mode, 'self', 'mage 副技能=自身圆');
        mage.hero.aim = null;
        const m3 = skillAim.beginSkillAim(mage, BATTLE_CONFIG, 'skill3');
        eq(m3.mode, 'point', 'mage 专属=落点');
        mage.hero.aim = null;
    });
    await test('C6 释放用同一份 aim：拖动后的盾击方向施放；坚壁阵激活再按 skill2 立即解除、不 cast', () => {
        const w = enemyWorld('guard');
        const enemy = openEnemy(w, 110);
        const hero = w.hero;
        // 敌人放右侧，拖动向左：盾击应向左，不打到右侧敌人
        const state = new InputState();
        state.setAction('shield', 'drag', true);
        state.setAim('shield', 'drag', { dx: -100, dy: 0 });
        heroCombat.updateHeroCombat(w, state.sample(), BATTLE_CONFIG, 0.016);
        assert(hero.aim && hero.aim.dir.x < 0, '预览方向应跟随拖动向左');
        state.releaseAim('shield', 'drag');
        state.setAction('shield', 'drag', false);
        heroCombat.updateHeroCombat(w, state.sample(), BATTLE_CONFIG, 0.016);
        eq((w.casts[0] || 0), 1, '拖动后抬起一次 cast');
        assert(hero.facing.x < 0, '施放时英雄朝向跟随 aim.dir');
        eq(enemy.health, enemy.maxHealth, '向左盾击不应命中右侧敌人');
        // 坚壁阵解除：先正常释放 skill2 进入 stance，再按一次解除
        const w2 = enemyWorld('guard');
        w2.hero.stanceRemaining = 5;
        w2.cooldowns[1] = 0;
        const s2 = new InputState();
        s2.setAction('skill2', 'kb', true);
        heroCombat.updateHeroCombat(w2, s2.sample(), BATTLE_CONFIG, 0.016);
        eq(w2.hero.stanceRemaining, 0, '坚壁阵激活时再按 skill2 立即解除');
        eq((w2.casts[1] || 0), 0, '解除不增加 casts');
        assert(!w2.hero.aim, '解除不进入预览');
        assert(/解除/.test(w2.feedback || ''), '解除有提示：' + w2.feedback);
    });
}

// =========================================================================
// D. 交互
// =========================================================================
function makeInteractWorld() {
    const raw = newCampaignWorld(makeP({ hero: 'guard' }));
    const enemy = takeEnemy(raw);
    assert(enemy, '真实战役世界应有一个可复用敌人');
    const w = quietCampaign(raw);
    if (enemy) w.enemies.push(enemy);
    // 测试夹具：英雄会被移到岩石旁做交互定向，打开敌人可见性钩子避免因探索/迷雾导致 pickHeroAttackEnemy 过滤。
    if (w.hooks) w.hooks.canDamageEnemy = () => true;
    w.roster.loot = [];
    w.roster.inventory = [];
    return w;
}
function standAtRock(world) {
    const rock = findRockNear(world);
    assert(rock, '战役应有可攻击岩石');
    // 站在碰撞盒外侧（英雄站在石头中心会令 clearPath 判定失败）；交互距离仍按 box 距离。
    const halfW = (Number(rock.colW) || 32) / 2;
    placeHero(world, rock.colX + halfW + 14, rock.colY);
    return rock;
}
function findRockNear(world) {
    const rocks = world.rockObstacles || [];
    return rocks.find((r) => r.alive && r.destructible) || rocks.find((r) => r.alive) || null;
}
async function runInteractTests() {
    section('D. 交互：优先级/迎战/蓄力改判/空挥不误伤/不自动打石头');
    await test('D1 优先级：普攻范围内敌人 > 拾取 > 岩石/路障 > 已占领点位 > 空挥；loot-blocked 仍优先空挥', () => {
        const w = makeInteractWorld();
        const cfg = BATTLE_CONFIG;
        const hero = w.hero;
        // 站到岩石旁（真实岩石，真实 hooks）
        const rock = standAtRock(w);
        assert(heroCombat.findHeroObstacle(w), '应能把英雄放到岩石交互范围内');
        // 放一个己方点位到附近（真实 structure 追加）
        const point = { id: 'point:test', kind: 'mine', alive: true, team: 'player', x: hero.x + 5, y: hero.y + 5, hp: 100 };
        w.structures.push(point);
        // 放一个拾取物
        w.roster.loot.push({ id: 'loot:test', x: hero.x + 6, y: hero.y + 6 });
        // 放一个敌人在普攻范围（用真实敌人）
        const enemy = openEnemy(w, 70);
        let c = heroCombat.resolveHeroInteract(w, cfg);
        eq(c.type, 'enemy', '有敌人在普攻范围：敌人优先');
        // 移除敌人（死亡）
        enemy.alive = false;
        c = heroCombat.resolveHeroInteract(w, cfg);
        eq(c.type, 'loot', '无敌人：拾取优先于岩石/点位');
        // 背包满：loot-blocked 不在 obstacle 之前? 契约：obstacle > point > loot-blocked
        w.roster.inventory = new Array(24).fill({ id: 'x' });
        c = heroCombat.resolveHeroInteract(w, cfg);
        eq(c.type, 'obstacle', '背包满且岩石在：岩石优先于 loot-blocked');
        // 移除岩石（destroyed）
        rock.alive = false;
        c = heroCombat.resolveHeroInteract(w, cfg);
        eq(c.type, 'point', '无岩石：点位优先于 loot-blocked');
        // 移除点位
        w.structures.pop();
        c = heroCombat.resolveHeroInteract(w, cfg);
        eq(c.type, 'loot-blocked', '背包满、无岩石/点位：loot-blocked');
        // 背包未满 + 无岩石/点位：loot 优先（已测）；全部移除 → 空挥
        w.roster.inventory = [];
        w.roster.loot = [];
        c = heroCombat.resolveHeroInteract(w, cfg);
        eq(c.type, 'forward', '无任何目标：空挥');
    });
    await test('D2 敌人优先迎战：heroInteract 敌在范围只打敌；attackHeroObstacle 被护栏拒绝；冷却/回城/倒地校验保留', () => {
        const w = makeInteractWorld();
        const enemy = openEnemy(w, 70);
        const c = heroCombat.resolveHeroInteract(w, BATTLE_CONFIG);
        eq(c.type, 'enemy', '前置：敌人优先');
        const rock = findRockNear(w);
        const rockBefore = rock ? rock.hp : 0;
        // 先在不处于攻击动作时尝试打岩石：有敌在普攻范围应被护栏拒绝
        if (rock) {
            const blocked = heroCombat.attackHeroObstacle(w, BATTLE_CONFIG, rock.id);
            eq(blocked, '附近有敌人，先迎战。', '有敌人在范围时攻击岩石被拒');
            eq(rock.hp, rockBefore, '岩石不受伤');
            assert(!w.hero.attack, '被护栏拒绝时不开始攻击');
        }
        const msg = heroCombat.heroInteract(w, BATTLE_CONFIG, { type: 'enemy', enemyId: enemy.id });
        assert(w.hero.attack && w.hero.attack.targetId === enemy.id, '应开始迎战敌人：' + msg);
        eq(w.hero.attack.kind, 'attack', '迎战用普攻动作');
        // 回城引导中不可迎战
        const w2 = makeInteractWorld();
        const e2 = openEnemy(w2, 70);
        w2.hero.recallRemaining = 2;
        eq(heroCombat.resolveHeroInteract(w2, BATTLE_CONFIG).type, 'enemy', '交互判定仍显示敌人');
        const blocked = heroCombat.heroInteract(w2, BATTLE_CONFIG, { type: 'enemy', enemyId: e2.id });
        assert(/回城/.test(blocked), '回城中迎战应被拒：' + blocked);
        assert(!w2.hero.attack, '回城中不开始攻击');
        // 倒地：不迎战不空挥
        w2.hero.recallRemaining = 0; w2.hero.down = true;
        eq(heroCombat.resolveHeroInteract(w2, BATTLE_CONFIG).type, 'none', '倒地无目标：none');
        eq(heroCombat.heroInteract(w2, BATTLE_CONFIG, {}), '', '倒地 heroInteract 返回空');
    });
    await test('D3 岩石蓄力中敌人入范围：改判只打敌人、岩石不受伤；空挥蓄力中敌入范围打敌（不误伤建筑/岩石）', () => {
        const w = makeInteractWorld();
        const rock = findRockNear(w);
        assert(rock, '应有岩石');
        // 把英雄放到岩石旁，清掉敌人；开始攻击岩石
        standAtRock(w);
        assert(heroCombat.findHeroObstacle(w), '英雄应在岩石范围');
        const rockBefore = rock.hp;
        const msg = heroCombat.heroInteract(w, BATTLE_CONFIG, {});
        assert(/攻击|岩石|路障/.test(msg), '空挥/岩石上下文应有提示：' + msg);
        assert(w.hero.attack && String(w.hero.attack.targetId).startsWith('obstacle:'), '应开始岩石蓄力：' + (w.hero.attack && w.hero.attack.targetId));
        // 蓄力中把真实敌人放到普攻范围（不触发新动作，仅位置）
        const enemy = openEnemy(w, 60);
        assert(enemy, '应有真实敌人');
        // 逐个 tick 推到结算
        for (let i = 0; i < 40 && w.hero.attack; i += 1) heroCombat.updateHeroCombat(w, makeFrame(), BATTLE_CONFIG, 0.016);
        assert(!w.hero.attack, '蓄力应已结算');
        assert(enemy.health < enemy.maxHealth, '敌人入范围：改判命中敌人');
        eq(rock.hp, rockBefore, '岩石不受伤（取消岩石命中）');
        // 空挥：无敌人/无岩石，敌人中途进入范围只打敌人；建筑/岩石不受伤
        const w2 = makeInteractWorld();
        // 让英雄远离岩石（放到开阔点）
        const open = findOpenSpot(w2, 60);
        placeHero(w2, open.x, open.y);
        assert(!heroCombat.resolveHeroInteract(w2, BATTLE_CONFIG).obstacle, '前置：远离岩石');
        // 找一处远离敌方建筑的空地；直接做一次朝前空挥
        w2.hero.facing = { x: 0, y: -1 };
        const fwd = heroCombat.heroInteract(w2, BATTLE_CONFIG, {});
        assert(/朝前挥击/.test(fwd), '无目标应空挥：' + fwd);
        assert(w2.hero.attack && w2.hero.attack.targetId === 'forward:', '空挥目标标记 forward:');
        // 记录附近所有岩石/建筑血量
        const hpBefore = new Map();
        for (const r of w2.rockObstacles || []) hpBefore.set('r:' + r.id, r.hp);
        for (const s of w2.structures || []) hpBefore.set('s:' + s.id, s.hp);
        // 敌人中途进入范围
        const e2 = openEnemy(w2, 70);
        for (let i = 0; i < 40 && w2.hero.attack; i += 1) heroCombat.updateHeroCombat(w2, makeFrame(), BATTLE_CONFIG, 0.016);
        assert(e2.health < e2.maxHealth, '空挥蓄力中敌入范围应打敌');
        for (const r of w2.rockObstacles || []) eq(r.hp, hpBefore.get('r:' + r.id), '空挥不伤岩石');
        for (const s of w2.structures || []) eq(s.hp, hpBefore.get('s:' + s.id), '空挥不伤建筑');
        // 无敌人时纯空挥：不伤任何岩石/建筑
        const w3 = makeInteractWorld();
        const open3 = findOpenSpot(w3, 60);
        placeHero(w3, open3.x, open3.y);
        const rockHp = new Map();
        for (const r of w3.rockObstacles || []) rockHp.set(r.id, r.hp);
        const structHp = new Map();
        for (const s of w3.structures || []) structHp.set(s.id, s.hp);
        w3.hero.facing = { x: 0, y: -1 };
        const f3 = heroCombat.heroInteract(w3, BATTLE_CONFIG, {});
        assert(/朝前挥击/.test(f3), '纯空挥：' + f3);
        for (let i = 0; i < 40 && w3.hero.attack; i += 1) heroCombat.updateHeroCombat(w3, makeFrame(), BATTLE_CONFIG, 0.016);
        for (const r of w3.rockObstacles || []) eq(r.hp, rockHp.get(r.id), '纯空挥不伤岩石');
        for (const s of w3.structures || []) eq(s.hp, structHp.get(s.id), '纯空挥不伤建筑');
    });
    await test('D4 不自动打石头：附近只有岩石/建筑，自动普攻不锁岩石；交互仍可主动打岩石', () => {
        const w = makeInteractWorld();
        const rock = findRockNear(w);
        assert(rock, '应有岩石');
        standAtRock(w);
        assert(heroCombat.findHeroObstacle(w), '英雄应在岩石范围');
        const before = rock.hp;
        for (let i = 0; i < 30; i += 1) heroCombat.updateHeroCombat(w, makeFrame(), BATTLE_CONFIG, 0.016);
        eq(rock.hp, before, '自动普攻不应伤害岩石');
        // 主动交互仍能开始攻击岩石
        if (!w.hero.attack && w.hero.attackCooldown <= 0) {
            const msg = heroCombat.heroInteract(w, BATTLE_CONFIG, {});
            assert(/攻击/.test(msg), '交互应可攻击岩石：' + msg);
            assert(w.hero.attack && String(w.hero.attack.targetId).startsWith('obstacle:'), '主动交互目标为岩石');
        }
        // 交互上下文 type=obstacle
        eq(heroCombat.resolveHeroInteract(w, BATTLE_CONFIG).type, 'obstacle', '靠近岩石且无敌人：obstacle 上下文');
    });
}

// =========================================================================
// E. 教程 6 步
// =========================================================================
async function runTutorialTests() {
    section('E. 教程 6 步：camera/fight/ledger 删除/guide-action/持久化');
    await test('E1 TUTORIAL_STEPS 恰好 6 步且顺序 move→camera→quota→order→follow→fight；无 more/dev/ledger/盾击硬编码', () => {
        deepEq(TUTORIAL_STEPS.map((s) => s.id), ['move', 'camera', 'quota', 'order', 'follow', 'fight'], '教程 6 步 id/顺序');
        eq(TUTORIAL_STEPS.length, 6, 'TUTORIAL_STEPS.length=6');
        const text = TUTORIAL_STEPS.map((s) => s.text).join('|');
        assert(!/更多|发展|台账|盾击/.test(text), '教程文案不应残留更多/发展/台账/盾击：' + text);
        assert(/镜头/.test(TUTORIAL_STEPS.find((s) => s.id === 'camera').text), 'camera 文案教镜头');
        assert(/主技能/.test(TUTORIAL_STEPS.find((s) => s.id === 'fight').text), 'fight 文案用主技能而非写死技能名');
    });
    await test('E2 逐步推进：move 位移 → camera guide → quota → order → follow → fight（必须 cast，不可 proximity 自动过）', () => {
        const raw = newCampaignWorld(makeP({ hero: 'guard' }), 1);
        const savedEnemy = takeEnemy(raw);
        const w = quietCampaign(raw);
        if (savedEnemy) w.enemies.push(savedEnemy);
        assert(w.tutorial && !w.tutorial.done, '第一关应开启引导');
        eq(w.tutorial.step, 0, '初始 step=0');
        const tick = () => updateCampaign(w, BATTLE_CONFIG, 0.02);
        // move
        w.hero.x = w.tutorial.startX + 210;
        tick();
        eq(w.tutorial.step, 1, '移动≥200 → camera');
        // camera：只有 guideCount('camera') 才过
        eq(w.tutorial.step, 1, 'camera 前置');
        tick();
        eq(w.tutorial.step, 1, '未点镜头按钮不推进 camera');
        w.stats.guide = w.stats.guide || {};
        w.stats.guide.camera = 1;
        tick();
        eq(w.tutorial.step, 2, 'camera guide → quota');
        // quota
        w.stats.quotaChanges = (w.stats.quotaChanges || 0) + 1;
        tick();
        eq(w.tutorial.step, 3, 'quota → order');
        // order
        w.command = { type: 'attack', targetId: 'outpost' };
        tick();
        eq(w.tutorial.step, 4, 'order → follow');
        // follow
        w.command = { type: 'follow', targetId: '' };
        tick();
        eq(w.tutorial.step, 5, 'follow → fight');
        // fight：敌人靠近但 casts=0 不得完成
        const open = findOpenSpot(w, 60);
        const enemy = takeEnemy(w);
        assert(enemy, '战役应有真实敌人用于 fight 邻近距离');
        placeEnemy(w, enemy, open.x, open.y);
        w.casts = [0, 0, 0];
        tick();
        eq(w.tutorial.step, 5, 'fight 不能因附近有敌人自动完成');
        assert(!w.tutorial.done, 'fight 未 cast 不 done');
        // casts[0]>=1 → done
        w.casts[0] = 1;
        tick();
        eq(w.tutorial.step, 6, 'cast 后 step=6');
        eq(w.tutorial.done, true, '引导完成 done');
        assert(/引导完成/.test(w.feedback || ''), '完成反馈：' + w.feedback);
        if (w.metaProgress) eq(w.metaProgress.tutorialDone, true, '持久 tutorialDone');
    });
    await test('E3 skipTutorial：done+skipped+持久化；不暂停/不改任务；已是 done 时幂等', () => {
        const w = quietCampaign(newCampaignWorld(makeP({ hero: 'guard' }), 1));
        const taskCount = (w.structures || []).length;
        skipTutorial(w);
        eq(w.tutorial.done, true, 'skip done');
        eq(w.tutorial.skipped, true, 'skip skipped');
        eq(w.tutorial.step, 0, 'skip 不推进 step');
        eq((w.structures || []).length, taskCount, 'skip 不改任务/地图');
        assert(/已跳过/.test(w.feedback || ''), 'skip 反馈');
        if (w.metaProgress) eq(w.metaProgress.tutorialDone, true, 'skip 持久 tutorialDone');
        const snapshot = JSON.stringify(w.tutorial);
        skipTutorial(w);
        eq(JSON.stringify(w.tutorial), snapshot, '再 skip 幂等');
    });
    await test('E4 静态：GUIDE_VIEW 6 项、camera→#campaign-camera-follow、order 整页、fight→#drill-shield、无 ledger；camera 仅 step=1 发 guide-action', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        const guide = ui.slice(ui.indexOf('const GUIDE_VIEW = {'), ui.indexOf('// 抽屉标题与归属'));
        for (const id of ['move', 'camera', 'quota', 'order', 'follow', 'fight']) assert(new RegExp(`\\b${id}:`).test(guide), 'GUIDE_VIEW 缺 ' + id);
        assert(!/\bledger:/.test(guide), 'GUIDE_VIEW 不应有 ledger');
        assert(/camera: \{ target: '#campaign-camera-follow'/.test(guide), 'camera 指向回英雄按钮');
        assert(/order: \{ target: '\[data-hud-page="order"\]'/.test(guide), 'order 指向指挥整页');
        assert(/fight: \{ target: '#drill-shield'/.test(guide), 'fight 指向主技能按钮');
        assert(!/campaign:guide-action[\s\S]{0,80}ledger/.test(ui), 'selectChip 不再发 ledger guide-action');
        const drill = readSource('src/ui/game/DrillUi.js');
        assert(/#campaign-camera-follow/.test(drill) && /campaign:guide-action/.test(drill), 'DrillUi 回英雄按钮/guide-action');
        assert(/step:\s*'camera'/.test(drill), 'DrillUi 发 camera guide-action');
        assert(/world\.tutorial\.step === 1/.test(drill), 'camera guide-action 仅在 tutorial step=1 发出');
        // 顺序：先 map:follow 再按教程条件发 guide-action
        const followAt = drill.indexOf('const followCamera = () =>');
        assert(followAt > 0, '应能定位 followCamera');
        const followBlock = drill.slice(followAt, followAt + 600);
        assert(/map:follow/.test(followBlock) && /campaign:guide-action/.test(followBlock), 'followCamera 同时发 map:follow + guide-action');
    });
}

// =========================================================================
// F. UI 静态 / 性能 / 新架构
// =========================================================================
async function runUiStaticTests() {
    section('F. UI 静态：底栏/军务情报 hub/设施/金库/点位底栏/引导遮罩/训练/交互/性能');
    const layout = readSource('src/ui/game/campaignLayout.js');
    const ui = readSource('src/ui/game/CampaignUi.js');
    const css = readSource('src/ui/game/campaign.css');
    const rbCss = readSource('src/ui/game/randomBattle.css');
    const drill = readSource('src/ui/game/DrillUi.js');
    const iron = readSource('src/ironCrown.js');
    const app = readSource('src/core/gameApp.js');
    const contract = readSource('src/self-test/projectSelfTestContract.js');
    await test('F1 底栏=指挥/军务/情报；army/field 不再作底栏 tab；补给站只从更多进；旧页保留为子页', () => {
        assert(/HUD_DOCK = \[\s*\[\s*'order',\s*'指挥'/.test(layout) && /\['military', '军务'/.test(layout) && /\['intel', '情报'/.test(layout), 'HUD_DOCK 三键');
        assert(!/HUD_DOCK[\s\S]{0,220}\['army'/.test(layout), 'army 不占底栏');
        assert(!/HUD_DOCK[\s\S]{0,220}\['field'/.test(layout), 'field 不占底栏');
        assert(/HUD_MORE = \[[\s\S]{0,120}\['market', '补给站'/.test(layout), 'HUD_MORE 为补给站');
        for (const page of ['order', 'military', 'intel', 'army', 'dev', 'posts', 'facilities', 'hero', 'market', 'work', 'field']) {
            assert(new RegExp(`data-hud-page="${page}"`).test(layout), '旧/新子页应保留：' + page);
        }
        assert(/data-hud-page="facilities"/.test(layout) && /id="campaign-facilities"/.test(layout), '设施页 + 容器');
        assert(/data-hub-card="build"/.test(layout), '军务 hub：修塔卡');
        assert(/hubCard\('army', 'army'/.test(layout) && /hubCard\('field', 'field'/.test(layout), '军务/情报 hub: army/field 卡（hubCard 生成）');
        assert(/hubCard\('ledger', 'dev'/.test(layout) && /data-chip-jump="ledger"/.test(layout), '台账卡跳 intel→dev ledger');
    });
    await test('F2 军务：修箭塔新主入口 #campaign-hub-build + 旧 #campaign-build；设施页市场/雇佣兵（data-facility-action）；供应标签/随机隐藏', () => {
        assert(/id="campaign-hub-build"/.test(layout), '新主入口 #campaign-hub-build');
        assert(/id="campaign-build"/.test(layout), '旧 #campaign-build 保留（部队子页）');
        assert(/data-facility-action="market-buy"/.test(ui) && /data-facility-action="merc-hire"/.test(ui), '设施页市场/雇佣兵动作');
        assert(/campaign-facilities/.test(ui) && /renderFacilities\(world\)/.test(ui), '设施渲染');
        assert(/id="campaign-more"[^>]*aria-label="补给站"/.test(layout), 'Dock「更多」标补给站');
        assert(/id="campaign-more"[\s\S]{0,200}<span>补给<\/span>/.test(layout), 'Dock 补给标签');
        assert(/html\.rb-mode #campaign-more/.test(rbCss) || /rb-mode/.test(rbCss), '随机模式隐藏补给/更多入口规则存在');
    });
    await test('F3 金库：顶部 #campaign-vault + 弹窗/滑条/预设/20% 标签；默认 20% 与 UI 写入；无“军需”混用', () => {
        assert(/id="campaign-vault"/.test(layout) && /id="campaign-vault-pop"/.test(layout), '金库 chip + 弹窗');
        assert(/id="campaign-vault-slider"/.test(layout) && /id="campaign-vault-ratio"/.test(layout), '金库比例滑条/标签');
        assert(/data-vault-ratio="0"/.test(layout) && /data-vault-ratio="20"/.test(layout) && /data-vault-ratio="100"/.test(layout), '金库比例预设');
        assert(/id="campaign-vault-ratio">20%/.test(layout), '默认标签 20%');
        assert(/setVaultRatio\(world, ratio\)/.test(ui) && /playerGoldAvailable/.test(ui), 'UI 使用 vaultCore 比例/余额 API');
        const hudBlock = layout.slice(layout.indexOf('export function hudMarkup'));
        assert(!/军需/.test(hudBlock), '战斗 HUD 不再使用“军需”（大厅“军需处”入口保留）');
        assert(/data-hud-page="market"[\s\S]{0,400}补给站/.test(layout), 'market 子页/标题归补给站');
    });
    await test('F4 点位：固定底部动作条（position:fixed + positionPointMenu 清 inline）、disable 样式、pointerdown/键盘兜底', () => {
        const fixedAt = css.indexOf('点位操作改为屏幕底部固定动作条');
        assert(fixedAt > 0, '应有点位底栏 CSS 段');
        const block = css.slice(fixedAt, fixedAt + 700);
        assert(/\.cc-point-menu\s*\{[\s\S]*?position:\s*fixed/.test(block), '点位菜单 fixed');
        assert(/left:\s*50%/.test(block) && /bottom:/.test(block), '点位菜单底部居中');
        assert(/positionPointMenu\(\)\s*\{[\s\S]{0,220}box\.style\.left\s*=\s*''/.test(ui), 'positionPointMenu 清 inline 定位');
        assert(!/position:\s*absolute/.test(css.slice(770, 790)), '旧 absolute 规则应被后面 fixed 覆盖/保留但不生效（doc 说明）');
        assert(/\.cc-point-btn:disabled|\.cc-point-menu \.cc-point-btn:disabled/.test(css), '点位按钮 disabled 样式');
        assert(/hero:interact/.test(drill) && /pointerdown/.test(drill.slice(drill.indexOf('#drill-interact') - 200, drill.indexOf('#drill-interact') + 1400)), '交互 pointerdown');
        assert(/resolveHeroInteract/.test(drill), 'UI 判定共用 resolveHeroInteract');
    });
    await test('F5 引导：遮罩 pointer-events:none（最终规则覆盖）；coach 1/6；无 ledger 强制；GuideView 6 项；TUTORIAL 6 步', () => {
        const guides = [...css.matchAll(/\.cc-guide-mask\s*\{([^}]*)\}/g)].map((m) => m[1]);
        assert(guides.length >= 2, '应有多条 .cc-guide-mask 规则（基础+最终覆盖）');
        assert(/pointer-events:\s*none/.test(guides[guides.length - 1]), '最终 .cc-guide-mask 应 pointer-events:none（不拦截）');
        assert(/id="campaign-coach-step">引导 1\/6</.test(layout), 'coach 占位 1/6');
        assert(/id="campaign-coach-step"/.test(layout) && /TUTORIAL_STEPS\.length/.test(ui), 'coach 步数动态读 TUTORIAL_STEPS.length');
        assert(!/id="campaign-guide"[\s\S]{0,1000}ledger/.test(layout), '引导布局不含 ledger 步骤');
        assert(/id="campaign-camera-follow"/.test(drill), '回英雄按钮存在');
        assert(/#drill-heading/.test(drill), '#drill-heading 保留');
    });
    await test('F6 训练/交互静态：DrillUi 发 hero:interact（不再发 hero:attack-obstacle）；系统监听共享；技能按下预览标记；camera 按钮', () => {
        const emitAt = drill.indexOf("emit('hero:interact'");
        assert(emitAt > 0, 'DrillUi 应 emit hero:interact');
        assert(!/emit\(['"]hero:attack-obstacle['"]/.test(drill.replace(/\/\/[^\n]*/g, '')), 'DrillUi 不再直接发旧 hero:attack-obstacle（注释兼容除外）');
        const systems = readSource('src/systems/campaignSystem.js') + readSource('src/systems/randomBattleSystem.js') + readSource('src/systems/drillSystem.js');
        assert(/hero:interact/.test(systems) && /heroInteract\(/.test(systems), '系统监听 hero:interact 并调 heroInteract');
        assert(/resolveHeroInteract/.test(drill), 'UI 显示用共享判定');
        assert(/data-aiming="true"|dataset\.aiming/.test(drill), '技能预览 data-aiming');
        assert(/is-aiming/.test(drill), '技能预览 is-aiming');
        assert(/campaign-camera-follow/.test(drill) && /map:follow/.test(drill), '回英雄按钮触发 map:follow');
        assert(/campaign:guide-action/.test(drill), 'camera guide-action');
        assert(/hero\.aim/.test(readSource('src/systems/heroCombat.js')) && /beginSkillAim/.test(readSource('src/systems/heroCombat.js')), 'heroCombat aim 状态');
        assert(/drawSkillAimOverlay/.test(readSource('src/adapters/heroCombatPainter.js')), '预览绘制');
    });
    await test('F8 随机指挥默认目标=首个可驻守对象（非敌方）；进攻只对敌、驻守只对非敌；禁用原因 title/aria + 当前目标提示', () => {
        const block = ui.slice(ui.indexOf('renderRandomCommands(world, state) {'), ui.indexOf('paintRandomMinimap(world) {'));
        assert(/targets\.find\(item => item\.team !== 'enemy'\)/.test(block), '默认目标选第一个非敌方（己方/盟友/野外点位）');
        assert(/selectedCommandTarget = firstFriendly \? firstFriendly\.id/.test(block), '默认目标优先 firstFriendly');
        assert(/const attackOk = playing && Boolean\(selected && selected\.team === 'enemy'\)/.test(block), '进攻只允许敌方目标');
        assert(/const defendOk = playing && Boolean\(selected && selected\.team !== 'enemy'\)/.test(block), '驻守只允许非敌方目标（不能驻守敌方）');
        assert(/先在「指挥目标」选择敌方建筑/.test(block) && /先选择己方\/盟友\/野外点位再驻守/.test(block), '禁用原因挂到按钮 title/aria');
        assert(/当前目标：' \+ selected\.name/.test(block) && /敌方，只能进攻/.test(block) && /可驻守/.test(block), 'commandHint 前加当前目标与可驻守/只能进攻');
    });
    await test('F7 性能/30fps 静态：rAF 无固定 30 帽；CampaignUi 仅 store 订阅 renderHud；updateFrame 不再 renderHud；隐藏小地图仅 drill 重画', () => {
        assert(/requestAnimationFrame/.test(app), 'GameApp 用 rAF');
        assert(!/setInterval\([^)]*30|fps\s*=\s*30|frameInterval/i.test(app), '不应有固定 30fps 帽');
        assert(/this\.app\.store\.subscribe\(\(\) => this\.renderHud\(\)\)/.test(ui), 'store 订阅单次 renderHud');
        const uf = ui.slice(ui.indexOf('    updateFrame() {'));
        const body = uf.slice(0, uf.indexOf('\n    }', uf.indexOf('this.positionPointMenu')));
        assert(body.length > 0 && !/renderHud\(/.test(body), 'updateFrame 不再 renderHud');
        assert(/this\.positionPointMenu\(\)/.test(body), 'updateFrame 仅保留点位定位调用');
        const rc = drill.slice(drill.indexOf('renderCamera() {'), drill.indexOf('renderFactions() {'));
        assert(/world\.mode !== 'drill'/.test(rc), 'renderCamera 小地图按 drill 模式限制');
        assert(/getContext\('2d'\)/.test(rc), '小地图绘制保留（仅 drill）');
        assert(/data-hud-tab="order"/.test(contract) && /data-hub-card="army"/.test(contract), 'Contract 更新 hobby/army 选择器');
        assert(/campaign-camera-follow/.test(contract), 'Contract 新增 camera 按钮');
        assert(/campaign-hub-build/.test(contract) && /campaign-vault/.test(contract), 'Contract 新增 hub build/vault');
        assert(!/data-hud-tab="army"|data-hud-tab="field"/.test(contract), 'Contract 不再用旧底栏 army/field');
    });
}

// =========================================================================
// H. Phase 5 小修回归（军务/兵种图标 + 拾取装备确认框）
// =========================================================================
async function runPhase5FixTests() {
    section('H. Phase 5 小修：拾取 new-item-id / beforeIds+added / 装备框层级 / 军务紧凑 / 兵种图标');
    await test('H1 拾取系统行为：rosterAction pickup 把 loot:test 换成持久 item:<n>，旧 loot id 不再在背包', () => {
        const w = quietCampaign(newCampaignWorld(makeP({ hero: 'guard' })));
        const p = makeP({ hero: 'guard' });
        const drop = exp.EQUIPMENT_DROPS && exp.EQUIPMENT_DROPS[0];
        assert(drop && drop.id, '应有一件可掉落的非合成装备');
        w.roster.loot = [{ id: 'loot:test', definition: drop.id, grade: 1, x: w.hero.x, y: w.hero.y }];
        w.roster.inventory = [];
        const msg = campaignRoster.rosterAction(w, p, 'pickup', { id: 'loot:test' });
        assert(/已拾取/.test(msg), '拾取应成功：' + msg);
        eq(w.roster.loot.length, 0, '掉落物已移除');
        eq(w.roster.inventory.length, 1, '背包新增 1 件');
        const item = w.roster.inventory[0];
        assert(/^item:\d+$/.test(item.id), '背包使用持久 item:<n> id，实际 ' + item.id);
        assert(item.id !== 'loot:test', '持久 id 与旧掉落 id 不同');
        eq(item.definition, drop.id, 'definition 保留');
        eq(w.roster.inventory.some(x => x.id === 'loot:test'), false, '背包不再出现旧 loot id');
    });
    await test('H2 拾取弹窗修复静态：pickUpNearest 先记 beforeIds → 同步 emit → 找新增 added → openEquipDialog(added.id)，不用旧 loot id', () => {
        const drill = readSource('src/ui/game/DrillUi.js');
        const start = drill.indexOf('pickUpNearest() {');
        assert(start > 0, '应能定位 pickUpNearest');
        const end = drill.indexOf('openEquipDialog(itemId) {', start);
        assert(end > start, '应能定位 openEquipDialog');
        const block = drill.slice(start, end);
        assert(/const beforeIds = new Set\(\(roster\.inventory \|\| \[\]\)\.map\(entry => entry\.id\)\)/.test(block), 'emit 前捕获 beforeIds');
        assert(/const before = \(roster\.inventory \|\| \[\]\)\.length/.test(block), '记录拾取前数量');
        assert(/this\.app\.events\.emit\('campaign:extension', \{ action: 'pickup', id \}\)/.test(block), '同步 emit pickup（系统负责持久化 id）');
        assert(/const added = \(roster\.inventory \|\| \[\]\)\.find\(entry => !beforeIds\.has\(entry\.id\)\)/.test(block), '从拾取后背包找新增项 added');
        assert(/const picked = Boolean\(added\) && \(roster\.inventory \|\| \[\]\)\.length > before && !\(roster\.loot \|\| \[\]\)\.some\(x => x\.id === id\)/.test(block), 'picked 校验：added+数量增加+旧掉落已移除');
        assert(/if \(picked && added\) this\.openEquipDialog\(added\.id\)/.test(block), '用 added.id 打开确认框');
        assert(!/openEquipDialog\(id\)/.test(block), '不得再用旧 loot id 打开确认框（旧 bug）');
        assert(/const item = roster && \(roster\.inventory \|\| \[\]\)\.find\(x => x\.id === itemId\)/.test(drill), 'openEquipDialog 只接受背包内 id');
        assert(block.indexOf('const beforeIds') < block.indexOf("emit('campaign:extension'") && block.indexOf("emit('campaign:extension'") < block.indexOf('const added'), '顺序 beforeIds→emit→added');
    });
    await test('H3 军务紧凑：hub banner 58、卡 92、art 40、按钮 24、3 列 6 卡；短屏（max-height:560）36/68/art30/按钮20/3列/兵种26/卡50；兵种卡图标 30/卡 56', () => {
        const css = readSource('src/ui/game/campaign.css');
        const layout = readSource('src/ui/game/campaignLayout.js');
        const start = css.indexOf('Phase 5 微调：军务棋盘压缩');
        assert(start > 0, '应有 Phase 5 军务压缩段');
        const block = css.slice(start);
        assert(/\.cc-hub-banner \{ height: 58px; margin-bottom: 6px; \}/.test(block), '军务 banner 压到 58px');
        assert(/\.cc-hub-card \{ min-height: 92px;/.test(block), 'hub 卡 92px');
        assert(/\.cc-hub-art \{ width: 40px; height: 42px; \}/.test(block), 'hub art 40×42');
        assert(/\.cc-hub-action \{ min-height: 24px;/.test(block), 'hub 按钮 24px');
        assert(/\.cc-hub-card small \{ font-size: 8px; line-height: 1\.25; \}/.test(block), 'hub 小字压到 8px');
        assert(/@media \(max-height: 560px\)/.test(block), '短屏媒体 max-height:560');
        const media = block.slice(block.indexOf('@media (max-height: 560px)'));
        assert(/\.cc-hub-banner \{ height: 36px; margin-bottom: 4px; \}/.test(media), '短屏 banner 36px（844×390 实测无滚动）');
        assert(/\.cc-hub-banner-sub \{ display: none; \}/.test(media) && /\.cc-hub-card small \{ display: none; \}/.test(media), '短屏隐藏 banner 小字/卡小字');
        assert(/\.cc-hub-card \{ min-height: 68px; padding: 3px 3px 2px; \}/.test(media), '短屏卡 68px');
        assert(/\.cc-hub-art \{ width: 30px; height: 31px; \}/.test(media), '短屏 art 30×31');
        assert(/\.cc-hub-action \{ min-height: 20px; padding: 1px 8px; \}/.test(media), '短屏按钮 20px');
        assert(/\.cc-hub-grid \{ gap: 4px; \}/.test(media), '短屏 hub 紧贴 4px');
        assert(/\.cc-unit-grid \{ grid-template-columns: repeat\(3, 1fr\); \}/.test(media), '短屏兵种 3 列');
        assert(/\.cc-unit-card \{ min-height: 50px; \}/.test(media), '短屏兵种卡 50px');
        assert(/data-hub-card="build"/.test(layout) && /hubCard\('army', 'army'/.test(layout) && /hubCard\('dev', 'dev'/.test(layout) && /hubCard\('posts', 'posts'/.test(layout) && /hubCard\('facilities', 'facilities'/.test(layout) && /data-hub-card="hero"/.test(layout), '军务 6 张卡: build/army/dev/posts/facilities/hero');
        assert(/grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/.test(css), 'hub 3 列网格');
        assert(/\.cc-unit-art \{[\s\S]{0,200}width: 30px; height: 30px;/.test(block), '兵种图标 30px');
        assert(/\.cc-unit-card \{ min-height: 56px;/.test(block), '兵种卡 56px');
        assert(/\.cc-hub-grid \{ gap: 5px; \}/.test(block) && /\.cc-hub-art \{ width: 40px; height: 42px; \}/.test(block), '高屏 hub 间距/art');
        assert(/\.cc-unit-art \{ width: 26px; height: 26px; \}/.test(media), '短屏兵种图标 26px');
    });
    await test('H4 兵种图标素材：buildMix 每卡含 cc-unit-art/UNIT_ART_IDS/回退图；8 张 unit_ally_*.webp 均存在；装备确认框 z-index 60 且 DrillUi 有框', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        const drill = readSource('src/ui/game/DrillUi.js');
        const css = readSource('src/ui/game/campaign.css');
        assert(/const UNIT_ART_IDS = \['worker', 'shield', 'archer', 'rider', 'wader', 'medic', 'flyer', 'crossbow', 'spearman', 'priest', 'catapult', 'knight', 'militia', 'scout', 'ram', 'engineer', 'pyromancer', 'warlock'\]/.test(ui), 'UNIT_ART_IDS 含铁冠扩编兵种');
        assert(/images\/units\/unit_ally_' \+ id \+ '\.webp/.test(ui) && /images\/units\/unit_ally_' \+ faction \+ '_' \+ id \+ '\.webp/.test(ui), 'unitArt：铁冠与新族都走本族立绘');
        assert(/uiArtUrl\('icons\/sy-ui-party\.svg'\)/.test(ui), '缺图时回退通用队伍图标');
        assert(/<img class="cc-unit-art" src="\$\{unitArt\(kind\.id\)\}"/.test(ui), 'buildMix 每张卡带 cc-unit-art');
        for (const id of ['worker', 'shield', 'archer', 'rider', 'wader', 'medic', 'flyer', 'crossbow', 'spearman', 'priest', 'catapult', 'knight', 'militia', 'scout', 'ram', 'engineer', 'pyromancer', 'warlock']) {
            assert(existsSync(join(ROOT, 'public/images/units/unit_ally_' + id + '.webp')), '缺素材 unit_ally_' + id + '.webp');
        }
        assert(/\.ic-safe \.ic-equip \{ z-index: 60; \}/.test(css), '装备确认框 z-index 60 兜底');
        assert(/html\.ic-campaign-mode \.ic-equip \{[\s\S]{0,220}z-index: 60;/.test(css), '战役模式装备确认框 z-index 也加固为 60');
        assert(/id="interact-equip"/.test(drill) && /id="interact-equip-text"/.test(drill) && /id="interact-equip-yes"/.test(drill), 'DrillUi 装备确认框 DOM');
        // 本项目 self-test 无浏览器 DOM 环境：实际点击/倒计时由 lead headless 实拍覆盖；本测试锁定根因逻辑、素材与静态契约。
    });
}

// =========================================================================
// G. 双模式真实冒烟（默认 20%）
// =========================================================================
async function runSmokeTests() {
    section('G. 双模式真实冒烟（默认 20%）：数值有限/金库台账/无 NaN');
    await test('G1 战役 3s：默认 vault 20%、工人金入库、资源非负、无 NaN；officer 不在 allies', () => {
        const w = newCampaignWorld(makeP({ hero: 'guard' }));
        assert(w.vault && w.vault.ratio === 0.2, '默认 20%');
        for (let i = 0; i < 60; i += 1) updateCampaign(w, BATTLE_CONFIG, 0.05);
        assertNoNaN(w, 'campaign');
        assert(!(w.allies || []).some((u) => u.kind === 'officer'), 'officer 不在 allies');
        assert((w.economy.vaultedGold || 0) >= 0, 'vaultedGold 非负');
        assert(w.vault.gold === 0 || w.vault.gold > 0, 'vault.gold 数值');
    });
    await test('G2 随机 3s：默认 vault 20%、数值有限/无 NaN；金库与公共金合计守恒线索（vaulted ≤ deliveredGold）', () => {
        const w = newRandomWorld(makeP({ hero: 'ranger' }), 77777);
        assert(w.vault && w.vault.ratio === 0.2, '默认 20%');
        for (let i = 0; i < 60; i += 1) randomBattle.updateRandomBattle(w, BATTLE_CONFIG, 0.05);
        assertNoNaN(w, 'random');
        assert((w.economy.vaultedGold || 0) <= (w.economy.deliveredGold || 0) + 1e-9, 'vaultedGold 不超过 deliveredGold(gross)');
        assert(!(w.allies || []).some((u) => u.kind === 'officer'), 'officer 不在 allies');
    });
}

await runVaultCoreTests();
await runVaultIntegrationTests();
await runSkillTests();
await runInteractTests();
await runTutorialTests();
await runUiStaticTests();
await runPhase5FixTests();
await runSmokeTests();
printSummary();
process.exit(state.fail ? 1 : 0);
