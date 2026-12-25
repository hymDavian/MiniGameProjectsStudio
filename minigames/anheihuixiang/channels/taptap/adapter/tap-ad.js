/**
 * TapTap H5 激励视频桥（对齐业务 RewardAdRuntime 契约）。
 */
import { TAPTAP_AD_PLACEMENTS } from './tap-ad-config.js';

export const AD_STATUS = {
  FAILED: -1,
  SHOWN: 0,
  CLOSED: 1,
  SKIPPED: 2,
  CLICKED: 3,
  REWARDED: 4,
};

function getTapHost() {
  if (typeof globalThis === 'undefined') return null;
  const tap = globalThis.tap;
  return tap && typeof tap.createRewardedVideoAd === 'function' ? tap : null;
}

function currentOrientation() {
  let width = globalThis.innerWidth || 0;
  let height = globalThis.innerHeight || 0;
  if (!(width > 0 && height > 0)) {
    const tap = getTapHost();
    const info = (tap && typeof tap.getSystemInfoSync === 'function' && tap.getSystemInfoSync()) || {};
    width = info.windowWidth > 0 ? info.windowWidth : info.screenWidth || 0;
    height = info.windowHeight > 0 ? info.windowHeight : info.screenHeight || 0;
  }
  if (!(width > 0 && height > 0)) return 'portrait';
  return width > height ? 'landscape' : 'portrait';
}

function placementId() {
  return TAPTAP_AD_PLACEMENTS[currentOrientation()] || '';
}

export function isAdSupported() {
  // H5 无需 adUnitId：只要运行时注入了 tap 广告桥即视为可用，
  // 广告位由开发者中心后台自动绑定；加载/展示失败由 onError/load 降级。
  return !!getTapHost();
}

/** 对齐业务契约：桥对象已注入即视为 SDK 就绪。 */
export function isSdkLoaded() {
  return !!getTapHost();
}

function defer() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

let active = null;

function createInstance(tapHost, adUnitId) {
  // H5 / TapTap 制造：后台开通后广告位自动绑定，adUnitId 可省略；
  // 仅 Unity / Cocos / Laya / Egret 包需要传入推广位 ID。
  const params = { orientation: currentOrientation() };
  if (adUnitId) params.adUnitId = adUnitId;

  return tapHost.createRewardedVideoAd(params);
}

async function showRewardVideoAd(options = {}) {
  const tapHost = getTapHost();
  const adUnitId = placementId();

  if (!tapHost) {
    return { success: false, status: null, reason: 'sdk_missing', mocked: false };
  }
  if (active) {
    return { success: false, status: null, reason: 'busy', mocked: false };
  }

  // 每轮独立持有实例和结果，旧回调不能结算下一轮。
  const request = defer();
  let ad;
  let settled = false;
  const settle = (result) => {
    if (settled) return;
    settled = true;
    request.resolve(result);
  };
  const onError = (raw) => settle({
    success: false, status: AD_STATUS.FAILED, reason: 'failed', mocked: false, raw,
  });
  const onClose = (raw) => {
    const success = raw?.isEnded === true;
    settle({
      success, status: success ? AD_STATUS.REWARDED : AD_STATUS.CLOSED,
      reason: success ? 'rewarded' : 'closed', mocked: false, raw,
    });
  };

  async function play() {
    try { await ad.load(); } catch { /* 首次预加载失败仍尝试展示 */ }
    if (settled) return;
    try {
      await ad.show();
    } catch {
      if (settled) return;
      await ad.load();
      if (!settled) await ad.show();
    }
  }

  active = settle;
  const timer = setTimeout(() => {
    settle({ success: false, status: null, reason: 'timeout', mocked: false });
  }, options.timeoutMs || 120000);
  try {
    ad = createInstance(tapHost, adUnitId);
    ad.onError(onError);
    ad.onClose(onClose);
    // 完播可能先于 show 返回；只等待本轮回调或超时。
    if (!settled) play().catch(onError);
  } catch (error) {
    settle({ success: false, status: null, reason: 'exception', mocked: false, error });
  }
  const result = await request.promise;
  clearTimeout(timer);
  try { ad?.offClose?.(onClose); } catch { /* ignore */ }
  try { ad?.offError?.(onError); } catch { /* ignore */ }
  try { ad?.destroy?.(); } catch { /* ignore */ }
  active = null;
  return result;
}

export const rewardAd = {
  showRewardVideoAd,
  isAdSupported,
  isSdkLoaded,
  isMockMode: () => false,
  destroy() {
    active?.({ success: false, status: AD_STATUS.CLOSED, reason: 'closed', mocked: false });
  },
};