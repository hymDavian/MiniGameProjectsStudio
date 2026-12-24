/**
 * shared/platform 抽象回归（Node，无需浏览器/真机 SDK）。
 *
 * 用 fake host 验证：
 *  - platform.ads.showRewarded 的 {ok,reason,msg,mocked?,status?} 规范化与 3 秒冷却；
 *  - platform.commerce.assets / iap 的方法名、{ok:true,...原结果} 包装、{ok:false} 透传、
 *    底层异常原样抛出、capability 缺失返回 capability_unavailable；
 *  - createLeyuanHost 能把 commerce 声明为能力并交给 createPlatform。
 *
 * 运行：node tests/self-test-platform-abstraction.mjs
 */
import { createPlatform } from '../vendor/platform/index.js';
import { createLeyuanHost } from '../vendor/platform/hosts.js';

let passed = 0;
function assert(cond, message) {
  if (!cond) throw new Error('断言失败：' + message);
  passed += 1;
  console.log(`  ✓ ${message}`);
}

function makeCommerce() {
  return {
    assets: {
      start: async () => ({ uid: 'u1', environment: 'test' }),
      catalog: async () => ({
        definitions: [],
        rules: [{ code: 'crown_ad_gem_1', kind: 'activity', rewards: [{ kind: 'currency', key: 'gem', amount: 10 }] }],
      }),
      wallet: async () => ({ revision: 3, items: [{ kind: 'currency', key: 'gem', amount: 60 }] }),
      consume: async (code, requestId, version) => ({ operationId: requestId, code, version }),
      claimActivity: async (code, requestId) => ({ operationId: requestId, code }),
      operation: async (requestId) => ({ completed: true, result: { operationId: requestId } }),
      disconnect: async () => undefined,
    },
    iap: {
      start: async () => ({ uid: 'u1', platform: 'fake' }),
      catalog: async () => ({ items: [{ code: 'crown_gems_60', kind: 'sku' }] }),
      wallet: async () => ({ revision: 3, items: [] }),
      orders: async () => ({ items: [{ cpOrderId: 'o1', status: 'delivered' }] }),
      order: async (id) => ({ cpOrderId: id, status: 'delivered' }),
      purchase: async (code) => ({ order: { cpOrderId: 'o2', productCode: code }, delivered: true, segment: { done: 1, total: 1 } }),
      recover: async (id) => ({ order: { cpOrderId: id }, delivered: true }),
      exchange: async (code, requestId) => ({ revision: 4, items: [], requestId }),
      disconnect: async () => undefined,
      user: async () => ({ uid: 'u1', platform: 'fake' }),
    },
  };
}

function makeHost(commerce = makeCommerce()) {
  return {
    id: 'fake',
    capabilities: {
      'ads.rewarded': true,
      'storage.local': false,
      'cloud.save': false,
      leaderboard: false,
      analytics: false,
      achievements: false,
      iap: true,
      commerce: true,
    },
    showRewarded: async () => ({ ok: true, success: true, status: 4, mocked: true, msg: 'fake-ad' }),
    commerce,
  };
}

async function main() {
  const host = makeHost();
  const platform = createPlatform({ host });

  // ---- 广告返回形状与 3 秒冷却 ----
  const ad1 = await platform.ads.showRewarded({ placement: 'revive' });
  assert(ad1.ok === true && ad1.reason === 'success' && ad1.mocked === true && ad1.status === 4,
    'platform 广告只透传 {ok,reason,msg,mocked,status} 并保留 mocked');
  const ad2 = await platform.ads.showRewarded({ placement: 'revive' });
  assert(ad2.ok === false && ad2.reason === 'cooldown', '成功广告后 3 秒内重复请求被平台拒绝');

  // ---- commerce.assets ----
  const start = await platform.commerce.assets.start();
  assert(start.ok === true && start.uid === 'u1', 'commerce.assets.start 返回 {ok:true,...原结果}');
  const catalog = await platform.commerce.assets.catalog();
  assert(catalog.ok === true && catalog.rules[0].code === 'crown_ad_gem_1', 'commerce.assets.catalog 保留 rules');
  const wallet = await platform.commerce.assets.wallet();
  assert(wallet.ok === true && wallet.revision === 3 && wallet.items[0].amount === 60, 'commerce.assets.wallet 保留余额');
  const receipt = await platform.commerce.assets.consume('crown_buy_order', 'req_1234567890123456', 1);
  assert(receipt.ok === true && receipt.operationId === 'req_1234567890123456' && receipt.version === 1,
    'commerce.assets.consume 保留回执并带 ok:true');
  const claim = await platform.commerce.assets.claimActivity('crown_ad_gem_1', 'req_1234567890123457');
  assert(claim.ok === true && claim.operationId === 'req_1234567890123457', 'commerce.assets.claimActivity 可用');
  const operation = await platform.commerce.assets.operation('req_1234567890123456');
  assert(operation.ok === true && operation.completed === true && operation.result.operationId === 'req_1234567890123456',
    'commerce.assets.operation 保留 completed/result');
  const disconnected = await platform.commerce.assets.disconnect();
  assert(disconnected.ok === true, 'commerce.assets.disconnect 无返回值也包装为 {ok:true}');

  // ---- commerce.iap（含异步 user） ----
  const iapStart = await platform.commerce.iap.start();
  assert(iapStart.ok === true && iapStart.uid === 'u1', 'commerce.iap.start 可用');
  const items = await platform.commerce.iap.catalog();
  assert(items.ok === true && items.items[0].code === 'crown_gems_60', 'commerce.iap.catalog 保留 items');
  const iapWallet = await platform.commerce.iap.wallet();
  assert(iapWallet.ok === true && iapWallet.revision === 3, 'commerce.iap.wallet 可用');
  const orders = await platform.commerce.iap.orders();
  assert(orders.ok === true && orders.items[0].cpOrderId === 'o1', 'commerce.iap.orders 保留订单');
  const order = await platform.commerce.iap.order('o1');
  assert(order.ok === true && order.cpOrderId === 'o1', 'commerce.iap.order 保留订单详情');
  const user = await platform.commerce.iap.user();
  assert(user.ok === true && user.uid === 'u1', 'commerce.iap.user 是异步且保留 uid');
  const purchase = await platform.commerce.iap.purchase('crown_gems_60');
  assert(purchase.ok === true && purchase.delivered === true && purchase.order.cpOrderId === 'o2',
    'commerce.iap.purchase 保留 delivered/order/segment');
  const recovered = await platform.commerce.iap.recover('o2');
  assert(recovered.ok === true && recovered.delivered === true && recovered.order.cpOrderId === 'o2', 'commerce.iap.recover 可用');
  const exchanged = await platform.commerce.iap.exchange('crown_ticket_1', 'req_1234567890123458');
  assert(exchanged.ok === true && exchanged.revision === 4, 'commerce.iap.exchange 保留余额快照');
  const iapDisconnected = await platform.commerce.iap.disconnect();
  assert(iapDisconnected.ok === true, 'commerce.iap.disconnect 无返回值也包装为 {ok:true}');

  // ---- ok:false 原样透传；底层异常原样抛出 ----
  host.commerce.assets.consume = async () => ({ ok: false, reason: 'capability_unavailable' });
  const failed = await platform.commerce.assets.consume('x', 'req_1234567890123459', 1);
  assert(failed.ok === false && failed.reason === 'capability_unavailable', 'host 返回 ok:false 时平台原样透传，不改写 ok');
  host.commerce.iap.purchase = async () => {
    const error = new Error('network');
    error.code = 'TIMEOUT';
    error.outcomeUnknown = true;
    throw error;
  };
  let thrown = null;
  try { await platform.commerce.iap.purchase('crown_gems_60'); } catch (error) { thrown = error; }
  assert(thrown && thrown.code === 'TIMEOUT' && thrown.outcomeUnknown === true,
    'commerce 底层异常原样抛出（保留 code/outcomeUnknown，供待确认流程使用）');

  // ---- capability 缺失 ----
  const noPlatform = createPlatform({ host: { id: 'none', capabilities: { commerce: false, 'ads.rewarded': false } } });
  const noAssets = await noPlatform.commerce.assets.start();
  assert(noAssets.ok === false && noAssets.reason === 'capability_unavailable', 'commerce 未绑定时返回 capability_unavailable');
  const noAd = await noPlatform.ads.showRewarded({});
  assert(noAd.ok === false && noAd.reason === 'capability_unavailable', 'ads 未绑定时返回 capability_unavailable');

  // ---- createLeyuanHost 能力声明与绑定 ----
  const bound = createLeyuanHost({ id: 'bound233', showRewarded: makeHost().showRewarded, commerce: makeCommerce() });
  assert(bound.id === 'bound233' && bound.capabilities.commerce === true && bound.capabilities['ads.rewarded'] === true,
    'createLeyuanHost 把 commerce/showRewarded 声明为能力');
  assert(bound.capabilities.iap === false, 'createLeyuanHost 未绑定 purchase 时 iap 为 false');
  const boundPlatform = createPlatform({ host: bound });
  const boundAd = await boundPlatform.ads.showRewarded({ placement: 'supply' });
  assert(boundAd.ok === true && boundAd.mocked === true, '绑定后的 host 经平台广告能返回真实结果');
  const boundWallet = await boundPlatform.commerce.assets.wallet();
  assert(boundWallet.ok === true && boundWallet.revision === 3, '绑定后的 host 经平台 commerce.assets 能读取钱包');

  // ---- TapTap 标记下的 platformHost 分支（只读能力，不触发 SDK 调用）----
  globalThis.window = { __PM_PLATFORM__: 'taptap' };
  const tapPlatformHost = await import('../src/platformHost.js?taptap=1');
  assert(tapPlatformHost.host.id === 'taptap' && tapPlatformHost.platform.id === 'taptap',
    'TapTap 标记下 platformHost/platform id 自动为 taptap');
  assert(tapPlatformHost.host.capabilities.iap === false && tapPlatformHost.host.capabilities.commerce === true
    && tapPlatformHost.host.capabilities['ads.rewarded'] === true,
    'TapTap 下不提供顶层 iap，但保留 ads.rewarded 与 commerce');
  delete globalThis.window;

  console.log(`\n✓ shared/platform 抽象自测通过：共 ${passed} 项断言。`);
}

main().catch((error) => {
  console.error('\n✗ shared/platform 抽象自测失败：', error && error.stack ? error.stack : error);
  process.exit(1);
});
