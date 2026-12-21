import gameConfig from '../config/game.js';
const externals = window.__PM_SDK_EXTERNALS__ || (window.__PM_SDK_EXTERNALS__ = {});
externals['external:game-config'] = gameConfig;
// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("e42c7cf3197136f746dd7abaca82e044dc336f014454f5e1ee6a18dac619ebd7");
export const IapDeliveryError = runtime["IapDeliveryError"];
export const IapDeliveryService = runtime["IapDeliveryService"];
export const createIapDeliveryService = runtime["createIapDeliveryService"];
export const getIapDeliveryService = runtime["getIapDeliveryService"];
