/**
 * TapTap 运行时适配：平台标记、SDK 桥、TapTap 云存档桥。
 *
 * - 广告：TapTap 激励视频（tap.createRewardedVideoAd）；
 * - 内购：TapTap 无内购，宝石包转为看激励视频领取（adapter/tap-commerce.js）；
 * - 存档：TapTap 登录 + tap.getCloudSaveManager 云存档（adapter/cloud-save.js）。
 */
import { installSdkRuntime } from './sdk-runtime.js';
import { installTapCloudBridge } from './cloud-save.js';

window.__PM_PLATFORM__ = 'taptap';
installSdkRuntime();
installTapCloudBridge();

export function hasIapExchange() {
  return false;
}