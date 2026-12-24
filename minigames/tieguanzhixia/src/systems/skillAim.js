import { canStand } from '../world/sceneMap.js';
import { isUltimateUnlocked } from '../config/shared/combat.js';

// 技能瞄准（只读预览，不产生伤害/冷却/特效队列）：按下时给自动辅助，按住拖动时覆盖；抬起后由
// heroCombat 用同一个 aim 对象真正施放。所有选敌口径都从 heroCombat 原实现搬来，保持数值与判定不变。
export const AIM_DRAG_DEADZONE = 10;
export const AIM_FULL_DRAG = 120;
export const AIM_FALLBACK_DISTANCE = 140;
const COLLISION_STEP = 8;
const MAX_SIGHT_SAMPLES = 128;
const EPSILON = 0.000001;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const SLOT_INDEX = { shield: 0, skill2: 1, skill3: 2 };

export function clearPath(map, a, b) {
    if (!map) return false;
    const samples = Math.max(1, Math.ceil(distance(a, b) / COLLISION_STEP));
    if (samples > MAX_SIGHT_SAMPLES) return false;
    for (let i = 1; i <= samples; i++) {
        const t = i / samples;
        if (!canStand(map, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
    }
    return true;
}

export function canHitEnemy(world, enemy) {
    return !world.hooks || !world.hooks.canDamageEnemy || world.hooks.canDamageEnemy(world.hero, enemy);
}

// 穿透箭/铁骑破阵沿朝向飞行；墙或碰撞会截断。传 dir 时预览与手动拖动用新方向，不读 hero.facing。
export function skillRayRange(world, range, dir = null) {
    if (!world.map) return 0;
    const hero = world.hero;
    const facing = dir || hero.facing;
    const samples = Math.min(MAX_SIGHT_SAMPLES, Math.ceil(range / COLLISION_STEP));
    let clearRange = 0;
    for (let i = 1; i <= samples; i++) {
        const length = Math.min(range, i * COLLISION_STEP);
        if (!canStand(world.map, hero.x + facing.x * length, hero.y + facing.y * length)) break;
        clearRange = length;
    }
    return clearRange;
}

export function volleyRange(skill) {
    return Math.max(80, Number(skill.range) || 260);
}

export function pickVolleyTarget(world, range) {
    const hero = world.hero;
    let target = null, best = Infinity;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        const d = distance(hero, enemy);
        if (d > range + 24 || d >= best) continue;
        if (!clearPath(world.map, hero, enemy)) continue;
        target = enemy; best = d;
    }
    return target;
}

export function pickZoneTarget(world, range) {
    const target = pickVolleyTarget(world, range);
    if (target) return { x: target.x, y: target.y };
    const hero = world.hero;
    return { x: hero.x + hero.facing.x * Math.min(AIM_FALLBACK_DISTANCE, range), y: hero.y + hero.facing.y * Math.min(AIM_FALLBACK_DISTANCE, range) };
}

export function pickAshTarget(world, config, skill) {
    const hero = world.hero;
    const range = config.shieldRange * skill.rangeMul;
    let target = null, nearestDistance = Infinity;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        const length = distance(hero, enemy);
        if (length <= range && length < nearestDistance && clearPath(world.map, hero, enemy)) {
            target = enemy;
            nearestDistance = length;
        }
    }
    return target;
}

/** 自动辅助选敌：朝向类技能（盾击/穿林箭/铁骑破阵）吸附射程内最近可打敌人。 */
export function pickAimEnemy(world, range) {
    const hero = world.hero;
    let target = null, best = Infinity;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        const d = distance(hero, enemy);
        if (d > range || d >= best) continue;
        if (!clearPath(world.map, hero, enemy)) continue;
        target = enemy; best = d;
    }
    return target;
}

/** 拖动覆盖自动锁技能时：在射程/通视内选离拖动落点最近的敌人。 */
function pickAimTargetNear(world, spec, point) {
    const hero = world.hero;
    const maxRange = spec.searchRange + (spec.searchSlack || 0);
    let target = null, best = Infinity;
    for (const enemy of world.enemies) {
        if (!enemy.alive || !canHitEnemy(world, enemy)) continue;
        if (distance(hero, enemy) > maxRange) continue;
        if (!clearPath(world.map, hero, enemy)) continue;
        const d = Math.hypot(enemy.x - point.x, enemy.y - point.y);
        if (d >= best) continue;
        target = enemy; best = d;
    }
    return target;
}

export function skillAimMode(skill) {
    const kind = skill && skill.kind;
    if (kind === 'shield' || kind === 'piercing-arrow' || kind === 'lancer-charge') return 'dir';
    if (kind === 'ash-curse' || kind === 'rapid-volley') return 'target';
    if (kind === 'thorn-trap' || kind === 'flame-storm') return 'point';
    return 'self';
}

export function skillForSlot(hero, id) {
    if (!hero) return null;
    if (id === 'shield') return hero.primarySkill || null;
    if (id === 'skill2') return hero.skill2 || null;
    if (id === 'skill3') return hero.skill3 || null;
    return null;
}

// 每种技能的瞄准几何/射程都沿用施放函数的原公式，避免预览与真正命中不一致。
function aimSpec(world, config, skill) {
    const mode = skillAimMode(skill);
    const kind = skill.kind;
    const shieldRange = config.shieldRange;
    const base = { mode, range: 0, radius: 0, arcDegrees: 0, halfWidth: 0, searchRange: 0, searchSlack: 0 };
    if (mode === 'dir') {
        if (kind === 'shield') {
            return Object.assign(base, { range: shieldRange, arcDegrees: config.shieldArcDegrees, searchRange: shieldRange });
        }
        if (kind === 'piercing-arrow') {
            const range = shieldRange * skill.rangeMul;
            return Object.assign(base, { range, halfWidth: shieldRange * skill.halfWidthMul, searchRange: range });
        }
        if (kind === 'lancer-charge') {
            const range = Math.max(60, Number(skill.distance) || 190);
            return Object.assign(base, { range, halfWidth: Math.max(30, Number(skill.width) || 64), searchRange: range });
        }
    }
    if (mode === 'target') {
        if (kind === 'ash-curse') {
            const range = shieldRange * skill.rangeMul;
            return Object.assign(base, { range, radius: shieldRange * skill.radiusMul, searchRange: range });
        }
        if (kind === 'rapid-volley') {
            const range = volleyRange(skill);
            return Object.assign(base, { range, searchRange: range, searchSlack: 24 });
        }
    }
    if (mode === 'point') {
        if (kind === 'thorn-trap') {
            const range = Math.max(80, Number(skill.range) || 340);
            return Object.assign(base, { range, radius: Math.max(60, Number(skill.radius) || 130), searchRange: range });
        }
        if (kind === 'flame-storm') {
            const range = Math.max(80, Number(skill.range) || 330);
            return Object.assign(base, { range, radius: Math.max(60, Number(skill.radius) || 140), searchRange: range });
        }
    }
    let radius = 0;
    if (kind === 'guarding-stance') radius = Math.max(40, Number(skill.radius) || 190);
    else if (kind === 'rejuvenation') radius = Math.max(60, Number(skill.radius) || 210);
    else if (kind === 'iron-quake') radius = Math.max(80, Number(skill.radius) || 200);
    else if (kind === 'lancer-sweep') radius = Math.max(80, Number(skill.radius) || 175);
    return Object.assign(base, { radius });
}

function normalizeDir(dx, dy, fallback) {
    const length = Math.hypot(dx, dy);
    if (length > EPSILON) return { x: dx / length, y: dy / length };
    const fx = fallback && finite(fallback.x) ? fallback.x : 1;
    const fy = fallback && finite(fallback.y) ? fallback.y : 0;
    const fl = Math.hypot(fx, fy);
    return fl > EPSILON ? { x: fx / fl, y: fy / fl } : { x: 1, y: 0 };
}

function paintSelfAim(world, aim) {
    const hero = world.hero;
    aim.dragged = false;
    aim.point = { x: hero.x, y: hero.y };
    aim.dir = normalizeDir(hero.facing.x, hero.facing.y, hero.facing);
    aim.reach = 0;
    aim.targetId = '';
    aim.assistTargetId = '';
}

function paintAutoAim(world, config, aim, skill, spec) {
    const hero = world.hero;
    aim.dragged = false;
    if (spec.mode === 'dir') {
        const target = pickAimEnemy(world, spec.searchRange);
        aim.assistTargetId = target ? target.id : '';
        aim.targetId = '';
        aim.dir = target ? normalizeDir(target.x - hero.x, target.y - hero.y, hero.facing) : normalizeDir(hero.facing.x, hero.facing.y, hero.facing);
        aim.reach = skill.kind === 'shield' ? aim.range : (world.map ? skillRayRange(world, aim.range, aim.dir) : aim.range);
        aim.point = { x: hero.x + aim.dir.x * aim.reach, y: hero.y + aim.dir.y * aim.reach };
        return;
    }
    if (spec.mode === 'target') {
        const target = skill.kind === 'ash-curse' ? pickAshTarget(world, config, skill) : pickVolleyTarget(world, aim.range);
        aim.targetId = target ? target.id : '';
        aim.assistTargetId = aim.targetId;
        aim.reach = 0;
        aim.point = target ? { x: target.x, y: target.y } : { x: hero.x, y: hero.y };
        aim.dir = target ? normalizeDir(target.x - hero.x, target.y - hero.y, hero.facing) : normalizeDir(hero.facing.x, hero.facing.y, hero.facing);
        return;
    }
    if (spec.mode === 'point') {
        const point = pickZoneTarget(world, aim.range);
        aim.targetId = '';
        aim.assistTargetId = '';
        aim.reach = 0;
        aim.point = { x: point.x, y: point.y };
        aim.dir = normalizeDir(point.x - hero.x, point.y - hero.y, hero.facing);
        return;
    }
    paintSelfAim(world, aim);
}

function paintDragAim(world, aim, skill, spec, drag, dragLength) {
    const hero = world.hero;
    const dir = normalizeDir(drag.dx, drag.dy, hero.facing);
    aim.dragged = true;
    aim.dir = dir;
    aim.assistTargetId = '';
    if (spec.mode === 'dir') {
        aim.targetId = '';
        aim.reach = skill.kind === 'shield' ? aim.range : (world.map ? skillRayRange(world, aim.range, dir) : aim.range);
        aim.point = { x: hero.x + dir.x * aim.reach, y: hero.y + dir.y * aim.reach };
        return;
    }
    const t = clamp((dragLength - AIM_DRAG_DEADZONE) / AIM_FULL_DRAG, 0, 1);
    if (spec.mode === 'target') {
        const aimPoint = { x: hero.x + dir.x * t * aim.range, y: hero.y + dir.y * t * aim.range };
        const target = pickAimTargetNear(world, spec, aimPoint);
        aim.targetId = target ? target.id : '';
        aim.reach = 0;
        aim.point = target ? { x: target.x, y: target.y } : aimPoint;
        return;
    }
    // 落点类：拖动距离→落点距离；范围与通视同时收紧。
    const wanted = t * aim.range;
    const clear = world.map ? skillRayRange(world, aim.range, dir) : aim.range;
    const reach = Math.min(wanted, clear);
    aim.targetId = '';
    aim.reach = reach;
    aim.point = { x: hero.x + dir.x * reach, y: hero.y + dir.y * reach };
}

function refreshBase(world, aim, spec, skill) {
    aim.kind = skill.kind;
    aim.mode = spec.mode;
    aim.range = spec.range || 0;
    aim.radius = spec.radius || 0;
    aim.arcDegrees = spec.arcDegrees || 0;
    aim.halfWidth = spec.halfWidth || 0;
    aim.searchRange = spec.searchRange || 0;
}

export function beginSkillAim(world, config, id, drag = null) {
    const hero = world && world.hero;
    const skill = skillForSlot(hero, id);
    if (!hero || !skill) return null;
    if (id === 'skill3' && !isUltimateUnlocked(world, hero)) return null;
    const aim = {
        id, slot: SLOT_INDEX[id] ?? 0, kind: skill.kind, mode: 'self',
        dragged: false, dir: { x: 1, y: 0 }, point: { x: hero.x, y: hero.y },
        targetId: '', assistTargetId: '',
        range: 0, reach: 0, radius: 0, arcDegrees: 0, halfWidth: 0, searchRange: 0,
    };
    return refreshSkillAim(world, config, aim, drag);
}

/** 每帧刷新预览目标/几何；drag 为相对按下点的屏幕位移（dx 向右、dy 向下，世界 y 与屏幕同向）。 */
export function refreshSkillAim(world, config, aim, drag = null) {
    const hero = world && world.hero;
    if (!hero || !aim) return null;
    const skill = skillForSlot(hero, aim.id);
    if (!skill) return null;
    const spec = aimSpec(world, config, skill);
    refreshBase(world, aim, spec, skill);
    if (spec.mode === 'self') {
        paintSelfAim(world, aim);
        return aim;
    }
    const dx = drag && finite(drag.dx) ? drag.dx : 0;
    const dy = drag && finite(drag.dy) ? drag.dy : 0;
    const dragLength = Math.hypot(dx, dy);
    if (drag && dragLength > AIM_DRAG_DEADZONE) {
        paintDragAim(world, aim, skill, spec, { dx, dy }, dragLength);
    } else {
        paintAutoAim(world, config, aim, skill, spec);
    }
    return aim;
}
