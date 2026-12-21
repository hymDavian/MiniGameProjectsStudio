// @ts-check
/** 墙壁纯逻辑：建造/拆除命令。沿用 defense 的权限、扣费、台账契约。 */
import { emit, reject } from '../shared/index.js';
import {
    commandPermission, temporaryCost, paymentCheck, pay, wallet, TEMP_RESOURCES
} from '../defense/state.js';
import { GRID, cellToWorld, worldToCell, placementCheck, nudgePlan, nudgeEnemiesFromCell, bumpFortify } from './grid.js';
import { fortifyConfig } from './flow.js';

function wallConfig(catalog) {
    return catalog?.balance?.fortify?.wall || {};
}
function wallLimit(catalog) {
    const value = Number(wallConfig(catalog).limit);
    return Number.isFinite(value) && value >= 0 ? value : 24;
}

/** 命令落点：优先格坐标 gx/gy，否则用世界坐标 x/y 换算。 */
function resolveCell(run, payload, cfg = GRID) {
    if (Number.isInteger(payload?.gx) && Number.isInteger(payload?.gy)) return { ok: true, gx: payload.gx, gy: payload.gy };
    if (Number.isFinite(payload?.x) && Number.isFinite(payload?.y)) {
        const c = worldToCell(payload.x, payload.y, cfg);
        if (c) return { ok: true, gx: c.gx, gy: c.gy };
    }
    return reject('INVALID_CELL', '墙壁落点坐标不合法');
}

/** @param {any} run @param {any} payload @param {any} catalog */
export function buildWall(run, payload, catalog) {
    const permission = commandPermission(run);
    if (!permission.ok) return permission;
    const cell = resolveCell(run, payload);
    if (!cell.ok) return cell;
    const placement = placementCheck(run, cell.gx, cell.gy);
    if (!placement.ok) return placement;
    if (!Array.isArray(run.walls)) run.walls = [];
    if (run.walls.length >= wallLimit(catalog)) return reject('WALL_LIMIT_REACHED', '本趟墙壁数量已达上限');
    // 造价校验（拒绝不产生副作用）
    const rawCost = wallConfig(catalog).cost || {};
    const cost = temporaryCost(rawCost);
    if (cost === null) return reject('INVALID_WALL_COST', '墙壁造价配置不合法');
    const payment = paymentCheck(run, cost);
    if (!payment.ok) return payment;
    // 压格轻推预演：先确认可行，再扣费落墙
    const plan = nudgePlan(run, cell.gx, cell.gy);
    if (!plan.ok) return { ok: false, error: plan.error, message: plan.message };
    const cfg = wallConfig(catalog);
    const maxHp = Number(cfg.maxHp) > 0 ? Number(cfg.maxHp) : 180;
    const center = cellToWorld(cell.gx, cell.gy);
    const seq = (Number(run.fortifySeq) || 0) + 1;
    run.fortifySeq = seq;
    const wall = {
        id: `wall:${cell.gx}:${cell.gy}:${seq}`, kind: 'wall',
        gx: cell.gx, gy: cell.gy, x: center.x, y: center.y,
        hp: maxHp, maxHp, blockerRadius: Number(cfg.blockerRadius) > 0 ? Number(cfg.blockerRadius) : 34,
        cost: { ...cost }, hitTick: -1, built: true
    };
    pay(run, cost);
    nudgeEnemiesFromCell(run, cell.gx, cell.gy);
    run.walls.push(wall);
    bumpFortify(run);
    emit(run, 'WallBuilt', { wallId: wall.id, gx: cell.gx, gy: cell.gy });
    return { ok: true, wallId: wall.id };
}

/** 仅备战期可主动拆除，返还 50% 造价。 */
export function removeWall(run, payload, catalog) {
    const permission = commandPermission(run);
    if (!permission.ok) return permission;
    if (run.phase !== 'prepare') return reject('INVALID_PHASE', '仅备战期可拆除墙壁');
    const walls = Array.isArray(run.walls) ? run.walls : [];
    const wall = walls.find(w => w.id === payload?.wallId);
    if (!wall) return reject('WALL_NOT_FOUND', '未找到目标墙壁');
    const rate = Number(wallConfig(catalog).refundRate);
    const refundRate = Number.isFinite(rate) && rate >= 0 && rate <= 1 ? rate : 0.5;
    const money = wallet(run);
    if (!money) return reject('INVALID_WALLET', '缺少局内临时材料');
    for (const key of TEMP_RESOURCES) {
        const amount = Math.floor((wall.cost?.[key] ?? 0) * refundRate);
        if (!Number.isSafeInteger((money[key] ?? 0) + amount)) return reject('INVALID_WALLET', '拆墙返还超出材料范围');
    }
    for (const key of TEMP_RESOURCES) {
        const amount = Math.floor((wall.cost?.[key] ?? 0) * refundRate);
        if (amount) money[key] = (money[key] ?? 0) + amount;
    }
    walls.splice(walls.indexOf(wall), 1);
    bumpFortify(run);
    emit(run, 'WallRemoved', { wallId: wall.id });
    return { ok: true, wallId: wall.id };
}

/** 墙壁被摧毁时的回调：从集合移除并标记流场重算。供战斗层调用。 */
export function onWallDestroyed(run, wall) {
    const walls = Array.isArray(run.walls) ? run.walls : [];
    const idx = walls.indexOf(wall);
    if (idx < 0) return false;
    walls.splice(idx, 1);
    bumpFortify(run);
    emit(run, 'WallDestroyed', { wallId: wall.id, gx: wall.gx, gy: wall.gy });
    return true;
}
