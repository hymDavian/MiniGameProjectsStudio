/**
 * 收益/元货币自测（node 侧）。
 * 覆盖：结算广告发奖（一次、上限、系数读表）、血印重抽（扣费/拒绝原因/换词条）、
 *       订阅每日血印额度、平台 IAP 不支持时的明确回执。
 *
 * 跑法：node tools/test-economy.mjs
 */
import * as L from '../logic.js';
import { RevenueKit } from '../kits/RevenueKit.js';

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
}

function memStore() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    _mem: mem,
  };
}

// ---------- 构造一局 ----------
const ctx = { seed: 12345, players: [{ id: 'p1', name: '林川' }] };
let state = L.setup(ctx, ctx.players);
check('setup_ok', !!state && !!state.heroes, state ? 'state ready' : 'no state');

// ---------- 1. 结算广告发奖 ----------
state.result = { win: true, kills: 10, reward: { gold: 30 } };
const before = state.gold | 0;
const ad1 = L.grantAdReward(state, 'gold');
const after = state.gold | 0;
check('ad_grant_ok', ad1?.ok === true, JSON.stringify(ad1));
check('ad_grant_adds_gold', after > before, `${before} -> ${after}`);
check('ad_gold_reads_balance', after - before === Math.min(180, 20 + (state.kills | 0) * 4), `+${after - before}`);

const ad2 = L.grantAdReward(state, 'gold');
check('ad_grant_once_per_run', ad2?.ok === false, JSON.stringify(ad2));

state = L.setup({ seed: 999, players: [{ id: 'p1', name: '林川' }] }, [{ id: 'p1', name: '林川' }]);
const adNoResult = L.grantAdReward(state, 'gold');
check('ad_grant_needs_result', adNoResult?.ok === false, JSON.stringify(adNoResult));

// 血印奖励：正式章与非正式章系数不同
state.result = { win: true, kills: 0 };
if (!state._metaProfile) state._metaProfile = {};
state._metaProfile.bloodSeal = 0;
state.chapter = 1;
const seal1 = L.grantAdReward(state, 'bloodSeal');
check('ad_seal_grants', seal1?.ok === true && (state._metaProfile.bloodSeal | 0) > 0, JSON.stringify(seal1));

// ---------- 2. 血印重抽 ----------
const base = Object.values?.(0) ?? null; // 占位防止 tree-shake 误用
const itemId = 'ax_test_reroll_1';
L.registerItemDef({
  id: itemId,
  name: '测试·暮村短刃',
  slot: 'weapon',
  category: 'equip',
  statMods: { atk: 4 },
  passiveAbilities: [],
  rarity: 'rare',
  baseId: 'sword_iron',
  ilvl: 8,
  affixes: [{ affixId: 'atk_flat', text: '攻击 +3', mods: { atk: 3 } }],
  sellPrice: 20,
});
state._metaProfile.bloodSeal = 0;
const poor = L.rerollAffix(state, itemId, 0);
check('reroll_needs_seal', poor?.ok === false && poor.reason === 'no-seal', JSON.stringify(poor));

state._metaProfile.bloodSeal = 5;
const cost = L.BALANCE?.meta?.rerollBloodSeal ?? 3;
const ok = L.rerollAffix(state, itemId, 0);
check('reroll_ok', ok?.ok === true, JSON.stringify(ok));
check('reroll_deducts', (state._metaProfile.bloodSeal | 0) === 5 - cost, `left ${state._metaProfile.bloodSeal} cost ${cost}`);

const noAffix = L.rerollAffix(state, 'potion_heal', 0);
check('reroll_rejects_plain_item', noAffix?.ok === false && noAffix.reason === 'no-affix', JSON.stringify(noAffix));

// 走客户端同一条 applyAction 通道（validateAction 白名单）
state.result = null;
state.phase = 'play';
state._metaProfile.bloodSeal = cost;
const viaAction = L.applyAction(state, state.selfId, { type: 'reroll', itemId, index: 0 }, ctx);
check('reroll_via_applyAction', (viaAction?._metaProfile?.bloodSeal | 0) === 0, JSON.stringify(viaAction?.error || `left ${viaAction?._metaProfile?.bloodSeal}`));

// ---------- 3. 订阅每日血印 ----------
const win = { localStorage: memStore(), navigator: {}, addEventListener: () => {}, console: { debug: () => {} } };
const rev = new RevenueKit({ win, platform: 'web' });
const openSub = rev.grantSubscription(30, 'test');
check('subscribe_ok', openSub?.ok !== false, JSON.stringify(openSub));
check('sub_entitled', rev.entitlementSummary?.().subscribed === true, JSON.stringify(rev.entitlementSummary?.()));
const claim = await rev.claimDaily('seal');
check('sub_daily_claim', claim?.ok === true && claim.amount === 5, JSON.stringify(claim));
const claimAgain = await rev.claimDaily('seal');
check('sub_daily_once', claimAgain?.ok === false, JSON.stringify(claimAgain));

// 非订阅：看广告领 2
const fakeBridge = { track: () => {}, showRewarded: async () => ({ ok: true, simulated: true }) };
const win2 = { localStorage: memStore(), navigator: {}, addEventListener: () => {}, console: { debug: () => {} } };
const rev2 = new RevenueKit({ win: win2, platform: 'web', bridge: fakeBridge });
const freeClaim = await rev2.claimDaily('seal');
check('free_daily_via_ad', freeClaim?.ok === true && freeClaim.amount === 2 && freeClaim.via === 'ad', JSON.stringify(freeClaim));
const freeAgain = await rev2.claimDaily('seal');
check('free_daily_once', freeAgain?.ok === false, JSON.stringify(freeAgain));
check('free_shows_ads', rev2.shouldShowAds() === true, 'ads on');

// ---------- 4. 平台 IAP 回执 ----------
const revTap = new RevenueKit({ win: { localStorage: memStore(), navigator: {}, addEventListener: () => {}, console: { debug: () => {} } }, platform: 'taptap' });
// 无版号：TapTap 明确不给内购出口，业务层必须降级成广告/订阅占位
const iapTap = await revTap.purchase('sub_30');
check('iap_taptap_gated', iapTap && iapTap.reason === 'no-iap-on-platform', JSON.stringify(iapTap));
const revP233 = new RevenueKit({ win: { localStorage: memStore(), navigator: {}, addEventListener: () => {}, console: { debug: () => {} } }, platform: 'p233' });
const iap233 = await revP233.purchase('sub_30');
check('iap_233_absent', iap233?.reason === 'no-iap-on-platform' || iap233?.ok === false, JSON.stringify(iap233));

// ---------- 汇总 ----------
const pass = results.filter((r) => r.pass).length;
for (const r of results) {
  console.log(`${r.pass ? '✓' : '✗'} ${r.name}${r.pass ? '' : ` — ${r.detail}`}`);
}
console.log(`\n收益/元货币自测：${pass}/${results.length} 通过`);
process.exit(pass === results.length ? 0 : 1);