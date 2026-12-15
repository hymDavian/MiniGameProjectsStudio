// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("117a410b7386ba65dc835e8a37ce94ff73380189494ae787360436199c413333");
export const AssetError = runtime["AssetError"];
export const AssetService = runtime["AssetService"];
export const createAssetService = runtime["createAssetService"];
export const getAssetService = runtime["getAssetService"];
