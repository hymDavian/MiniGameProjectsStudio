// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("5522067cf4c8dea35caa1864e39917e2bbff184a6a24308dc0f999847d56aca8");
export const bootstrapIaaDebug = runtime["bootstrapIaaDebug"];
export const mountIaaDebugPanel = runtime["mountIaaDebugPanel"];
