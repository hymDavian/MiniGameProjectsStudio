import { IAA_RUNTIME_KEY, IAP_RUNTIME_KEY } from './runtime-keys.js';

const AD_STATUS = {
  LOADING: 1,
  LOADED: 2,
  CLOSED: 3,
  REWARDED: 4,
  FAILED: 5,
};

function hupuRewardAd() {
  return {
    showRewardVideoAd: async function () {
      const colorbox = typeof window !== 'undefined' ? window.ColorboxAI : null;
      const vatask = colorbox && colorbox.vatask;
      if (!vatask || typeof vatask.completeRewardVideo !== 'function') {
        return { success: false, reason: 'unsupported', status: null };
      }
      let res = null;
      try {
        res = await Promise.race([
          vatask.completeRewardVideo(),
          new Promise((resolve) => {
            setTimeout(() => resolve({ code: -1, data: { reason: 'TIMEOUT' } }), 120000);
          }),
        ]);
      } catch (error) {
        return { success: false, reason: 'exception', status: null };
      }
      if (res && res.data && res.data.reason === 'TIMEOUT') {
        return { success: false, reason: 'timeout', status: null };
      }
      if (res && res.code === 200 && res.data && res.data.rewarded === true) {
        if (typeof vatask.getActivityTaskState === 'function') {
          try { await vatask.getActivityTaskState(); } catch (error) { /* ignore */ }
        }
        return { success: true, status: AD_STATUS.REWARDED, mocked: false };
      }
      const reason = res && res.data && res.data.reason ? res.data.reason : '';
      if (reason === 'NOT_REWARDED') {
        return { success: false, reason: 'closed', status: AD_STATUS.CLOSED };
      }
      if (reason === 'APP_REQUIRED') {
        return { success: false, reason: 'unsupported', status: null, message: '请在虎扑 App 内打开' };
      }
      if (reason === 'LOGIN_REQUIRED') {
        return { success: false, reason: 'unsupported', status: null, message: '请先登录虎扑账号' };
      }
      if (reason === 'UNAVAILABLE') {
        return { success: false, reason: 'unsupported', status: null, message: '当前广告任务不可用' };
      }
      return { success: false, reason: reason || 'failed', status: AD_STATUS.FAILED };
    },
  };
}

function requireRuntime(key) {
  if (key === IAA_RUNTIME_KEY) {
    return { rewardAd: hupuRewardAd(), AD_STATUS };
  }
  if (key === IAP_RUNTIME_KEY) {
    return { iap: null, PAY_RESULT: null };
  }
  return null;
}

export function installSdkRuntime() {
  if (typeof window === 'undefined') return;
  if (typeof window.__PM_SDK_REQUIRE__ === 'function') return;
  window.__PM_SDK_REQUIRE__ = requireRuntime;
}