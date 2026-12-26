/** 战役「英雄试炼」关：低编制、禁扩编，击败试炼教官（trialBoss）判胜。 */
export function applyTrialRules(world, level) {
    if (!world || !level || level.objective.type !== 'trial') return;
    const spec = level.objective;
    world.cap = Math.max(2, Math.floor(Number(spec.cap) || 3));
    world.workerCap = Math.max(0, Math.floor(Number(spec.maxWorkers) || 0));
    if (world.quotas) world.quotas.guard = 0;
    world.trial = {
        defeated: false,
        freezeTrain: true,
        freezeEconomy: true,
        bossId: '',
        bossLabel: spec.bossLabel || '试炼教官',
        guardCount: Math.max(0, Math.floor(Number(spec.guards) || 2)),
    };
}

/** 试炼关全员机动：跟随军令贴英雄，不靠王城守备锚点罚站。 */
export function reconcileTrialForces(world) {
    if (!world || !world.trial) return;
    (world.allies || []).forEach(unit => {
        if (unit.alive && unit.kind !== 'worker') unit.role = 'mobile';
    });
    if (world.roster) world.roster.role = 'mobile';
}

export function trialEnemyHomeLeash(enemy) {
    if (!enemy) return 420;
    if (enemy.trialBoss) return 960;
    if (enemy.trialGuard) return 720;
    return 420;
}

export function trialBoss(world) {
    if (!world || !world.trial) return null;
    const id = world.trial.bossId;
    if (id) {
        const byId = (world.enemies || []).find(item => item.id === id);
        if (byId) return byId;
    }
    return (world.enemies || []).find(item => item.trialBoss) || null;
}

export function noteTrialBossDefeated(world) {
    if (!world || !world.trial || world.trial.defeated) return;
    world.trial.defeated = true;
}

export function tickTrialDefeat(world) {
    if (!world || !world.trial || world.trial.defeated || world.outcome) return '';
    const hero = world.hero;
    const allies = (world.allies || []).filter(unit => unit.alive && unit.kind !== 'worker' && unit.hp > 0);
    if (hero && hero.down && allies.length === 0) return 'defeat';
    return '';
}