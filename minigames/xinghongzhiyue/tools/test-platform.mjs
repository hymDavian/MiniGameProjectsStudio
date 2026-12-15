/**
 * 平台桥 / 性能分档 / 引导门控 的自测（node 侧，不需要浏览器）。
 * 覆盖：本地 SDK 补齐、存档往返、激励视频占位发奖、埋点计数、
 *       三档设备判定、掉帧降档、引导"只认当前步信号"。
 *
 * 跑法：node tools/test-platform.mjs
 */
import { PlatformBridge, ensureSdk, detectHost } from '../kits/PlatformBridge.js';
import { detectPerfTier, tierConfig, shouldDowngrade, createFrameSampler } from '../kits/PerfKit.js';
import { GuideKit, GUIDE_STEPS } from '../kits/GuideKit.js';
import { RevenueKit, detectPlatform, PLATFORMS, dayKey } from '../kits/RevenueKit.js';

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
}

// ---------- 假浏览器环境 ----------
function fakeWin() {
  const mem = new Map();
  const listeners = {};
  return {
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    },
    navigator: { vibrate: () => true },
    addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
    console: { debug: () => {} },
    __listeners: listeners,
  };
}

// ---------- 1. 宿主检测 + 本地 SDK 补齐 ----------
const win = fakeWin();
check('detect_host_web', detectHost(win) === 'web', detectHost(win));
const sdk = ensureSdk(win, null);
check('ensure_sdk_storage', !!sdk?.storage?.getJson && !!sdk?.lifecycle?.onPauseChange, 'local sdk');

const bridge = new PlatformBridge({ win, doc: null, mockAds: true });
// ensureSdk 会把本地 SDK 挂到 window 上，所以注入后宿主标识变为 design（自托管容器语义）
check('bridge_host', bridge.host === 'design', bridge.host);
check('host_web_before_inject', detectHost(fakeWin()) === 'web', 'web');

// ---------- 2. 存档往返 ----------
await bridge.save('scarlet-test', { gold: 42, chapter: 2 });
const back = await bridge.load('scarlet-test', null);
check('cloud_save_roundtrip', back?.gold === 42 && back?.chapter === 2, JSON.stringify(back));

// ---------- 3. 激励视频（无 DOM → 直接放行，标记 simulated） ----------
const ad = await bridge.showRewarded('result_gold');
check('rewarded_mock_ok', ad.ok === true && ad.simulated === true, JSON.stringify(ad));
check('rewarded_history', bridge.adHistory.length === 1 && bridge.adHistory[0].placement === 'result_gold', String(bridge.adHistory.length));

// ---------- 4. 埋点 ----------
bridge.track('chapter_start', { chapter: '1' });
bridge.track('chapter_clear', { chapter: '1' });
const counts = bridge.analyticsCounts();
check('analytics_counts',
  counts.ad_request === 1 && counts.ad_reward === 1 && counts.chapter_start === 1 && counts.chapter_clear === 1,
  JSON.stringify(counts));

// ---------- 5. 性能分档 ----------
check('tier_low_mobile', detectPerfTier({ cores: 4, memory: 3, dpr: 3, mobile: true }) === 0);
check('tier_mid_phone', detectPerfTier({ cores: 8, memory: 6, dpr: 2, mobile: true }) === 1);
check('tier_high_desktop', detectPerfTier({ cores: 16, memory: 16, dpr: 2, mobile: false }) === 2);
const lowCfg = tierConfig(0);
check('tier_cfg_low', lowCfg.shadows === false && lowCfg.maxDpr === 1 && lowCfg.antialias === false, JSON.stringify(lowCfg));
check('tier_clamp', tierConfig(9).tier === 2 && tierConfig(-3).tier === 0);

// ---------- 6. 掉帧判定 ----------
const badFrames = Array.from({ length: 70 }, () => 40); // 25fps
const goodFrames = Array.from({ length: 70 }, () => 16); // 62fps
check('downgrade_on_low_fps', shouldDowngrade(badFrames) === true);
check('keep_on_good_fps', shouldDowngrade(goodFrames) === false);
check('downgrade_needs_samples', shouldDowngrade([40, 40, 40]) === false);
const sampler = createFrameSampler(10);
for (let i = 0; i < 6; i += 1) sampler.push(20);
check('sampler_fps', Math.abs(sampler.fps - 50) < 0.5 && sampler.count === 6, String(sampler.fps));

// ---------- 7. 引导门控 ----------
let shown = [];
let finished = 0;
const store = new Map();
const guide = new GuideKit({
  storage: {
    get: (k, f) => (store.has(k) ? JSON.parse(store.get(k)) : f),
    set: (k, v) => store.set(k, JSON.stringify(v)),
  },
  onStep: (step, i) => shown.push(`${i}:${step.id}`),
  onFinish: () => { finished += 1; },
});
check('guide_start', guide.start() === true && guide.current?.id === 'move', guide.current?.id);
check('guide_ignore_other_signal', guide.notify('skill') === false && guide.current?.id === 'move');
check('guide_advance_on_signal', guide.notify('moved') === true && guide.current?.id === 'attack', guide.current?.id);
while (guide.active) guide.next();
check('guide_finish', guide.completed === true && finished === 1 && shown.length === GUIDE_STEPS.length, `${shown.length}/${GUIDE_STEPS.length}`);
check('guide_seen_after_finish', guide.start() === false, 'seen');
check('guide_force_restart', guide.start(true) === true && guide.index === 0, String(guide.index));
guide.skip();
check('guide_skip_persists', guide.seen() === true);

// ---------- 8. 收益层（收益抽象） ----------
const revStore = new Map();
const revStorage = {
  get: (k, f) => (revStore.has(k) ? JSON.parse(revStore.get(k)) : f),
  set: (k, v) => { revStore.set(k, JSON.stringify(v)); return true; },
};
const revBridge = new PlatformBridge({ win: fakeWin(), doc: null, mockAds: true });
const rev = new RevenueKit({
  bridge: revBridge,
  platform: 'taptap',
  storage: revStorage,
  balance: { subDailyBloodSeal: 5, dailyAdBloodSeal: 2, subAdFree: true, rerollBloodSeal: 3 },
});

check('revenue_platform_caps', rev.caps.ads === true && rev.caps.iap === false, rev.caps.name);
check('revenue_taptap_iap_gated', (await rev.purchase('sub_month')).reason === 'no-iap-on-platform');
check('revenue_ads_on_by_default', rev.shouldShowAds() === true);
const revAd = await rev.rewarded('result_gold');
check('revenue_rewarded_ok', revAd.ok === true, JSON.stringify(revAd));

const day1 = await rev.claimDaily('seal');
const day2 = await rev.claimDaily('seal');
check('revenue_daily_once', day1.ok === true && day1.via === 'ad' && day1.amount === 2 && day2.already === true, JSON.stringify([day1, day2]));

// TapTap 无版号不得内购：能力矩阵里 iap 必须是 false，订阅只能走本地授予（开发期）
const sub = rev.grantLocalSubscription(30);
check('revenue_sub_grant', sub.ok === true && rev.subscribed === true && rev.shouldShowAds() === false, JSON.stringify(sub));
check('revenue_ads_skip_when_sub', (await rev.rewarded('result_gold')).skipped === true);

// 跨天重置：模拟第二天（直接改日期键）
rev.daily = { day: '2000-01-01', seal: 0, adSeal: 0 };
const day3 = await rev.claimDaily('seal');
check('revenue_daily_sub_channel', day3.ok === true && day3.via === 'sub' && day3.amount === 5, JSON.stringify(day3));

// 平台不支持内购时明确拒绝，业务层好降级
const revWeb = new RevenueKit({ bridge: revBridge, platform: 'web', storage: { get: () => null, set: () => true }, balance: {} });
check('revenue_iap_unsupported', (await revWeb.purchase('sub_month')).reason === 'no-iap-on-platform');
check('revenue_detect_platform', detectPlatform({ wx: { createRewardedVideoAd: () => {} } }) === 'wechat'
  && detectPlatform({ tt: { createRewardedVideoAd: () => {} } }) === 'douyin'
  && detectPlatform({}) === 'web');

// 上架门槛矩阵：每平台都要写清软著/版号/备案，业务侧才敢做能力判断
const gated = Object.values(PLATFORMS).every((p) => p.gate && 'softwareCopyright' in p.gate && 'isbn' in p.gate && 'filing' in p.gate);
check('revenue_platform_gate_matrix', gated);
check('gate_no_isbn_no_iap', Object.values(PLATFORMS).every((p) => (p.iap ? p.gate.isbn !== false : true)),
  Object.values(PLATFORMS).filter((p) => p.iap).map((p) => p.id).join(','));
check('gate_wechat_iap_needs_isbn', PLATFORMS.wechat.iap === false && PLATFORMS.douyin.iap === false
  && PLATFORMS.taptap.iap === false && PLATFORMS.p233.iap === false);

// ---------- 分享口：平台分享 → 宿主发帖 → 复制文案，逐级降级 ----------
const shareText = '《猩红之约》战报 · 评级 A';

// 1. 纯浏览器：没有宿主分享能力，落回复制
const wClip = fakeWin();
wClip.navigator.clipboard = { writeText: async () => true };
const bClip = new PlatformBridge({ win: wClip, doc: null, mockAds: true });
const shClip = await bClip.share({ title: 'T', text: shareText });
check('share_web_clipboard', shClip.ok === true && shClip.channel === 'clipboard' && shClip.simulated === true, JSON.stringify(shClip));

// 2. 微信：走 shareAppMessage
const wWx = fakeWin();
wWx.wx = { createRewardedVideoAd: () => ({}), shareAppMessage: () => {} };
const bWx = new PlatformBridge({ win: wWx, doc: null, mockAds: true });
const shWx = await bWx.share({ title: 'T', text: shareText, query: 'from=report' });
check('share_wechat_api', shWx.ok === true && shWx.channel === 'wechat' && bWx.host === 'wechat', JSON.stringify(shWx));

// 3. 抖音：走 tt.shareAppMessage（回调形态，不能卡住）
const wTt = fakeWin();
let ttCalled = 0;
wTt.tt = {
  createRewardedVideoAd: () => ({}),
  shareAppMessage: (o) => { ttCalled += 1; o?.success?.(); },
};
const bTt = new PlatformBridge({ win: wTt, doc: null, mockAds: true });
const shTt = await bTt.share({ title: 'T', desc: 'D', text: shareText });
check('share_douyin_api', shTt.ok === true && shTt.channel === 'douyin' && ttCalled === 1, JSON.stringify(shTt));

// 4. 虎扑/官方容器：宿主给了 share.post 就发帖
const wDesign = fakeWin();
let posted = null;
wDesign.OpenDesignGameSDK = {
  storage: { getJson: async () => null, setJson: async () => true },
  lifecycle: { onPauseChange: () => {} },
  share: { post: async (payload) => { posted = payload; return { id: 'p1' }; } },
};
const bDesign = new PlatformBridge({ win: wDesign, doc: null, mockAds: true });
const shDesign = await bDesign.share({ title: 'T', text: shareText });
check('share_host_post', shDesign.ok === true && shDesign.channel === 'host-post' && posted?.text === shareText, JSON.stringify(shDesign));

// 5. 埋点闭环：请求与结果都要能查到
const shareCounts = bDesign.analyticsCounts();
check('share_events', shareCounts.share_request === 1 && shareCounts.share_ok === 1, JSON.stringify(shareCounts));

// ---------- 广告位映射：按「广告位 × 平台」取 unit id，取不到再退回单一 id ----------
const wAd = fakeWin();
wAd.tt = { createRewardedVideoAd: () => ({}) };
const bAd = new PlatformBridge({
  win: wAd, doc: null, mockAds: false, adTimeoutMs: 60,
  adUnits: { result_gold: { douyin: 'unit-gold' }, default: { douyin: 'unit-default' } },
});
check('ad_unit_by_placement', bAd.adUnitFor('result_gold') === 'unit-gold', bAd.adUnitFor('result_gold'));
check('ad_unit_fallback_default', bAd.adUnitFor('daily_seal') === 'unit-default', bAd.adUnitFor('daily_seal'));
const bNoUnit = new PlatformBridge({ win: fakeWin(), doc: null, mockAds: true, adUnitId: 'legacy' });
check('ad_unit_legacy_fallback', bNoUnit.adUnitFor('result_gold') === 'legacy');
// 平台没配 unit：明确返回 no-ad-unit，不假装成功
const wEmpty = fakeWin();
wEmpty.tt = { createRewardedVideoAd: () => ({}) };
const bEmptyUnit = new PlatformBridge({ win: wEmpty, doc: null, mockAds: false, adUnits: { default: { douyin: '' } } });
const adNoUnit = await bEmptyUnit.showRewarded('result_gold');
check('ad_no_unit_graceful', adNoUnit.ok === false && adNoUnit.reason === 'no-ad-unit', JSON.stringify(adNoUnit));
// 宿主配置了 unit 但不回调：必须超时解开，不能永久挂住
const wHang = fakeWin();
wHang.tt = { createRewardedVideoAd: () => ({}) };
const bHang = new PlatformBridge({ win: wHang, doc: null, mockAds: false, adTimeoutMs: 60, adUnits: { default: { douyin: 'unit-x' } } });
const adHang = await bHang.showRewarded('result_gold');
check('ad_timeout_guard', adHang.ok === false && adHang.reason === 'timeout', JSON.stringify(adHang));

// ---------- 汇总 ----------
const failed = results.filter((r) => !r.pass);
console.log(`平台/性能/引导/收益自测：${results.length - failed.length}/${results.length} 通过`);
for (const r of failed) console.log(`  ✗ ${r.name}  ${r.detail}`);
process.exit(failed.length ? 1 : 0);