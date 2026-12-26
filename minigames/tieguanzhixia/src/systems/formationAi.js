import { behaviorOf, formationOf, KITING_GAP_RATIO, KITING_STEP_RATIO } from '../config/shared/combat.js';

export function slotIndex(unit) {
    return Number(String(unit && unit.id).split(':')[1]) || 0;
}

/** 兵种配置 + role 派生的队形/行为（AI 与 UI 同一口径）。 */
export function unitFormationBehavior(unit) {
    if (!unit) return { formation: 'front', behavior: 'hold-line' };
    const role = unit.unitRole || unit.role;
    return {
        formation: unit.formation || formationOf({ role, formation: unit.formation }),
        behavior: unit.behavior || behaviorOf({ role, behavior: unit.behavior }),
    };
}

function isOfficerUnit(unit) {
    return Boolean(unit && (unit.kind === 'officer' || unit.role === 'officer'));
}

function findAttackTarget(world, targetId) {
    const list = (world && world.structures) || [];
    return list.find(item => item.alive && item.id === targetId)
        || list.find(item => item.alive && item.kind === targetId)
        || null;
}

function enemyForward(world, anchor) {
    if (!anchor) return null;
    const list = (world.structures || []);
    const nest = list.find(item => item.kind === 'nest' && item.team === 'enemy' && item.alive);
    if (nest) return { x: nest.x, y: nest.y };
    const outpost = list.find(item => item.kind === 'outpost' && item.team === 'enemy' && item.alive);
    if (outpost) return { x: outpost.x, y: outpost.y };
    const keep = list.find(item => item.kind === 'keep' && item.team === 'enemy' && item.alive);
    if (keep) return { x: keep.x, y: keep.y };
    return null;
}

/** 锚点面朝威胁方向（进攻令目标按 id 或 kind > 敌寨/敌方王城 > 默认东向）。 */
export function facingVector(world, anchor) {
    if (!anchor) return { nx: 1, ny: 0 };
    let tx = anchor.x + 120;
    let ty = anchor.y;
    const cmd = world && world.command;
    let aimed = false;
    if (cmd && cmd.type === 'attack' && cmd.targetId) {
        const t = findAttackTarget(world, cmd.targetId);
        if (t) { tx = t.x; ty = t.y; aimed = true; }
    }
    if (!aimed) {
        const forward = enemyForward(world, anchor);
        if (forward) { tx = forward.x; ty = forward.y; }
    }
    let dx = tx - anchor.x;
    let dy = ty - anchor.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return { nx: 1, ny: 0 };
    return { nx: dx / len, ny: dy / len };
}

/** 在基础站位上按 front/center/back 做前后列偏移。 */
export function applyFormationOffset(world, anchor, base, unit) {
    if (!base || !unit) return base || { x: 0, y: 0 };
    if (isOfficerUnit(unit)) return { x: base.x, y: base.y };
    const { formation, behavior } = unitFormationBehavior(unit);
    const idx = slotIndex(unit);
    const face = facingVector(world, anchor || base);
    const px = -face.ny;
    const py = face.nx;
    const lateral = ((idx % 6) - 2.5) * 20;
    let ahead = 0;
    if (formation === 'front') ahead = 58;
    else if (formation === 'back') ahead = -44;
    if (behavior === 'flank') ahead += (idx % 2 === 0 ? 28 : -22);
    return {
        x: base.x + face.nx * ahead + px * lateral,
        y: base.y + face.ny * ahead + py * lateral,
    };
}

/** 辅助兵：优先贴在最近前排身后。 */
export function supportAdjustedStation(world, anchor, base, unit) {
    if (isOfficerUnit(unit)) return base ? { x: base.x, y: base.y } : { x: 0, y: 0 };
    const { behavior } = unitFormationBehavior(unit);
    if (behavior !== 'support' || !anchor || !world.allies) return applyFormationOffset(world, anchor, base, unit);
    let best = null;
    let bestD = 220;
    for (const ally of world.allies) {
        if (!ally || !ally.alive || ally === unit || ally.kind === 'worker') continue;
        const tags = unitFormationBehavior(ally);
        const role = ally.unitRole || ally.role;
        if (tags.formation !== 'front' && role !== 'frontline' && ally.role !== 'guard') continue;
        const d = Math.hypot(ally.x - anchor.x, ally.y - anchor.y);
        if (d < bestD) { bestD = d; best = ally; }
    }
    if (!best) return applyFormationOffset(world, anchor, base, unit);
    const face = facingVector(world, anchor);
    return {
        x: best.x - face.nx * 42,
        y: best.y - face.ny * 42,
    };
}

export function behaviorEngageRadius(unit, baseRadius) {
    const base = Number(baseRadius) || 240;
    if (isOfficerUnit(unit)) return base;
    const { behavior } = unitFormationBehavior(unit);
    const mul = {
        'hold-line': 0.92,
        flank: 1.1,
        skirmish: 1.06,
        support: 0.8,
        siege: 1.12,
        scout: 1.18,
        work: 1,
    }[behavior] || 1;
    return base * mul;
}

/** 锚点约束：挡线/辅助更少离锚点追击。 */
export function behaviorAnchorLeash(unit, baseLeash) {
    const base = Number(baseLeash) || 420;
    if (isOfficerUnit(unit)) return base;
    const { behavior } = unitFormationBehavior(unit);
    if (behavior === 'hold-line') return Math.min(base, 310);
    if (behavior === 'support') return Math.min(base, 250);
    if (behavior === 'scout') return Math.min(base + 80, 520);
    return base;
}

/** 攻城行为或显式 preferStructures：优先拆建筑。 */
export function prefersSiegeTarget(unit) {
    if (!unit || isOfficerUnit(unit)) return false;
    if (unit.preferStructures) return true;
    return unitFormationBehavior(unit).behavior === 'siege';
}

/** 斥候无目标时绕锚点巡逻，不站桩。 */
export function scoutPatrolStation(world, unit, station) {
    if (!station || !unit || isOfficerUnit(unit)) return station;
    if (unitFormationBehavior(unit).behavior !== 'scout') return station;
    const t = (Number(world && world.elapsed) || 0) * 0.42 + slotIndex(unit) * 0.9;
    const radius = 78;
    return {
        x: station.x + Math.cos(t) * radius,
        y: station.y + Math.sin(t) * radius,
    };
}

/** 挡线单位只打锚点附近、且自己仍贴着站位的目标，不离线追击。 */
export function holdLineKeepsTarget(unit, station, target, range) {
    if (!unit || !target || isOfficerUnit(unit)) return true;
    if (unitFormationBehavior(unit).behavior !== 'hold-line') return true;
    if (!station) return true;
    const reach = Math.max(48, Number(range) || 40);
    const nearStation = Math.hypot(unit.x - station.x, unit.y - station.y) <= 64;
    const targetNear = Math.hypot(target.x - station.x, target.y - station.y) <= reach + 90;
    return nearStation && targetNear;
}

export function isUnitKitingRanged(unit) {
    const role = unit.unitRole || unit.role;
    const { behavior } = unitFormationBehavior(unit);
    return role === 'ranged' && behavior === 'skirmish';
}

export function kiteRetreatPoint(world, unit, target, range, canWalk) {
    const dx = unit.x - target.x;
    const dy = unit.y - target.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return null;
    const nx = dx / d;
    const ny = dy / d;
    const step = Math.max(24, range * KITING_STEP_RATIO);
    const candidates = [
        { x: unit.x + nx * step, y: unit.y + ny * step },
        { x: unit.x + nx * step - ny * step * 0.6, y: unit.y + ny * step + nx * step * 0.6 },
        { x: unit.x + nx * step + ny * step * 0.6, y: unit.y + ny * step - nx * step * 0.6 },
    ];
    const walk = canWalk || (() => true);
    for (const p of candidates) {
        if (unit.flying || walk(world, p.x, p.y, unit)) return p;
    }
    return null;
}

/** 绕侧兵接近目标时走切向落点；偏移收在射程内，进入射程后改走真实目标。 */
export function marchTowardTarget(world, unit, target, targetIsStructure, attackRange) {
    if (!target) return { x: 0, y: 0 };
    if (targetIsStructure) return { x: target.x, y: target.y };
    const { behavior } = unitFormationBehavior(unit);
    if (behavior !== 'flank') return { x: target.x, y: target.y };
    const range = Number(attackRange) > 0 ? Number(attackRange) : (Number(unit && unit.range) || 36);
    const dx = target.x - unit.x;
    const dy = target.y - unit.y;
    const len = Math.hypot(dx, dy) || 1;
    if (len <= range) return { x: target.x, y: target.y };
    const px = -dy / len;
    const py = dx / len;
    const side = slotIndex(unit) % 2 === 0 ? 1 : -1;
    const offset = Math.min(52, range * 0.4) * side;
    return { x: target.x + px * offset, y: target.y + py * offset };
}

/** 绕侧接近时的停步半径：保证停在偏移落点附近时仍能打到真实目标。 */
export function approachStopRange(target, dest, range) {
    const reach = Number(range) || 32;
    if (!target || !dest) return reach;
    const offset = Math.hypot((dest.x || 0) - target.x, (dest.y || 0) - target.y);
    if (offset < 1) return reach;
    return Math.max(4, reach - offset);
}

export { KITING_GAP_RATIO };