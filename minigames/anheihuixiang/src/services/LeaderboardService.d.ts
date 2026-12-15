/** Platform entrypoint: environment, authentication and player identity are managed. */
import { createLeaderboardManager } from './ManagedLeaderboard.mjs';
type ManagedOptions = Parameters<typeof createLeaderboardManager>[0];
export type LeaderboardOptions = Omit<ManagedOptions, 'getIdentity'> & {
    /** Optional integration with an existing custom identity service. */
    getIdentity?: ManagedOptions['getIdentity'];
};
export type { Score, Leaderboard, LeaderboardManager } from './ManagedLeaderboard.mjs';
export declare function getLeaderboardManager(options?: LeaderboardOptions): import("./ManagedLeaderboard.mjs").LeaderboardManager;
