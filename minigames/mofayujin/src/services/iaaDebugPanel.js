// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("2b3f871c06c6f96617bba9ace236bfcf03c23d86e9c610ec6e95839b64f8eabd");
export const bootstrapIaaDebug = runtime["bootstrapIaaDebug"];
export const mountIaaDebugPanel = runtime["mountIaaDebugPanel"];
