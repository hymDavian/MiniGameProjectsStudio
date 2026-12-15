// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("fea99991608aa57562eed4b0d72d965417593861612e59bcda4a5a1f2d3d5adb");
export const IapDeliveryError = runtime["IapDeliveryError"];
export const createIapDeliveryService = runtime["createIapDeliveryService"];
