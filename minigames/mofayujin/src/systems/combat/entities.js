// @ts-check
import { ObjectPool } from '../../utils/objectPool.js';
import { SpatialHash } from '../../utils/spatialHash.js';
import { FrameBudget } from '../../utils/frameBudget.js';
import { distance2 } from '../shared/index.js';

const contexts = new WeakMap();
const reset = item => { for (const key of Object.keys(item)) delete item[key]; };
export function contextFor(run, catalog) {
    if (!contexts.has(run)) {
        const limits = catalog.balance.limits;
        contexts.set(run, {
            enemies: new ObjectPool(() => ({}), reset, limits.enemies),
            projectiles: new ObjectPool(() => ({}), reset, limits.projectiles),
            effects: new ObjectPool(() => ({}), reset, limits.effects),
            effectBudget: new FrameBudget(8, limits.effects),
            hash: new SpatialHash(180), candidates: []
        });
    }
    return contexts.get(run);
}
export function visual(run, context, kind, position, radius = 18, extra = {}) {
    if (!context.effectBudget.tryAcquire()) return;
    const item = context.effects.acquire();
    if (!item) { context.effectBudget.release(); return; }
    run.entitySeq += 1;
    Object.assign(item, { id: `fx:${run.entitySeq}`, kind, x: position.x, y: position.y, radius, age: 0, ttl: kind === 'death' ? 18 : 12 }, extra);
    run.effects.push(item);
}
export function projectile(run, context, tower, target) {
    const item = context.projectiles.acquire(); if (!item) return;
    run.entitySeq += 1;
    Object.assign(item, { id: `p:${run.entitySeq}`, kind: tower.kind, x: tower.x, y: tower.y, fromX: tower.x, fromY: tower.y, targetX: target.x, targetY: target.y, age: 0, ttl: tower.kind === 'cannon' ? 18 : 10 });
    run.projectiles.push(item);
}
export function advanceVisuals(run, context) {
    context.effectBudget.beginFrame();
    for (const [array, pool] of [[run.projectiles, context.projectiles], [run.effects, context.effects]]) {
        for (let i = array.length - 1; i >= 0; i -= 1) {
            const item = array[i]; item.age += 1;
            if (item.fromX !== undefined) {
                const t = item.age / item.ttl;
                item.x = item.fromX + (item.targetX - item.fromX) * t;
                item.y = item.fromY + (item.targetY - item.fromY) * t;
            }
            if (item.age >= item.ttl) { array.splice(i, 1); pool.release(item); if (array === run.effects) context.effectBudget.release(); }
        }
    }
}
export function damageEnemy(run, context, enemy, raw, type = 'physical', pierce = 0, sourceId = null) {
    if (enemy.hp <= 0 || enemy.dying) return;
    const armor = type === 'magic' ? 0 : Math.min(.9, Math.max(0, enemy.armor) * (1 - Math.min(1, pierce)));
    let damage = raw * (1 - armor);
    const shield = Math.min(enemy.shield || 0, damage);
    enemy.shield -= shield; damage -= shield;
    enemy.hp = Math.max(0, enemy.hp - damage); enemy.hitTick = run.tick;
    if (sourceId) enemy.lastHitSource = sourceId;
    visual(run, context, 'hit', enemy, 18, { amount: Math.round(damage) });
}
export function nearestWithin(items, position, range, predicate = () => true) {
    return items.filter(item => item.hp > 0 && !item.dying && predicate(item) && distance2(item, position) <= range ** 2)
        .sort((a, b) => distance2(a, position) - distance2(b, position) || String(a.id).localeCompare(String(b.id), 'en'))[0];
}
export function disposeCombat(run) {
    contexts.delete(run);
}
