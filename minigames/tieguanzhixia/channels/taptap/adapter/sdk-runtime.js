/**
 * TapTap 渠道的 233 运行时桥。
 * 形状与 233 pm-iaa / pm-iap / pm-assets 一致：
 *   - iaa：TapTap 激励视频广告；
 *   - asset / iapDelivery / iap：本地军需（宝石包由看广告领取）；
 *   - 其它未登记键返回空对象，避免业务模块顶层解构崩溃。
 */
import { rewardAd, AD_STATUS } from './tap-ad.js';
import { RUNTIME_KEYS } from './runtime-keys.js';
import { createAssetRuntime, createIapDeliveryRuntime, createIapRuntime } from './tap-commerce.js';

const adRuntime = {
  AD_STATUS,
  AD_TYPE: Object.freeze({}),
  rewardAd,
  getBuildProfile: () => 'release',
  isLikelyLeyuanApp: () => false,
  isPreviewBuild: () => false,
  shouldAutoMockOnFailure: () => false,
  shouldShowIaaDebugPanel: () => false,
};

const keyToRuntime = new Map();
function register(keys, runtime) {
  if (!keys) return;
  (Array.isArray(keys) ? keys : [keys]).forEach((key) => {
    if (typeof key === 'string') keyToRuntime.set(key, runtime);
  });
}

register(RUNTIME_KEYS.iaa, adRuntime);
register(RUNTIME_KEYS.iap, createIapRuntime());
register(RUNTIME_KEYS.asset, createAssetRuntime());
register(RUNTIME_KEYS.iapDelivery, createIapDeliveryRuntime());
const emptyRuntime = Object.freeze({});
register(RUNTIME_KEYS.functions, emptyRuntime);
register(RUNTIME_KEYS.debugPanels, emptyRuntime);

function requireRuntime(key) {
  return keyToRuntime.get(key) || emptyRuntime;
}

export function installSdkRuntime() {
  if (typeof window === 'undefined') return;
  if (typeof window.__PM_SDK_REQUIRE__ === 'function') return;
  window.__PM_SDK_REQUIRE__ = requireRuntime;
}