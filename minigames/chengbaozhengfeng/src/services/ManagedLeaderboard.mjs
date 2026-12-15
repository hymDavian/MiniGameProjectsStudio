// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("4b1a4e19800d1791960ae0bc150019b1e122eb80ba5a2f8a741725380b0f5d11");
export const LeaderboardError = runtime["LeaderboardError"];
export const createLeaderboardManager = runtime["createLeaderboardManager"];
export const createRuntimeTransport = runtime["createRuntimeTransport"];
