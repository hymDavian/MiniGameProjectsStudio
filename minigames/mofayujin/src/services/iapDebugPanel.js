import gameConfig from '../config/game.js';
const externals = window.__PM_SDK_EXTERNALS__ || (window.__PM_SDK_EXTERNALS__ = {});
externals['external:game-config'] = gameConfig;
// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("9de229372c13758686082b1776764a84311a4850c64f77497a2d561fb1c6bc84");
export const bootstrapIapDebug = runtime["bootstrapIapDebug"];
export const mountIapDebugPanel = runtime["mountIapDebugPanel"];
