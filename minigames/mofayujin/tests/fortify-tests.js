// 防御工事规则测试：网格换算、格子合法性、加权流场（绕墙/封死拆墙/墙毁改向）。
import {
    GRID, worldToCell, cellToWorld, inBounds, cellKey,
    blockedCells, placementCheck, enemiesOnCell, nudgeEnemiesFromCell
} from '../src/systems/fortify/grid.js';
import { flowFor, flowDirection, pathCostAt, disposeFlow } from '../src/systems/fortify/flow.js';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const equal = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);

/** 最小 run 夹具：空旷战场，法核在右侧，无岩石。 */
function bareRun(walls = [], obstacles = []) {
    return {
        id: 'test:fortify', tick: 0, fortifyRev: 0,
        core: { x: 1660, y: 560 },
        obstacles: obstacles.map(o => ({ x: o.x, y: o.y, radius: o.radius || 64 })),
        walls, traps: [], towers: [], collectors: [], enemies: [],
        catalogBalance: { fortify: { wallCost: 30 } }
    };
}
function wall(gx, gy, id) {
    const c = cellToWorld(gx, gy);
    return { id: id || `wall:${gx}:${gy}`, kind: 'wall', gx, gy, x: c.x, y: c.y, hp: 180, maxHp: 180, built: true };
}

export function runFortifyTests() {
    const results = [];
    const test = (name, fn) => {
        try { fn(); results.push({ name, ok: true }); }
        catch (error) { results.push({ name, ok: false, error: String(error?.stack || error) }); }
    };

    test('网格坐标换算：世界坐标↔格心互逆', () => {
        const c = cellToWorld(5, 7);
        const back = worldToCell(c.x, c.y);
        equal(back, { gx: 5, gy: 7 }, '格心换算回原格');
        assert(!inBounds(-1, 0) && !inBounds(GRID.cols, 0) && inBounds(0, 0), '边界判定');
        equal(cellKey(3, 9), '3:9', '格键格式');
    });

    test('格子合法性：出生带/法核/岩石禁放，空地可放', () => {
        const run = bareRun([], [{ x: 600, y: 300, radius: 64 }]);
        assert(!placementCheck(run, 0, 5).ok, '左出生带禁放');
        assert(!placementCheck(run, GRID.cols - 1, 5).ok, '右出生带禁放');
        assert(!placementCheck(run, 5, GRID.rows - 1).ok, '底出生带禁放');
        const coreCell = worldToCell(run.core.x, run.core.y);
        assert(!placementCheck(run, coreCell.gx, coreCell.gy).ok, '法核格禁放');
        const rockCell = worldToCell(600, 300);
        assert(!placementCheck(run, rockCell.gx, rockCell.gy).ok, '岩石格禁放');
        assert(placementCheck(run, 20, 10).ok, '空地可放');
    });

    test('敌人轻推：压格放置把敌人推到相邻空格，无空格则拒绝', () => {
        const run = bareRun();
        const c = cellToWorld(20, 10);
        run.enemies = [{ id: 'e:1', x: c.x, y: c.y, hp: 10, dying: false, stuckTicks: 3, lastX: c.x, lastY: c.y }];
        equal(enemiesOnCell(run, 20, 10).length, 1, '敌人在目标格内');
        const pushed = nudgeEnemiesFromCell(run, 20, 10);
        assert(pushed.ok && pushed.moved === 1, '成功轻推');
        assert(!(Math.abs(run.enemies[0].x - c.x) <= GRID.cell * 0.5 && Math.abs(run.enemies[0].y - c.y) <= GRID.cell * 0.5), '敌人已被推出目标格');
    });

    test('流场基础：无墙时趋核，代价随距离递减', () => {
        const run = bareRun();
        const flow = flowFor(run);
        assert(Number.isFinite(flow.cost[0]), '流场覆盖全网格');
        const near = pathCostAt(run, 1400, 560);
        const far = pathCostAt(run, 200, 560);
        assert(near < far, '靠近法核代价更低');
        const dir = flowDirection(run, 500, 560);
        assert(dir && dir.x > 0, '方向指向右侧法核');
        disposeFlow(run);
    });

    test('流场绕墙：中间隔一堵墙但上下有空路，方向偏离直线', () => {
        const run = bareRun();
        // 在 x≈840 竖一列墙，但只封住中间几行，上下留空
        const gx = worldToCell(840, 560).gx;
        const gyMid = worldToCell(560, 560).gy;
        for (let d = -3; d <= 3; d += 1) run.walls.push(wall(gx, gyMid + d));
        run.fortifyRev = 1;
        const dir = flowDirection(run, 700, 560);
        assert(dir && Math.abs(dir.y) > 0.05, `绕墙时方向有纵向分量: ${JSON.stringify(dir)}`);
        disposeFlow(run);
    });

    test('流场封死拆墙：完全封死时方向指向墙（不再绕行）', () => {
        const run = bareRun();
        const gx = worldToCell(840, 560).gx;
        // 整列封死（合法行范围全放墙）
        for (let gy = 1; gy < GRID.rows - 1; gy += 1) run.walls.push(wall(gx, gy));
        run.fortifyRev = 1;
        const dir = flowDirection(run, 700, 560);
        assert(dir && dir.x > 0, `封死时仍朝墙（右）推进: ${JSON.stringify(dir)}`);
        // 墙的代价有限，路径代价可达；移走墙后代价下降
        const before = pathCostAt(run, 700, 560);
        run.walls = []; run.fortifyRev = 2;
        const after = pathCostAt(run, 700, 560);
        assert(after < before, `拆墙后代价下降: ${before} -> ${after}`);
        disposeFlow(run);
    });

    test('流场墙毁改向：布局版本变化触发重算', () => {
        const run = bareRun();
        const c1 = flowFor(run).cost.slice();
        run.walls.push(wall(15, 10)); run.fortifyRev = 1;
        const c2 = flowFor(run).cost;
        let changed = false;
        for (let i = 0; i < c1.length; i += 1) if (Math.abs(c1[i] - c2[i]) > 1e-6) { changed = true; break; }
        assert(changed, '建墙后流场重算');
        disposeFlow(run);
    });

    return { name: 'fortify', results, passed: results.filter(r => r.ok).length, total: results.length };
}
