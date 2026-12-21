// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("0c4dd3056651b2005ba711f5765cb3689cd3a32199ad9507073388c7cc5c50cb");
export const LeaderboardError = runtime["LeaderboardError"];
export const createLeaderboardManager = runtime["createLeaderboardManager"];
export const createRuntimeTransport = runtime["createRuntimeTransport"];
