// @ts-check
/** 战场逻辑网格：墙与陷阱专用的格子辅助系统。纯函数，无时钟/随机/DOM。 */
import { clamp } from '../shared/index.js';

/** 网格几何固定由场景画布决定，不随配置漂移，避免格坐标与绘制错位。 */
export const GRID = Object.freeze({
    cell: 40, x0: 40, y0: 120, cols: 46, rows: 22,
    spawnCols: 1, spawnRows: 1
});
/** 8 邻域，顺序固定，保证 Dijkstra 与轻推结果可复现。 */
export const N8 = Object.freeze([
    [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]
]);

/** @param {number} x @param {number} y @param {any} [cfg] */
export function worldToCell(x, y, cfg = GRID) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { gx: Math.floor((x - cfg.x0) / cfg.cell), gy: Math.floor((y - cfg.y0) / cfg.cell) };
}
/** 格心世界坐标 @param {number} gx @param {number} gy @param {any} [cfg] */
export function cellToWorld(gx, gy, cfg = GRID) {
    return { x: cfg.x0 + (gx + 0.5) * cfg.cell, y: cfg.y0 + (gy + 0.5) * cfg.cell };
}
/** @param {number} gx @param {number} gy @param {any} [cfg] */
export function inBounds(gx, gy, cfg = GRID) {
    return Number.isInteger(gx) && Number.isInteger(gy) && gx >= 0 && gy >= 0 && gx < cfg.cols && gy < cfg.rows;
}
/** @param {number} gx @param {number} gy */
export const cellKey = (gx, gy) => `${gx}:${gy}`;

/** 以世界坐标圆盘标记覆盖的格（用格心判定，边界留调节余量）。 */
function discCells(set, x, y, radius, cfg) {
    const c = worldToCell(x, y, cfg);
    if (!c) return;
    const span = Math.ceil(radius / cfg.cell) + 1;
    for (let dy = -span; dy <= span; dy += 1) {
        for (let dx = -span; dx <= span; dx += 1) {
            const gx = c.gx + dx, gy = c.gy + dy;
            if (!inBounds(gx, gy, cfg)) continue;
            const w = cellToWorld(gx, gy, cfg);
            if (Math.hypot(w.x - x, w.y - y) <= radius) set.add(cellKey(gx, gy));
        }
    }
}

/** 导航不可通行格：仅静态岩石（墙单独按代价处理，塔/采集器走既有停步攻击）。 */
export function obstacleCells(run, cfg = GRID) {
    const set = new Set();
    for (const o of run.obstacles || []) {
        if (Number.isFinite(o.x) && Number.isFinite(o.y)) discCells(set, o.x, o.y, (Number(o.radius) || 64) + cfg.cell * 0.25, cfg);
    }
    return set;
}

/** 建造禁止格：出生带 + 岩石 + 法核安全区 + 采集器 + 塔。 */
export function blockedCells(run, cfg = GRID) {
    const set = new Set();
    for (let gy = 0; gy < cfg.rows; gy += 1) {
        for (let c = 0; c < cfg.spawnCols; c += 1) {
            set.add(cellKey(c, gy));
            set.add(cellKey(cfg.cols - 1 - c, gy));
        }
    }
    for (let gx = 0; gx < cfg.cols; gx += 1) {
        for (let r = 0; r < cfg.spawnRows; r += 1) set.add(cellKey(gx, cfg.rows - 1 - r));
    }
    for (const o of run.obstacles || []) {
        if (Number.isFinite(o.x) && Number.isFinite(o.y)) discCells(set, o.x, o.y, (Number(o.radius) || 64) + cfg.cell * 0.35, cfg);
    }
    if (run.core) {
        const c = worldToCell(run.core.x, run.core.y, cfg);
        if (c) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) set.add(cellKey(c.gx + dx, c.gy + dy));
    }
    for (const col of run.collectors || []) if (col.hp > 0) discCells(set, col.x, col.y, 60, cfg);
    for (const t of run.towers || []) if (t.hp > 0) discCells(set, t.x, t.y, 48, cfg);
    return set;
}

/** 布局变更版本号：流场据此判断是否需要重算。 */
export function bumpFortify(run) {
    run.fortifyRev = (Number(run.fortifyRev) || 0) + 1;
    return run.fortifyRev;
}

/** 格子合法性（不含资金/名额，那些由命令层校验）。 */
export function placementCheck(run, gx, gy, cfg = GRID) {
    if (!inBounds(gx, gy, cfg)) return { ok: false, error: 'OUT_OF_GRID', message: '超出可建造网格' };
    if (blockedCells(run, cfg).has(cellKey(gx, gy))) return { ok: false, error: 'CELL_BLOCKED', message: '该格受地形或设施限制，不可建造' };
    if ((run.walls || []).some(w => w.gx === gx && w.gy === gy)) return { ok: false, error: 'WALL_OCCUPIED', message: '该格已有墙壁' };
    if ((run.traps || []).some(t => t.gx === gx && t.gy === gy)) return { ok: false, error: 'TRAP_OCCUPIED', message: '该格已有陷阱' };
    return { ok: true };
}

/** 站在目标格内的存活敌人。 */
export function enemiesOnCell(run, gx, gy, cfg = GRID) {
    const center = cellToWorld(gx, gy, cfg);
    const half = cfg.cell * 0.5;
    return (run.enemies || []).filter(e => e.hp > 0 && !e.dying
        && Math.abs(e.x - center.x) <= half && Math.abs(e.y - center.y) <= half);
}

/** 目标格 8 邻域中可站立的空格。 */
function adjacentFreeCell(run, gx, gy, blocked, cfg) {
    for (const [dx, dy] of N8) {
        const nx = gx + dx, ny = gy + dy;
        if (!inBounds(nx, ny, cfg) || blocked.has(cellKey(nx, ny))) continue;
        if ((run.walls || []).some(w => w.gx === nx && w.gy === ny)) continue;
        return { gx: nx, gy: ny };
    }
    return null;
}

/** 轻推预演（只读）：命令层先据此校验可行性，避免拒绝时产生副作用。 */
export function nudgePlan(run, gx, gy, cfg = GRID) {
    const inside = enemiesOnCell(run, gx, gy, cfg);
    if (!inside.length) return { ok: true, moved: 0, enemies: [], dest: null };
    const free = adjacentFreeCell(run, gx, gy, blockedCells(run, cfg), cfg);
    if (!free) return { ok: false, error: 'NO_FREE_ADJACENT', message: '该格有敌人且无相邻空格可轻推' };
    return { ok: true, moved: inside.length, enemies: inside, dest: cellToWorld(free.gx, free.gy, cfg) };
}

/** 执行轻推：把该格敌人推到预演目标格。调用前须先通过 nudgePlan 校验。 */
export function nudgeEnemiesFromCell(run, gx, gy, cfg = GRID) {
    const plan = nudgePlan(run, gx, gy, cfg);
    if (!plan.ok) return { ...plan, moved: 0 };
    if (!plan.moved) return { ok: true, moved: 0 };
    for (const e of plan.enemies) {
        e.x = clamp(plan.dest.x, 20, 1900); e.y = clamp(plan.dest.y, 120, 1000);
        e.lastX = e.x; e.lastY = e.y; e.stuckTicks = 0;
    }
    return { ok: true, moved: plan.moved };
}
