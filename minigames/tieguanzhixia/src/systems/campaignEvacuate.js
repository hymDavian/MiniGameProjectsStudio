import { capturePresence } from './battleRules.js';

export function resolveEvacDestination(world, objective) {
    const spec = objective || {};
    const target = spec.target || 'ruins';
    if (target === 'ruins') {
        const ruins = world.ruins;
        return ruins && Number.isFinite(ruins.x) ? { x: ruins.x, y: ruins.y, name: '商路遗迹' } : null;
    }
    const structure = (world.structures || []).find(item => item.kind === target && item.alive);
    return structure ? { x: structure.x, y: structure.y, name: structure.short || structure.name || target } : null;
}

export function initializeEvacuate(world, level) {
    if (!world || !level || level.objective.type !== 'evacuate') return;
    const dest = resolveEvacDestination(world, level.objective);
    world.evacuate = {
        dest,
        keepLostAt: null,
        graceSeconds: Math.max(60, Number(level.objective.graceSeconds) || 150),
        radius: Math.max(80, Number(level.objective.radius) || 160),
        minPresence: Math.max(2, Number(level.objective.minPresence) || 2),
    };
}

export function tickEvacuatePressure(world) {
    const box = world.evacuate;
    if (!box || world.outcome || world.objective.type !== 'evacuate') return '';
    const keep = (world.structures || []).find(item => item.kind === 'keep');
    if (keep && keep.alive) {
        box.keepLostAt = null;
        return '';
    }
    if (box.keepLostAt == null) box.keepLostAt = world.elapsed;
    if (world.elapsed - box.keepLostAt > box.graceSeconds) return 'defeat';
    return '';
}

export function evacuateStatus(world) {
    const objective = world.objective;
    const box = world.evacuate;
    const dest = (box && box.dest) || resolveEvacDestination(world, objective);
    if (!dest) return { dest: null, presence: 0, met: false, dist: 0, urgent: false, graceLeft: 0 };
    const radius = (box && box.radius) || objective.radius || 160;
    const min = (box && box.minPresence) || objective.minPresence || 2;
    const presence = capturePresence(world, dest.x, dest.y, radius);
    const dist = world.hero && !world.hero.down
        ? Math.hypot(world.hero.x - dest.x, world.hero.y - dest.y)
        : Infinity;
    const keep = (world.structures || []).find(item => item.kind === 'keep');
    const urgent = Boolean(keep && !keep.alive);
    const graceLeft = urgent && box && box.keepLostAt != null
        ? Math.max(0, box.graceSeconds - (world.elapsed - box.keepLostAt))
        : box ? box.graceSeconds : 0;
    return { dest, presence, met: presence >= min, dist, urgent, graceLeft, min, radius };
}