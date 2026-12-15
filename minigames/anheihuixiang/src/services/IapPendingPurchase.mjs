// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("a442a829996f80fad437833de9b0152195f57716daa1cf7038f72cb7593aa468");
export const showPendingPurchase = runtime["showPendingPurchase"];
