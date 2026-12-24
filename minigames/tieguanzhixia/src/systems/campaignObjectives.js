// 唯一胜利条件：仅本关目标完成才返回true；建筑伤害事件不能直接判胜。
export function updateCampaignObjective(world) {
    const objective = world.objective;
    const total = world.level.waves.at.length;
    const activeWaves = new Set();
    for (const enemy of world.enemies) if (enemy.alive && enemy.waveId > 0) activeWaves.add(enemy.waveId);
    world.waves.cleared = Math.max(0, world.waves.index - activeWaves.size);
    const repelled = world.waves.index >= total && activeWaves.size === 0 && !world.waves.pending;
    // 末波敌将关由关卡配置决定（人族第 9 关 enemy.commanders=1），不再写死 levelId === 9。
    const needsCommander = Boolean(world.level && world.level.enemy && Number(world.level.enemy.commanders) > 0);
    const keep = world.structures.find(item => item.kind === 'keep');
    objective.done = false;
    if (!keep || !keep.alive) return false;
    if (objective.type === 'destroy') {
        const target = world.structures.find(item => item.kind === objective.target);
        const name = objective.target === 'nest' ? '敌方主寨' : '敌军前哨';
        objective.progress = target ? target.maxHp - target.hp : 0;
        objective.done = Boolean(target && !target.alive) && (!needsCommander || Boolean(world.chapter && world.chapter.commanderDefeated));
        objective.text = `目标：摧毁${name}（${target ? Math.max(0, Math.ceil(target.hp)) + '/' + Math.round(target.maxHp) : '目标缺失'}）`;
        if (needsCommander) objective.text += world.chapter && world.chapter.commanderDefeated ? ' · 末波敌将已击败' : ' · 还须击败末波敌将（第' + total + '波出动）';
    } else if (objective.type === 'survive') {
        objective.progress = Math.min(world.elapsed, objective.seconds);
        objective.done = world.elapsed >= objective.seconds && repelled;
        objective.text = `目标：保住王城 ${objective.seconds} 秒（已 ${Math.floor(objective.progress)} 秒）并击退 ${total} 波（${world.waves.cleared}/${total}）`;
    } else if (objective.type === 'capture') {
        const mine = world.structures.find(item => item.kind === 'mine');
        objective.progress = objective.heldSeconds || 0;
        objective.done = Boolean(mine && mine.team === 'player' && mine.garrison > 0 && !mine.contested && objective.progress >= objective.seconds && repelled);
        if (!mine || mine.team !== 'player') {
            objective.text = `目标：部队占领矿点（${Math.floor((mine ? mine.capture : 0) * 100)}%），驻军守住 ${objective.seconds} 秒并击退反扑`;
        } else {
            const state = mine.contested ? '交战中，计时暂停' : mine.garrison > 0 ? '驻军守矿' : '缺驻军，计时暂停';
            objective.text = `目标：${state} ${Math.floor(Math.min(objective.progress, objective.seconds))}/${objective.seconds} 秒 · 已击退 ${world.waves.cleared}/${total} 波`;
        }
    }
    return objective.done;
}
export function campaignVictoryCause(world) {
    if (world.objective.type === 'capture') return '矿点驻军守备达成，全部反扑已击退。';
    if (world.objective.type === 'survive') return '坚守时间达成，全部来袭已击退，王城仍然屹立。';
    return world.objective.target === 'nest' ? '敌方主寨已摧毁。' : '敌军前哨已摧毁。';
}
