// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("718c5f0f7a12b191bf23f2070bb1f9174f0a3368fd83bbf30a8f5ea96bfdc94c");
export const AD_STATUS = runtime["AD_STATUS"];
export const AD_TYPE = runtime["AD_TYPE"];
export const getBuildProfile = runtime["getBuildProfile"];
export const isLikelyLeyuanApp = runtime["isLikelyLeyuanApp"];
export const isPreviewBuild = runtime["isPreviewBuild"];
export const rewardAd = runtime["rewardAd"];
export const shouldAutoMockOnFailure = runtime["shouldAutoMockOnFailure"];
export const shouldShowIaaDebugPanel = runtime["shouldShowIaaDebugPanel"];
