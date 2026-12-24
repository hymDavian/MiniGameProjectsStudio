// 随机战场的城主自动发展：三条科技线（军备/城防/民生）自己排队、自己推进，
// 玩家只能改纲领、用国王令插一票或用资源加速。节点名称、成本与工期直接读战役 TECH_LINES 的同一份配置，
// world.develop 的字段名与战役保持一致，界面那套发展读数与台账不用改就能用。
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { DEFAULT_FACTION_ID, developPlansOf } from '../config/factions/registry.js';
import { pushLog, costText } from './randomBattleOrders.js';
import { refundResources } from './economyCore.js';
import { aiAffordable, aiShortageText, reserveBlocks, aiPayResources, citySpendPaused } from './reserveCore.js';
import { playerAffordable, payPlayerResources } from './vaultCore.js';
import { orderTechLines, advanceDevelopProjects } from './developCore.js';
import { friendlyUnits } from './battleRules.js';

// 科技线排序/在建工程推进统一走 developCore；资源扣退与缺口判定统一走 economyCore。
// 随机均衡策略显式传 balance:'done'（已完成最少的线先排），与战役的 'remaining' 区分。
// 三条线的优先序（非均衡）由本族 tech.planLines 覆盖，缺省用 developCore 的纲领兜底顺序并按本族科技线补齐。
function factionIdOf(world) {
    return world && world.faction ? world.faction.id : DEFAULT_FACTION_ID;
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
            // Phase 3A（方案 A）：带队官不在 allies，用共享 friendlyUnits 显式纳入（含 AI 盟友/雇佣兵，不含英雄/工人）。
            for (const unit of friendlyUnits(world, { hero: false, workers: false })) unit.speed *= 1.15;
        },
    },
    'arms-2': {
        text: '部队攻击 +15%',
        apply: world => {
            world.develop.unitAttackMul = (world.develop.unitAttackMul || 1) * 1.15;
            for (const unit of friendlyUnits(world, { hero: false, workers: false })) unit.attack *= 1.15;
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
        // 默认纲领取本族 developPlans 第一项（人族=均衡推进），不写死 balanced。
        plan: ((developPlansOf(factionIdOf(world))[0] || {}).id) || 'balanced', preferredTech: '', done: [], projects: [], note: '',
        keepLevel: 1, unitUpgrade: 0, pointBuilds: {},
        lanes: names.map((name, index) => ({ key: (index === 0 ? 'keep-' : 'workshop-') + index, id: index === 0 ? 'keep' : 'workshop', name })),
        lanesLocked: [], paused: false, lastPause: null,
        nextName: '', trainMul: 1, recruitCostMul: 1, unitSpeedMul: 1, unitAttackMul: 1,
        freeTower: 0, keepRepair: false,
    };
    return world.develop;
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
    const plans = developPlansOf(factionIdOf(world));
    const plan = plans.some(item => item.id === dev.plan) || !plans.length ? dev.plan : (plans[0] && plans[0].id) || 'balanced';
    // 科技线按纲领排序：均衡用随机口径 balance:'done'（已完成最少的线先排，平手按本族科技线顺序）；
    // 非均衡按本族 tech.planLines 覆盖/共享兜底顺序。planned 只算已完成节点（与旧的已完成计数口径一致）。
    const lines = orderTechLines(world, plan, { planned: id => dev.done.indexOf(id) !== -1, balance: 'done' });
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        const node = nextNodeOf(world, line);
        if (node) return node;
    }
    return null;
}

function completeProject(world, project) {
    const dev = world.develop;
    if (dev.done.indexOf(project.id) === -1) dev.done.push(project.id);
    // 随机对战数值效果目前按铁冠科技节点 id 映射（EFFECTS）；本族科技节点没登记时明确说明没有数值效果，
    // 不假装生效。下一轮可把 EFFECTS 搬到阵营 tech 节点的声明式 effect 上（见遗留项）。
    const effect = EFFECTS[project.id];
    if (effect) effect.apply(world);
    const text = effect ? effect.text : '已完成（本族未给该节点配置随机对战数值效果）';
    world.feedback = '发展完成：' + project.name + '——' + text + '。';
    pushLog(world, 'develop', project.name + ' 完成：' + text);
}

// 把空闲的建造位补上工程：资源不够就写清缺多少，绝不借钱动工。
function fillProjects(world) {
    const dev = world.develop;
    let waiting = '';
    for (let i = 0; i < (dev.lanes || []).length; i++) {
        const lane = dev.lanes[i];
        if ((dev.projects || []).some(item => item.lane === lane.key)) continue;
        const node = nextCandidate(world);
        if (!node) { waiting = '三线科技都已完成'; break; }
        const cost = node.cost || {};
        if (!aiAffordable(world, cost)) {
            const short = aiShortageText(world, cost) || '资源';
            waiting = (reserveBlocks(world, cost) ? '储备线锁住，做不了' : '等资源做') + node.name + '：' + short;
            break;
        }
        aiPayResources(world, cost);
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
    // 在建工程推进/出队统一走共享 developCore：随机按旧口径 order:'reverse'（自尾向头出队并依次结算）。
    const finished = advanceDevelopProjects(dev.projects, dt, { order: 'reverse' });
    for (const project of finished) completeProject(world, project);
    // 城主暂停花费：已付款/在建工程继续推进，但不再新开工。
    if (citySpendPaused(world)) {
        dev.nextName = '';
        dev.note = dev.projects.length ? '城主暂停花费：在建工程继续，暂停新开工' : '城主暂停花费：暂停自动发展';
        return;
    }
    fillProjects(world);
}

/** 玩家只改方向：在建的工程不中断，后续排队按新纲领重排。 */
export function setBattlePlan(world, planId) {
    if (!world || world.mode !== 'random' || !world.develop) return '随机对战不在进行中。';
    const plan = developPlansOf(factionIdOf(world)).find(item => item.id === planId);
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
    // 玩家加速：金币金库优先→公共库存；城主自动发展（fillProjects）仍只看公共库存。
    if (!playerAffordable(world, cost)) return '军需不够：加速一次要 金 ' + rule.gold + '。';
    let pick = 0;
    projects.forEach((item, index) => { if (item.remaining > projects[pick].remaining) pick = index; });
    const project = projects[pick];
    const before = Math.max(1, Math.ceil(project.remaining));
    payPlayerResources(world, cost);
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
    // 随机退单沿用旧口径：退回库存并同步累计 stats.refunded（recordRefund:true）。
    refundResources(world, cost, { recordRefund: true });
    world.stats.cancelled = (world.stats.cancelled || 0) + 1;
    world.develop.note = '已退单' + project.name + (back !== '免费' ? '，退回 ' + back : '');
    world.feedback = '手动退单：取消' + project.name + '（进度作废）' + (back !== '免费' ? '，退回 ' + back : '') + '，城主会按优先序重新排。';
    pushLog(world, 'develop', '手动退单，取消' + project.name + (back !== '免费' ? '并退回 ' + back : ''));
    return '';
}
