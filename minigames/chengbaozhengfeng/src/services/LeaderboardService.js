// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("5756f4a9831bc2a4e7d70b20b6745253d1564b403a78fbedf24746b1cb5b3812");
export const getLeaderboardManager = runtime["getLeaderboardManager"];
