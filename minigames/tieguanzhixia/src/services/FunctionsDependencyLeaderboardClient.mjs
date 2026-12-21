// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("c05f550480fe0698ba3200f3df5459a3c6b72caa6cd1301986b6ac6561c0c370");
export const LeaderboardError = runtime["LeaderboardError"];
export const applyPlayerRestriction = runtime["applyPlayerRestriction"];
export const showPlayerRestriction = runtime["showPlayerRestriction"];
export const signLeaderboardRequest = runtime["signLeaderboardRequest"];
