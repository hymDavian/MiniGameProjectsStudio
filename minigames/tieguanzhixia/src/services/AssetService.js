// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("4730ab70f8bcacbc8c823ad0f3638e3dcb946928ffb7c1eae7593718be5809eb");
export const AssetError = runtime["AssetError"];
export const AssetService = runtime["AssetService"];
export const createAssetService = runtime["createAssetService"];
export const getAssetService = runtime["getAssetService"];
