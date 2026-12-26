import { capturePresence } from './battleRules.js';
import { PASS_RULES } from '../config/campaign.js';

function postsOf(world) {
    if (!world || world.objective.type !== 'multihold') return [];
    const list = world.objective.posts;
    return Array.isArray(list) && list.length ? list : ['mine', 'pass'];
}

function radiusFor(kind) {
    if (kind === 'pass') return PASS_RULES.captureRadius;
    return 180;
}

export function multiholdStructure(world, kind) {
    return (world.structures || []).find(item => item.kind === kind && item.alive) || null;
}

function postReady(world, kind) {
    const point = multiholdStructure(world, kind);
    if (!point || point.team !== 'player') return false;
    const radius = radiusFor(kind);
    const allies = capturePresence(world, point.x, point.y, radius);
    const enemies = (world.enemies || []).filter(enemy => enemy.alive && !enemy.neutral
        && Math.hypot(enemy.x - point.x, enemy.y - point.y) <= radius).length;
    return allies > 0 && enemies === 0;
}

export function multiholdAllOwned(world) {
    return postsOf(world).every(kind => {
        const point = multiholdStructure(world, kind);
        return point && point.team === 'player';
    });
}

export function startMultiholdWaves(world) {
    if (!world || world.objective.type !== 'multihold') return;
    const waves = world.waves;
    if (!waves || waves.startedAt !== null) return;
    const at0 = world.level && world.level.waves && world.level.waves.at && world.level.waves.at[0];
    waves.startedAt = world.elapsed;
    waves.nextAt = world.elapsed + (Number.isFinite(Number(at0)) ? Number(at0) : 55);
}

export function noteMultiholdProgress(world) {
    if (!world || world.objective.type !== 'multihold') return;
    if (multiholdAllOwned(world)) startMultiholdWaves(world);
}

export function tickMultiholdHold(world, dt) {
    if (!world || world.objective.type !== 'multihold' || world.outcome) return;
    if (!multiholdAllOwned(world)) return;
    const kinds = postsOf(world);
    if (!kinds.every(kind => postReady(world, kind))) return;
    const cap = world.objective.seconds || 0;
    world.objective.heldSeconds = Math.min(cap, (world.objective.heldSeconds || 0) + dt);
}

export function resetMultiholdHold(world) {
    if (!world || world.objective.type !== 'multihold') return;
    world.objective.heldSeconds = 0;
}