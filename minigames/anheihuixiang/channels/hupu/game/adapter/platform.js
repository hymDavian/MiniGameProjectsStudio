import { installSdkRuntime } from './sdk-runtime.js';
import { ASSET_URL_MAP } from './asset-url-map.js';

const HUB_EXCHANGE_UI_ID = 'camp.tab.ember';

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
  style.textContent = `[data-ui-id="${HUB_EXCHANGE_UI_ID}"]{display:none !important;}`;
  document.head.appendChild(style);
}

injectAdaptStyle();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectAdaptStyle);
}