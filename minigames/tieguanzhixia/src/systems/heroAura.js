// 英雄/带队官光环的共享数值应用（Phase 2B）。
// 只负责把本族 hero.aura 配置折算到单位字段；来源选择、范围、渐入、指挥/遗物/岗位过滤由各模式的 auraFor 负责。
// 战役与随机战共用这一份，避免两套光环公式漂移；随机战不读战役成长，强度/半径由调用方传入。

/** 随机战使用的基础光环半径（战役仍可按指挥/遗物扩展）。 */
export const AURA_RADIUS = 280;

/** 每 tick 先把单位光环字段归位；未受光环影响时保持这些中性值。 */
export function resetAuraFields(unit) {
    if (!unit || typeof unit !== 'object') return unit;
    unit.auraMove = 1;
    unit.auraTaken = 1;
    unit.auraInterval = 1;
    unit.auraCrit = 0;
    return unit;
}

/**
 * 把一个 hero.aura 折算到目标单位。调用前应已 resetAuraFields(unit)。
 * - taken/takenByKind：减伤；move：移速；critByKind：暴击概率；interval：缩短攻击间隔；regen：每秒回复最大生命比例。
 * - regen 同样受 healReduce 影响（敌方 DoT/减疗）。
 */
export function applyAuraToUnit(unit, aura, strength, dt) {
    if (!unit || !aura || typeof aura !== 'object') return unit;
    const s = Math.max(0, Math.min(1, Number(strength) || 0));
    if (!s) return unit;
    if (Number.isFinite(Number(aura.taken))) {
        unit.auraTaken = 1 - (Number(aura.taken) + ((aura.takenByKind && Number(aura.takenByKind[unit.kind])) || 0)) * s;
    }
    if (Number.isFinite(Number(aura.move))) unit.auraMove = 1 + Number(aura.move) * s;
    if (aura.critByKind && Number.isFinite(Number(aura.critByKind[unit.kind]))) unit.auraCrit = Number(aura.critByKind[unit.kind]) * s;
    if (Number.isFinite(Number(aura.interval))) unit.auraInterval = 1 - Number(aura.interval) * s;
    if (Number.isFinite(Number(aura.regen)) && Number(dt) > 0) {
        const max = Number(unit.hp !== undefined ? unit.maxHp : unit.maxHealth) || 0;
        const current = Number(unit.hp !== undefined ? unit.hp : unit.health) || 0;
        if (max > 0 && current > 0) {
            const amount = max * Number(aura.regen) * s * Number(dt) * Math.max(0, Math.min(1, Number(unit.healReduce) || 1));
            if (unit.hp !== undefined) unit.hp = Math.min(max, current + amount);
            else unit.health = Math.min(max, current + amount);
        }
    }
    return unit;
}
