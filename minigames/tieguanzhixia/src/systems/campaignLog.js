// 战役台账/日报事件记录（第二批拆分）。
// 容量口径沿用战役旧值 60，与随机战场 pushLog（8 条）不同，故不与随机共用。
const LOG_LIMIT = 60;

/** 台账与日报共用的真实事件记录：只写已经发生的事实，供面板和结算解释因果。 */
export function logEvent(world, kind, text) {
    if (!world.log) world.log = [];
    world.log.push({ t: Math.max(0, Math.round(world.elapsed || 0)), kind, text });
    if (world.log.length > LOG_LIMIT) world.log.shift();
}

export function lastLogText(world) {
    const list = world.log || [];
    const item = list[list.length - 1];
    return item ? item.t + ' 秒：' + item.text : '没有记录';
}
