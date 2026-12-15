// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("67e399f4c9062d281b4dd9143ee764470e8682934080105701c451db519a56e6");
export const AssetError = runtime["AssetError"];
export const createAssetService = runtime["createAssetService"];
