// @ts-check
/** 加权流场：从法核反向 Dijkstra 生成每格「到法核的最小代价」，供地面敌人梯度下降寻路。
 * 纯数据 + 弱引用缓存，不写存档；墙代价固定，同时实现「绕墙」与「封死拆墙」。 */
import { clamp } from '../shared/index.js';
import { GRID, N8, worldToCell, cellToWorld, inBounds, cellKey, obstacleCells } from './grid.js';

/** 流场缓存按 run 弱引用，run 回收即释放，不污染存档/结算快照。 */
const flowCache = new WeakMap();

/** 固定最小堆：确定性，不依赖随机数。 */
class MinHeap {
    constructor() { this.a = []; }
    push(item) {
        const a = this.a; a.push(item); let i = a.length - 1;
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (a[p][0] <= a[i][0]) break;
            const t = a[p]; a[p] = a[i]; a[i] = t; i = p;
        }
    }
    pop() {
        const a = this.a; if (!a.length) return null;
        const top = a[0], last = a.pop();
        if (a.length) {
            a[0] = last; let i = 0;
            for (;;) {
                const l = i * 2 + 1, r = l + 1; let s = i;
                if (l < a.length && a[l][0] < a[s][0]) s = l;
                if (r < a.length && a[r][0] < a[s][0]) s = r;
                if (s === i) break;
                const t = a[s]; a[s] = a[i]; a[i] = t; i = s;
            }
        }
        return top;
    }
    get size() { return this.a.length; }
}

export function fortifyConfig(run) {
    return run?.catalogBalance?.fortify || {};
}

/** 墙代价固定（用户决策）：空格=步长，岩石=不可通行，墙=WALL_COST。 */
function wallCostOf(run) {
    const value = Number(fortifyConfig(run).wallCost);
    return Number.isFinite(value) && value > 0 ? value : 30;
}

function computeFlow(run, cfg) {
    const n = cfg.cols * cfg.rows;
    const cost = new Float64Array(n).fill(Infinity);
    const rock = obstacleCells(run, cfg);
    const wallAt = new Set((run.walls || []).filter(w => w.hp > 0).map(w => cellKey(w.gx, w.gy)));
    const coreCell = worldToCell(run.core.x, run.core.y, cfg);
    const gx0 = coreCell ? clamp(coreCell.gx, 0, cfg.cols - 1) : cfg.cols - 1;
    const gy0 = coreCell ? clamp(coreCell.gy, 0, cfg.rows - 1) : Math.floor(cfg.rows / 2);
    const coreIdx = gy0 * cfg.cols + gx0;
    const WALL = wallCostOf(run);
    cost[coreIdx] = 0;
    const heap = new MinHeap();
    heap.push([0, coreIdx]);
    while (heap.size) {
        const [d, idx] = heap.pop();
        if (d > cost[idx] + 1e-9) continue;
        const gx = idx % cfg.cols, gy = (idx / cfg.cols) | 0;
        for (const [dx, dy] of N8) {
            const nx = gx + dx, ny = gy + dy;
            if (!inBounds(nx, ny, cfg)) continue;
            const nk = cellKey(nx, ny);
            if (rock.has(nk)) continue;
            const step = dx !== 0 && dy !== 0 ? Math.SQRT2 : 1;
            const w = wallAt.has(nk) ? WALL : step;
            const nd = d + w;
            const ni = ny * cfg.cols + nx;
            if (nd + 1e-9 < cost[ni]) { cost[ni] = nd; heap.push([nd, ni]); }
        }
    }
    return { cost, rock, wallAt, rev: run.fortifyRev || 0, wallCost: WALL };
}

/** 取得当前流场；布局版本变化时重算，否则复用。 */
export function flowFor(run, cfg = GRID) {
    let cache = flowCache.get(run);
    const rev = run.fortifyRev || 0;
    if (!cache || cache.rev !== rev || cache.cols !== cfg.cols || cache.rows !== cfg.rows) {
        cache = { ...computeFlow(run, cfg), cols: cfg.cols, rows: cfg.rows };
        flowCache.set(run, cache);
    }
    return cache;
}

/** 丢弃缓存（供测试/换局显式清理；run 被 GC 时 WeakMap 自动释放）。 */
export function disposeFlow(run) { flowCache.delete(run); }

/** 查询某世界坐标的梯度下降方向（单位向量）。返回 null 表示不可达/孤岛，调用方回退趋核。 */
export function flowDirection(run, x, y, cfg = GRID) {
    const flow = flowFor(run, cfg);
    const c = worldToCell(x, y, cfg);
    if (!c || !inBounds(c.gx, c.gy, cfg)) return null;
    const gx = c.gx, gy = c.gy;
    const idx = gy * cfg.cols + gx;
    if (!Number.isFinite(flow.cost[idx])) return null;
    let bestCost = flow.cost[idx], best = null;
    for (const [dx, dy] of N8) {
        const nx = gx + dx, ny = gy + dy;
        if (!inBounds(nx, ny, cfg)) continue;
        const ni = ny * cfg.cols + nx;
        if (flow.cost[ni] < bestCost - 1e-9) { bestCost = flow.cost[ni]; best = { gx: nx, gy: ny }; }
    }
    if (!best) {
        // 已到法核格或局部极小：直接趋核。
        const ddx = run.core.x - x, ddy = run.core.y - y;
        const l = Math.hypot(ddx, ddy) || 1;
        return { x: ddx / l, y: ddy / l };
    }
    const target = cellToWorld(best.gx, best.gy, cfg);
    let dx = target.x - x, dy = target.y - y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
}

/** 验收辅助：统计从起点沿流场走到法核的格数（含穿墙折算），用于对比绕墙前后路径长度。 */
export function pathCostAt(run, x, y, cfg = GRID) {
    const flow = flowFor(run, cfg);
    const c = worldToCell(x, y, cfg);
    if (!c || !inBounds(c.gx, c.gy, cfg)) return Infinity;
    return flow.cost[c.gy * cfg.cols + c.gx];
}
