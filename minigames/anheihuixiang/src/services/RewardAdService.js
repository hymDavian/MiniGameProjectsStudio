// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("421fa181e444d815bcd137e1a2b0e00c18c43ce2bae8c84507ec380eb90b0d3d");
export const AD_STATUS = runtime["AD_STATUS"];
export const AD_TYPE = runtime["AD_TYPE"];
export const getBuildProfile = runtime["getBuildProfile"];
export const isLikelyLeyuanApp = runtime["isLikelyLeyuanApp"];
export const isPreviewBuild = runtime["isPreviewBuild"];
export const rewardAd = runtime["rewardAd"];
export const shouldAutoMockOnFailure = runtime["shouldAutoMockOnFailure"];
export const shouldShowIaaDebugPanel = runtime["shouldShowIaaDebugPanel"];
