// 占点进度共享内核（Phase 3C，设计 22）：矿点/林场/关隘/市场/佣兵营/随机点位共用。
// 己方在场统一走 battleRules.capturePresence（英雄+非工人/非officer友军，含雇佣兵）；敌方在场计数与
// 增长/衰减/失守/队伍切换规则由 options 显式保留各模式差异（半径、速率、失守队伍、是否衰减、敌方边界）。
import { capturePresence } from './battleRules.js';

function enemyCount(world, point, radius, inclusive) {
    let n = 0;
    for (const enemy of world.enemies || []) {
        if (!enemy || !enemy.alive) continue;
        const gap = Math.hypot(enemy.x - point.x, enemy.y - point.y);
        if (inclusive ? gap <= radius : gap < radius) n++;
    }
    return n;
}

/**
 * 推进一步占点。
 * options: radius(180), captureRate, decayRate(=captureRate), maxCount(3), lossTeam('neutral'),
 *          ownedDecay(true), neutralDecay(true), track(true), enemyInclusive(true), hooks
 * hooks: onOwnedTick({friendly,enemies}) / onLost({friendly,enemies}) / onCaptured({friendly,enemies})
 * @returns {{friendly:number, enemies:number, captured:boolean, lost:boolean, capture:number}}
 */
export function stepPointCapture(world, point, dt, options = {}) {
    const radius = Number.isFinite(Number(options.radius)) ? Number(options.radius) : 180;
    const captureRate = Number(options.captureRate) || 0;
    const decayRate = Number.isFinite(Number(options.decayRate)) ? Number(options.decayRate) : captureRate;
    const maxCount = Number(options.maxCount) > 0 ? Number(options.maxCount) : 3;
    const lossTeam = options.lossTeam === 'enemy' ? 'enemy' : 'neutral';
    const ownedDecay = options.ownedDecay !== false;
    const neutralDecay = options.neutralDecay !== false;
    const track = options.track !== false;
    const enemyInclusive = options.enemyInclusive !== false;
    const hooks = options.hooks || {};
    const friendly = capturePresence(world, point.x, point.y, radius);
    const enemies = enemyCount(world, point, radius, enemyInclusive);
    if (track) {
        point.garrison = friendly;
        point.contested = enemies > 0;
    }
    let current = Number(point.capture) || 0;
    let captured = false, lost = false;
    if (point.team === 'player') {
        if (enemies > 0) {
            if (ownedDecay && !friendly) {
                current = Math.max(0, current - dt * decayRate * Math.min(maxCount, enemies));
                point.capture = current;
                if (current <= 0) {
                    point.capture = 0;
                    point.team = lossTeam;
                    lost = true;
                    if (typeof hooks.onLost === 'function') hooks.onLost({ friendly, enemies });
                }
            }
            return { friendly, enemies, captured, lost, capture: Number(point.capture) || 0 };
        }
        point.capture = Math.min(1, current + dt * captureRate);
        if (typeof hooks.onOwnedTick === 'function') hooks.onOwnedTick({ friendly, enemies });
        return { friendly, enemies, captured, lost, capture: point.capture };
    }
    // 中立/敌方持有：敌方在场或没有己方在场时僵持/衰减；否则按在场人数推进。
    if (enemies > 0 || friendly <= 0) {
        if (neutralDecay && !enemies) point.capture = Math.max(0, current - dt * decayRate);
        return { friendly, enemies, captured, lost, capture: Number(point.capture) || 0 };
    }
    point.capture = Math.min(1, current + dt * captureRate * Math.min(maxCount, friendly));
    if (point.capture >= 1) {
        point.team = 'player';
        point.capture = 1;
        if (track) point.contested = false;
        captured = true;
        if (typeof hooks.onCaptured === 'function') hooks.onCaptured({ friendly, enemies });
    }
    return { friendly, enemies, captured, lost, capture: point.capture };
}
