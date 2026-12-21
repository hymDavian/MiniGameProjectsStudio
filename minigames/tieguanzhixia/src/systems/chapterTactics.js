import { chapterTactic, waveTactic } from '../config/chapterTactics.js';
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
export function initializeTactics(world) {
    const rule = chapterTactic(world.levelId), routes = {};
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
    const wave = waveTactic(world.levelId,index);
    world.tactics.waveIndex = index;
    world.tactics.phase = wave.name;
    world.tactics.brief = wave.brief;
    return wave;
}
export function tacticalLane(world, index, slot) {
    const wave = waveTactic(world.levelId,index), lanes=wave.lanes;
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
