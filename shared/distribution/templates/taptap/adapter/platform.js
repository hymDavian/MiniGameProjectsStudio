/**
 * TapTap 运行时适配：平台标记、SDK 桥、按 data-ui-id 隐藏无支付能力的入口。
 * 定制：把 HUB_EXCHANGE_UI_ID 改成你游戏里「平台内购/兑换」磁贴的 data-ui-id。
 */
import { installSdkRuntime } from './sdk-runtime.js';

const HUB_EXCHANGE_UI_ID = 'hub.exchange';

window.__PM_PLATFORM__ = 'taptap';
installSdkRuntime();

export function hasIapExchange() {
  return false;
}

function injectHideExchangeStyle() {
  if (document.getElementById('taptap-platform-adapt-style')) return;
  const style = document.createElement('style');
  style.id = 'taptap-platform-adapt-style';
  style.textContent = `[data-ui-id="${HUB_EXCHANGE_UI_ID}"]{display:none !important;}`;
  document.head.appendChild(style);
}

injectHideExchangeStyle();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectHideExchangeStyle);
}