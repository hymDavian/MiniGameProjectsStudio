import { SIEGE_CREW_RULES } from '../config/factions/magmaEmpire/mechanics.js';

function dist(ax, ay, bx, by) {
    return Math.hypot((ax || 0) - (bx || 0), (ay || 0) - (by || 0));
}

/** 迫击炮/攻城坦克等：附近无存活工兵（带 repair）时拆建筑效率降低。 */
export function siegeCrewAttackMul(world, attacker) {
    if (!attacker || !attacker.siegeCrew) return 1;
    const radius = Number(SIEGE_CREW_RULES.engineerRadius) || 220;
    const unmanned = Number(SIEGE_CREW_RULES.unmannedMul) || 0.58;
    for (const ally of world.allies || []) {
        if (!ally || !ally.alive || !ally.repair) continue;
        if (dist(attacker.x, attacker.y, ally.x, ally.y) <= radius) return 1;
    }
    return unmanned;
}