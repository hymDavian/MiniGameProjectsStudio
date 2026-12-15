// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("0c2dc3d4b99ac53dd228b884dff969b2a4d3e8ab08156c83f912e1566938dcbb");
export const getLeaderboardManager = runtime["getLeaderboardManager"];
