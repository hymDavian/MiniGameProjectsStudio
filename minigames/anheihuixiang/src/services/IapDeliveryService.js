import gameConfig from '../config/game.js';
const externals = window.__PM_SDK_EXTERNALS__ || (window.__PM_SDK_EXTERNALS__ = {});
externals['external:game-config'] = gameConfig;
// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("739aa669fdfcda0ccc826d49cedfc5c153c15dd8404c87e00972729f61cbb614");
export const IapDeliveryError = runtime["IapDeliveryError"];
export const IapDeliveryService = runtime["IapDeliveryService"];
export const createIapDeliveryService = runtime["createIapDeliveryService"];
export const getIapDeliveryService = runtime["getIapDeliveryService"];
