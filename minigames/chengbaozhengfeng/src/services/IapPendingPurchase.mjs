// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("2442e85666addf64e1c9d1927c368129be698530a7cbd18dda994bf6e5532969");
export const showPendingPurchase = runtime["showPendingPurchase"];
