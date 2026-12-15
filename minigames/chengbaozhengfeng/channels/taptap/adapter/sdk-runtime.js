/**
 * TapTap 渠道的 233 运行时桥。
 * 形状与 233 pm-iaa / pm-iap / pm-assets 一致，能力不足时返回 capability_unavailable。
 */
import { createLeyuanRuntimeShim } from '../../../../../shared/distribution/adapter-common/leyuan-runtime-shim.js';
import { RUNTIME_KEYS } from './runtime-keys.js';
import { rewardAd } from './tap-ad.js';

const requireRuntime = createLeyuanRuntimeShim({
  keys: RUNTIME_KEYS,
  platform: 'taptap',
  ad: rewardAd,
});

export function installSdkRuntime() {
  if (typeof window === 'undefined') return;
  if (typeof window.__PM_SDK_REQUIRE__ === 'function') return;
  window.__PM_SDK_REQUIRE__ = requireRuntime;
}
