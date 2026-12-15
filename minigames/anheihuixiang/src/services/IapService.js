import gameConfig from '../config/game.js';
const externals = window.__PM_SDK_EXTERNALS__ || (window.__PM_SDK_EXTERNALS__ = {});
externals['external:game-config'] = gameConfig;
// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("d1c0da591e8de9f0bd38223497c417219df47763d46246533c389a52ac1f3b17");
export const PAY_RESULT = runtime["PAY_RESULT"];
export const getBuildProfile = runtime["getBuildProfile"];
export const iap = runtime["iap"];
export const iapHasServer = runtime["iapHasServer"];
export const isLikelyLeyuanApp = runtime["isLikelyLeyuanApp"];
export const isPreviewBuild = runtime["isPreviewBuild"];
export const isPreviewOrDebugMode = runtime["isPreviewOrDebugMode"];
export const shouldAutoMockOnFailure = runtime["shouldAutoMockOnFailure"];
export const shouldShowIapDebugPanel = runtime["shouldShowIapDebugPanel"];
