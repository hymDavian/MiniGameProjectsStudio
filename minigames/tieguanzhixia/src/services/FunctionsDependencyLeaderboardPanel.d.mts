import type { LeaderboardManager, OpenOptions } from './FunctionsDependencyManagedLeaderboard.mjs';
export function openLeaderboardPanel(manager: LeaderboardManager, options: OpenOptions & {environment:string}): Promise<{close():void}>;
