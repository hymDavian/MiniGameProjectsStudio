/**
 * TapTap H5 激励视频桥（对齐业务 RewardAdRuntime 契约）。
 * 只有完整观看（onClose 返回 isEnded=true）才返回 ok/success=true 与 status=4。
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
  // 广告位由开发者后台自动绑定；加载/展示失败由 onError/load 降级。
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

let instance = null;
let pending = null;

function settle(result) {
  if (pending) {
    const p = pending;
    pending = null;
    p.resolve(result);
  }
}

function createInstance(tapHost, adUnitId) {
  // H5 / TapTap 制造：后台开通后广告位自动绑定，adUnitId 可省略；
  // 仅 Unity / Cocos / Laya / Egret 包需要传入推广位 ID。
  const params = { orientation: currentOrientation() };
  if (adUnitId) params.adUnitId = adUnitId;

  const ad = tapHost.createRewardedVideoAd(params);

  ad.onError((err) => {
    settle({
      ok: false,
      success: false,
      status: AD_STATUS.FAILED,
      reason: 'failed',
      mocked: false,
      raw: err,
    });
  });

  ad.onClose((res) => {
    if (res && res.isEnded) {
      settle({
        ok: true,
        success: true,
        status: AD_STATUS.REWARDED,
        reason: 'rewarded',
        mocked: false,
        raw: res,
      });
    } else {
      settle({
        ok: false,
        success: false,
        status: AD_STATUS.CLOSED,
        reason: 'closed',
        mocked: false,
        raw: res,
      });
    }
  });

  return ad;
}

async function showRewardVideoAd(options = {}) {
  const tapHost = getTapHost();
  const adUnitId = placementId();

  if (!tapHost) {
    return { ok: false, success: false, status: null, reason: 'sdk_missing', mocked: false };
  }
  if (pending) {
    return { ok: false, success: false, status: null, reason: 'busy', mocked: false };
  }

  const timeoutMs = options.timeoutMs || 120000;

  try {
    if (!instance) {
      instance = createInstance(tapHost, adUnitId);
    }

    pending = defer();
    // 某些宿主可能在 show() 内同步触发 onClose，settle() 会先把 pending 清空；
    // 这里先保住本次请求的 Promise，避免随后读取已被清空的 pending.promise。
    const current = pending;
    const timer = setTimeout(() => {
      settle({ ok: false, success: false, status: null, reason: 'timeout', mocked: false });
    }, timeoutMs);

    try {
      if (typeof instance.load === 'function') await instance.load().catch(() => undefined);
      const show = () => instance.show();
      await show().catch(async () => {
        try {
          if (typeof instance.load === 'function') await instance.load();
          await show();
        } catch (retryError) {
          settle({
            ok: false,
            success: false,
            status: AD_STATUS.FAILED,
            reason: 'failed',
            mocked: false,
            raw: retryError,
          });
        }
      });

      return await current.promise;
    } finally {
      // 异常与提前 settle 都要清掉超时定时器，否则会残留最长 120 秒的空转定时器。
      clearTimeout(timer);
    }
  } catch (error) {
    return { ok: false, success: false, status: null, reason: 'exception', mocked: false, error };
  }
}

export const rewardAd = {
  showRewardVideoAd,
  isAdSupported,
  isSdkLoaded,
  isMockMode: () => false,
  destroy() {
    if (instance && typeof instance.destroy === 'function') {
      try { instance.destroy(); } catch (error) { /* ignore */ }
    }
    instance = null;
    pending = null;
  },
};