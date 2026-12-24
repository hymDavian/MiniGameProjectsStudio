/**
 * TapTap 渠道的本地军需运行时（替代 233 资产服务器与内购）。
 *
 * TapTap H5 没有内购：原本的宝石包改为「完整观看激励视频领取」，
 * 钱包、订单、兑换与消耗保存在本机（存档键 tapCommerce），并随 TapTap 云存档同步。
 * 同步按整份存档时间戳 last-write-wins（见 src/services/cloudSave.js），不是服务端钱包；
 * 进度备份通过 CampaignCommerce.exportLocalBackup/restoreLocalBackup 整份导出/导入，
 * 双端同时消费或领取时只保留较新上传的一份，不做逐笔对账。
 * 接口形状对齐 233 pm-assets / pm-iap，业务 src/services/* 无需改动。
 */
import { loadJson, saveJson } from '../src/core/save.js';
import { rewardAd } from './tap-ad.js';

const STATE_KEY = 'tapCommerce';
const AD_GEM_CODES = ['crown_ad_gem_1', 'crown_ad_gem_2', 'crown_ad_gem_3'];
const AD_GEM_AMOUNT = 10;
const ORDER_LIMIT = 20;
const OPERATION_LIMIT = 80;

// 每个宝石包需要完整观看的激励视频段数：档位越高累计观看次数越多，避免只挑奖励最高的一档一次看完。
const GEM_SKUS = [
  { code: 'crown_gems_60', name: '60 宝石', price: 6, gems: 60, ads: 1 },
  { code: 'crown_gems_300', name: '300 宝石', price: 30, gems: 300, ads: 2 },
  { code: 'crown_gems_748', name: '748 宝石（含加赠）', price: 68, gems: 748, ads: 4 },
  { code: 'crown_gems_1472', name: '1472 宝石（含加赠）', price: 128, gems: 1472, ads: 7 },
  { code: 'crown_gems_3936', name: '3936 宝石（含加赠）', price: 328, gems: 3936, ads: 12 },
];

const EXCHANGES = [
  { code: 'crown_ticket_1', name: '招募券 ×1', gems: 175, rewards: [{ kind: 'item', key: 'draw_ticket', amount: 1 }] },
  { code: 'crown_ticket_10', name: '招募券 ×10', gems: 1750, rewards: [{ kind: 'item', key: 'draw_ticket', amount: 10 }] },
  { code: 'crown_title_1', name: '称号·金冠领主', gems: 329, rewards: [{ kind: 'entitlement', key: 'title_gilded', amount: 1 }] },
  { code: 'crown_title_2', name: '称号·苍蓝军旗', gems: 669, rewards: [{ kind: 'entitlement', key: 'title_azure', amount: 1 }] },
  { code: 'crown_title_3', name: '称号·铁冠使节', gems: 1289, rewards: [{ kind: 'entitlement', key: 'title_legate', amount: 1 }] },
];

const CONSUME_RULES = [
  { kind: 'consume', code: 'respec_talents', name: '天赋洗点', version: 1, rewards: [], costs: [{ kind: 'currency', key: 'gem', amount: 77 }] },
  { kind: 'consume', code: 'crown_buy_order', name: '宝石补国王令', version: 1, rewards: [], costs: [{ kind: 'currency', key: 'gem', amount: 47 }] },
  { kind: 'consume', code: 'crown_draw_1', name: '招募 1 次', version: 1, rewards: [], costs: [{ kind: 'item', key: 'draw_ticket', amount: 1 }] },
  { kind: 'consume', code: 'crown_draw_10', name: '招募 10 次', version: 1, rewards: [], costs: [{ kind: 'item', key: 'draw_ticket', amount: 10 }] },
];

const ACTIVITY_RULES = AD_GEM_CODES.map((code, index) => ({
  kind: 'activity',
  code,
  name: '广告宝石 ' + (index + 1),
  version: 1,
  rewards: [{ kind: 'currency', key: 'gem', amount: AD_GEM_AMOUNT }],
  costs: [],
}));

const DEFINITIONS = [
  { kind: 'currency', key: 'gem', name: '宝石', transferable: false, maxTransfer: 0, version: 1 },
  { kind: 'item', key: 'draw_ticket', name: '招募券', transferable: false, maxTransfer: 0, version: 1 },
  { kind: 'item', key: 'hero_fragment', name: '熟悉碎片', transferable: false, maxTransfer: 0, version: 1 },
  { kind: 'entitlement', key: 'title_gilded', name: '称号·金冠领主', transferable: false, maxTransfer: 0, version: 1 },
  { kind: 'entitlement', key: 'title_azure', name: '称号·苍蓝军旗', transferable: false, maxTransfer: 0, version: 1 },
  { kind: 'entitlement', key: 'title_legate', name: '称号·铁冠使节', transferable: false, maxTransfer: 0, version: 1 },
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function tapDay(now) {
  const d = new Date((now || Date.now()) + 8 * 3600000);
  const pad = n => (n < 10 ? '0' : '') + n;
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

function tapError(code, message, outcomeUnknown = false) {
  const error = new Error(message || code);
  error.code = code;
  error.outcomeUnknown = outcomeUnknown;
  return error;
}

function freshState() {
  return {
    version: 1,
    uid: 'taptap-local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10),
    revision: 1,
    items: [
      { kind: 'currency', key: 'gem', amount: 0 },
      { kind: 'item', key: 'draw_ticket', amount: 0 },
      { kind: 'item', key: 'hero_fragment', amount: 0 },
    ],
    operations: {},
    operationOrder: [],
    exchangeResults: {},
    orders: [],
    activity: { day: '', codes: [] },
    adProgress: { day: '', items: {} },
  };
}

function normalizeState(raw) {
  const state = raw && typeof raw === 'object' ? raw : freshState();
  let dirty = !raw || typeof raw !== 'object';
  if (!state.uid) { state.uid = freshState().uid; dirty = true; }
  if (!Number.isFinite(state.revision) || state.revision < 1) { state.revision = 1; dirty = true; }
  if (!Array.isArray(state.items)) { state.items = []; dirty = true; }
  ['gem', 'draw_ticket', 'hero_fragment'].forEach((key) => {
    if (!state.items.some(x => x && x.key === key)) {
      state.items.push({ kind: key === 'gem' ? 'currency' : 'item', key, amount: 0 });
      dirty = true;
    }
  });
  if (!state.operations || typeof state.operations !== 'object') { state.operations = {}; dirty = true; }
  if (!Array.isArray(state.operationOrder)) { state.operationOrder = []; dirty = true; }
  if (!state.exchangeResults || typeof state.exchangeResults !== 'object') { state.exchangeResults = {}; dirty = true; }
  if (!Array.isArray(state.orders)) { state.orders = []; dirty = true; }
  if (!state.activity || typeof state.activity !== 'object' || !Array.isArray(state.activity.codes)) {
    state.activity = { day: '', codes: [] };
    dirty = true;
  }
  if (!state.adProgress || typeof state.adProgress !== 'object' || typeof state.adProgress.items !== 'object') {
    state.adProgress = { day: '', items: {} };
    dirty = true;
  }
  if (dirty) saveJson(STATE_KEY, state);
  return state;
}

/** 读取当日广告分段进度；跨天自动归零，昨天攒的段数不带到今天。 */
function readProgress(state) {
  const today = tapDay();
  if (!state.adProgress || state.adProgress.day !== today) return { day: today, items: {} };
  return state.adProgress;
}

function progressDone(state, code) {
  const progress = readProgress(state);
  return Math.max(0, Math.floor(Number((progress.items || {})[code]) || 0));
}

function readState() {
  return normalizeState(loadJson(STATE_KEY, null));
}

function saveState(state) {
  saveJson(STATE_KEY, state);
}

function assetAmount(state, kind, key) {
  const item = state.items.find(x => x.kind === kind && x.key === key);
  return item ? Math.max(0, Math.floor(Number(item.amount) || 0)) : 0;
}

function addAsset(state, asset) {
  const amount = Math.max(0, Math.floor(Number(asset && asset.amount) || 0));
  if (!asset || !asset.key || amount <= 0) return;
  let item = state.items.find(x => x.kind === asset.kind && x.key === asset.key);
  if (!item) {
    item = { kind: asset.kind, key: asset.key, amount: 0 };
    state.items.push(item);
  }
  item.amount = Math.max(0, Math.floor(Number(item.amount) || 0)) + amount;
}

function checkCosts(state, costs) {
  (costs || []).forEach((cost) => {
    const need = Math.max(0, Math.floor(Number(cost.amount) || 0));
    if (assetAmount(state, cost.kind, cost.key) < need) {
      throw tapError('INSUFFICIENT_ASSET', '余额不足，本次没有扣除。', false);
    }
  });
}

function spendCosts(state, costs) {
  checkCosts(state, costs);
  (costs || []).forEach((cost) => {
    const need = Math.max(0, Math.floor(Number(cost.amount) || 0));
    if (need <= 0) return;
    const item = state.items.find(x => x.kind === cost.kind && x.key === cost.key);
    if (item) item.amount = Math.max(0, Math.floor(Number(item.amount) || 0) - need);
  });
}

function cloneWallet(state) {
  return { revision: state.revision, items: clone(state.items) };
}

function recordOperation(state, receipt) {
  if (!receipt || !receipt.operationId) return;
  state.operations[receipt.operationId] = receipt;
  if (state.operationOrder.indexOf(receipt.operationId) === -1) state.operationOrder.push(receipt.operationId);
  while (state.operationOrder.length > OPERATION_LIMIT) {
    const drop = state.operationOrder.shift();
    delete state.operations[drop];
  }
}

function iapCatalogItems() {
  const state = readState();
  const skus = GEM_SKUS.map(sku => ({
    kind: 'sku',
    code: sku.code,
    name: sku.name,
    price: sku.price,
    version: 1,
    adWatches: sku.ads,
    adDone: Math.min(progressDone(state, sku.code), sku.ads),
    rewards: [{ kind: 'currency', key: 'gem', amount: sku.gems }],
    costs: [],
  }));
  const exchanges = EXCHANGES.map(item => ({
    kind: 'exchange',
    code: item.code,
    name: item.name,
    price: 0,
    version: 1,
    rewards: clone(item.rewards),
    costs: [{ kind: 'currency', key: 'gem', amount: item.gems }],
  }));
  return [...skus, ...exchanges];
}

function adRewarded(result) {
  return !!(result
    && (result.ok === true || result.success === true)
    && (result.reason === 'rewarded' || result.status === 4));
}

let purchaseInFlight = false;

// ── AssetService：钱包、目录、活动领取、消耗与查询 ─────────────────────────

const assetService = {
  async StartAsync() {
    const state = readState();
    return { uid: state.uid, environment: 'live' };
  },
  async GetCatalogAsync() {
    return {
      definitions: clone(DEFINITIONS),
      rules: clone([...ACTIVITY_RULES, ...CONSUME_RULES]),
    };
  },
  async GetAssetsAsync() {
    return cloneWallet(readState());
  },
  async ClaimActivityAsync(code, requestId) {
    const rule = ACTIVITY_RULES.find(item => item.code === code);
    if (!rule) throw tapError('ACTIVITY_NOT_FOUND', '没有这个活动。', false);
    if (!requestId || typeof requestId !== 'string') throw tapError('INVALID_REQUEST', '领取请求无效。', false);
    const state = readState();
    if (state.operations[requestId]) return state.operations[requestId];
    const today = tapDay();
    if (!state.activity || state.activity.day !== today) state.activity = { day: today, codes: [] };
    if (state.activity.codes.indexOf(code) !== -1) {
      throw tapError('ALREADY_CLAIMED', '今天的这个广告宝石已领取。', false);
    }
    rule.rewards.forEach(reward => addAsset(state, reward));
    state.activity.codes.push(code);
    state.revision += 1;
    const receipt = { operationId: requestId, code, rewards: clone(rule.rewards), at: Date.now() };
    recordOperation(state, receipt);
    saveState(state);
    return receipt;
  },
  async ConsumeAsync(code, requestId, expectedVersion) {
    const rule = CONSUME_RULES.find(item => item.code === code);
    if (!rule) throw tapError('RULE_NOT_FOUND', '没有这个消耗规则。', false);
    if (!requestId || typeof requestId !== 'string') throw tapError('INVALID_REQUEST', '消耗请求无效。', false);
    const state = readState();
    if (state.operations[requestId]) return state.operations[requestId];
    if (expectedVersion && Number(expectedVersion) !== rule.version) {
      throw tapError('VERSION_MISMATCH', '规则版本已更新，请刷新军需。', false);
    }
    spendCosts(state, rule.costs);
    state.revision += 1;
    const receipt = { operationId: requestId, code, costs: clone(rule.costs), at: Date.now() };
    recordOperation(state, receipt);
    saveState(state);
    return receipt;
  },
  async GetOperationAsync(requestId) {
    const state = readState();
    const receipt = requestId ? state.operations[requestId] : null;
    return receipt ? { completed: true, result: receipt } : { completed: false };
  },
  async GetMarketCapabilitiesAsync() {
    return { apiMajor: 1, modes: [], policy: {} };
  },
  Disconnect() {},
};

// ── IapDeliveryService：宝石包看广告领取 + 宝石兑换招募券/称号 ───────────────

const iapDeliveryService = {
  async StartAsync() {
    const state = readState();
    return { uid: state.uid, platform: 'taptap' };
  },
  async GetCatalogAsync() {
    return { items: iapCatalogItems() };
  },
  async GetAssetsAsync() {
    return cloneWallet(readState());
  },
  async GetOrdersAsync() {
    return { items: clone(readState().orders) };
  },
  async GetOrderAsync(id) {
    const order = readState().orders.find(item => item.cpOrderId === id);
    if (!order) throw tapError('ORDER_NOT_FOUND', '没有找到这笔订单。', false);
    return clone(order);
  },
  async ReconcileAsync(id) {
    return iapDeliveryService.GetOrderAsync(id);
  },
  async WaitForDeliveryAsync(id) {
    const order = await iapDeliveryService.GetOrderAsync(id);
    return { order, delivered: order.status === 'delivered', mocked: false };
  },
  async RecoverPurchaseAsync(id) {
    const order = readState().orders.find(item => item.cpOrderId === id);
    if (!order) return { order: null, delivered: false, mocked: false };
    return { order: clone(order), delivered: order.status === 'delivered', mocked: false };
  },
  async PurchaseAsync(code) {
    const sku = GEM_SKUS.find(entry => entry.code === code);
    if (!sku) throw tapError('PRODUCT_NOT_FOUND', '商店里没有这个商品。', false);
    if (purchaseInFlight) throw tapError('BUSY', '正在领取上一份奖励。', false);

    purchaseInFlight = true;
    try {
      const adResult = await rewardAd.showRewardVideoAd({ timeoutMs: 120000 });
      const rewarded = adRewarded(adResult);
      const now = Date.now();
      const total = sku.ads;
      const state = readState();

      if (!rewarded) {
        // 未完整观看：不计段、不发奖，原商品可重新点击；进度保留在本机。
        return { order: null, delivered: false, cancelled: true, segment: { done: progressDone(state, code), total }, mocked: false, paymentResult: null, adResult };
      }

      const progress = readProgress(state);
      const done = Math.min(progressDone(state, code) + 1, total);
      progress.items[code] = done;
      state.adProgress = progress;

      if (done < total) {
        // 段数还没看满：先记进度，不发宝石，可继续看同一份商品推进下一段。
        saveState(state);
        return { order: null, delivered: false, cancelled: false, segment: { done, total }, assets: cloneWallet(state), mocked: false, paymentResult: null, adResult };
      }

      // 段数看满：一次性发放宝石并记一笔领取记录。
      const cpOrderId = 'ad_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 10);
      const order = {
        cpOrderId,
        productCode: sku.code,
        productName: sku.name,
        productPrice: sku.price,
        count: 1,
        status: 'delivered',
        paymentStarted: false,
        canStartPayment: true,
        confirmationStatus: 'paid',
        checkedAt: now,
        confirmedAt: now,
        confirmationError: null,
        errorCode: null,
        createdAt: now,
        deliveredAt: now,
      };
      const rewards = [{ kind: 'currency', key: 'gem', amount: sku.gems }];
      rewards.forEach(reward => addAsset(state, reward));
      delete progress.items[code]; // 领取完成，清掉该包的分段进度。
      state.revision += 1;
      state.orders.unshift(order);
      state.orders = state.orders.slice(0, ORDER_LIMIT);
      saveState(state);
      return { order, delivered: true, segment: { done: total, total }, assets: cloneWallet(state), mocked: false, paymentResult: null, adResult };
    } finally {
      purchaseInFlight = false;
    }
  },
  async ExchangeAsync(code, requestId) {
    const item = EXCHANGES.find(entry => entry.code === code);
    if (!item) throw tapError('PRODUCT_NOT_FOUND', '这个兑换不存在。', false);
    if (!requestId || typeof requestId !== 'string') throw tapError('INVALID_REQUEST', '兑换请求无效。', false);
    const state = readState();
    if (state.exchangeResults[requestId]) return clone(state.exchangeResults[requestId]);

    item.rewards.forEach((reward) => {
      if (reward.kind === 'entitlement' && assetAmount(state, reward.kind, reward.key) > 0) {
        throw tapError('ALREADY_OWNED', '已达到持有上限，本次没有扣款。', false);
      }
    });
    spendCosts(state, [{ kind: 'currency', key: 'gem', amount: item.gems }]);
    item.rewards.forEach(reward => addAsset(state, reward));
    state.revision += 1;
    const snapshot = cloneWallet(state);
    state.exchangeResults[requestId] = snapshot;
    // 兑换结果快照只留最近 40 条，避免本地存储无限增长。
    const ids = Object.keys(state.exchangeResults);
    if (ids.length > 40) delete state.exchangeResults[ids[0]];
    saveState(state);
    return clone(snapshot);
  },
  Disconnect() {},
};

export function createAssetRuntime() {
  class AssetError extends Error {
    constructor(message, code) {
      super(message || 'capability_unavailable');
      this.name = 'AssetError';
      this.code = code || 'capability_unavailable';
    }
  }
  const AssetService = function AssetService() { return assetService; };
  AssetService.Instance = assetService;
  return {
    AssetError,
    AssetService,
    createAssetService: () => assetService,
    getAssetService: () => assetService,
  };
}

export function createIapDeliveryRuntime() {
  class IapDeliveryError extends Error {
    constructor(code, orderId) {
      super(code || 'capability_unavailable');
      this.name = 'IapDeliveryError';
      this.code = code || 'capability_unavailable';
      this.orderId = orderId || '';
    }
  }
  return {
    IapDeliveryError,
    IapDeliveryService: Object.freeze({ Instance: iapDeliveryService }),
    createIapDeliveryService: () => iapDeliveryService,
    getIapDeliveryService: () => iapDeliveryService,
  };
}

export function createIapRuntime() {
  const iap = {
    getUser() {
      const state = readState();
      return { uid: state.uid, platform: 'taptap', tapAdCommerce: true };
    },
  };
  return {
    PAY_RESULT: Object.freeze({ SUCCESS: 0, CANCELLED: 1, FAILED: -1 }),
    getBuildProfile: () => 'release',
    iap,
    iapHasServer: false,
    isLikelyLeyuanApp: () => false,
    isPreviewBuild: () => false,
    isPreviewOrDebugMode: () => false,
    shouldAutoMockOnFailure: () => false,
    shouldShowIapDebugPanel: () => false,
  };
}
