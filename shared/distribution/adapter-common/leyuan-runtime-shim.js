/**
 * 233 运行时桥的渠道降级实现。
 *
 * 《暗黑回响》这类从 233 乐园起步的 H5 子游戏，业务层 `src/services/*.js` 会
 * `load("<64 位键>")` 取 233 SDK 运行时，并在缺失时直接抛 SDK_RUNTIME_NOT_LOADED。
 * 非 233 渠道没有这些 SDK，需要在 adapter 层把同一批键映射成「能力降级」实现：
 *   - 广告、内购、排行、233 资产服务器一律按 capability_unavailable 返回，不伪造奖励；
 *   - 业务模块拿到的对象形状与 233 一致，不会因为 undefined 属性在启动期崩溃。
 *
 * 业务侧不改写；渠道差异只体现在传入的 ad 桥与 platform 名称上。
 */

const CAPABILITY_UNAVAILABLE = 'capability_unavailable';

/** 业务用 `adResult.status !== 4` 判定发奖成功，必须与 233 pm-iaa 保持一致。 */
const AD_STATUS = Object.freeze({
  FAILED: -1,
  SHOWN: 0,
  CLOSED: 1,
  SKIPPED: 2,
  CLICKED: 3,
  REWARDED: 4,
});

function unavailable(message) {
  const error = new Error(message || CAPABILITY_UNAVAILABLE);
  error.code = CAPABILITY_UNAVAILABLE;
  return error;
}

function buildProfile() {
  return 'release';
}

function never() {
  return false;
}

/** 广告不可用时的替身：形状齐全，始终返回 unsupported。 */
function unsupportedAd() {
  return {
    // 返回 true 可以让业务跳过拉取 233 的 MetaH5Ad 脚本（见 game/adRewards.js）。
    isSdkLoaded: () => true,
    isAdSupported: () => false,
    isMockMode: () => false,
    async showRewardVideoAd() {
      return { success: false, status: null, reason: 'unsupported', mocked: false };
    },
    destroy() {},
  };
}

function normalizeAd(ad) {
  if (!ad || typeof ad.showRewardVideoAd !== 'function') return unsupportedAd();
  return {
    isSdkLoaded: () => true,
    isAdSupported: () => (typeof ad.isAdSupported === 'function' ? ad.isAdSupported() : true),
    isMockMode: () => (typeof ad.isMockMode === 'function' ? ad.isMockMode() : false),
    showRewardVideoAd: (...args) => ad.showRewardVideoAd(...args),
    destroy: () => {
      try {
        if (typeof ad.destroy === 'function') ad.destroy();
      } catch {
        /* 销毁失败不影响游戏 */
      }
    },
  };
}

/**
 * 233 资产服务器替身。
 * StartAsync 返回本机身份，让「每日广告次数」这类纯本地计数仍能工作；
 * 任何需要服务端发奖的调用都明确失败，避免玩家看完广告拿不到东西还以为到账。
 */
function createAssetRuntime(platform) {
  class AssetError extends Error {
    constructor(message, code) {
      super(message || CAPABILITY_UNAVAILABLE);
      this.name = 'AssetError';
      this.code = code || CAPABILITY_UNAVAILABLE;
    }
  }

  function localUid() {
    const key = 'de.platform.uid';
    const random = () => `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) return saved;
      const created = random();
      window.localStorage.setItem(key, created);
      return created;
    } catch {
      return random();
    }
  }

  const service = {
    StartAsync: async () => ({ uid: localUid(), platform }),
    GetAssetsAsync: async () => ({ revision: 0, items: [] }),
    ClaimActivityAsync: async () => {
      throw new AssetError(`${platform} 渠道没有 233 资产服务器，活动奖励不可用`);
    },
    GetOperationAsync: async () => {
      throw new AssetError(`${platform} 渠道没有 233 资产服务器，订单查询不可用`);
    },
    Disconnect: () => {},
  };

  const AssetService = function AssetService() {
    return service;
  };
  AssetService.Instance = service;

  return {
    AssetError,
    AssetService,
    createAssetService: () => service,
    getAssetService: () => service,
  };
}

function createIapRuntime() {
  return {
    PAY_RESULT: Object.freeze({}),
    getBuildProfile: buildProfile,
    iap: null,
    iapHasServer: false,
    isLikelyLeyuanApp: never,
    isPreviewBuild: never,
    isPreviewOrDebugMode: never,
    shouldAutoMockOnFailure: never,
    shouldShowIapDebugPanel: never,
  };
}

function createIapDeliveryRuntime(platform) {
  class IapDeliveryError extends Error {
    constructor(message) {
      super(message || CAPABILITY_UNAVAILABLE);
      this.name = 'IapDeliveryError';
      this.code = CAPABILITY_UNAVAILABLE;
    }
  }
  const fail = () => {
    throw new IapDeliveryError(`${platform} 渠道不提供内购`);
  };
  return {
    IapDeliveryError,
    IapDeliveryService: null,
    createIapDeliveryService: fail,
    getIapDeliveryService: fail,
  };
}

function createLeaderboardRuntime() {
  class LeaderboardError extends Error {
    constructor(message) {
      super(message || CAPABILITY_UNAVAILABLE);
      this.name = 'LeaderboardError';
      this.code = CAPABILITY_UNAVAILABLE;
    }
  }
  const fail = () => {
    throw new LeaderboardError('当前渠道未接入排行榜');
  };
  return {
    LeaderboardError,
    applyPlayerRestriction: () => {},
    showPlayerRestriction: never,
    signLeaderboardRequest: async () => null,
    getLeaderboardManager: fail,
    createLeaderboardManager: fail,
    createRuntimeTransport: fail,
    openLeaderboardPanel: never,
  };
}

function createUserInfoRuntime() {
  return {
    GENDER: Object.freeze({ UNKNOWN: 0, MALE: 1, FEMALE: 2 }),
    getBuildProfile: buildProfile,
    isLikelyLeyuanApp: never,
    isPreviewBuild: never,
    leyuanProfile: null,
    shouldAutoMockOnFailure: never,
  };
}

function createBridgeRuntime() {
  return {
    BRIDGE_EMPTY_PARAM: '',
    execBridgeAsync: async () => null,
    isLeyuanBridgeAvailable: never,
  };
}

/**
 * @param {object} options
 * @param {Record<string, string|string[]>} options.keys 业务实际使用的运行时键，见渠道 runtime-keys.js
 * @param {string} options.platform 渠道名，只用于错误文案
 * @param {object|null} [options.ad] 渠道广告桥（形状同 233 rewardAd）
 */
export function createLeyuanRuntimeShim(options = {}) {
  const platform = options.platform || 'h5';
  const keys = options.keys || {};
  const ad = normalizeAd(options.ad);

  // 64 位键 → 降级运行时实例。键名（iaa/asset/...）对应的单个键或键数组来自 options.keys。
  const keyToRuntime = new Map();
  const adRuntime = {
    AD_STATUS,
    AD_TYPE: Object.freeze({}),
    rewardAd: ad,
    getBuildProfile: buildProfile,
    isLikelyLeyuanApp: never,
    isPreviewBuild: never,
    shouldAutoMockOnFailure: never,
    shouldShowIaaDebugPanel: never,
  };
  const assetRuntime = createAssetRuntime(platform);
  const iapRuntime = createIapRuntime();
  const iapDeliveryRuntime = createIapDeliveryRuntime(platform);
  const leaderboardRuntime = createLeaderboardRuntime();
  const userInfoRuntime = createUserInfoRuntime();
  const bridgeRuntime = createBridgeRuntime();

  // 键可能以单个字符串或字符串数组登记，两种都接受。
  function register(name, runtime) {
    const value = keys[name];
    if (!value) return;
    const list = Array.isArray(value) ? value : [value];
    list.forEach((key) => {
      if (typeof key === 'string') keyToRuntime.set(key, runtime);
    });
  }
  register('iaa', adRuntime);
  register('iap', iapRuntime);
  register('asset', assetRuntime);
  register('iapDelivery', iapDeliveryRuntime);
  register('leaderboard', leaderboardRuntime);
  register('userInfo', userInfoRuntime);
  register('bridge', bridgeRuntime);
  // 调试面板类键由 233 后台自检使用，渠道包里给空对象即可。
  register('debugPanels', Object.freeze({}));

  return function requireRuntime(key) {
    const runtime = keyToRuntime.get(key);
    if (runtime) return runtime;
    // 绝不返回 null：业务在模块顶层就解构属性，null 会直接炸启动。
    console.info(`[${platform}] 未登记的 233 运行时键，返回空实现：${String(key).slice(0, 8)}`);
    return Object.freeze({});
  };
}