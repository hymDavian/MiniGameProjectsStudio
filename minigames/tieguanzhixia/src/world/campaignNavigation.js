// 战役单位共用寻路：仍以 Scene Document 的 canStand 和当前水/桥状态为通行真源。
import { canStand } from './sceneMap.js';
import { steerCampaignMove, nearestCrowdNeighbour } from './campaignCrowd.js';
import { CLIFF_RULES, AMPHIBIOUS_RULES, MUD_RULES } from '../config/campaign.js';

const CELL = 40;
const SAMPLE = 8;
const MAX_PLANS_PER_TICK = 3;
// 连续多少次规划都找不到可达路线后，本帧放弃移动，避免反复重算与原地侧身晃动。
const ROUTE_FAIL_LIMIT = 5;
// 卡住半秒以上的单位可以贴近到几乎挨着（只不重叠），不必再留出身体间距。
const GAP_RELAX = 12;
const SIDESTEP_RADII = [28, 44, 60];
const caches = new WeakMap();
const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// 会水的兵种用这一份占位对象去问通行判定（只读 swim 标记，不持单位）。
const SWIMMER = { swim: true };

function inside(zone, x, y) {
    return Boolean(zone) && Math.abs(x - zone.x) <= zone.w / 2 && Math.abs(y - zone.y) <= zone.h / 2;
}
// 逐个比对地形区，不新建闭包：这几条判定每帧要被调上千次。
function anyInside(zones, x, y) {
    if (!zones) return false;
    for (let i = 0; i < zones.length; i++) {
        const zone = zones[i];
        if (zone && Math.abs(x - zone.x) <= zone.w / 2 && Math.abs(y - zone.y) <= zone.h / 2) return true;
    }
    return false;
}
function rawWater(world, x, y) {
    return anyInside(world.terrain.water, x, y);
}
// R5-5：悬崖是绝对阻挡，走路只能走斜坡口；只有带位移的英雄冲锋技能可以翻过一道崖。英雄与部队走路读同一份。
export function campaignCliffAt(world, x, y) {
    if (!world || !world.terrain || !world.terrain.cliff) return false;
    return anyInside(world.terrain.cliff, x, y);
}
// 斜坡：能走，但比平地慢两成，面板与单位移动读同一份倍率。
export function campaignRampAt(world, x, y) {
    if (!world || !world.terrain || !world.terrain.ramp) return false;
    return anyInside(world.terrain.ramp, x, y);
}
// R5-5 绝对阻挡水域（急流）：连会水的兵种也进不去。
export function campaignRushAt(world, x, y) {
    if (!world || !world.terrain || !world.terrain.rush) return false;
    return anyInside(world.terrain.rush, x, y);
}
// 泥沼：可以走，但比平地慢；会水的兵种陆上一样会被泥沼拖慢。
export function campaignMudAt(world, x, y) {
    if (!world || !world.terrain || !world.terrain.mud) return false;
    return anyInside(world.terrain.mud, x, y);
}
export function campaignCanWalk(world, x, y, unit) {
    if (!canStand(world.map, x, y)) return false;
    if (anyInside(world.terrain.cliff, x, y)) return false;
    if (anyInside(world.terrain.rush, x, y)) return false;
    if (!anyInside(world.terrain.water, x, y)) return true;
    const bridge = world.terrain.bridge;
    if (Boolean(bridge && !bridge.broken && inside(bridge, x, y)) || anyInside(world.terrain.ford, x, y)) return true;
    // R5-5 两栖：只有会水的兵种能进深水（汬渡），其余人仍然只能走浅滩或木桥。
    return Boolean(unit && unit.swim);
}
// 深水：既不是浅滩也不是没断的木桥；会水的兵种在这里是汬渡，比浅滩还慢。
export function campaignTreeAt(world, x, y) {
    if (!world || !world.trees || !world.trees.length) return false;
    const pc = world.map && world.map.player && world.map.player.collider;
    const hw = (pc && pc.width ? pc.width : 28) / 2, hh = (pc && pc.height ? pc.height : 24) / 2;
    const px = x + (pc ? (pc.offsetX || 0) : 0), py = y + (pc ? (pc.offsetY || -10) : -10);
    const trees = world.trees;
    for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        if (tree.chopped || !(tree.trunkRadius > 0)) continue;
        const dx = Math.abs(px - tree.x), dy = Math.abs(py - (tree.y - tree.trunkRadius));
        const ex = Math.max(dx - hw, 0), ey = Math.max(dy - hh, 0);
        if (ex * ex + ey * ey < tree.trunkRadius * tree.trunkRadius) return true;
    }
    return false;
}
export function campaignDeepWaterAt(world, x, y) {
    if (!world || !world.terrain || !rawWater(world, x, y) || campaignRushAt(world, x, y)) return false;
    const bridge = world.terrain.bridge;
    if (bridge && !bridge.broken && inside(bridge, x, y)) return false;
    return !anyInside(world.terrain.ford, x, y);
}
function clearSegment(world, ax, ay, bx, by, recovering = false, unit = null) {
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / SAMPLE));
    const bridge = world.terrain.bridge;
    for (let i = 1; i <= count; i++) {
        const x = ax + (bx - ax) * i / count, y = ay + (by - ay) * i / count;
        if (campaignCanWalk(world, x, y, unit)) continue;
        // 仅桥断瞬间已在桥上的单位可以沿原桥面退回原岸；不能借此主动渡深水。
        if (recovering && bridge && bridge.broken && inside(bridge, x, y) && canStand(world.map, x, y)) continue;
        return false;
    }
    return true;
}
/** 贴身 12 像素内按 2 像素细查：整段采样会漏掉紧贴身体的一小条挡路。 */
function clearLip(world, unit, bx, by) {
    const dx = bx - unit.x, dy = by - unit.y, length = Math.hypot(dx, dy);
    if (length < 0.01) return true;
    const reach = Math.min(length, 12);
    const steps = Math.max(1, Math.ceil(reach / 2));
    for (let i = 1; i <= steps; i++) {
        if (!campaignCanWalk(world, unit.x + dx / length * reach * i / steps, unit.y + dy / length * reach * i / steps, unit)) return false;
    }
    return true;
}
function context(world) {
    // 桥断、落石被砸开、建筑被摧毁都会换通行动线：状态一变就换一份寻路缓存。
    const revision = [world.terrain.bridge && world.terrain.bridge.broken ? 1 : 0, world.terrain.rockRevision || 0, world.terrain.treeRevision || 0, world.terrain.structureRevision || 0].join('|');
    let cache = caches.get(world);
    if (!cache || cache.revision !== revision) {
        const cols = Math.ceil(world.map.width / CELL), rows = Math.ceil(world.map.height / CELL);
        cache = { revision, cols, rows, cells: new Uint8Array(cols * rows), swimCells: null, tick: -1, plans: 0 };
        caches.set(world, cache);
    }
    if (cache.tick !== world.elapsed) { cache.tick = world.elapsed; cache.plans = 0; }
    return cache;
}
function point(cache, id) {
    return { x: (id % cache.cols + 0.5) * CELL, y: (Math.floor(id / cache.cols) + 0.5) * CELL };
}
function openCell(world, cache, x, y, swim = false) {
    if (x < 0 || y < 0 || x >= cache.cols || y >= cache.rows) return false;
    const id = y * cache.cols + x;
    // 会水的兵种另外算一份格子：同一格对他们可能是可渡的深水。
    const cells = swim ? (cache.swimCells || (cache.swimCells = new Uint8Array(cache.cols * cache.rows))) : cache.cells;
    if (!cells[id]) {
        const p = point(cache, id);
        cells[id] = campaignCanWalk(world, p.x, p.y, swim ? SWIMMER : null) ? 1 : 2;
    }
    return cells[id] === 1;
}
function heapPush(heap, id, score) {
    let i = heap.ids.length;
    heap.ids.push(id); heap.scores.push(score);
    while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heap.scores[parent] <= score) break;
        heap.ids[i] = heap.ids[parent]; heap.scores[i] = heap.scores[parent]; i = parent;
    }
    heap.ids[i] = id; heap.scores[i] = score;
}
function heapPop(heap) {
    const result = heap.ids[0], id = heap.ids.pop(), score = heap.scores.pop();
    if (heap.ids.length) {
        let i = 0;
        while (i * 2 + 1 < heap.ids.length) {
            let child = i * 2 + 1;
            if (child + 1 < heap.ids.length && heap.scores[child + 1] < heap.scores[child]) child++;
            if (heap.scores[child] >= score) break;
            heap.ids[i] = heap.ids[child]; heap.scores[i] = heap.scores[child]; i = child;
        }
        heap.ids[i] = id; heap.scores[i] = score;
    }
    return result;
}
function plan(world, cache, unit, tx, ty, range) {
    const swim = Boolean(unit.swim);
    const distance = Math.hypot(tx - unit.x, ty - unit.y);
    const stop = Math.max(0, range - 4);
    const gx = tx - (tx - unit.x) / distance * stop;
    const gy = ty - (ty - unit.y) / distance * stop;
    if (clearSegment(world, unit.x, unit.y, gx, gy, false, unit)) return [{ x: gx, y: gy }];

    // 起点接到实际可达的格中心，不把被建筑挡住的中心当成可走起点。
    let start = -1, nearest = Infinity;
    const sx = Math.floor(unit.x / CELL), sy = Math.floor(unit.y / CELL);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (!openCell(world, cache, sx + dx, sy + dy, swim)) continue;
        const id = (sy + dy) * cache.cols + sx + dx, p = point(cache, id);
        const d = Math.hypot(unit.x - p.x, unit.y - p.y);
        if (d < nearest && clearSegment(world, unit.x, unit.y, p.x, p.y, false, unit)) { start = id; nearest = d; }
    }
    if (start < 0) return [];
    const cols = cache.cols, size = cache.cells.length;
    // 复用同一份搜索缓冲：不必每次规划都新开几万个格子的数组，减少卡顿与内存抖动。
    let buf = cache.buffer;
    if (!buf || buf.size !== size) buf = cache.buffer = { size, costs: new Float64Array(size), parents: new Int32Array(size), closed: new Uint8Array(size), heap: { ids: [], scores: [] } };
    const costs = buf.costs, parents = buf.parents, closed = buf.closed, heap = buf.heap;
    costs.fill(Infinity); parents.fill(-1); closed.fill(0);
    heap.ids.length = 0; heap.scores.length = 0;
    const goal = Math.max(24, stop);
    costs[start] = 0;
    heapPush(heap, start, Math.max(0, Math.hypot(tx - (start % cols + 0.5) * CELL, ty - (Math.floor(start / cols) + 0.5) * CELL) - stop));
    let finish = -1;
    while (heap.ids.length) {
        const id = heapPop(heap);
        if (closed[id]) continue;
        closed[id] = 1;
        const x = id % cols, y = Math.floor(id / cols);
        const px = (x + 0.5) * CELL, py = (y + 0.5) * CELL;
        if (Math.hypot(tx - px, ty - py) <= goal) { finish = id; break; }
        for (let k = 0; k < neighbours.length; k++) {
            const offset = neighbours[k];
            const nx = x + offset[0], ny = y + offset[1];
            if (!openCell(world, cache, nx, ny, swim)) continue;
            // 对角不能从建筑/深水的两个阻挡角之间挤过去。
            if (offset[0] && offset[1] && (!openCell(world, cache, x + offset[0], y, swim) || !openCell(world, cache, x, y + offset[1], swim))) continue;
            const next = ny * cols + nx;
            if (closed[next]) continue;
            const qx = (nx + 0.5) * CELL, qy = (ny + 0.5) * CELL;
            if (!clearSegment(world, px, py, qx, qy, false, unit)) continue;
            // 泥沼格算贵一点，寻路才会宁绕一点也不想白白泡在泥里。
            const cost = costs[id] + Math.hypot(qx - px, qy - py) * (campaignMudAt(world, qx, qy) ? 1.4 : 1);
            if (cost >= costs[next]) continue;
            costs[next] = cost; parents[next] = id; heapPush(heap, next, cost + Math.max(0, Math.hypot(tx - qx, ty - qy) - stop));
        }
    }
    if (finish < 0) return [];
    const route = [];
    for (let id = finish; id !== -1; id = parents[id]) route.push(point(cache, id));
    route.reverse();
    return route;
}
function retreatFromBrokenBridge(world, unit, budget) {
    const bridge = world.terrain.bridge;
    if (!bridge || !bridge.broken || !inside(bridge, unit.x, unit.y)) return 0;
    let shore = unit.navigationShore;
    const waterAtUnit = world.terrain.water.find(zone => inside(zone, unit.x, unit.y));
    if (shore && waterAtUnit) {
        // 原进桥路线可能拐弯：沿桥的跨河轴回原岸，不能直连一个斜对角旧岸点。
        const vertical = waterAtUnit.w < waterAtUnit.h;
        const side = (vertical ? shore.x < waterAtUnit.x : shore.y < waterAtUnit.y) ? -1 : 1;
        shore = vertical
            ? { x: waterAtUnit.x + side * (waterAtUnit.w / 2 + CELL), y: unit.y }
            : { x: unit.x, y: waterAtUnit.y + side * (waterAtUnit.h / 2 + CELL) };
    }
    if (!shore) {
        const water = world.terrain.water.find(zone => inside(zone, unit.x, unit.y));
        if (!water) return 0;
        const choices = water.w < water.h
            ? [{ x: water.x - water.w / 2 - CELL, y: unit.y }, { x: water.x + water.w / 2 + CELL, y: unit.y }]
            : [{ x: unit.x, y: water.y - water.h / 2 - CELL }, { x: unit.x, y: water.y + water.h / 2 + CELL }];
        choices.sort((a, b) => Math.hypot(a.x - unit.x, a.y - unit.y) - Math.hypot(b.x - unit.x, b.y - unit.y));
        shore = choices.find(p => campaignCanWalk(world, p.x, p.y, unit) && clearSegment(world, unit.x, unit.y, p.x, p.y, true, unit));
    }
    if (!shore) return 0;
    const distance = Math.hypot(shore.x - unit.x, shore.y - unit.y);
    const scale = Math.min(1, budget / Math.max(distance, 0.001));
    const x = unit.x + (shore.x - unit.x) * scale, y = unit.y + (shore.y - unit.y) * scale;
    if (!clearSegment(world, unit.x, unit.y, x, y, true, unit)) return 0;
    unit.x = x; unit.y = y; unit.navigationRoute = null;
    return distance * scale;
}

// 从真实位置记录两岸通行，供只读验收观察；不改变路线、目标或胜负。
function recordCrossing(world, unit) {
    const water = world.terrain.water[0];
    if (!water || unit.kind === 'worker' || !world.stats) return;
    if (rawWater(world, unit.x, unit.y) && world.terrain.ford.some(zone => inside(zone, unit.x, unit.y))) unit.navigationUsedFord = true;
    const coordinate = water.w < water.h ? unit.x : unit.y;
    const centre = water.w < water.h ? water.x : water.y;
    const half = (water.w < water.h ? water.w : water.h) / 2;
    const bank = coordinate < centre - half ? -1 : coordinate > centre + half ? 1 : 0;
    if (!bank) return;
    if (unit.navigationBank && unit.navigationBank !== bank) {
        const side = unit.external ? 'enemyCrossings' : 'allyCrossings';
        world.stats[side] = (world.stats[side] || 0) + 1;
        if (unit.navigationUsedFord) {
            const ford = unit.external ? 'enemyFordCrossings' : 'allyFordCrossings';
            world.stats[ford] = (world.stats[ford] || 0) + 1;
        }
    }
    unit.navigationBank = bank; unit.navigationUsedFord = false;
}

/** 被建筑或边界卡住时沿最近空地挪出来，避免单位永久冻结在原位。 */
function escapeToWalkable(world, unit, budget) {
    let best = null, bestD = Infinity;
    for (let r = 24; r <= 240; r += 24) {
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2;
            const x = unit.x + Math.cos(a) * r, y = unit.y + Math.sin(a) * r;
            if (!campaignCanWalk(world, x, y, unit)) continue;
            const d = Math.hypot(x - unit.x, y - unit.y);
            if (d < bestD) { bestD = d; best = { x, y }; }
            break;
        }
        if (best) break;
    }
    if (!best) return 0;
    const distance = Math.hypot(best.x - unit.x, best.y - unit.y);
    const scale = Math.min(1, budget / Math.max(distance, 0.001));
    unit.x = unit.x + (best.x - unit.x) * scale;
    unit.y = unit.y + (best.y - unit.y) * scale;
    unit.navigationRoute = null;
    return distance * scale;
}

/** 每个单位缓存完整路线。目标格/桥状态变化或路径受阻才重算，不把桥中心当作终点。 */
// 工人与飞行兵不做地形碰撞：不看地图碰撞体、水面和人群，直线走向目标，不会卡在墙边或人堆里。
function glideUnit(world, unit, tx, ty, speed, dt, range) {
    const stop = Math.max(0, range);
    const distance = Math.hypot(tx - unit.x, ty - unit.y);
    if (distance <= Math.max(stop, 0.01)) return 0;
    const travel = Math.min(speed * dt, distance - stop);
    if (!(travel > 0)) return 0;
    unit.facing = { x: (tx - unit.x) / distance, y: (ty - unit.y) / distance };
    unit.x += unit.facing.x * travel;
    unit.y += unit.facing.y * travel;
    unit.navigationRoute = null;
    unit.navigationBlocked = false;
    unit.stallTime = 0;
    return travel;
}

function advanceCampaignUnit(world, unit, tx, ty, speed, dt, range = 32) {
    if (dt <= 0) return 0;
    if (unit.kind === 'worker' || unit.flying) return glideUnit(world, unit, tx, ty, speed, dt, range);
    const distance = Math.hypot(tx - unit.x, ty - unit.y);
    recordCrossing(world, unit);
    const shallow = rawWater(world, unit.x, unit.y) && world.terrain.ford.some(zone => inside(zone, unit.x, unit.y));
    // 浅滩与斜坡都吃力：浅滩 70%，上坡 80%；会水的兵种进深水是汬渡，只走 45%。
    const ramp = campaignRampAt(world, unit.x, unit.y);
    const relicFord = shallow && world.bonus && world.bonus.fordRelic && ['shield','rider','wader'].indexOf(unit.kind) !== -1;
    let mul = shallow ? (relicFord ? 1 : 0.7) : ramp ? CLIFF_RULES.rampSpeed : 1;
    if (mul === 1 && campaignMudAt(world, unit.x, unit.y)) mul = MUD_RULES.speedMul;
    if (mul === 1 && unit.swim && campaignDeepWaterAt(world, unit.x, unit.y)) mul = AMPHIBIOUS_RULES.deepSpeed;
    let budget = speed * dt * mul;
    if (!campaignCanWalk(world, unit.x, unit.y, unit)) {
        const moved = retreatFromBrokenBridge(world, unit, budget);
        if (moved > 0) return moved;
        return escapeToWalkable(world, unit, budget);
    }
    if (distance <= range) return 0;
    if (!rawWater(world, unit.x, unit.y)) unit.navigationShore = { x: unit.x, y: unit.y };
    const cache = context(world);
    const key = Math.floor(tx / CELL) + ':' + Math.floor(ty / CELL) + ':' + range + ':' + cache.revision;
    let route = unit.navigationRoute;
    if (!route || route.key !== key || (route.points.length && route.cursor >= route.points.length) || (!route.points.length && world.elapsed >= route.retryAt)) {
        if (route && route.key !== key) unit.routeFailStreak = 0;
        if (cache.plans >= MAX_PLANS_PER_TICK) return 0;
        cache.plans++;
        route = { key, points: plan(world, cache, unit, tx, ty, range), cursor: 0, retryAt: world.elapsed + 1 };
        unit.navigationRoute = route;
    }
    unit.navigationBlocked = !route.points.length;
    // 连续失败达到上限：本帧放弃移动，stallTime 交给上层判定是否停下待命。
    if (route.points.length) unit.routeFailStreak = 0;
    else unit.routeFailStreak = (unit.routeFailStreak || 0) + 1;
    if ((unit.routeFailStreak || 0) >= ROUTE_FAIL_LIMIT) return 0;
    let travelled = 0;
    const wasCrowded = unit.navigationCrowded;
    unit.navigationCrowded = false;
    for (let i = 0; i < 8 && route.cursor < route.points.length && budget > 0; i++) {
        const p = route.points[route.cursor];
        // 被别的身体占住的中间格不要求踩到中心：只在地形全段可走时接下一个点。
        // 否则侧让后仍会绕着被占据的路径点打转。
        if ((wasCrowded || unit.navigationCrowded) && route.cursor + 1 < route.points.length && Math.hypot(p.x - unit.x, p.y - unit.y) <= Math.max(CELL, (unit.radius || 10) * 2 + 4)) {
            const following = route.points[route.cursor + 1];
            // 跳路点前先按 2 像素细查贴身的一小段：8 像素采样会漏掉紧贴身体的一小条挡路，
            // 否则会出现「每帧都跳过、每帧都迈不动」的死循环（单位就停在岩角不动）。
            if (clearSegment(world, unit.x, unit.y, following.x, following.y, false, unit) && clearLip(world, unit, following.x, following.y)) { route.cursor++; continue; }
        }
        const dx = p.x - unit.x, dy = p.y - unit.y, length = Math.hypot(dx, dy);
        if (length < 0.01) { route.cursor++; continue; }
        const step = Math.min(length, budget), ux = dx / length, uy = dy / length;
        const nx = unit.x + ux * step, ny = unit.y + uy * step;
        if (!clearSegment(world, unit.x, unit.y, nx, ny, false, unit)) { unit.navigationRoute = null; unit.navigationBlocked = true; break; }
        const relax = unit.stallTime > 0.35 ? GAP_RELAX : 0;
        const next = steerCampaignMove(world, unit, nx, ny, (x, y) => clearSegment(world, unit.x, unit.y, x, y, false, unit), relax);
        const actualX = next.x - unit.x, actualY = next.y - unit.y;
        const actualStep = Math.hypot(actualX, actualY);
        if (actualStep < 0.0001) { unit.navigationCrowded = true; break; }
        unit.x = next.x; unit.y = next.y;
        unit.facing = { x: actualX / actualStep, y: actualY / actualStep };
        travelled += actualStep; budget -= actualStep;
        if (Math.hypot(p.x - unit.x, p.y - unit.y) < 0.01) route.cursor++;
        // 侧身让路不代表抵达原路径点，也不在同一子步反复左右试探。
        if (Math.abs(actualX - ux * step) + Math.abs(actualY - uy * step) > 0.001) { unit.navigationCrowded = true; break; }
    }
    // 挤住或卡在岩角一米多没挪动：先朝空的一侧让一步，再重新算路线，避免两队人互相等死。
    if (unit.stallTime > 1.2 && world.elapsed >= (unit.sidestepAt || 0) + 0.6) {
        const moved = sidestepFromCrowd(world, unit, budget > 0 ? budget : speed * dt);
        if (moved > 0) {
            travelled += moved;
            unit.sidestepAt = world.elapsed;
            unit.navigationRoute = null;
            unit.navigationCrowded = false;
        }
    }
    if (!rawWater(world, unit.x, unit.y)) unit.navigationShore = { x: unit.x, y: unit.y };
    recordCrossing(world, unit);
    return travelled;
}

/** 卡住时朝远离最近身体的一侧让一步：只走能站、整段可走的位置，不改目标。 */
function sidestepFromCrowd(world, unit, budget) {
    const other = nearestCrowdNeighbour(world, unit, 80);
    let best = null, bestScore = -Infinity;
    for (const r of SIDESTEP_RADII) {
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2;
            const x = unit.x + Math.cos(a) * r, y = unit.y + Math.sin(a) * r;
            if (!campaignCanWalk(world, x, y, unit) || !clearSegment(world, unit.x, unit.y, x, y, false, unit)) continue;
            let score = -r * 0.5;
            if (other) score += Math.hypot(x - other.x, y - other.y);
            if (score > bestScore) { bestScore = score; best = { x, y }; }
        }
        if (best) break;
    }
    if (!best) return 0;
    const dx = best.x - unit.x, dy = best.y - unit.y, length = Math.hypot(dx, dy);
    if (length < 0.01) return 0;
    const step = Math.min(length, budget);
    const nx = unit.x + dx / length * step, ny = unit.y + dy / length * step;
    if (!clearSegment(world, unit.x, unit.y, nx, ny, false, unit)) return 0;
    const next = steerCampaignMove(world, unit, nx, ny, (x, y) => clearSegment(world, unit.x, unit.y, x, y, false, unit), GAP_RELAX);
    const moved = Math.hypot(next.x - unit.x, next.y - unit.y);
    if (moved < 0.0001) return 0;
    unit.facing = { x: (next.x - unit.x) / moved, y: (next.y - unit.y) / moved };
    unit.x = next.x; unit.y = next.y;
    return moved;
}

/** 该走却一步没挪时累计卡住时间，供绕行兜底和面板读数用；挪动过就清零。 */
export function moveCampaignUnit(world, unit, tx, ty, speed, dt, range = 32) {
    const before = Math.hypot(tx - unit.x, ty - unit.y);
    // 敌方技能减速统一在移动入口生效：英雄走 heroMove，友军/带队官/雇佣兵/敌军都走这里；
    // 工人不会被打上 slowMul（未定义按 1），不受影响。
    const slowMul = Number(unit.slowMul) > 0 ? Number(unit.slowMul) : 1;
    const travelled = advanceCampaignUnit(world, unit, tx, ty, speed * slowMul, dt, range);
    if (travelled > 0.01 || before <= range) unit.stallTime = 0;
    else unit.stallTime = (unit.stallTime || 0) + dt;
    return travelled;
}
