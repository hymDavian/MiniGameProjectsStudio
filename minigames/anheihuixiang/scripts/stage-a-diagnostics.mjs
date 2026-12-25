/** 在独立进程比较同一局的开/关结果；不启动平台，不读写真实档案。Node >= 22.15。 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const mode = process.argv[2];
if (!['dev', 'off', 'prod'].includes(mode)) {
    const run = (name) => JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), name], { encoding: 'utf8' }));
    const enabled = run('dev');
    for (const name of ['off', 'prod']) {
        const disabled = run(name);
        assert.deepEqual(disabled.records, []);
        assert.deepEqual(disabled.result, enabled.result, `${name}: 开关改变了结算或随机序列`);
    }
    const rows = enabled.records;
    const sample = [
        rows.find((r) => r.action === 'fireball'),
        rows.find((r) => r.event === 'weights'),
        rows.find((r) => r.rareGuaranteed && r.tier === 'elite'),
        rows.find((r) => r.pityTriggered),
        rows.find((r) => r.reason === 'buy_potion'),
        rows.find((r) => r.event === 'display'),
        rows.find((r) => r.event === 'ad' && r.status === 'cancelled'),
        rows.find((r) => r.event === 'ad' && r.delivered),
    ];
    const summary = `A5 通过：${rows.length} 条记录；开发显式开启 / 默认关闭 / 正式禁用，结算及随机序列一致，容量与脱敏通过。`;
    const output = mode === '--all' ? rows : { summary, sample };
    await new Promise((done) => process.stdout.write(`${JSON.stringify(output, null, 2)}\n`, done));
    process.exit(0);
}

const marker = 'PRIVATE_FIXTURE';
const store = new Map();
const cfg = JSON.parse(readFileSync(new URL('../src/config/game.json', import.meta.url), 'utf8'));
globalThis.window = {
    __PM_PROJECT_CONFIGS__: { 'src/config/game.json': cfg },
    location: { search: mode === 'off' ? '?gm=1' : '?stageADiag=1' },
};
globalThis.localStorage = window.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
};
globalThis.fetch = () => { throw new Error('回归禁止联网'); };
let response;
let claims = 0;
let failClaim = false;
globalThis.fixtureAds = {
    isSdkLoaded: () => true,
    isAdSupported: async () => true,
    showRewardVideoAd: async () => response,
};
globalThis.fixtureAssets = {
    StartAsync: async () => ({ uid: marker }),
    ClaimActivityAsync: async () => {
        claims++;
        if (failClaim) throw new Error(marker);
        return { receipt: marker };
    },
    GetAssetsAsync: async () => ({ uid: marker, items: [{ kind: 'currency', key: 'ember', amount: 30 }] }),
};
// 只在测试进程注入开发构建常量和服务替身，不在游戏中留测试开关或发奖捷径。
registerHooks({
    load(url, context, next) {
        if (url.endsWith('/services/RewardAdService.js')) {
            return { shortCircuit: true, format: 'module', source: 'export const rewardAd = globalThis.fixtureAds;' };
        }
        if (url.endsWith('/services/AssetService.js')) {
            return { shortCircuit: true, format: 'module', source: 'export const AssetService = { Instance: globalThis.fixtureAssets };' };
        }
        const mod = next(url, context);
        if (url.endsWith('/game/stageDiagnostics.js')) {
            return { ...mod, source: `import.meta.env = { DEV: ${mode !== 'prod'} };\n${mod.source}` };
        }
        return mod;
    },
});
const { WorldSystem } = await import('../src/game/world.js');
const { createProfile } = await import('../src/game/player.js');
const { createRng } = await import('../src/game/rng.js');
const { commitTargetReward } = await import('../src/game/quests.js');
const { resolveEvent } = await import('../src/game/events.js');
const { TUNING } = await import('../src/config/tuning.js');
const { watchRewardAdOnly, adRewardState, blessingAdState } = await import('../src/game/adRewards.js');
const api = window.__stageADiagnostics;
assert.equal(!!api, mode === 'dev');
assert.deepEqual(api?.snapshot() ?? [], []);

// 固定物品实例 ID、地面位置、暴击、掉落轮盘和任务符文；比较整份角色与地面物品。
Date.now = () => 1798100000000;
const random = createRng(20261224);
Math.random = random.next;
const profile = createProfile('sorceress');
profile.gold = 2000;
const run = {
    depth: 1, rng: createRng(47), questRng: createRng(63), kills: 0, goldEarned: 0, damageDealt: 0, damageTaken: 0,
    monsters: [], groundItems: [], map: { tiles: new Uint8Array(20000).fill(1) },
    player: { x: 240, y: 210, hp: 100, buffs: [], invuln: 0 },
    stats: { maxLife: 100, critChance: 0, critDamage: 100, defense: 0, blockChance: 0, magicFind: 50 },
};
const noop = () => {};
const host = Object.assign(Object.create(WorldSystem.prototype), {
    world: { profile, run, view: { shake: 0, damageFlash: 0 }, ui: { paid: {}, ads: {} } },
    time: 1, rng: createRng(58), tutorial: { active: false, dropRewards: () => false },
    quests: { cancelChannels: noop }, tryAutoHpPotion: noop, refreshSlotMeta: noop,
    addFloating: noop, effect: noop, emitTest: noop, emitQuestFact: noop, toast: noop, queueSave: noop, refreshUI: noop,
});
const m = {
    id: 'm1', key: 'fallen', name: '堕落者', level: 1, tags: [], x: 240, y: 210, exp: 1,
    hp: 20, maxHp: 20, gold: 10, resist: { fire: 50 }, isElite: true, questGuaranteedRune: true,
};
host.damageMonster(run, m, [{ element: 'physical', amount: 6 }], { source: 'basic' });
assert.equal(m.hp, 14);
run.stats.critChance = 90;
host.damageMonster(run, m, [{ element: 'fire', amount: 80 }], { source: 'fireball' });
assert.equal(m.dead, true);
assert.equal(run.kills, 1);
const ally = { id: 'wolf1', hp: 15, radius: 6 };
host.damageAlly(run, ally, 3, 'physical', m.name);
run.player.shields = { skill: { value: 3 } };
run.player.blessingShield = 3;
run.player.blessingShieldUntil = 20;
host.damagePlayer(run, 10, 'cold', marker, { isTrap: true, action: 'trap:spikes' });
assert.equal(run.player.hp, 93);
run.stats.blockChance = 100;
host.damagePlayer(run, 4, 'physical', m.name);
assert.equal(run.player.hp, 93);
const boss = { ...m, key: 'azrael', isBoss: true, isElite: false, questGuaranteedRune: false };
host.dropLoot(run, boss);
run.depth = TUNING.worldstone.dropMinDepth;
profile.worldstone.dryKills = 0;
host.dropWorldstoneShard(run, boss);
profile.worldstone.dryKills = TUNING.worldstone.dropPityKills - 1;
host.dropLoot(run, boss);
assert.equal(profile.worldstone.dryKills, 0);
const champion = { ...boss, key: 'fallen', isBoss: false, isChampion: true };
for (let i = 0; i < 18; i++) host.dropLoot(run, champion);
host.dropLoot(run, { ...champion, isChampion: false });
host.buyPotion('hp');
run.event = { id: 'mystery_merchant' };
resolveEvent(host, run, { kind: 'random_event', state: 'idle', available: true, x: 240, y: 210 });
host.grantEventGold(run, 19);
const reward = { receiptKey: marker, rewardSpec: { gold: 11 } };
assert.equal(commitTargetReward(run, reward, profile).granted, true);
assert.equal(commitTargetReward(run, reward, profile).granted, false);
const result = structuredClone({
    profile, ground: run.groundItems, hp: run.player.hp, dealt: run.damageDealt, taken: run.damageTaken,
    next: [Math.random(), host.rng.next(), run.rng.next(), run.questRng.next()],
});

// 广告走真实业务判断、领取及展示入口，仅替换服务返回。不启动支付、不发真实请求。
for (response of [
    { success: false, reason: 'closed' }, { success: false, reason: 'timeout' },
    { success: true, status: 3 }, { success: false, status: 4, reason: marker },
]) {
    await host.watchRewardAd();
    assert.equal(claims, 0);
    assert.equal(adRewardState().count, 0);
    assert.equal(host.world.ui.paid.wallet, undefined);
}
response = { success: true, status: 4 };
failClaim = true;
await host.watchRewardAd();
assert.equal(claims, 1);
assert.equal(adRewardState().count, 0);
failClaim = false;
await host.watchRewardAd();
assert.equal(claims, 2);
assert.equal(adRewardState().count, 1);
assert.equal(host.world.ui.paid.wallet.items[0].amount, 30);
response = { success: false, reason: 'skipped' };
assert.equal((await watchRewardAdOnly()).ok, false);
assert.equal(blessingAdState().count, 0);
response = { success: true, status: 4 };
assert.equal((await watchRewardAdOnly({ purpose: 'blessing_extra' })).ok, true);
assert.equal(blessingAdState().count, 1);
assert.equal(claims, 2);

const records = api?.snapshot() || [];
if (api) {
    assert.doesNotMatch(JSON.stringify(records), /PRIVATE_FIXTURE|requestId|receipt|uid|token|wallet|orderId|message/i);
    assert.doesNotMatch(JSON.stringify([profile, ...store.values()]), /stageADiag|hpDelta|rareGuaranteed|pityTriggered/);
    const find = (match) => records.find((r) => Object.entries(match).every(([k, v]) => r[k] === v));
    assert.ok(find({ action: 'basic', targetId: 'm1', hpDelta: -6, crit: false }));
    assert.ok(find({ action: 'fireball', source: 'player', crit: true, damage: 80, hpDelta: -14, hpAfter: 0 }));
    assert.deepEqual(find({ action: 'fireball' }).parts[0], { element: 'fire', base: 80, scaled: 160, mitigated: 80, resolved: 80 });
    assert.ok(find({ source: 'trap', targetId: 'player', absorbed: 3, hpDelta: -7 }));
    assert.ok(find({ targetId: 'wolf1', sourceKey: 'fallen' }));
    assert.ok(find({ outcome: 'block', hpDelta: 0 }));
    for (const tier of ['elite', 'boss']) assert.ok(find({ tier, reason: 'equipment', rarity: 'rare', rareGuaranteed: true }));
    assert.ok(find({ reason: 'first_magic' }) && find({ reason: 'first_guardian' }) && find({ itemKey: 'bone_warden' }));
    assert.ok(find({ reason: 'quest_rune' }).itemKey.startsWith('rune:'));
    assert.ok(!records.some((r) => r.event === 'item' && r.itemKey === 'unknown'));
    const weights = find({ event: 'weights', tier: 'champion' });
    assert.equal(weights.weights.magic, TUNING.rarity.champion.magic * (1 + 0.5 * TUNING.loot.mfMagicMult));
    assert.ok(find({ event: 'count', tier: 'normal', chance: TUNING.loot.normalDropChance }));
    assert.ok(find({ event: 'worldstone', tier: 'boss', ignored: true, dryAfter: 0 }));
    assert.ok(find({ event: 'worldstone', ignored: false, drop: false, dryBefore: 0, dryAfter: 1 }));
    assert.ok(find({ pityTriggered: true, drop: true, dryAfter: 0, dryBefore: TUNING.worldstone.dropPityKills - 1 }));
    const gold = records.filter((r) => r.currency === 'gold');
    assert.equal(gold.reduce((sum, r) => sum + r.delta, 2000), profile.gold);
    assert.ok(find({ reason: 'buy_potion', delta: -TUNING.economy.buyPotionCost }));
    assert.ok(find({ reason: 'mystery_merchant' }) && find({ reason: 'event_reward' }) && find({ reason: 'quest_reward' }));
    assert.ok(find({ event: 'display', reason: 'ad', balance: 30 }));
    const ads = records.filter((r) => r.event === 'ad');
    assert.deepEqual(ads.map((r) => r.status), ['cancelled', 'timeout', 'error', 'error', 'error', 'delivered', 'cancelled', 'delivered']);
    assert.deepEqual(ads.map((r) => r.amount), [0, 0, 0, 0, 0, 30, 0, 0]);
    api.snapshot()[0].parts[0].base = 999;
    assert.equal(api.snapshot()[0].parts[0].base, 6);
    api.clear();
    for (let n = 0; n < api.capacity + 3; n++) host.grantEventGold(run, 1);
    const full = api.snapshot();
    assert.equal(full.length, 512);
    assert.equal(full[0].seq, 4);
    assert.equal(full.at(-1).seq, 515);
    api.clear();
    assert.deepEqual(api.snapshot(), []);
}
process.stdout.write(JSON.stringify({ result, records }));
