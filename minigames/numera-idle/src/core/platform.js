/**
 * 平台服务适配层（seam）：把广告 / 内购 / 埋点收敛到统一接口，业务系统只依赖本模块。
 *
 * 未接入平台 SDK 时为内置空实现（no-op），单机流程不受影响；
 * 接入时在启动早期调用 registerPlatform(services) 注入真实钩子，传 null 可摘除回默认。
 *
 * 钩子约定：
 * - showRewardedAd(opts): Promise<boolean> —— 激励视频是否观看完成（true 才发奖）。
 * - purchase(productId, opts): Promise<{ ok: boolean, reason?: string, receipt?: string }> —— 内购下单结果。
 * - track(event, props): void —— 埋点上报；失败静默丢弃。
 *
 * 所有出口都做兜底：SDK 回调缺失/抛错时返回安全默认值，绝不向业务层抛异常。
 */

const defaults = {
  showRewardedAd: async () => false,
  purchase: async () => ({ ok: false, reason: "unavailable" }),
  track: () => {},
};

let services = { ...defaults };

/** 注册平台服务钩子；传入对象逐项覆盖默认实现，传 null/非对象则回退默认。 */
export function registerPlatform(next) {
  services = { ...defaults, ...(next && typeof next === "object" ? next : {}) };
}

/** 激励视频；未接入或失败时 resolve(false)，业务据此不发奖。 */
export function showRewardedAd(opts) {
  try {
    return Promise.resolve(services.showRewardedAd?.(opts)).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/** 内购下单；未接入时返回 { ok:false, reason:"unavailable" }。 */
export function purchase(productId, opts) {
  try {
    return Promise.resolve(services.purchase?.(productId, opts))
      .catch(() => ({ ok: false, reason: "error" }));
  } catch {
    return Promise.resolve({ ok: false, reason: "error" });
  }
}

/** 埋点上报；未接入时静默丢弃，抛错也不影响游戏。 */
export function track(event, props) {
  try { services.track?.(event, props); } catch { /* 埋点失败不阻塞玩法 */ }
}

/** 判断某类服务是否已注入真实实现（区别于默认空实现）。 */
export function hasPlatformService(kind) {
  const fn = services[kind];
  return typeof fn === "function" && defaults[kind] !== fn;
}
