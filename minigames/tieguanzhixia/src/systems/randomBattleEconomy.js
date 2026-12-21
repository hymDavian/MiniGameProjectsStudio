// 随机对战的采运经济：工人只在王城与已占分点干活，背回的货要送回王城卸完才入库。
// 库存与战役同名同义（world.resources 金/木/石/粮），招兵、修塔、分点工事都从这一份扣费。
import { moveCampaignUnit, campaignCanWalk } from '../world/campaignNavigation.js';
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { pushLog } from './randomBattleOrders.js';

const ARRIVE = 34;
const CARRY_KINDS = ['gold', 'wood', 'stone', 'food'];
const WORK_STATE = { gold: 'gatherGold', wood: 'chop', stone: 'quarry', food: 'harvest' };
// 装卸位置按工人编号分格，避免全部挤在同一个点。
const slotOf = worker => (Number(String(worker.id).split(':')[1]) || 0) % 6;

function keepOf(world) {
    return world.structures.find(item => item.alive && item.team === 'player' && item.kind === 'keep') || null;
}
function ownedPoint(world, kind) {
    return world.structures.find(item => item.alive && item.team === 'player' && item.kind === kind) || null;
}
function walkableSpot(world, x, y) {
    if (campaignCanWalk(world, x, y)) return { x, y };
    for (let r = 40; r <= 240; r += 40) {
        for (let i = 0; i < 8; i++) {
            const angle = i / 8 * Math.PI * 2;
            const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r;
            if (campaignCanWalk(world, px, py)) return { x: px, y: py };
        }
    }
    return { x, y };
}

/** 开局建账本与派工状态，并先把开场的几名工人放到王城旁。 */
export function createBattleEconomy(world) {
    const rule = RANDOM_BATTLE.economy;
    const keep = keepOf(world);
    world.economy = {
        config: {
            keepLoad: rule.keepLoad, keepSeconds: rule.keepSeconds, keepFoodLoad: rule.keepFoodLoad, keepFoodSeconds: rule.keepFoodSeconds,
            keepWoodLoad: rule.keepWoodLoad, keepWoodSeconds: rule.keepWoodSeconds,
            keepStoneLoad: rule.keepStoneLoad, keepStoneSeconds: rule.keepStoneSeconds,
            mineLoad: rule.mineLoad, mineSeconds: rule.mineSeconds,
            woodLoad: rule.woodLoad, woodSeconds: rule.woodSeconds,
            passLoad: rule.passLoad, passSeconds: rule.passSeconds,
            stoneLoad: rule.stoneLoad, stoneSeconds: rule.stoneSeconds,
            unloadSeconds: rule.unloadSeconds, mineBonus: rule.mineBonus, lumberBonus: rule.lumberBonus,
            workerBase: rule.workerBase, workerMax: rule.workerMax, capPerPoint: rule.capPerPoint, hireSeconds: rule.hireSeconds,
            keepSlots: rule.keepSlots, outerSlots: rule.outerSlots,
        },
        deliveredGold: 0, deliveredWood: 0, deliveredStone: 0, deliveredFood: 0,
        goldTrips: 0, woodTrips: 0, stoneTrips: 0, foodTrips: 0,
        deliveredOuterGold: 0, outerTrips: 0,
        // 开局库存与一次性奖励分开记账：余额 = 初始 + 入库 + 奖励 - 已花 + 退回，口径与战役一致。
        initialGold: Number(world.resources.gold) || 0, initialWood: Number(world.resources.wood) || 0,
        initialStone: Number(world.resources.stone) || 0, initialFood: Number(world.resources.food) || 0,
        bonusGold: 0, bonusWood: 0, bonusStone: 0, bonusFood: 0,
        lostGold: 0, lostWood: 0, lostStone: 0, lostFood: 0, workerLosses: 0, blockedTrips: 0,
        spentGold: 0, spentWood: 0, spentStone: 0, spentFood: 0,
        serial: 0, deliveries: [], workerCap: rule.workerBase, hireTimer: 0,
        dropOff: keep ? { x: keep.x, y: keep.y + 60 } : null,
    };
    world.dispatch = {
        timer: 0, wood: 0, home: 0, homeSlots: 0, outer: 0, outerSlots: 0, stone: 0, food: 0,
        note: '开工：工人先采金与收粮，占下矿点、林场、关隘后能多派工人。',
    };
    world.income = world.income || { gold: 0, wood: 0 };
    const faction = world.factions.find(item => item.team === 'player');
    for (let i = 0; i < rule.workerBase && faction; i++) spawnBattleWorker(world, faction);
    return world.economy;
}

/** 新增一名工人：出生在王城旁，不进编制、不参战。 */
export function spawnBattleWorker(world, faction) {
    const keep = keepOf(world);
    const base = keep || (faction && faction.spawn) || world.hero;
    if (!base) return null;
    const spot = walkableSpot(world, base.x, base.y + 82);
    const worker = {
        id: 'unit:' + (++world.serial), kind: 'worker', role: 'worker',
        faction: faction ? faction.id : 'player', team: 'player',
        x: spot.x, y: spot.y, spawnX: spot.x, spawnY: spot.y,
        hp: 60, maxHp: 60, alive: true, radius: 10, speed: 104,
        facing: { x: 1, y: 0 }, moving: false, hurtTime: 0,
        attack: 0, range: 0, interval: 1, cooldown: 0,
        state: 'waitDispatch', targetId: '', navigationRoute: null, stallTime: 0,
        carry: 0, carryKind: '', carryOriginId: '', workKind: '', job: null,
        workPoint: null, gatherTime: 0, workProgress: 0, unloadRemaining: 0, workReason: '',
    };
    world.allies.push(worker);
    return worker;
}

// 岗位清单就是派工预算：先一样一个（木、金、粮），再补采石、第二伐木/采金、王城采金与关隘收粮。
function jobList(world) {
    const rule = world.economy.config;
    const keep = keepOf(world);
    const mine = ownedPoint(world, 'mine'), lumber = ownedPoint(world, 'lumberCamp'), pass = ownedPoint(world, 'pass');
    const list = [];
    // sourceKind 记明来源是建筑还是地图上的岩石：岩石不在 structures 里，也不会被拆。
    const add = (group, kind, source) => {
        if (source) list.push({ group, kind, source, sourceId: source.id, sourceKind: source.kind === 'rock' ? 'rock' : 'structure' });
    };
    // 第一梯队：伐木（有林场去林场，否则城下）、采金（有矿点去矿点，否则城下）、收粮（城下田）。
    add('wood', 'wood', lumber || keep);
    add(mine ? 'outer' : 'home', 'gold', mine || keep);
    add('food', 'food', keep);
    // 第二梯队：采石——有岩石就去真采岩石（采一趟扣一趟，采空就废），岩石采完才退回城下采石。
    add('stone', 'stone', stoneSource(world, keep) || keep);
    if (lumber) add('wood', 'wood', lumber);
    if (mine) for (let i = 1; i < rule.outerSlots; i++) add('outer', 'gold', mine);
    for (let i = 0; i < rule.keepSlots; i++) add('home', 'gold', keep);
    if (pass) add('food', 'food', pass);
    return list;
}
// 采石岗位优先去地图上的岩石：挑离王城最近的一块（有储量的），岩石都采空了才退回王城城下。
function stoneSource(world, keep) {
    const rocks = (world.rocks || []).filter(rock => (Number(rock.stoneRemaining) || 0) > 0);
    if (!rocks.length) return keep;
    let best = rocks[0], bestGap = Infinity;
    for (const rock of rocks) {
        const gap = keep ? Math.hypot(rock.x - keep.x, rock.y - keep.y) : 0;
        if (gap < bestGap) { bestGap = gap; best = rock; }
    }
    return best;
}
function sourceFor(world, worker) {
    const job = worker.job;
    if (!job) return null;
    // 采石岗位的来源可能是地图上的岩石（world.rocks），不在 structures 里。
    if (job.sourceKind === 'rock') {
        const rock = (world.rocks || []).find(item => item.id === job.sourceId && (Number(item.stoneRemaining) || 0) > 0);
        if (!rock) return null;
        const slot = slotOf(worker);
        return { kind: job.kind, source: rock, point: walkableSpot(world, rock.x + (slot % 3 - 1) * 30, rock.y + 46 + Math.floor(slot / 3) * 24) };
    }
    const source = world.structures.find(item => item.id === job.sourceId && item.alive && (item.kind === 'keep' || item.team === 'player'));
    if (!source) return null;
    const slot = slotOf(worker);
    if (source.kind === 'keep') {
        const side = job.kind === 'food' ? 1 : -1;
        return {
            kind: job.kind, source,
            point: walkableSpot(world, source.x + side * 92 + (slot % 3 - 1) * 26, source.y + 116 + Math.floor(slot / 3) * 26),
        };
    }
    return { kind: job.kind, source, point: walkableSpot(world, source.x + (slot % 3 - 1) * 34, source.y + 62) };
}
function deliveryPoint(world, worker) {
    const drop = world.economy.dropOff;
    if (!drop) return null;
    const slot = slotOf(worker);
    return walkableSpot(world, drop.x + (slot % 3 - 1) * 30, drop.y + Math.floor(slot / 3) * 28);
}
function loadSize(world, found) {
    const c = world.economy.config;
    const source = found.source, kind = found.kind;
    let base = c.stoneLoad, bonus = 0;
    if (kind === 'gold') {
        // 分点矿点的占领加成只作用在那一袋矿金上，王城城下矿脉拿不到这份加成。
        if (source.kind === 'mine') { base = c.mineLoad; bonus = c.mineBonus; } else base = c.keepLoad;
    } else if (kind === 'wood') {
        if (source.kind === 'keep') base = c.keepWoodLoad;
        else { base = c.woodLoad; bonus = c.lumberBonus; }
    }
    else if (kind === 'stone') base = source.kind === 'keep' ? c.keepStoneLoad : c.stoneLoad;
    else base = source.kind === 'pass' ? c.passLoad : c.keepFoodLoad;
    const progress = Number.isFinite(world.bonus && world.bonus.incomeMul) ? world.bonus.incomeMul : 0;
    return Math.max(1, Math.round(base * (1 + progress) * (1 + bonus)));
}
function gatherSeconds(world, found) {
    const c = world.economy.config;
    if (found.kind === 'gold') return found.source.kind === 'mine' ? c.mineSeconds : c.keepSeconds;
    if (found.kind === 'wood') return found.source.kind === 'keep' ? c.keepWoodSeconds : c.woodSeconds;
    if (found.kind === 'stone') return found.source.kind === 'keep' ? c.keepStoneSeconds : c.stoneSeconds;
    return found.source.kind === 'pass' ? c.passSeconds : c.keepFoodSeconds;
}
// 唯一入库写口：背到王城卸完货才进库存。
function deposit(world, worker) {
    const e = world.economy, kind = worker.carryKind, amount = Number(worker.carry) || 0;
    const origin = worker.carryOriginId || '';
    worker.carry = 0; worker.carryKind = ''; worker.unloadRemaining = 0;
    if (CARRY_KINDS.indexOf(kind) === -1 || !(amount > 0)) return;
    world.resources[kind] = (Number(world.resources[kind]) || 0) + amount;
    if (kind === 'gold') {
        e.deliveredGold += amount; e.goldTrips++;
        if (origin.indexOf('point-') === 0) { e.deliveredOuterGold += amount; e.outerTrips++; }
    } else if (kind === 'wood') { e.deliveredWood += amount; e.woodTrips++; }
    else if (kind === 'stone') { e.deliveredStone += amount; e.stoneTrips++; }
    else { e.deliveredFood += amount; e.foodTrips++; }
    e.deliveries.push({ id: ++e.serial, kind, amount, sourceId: origin, x: worker.x, y: worker.y, life: 1.4, duration: 1.4 });
    if (e.deliveries.length > 12) e.deliveries.shift();
    worker.carryOriginId = '';
    worker.state = 'toSource'; worker.workProgress = 0; worker.gatherTime = 0;
}

function stepWorker(world, worker, dt) {
    const e = world.economy;
    if (!keepOf(world)) return;
    if (worker.carry > 0) {
        const point = deliveryPoint(world, worker);
        if (!point) return;
        if (Math.hypot(worker.x - point.x, worker.y - point.y) > ARRIVE) {
            worker.state = 'haul'; worker.moving = true; worker.workProgress = 1;
            moveCampaignUnit(world, worker, point.x, point.y, worker.speed, dt, 22);
            return;
        }
        worker.moving = false;
        if (worker.state !== 'unload') { worker.state = 'unload'; worker.unloadRemaining = e.config.unloadSeconds; }
        worker.unloadRemaining = Math.max(0, worker.unloadRemaining - dt);
        worker.workProgress = 1 - worker.unloadRemaining / e.config.unloadSeconds;
        if (worker.unloadRemaining <= 0) deposit(world, worker);
        return;
    }
    const found = sourceFor(world, worker);
    if (!found) { worker.state = 'waitDispatch'; worker.workPoint = null; worker.workProgress = 0; worker.moving = false; return; }
    worker.workPoint = found.point;
    worker.workKind = found.kind;
    worker.carryOriginId = found.source.id;
    if (Math.hypot(worker.x - found.point.x, worker.y - found.point.y) > ARRIVE) {
        worker.state = 'toSource'; worker.workProgress = 0; worker.moving = true;
        const beforeX = worker.x, beforeY = worker.y;
        moveCampaignUnit(world, worker, found.point.x, found.point.y, worker.speed, dt, 22);
        const moved = Math.hypot(worker.x - beforeX, worker.y - beforeY);
        worker.stallTime = moved < worker.speed * dt * 0.25 ? (worker.stallTime || 0) + dt : 0;
        // 路走不通就先把岗位让出来，隔几秒再派一次，不让人贴着墙角干站。
        if (worker.stallTime > 2.5) {
            worker.stallTime = 0; worker.job = null; worker.retryAt = (world.elapsed || 0) + 4;
            e.blockedTrips = (e.blockedTrips || 0) + 1;
        }
        return;
    }
    worker.moving = false;
    worker.state = WORK_STATE[found.kind];
    worker.gatherTime += dt;
    const seconds = gatherSeconds(world, found);
    worker.workProgress = Math.min(1, worker.gatherTime / seconds);
    if (worker.gatherTime < seconds) return;
    const amount = loadSize(world, found);
    // 岩石是真储量：这一趟背走多少就扣多少，扣完这块就废了（画面上也跟着淡下去）。
    if (found.source.kind === 'rock') {
        found.source.stoneRemaining = Math.max(0, (Number(found.source.stoneRemaining) || 0) - amount);
        if (found.source.stoneRemaining <= 0 && found.source.node && found.source.node.appearance) {
            found.source.node.appearance.opacity = 0.32;
        }
    }
    worker.carry = amount; worker.carryKind = found.kind; worker.carryOriginId = found.source.id;
    worker.state = 'haul'; worker.workProgress = 1; worker.gatherTime = 0; worker.navigationRoute = null;
}

// 派工：先占住自己原来的岗位，空出来的再按伐木 → 收粮 → 分点采金 → 王城采金补人。
function stepDispatch(world, dt) {
    const state = world.dispatch;
    state.timer = (Number(state.timer) || 0) - dt;
    if (state.timer > 0) return;
    state.timer = 0.5;
    const e = world.economy;
    const list = jobList(world);
    const taken = new Array(list.length);
    const got = { wood: 0, food: 0, outer: 0, home: 0, stone: 0, idle: 0 };
    const workers = world.allies.filter(unit => unit.alive && unit.kind === 'worker' && unit.hp > 0);
    for (const worker of workers) {
        // 背货中的工人先把这趟送完，岗位留到下一轮派工再说。
        if (worker.carry > 0) { if (worker.job && got[worker.job.group] !== undefined) got[worker.job.group]++; continue; }
        if (worker.retryAt && worker.retryAt > (world.elapsed || 0)) { got.idle++; continue; }
        let index = -1;
        const keepJob = worker.job;
        if (keepJob) {
            for (let i = 0; i < list.length; i++) {
                if (taken[i]) continue;
                if (list[i].group === keepJob.group && list[i].sourceId === keepJob.sourceId && list[i].kind === keepJob.kind) { index = i; break; }
            }
        }
        if (index < 0) {
            for (let i = 0; i < list.length; i++) { if (!taken[i]) { index = i; break; } }
        }
        if (index < 0) {
            if (worker.job) { worker.job = null; worker.state = 'waitDispatch'; worker.workProgress = 0; worker.workPoint = null; }
            got.idle++;
            continue;
        }
        taken[index] = true;
        const job = list[index];
        const changed = !worker.job || worker.job.group !== job.group || worker.job.sourceId !== job.sourceId;
        worker.job = { group: job.group, sourceId: job.sourceId, kind: job.kind, sourceKind: job.sourceKind };
        if (changed) {
            worker.navigationRoute = null; worker.gatherTime = 0; worker.workProgress = 0; worker.state = 'toSource';
        }
        got[job.group]++;
    }
    const count = group => list.filter(item => item.group === group).length;
    state.wood = got.wood; state.home = got.home; state.outer = got.outer; state.food = got.food; state.stone = got.stone;
    state.homeSlots = count('home'); state.outerSlots = count('outer');
    const notes = [];
    if (!ownedPoint(world, 'mine')) notes.push('银脉矿点未占领：采金只在王城城下');
    if (!ownedPoint(world, 'lumberCamp')) notes.push('河湾林场未占领：只有王城城下少量伐木');
    if (!ownedPoint(world, 'pass')) notes.push('商路关隘未占领：口粮只有王城城下田');
    if (!notes.length) notes.push('三个点位都在手里：伐木、采金、收粮同时开工');
    const rocksLeft = (world.rocks || []).filter(rock => (Number(rock.stoneRemaining) || 0) > 0).length;
    notes.push(rocksLeft ? '采石岗位在最近的岩石上真采（还有 ' + rocksLeft + ' 块有储量）' : '地图上的岩石都采空了：采石退回王城城下');
    if (got.idle > 0) notes.push(got.idle + ' 名工人待派工');
    notes.push('工人上限 ' + e.workerCap + ' 名：占一个点位多一名');
    state.note = notes.join('；');
}

// 工人上限跟着占下的点位涨，缺人时自动从王城补一名，不用玩家手动招工。
function stepHiring(world, dt) {
    const e = world.economy;
    const owned = ['mine', 'lumberCamp', 'pass'].filter(kind => ownedPoint(world, kind)).length;
    e.workerCap = Math.min(e.config.workerMax, e.config.workerBase + owned * e.config.capPerPoint);
    const alive = world.allies.filter(unit => unit.alive && unit.kind === 'worker').length;
    if (alive >= e.workerCap) { e.hireTimer = 0; return; }
    e.hireTimer = (Number(e.hireTimer) || 0) + dt;
    if (e.hireTimer < e.config.hireSeconds) return;
    e.hireTimer = 0;
    const faction = world.factions.find(item => item.team === 'player');
    if (!faction) return;
    if (spawnBattleWorker(world, faction)) pushLog(world, 'economy', '王城补了一名工人（上限 ' + e.workerCap + ' 名）');
}

/** 花出去的钱在库存里已经扣过，这里只补台账。 */
export function recordBattleSpending(world, cost) {
    const e = world.economy;
    if (!e || !cost) return;
    e.spentGold += cost.gold || 0;
    e.spentWood += cost.wood || 0;
    e.spentStone = (e.spentStone || 0) + (cost.stone || 0);
    e.spentFood = (e.spentFood || 0) + (cost.food || 0);
}

/** 工人倒下：背上的货丢了，来源那边的储量不动。 */
export function recordBattleWorkerLoss(world, worker) {
    const e = world.economy;
    if (!e || !worker) return;
    e.workerLosses = (e.workerLosses || 0) + 1;
    const kind = worker.carryKind, amount = Number(worker.carry) || 0;
    if (!(amount > 0)) return;
    if (kind === 'gold') e.lostGold += amount;
    else if (kind === 'wood') e.lostWood += amount;
    else if (kind === 'stone') e.lostStone = (e.lostStone || 0) + amount;
    else if (kind === 'food') e.lostFood = (e.lostFood || 0) + amount;
}

export function updateBattleEconomy(world, dt) {
    const e = world.economy;
    if (!e || !Number.isFinite(dt) || dt <= 0) return;
    if (e.deliveries.length) {
        for (const event of e.deliveries) event.life = Math.max(0, event.life - dt);
        e.deliveries = e.deliveries.filter(event => event.life > 0);
    }
    stepHiring(world, dt);
    stepDispatch(world, dt);
    for (let i = 0; i < world.allies.length; i++) {
        const unit = world.allies[i];
        if (!unit.alive || unit.kind !== 'worker') continue;
        stepWorker(world, unit, dt);
    }
    // 只报真实卸货算出来的平均速度，界面与结算都认这一份。
    if (world.income) {
        const seconds = Math.max(1, world.elapsed || 1);
        world.income.gold = e.deliveredGold / seconds;
        world.income.wood = e.deliveredWood / seconds;
    }
}
