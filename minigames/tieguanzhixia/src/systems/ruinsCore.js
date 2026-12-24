// 遗迹探索共享内核（Phase 3C，设计 22）：两模式共用在场人数/进度/奖励/一次性探索。
// 战役旧口径为“有人立即探明”（exploreSeconds:0）；随机为 6 秒进度（configured）；奖励与台账相同。
import { RUINS_RULES } from '../config/campaign.js';
import { capturePresence } from './battleRules.js';

/**
 * 推进一步遗迹探索。
 * @param {{ presenceRadius?:number, exploreSeconds?:number, reward?:{gold:number,stone:number}, onExplored?:(info:{soldiers:number})=>void }} options
 * @returns {{soldiers:number, justExplored:boolean}|null}
 */
export function stepRuinsProgress(world, ruins, dt, options = {}) {
    if (!world || !ruins) return null;
    const radius = Number.isFinite(Number(options.presenceRadius)) ? Number(options.presenceRadius) : RUINS_RULES.presenceRadius;
    const reward = options.reward || RUINS_RULES.reward;
    const soldiers = capturePresence(world, ruins.x, ruins.y, radius);
    ruins.soldiers = soldiers;
    if (ruins.explored) return { soldiers, justExplored: false };
    if (soldiers <= 0) return { soldiers, justExplored: false };
    const seconds = Number(options.exploreSeconds) || 0;
    if (seconds > 0) {
        // 人撤走时进度停在原地（不衰减/不清零）。
        ruins.progress = Math.min(1, (Number(ruins.progress) || 0) + dt / Math.max(1, seconds));
        if (ruins.progress < 1) return { soldiers, justExplored: false };
    } else {
        ruins.progress = 1;
    }
    // 完成：只结算一次（已探索会提前返回）。
    ruins.explored = true;
    ruins.team = 'player';
    ruins.at = Math.round(world.elapsed || 0);
    world.resources.gold = (Number(world.resources.gold) || 0) + (reward.gold || 0);
    world.resources.stone = (Number(world.resources.stone) || 0) + (reward.stone || 0);
    if (world.economy) {
        world.economy.treasureGold = (world.economy.treasureGold || 0) + (reward.gold || 0);
        world.economy.treasureStone = (world.economy.treasureStone || 0) + (reward.stone || 0);
    }
    world.stats.explored = (world.stats.explored || 0) + 1;
    if (typeof options.onExplored === 'function') options.onExplored({ soldiers });
    return { soldiers, justExplored: true };
}
