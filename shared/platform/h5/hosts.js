/** 本地内存宿主。新 H5 子游戏在接上 233 SDK 之前用它把业务跑通。 */
export function createMemoryHost(options = {}) {
  const values = new Map();
  const scores = new Map();
  const events = [];
  const capabilities = {
    'ads.rewarded': true,
    'storage.local': true,
    'cloud.save': true,
    'leaderboard': true,
    'analytics': true,
    'achievements': true,
    iap: false,
    ...(options.capabilities || {}),
  };
  if (options.iap != null) capabilities.iap = options.iap === true;

  return {
    id: options.id || (capabilities.iap ? '233' : 'mock'),
    capabilities,
    events,
    async ready() {
      return { id: this.id };
    },
    async showRewarded() {
      return { ok: true, success: true, msg: 'mock' };
    },
    async storageGet(key) {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(key);
        if (raw == null) return null;
        try {
          return JSON.parse(raw);
        } catch {
          return raw;
        }
      }
      return values.has(key) ? values.get(key) : null;
    },
    async storageSet(key, value) {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(value));
        return { ok: true };
      }
      values.set(key, value);
      return { ok: true };
    },
    async cloudGet(key) {
      const value = values.has(`cloud:${key}`) ? values.get(`cloud:${key}`) : null;
      return { ok: true, value };
    },
    async cloudSet(key, value) {
      values.set(`cloud:${key}`, value);
      return { ok: true };
    },
    async submitScore(board, score) {
      scores.set(board, score);
      return { ok: true, score };
    },
    async listRanks(board) {
      const score = scores.has(board) ? scores.get(board) : null;
      return { ok: true, entries: score == null ? [] : [{ rank: 1, score }] };
    },
    async logEvent(name, properties) {
      events.push({ name, properties: properties || {} });
      return { ok: true };
    },
    async unlock() {
      return { ok: true };
    },
    async purchase(productId) {
      if (!capabilities.iap) return { ok: false, reason: 'capability_unavailable' };
      return { ok: true, productId };
    },
  };
}

/**
 * 233 乐园宿主。bindings 由子游戏把自己已安装的 SDK 函数传进来。
 * 公共层不读取、不复制项目里的 SDK 哈希模块。
 */
export function createLeyuanHost(bindings = {}) {
  const id = bindings.id || '233';
  const commerce = bindings.commerce && typeof bindings.commerce === 'object' ? bindings.commerce : null;
  const capabilities = {
    'ads.rewarded': typeof bindings.showRewarded === 'function',
    'storage.local': true,
    'cloud.save': typeof bindings.cloudGet === 'function' && typeof bindings.cloudSet === 'function',
    leaderboard: typeof bindings.submitScore === 'function',
    analytics: typeof bindings.logEvent === 'function',
    achievements: typeof bindings.unlock === 'function',
    iap: typeof bindings.purchase === 'function',
    commerce: !!commerce,
  };
  const memory = createMemoryHost({ id, capabilities: { ...capabilities, iap: capabilities.iap } });
  return {
    id,
    capabilities,
    async ready() {
      if (typeof bindings.ready === 'function') await bindings.ready();
      return { id };
    },
    showRewarded: bindings.showRewarded,
    storageGet: memory.storageGet,
    storageSet: memory.storageSet,
    cloudGet: bindings.cloudGet,
    cloudSet: bindings.cloudSet,
    submitScore: bindings.submitScore,
    listRanks: bindings.listRanks,
    logEvent: bindings.logEvent,
    unlock: bindings.unlock,
    purchase: bindings.purchase,
    // 军需/内购全链路：assets（pm-assets）+ iap（pm-iap delivery）两个子域，方法由项目宿主提供。
    commerce: commerce || undefined,
  };
}
