// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("0e5ac580923c32ccb80d28a2716cc503d546ffb92bf17509107e1e4d55699404");
export const LeaderboardError = runtime["LeaderboardError"];
export const createLeaderboardManager = runtime["createLeaderboardManager"];
export const createRuntimeTransport = runtime["createRuntimeTransport"];
