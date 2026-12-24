// 订单/守备共享内核（Phase 3B，设计 21）：训练队列推进与分点守备合计。
// 训练选兵策略（战役缺口法/随机手动招募+配比游标）与守备调岗入口仍由各模式负责。
import { POINT_GUARD_RULES } from '../config/campaign.js';

const EPS = 1e-9;

/**
 * 推进训练队列并返回完工订单。
 * - slots：本步实际推进的队首订单数（战役受兵营/建造位限制；随机传 queue.length）。
 * - drain:'head'：按 FIFO 仅从队首出队（战役）；'all'：所有已到期订单，自尾向头移除并返回（随机旧顺序）。
 * 不负责生成单位/扣费/退款；调用方拿完工项做 spawn/统计。
 */
export function advanceTrainingQueue(queue, dt, { slots = 1, drain = 'head', eps = EPS } = {}) {
    if (!Array.isArray(queue) || !queue.length || !(dt > 0)) return [];
    const active = Math.max(1, Math.min(queue.length, Math.floor(Number(slots)) || 1));
    for (let i = 0; i < active; i++) {
        queue[i].remaining = (Number(queue[i].remaining) || 0) - dt;
    }
    const finished = [];
    if (drain === 'all') {
        // 与旧随机实现一致：从队尾向队头扫，完工就 splice 并立即返回给调用方结算。
        for (let i = queue.length - 1; i >= 0; i--) {
            if ((Number(queue[i].remaining) || 0) <= eps) finished.push(queue.splice(i, 1)[0]);
        }
        return finished;
    }
    while (queue.length && (Number(queue[0].remaining) || 0) <= eps) finished.push(queue.shift());
    return finished;
}

/**
 * 各分点守备额度合计：与王城守备共用总编制，所以王城额度要给它留位。
 * limitOf(world, kind) 由调用方传入（战役/随机都用 pointGuardLimit），避免 ordersCore 反向 import campaign。
 */
export function postGuardTotal(world, limitOf) {
    return POINT_GUARD_RULES.posts.reduce((sum, post) => {
        const want = Math.max(0, Math.round(Number(world && world.quotas && world.quotas[post.kind]) || 0));
        const limit = typeof limitOf === 'function' ? Number(limitOf(world, post.kind)) || 0 : Infinity;
        return sum + Math.min(want, limit);
    }, 0);
}
