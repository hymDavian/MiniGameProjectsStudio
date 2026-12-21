// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("62799154cad4ababffe4462d3db0fe36091104c492ce8bfd2487a2e778e97199");
export const AssetError = runtime["AssetError"];
export const createAssetService = runtime["createAssetService"];
