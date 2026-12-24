// 工人运输-卸货-入库状态机（Phase 3B，设计 21）。
// 只合并“载货 → 到卸货点 → 卸货 → 入库”的公共段；来源选择、采集秒数、储量消耗、派工与招工仍由各模式负责。
import { moveCampaignUnit } from '../world/campaignNavigation.js';
import { deliverCargo } from './economyCore.js';

/**
 * 推进一个载货工人的 haul/unload/deposit 状态。
 * 选项：
 *  - deliveryPoint(): {x,y}|null（必需）
 *  - arrive / stop：到点判定与移动停靠距离（战役 36/24，随机 34/22）
 *  - assignDeliveryPoint：是否把卸货点写回 worker.deliveryPoint（战役旧行为）
 *  - markMovingOnHaul：移动时是否写 worker.moving=true（随机旧行为；战役不写）
 *  - resetUnloadOnHaul：出发卸货时是否清 unloadRemaining（战役旧行为）
 *  - outer: boolean|((worker)=>boolean)：是否外矿金（随机 point-* / 战役 carrySource==='outer'）
 *  - onNoDeliveryPoint() / onHaulMoved({beforeX,beforeY,moved}) / onDeposited(info)
 * @returns {'no-point'|'haul'|'unload'|'deposited'|''}
 */
export function stepWorkerCargo(world, worker, dt, options = {}) {
    if (!world || !worker || !(Number(worker.carry) > 0) || !(dt > 0)) return '';
    const e = world.economy || {};
    const point = typeof options.deliveryPoint === 'function' ? options.deliveryPoint() : null;
    if (!point) {
        if (typeof options.onNoDeliveryPoint === 'function') options.onNoDeliveryPoint();
        return 'no-point';
    }
    if (options.assignDeliveryPoint) worker.deliveryPoint = point;
    const arrive = Number.isFinite(Number(options.arrive)) ? Number(options.arrive) : 34;
    const gap = Math.hypot(worker.x - point.x, worker.y - point.y);
    if (gap > arrive) {
        worker.state = 'haul';
        worker.workProgress = 1;
        if (options.resetUnloadOnHaul) worker.unloadRemaining = 0;
        if (options.markMovingOnHaul) worker.moving = true;
        const beforeX = worker.x, beforeY = worker.y;
        const stop = Number.isFinite(Number(options.stop)) ? Number(options.stop) : 22;
        moveCampaignUnit(world, worker, point.x, point.y, worker.speed, dt, stop);
        if (typeof options.onHaulMoved === 'function') {
            options.onHaulMoved({ beforeX, beforeY, moved: Math.hypot(worker.x - beforeX, worker.y - beforeY) });
        }
        return 'haul';
    }
    worker.moving = false;
    const unloadSeconds = Number(options.unloadSeconds) > 0
        ? Number(options.unloadSeconds)
        : (Number(e.config && e.config.unloadSeconds) || 0.75);
    if (worker.state !== 'unload') {
        worker.state = 'unload';
        worker.unloadRemaining = unloadSeconds;
    }
    worker.unloadRemaining = Math.max(0, (Number(worker.unloadRemaining) || 0) - dt);
    worker.workProgress = 1 - worker.unloadRemaining / unloadSeconds;
    if (worker.unloadRemaining > 0) return 'unload';
    const outer = typeof options.outer === 'function' ? Boolean(options.outer(worker)) : Boolean(options.outer);
    const delivered = deliverCargo(world, worker, { outer });
    if (typeof options.onDeposited === 'function') options.onDeposited(delivered);
    return 'deposited';
}
