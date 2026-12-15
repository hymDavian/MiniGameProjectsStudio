import gameConfig from '../config/game.js';
const externals = window.__PM_SDK_EXTERNALS__ || (window.__PM_SDK_EXTERNALS__ = {});
externals['external:game-config'] = gameConfig;
// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("067300422c94e6e067b1869cc29f4349876fb32abc99c367f52ae2138daaf5dc");
export const bootstrapIapDebug = runtime["bootstrapIapDebug"];
export const mountIapDebugPanel = runtime["mountIapDebugPanel"];
