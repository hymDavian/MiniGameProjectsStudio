/**
 * 平台/SDK 审核修复回归（Node 直接运行，无需浏览器/真机）。
 *
 * 覆盖：
 *  - src/platformHost.js 使用 createLeyuanHost 真实绑定：Node 无 SDK 时能力为真，但广告/commerce/iap 调用不返回 mock 成功，cloud 仍 capability_unavailable；
 *  - 进度备份 wrapper（新格式/旧裸 progress/坏格式）与 TapTap tapCommerce 导出/导入；
 *  - 云存档安全键、boot 内联配置回退、恢复后刷新、TapTap 文案分支的静态断言；
 *  - CampaignCommerce/CampaignShop/CampaignGacha 不直接 import 233 SDK services，改用 platform.ads / platform.commerce。
 *
 * 运行：node tests/self-test-audit-platform.mjs
 * 退出码：0 全部通过；1 任一断言失败或抛错。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---- 1. 最小浏览器环境（仅供 import 业务模块与 localStorage 使用）----
const mem = new Map();
globalThis.localStorage = {
  getItem: (key) => (mem.has(key) ? mem.get(key) : null),
  setItem: (key, value) => { mem.set(key, String(value)); },
  removeItem: (key) => { mem.delete(key); },
  clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
  'src/runtime/project-meta.json': { projectId: 'audit-platform' },
};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, options) { this.type = type; this.detail = options && options.detail; }
};
globalThis.dispatchEvent = () => true;

const read = (rel) => readFileSync(resolve(root, rel), 'utf8');
let passed = 0;
function assert(cond, message) {
  if (!cond) throw new Error('断言失败：' + message);
  passed += 1;
  console.log(`  ✓ ${message}`);
}

function makeTapCommerce(uid, gems, orders = 0) {
  return {
    version: 1,
    uid,
    revision: 2,
    items: [
      { kind: 'currency', key: 'gem', amount: gems },
      { kind: 'item', key: 'draw_ticket', amount: 0 },
      { kind: 'item', key: 'hero_fragment', amount: 0 },
    ],
    operations: {},
    operationOrder: [],
    exchangeResults: {},
    orders: Array.from({ length: orders }, (_, i) => ({
      cpOrderId: 'ad_test_' + i,
      productCode: 'crown_gems_60',
      productName: '60 宝石',
      status: 'delivered',
      productPrice: 6,
      count: 1,
      paymentStarted: false,
      createdAt: 1700000000000 + i,
      deliveredAt: 1700000000000 + i,
    })),
    activity: { day: '', codes: [] },
    adProgress: { day: '', items: {} },
  };
}

// platform.commerce 的 fake（已是平台包装后的 {ok:true,...} 形状），用于验证业务改走公共接口后的真实方法链。
function makeFakeAssets() {
  return {
    start: async () => ({ ok: true, uid: 'asset-u', environment: 'test' }),
    catalog: async () => ({
      ok: true,
      definitions: [],
      rules: [
        { code: 'respec_talents', kind: 'consume', version: 1, costs: [{ kind: 'currency', key: 'gem', amount: 77 }], rewards: [] },
        { code: 'crown_buy_order', kind: 'consume', version: 1, costs: [{ kind: 'currency', key: 'gem', amount: 47 }], rewards: [] },
        { code: 'crown_ad_gem_1', kind: 'activity', version: 1, costs: [], rewards: [{ kind: 'currency', key: 'gem', amount: 10 }] },
      ],
    }),
    wallet: async () => ({
      ok: true,
      revision: 1,
      items: [{ kind: 'currency', key: 'gem', amount: 100 }, { kind: 'item', key: 'draw_ticket', amount: 2 }],
    }),
    consume: async (code, requestId, version) => ({ ok: true, operationId: requestId, code, version }),
    claimActivity: async (code, requestId) => ({ ok: true, operationId: requestId, code }),
    operation: async (requestId) => ({ ok: true, completed: true, result: { operationId: requestId } }),
    disconnect: async () => ({ ok: true }),
  };
}

function makeFakeIap() {
  const wallet = async () => ({
    ok: true,
    revision: 1,
    items: [{ kind: 'currency', key: 'gem', amount: 100 }, { kind: 'item', key: 'draw_ticket', amount: 2 }],
  });
  return {
    start: async () => ({ ok: true, uid: 'asset-u', platform: 'fake' }),
    catalog: async () => ({
      ok: true,
      items: [
        { kind: 'sku', code: 'crown_gems_60', name: '60 宝石', price: 6, rewards: [{ kind: 'currency', key: 'gem', amount: 60 }] },
        { kind: 'exchange', code: 'crown_ticket_1', name: '招募券 ×1', price: 0, costs: [{ kind: 'currency', key: 'gem', amount: 175 }], rewards: [{ kind: 'item', key: 'draw_ticket', amount: 1 }] },
      ],
    }),
    wallet,
    orders: async () => ({ ok: true, items: [] }),
    order: async (id) => ({ ok: true, cpOrderId: id }),
    purchase: async () => ({ ok: true, delivered: true, order: { cpOrderId: 'o' }, segment: { done: 1, total: 1 } }),
    recover: async (id) => ({ ok: true, delivered: true, order: { cpOrderId: id } }),
    exchange: async (code, requestId) => ({ ok: true, revision: 2, items: [], requestId }),
    disconnect: async () => ({ ok: true }),
    user: async () => ({ ok: true, uid: 'asset-u' }),
  };
}

async function main() {
  // ---- 2. 真实 platformHost（233 绑定）与 shared/platform 能力 ----
  // 本测试在 Node 运行：window 存在但无 TapTap 标记，因此 id 应为 233；SDK 运行时缺失。
  const { host, platform } = await import('../src/platformHost.js');
  assert(host.id === '233', 'Node 无 TapTap 标记时 platformHost id 为 233');
  assert(host.capabilities['ads.rewarded'] === true && host.capabilities.commerce === true && host.capabilities.iap === true,
    'platformHost 已绑定 ads.rewarded / commerce / iap 能力');
  assert(host.capabilities['cloud.save'] === false, 'platformHost 未绑定云存档（cloud 仍不可用）');
  assert(host.commerce && typeof host.commerce.assets === 'object' && typeof host.commerce.iap === 'object',
    'host.commerce.assets / iap 已交给公共层');
  const ad = await platform.ads.showRewarded({ placement: 'supply' });
  assert(ad.ok === false && ad.mocked !== true, 'Node 无 SDK 时平台广告不返回 mock 成功');
  const cloudRead = await platform.cloud.get('metaGlobal');
  assert(cloudRead.ok === false && cloudRead.reason === 'capability_unavailable', '未绑定云存档仍返回 capability_unavailable');
  let commerceSettled = null;
  let commerceError = null;
  try { commerceSettled = await platform.commerce.assets.wallet(); } catch (error) { commerceError = error; }
  assert(!!commerceError || (commerceSettled && commerceSettled.ok === false),
    'Node 无 SDK 时 commerce.assets 调用抛错/失败，不返回 mock 成功');
  let iapSettled = null;
  let iapError = null;
  try { iapSettled = await platform.iap.purchase('crown_gems_60'); } catch (error) { iapError = error; }
  assert(!!iapError || (iapSettled && iapSettled.ok === false),
    'Node 无 SDK 时 platform.iap.purchase 抛错/失败，不返回 mock 成功');

  // ---- 3. 进度备份 wrapper 与 TapTap 本机军需 ----
  const { createProgressBackup, parseProgressBackup, isValidTapCommerceBackup, CampaignCommerce } = await import('../src/ui/game/CampaignCommerce.js');
  const save = await import('../src/core/save.js');
  const progress = {
    version: 3, factionId: 'iron-crown', hero: 'ranger', cleared: [1], unlocked: 2, medals: 12,
    meta: { heroMastery: {}, unitMastery: {} },
  };
  const commerceA = makeTapCommerce('taptap-local-a', 60, 1);

  const wrapper = createProgressBackup(progress, commerceA);
  assert(wrapper.format === 'tieguanzhixia.progress-backup' && wrapper.version === 1, '备份 wrapper 带格式与版本标记');
  assert(wrapper.progress === progress && wrapper.tapCommerce === commerceA, 'wrapper 同时包含进度与 TapTap 本机军需');
  assert(createProgressBackup(progress, null).tapCommerce === undefined, '没有本机军需时（如 233）不写 tapCommerce 字段');

  const parsed = parseProgressBackup(wrapper);
  assert(parsed.ok === true && parsed.legacy === false && parsed.progress === progress, '可解析新 wrapper 的进度');
  assert(parsed.tapCommerce === commerceA, '可解析新 wrapper 的 tapCommerce');
  const legacy = parseProgressBackup(progress);
  assert(legacy.ok === true && legacy.legacy === true && legacy.progress === progress && legacy.tapCommerce === null, '旧裸 progress 备份仍兼容');
  assert(parseProgressBackup(null).ok === false, 'null 备份被拒绝');
  assert(parseProgressBackup({ format: 'other', version: 1, progress }).ok === false, '未知 format 被拒绝');
  assert(parseProgressBackup({ ...wrapper, version: 2 }).ok === false, '未知备份版本被拒绝');
  assert(parseProgressBackup({ ...wrapper, tapCommerce: { version: 1 } }).ok === false, '损坏的 tapCommerce 被拒绝');
  assert(isValidTapCommerceBackup(commerceA) === true && isValidTapCommerceBackup({ version: 1 }) === false, 'tapCommerce 结构校验可用');

  // 备份导出/导入：TapTap 导出本机军需，233 无本机钱包不导出/不导入。
  mem.clear();
  window.__PM_PLATFORM__ = 'taptap';
  save.saveJson('tapCommerce', commerceA);
  const commerce = new CampaignCommerce({});
  const exported = commerce.exportLocalBackup();
  assert(exported && exported.uid === 'taptap-local-a' && exported.items.find((item) => item.key === 'gem').amount === 60,
    'TapTap 导出包含本机军需余额');
  assert(exported.orders.length === 1, 'TapTap 导出包含领取记录');
  const commerceB = makeTapCommerce('taptap-local-b', 30, 2);
  const restored = commerce.restoreLocalBackup(commerceB);
  assert(restored.ok === true && !restored.ignored, 'TapTap 导入整份替换本机军需成功');
  const storedB = JSON.parse(save.readSaveText('tapCommerce'));
  assert(storedB.uid === 'taptap-local-b' && storedB.items.find((item) => item.key === 'gem').amount === 30 && storedB.orders.length === 2,
    '导入后本机军需余额与领取记录为备份内容');

  window.__PM_PLATFORM__ = '233';
  const commerce233 = new CampaignCommerce({});
  assert(commerce233.exportLocalBackup() === null, '233 渠道不导出本机军需（钱包在服务端）');
  const ignored = commerce233.restoreLocalBackup(commerceA);
  assert(ignored.ok === true && ignored.ignored === true, '233 渠道导入时忽略 tapCommerce 而不是覆盖本地');
  assert(JSON.parse(save.readSaveText('tapCommerce')).uid === 'taptap-local-b', '233 渠道忽略导入后本地文件不变');
  window.__PM_PLATFORM__ = 'taptap';

  // 云恢复/备份导入后的刷新：重读本机会被云档改写的广告额度、领取记录、pending，并重新连接钱包/商店。
  save.saveJson('adGemClaims', { day: '2026-12-23', codes: ['crown_ad_gem_1'] });
  save.saveJson('pendingAdGem', { requestId: 'crown_adgem_1234567890123456', code: 'crown_ad_gem_2', day: '2026-12-23' });
  save.saveJson('pendingDraw', { requestId: 'crown_draw_1234567890123456', code: 'crown_draw_10' });
  const refreshCommerce = new CampaignCommerce({});
  const restarted = [];
  refreshCommerce.start = () => { restarted.push('start'); };
  refreshCommerce.shop.start = () => { restarted.push('shop'); };
  refreshCommerce.refreshAfterCloudRestore();
  assert(refreshCommerce.gemClaims.codes.length === 1 && refreshCommerce.gemClaims.codes[0] === 'crown_ad_gem_1',
    'refreshAfterCloudRestore 重读 adGemClaims');
  assert(refreshCommerce.gemPending && refreshCommerce.gemPending.code === 'crown_ad_gem_2',
    'refreshAfterCloudRestore 重读 pendingAdGem');
  assert(refreshCommerce.gacha.pending && refreshCommerce.gacha.pending.code === 'crown_draw_10',
    'refreshAfterCloudRestore 重读 pendingDraw');
  assert(restarted.includes('start') && restarted.includes('shop'), 'refreshAfterCloudRestore 重新连接钱包与商店');

  // ---- 3b. 业务真实改走 platform.commerce / platform.ads（patch 平台对象为 fake，验证方法名与结果读取）----
  const originalAds = platform.ads;
  const originalCommerce = platform.commerce;
  const fakeAssets = makeFakeAssets();
  const fakeIap = makeFakeIap();
  platform.commerce = { assets: fakeAssets, iap: fakeIap };
  let adRequest = null;
  platform.ads = {
    showRewarded: async (request) => { adRequest = request; return { ok: true, reason: 'success', msg: 'fake-ad', mocked: true, status: 4 }; },
  };
  window.__PM_PLATFORM__ = '233';
  save.saveJson('adGemClaims', null);
  save.saveJson('pendingAdGem', null);
  const live = new CampaignCommerce({ progress: { meta: { materials: 0 } } });
  await live.start();
  await live.shop.start();
  assert(live.assets === fakeAssets, 'CampaignCommerce.assets 指向 platform.commerce.assets');
  assert(live.assetSession && live.assetSession.uid === 'asset-u', 'CampaignCommerce.start 使用 commerce.assets.start()');
  assert(live.catalog && live.catalog.rules.length === 3, 'CampaignCommerce 使用 commerce.assets.catalog()');
  assert(live.wallet && live.wallet.ok === true && live.wallet.items[0].amount === 100, 'CampaignCommerce 使用 commerce.assets.wallet()');
  assert(live.shop.service === fakeIap && live.shop.ready === true, 'CampaignShop.service 指向 platform.commerce.iap');
  assert(live.shop.nativeUserId === 'asset-u', 'CampaignShop 用 await commerce.iap.user() 取得 uid');
  assert(live.shop.catalog.some((item) => item.code === 'crown_gems_60'), 'CampaignShop 使用 commerce.iap.catalog()');
  await live.adGem();
  assert(adRequest && adRequest.placement === 'adGem', 'adGem 通过 platform.ads.showRewarded({placement}) 播放');
  assert(live.gemClaims.codes.length === 1, 'adGem 完整观看后提交 claimActivity 并记当日领取');
  assert(/预览模拟/.test(live.note), 'adGem 使用 result.mocked 显示预览说明');
  await live.shop.purchase('crown_gems_60');
  assert(/购买已由服务器确认到账/.test(live.shop.note), 'CampaignShop.purchase 走 commerce.iap.purchase 并按 delivered 发奖');
  await live.shop.exchange(false, 'crown_ticket_1');
  assert(live.shop.pending === null && /兑换已由服务器确认到账/.test(live.shop.note),
    'CampaignShop.exchange 走 commerce.iap.exchange 并在成功后清待确认');
  live.destroy();
  platform.ads = originalAds;
  platform.commerce = originalCommerce;
  window.__PM_PLATFORM__ = 'taptap';

  // Gacha：consume 返回 ok:false（如 capability_unavailable）时必须按失败处理，不能结算招募结果。
  save.saveJson('pendingDraw', null);
  const { CampaignGacha } = await import('../src/ui/game/CampaignGacha.js');
  const gachaProgress = { version: 3, factionId: 'iron-crown', meta: { gacha: { ops: [] } } };
  const gachaOwner = {
    app: { progress: gachaProgress },
    wallet: { items: [{ kind: 'item', key: 'draw_ticket', amount: 1 }] },
    catalog: { rules: [{ code: 'crown_draw_1', kind: 'consume', version: 1, costs: [{ kind: 'item', key: 'draw_ticket', amount: 1 }] }] },
    assets: {
      consume: async () => ({ ok: false, reason: 'capability_unavailable' }),
      wallet: async () => ({ ok: true, items: [] }),
      operation: async () => ({ ok: true }),
    },
    busy: false, render() {}, root: null, note: '',
  };
  const gacha = new CampaignGacha(gachaOwner);
  await gacha.run({ code: 'crown_draw_1', count: 1, tickets: 1 });
  assert(gacha.pending === null && /招募未完成/.test(gachaOwner.note), 'CampaignGacha 在 consume 返回 ok:false 时不结算且清掉待确认');
  assert(Array.isArray(gachaProgress.meta.gacha.ops) && gachaProgress.meta.gacha.ops.length === 0,
    'consume 不可用时不写入招募回执/结果');

  // ---- 4. 关键修复的静态回归断言 ----
  const cloudSrc = read('src/services/cloudSave.js');
  assert(/TAPTAP_LOCAL_KEYS\s*=\s*\['tapCommerce'\]/.test(cloudSrc), 'cloudSave 定义 TapTap 本机军需安全键');
  assert(/\.\.\.TAPTAP_LOCAL_KEYS/.test(cloudSrc), 'cloudKeys/restoreKeys 使用 TAPTAP_LOCAL_KEYS');
  assert(/last-write-wins/i.test(cloudSrc), 'cloudSave 注释明确 last-write-wins 边界');

  const bootSrc = read('src/boot.js');
  assert(/existingConfigs/.test(bootSrc) && /missingPaths/.test(bootSrc) && /allConfigsReady/.test(bootSrc),
    'boot 保留已有内联配置、只补缺失项，并提供 fetch 失败回退');
  assert(!/window\.__PM_PROJECT_CONFIGS__\s*=\s*Object\.create\(null\)\s*;/.test(bootSrc),
    'boot 不再无条件清空已有配置');

  const ironSrc = read('src/ironCrown.js');
  assert(/onCloudRestored[\s\S]*refreshAfterCloudRestore/.test(ironSrc), 'onCloudRestored 刷新军需/广告状态');
  assert(/new CloudSavePanel\(\{\s*onChanged/.test(ironSrc), 'CloudSavePanel 的手动恢复 onChanged 已接线');
  assert(/progress:imported[\s\S]*refreshAfterCloudRestore/.test(ironSrc), '备份导入事件也会刷新军需');

  const expansionSrc = read('src/ui/game/CampaignExpansionUi.js');
  assert(/createProgressBackup/.test(expansionSrc) && /parseProgressBackup/.test(expansionSrc), '导出/导入使用统一备份 wrapper codec');
  assert(/2097152/.test(expansionSrc), '备份文件 2MB 限制保留');
  assert(/本机军需/.test(expansionSrc) && /isTapPlatform/.test(expansionSrc), 'CampaignExpansionUi 文案按 TapTap/233 分支');
  assert(/付费资产始终从服务器读取/.test(expansionSrc), '233 的服务器付费文案仍保留（只在 233 分支）');

  const gachaSrc = read('src/ui/game/CampaignGacha.js');
  assert(/isTaptap/.test(gachaSrc) && /本机军需/.test(gachaSrc), 'CampaignGacha 按 TapTap/233 区分券的来源文案');
  const shopSrc = read('src/ui/game/CampaignShop.js');
  assert(/本机军需未接受这次兑换/.test(shopSrc), 'CampaignShop 的兑换失败文案按渠道区分');
  const commerceSrc = read('src/ui/game/CampaignCommerce.js');
  const directServices = /(?:from|import\()\s*['"]\.\.\/\.\.\/services\//;
  assert(!directServices.test(commerceSrc), 'CampaignCommerce 不再直接 import 233 SDK services');
  assert(!directServices.test(shopSrc), 'CampaignShop 不再直接 import 233 SDK services');
  assert(!directServices.test(gachaSrc), 'CampaignGacha 不再直接 import 233 SDK services');
  assert(/from ['"]\.\.\/\.\.\/platformHost\.js['"]/.test(commerceSrc) && /platform\.ads\.showRewarded/.test(commerceSrc)
    && /platform\.commerce\.assets/.test(commerceSrc), 'CampaignCommerce 改走 platformHost 的 ads / commerce.assets');
  assert(/platform\.ads\.showRewarded\(\{\s*placement\s*\}\)/.test(commerceSrc)
    && /watched\s*=\s*Boolean\(result && result\.ok\)/.test(commerceSrc),
    'CampaignCommerce.ad/adGem 均使用 platform.ads.showRewarded 且以 result.ok 判成功');
  assert(/from ['"]\.\.\/\.\.\/platformHost\.js['"]/.test(shopSrc) && /platform\.commerce\.iap/.test(shopSrc)
    && /this\.service\.user\(\)/.test(shopSrc), 'CampaignShop 改走 platform.commerce.iap（user() 为异步）');
  assert(/owner\.assets\.consume/.test(gachaSrc) && /owner\.assets\.wallet/.test(gachaSrc) && /owner\.assets\.operation/.test(gachaSrc),
    'CampaignGacha 改用 commerce.assets 的 consume/wallet/operation');
  assert(!/GetAssetsAsync|GetCatalogAsync|ConsumeAsync|ClaimActivityAsync|GetOperationAsync|RewardAdService|AssetService/.test(commerceSrc),
    'CampaignCommerce 不再调用旧 233 方法/SDK');
  assert(!/GetAssetsAsync|GetCatalogAsync|GetOrdersAsync|GetOrderAsync|PurchaseAsync|RecoverPurchaseAsync|ExchangeAsync|IapDeliveryService|IapService/.test(shopSrc),
    'CampaignShop 不再调用旧 233 IAP 方法/SDK');
  assert(!/ConsumeAsync|GetAssetsAsync|GetOperationAsync/.test(gachaSrc), 'CampaignGacha 不再调用旧 233 资产方法');
  const tapCommerceSrc = read('channels/taptap/adapter/tap-commerce.js');
  assert(/last-write-wins/i.test(tapCommerceSrc), 'tap-commerce adapter 注明 last-write-wins，不冒充服务端钱包');
  const hostSrc = read('src/platformHost.js');
  assert(/createLeyuanHost/.test(hostSrc) && /createPlatform\(\{\s*host\s*\}\)/.test(hostSrc) && /export \{ host \}/.test(hostSrc),
    'platformHost 使用 createLeyuanHost / createPlatform 真实绑定');
  assert(/commerce\s*=\s*\{/.test(hostSrc) && /assets:\s*\{/.test(hostSrc) && /iap:\s*\{/.test(hostSrc),
    'platformHost 绑定 commerce.assets / iap');
  assert(!/createMemoryHost/.test(hostSrc), 'platformHost 不再使用内存 mock host');

  console.log(`\n✓ 平台审核修复自测通过：共 ${passed} 项断言。`);
}

main().catch((error) => {
  console.error('\n✗ 平台审核修复自测失败：', error && error.stack ? error.stack : error);
  process.exit(1);
});
