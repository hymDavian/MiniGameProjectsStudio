// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("86ed043abff3724fab04bd817c32fa884e19c0276305129c45c9212a74f00573");
export const GENDER = runtime["GENDER"];
export const getBuildProfile = runtime["getBuildProfile"];
export const isLikelyLeyuanApp = runtime["isLikelyLeyuanApp"];
export const isPreviewBuild = runtime["isPreviewBuild"];
export const leyuanProfile = runtime["leyuanProfile"];
export const shouldAutoMockOnFailure = runtime["shouldAutoMockOnFailure"];
