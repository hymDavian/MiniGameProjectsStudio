import { campaignEnemyVisible } from './campaignOrders.js';

/** 伏击奇袭：警报拉满会引来增援；拆前哨为胜，拆主寨不算目标。 */
export function applyAmbushRules(world, level) {
    if (!world || !level || level.objective.type !== 'ambush') return;
    const spec = level.objective;
    world.ambush = {
        alarm: 0,
        max: Math.max(50, Math.floor(Number(spec.alarmMax) || 100)),
        rise: Number(spec.alarmRise) || 8,
        decay: Number(spec.alarmDecay) || 3,
        triggered: false,
    };
}

export function tickAmbushAlarm(world, dt) {
    const ambush = world.ambush;
    if (!ambush || world.outcome) return '';
    let spotted = 0;
    for (const enemy of world.enemies || []) {
        if (!enemy.alive || enemy.neutral) continue;
        if (campaignEnemyVisible(world, enemy) && Math.hypot(enemy.x - world.hero.x, enemy.y - world.hero.y) < 520) spotted++;
    }
    if (spotted > 0) ambush.alarm = Math.min(ambush.max, ambush.alarm + ambush.rise * dt * Math.min(3, spotted));
    else ambush.alarm = Math.max(0, ambush.alarm - ambush.decay * dt);
    if (!ambush.triggered && ambush.alarm >= ambush.max) {
        ambush.triggered = true;
        return 'alarm';
    }
    return '';
}

export function ambushDefeat(world) {
    const ambush = world.ambush;
    return Boolean(ambush && ambush.triggered && ambush.alarm >= ambush.max && world.objective.type === 'ambush');
}