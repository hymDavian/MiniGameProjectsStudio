/** 各阵营玩法专精默认值（乘数 1 = 不变）。招牌机制外的基础数值分化。 */
export const DEFAULT_FACTION_SPECIALIZATION = {
    defense: {
        towerDamageMul: 1,
        towerHpMul: 1,
        towerIntervalMul: 1,
        structureHpMul: 1,
        repairMul: 1,
        allyDamageTakenMul: 1,
    },
    offense: {
        siegeVsStructureMul: 1,
        mountedSpeedMul: 1,
    },
    economy: {
        towerCostMul: 1,
    },
};

export function mergeSpecialization(base, overlay) {
    if (!overlay || typeof overlay !== 'object') return base;
    const out = {
        defense: Object.assign({}, base.defense),
        offense: Object.assign({}, base.offense),
        economy: Object.assign({}, base.economy),
    };
    for (const block of ['defense', 'offense', 'economy']) {
        if (overlay[block] && typeof overlay[block] === 'object') {
            Object.assign(out[block], overlay[block]);
        }
    }
    return out;
}