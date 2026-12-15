/**
 * 暗黑回响 · Boss 雷达
 * 以玩家为中心的极坐标投影：范围内落在真实方向，范围外落在雷达边缘。
 */

import { TILE } from './dungeon.js';

export const RADAR_SIZE = 96;
export const RADAR_RANGE = TILE * 12;

export function projectRadar(player, target, range = RADAR_RANGE, radius = 1) {
    const dx = Number(target?.x) - Number(player?.x);
    const dy = Number(target?.y) - Number(player?.y);
    const distance = Math.hypot(dx, dy);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
        return { inside: false, x: 0, y: 0, angle: 0, distance: 0 };
    }
    const angle = distance > 0.0001 ? Math.atan2(dy, dx) : 0;
    if (distance <= range) {
        const scale = radius / range;
        return {
            inside: true,
            x: dx * scale,
            y: dy * scale,
            angle,
            distance,
        };
    }
    return {
        inside: false,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        angle,
        distance,
    };
}

export function radarBossMode(run) {
    if (!run?.boss || run.boss.dead || run.bossKilled) return 'none';
    return projectRadar(run.player, run.boss).inside ? 'inside' : 'edge';
}
