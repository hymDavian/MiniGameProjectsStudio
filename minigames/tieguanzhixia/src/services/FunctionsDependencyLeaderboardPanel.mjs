// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("493cae992df1607414719c80f7e4518103e4914a67306bb686bdfca2df0431a4");
export const openLeaderboardPanel = runtime["openLeaderboardPanel"];
