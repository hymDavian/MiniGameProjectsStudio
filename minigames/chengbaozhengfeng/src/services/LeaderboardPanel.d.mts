import type { LeaderboardManager, OpenOptions } from './ManagedLeaderboard.mjs';
export function openLeaderboardPanel(manager: LeaderboardManager, options: OpenOptions & {environment:string}): Promise<{close():void}>;
