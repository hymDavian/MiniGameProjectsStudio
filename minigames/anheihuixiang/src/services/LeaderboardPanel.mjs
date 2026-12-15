// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("249a2192ff5998a127c8f29ba333a2e325d2a09dc3dd99516b0329208a2e07b6");
export const openLeaderboardPanel = runtime["openLeaderboardPanel"];
