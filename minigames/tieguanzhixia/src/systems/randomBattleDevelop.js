// 随机战场的城主自动发展：三条科技线（军备/城防/民生）自己排队、自己推进，
// 玩家只能改纲领、用国王令插一票或用资源加速。节点名称、成本与工期直接读战役 TECH_LINES 的同一份配置，
// world.develop 的字段名与战役保持一致，界面那套发展读数与台账不用改就能用。
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { TECH_LINES, DEVELOP_PLANS } from '../config/campaign.js';
import { pushLog, costText } from './randomBattleOrders.js';
import { recordBattleSpending } from './randomBattleEconomy.js';

// 三条线的优先序：均衡按已完成数量轮转，其余按纲领固定。
const PLAN_LINES = {
    balanced: ['arms', 'defense', 'economy'],
    military: ['arms', 'defense', 'economy'],
    defense: ['defense', 'arms', 'economy'],
    economy: ['economy', 'arms', 'defense'],
};
const RESOURCE_KINDS = ['gold', 'wood', 'stone', 'food'];

const stockOf = world => world.resources || world.supply || {};
function affordable(world, cost) {
    const stock = stockOf(world);
    return (stock.gold || 0) >= (cost.gold || 0) && (stock.wood || 0) >= (cost.wood || 0)
        && (stock.stone || 0) >= (cost.stone || 0) && (stock.food || 0) >= (cost.food || 0);
}
function pay(world, cost) {
    const stock = stockOf(world);
    RESOURCE_KINDS.forEach(kind => {
        if (cost[kind]) stock[kind] = Math.max(0, (Number(stock[kind]) || 0) - cost[kind]);
    });
    recordBattleSpending(world, cost);
}
function refund(world, cost) {
    const stock = stockOf(world);
    RESOURCE_KINDS.forEach(kind => {
        if (cost[kind]) stock[kind] = (Number(stock[kind]) || 0) + cost[kind];
    });
    if (world.stats) {
        const refunded = world.stats.refunded || (world.stats.refunded = { gold: 0, wood: 0, stone: 0, food: 0 });
        RESOURCE_KINDS.forEach(kind => { if (cost[kind]) refunded[kind] = (refunded[kind] || 0) + cost[kind]; });
    }
}

// 每个科技建成后真正生效的增益（全部落在随机战场已有的数值上，看得见也量得到）。
const EFFECTS = {
    'arms-1': {
        text: '训练时间 ×0.8，出兵更快',
        apply: world => { world.develop.trainMul = (world.develop.trainMul || 1) * 0.8; },
    },
    'arms-wader': {
        text: '招兵费用 ×0.85',
        apply: world => { world.develop.recruitCostMul = (world.develop.recruitCostMul || 1) * 0.85; },
    },
    'arms-stable': {
        text: '部队行军速度 ×1.15',
        apply: world => {
            world.develop.unitSpeedMul = (world.develop.unitSpeedMul || 1) * 1.15;
            world.allies.forEach(unit => { if (unit.alive && unit.kind !== 'worker') unit.speed *= 1.15; });
        },
    },
    'arms-2': {
        text: '部队攻击 +15%',
        apply: world => {
            world.develop.unitAttackMul = (world.develop.unitAttackMul || 1) * 1.15;
            world.allies.forEach(unit => { if (unit.alive && unit.kind !== 'worker') unit.attack *= 1.15; });
        },
    },
    'arms-3': {
        text: '英雄攻击 +12%',
        apply: world => { if (world.combatConfig) world.combatConfig.heroAttack *= 1.12; },
    },
    'defense-1': {
        text: '王城旁免费落成一座箭塔',
        apply: world => { world.develop.freeTower = (world.develop.freeTower || 0) + 1; },
    },
    'defense-2': {
        text: '王城生命 +25%',
        apply: world => {
            const keep = (world.structures || []).find(item => item.team === 'player' && item.kind === 'keep');
            if (!keep) return;
            keep.maxHp = Math.round(keep.maxHp * 1.25);
            keep.hp = Math.min(keep.maxHp, Math.round(keep.hp * 1.25));
        },
    },
    'defense-3': {
        text: '王城附近没敌人时缓慢自修',
        apply: world => { world.develop.keepRepair = true; },
    },
    'economy-1': {
        text: '工人上限 +2',
        apply: world => { if (world.economy) world.economy.config.workerMax += 2; },
    },
    'economy-2': {
        text: '每趟采金 +15%',
        apply: world => {
            const c = world.economy && world.economy.config;
            if (!c) return;
            c.keepLoad = Math.max(1, Math.round(c.keepLoad * 1.15));
            c.mineLoad = Math.max(1, Math.round(c.mineLoad * 1.15));
        },
    },
    'economy-3': {
        text: '每趟口粮 +25%',
        apply: world => {
            const c = world.economy && world.economy.config;
            if (!c) return;
            c.keepFoodLoad = Math.max(1, Math.round(c.keepFoodLoad * 1.25));
            c.passLoad = Math.max(1, Math.round(c.passLoad * 1.25));
        },
    },
};

/** 开局建发展状态：两条建造位（主城营建 + 工匠区），从纲领默认「均衡推进」开始排。 */
export function createBattleDevelop(world) {
    const rule = RANDOM_BATTLE.develop;
    const names = rule.lanes || ['主城营建', '工匠区'];
    world.develop = {
        plan: 'balanced', preferredTech: '', done: [], projects: [], note: '',
        keepLevel: 1, unitUpgrade: 0, pointBuilds: {},
        lanes: names.map((name, index) => ({ key: (index === 0 ? 'keep-' : 'workshop-') + index, id: index === 0 ? 'keep' : 'workshop', name })),
        lanesLocked: [], paused: false, lastPause: null,
        nextName: '', trainMul: 1, recruitCostMul: 1, unitSpeedMul: 1, unitAttackMul: 1,
        freeTower: 0, keepRepair: false,
    };
    return world.develop;
}

function lineDone(dev, lineId) {
    const line = TECH_LINES.find(item => item.id === lineId);
    if (!line) return 0;
    return line.nodes.filter(node => dev.done.indexOf(node.id) !== -1).length;
}
// 同一条线按顺序点：前一格没完成就不跳着点；这一线正在做的格不再重复排。
function nextNodeOf(world, line) {
    const dev = world.develop;
    for (let i = 0; i < line.nodes.length; i++) {
        const node = line.nodes[i];
        if (dev.done.indexOf(node.id) !== -1) continue;
        if ((dev.projects || []).some(item => item.id === node.id)) return null;
        return Object.assign({ line: line.name, lineId: line.id }, node);
    }
    return null;
}
function nextCandidate(world) {
    const dev = world.develop;
    const plan = PLAN_LINES[dev.plan] ? dev.plan : 'balanced';
    const lines = PLAN_LINES[plan].slice();
    // 均衡推进：已完成最少的线先排，同数按军备→城防→民生。
    if (plan === 'balanced') lines.sort((a, b) => lineDone(dev, a) - lineDone(dev, b));
    for (let i = 0; i < lines.length; i++) {
        const line = TECH_LINES.find(item => item.id === lines[i]);
        if (!line) continue;
        const node = nextNodeOf(world, line);
        if (node) return node;
    }
    return null;
}

function completeProject(world, project) {
    const dev = world.develop;
    if (dev.done.indexOf(project.id) === -1) dev.done.push(project.id);
    const effect = EFFECTS[project.id];
    if (effect) effect.apply(world);
    const text = effect ? effect.text : '已完成';
    world.feedback = '发展完成：' + project.name + '——' + text + '。';
    pushLog(world, 'develop', project.name + ' 完成：' + text);
}

// 把空闲的建造位补上工程：资源不够就写清缺多少，绝不借钱动工。
function fillProjects(world) {
    const dev = world.develop;
    const stock = stockOf(world);
    let waiting = '';
    for (let i = 0; i < (dev.lanes || []).length; i++) {
        const lane = dev.lanes[i];
        if ((dev.projects || []).some(item => item.lane === lane.key)) continue;
        const node = nextCandidate(world);
        if (!node) { waiting = '三线科技都已完成'; break; }
        const cost = node.cost || {};
        if (!affordable(world, cost)) {
            const short = [];
            if ((cost.gold || 0) > (stock.gold || 0)) short.push('金 ' + Math.ceil(cost.gold - (stock.gold || 0)));
            if ((cost.wood || 0) > (stock.wood || 0)) short.push('木 ' + Math.ceil(cost.wood - (stock.wood || 0)));
            if ((cost.stone || 0) > (stock.stone || 0)) short.push('石 ' + Math.ceil(cost.stone - (stock.stone || 0)));
            waiting = '等资源做' + node.name + '：还缺 ' + (short.length ? short.join(' / ') : '资源');
            break;
        }
        pay(world, cost);
        dev.projects.push({
            id: node.id, name: node.name, line: node.lineId || '', lane: lane.key,
            cost: Object.assign({}, cost), remaining: node.seconds, total: node.seconds,
        });
        pushLog(world, 'develop', '开工：' + node.name + '（' + costText(cost) + '，' + node.seconds + ' 秒）');
    }
    const next = nextCandidate(world);
    dev.nextName = next ? next.name : '';
    dev.note = waiting || '正在按纲领排工程';
}

export function updateBattleDevelop(world, dt) {
    const dev = world.develop;
    if (!dev || !Number.isFinite(dt) || dt <= 0 || world.outcome) return;
    const rule = RANDOM_BATTLE.develop;
    // 开局先补兵，过一段时间城主才开始排建设（与战役同一套节奏）。
    if ((world.elapsed || 0) < rule.startSeconds) {
        dev.note = '开局先补兵，' + Math.ceil(rule.startSeconds - (world.elapsed || 0)) + ' 秒后开始发展';
        return;
    }
    if (!Array.isArray(dev.projects)) dev.projects = [];
    for (let i = dev.projects.length - 1; i >= 0; i--) {
        const project = dev.projects[i];
        project.remaining -= dt;
        if (project.remaining > 0) continue;
        dev.projects.splice(i, 1);
        completeProject(world, project);
    }
    fillProjects(world);
}

/** 玩家只改方向：在建的工程不中断，后续排队按新纲领重排。 */
export function setBattlePlan(world, planId) {
    if (!world || world.mode !== 'random' || !world.develop) return '随机对战不在进行中。';
    const plan = DEVELOP_PLANS.find(item => item.id === planId);
    if (!plan) return '没有这个纲领。';
    if (world.develop.plan === plan.id) return '';
    world.develop.plan = plan.id;
    world.develop.nextName = '';
    world.feedback = '发展纲领改为「' + plan.name + '」：' + plan.brief + '。在建的工程不会中断。';
    pushLog(world, 'develop', '发展纲领改为 ' + plan.name);
    return '';
}

/** 国王令插一票：花一次国王令让最靠前的在建工程立刻完工（费用开工时已扣）。 */
export function rushBattleDevelop(world) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const projects = world.develop ? world.develop.projects || [] : [];
    if (!projects.length) return '现在没有在建工程，插一票用不上。';
    if ((world.kingOrders || 0) <= 0) return '国王令已经用完。';
    let pick = 0;
    projects.forEach((item, index) => { if (item.remaining < projects[pick].remaining) pick = index; });
    const project = projects.splice(pick, 1)[0];
    world.kingOrders -= 1;
    world.stats.orders = (world.stats.orders || 0) + 1;
    completeProject(world, project);
    world.feedback = '国王令插一票：' + project.name + ' 立刻完工，国王令还剩 ' + world.kingOrders + ' 次。';
    pushLog(world, 'order', '国王令插一票，' + project.name + ' 立刻完工');
    return '';
}

/** 资源加速：花金币把最慢那件在建工程的剩余工期砍掉一半，最低压到规则里的保底秒数。 */
export function accelerateBattleDevelop(world) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const projects = world.develop ? world.develop.projects || [] : [];
    if (!projects.length) return '现在没有在建工程，花资源加速用不上。';
    const rule = RANDOM_BATTLE.develop.accelerate;
    const cost = { gold: rule.gold };
    if (!affordable(world, cost)) return '军需不够：加速一次要 金 ' + rule.gold + '。';
    let pick = 0;
    projects.forEach((item, index) => { if (item.remaining > projects[pick].remaining) pick = index; });
    const project = projects[pick];
    const before = Math.max(1, Math.ceil(project.remaining));
    pay(world, cost);
    project.remaining = Math.max(rule.minSeconds, project.remaining * (1 - rule.cut));
    const after = Math.max(1, Math.ceil(project.remaining));
    world.feedback = '花 ' + rule.gold + ' 金加速「' + project.name + '」：工期从 ' + before + ' 秒压到 ' + after + ' 秒。';
    pushLog(world, 'develop', '花 ' + rule.gold + ' 金加速 ' + project.name);
    return '';
}

/** 手动退单：取消一件在建工程，按开工时付的原价全额退回，进度作废，城主会按当前优先序重排。 */
export function cancelBattleDevelop(world) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const projects = world.develop ? world.develop.projects || [] : [];
    if (!projects.length) return '现在没有在建工程，没有可退的单。';
    const project = projects.pop();
    const cost = project.cost || {};
    const back = costText(cost);
    refund(world, cost);
    world.stats.cancelled = (world.stats.cancelled || 0) + 1;
    world.develop.note = '已退单' + project.name + (back !== '免费' ? '，退回 ' + back : '');
    world.feedback = '手动退单：取消' + project.name + '（进度作废）' + (back !== '免费' ? '，退回 ' + back : '') + '，城主会按优先序重新排。';
    pushLog(world, 'develop', '手动退单，取消' + project.name + (back !== '免费' ? '并退回 ' + back : ''));
    return '';
}
