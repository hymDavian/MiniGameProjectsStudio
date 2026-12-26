import { capturePresence } from './battleRules.js';
import { PASS_RULES, POINT_GUARD_RULES } from '../config/campaign.js';

function fortifyPostKind(world) {
    if (!world || !world.objective || world.objective.type !== 'fortify') return '';
    return world.objective.target || 'pass';
}

export function fortifyStructure(world) {
    const kind = fortifyPostKind(world);
    if (!kind) return null;
    return (world.structures || []).find(item => item.kind === kind && item.alive) || null;
}

export function fortifyBuildDone(world) {
    const kind = fortifyPostKind(world);
    if (!kind || !world.develop) return false;
    const entry = (world.develop.pointBuilds || {})[kind];
    return Boolean(entry && entry.done);
}

export function fortifyOwned(world) {
    const point = fortifyStructure(world);
    return Boolean(point && point.team === 'player');
}

function captureRadius(world) {
    const kind = fortifyPostKind(world);
    const post = POINT_GUARD_RULES.posts.find(item => item.kind === kind);
    if (kind === 'pass') return PASS_RULES.captureRadius;
    if (kind === 'mine') return 180;
    if (kind === 'lumberCamp') return 180;
    return post ? 180 : 180;
}

/** 工事建成后开始反扑波次（占关后才能施工，波次在建成一刻启动）。 */
export function startFortifyWaves(world) {
    if (!world || world.objective.type !== 'fortify') return;
    const waves = world.waves;
    if (!waves || waves.startedAt !== null) return;
    const at0 = world.level && world.level.waves && world.level.waves.at && world.level.waves.at[0];
    waves.startedAt = world.elapsed;
    waves.nextAt = world.elapsed + (Number.isFinite(Number(at0)) ? Number(at0) : 60);
}

export function noteFortifyBuildComplete(world, builtKind) {
    if (!world || world.objective.type !== 'fortify') return;
    if (builtKind !== fortifyPostKind(world)) return;
    startFortifyWaves(world);
    world.feedback = '关隘工事落成：敌军反扑将至，留兵驻守并顶住计时。';
}

/** 占下目标分点后提示玩家选工事与施工。 */
export function noteFortifyCaptured(world) {
    if (!world || world.objective.type !== 'fortify') return;
    if (fortifyBuildDone(world)) return;
    const point = fortifyStructure(world);
    const name = point && (point.short || point.name) ? (point.short || point.name) : '分点';
    world.feedback = name + '已占领：在面板为「' + name + '」选定箭塔/兵营/拒马之一，城主盈余时会动工；建成后再顶住反扑。';
}

/** 失守则守备计时清零。 */
export function noteFortifyLost(world) {
    if (!world || world.objective.type !== 'fortify') return;
    world.objective.heldSeconds = 0;
    world.feedback = '关隘失守，守备计时已重置；重新占领并保住工事后再计时。';
}

/** 建成后：点内有己方、无敌方时累加守备秒数。 */
export function tickFortifyHold(world, dt) {
    if (!world || world.objective.type !== 'fortify' || world.outcome) return;
    if (!fortifyOwned(world) || !fortifyBuildDone(world)) return;
    const point = fortifyStructure(world);
    if (!point) return;
    const radius = captureRadius(world);
    const allies = capturePresence(world, point.x, point.y, radius);
    const enemies = (world.enemies || []).filter(enemy => enemy.alive && !enemy.neutral
        && Math.hypot(enemy.x - point.x, enemy.y - point.y) <= radius).length;
    if (allies > 0 && enemies === 0) {
        const cap = world.objective.seconds || 0;
        world.objective.heldSeconds = Math.min(cap, (world.objective.heldSeconds || 0) + dt);
    }
}