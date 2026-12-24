// 波次战术（阶段名/提示/分路）读本族 campaign.tactics；人族原表在 config/chapterTactics.js，由 ironCrown 配置引用。
// 新阵营没配时用通用兜底文案与单路阵型，不套用人族关卡战术。
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const GENERIC_TACTIC = {
    opening: '备战', hint: '本族尚未配置专属波次战术：敌军按关卡波次从主寨/前哨出动，跟随英雄或按军令推进。',
    waves: [{ name: '敌袭', brief: '敌军来袭，守住王城并完成关卡目标。', lanes: [{ squad: 'keep', route: '' }] }],
};
function tacticRule(world) {
    const cfg = world && world.faction && world.faction.config;
    const list = cfg && cfg.campaign && Array.isArray(cfg.campaign.tactics) ? cfg.campaign.tactics : null;
    if (list && list.length) return list.find(item => item.id === world.levelId) || list[0];
    return GENERIC_TACTIC;
}
function waveRule(world, index) {
    const rule = tacticRule(world);
    const waves = Array.isArray(rule.waves) && rule.waves.length ? rule.waves : GENERIC_TACTIC.waves;
    return waves[index] || waves[waves.length - 1];
}
export function initializeTactics(world) {
    const rule = tacticRule(world), routes = {};
    world.map.nodes.forEach(node => {
        const tags = node.gameplay && node.gameplay.tags || [];
        if (!tags.includes('tactics-route')) return;
        const route = tags.find(tag => tag.indexOf('route-') === 0), order = tags.find(tag => /^waypoint-\d+$/.test(tag));
        if (!route || !order) return;
        const key = route.slice(6);
        if (!routes[key]) routes[key] = [];
        routes[key].push({ nodeId:node.id, order:Number(order.slice(9)), x:node.transform.x, y:node.transform.y });
    });
    Object.keys(routes).forEach(key => routes[key].sort((a,b) => a.order-b.order));
    world.tactics = { routes, waveIndex:-1, opening:rule.opening, phase:rule.opening, brief:rule.hint, order:'跟随护卫', text:'' };
    tickTactics(world);
}
export function announceTacticalWave(world, index) {
    const wave = waveRule(world,index);
    world.tactics.waveIndex = index;
    world.tactics.phase = wave.name;
    world.tactics.brief = wave.brief;
    return wave;
}
export function tacticalLane(world, index, slot) {
    const wave = waveRule(world,index), lanes=Array.isArray(wave.lanes)&&wave.lanes.length?wave.lanes:GENERIC_TACTIC.waves[0].lanes;
    return lanes[slot % lanes.length];
}
export function tickTactics(world) {
    const t = world.tactics;
    if (!t) return;
    const command = world.command || {}, target = command.targetId;
    t.order = command.type === 'regroup' ? '回城补给' : command.type === 'attack' ? (target === 'nest' ? '主寨攻坚' : target === 'outpost' ? '前哨推进' : '夺取点位') : command.type === 'defend' ? (target === 'keep' ? '王城驻守' : '点位驻守') : '跟随护卫';
    t.text = '阶段：' + t.phase + ' · ' + t.order;
}
// 追击先交给原视线/锁敌系统；无接敌时才沿本关真实Scene路线行军。
export function tacticalRouteTarget(world, enemy, destination) {
    if (!enemy.waveId || enemy.chasing || !enemy.routeKey || !destination || !destination.ref) return null;
    // 分点未占或失守后直接回到原王城任务，不沿旧分点路线绕远。
    if (enemy.squad.indexOf('flank-') === 0 && destination.ref.kind === 'keep') return null;
    const key = enemy.routeKey === 'bridge' && world.terrain.bridge && world.terrain.bridge.broken ? 'ford' : enemy.routeKey;
    if (enemy.routeCurrent !== key || enemy.routeDestination !== destination.ref.id) {
        enemy.routeCurrent = key; enemy.routeDestination = destination.ref.id; enemy.routeCursor = 0;
    }
    if (distance(enemy,destination) <= (destination.ref.radius || 0) + 170) return null;
    const route = world.tactics.routes[key] || [];
    while (enemy.routeCursor < route.length && distance(enemy,route[enemy.routeCursor]) <= 72) enemy.routeCursor++;
    const point = route[enemy.routeCursor];
    return point ? { kind:'rally', ref:null, x:point.x, y:point.y } : null;
}
