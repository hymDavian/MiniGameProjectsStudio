// 经济共享内核（Phase 3B，设计 21）：资源库存/扣费/退款/台账与工人入库的唯一写口。
// 战役与随机战的来源选择、采集秒数、派工策略仍由各模式负责；这里只统一规则相同的账本与入库。
export const RESOURCE_KINDS = ['gold', 'wood', 'stone', 'food'];
export const RESOURCE_NAMES = { gold: '金', wood: '木', stone: '石', food: '粮' };
const RESOURCE_KEYS = { gold: 'Gold', wood: 'Wood', stone: 'Stone', food: 'Food' };
const CARRY_KINDS = RESOURCE_KINDS;

/** 库存唯一读取口：world.resources（随机战 world.supply 是同一对象的别名，旧夹具可回退）。 */
export function stockOf(world) {
    return (world && (world.resources || world.supply)) || {};
}

/** 四项资源是否都够（缺省/非法按 0）。 */
export function affordable(world, cost) {
    const stock = stockOf(world);
    const need = cost || {};
    return RESOURCE_KINDS.every(kind => (Number(stock[kind]) || 0) >= (Number(need[kind]) || 0));
}

/** 还缺哪些资源：['缺金 3','缺木 2']（战役既有口径；随机 costText 另保留原格式）。 */
export function resourceShortage(world, cost) {
    const stock = stockOf(world);
    const need = cost || {};
    const parts = [];
    RESOURCE_KINDS.forEach(kind => {
        const gap = (Number(need[kind]) || 0) - (Number(stock[kind]) || 0);
        if (gap > 0) parts.push('缺' + RESOURCE_NAMES[kind] + ' ' + Math.ceil(gap));
    });
    return parts;
}

export function shortageText(world, cost) {
    return resourceShortage(world, cost).join(' / ');
}

/** 战役花费文案：'3 金 / 2 木'。随机侧 '金 3 木 2' 由 randomBattleOrders.costText 保持。 */
export function costParts(cost) {
    return RESOURCE_KINDS.filter(kind => cost && cost[kind]).map(kind => cost[kind] + ' ' + RESOURCE_NAMES[kind]).join(' / ');
}

/** 只补 spent* 台账（库存扣减在 payResources 里完成）。 */
export function recordSpending(world, cost) {
    const e = world && world.economy;
    if (!e || !cost) return;
    RESOURCE_KINDS.forEach(kind => {
        const add = Number(cost[kind]) || 0;
        if (!add) return;
        const key = 'spent' + RESOURCE_KEYS[kind];
        e[key] = (Number(e[key]) || 0) + add;
    });
}

/** 从唯一库存扣费并记账；调用前必须 affordable。返回原 cost 方便调用方继续用。 */
export function payResources(world, cost) {
    const stock = stockOf(world);
    RESOURCE_KINDS.forEach(kind => {
        const need = Number(cost && cost[kind]) || 0;
        if (!need) return;
        stock[kind] = Math.max(0, (Number(stock[kind]) || 0) - need);
    });
    recordSpending(world, cost);
    return cost;
}

/** 退回库存；recordRefund=true 时同步累计 stats.refunded（随机退单口径；战役旧退单默认不记）。 */
export function refundResources(world, cost, { recordRefund = false } = {}) {
    const stock = stockOf(world);
    RESOURCE_KINDS.forEach(kind => {
        const back = Number(cost && cost[kind]) || 0;
        if (!back) return;
        stock[kind] = (Number(stock[kind]) || 0) + back;
    });
    if (recordRefund && world && world.stats) {
        const refunded = world.stats.refunded || (world.stats.refunded = {});
        RESOURCE_KINDS.forEach(kind => {
            const back = Number(cost && cost[kind]) || 0;
            if (back) refunded[kind] = (Number(refunded[kind]) || 0) + back;
        });
    }
    return cost;
}

/**
 * 工人倒下：只记损耗，不凭空回收/增发资源。
 * 战役传 log:true 与 trees 保留“丢失 N 木”日志和来源树 lostWood；随机不传日志（保持原行为）。
 */
export function recordWorkerCargoLoss(world, worker, { log = false, trees = null } = {}) {
    const e = world && world.economy;
    if (!e || !worker) return;
    e.workerLosses = (Number(e.workerLosses) || 0) + 1;
    const kind = worker.carryKind;
    const amount = Number(worker.carry) || 0;
    if (!(amount > 0)) return;
    if (kind === 'gold') e.lostGold = (Number(e.lostGold) || 0) + amount;
    else if (kind === 'wood') e.lostWood = (Number(e.lostWood) || 0) + amount;
    else if (kind === 'stone') e.lostStone = (Number(e.lostStone) || 0) + amount;
    else if (kind === 'food') e.lostFood = (Number(e.lostFood) || 0) + amount;
    if (kind === 'wood' && Array.isArray(trees)) {
        const source = trees.find(tree => tree && tree.id === worker.carryOriginId);
        if (source) source.lostWood = (Number(source.lostWood) || 0) + amount;
    }
    if (log && world.log) {
        const unitText = { gold: ' 金', wood: ' 木', stone: ' 石', food: ' 粮' }[kind] || '';
        world.log.push({ t: Math.round(world.elapsed || 0), kind: 'loss', text: '工人倒下，丢失 ' + Math.round(amount) + unitText });
        if (world.log.length > 60) world.log.shift();
    }
}

/**
 * 工人载货入库的唯一写口：资源入账 + deliveredX/trips + 可选外矿金 + 交货事件 + 清空携带字段。
 * 来源树/营地等模式特有统计由调用方根据返回的 { kind, amount, origin } 自行处理。
 * @returns {{kind:string, amount:number, origin:string, outer:boolean}|null}
 */
export function deliverCargo(world, worker, { outer = false } = {}) {
    const e = world && world.economy;
    if (!e || !worker) return null;
    const kind = worker.carryKind;
    const amount = Number(worker.carry) || 0;
    const origin = worker.carryOriginId || '';
    // 先清空携带字段：无论入库成功与否都不能重复结算同一批货。
    worker.carry = 0;
    worker.carryKind = '';
    worker.unloadRemaining = 0;
    if (CARRY_KINDS.indexOf(kind) === -1 || !(amount > 0)) {
        worker.carryOriginId = '';
        worker.carrySource = '';
        return null;
    }
    const stock = stockOf(world);
    stock[kind] = (Number(stock[kind]) || 0) + amount;
    if (kind === 'gold') {
        e.deliveredGold = (Number(e.deliveredGold) || 0) + amount;
        e.goldTrips = (Number(e.goldTrips) || 0) + 1;
        if (outer) {
            e.deliveredOuterGold = (Number(e.deliveredOuterGold) || 0) + amount;
            e.outerTrips = (Number(e.outerTrips) || 0) + 1;
        }
    } else if (kind === 'wood') {
        e.deliveredWood = (Number(e.deliveredWood) || 0) + amount;
        e.woodTrips = (Number(e.woodTrips) || 0) + 1;
    } else if (kind === 'stone') {
        e.deliveredStone = (Number(e.deliveredStone) || 0) + amount;
        e.stoneTrips = (Number(e.stoneTrips) || 0) + 1;
    } else {
        e.deliveredFood = (Number(e.deliveredFood) || 0) + amount;
        e.foodTrips = (Number(e.foodTrips) || 0) + 1;
    }
    if (!Array.isArray(e.deliveries)) e.deliveries = [];
    e.deliveries.push({ id: (Number(e.serial) || 0) + 1, kind, amount, sourceId: origin, x: worker.x, y: worker.y, life: 1.4, duration: 1.4 });
    e.serial = (Number(e.serial) || 0) + 1;
    if (e.deliveries.length > 12) e.deliveries.shift();
    worker.carryOriginId = '';
    worker.carrySource = '';
    return { kind, amount, origin, outer: Boolean(outer) };
}
