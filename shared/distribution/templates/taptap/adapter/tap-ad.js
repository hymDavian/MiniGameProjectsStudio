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
  return !!(getTapHost() && placementId());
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
  const ad = tapHost.createRewardedVideoAd({
    adUnitId,
    orientation: currentOrientation(),
  });

  ad.onError((err) => {
    settle({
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
        success: true,
        status: AD_STATUS.REWARDED,
        reason: 'rewarded',
        mocked: false,
        raw: res,
      });
    } else {
      settle({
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

  if (!tapHost || !adUnitId) {
    return { success: false, status: null, reason: 'sdk_missing', mocked: false };
  }

  const timeoutMs = options.timeoutMs || 120000;

  try {
    if (!instance) {
      instance = createInstance(tapHost, adUnitId);
    }

    pending = defer();
    const timer = setTimeout(() => {
      settle({ success: false, status: null, reason: 'timeout', mocked: false });
    }, timeoutMs);

    await instance.load().catch(() => undefined);
    await instance.show().catch(async () => {
      try {
        await instance.load();
        await instance.show();
      } catch (retryError) {
        settle({
          success: false,
          status: AD_STATUS.FAILED,
          reason: 'failed',
          mocked: false,
          raw: retryError,
        });
      }
    });

    const result = await pending.promise;
    clearTimeout(timer);
    return result;
  } catch (error) {
    return { success: false, status: null, reason: 'exception', mocked: false, error };
  }
}

export const rewardAd = {
  showRewardVideoAd,
  isAdSupported,
  isMockMode: () => false,
  destroy() {
    if (instance && typeof instance.destroy === 'function') {
      try { instance.destroy(); } catch (error) { /* ignore */ }
    }
    instance = null;
    pending = null;
  },
};