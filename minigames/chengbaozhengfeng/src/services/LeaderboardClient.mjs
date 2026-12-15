// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("95e3d4a890fd7897ed61574016770f3be685cf94e910d119c980a34ad3d36868");
export const LeaderboardError = runtime["LeaderboardError"];
export const applyPlayerRestriction = runtime["applyPlayerRestriction"];
export const showPlayerRestriction = runtime["showPlayerRestriction"];
export const signLeaderboardRequest = runtime["signLeaderboardRequest"];
