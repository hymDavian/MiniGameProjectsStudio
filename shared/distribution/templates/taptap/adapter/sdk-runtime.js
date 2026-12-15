import { rewardAd, AD_STATUS, isAdSupported } from './tap-ad.js';
import { IAA_RUNTIME_KEY, IAP_RUNTIME_KEY } from './runtime-keys.js';

function requireRuntime(key) {
  if (key === IAA_RUNTIME_KEY) {
    return {
      rewardAd: isAdSupported() ? rewardAd : null,
      AD_STATUS,
    };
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