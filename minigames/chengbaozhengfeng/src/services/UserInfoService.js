// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("b435a09af2c890174fef5844be0a8948c60d2e87929106da33b283712abd1733");
export const GENDER = runtime["GENDER"];
export const getBuildProfile = runtime["getBuildProfile"];
export const isLikelyLeyuanApp = runtime["isLikelyLeyuanApp"];
export const isPreviewBuild = runtime["isPreviewBuild"];
export const leyuanProfile = runtime["leyuanProfile"];
export const shouldAutoMockOnFailure = runtime["shouldAutoMockOnFailure"];
