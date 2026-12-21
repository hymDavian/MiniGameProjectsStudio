// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("49a49f57772b2b5d38fe5bdd3f97fcfccb743adc84cb1f97e0d37a9dc3e8684a");
export const BRIDGE_EMPTY_PARAM = runtime["BRIDGE_EMPTY_PARAM"];
export const execBridgeAsync = runtime["execBridgeAsync"];
export const isLeyuanBridgeAvailable = runtime["isLeyuanBridgeAvailable"];
