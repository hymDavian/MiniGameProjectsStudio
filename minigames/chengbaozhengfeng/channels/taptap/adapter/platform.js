/**
 * TapTap 运行时适配：平台标记、SDK 桥、按 data-ui-id 隐藏无支付能力的内购入口。
 * TapTap H5 没有内购，隐藏补给商店里的购买按钮（data-ui-id 前缀 cg.shop.buy.）。
 * 激励视频入口（cg.shop.ad / cg.result.ad）保留，由广告桥按渠道能力返回结果。
 */
import { installSdkRuntime } from './sdk-runtime.js';

const IAP_BUY_ID_PREFIX = 'cg.shop.buy.';

window.__PM_PLATFORM__ = 'taptap';
installSdkRuntime();

export function hasIapExchange() {
  return false;
}

function injectHideExchangeStyle() {
  if (document.getElementById('taptap-platform-adapt-style')) return;
  const style = document.createElement('style');
  style.id = 'taptap-platform-adapt-style';
  style.textContent = `[data-ui-id^="${IAP_BUY_ID_PREFIX}"]{display:none !important;}`;
  document.head.appendChild(style);
}

injectHideExchangeStyle();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectHideExchangeStyle);
}
