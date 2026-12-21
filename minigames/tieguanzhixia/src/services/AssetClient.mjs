// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("b6da84a79cd675a9c53f1f97fdbd7b42b43ac8d8802d30436bde7d25e626b7f7");
export const AssetError = runtime["AssetError"];
export const createAssetService = runtime["createAssetService"];
