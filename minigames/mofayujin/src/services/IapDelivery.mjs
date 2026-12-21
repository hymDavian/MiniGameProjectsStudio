// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("0a1263da8af6af674dcf0d47a35a69ea1c289d15e71fd8161f3bc4091acedb40");
export const IapDeliveryError = runtime["IapDeliveryError"];
export const createIapDeliveryService = runtime["createIapDeliveryService"];
