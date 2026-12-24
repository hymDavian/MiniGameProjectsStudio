// 单位局部避让与圆形身体分离，不建立第二套地形/寻路真源。
import { SpatialHash } from '../utils/spatialHash.js';
import { officerOf } from '../systems/officerUnit.js';

const GAP = 8;
const PASSES = 12;
const caches = new WeakMap();
const turns = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];

function active(unit) {
    return unit.alive && (unit.hp === undefined || unit.hp > 0) && (unit.health === undefined || unit.health > 0);
}
function radius(unit) { return Math.max(4, Number(unit.radius) || 10); }
// 飞行兵只在飞行兵之间碰撞，和地面单位互不阻挡；飞行兵也不吃地形限制。
function flying(unit) { return Boolean(unit && unit.flying); }
const alwaysWalk = () => true;
function getCache(world) {
    let cache = caches.get(world);
    if (!cache) {
        cache = { hash: new SpatialHash(64), bodies: [], neighbours: [], order: new Map(), maxRadius: 0, heroBody: { id: 'crowd.hero', alive: true, radius: 12, immovable: true, x: 0, y: 0 } };
        caches.set(world, cache);
    }
    return cache;
}
function rebuild(world, cache) {
    cache.hash.clear(); cache.bodies.length = 0; cache.order.clear(); cache.maxRadius = 0;
    const add = unit => {
        // 工人不参与任何碰撞：既不会被别人挡路，也不会把士兵或自己挤住。
        if (!active(unit) || unit.kind === 'worker') return;
        cache.order.set(unit, cache.bodies.length);
        cache.bodies.push(unit);
        cache.maxRadius = Math.max(cache.maxRadius, radius(unit));
        cache.hash.insert(unit.x, unit.y, unit);
    };
    world.allies.forEach(add);
    // 方案 A：officer 不在 allies，这里显式纳入碰撞体（两模式一致）；若旧夹具仍把它放进 allies，用 order 去重只加一次。
    const officer = officerOf(world);
    if (officer && !cache.order.has(officer)) add(officer);
    world.enemies.forEach(unit => { if (unit.external) add(unit); });
    if (world.hero && !world.hero.down) {
        cache.heroBody.x = world.hero.x; cache.heroBody.y = world.hero.y;
        add(cache.heroBody);
    }
}

/** 在同一战役子步、真实移动前准备邻近查询。 */
export function prepareCampaignCrowd(world) {
    rebuild(world, getCache(world));
}

/** 保持本步速度预算，受阻时优先向行进方向右侧绕行；迎面单位因此分向两侧。
 *  relax > 0 时允许已经卡住的单位贴着别的身体挤过去（只不重叠）。 */
export function steerCampaignMove(world, unit, nx, ny, canUse, relax = 0) {
    const cache = caches.get(world);
    if (!cache) return { x: nx, y: ny };
    const dx = nx - unit.x, dy = ny - unit.y, length = Math.hypot(dx, dy);
    if (length < 0.0001) return { x: unit.x, y: unit.y };
    if (flying(unit)) return { x: nx, y: ny };
    // 哈希桶中的位置可能是本子步移动前的位置，加本步位移余量再精确筛选。
    cache.hash.queryRadius(unit.x, unit.y, radius(unit) + cache.maxRadius + GAP + length + 8, cache.neighbours);
    const ux = dx / length, uy = dy / length;
    const angles = relax > 0 ? turns.concat([Math.PI * 3 / 4, -Math.PI * 3 / 4]) : turns;
    for (const angle of angles) {
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const x = unit.x + (ux * cos - uy * sin) * length;
        const y = unit.y + (ux * sin + uy * cos) * length;
        if (!canUse(x, y)) continue;
        let blocked = false;
        for (const other of cache.neighbours) {
            if (other === unit || !active(other) || flying(other)) continue;
            // 平时要留出身体间距；卡住半秒以上的人只要求不重叠，好让他们先错开。
            const spacing = Math.max(radius(unit) + radius(other) + 1, radius(unit) + radius(other) + GAP - relax);
            const before = Math.hypot(unit.x - other.x, unit.y - other.y);
            const after = Math.hypot(x - other.x, y - other.y);
            // 已有挤压时允许脱离，不允许为了向前走而继续挤进身体。
            if (after < spacing && after < before - 0.001) { blocked = true; break; }
        }
        if (!blocked) return { x, y };
    }
    return { x: unit.x, y: unit.y };
}

/** 最近的一个身体（不含自己），供卡住时选让路方向。 */
export function nearestCrowdNeighbour(world, unit, maxDistance) {
    const cache = caches.get(world);
    if (!cache) return null;
    cache.hash.queryRadius(unit.x, unit.y, maxDistance, cache.neighbours);
    let best = null, bestD = maxDistance;
    for (const other of cache.neighbours) {
        if (other === unit || !active(other) || flying(other) !== flying(unit)) continue;
        const d = Math.hypot(unit.x - other.x, unit.y - other.y);
        if (d < bestD) { bestD = d; best = other; }
    }
    return best ? { x: best.x, y: best.y, distance: bestD } : null;
}

function clearOffset(world, unit, dx, dy, canWalk) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
    for (let i = 1; i <= steps; i++) {
        // 把身体一起交给通行判定：会水的兵种在自己的深水里不算非法站位。
        if (!canWalk(world, unit.x + dx * i / steps, unit.y + dy * i / steps, unit)) return false;
    }
    return true;
}
function displace(world, unit, dx, dy, canWalk) {
    if (unit.immovable) return { x: 0, y: 0 };
    if (Math.abs(dx) + Math.abs(dy) < 0.0001) return { x: 0, y: 0 };
    // 完整偏移受阻时沿可走轴滑动，而不是把单位推入水面/建筑。
    if (clearOffset(world, unit, dx, dy, canWalk)) {
        unit.x += dx; unit.y += dy; return { x: dx, y: dy };
    }
    if (Math.abs(dx) > 0.0001 && clearOffset(world, unit, dx, 0, canWalk)) {
        unit.x += dx; return { x: dx, y: 0 };
    }
    if (Math.abs(dy) > 0.0001 && clearOffset(world, unit, 0, dy, canWalk)) {
        unit.y += dy; return { x: 0, y: dy };
    }
    return { x: 0, y: 0 };
}
function zeroNormal(a, b) {
    const text = String(a.id) + '/' + String(b.id);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    const angle = (hash >>> 0) / 4294967296 * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle) };
}

/** 移动与战斗更新之后纠正剩余重叠；不改生命、伤害、编制或胜负。 */
export function resolveCampaignCrowd(world, canWalk) {
    const cache = getCache(world);
    let corrections = 0;
    for (let pass = 0; pass < PASSES; pass++) {
        rebuild(world, cache);
        let changed = false;
        let maxPairPenetration = 0;
        for (let i = 0; i < cache.bodies.length; i++) {
            const a = cache.bodies[i];
            // 断桥中的非法站位继续由原退岸逻辑负责，不借推挤开放深水；飞行兵不受地形约束。
            if (!flying(a) && !canWalk(world, a.x, a.y, a)) continue;
            cache.hash.queryRadius(a.x, a.y, radius(a) + cache.maxRadius + GAP + 8, cache.neighbours);
            for (const b of cache.neighbours) {
                if (cache.order.get(b) <= i || flying(a) !== flying(b) || (!flying(b) && !canWalk(world, b.x, b.y, b))) continue;
                const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
                const penetration = radius(a) + radius(b) + GAP - distance;
                maxPairPenetration = Math.max(maxPairPenetration, penetration);
                if (penetration <= 0.01) continue;
                const normal = distance > 0.0001 ? { x: dx / distance, y: dy / distance } : zeroNormal(a, b);
                const push = penetration + 0.01;
                const walkA = flying(a) ? alwaysWalk : canWalk, walkB = flying(b) ? alwaysWalk : canWalk;
                const ma = displace(world, a, -normal.x * push * 0.5, -normal.y * push * 0.5, walkA);
                const mb = displace(world, b, normal.x * push * 0.5, normal.y * push * 0.5, walkB);
                const done = -(ma.x * normal.x + ma.y * normal.y) + mb.x * normal.x + mb.y * normal.y;
                // 靠墙的一方动不了时，把余量交给仍有空位的一方。
                const rest = Math.max(0, push - done);
                const extraA = displace(world, a, -normal.x * rest, -normal.y * rest, walkA);
                const left = Math.max(0, rest + extraA.x * normal.x + extraA.y * normal.y);
                const extraB = displace(world, b, normal.x * left, normal.y * left, walkB);
                if (Math.abs(ma.x) + Math.abs(ma.y) + Math.abs(mb.x) + Math.abs(mb.y) + Math.abs(extraA.x) + Math.abs(extraA.y) + Math.abs(extraB.x) + Math.abs(extraB.y) > 0.0001) {
                    changed = true; corrections++;
                }
            }
        }
        // 密集人群后处理会把前面的邻居再次推近，按实际穿透追加迭代而非固定四轮收口。
        if (!changed || (pass >= 3 && maxPairPenetration < 0.1)) break;
    }
    rebuild(world, cache);
    let overlaps = 0, maxPenetration = 0, invalidBodies = 0;
    for (let i = 0; i < cache.bodies.length; i++) {
        const a = cache.bodies[i];
        if (!a.immovable && !flying(a) && !canWalk(world, a.x, a.y, a)) invalidBodies++;
        cache.hash.queryRadius(a.x, a.y, radius(a) + cache.maxRadius + 8, cache.neighbours);
        for (const b of cache.neighbours) {
            if (cache.order.get(b) <= i || flying(a) !== flying(b)) continue;
            const penetration = radius(a) + radius(b) - Math.hypot(a.x - b.x, a.y - b.y);
            maxPenetration = Math.max(maxPenetration, penetration);
            if (penetration > 0.5) overlaps++;
        }
    }
    const previous = world.crowd ? world.crowd.corrections : 0;
    world.crowd = { bodies: cache.bodies.length, corrections: previous + corrections, overlaps, maxPenetration: Math.max(0, maxPenetration), invalidBodies };
}
