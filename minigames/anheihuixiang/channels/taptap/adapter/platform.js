/**
 * TapTap 运行时适配：平台标记、SDK 桥。
 * TapTap H5 没有内购（派对币充值），余烬币通过本地激励广告获取、本地钱包兑换；
 * 充值档位与「余烬服务」页签由业务 UI 按渠道隐藏，这里不再整体隐藏余烬商店。
 */
import { installSdkRuntime } from './sdk-runtime.js';
import { installTapCloudBridge } from './cloud-save.js';

window.__PM_PLATFORM__ = 'taptap';
installSdkRuntime();
installTapCloudBridge();

export function hasIapExchange() {
  return false;
}
