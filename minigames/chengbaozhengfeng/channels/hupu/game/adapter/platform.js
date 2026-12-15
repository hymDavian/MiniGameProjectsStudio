/**
 * 虎扑 Shaper 运行时适配：平台标记、SDK 桥、按 data-ui-id 隐藏无支付能力的内购入口。
 * 虎扑没有内购，隐藏补给商店里的购买按钮（data-ui-id 前缀 cg.shop.buy.）。
 * 激励视频入口由 vatask 广告桥按渠道能力返回结果。
 */
import { installSdkRuntime } from './sdk-runtime.js';
import { ASSET_URL_MAP } from './asset-url-map.js';

const IAP_BUY_ID_PREFIX = 'cg.shop.buy.';

window.__PM_PLATFORM__ = 'hupu';
window.__PM_ASSET_URL_MAP__ = ASSET_URL_MAP;
installSdkRuntime();

export function hasIapExchange() {
  return false;
}

function injectAdaptStyle() {
  if (document.getElementById('hupu-platform-adapt-style')) return;
  const style = document.createElement('style');
  style.id = 'hupu-platform-adapt-style';
  style.textContent = `[data-ui-id^="${IAP_BUY_ID_PREFIX}"]{display:none !important;}`;
  document.head.appendChild(style);
}

injectAdaptStyle();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectAdaptStyle);
}
