/** 经济运营关：在反扑压力下把资源/编制拉到关卡指定档位。 */
export function economyThresholds(world) {
    if (!world || world.objective.type !== 'economy') return null;
    const spec = world.objective.thresholds || world.objective;
    const thresholds = {};
    ['gold', 'wood', 'stone', 'food'].forEach(key => {
        if (Number.isFinite(Number(spec[key]))) thresholds[key] = Number(spec[key]);
    });
    if (Number.isFinite(Number(spec.cap))) thresholds.cap = Number(spec.cap);
    return thresholds;
}

export function economyThresholdMet(world) {
    const need = economyThresholds(world);
    if (!need) return false;
    const res = world.resources || {};
    for (const key of ['gold', 'wood', 'stone', 'food']) {
        if (need[key] !== undefined && (Number(res[key]) || 0) < need[key]) return false;
    }
    if (need.cap !== undefined) {
        const roles = world.allies ? world.allies.filter(u => u.alive && u.kind !== 'worker').length : 0;
        if (roles < need.cap) return false;
    }
    return true;
}

export function economyProgressText(world) {
    const need = economyThresholds(world);
    if (!need) return '';
    const res = world.resources || {};
    const parts = [];
    ['gold', 'wood', 'stone', 'food'].forEach(key => {
        if (need[key] !== undefined) parts.push(key + ' ' + Math.floor(Number(res[key]) || 0) + '/' + need[key]);
    });
    if (need.cap !== undefined) {
        const roles = world.allies ? world.allies.filter(u => u.alive && u.kind !== 'worker').length : 0;
        parts.push('编制 ' + roles + '/' + need.cap);
    }
    return parts.join(' · ');
}