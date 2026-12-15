/**
 * 虎扑 Shaper 渠道的 233 运行时桥。
 *
 * 激励视频走虎扑 ColorboxAI 的 vatask；内购、233 资产服务器、233 排行榜
 * 在虎扑不存在，统一由 leyuan-runtime-shim 返回 capability_unavailable。
 */
import { createLeyuanRuntimeShim } from '../../../../../../shared/distribution/adapter-common/leyuan-runtime-shim.js';
import { RUNTIME_KEYS } from './runtime-keys.js';

const AD_STATUS = Object.freeze({
  LOADING: 1,
  LOADED: 2,
  CLOSED: 3,
  REWARDED: 4,
  FAILED: 5,
});

function vatask() {
  const colorbox = typeof window !== 'undefined' ? window.ColorboxAI : null;
  return (colorbox && colorbox.vatask) || null;
}

function isAdSupported() {
  const host = vatask();
  return !!(host && typeof host.completeRewardVideo === 'function');
}

async function showRewardVideoAd() {
  const host = vatask();
  if (!host || typeof host.completeRewardVideo !== 'function') {
    return { success: false, reason: 'unsupported', status: null, mocked: false };
  }
  let res = null;
  try {
    res = await Promise.race([
      host.completeRewardVideo(),
      new Promise((resolve) => {
        setTimeout(() => resolve({ code: -1, data: { reason: 'TIMEOUT' } }), 120000);
      }),
    ]);
  } catch (error) {
    return { success: false, reason: 'exception', status: null, mocked: false };
  }
  if (res && res.data && res.data.reason === 'TIMEOUT') {
    return { success: false, reason: 'timeout', status: null, mocked: false };
  }
  if (res && res.code === 200 && res.data && res.data.rewarded === true) {
    if (typeof host.getActivityTaskState === 'function') {
      try { await host.getActivityTaskState(); } catch (error) { /* ignore */ }
    }
    return { success: true, status: AD_STATUS.REWARDED, mocked: false };
  }
  const reason = res && res.data && res.data.reason ? res.data.reason : '';
  if (reason === 'NOT_REWARDED') {
    return { success: false, reason: 'closed', status: AD_STATUS.CLOSED, mocked: false };
  }
  if (reason === 'APP_REQUIRED') {
    return { success: false, reason: 'unsupported', status: null, message: '请在虎扑 App 内打开', mocked: false };
  }
  if (reason === 'LOGIN_REQUIRED') {
    return { success: false, reason: 'unsupported', status: null, message: '请先登录虎扑账号', mocked: false };
  }
  if (reason === 'UNAVAILABLE') {
    return { success: false, reason: 'unsupported', status: null, message: '当前广告任务不可用', mocked: false };
  }
  return { success: false, reason: reason || 'failed', status: AD_STATUS.FAILED, mocked: false };
}

const requireRuntime = createLeyuanRuntimeShim({
  keys: RUNTIME_KEYS,
  platform: 'hupu',
  ad: {
    isAdSupported,
    isMockMode: () => false,
    showRewardVideoAd,
    destroy() {},
  },
});

export function installSdkRuntime() {
  if (typeof window === 'undefined') return;
  if (typeof window.__PM_SDK_REQUIRE__ === 'function') return;
  window.__PM_SDK_REQUIRE__ = requireRuntime;
}
