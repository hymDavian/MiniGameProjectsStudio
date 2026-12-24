// 视线只消费 Scene 派生的树冠与碰撞体；迷雾、锁敌、命中共用，不构建第二份地图。
export function treeBlocksSight(fromX, fromY, toX, toY, trees) {
    const dx = toX - fromX, dy = toY - fromY, len = Math.hypot(dx, dy);
    if (len < 1) return false;
    return trees.some(tree => {
        if (tree.chopped || !(tree.radius > 0)) return false;
        const tx = tree.x - fromX, ty = tree.y - fromY;
        const along = (tx * dx + ty * dy) / len;
        // 端点恰是树心时不让浮点舍入把树判成位于自身前方；树后的目标仍照常遮挡。
        return along > tree.radius * 0.5 && along < len - 0.000001 && Math.abs(tx * dy - ty * dx) / len <= tree.radius;
    });
}
function inside(node, x, y) {
    const c = node.collider, t = node.transform;
    const a = (t.rotation || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    const dx = x - t.x - (c.offsetX || 0) * co + (c.offsetY || 0) * si;
    const dy = y - t.y - (c.offsetX || 0) * si - (c.offsetY || 0) * co;
    if (c.shape === 'circle') return dx * dx + dy * dy < c.radius * c.radius;
    const b = a + (c.rotation || 0) * Math.PI / 180;
    return Math.abs(dx * Math.cos(b) + dy * Math.sin(b)) < c.width / 2 && Math.abs(-dx * Math.sin(b) + dy * Math.cos(b)) < c.height / 2;
}
// 碰撞体的世界轴包围盒：只用于快速排除，真正的命中判定仍走上面的 inside()，结果不变。
const boxes = new WeakMap();
function boxOf(node) {
    let box = boxes.get(node);
    if (box) return box;
    const c = node.collider, t = node.transform;
    const a = (t.rotation || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    const ox = c.offsetX || 0, oy = c.offsetY || 0;
    const cx = t.x + ox * co - oy * si, cy = t.y + ox * si + oy * co;
    let rx, ry;
    if (c.shape === 'circle') { rx = ry = c.radius; }
    else {
        const b = a + (c.rotation || 0) * Math.PI / 180;
        const cb = Math.abs(Math.cos(b)), sb = Math.abs(Math.sin(b));
        rx = c.width / 2 * cb + c.height / 2 * sb;
        ry = c.width / 2 * sb + c.height / 2 * cb;
    }
    box = { minX: cx - rx - 0.5, maxX: cx + rx + 0.5, minY: cy - ry - 0.5, maxY: cy + ry + 0.5 };
    boxes.set(node, box);
    return box;
}
/**
 * 视野源预过滤：只保留 AABB 距 (x,y) 不超过 radius 的视野碰撞体（顺序与 map.colliders 一致；
 * 已提前排除无 collider 与 :trunk 节点，与 campaignLineOfSight 的过滤口径相同）。
 * 长度 ≤ radius 的视线只可能命中这些碰撞体；因此筛掉的一定不会命中，结果与传全量 colliders 完全一致。
 * 供 markFog 等"同一视野源、同一半径内大量目标"的调用方一次筛好复用；不传时 campaignLineOfSight 仍扫全量。
 */
export function nearbyCampaignColliders(world, x, y, radius) {
    const colliders = world && world.map && world.map.colliders || [];
    if (!(radius >= 0) || !Number.isFinite(radius)) return colliders;
    const r2 = radius * radius;
    const out = [];
    for (let n = 0; n < colliders.length; n++) {
        const node = colliders[n];
        if (!node || !node.collider || String(node.id).indexOf(':trunk') !== -1) continue;
        const box = boxOf(node);
        const dx = box.minX > x ? box.minX - x : (x > box.maxX ? x - box.maxX : 0);
        const dy = box.minY > y ? box.minY - y : (y > box.maxY ? y - box.maxY : 0);
        if (dx * dx + dy * dy <= r2) out.push(node);
    }
    return out;
}
function segmentHitsBox(ax, ay, bx, by, box) {
    // 线段与包围盒求交：围盒完全错开时，视线采样点不可能落进这个碰撞体。
    let t0 = 0, t1 = 1;
    const dx = bx - ax;
    if (Math.abs(dx) < 1e-9) {
        if (ax < box.minX || ax > box.maxX) return false;
    } else {
        let ta = (box.minX - ax) / dx, tb = (box.maxX - ax) / dx;
        if (ta > tb) { const swap = ta; ta = tb; tb = swap; }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) return false;
    }
    const dy = by - ay;
    if (Math.abs(dy) < 1e-9) {
        if (ay < box.minY || ay > box.maxY) return false;
    } else {
        let ta = (box.minY - ay) / dy, tb = (box.maxY - ay) / dy;
        if (ta > tb) { const swap = ta; ta = tb; tb = swap; }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) return false;
    }
    return true;
}
export function campaignLineOfSight(world, ax, ay, bx, by, nearby, nearbyColliders) {
    const trees = nearby || (world.trees || []);
    if (treeBlocksSight(ax, ay, bx, by, trees)) return false;
    // nearbyColliders 可选：只接受 nearbyCampaignColliders 的保守子集（见该函数说明），不传即全量。
    const colliders = nearbyColliders || (world.map && world.map.colliders || []);
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
    for (let n = 0; n < colliders.length; n++) {
        const node = colliders[n];
        if (!node.collider || String(node.id).indexOf(':trunk') !== -1) continue;
        // 先做一次纯算术的包围盒预筛：整条视线碰不到这个碰撞体时，逐点判定不可能命中。
        if (!segmentHitsBox(ax, ay, bx, by, boxOf(node))) continue;
        // 自己脚下的建筑或目标建筑不阻断其自身的出手；其它墙体/巨岩照常挡视。
        if (inside(node, ax, ay) || inside(node, bx, by)) continue;
        for (let i = 1; i < steps; i++) if (inside(node, ax + (bx - ax) * i / steps, ay + (by - ay) * i / steps)) return false;
    }
    return true;
}
