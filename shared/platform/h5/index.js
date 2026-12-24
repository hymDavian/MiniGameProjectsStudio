const REWARD_COOLDOWN_MS = 3000;

function unavailable(reason = 'capability_unavailable') {
  return { ok: false, reason };
}

/**
 * H5 子游戏的唯一平台入口。
 * 业务调用 createPlatform({ host })，不要直接碰 233 SDK。
 */
export function createPlatform({ host } = {}) {
  if (!host || !host.capabilities) {
    throw new Error('createPlatform 需要 host。H5 使用 shared/platform/h5/hosts.js。');
  }

  let rewardBusy = false;
  let rewardAt = 0;

  async function call(capability, method, args) {
    if (host.capabilities[capability] !== true || typeof host[method] !== 'function') {
      return unavailable();
    }
    const result = await host[method](...args);
    if (result && result.ok === false) return result;
    return { ok: true, ...(result || {}) };
  }

  /**
   * 军需/内购是分组能力（commerce.assets / commerce.iap），
   * 由宿主的 host.commerce[group][method] 提供；未绑定时统一返回 capability_unavailable。
   */
  async function commerceCall(group, method, args) {
    const service = host.commerce && host.commerce[group];
    if (host.capabilities.commerce !== true || !service || typeof service[method] !== 'function') {
      return unavailable();
    }
    const result = await service[method](...args);
    if (result && result.ok === false) return result;
    const data = result && typeof result === 'object' ? result : (result == null ? {} : { value: result });
    return { ok: true, ...data };
  }

  return {
    id: host.id,
    capabilities: host.capabilities,
    has(name) {
      return host.capabilities[name] === true;
    },
    ready() {
      return typeof host.ready === 'function' ? host.ready() : Promise.resolve({ id: host.id });
    },
    ads: {
      async showRewarded(request = {}) {
        if (host.capabilities['ads.rewarded'] !== true || typeof host.showRewarded !== 'function') {
          return unavailable();
        }
        const now = Date.now();
        if (rewardBusy) return unavailable('busy');
        if (now - rewardAt < REWARD_COOLDOWN_MS) return unavailable('cooldown');
        rewardBusy = true;
        try {
          const result = await host.showRewarded(request);
          const ok = result?.ok === true || result?.success === true;
          if (ok) rewardAt = Date.now();
          return {
            ok,
            reason: ok ? 'success' : (result?.reason || 'failed'),
            msg: result?.msg,
            // 预览/诊断附加信息：只透传展示需要的字段，不把 SDK 原始回包带到业务。
            ...(result && typeof result.mocked === 'boolean' ? { mocked: result.mocked } : {}),
            ...(result && result.status != null ? { status: result.status } : {}),
          };
        } finally {
          rewardBusy = false;
        }
      },
    },
    storage: {
      get: (key) => call('storage.local', 'storageGet', [key]),
      set: (key, value) => call('storage.local', 'storageSet', [key, value]),
    },
    cloud: {
      get: (key) => call('cloud.save', 'cloudGet', [key]),
      set: (key, value) => call('cloud.save', 'cloudSet', [key, value]),
    },
    leaderboard: {
      submit: (board, score) => call('leaderboard', 'submitScore', [board, score]),
      list: (board, start = 0, count = 10) => call('leaderboard', 'listRanks', [board, start, count]),
    },
    analytics: {
      event: (name, properties) => call('analytics', 'logEvent', [name, properties]),
    },
    achievements: {
      unlock: (id) => call('achievements', 'unlock', [id]),
    },
    iap: {
      purchase: (productId) => call('iap', 'purchase', [productId]),
    },
    // 军需/内购全链路。assets 为资产钱包/消费/活动，iap 为商品、订单与购买/兑换/恢复。
    commerce: {
      assets: {
        start: () => commerceCall('assets', 'start', []),
        catalog: () => commerceCall('assets', 'catalog', []),
        wallet: () => commerceCall('assets', 'wallet', []),
        consume: (code, requestId, version) => commerceCall('assets', 'consume', [code, requestId, version]),
        claimActivity: (code, requestId) => commerceCall('assets', 'claimActivity', [code, requestId]),
        operation: (requestId) => commerceCall('assets', 'operation', [requestId]),
        disconnect: () => commerceCall('assets', 'disconnect', []),
      },
      iap: {
        start: () => commerceCall('iap', 'start', []),
        catalog: () => commerceCall('iap', 'catalog', []),
        wallet: () => commerceCall('iap', 'wallet', []),
        orders: () => commerceCall('iap', 'orders', []),
        order: (id) => commerceCall('iap', 'order', [id]),
        purchase: (code) => commerceCall('iap', 'purchase', [code]),
        recover: (id) => commerceCall('iap', 'recover', [id]),
        exchange: (code, requestId) => commerceCall('iap', 'exchange', [code, requestId]),
        disconnect: () => commerceCall('iap', 'disconnect', []),
        user: () => commerceCall('iap', 'user', []),
      },
    },
  };
}
