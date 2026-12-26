/** 战役首领 Raid：击败固定 Boss 即胜，不必摧毁敌寨。 */
export function applyRaidRules(world, level) {
    if (!world || !level || level.objective.type !== 'raid') return;
    const spec = level.objective;
    world.raid = {
        bossLabel: spec.bossLabel || '边防统领',
        guardCount: Math.max(0, Math.floor(Number(spec.guards) || 3)),
        bossId: '',
        defeated: false,
    };
}

function specHpMul(level) {
    return level.objective && level.objective.bossHpMul;
}

export function raidBossHpMul(level) {
    const raw = specHpMul(level);
    return Number.isFinite(Number(raw)) ? Number(raw) : 1.25;
}

export function raidBoss(world) {
    if (!world || !world.raid) return null;
    const id = world.raid.bossId;
    if (id) {
        const exact = (world.enemies || []).find(item => item.id === id);
        if (exact) return exact;
    }
    return (world.enemies || []).find(item => item.raidBoss && item.alive) || null;
}

export function noteRaidBossDefeated(world) {
    if (!world || !world.raid || world.raid.defeated) return;
    world.raid.defeated = true;
}

export function raidEnemyHomeLeash(enemy) {
    if (enemy.raidBoss) return 880;
    if (enemy.raidGuard) return 640;
    return 0;
}