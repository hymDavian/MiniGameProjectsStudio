// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("9910a8567d2b4310d1b0572903d316271f2ab21bfd6292f244f53b5dd3940c0d");
export const BRIDGE_EMPTY_PARAM = runtime["BRIDGE_EMPTY_PARAM"];
export const execBridgeAsync = runtime["execBridgeAsync"];
export const isLeyuanBridgeAvailable = runtime["isLeyuanBridgeAvailable"];
