// 真实采集物流：资源从来源进入工人货物，只有抵达王城并卸货完成才进入库存。
import { campaignEnemyVisible } from './campaignOrders.js';
import { moveCampaignUnit, campaignCanWalk } from '../world/campaignNavigation.js';

const ARRIVE = 36;
function number(value, fallback, min, max) {
    return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}
function settings(config) {
    const c = config.workerEconomy || {};
    return {
        goldLoad: Math.floor(number(c.workerGoldLoad, 9, 1, 100)),
        woodLoad: Math.floor(number(c.workerWoodLoad, 14, 1, 100)),
        treeWoodReserve: Math.floor(number(c.treeWoodReserve, 420, 14, 14000)),
        goldSeconds: number(c.workerGoldGatherSeconds, 2.5, 0.5, 30),
        woodSeconds: number(c.workerWoodGatherSeconds, 3, 0.5, 30),
        // 石料与口粮：每趟携带量、作业秒数、来源储量与目标库存；两者都没有被动收入，只能靠工人运回。
        stoneLoad: Math.floor(number(c.workerStoneLoad, 28, 1, 100)),
        foodLoad: Math.floor(number(c.workerFoodLoad, 12, 1, 100)),
        stoneSeconds: number(c.workerStoneGatherSeconds, 4, 0.5, 30),
        foodSeconds: number(c.workerFoodGatherSeconds, 2.6, 0.5, 30),
        rockStoneReserve: Math.floor(number(c.rockStoneReserve, 200, 8, 5000)),
        farmFoodReserve: Math.floor(number(c.farmFoodReserve, 240, 12, 5000)),
        farmFoodRegrow: number(c.farmFoodRegrowPerSecond, 1.2, 0, 20),
        stoneStockTarget: number(c.stoneStockTarget, 120, 0, 5000),
        foodStockTarget: number(c.foodStockTarget, 60, 0, 5000),
        unloadSeconds: number(c.workerUnloadSeconds, 0.75, 0.25, 5),
        mineBonus: number(c.ownedMineLoadBonus, 0.4, 0, 2),
        // R5-1 林场：占下来后每趟木材的加成，仍要工人真砍真背。
        lumberBonus: number(c.lumberCampLoadBonus, 0.25, 0, 2),
        // 派工预算：家矿/外矿可容纳人数、木材目标储量、路线安全半径与最远单趟时限。
        homeMineSlots: Math.floor(number(c.homeMineWorkerSlots, 2, 1, 12)),
        outerMineSlots: Math.floor(number(c.mineWorkerSlots, 4, 1, 12)),
        woodStockTarget: number(c.woodStockTarget, 180, 0, 5000),
        routeSafeRadius: number(c.mineRouteSafeRadius, 220, 0, 900),
        tripMaxSeconds: number(c.mineTripMaxSeconds, 90, 5, 600),
        blockedRetrySeconds: number(c.blockedSourceRetrySeconds, 15, 2, 120),
    };
}
function structure(world, kind) { return world.structures.find(item => item.kind === kind); }
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function slot(unit) { return (Number(String(unit.id).split(':')[1]) || 0) % 6; }
// 路线确实不可达的来源暂配标记，派工看到后改选其它点位，过期自动重试。
function blockedSources(world) {
    const state = world.dispatch || (world.dispatch = { timer: 0, moved: 0 });
    return state.blockedSources || (state.blockedSources = {});
}
function sourceBlocked(world, source) {
    if (!source || !world.dispatch || !world.dispatch.blockedSources) return false;
    return (world.dispatch.blockedSources[source.id] || 0) > (world.elapsed || 0);
}
function markSourceBlocked(world, source) {
    if (!source) return;
    const retry = world.economy ? world.economy.config.blockedRetrySeconds : 15;
    blockedSources(world)[source.id] = (world.elapsed || 0) + retry;
}

export function createWorkerEconomy(world, config) {
    const c = settings(config), keep = structure(world, 'keep');
    for (const tree of world.trees) {
        // 树的总储量与单趟携带量独立；默认420木，保持每趟14木的搬运闭环。
        tree.woodRemaining = tree.chopped ? 0 : c.treeWoodReserve;
        tree.initialWood = tree.woodRemaining;
        // 来源账只记录真实卸货与损耗，不参与产出、派工或库存计算。
        tree.deliveredWood = 0; tree.deliveredWoodTrips = 0; tree.lostWood = 0;
    }
    // 石料来自地图上的岩石，口粮来自王城旁的麦田；储量写在来源上，只有工人运回才入库。
    for (const rock of world.rocks || []) {
        if (!(rock.stoneRemaining > 0)) rock.stoneRemaining = c.rockStoneReserve;
        rock.initialStone = rock.stoneRemaining;
    }
    const farm = structure(world, 'farm');
    if (farm) {
        farm.foodRemaining = c.farmFoodReserve;
        farm.initialFood = c.farmFoodReserve;
    }
    return {
        config: c, initialGold: world.resources.gold, initialWood: world.resources.wood,
        initialStone: Number(world.resources.stone) || 0, initialFood: Number(world.resources.food) || 0,
        deliveredGold: 0, deliveredWood: 0, goldTrips: 0, woodTrips: 0,
        deliveredStone: 0, deliveredFood: 0, stoneTrips: 0, foodTrips: 0,
        deliveredOuterGold: 0, outerTrips: 0,
        lostGold: 0, lostWood: 0, lostStone: 0, lostFood: 0, workerLosses: 0, blockedTrips: 0,
        spentGold: 0, spentWood: 0, spentStone: 0, spentFood: 0, bonusGold: 0, bonusWood: 0, bonusStone: 0, bonusFood: 0, incomeBySource: {}, deliveries: [], serial: 0,
        dropOff: keep ? { x: keep.x, y: keep.y + 60 } : null,
    };
}
// 支线与售卖是一次性新增来源，只记账，不伪装为工人交付或凭空增发资源。
export function recordSupplementIncome(world, source, reward) {
    const e = world.economy;
    if (!e) return;
    if (!e.incomeBySource) e.incomeBySource = {};
    const row = e.incomeBySource[source] || (e.incomeBySource[source] = {});
    ['gold', 'wood', 'stone', 'food'].forEach(kind => {
        const amount = Number(reward && reward[kind]) || 0;
        if (!(amount > 0) || !Number.isFinite(amount)) return;
        const key = 'bonus' + kind[0].toUpperCase() + kind.slice(1);
        e[key] = (e[key] || 0) + amount;
        row[kind] = (row[kind] || 0) + amount;
    });
}
export function recordWorkerSpending(world, cost) {
    if (!world.economy) return;
    world.economy.spentGold += cost.gold || 0;
    world.economy.spentWood += cost.wood || 0;
    world.economy.spentStone = (world.economy.spentStone || 0) + (cost.stone || 0);
    world.economy.spentFood = (world.economy.spentFood || 0) + (cost.food || 0);
}
/** 工人倒下时单独记损耗：已背在身上的货丢失，未采出的储量仍留在来源处。 */
export function recordWorkerLoss(world, unit) {
    const e = world.economy;
    if (!e || !unit) return;
    e.workerLosses = (e.workerLosses || 0) + 1;
    const kind = unit.carryKind, amount = Number(unit.carry) || 0;
    if (!(amount > 0)) return;
    if (kind === 'gold') e.lostGold = (e.lostGold || 0) + amount;
    else if (kind === 'wood') {
        e.lostWood = (e.lostWood || 0) + amount;
        const source = (world.trees || []).find(tree => tree.id === unit.carryOriginId);
        if (source) source.lostWood = (source.lostWood || 0) + amount;
    }
    else if (kind === 'stone') e.lostStone = (e.lostStone || 0) + amount;
    else if (kind === 'food') e.lostFood = (e.lostFood || 0) + amount;
    const unitText = { gold: ' 金', wood: ' 木', stone: ' 石', food: ' 粮' }[kind] || '';
    if (world.log) {
        world.log.push({ t: Math.round(world.elapsed || 0), kind: 'loss', text: '工人倒下，丢失 ' + Math.round(amount) + unitText });
        if (world.log.length > 60) world.log.shift();
    }
}
export function tickWorkerEconomy(world, dt) {
    const e = world.economy;
    if (!e) return;
    for (const event of e.deliveries) event.life = Math.max(0, event.life - dt);
    e.deliveries = e.deliveries.filter(event => event.life > 0);
    // 麦田只长回自己的储量，不直接入库；没被收割就停在储量上限。
    const farm = structure(world, 'farm');
    if (farm && farm.alive && farm.foodRemaining < e.config.farmFoodReserve) {
        farm.foodRemaining = Math.min(e.config.farmFoodReserve, farm.foodRemaining + e.config.farmFoodRegrow * dt);
    }
    // 仅提供实际交付的平均速度给旧只读接口，绝不按该速率发资源。
    if (world.income) {
        world.income.gold = e.deliveredGold / Math.max(1, world.elapsed);
        world.income.wood = e.deliveredWood / Math.max(1, world.elapsed);
        const mine = structure(world, 'mine');
        world.income.mine = Boolean(mine && mine.team === 'player');
    }
}
function validPoint(world, x, y) {
    if (campaignCanWalk(world, x, y)) return { x, y };
    for (let i = 0; i < 8; i++) {
        const angle = i / 8 * Math.PI * 2;
        const p = { x: x + Math.cos(angle) * 40, y: y + Math.sin(angle) * 40 };
        if (campaignCanWalk(world, p.x, p.y)) return p;
    }
    // 工人已经不做碰撞：附近没有可站点时也照去，不再把来源或卸货点判成不可达。
    return { x, y };
}
// R5-1 林场：占下来后每趟木材 +25%，加成只落在木材货上。
function lumberOwned(world) {
    const camp = structure(world, 'lumberCamp');
    return Boolean(camp && camp.alive && camp.team === 'player');
}
function ownedGoldSource(mine) {
    return Boolean(mine && (mine.kind === 'mine' || mine.kind === 'homeMine') && mine.alive && mine.team === 'player');
}
function preferredGoldPoint(world, unit) {
    if (!unit.minePreference) return null;
    const mine = world.structures.find(item => item.id === unit.minePreference);
    if (!ownedGoldSource(mine) || sourceBlocked(world, mine)) return null;
    const index = slot(unit);
    const point = validPoint(world, mine.x + (index % 3 - 1) * 40, mine.y + 65 + Math.floor(index / 3) * 32);
    return point ? { point, source: mine } : null;
}
function goldSource(world, unit) {
    // 城主指定的矿点优先；失效时才退回最近的己方矿，避免全部工人挤在家矿。
    const preferred = preferredGoldPoint(world, unit);
    if (preferred) return preferred;
    let result = null, best = Infinity;
    const index = slot(unit);
    for (const mine of world.structures) {
        if (!ownedGoldSource(mine) || sourceBlocked(world, mine)) continue;
        const point = validPoint(world, mine.x + (index % 3 - 1) * 40, mine.y + 65 + Math.floor(index / 3) * 32);
        if (!point) continue;
        const d = distance(unit, point);
        if (d < best) { result = { point, source: mine }; best = d; }
    }
    return result;
}
// 伐倒只撤掉树冠/树干；树桩上的未采木材仍是同一来源，不复制储量。
function woodAvailable(tree) {
    return tree && tree.woodRemaining > 0 && (!tree.chopped || tree.felled);
}
function woodSource(world, unit) {
    let result = null, best = Infinity;
    for (const tree of world.trees) {
        if (!woodAvailable(tree) || sourceBlocked(world, tree)) continue;
        const point = validPoint(world, tree.x + (slot(unit) % 3 - 1) * 12, tree.y + 40);
        if (!point) continue;
        const d = distance(unit, point);
        if (d < best) { result = { point, source: tree }; best = d; }
    }
    return result;
}
// 石料来自地图上的岩石：岩石有储量，采完就没了，路被挡时同样标记后换一块。
function stoneSource(world, unit) {
    let result = null, best = Infinity;
    const index = slot(unit);
    for (const rock of world.rocks || []) {
        if (!(rock.stoneRemaining > 0) || sourceBlocked(world, rock)) continue;
        const point = validPoint(world, rock.x + (index % 3 - 1) * 14, rock.y + 44);
        if (!point) continue;
        const d = distance(unit, point);
        if (d < best) { result = { point, source: rock }; best = d; }
    }
    return result;
}
// 口粮来自王城旁的麦田：麦田不会自己入库，必须工人收割背回。
function foodSource(world, unit) {
    const farm = structure(world, 'farm');
    if (!farm || !farm.alive || !(farm.foodRemaining >= 1) || sourceBlocked(world, farm)) return null;
    const index = slot(unit);
    const point = validPoint(world, farm.x + (index % 3 - 1) * 26, farm.y + 34);
    return point ? { point, source: farm } : null;
}
const CARRY_KINDS = ['gold', 'wood', 'stone', 'food'];
const TO_STATE = { gold: 'toGold', wood: 'toWood', stone: 'toStone', food: 'toFood' };
const WORK_STATE = { gold: 'gatherGold', wood: 'chop', stone: 'quarry', food: 'harvest' };
function sourceFor(world, unit, kind) {
    if (kind === 'gold') return goldSource(world, unit);
    if (kind === 'wood') return woodSource(world, unit);
    if (kind === 'stone') return stoneSource(world, unit);
    if (kind === 'food') return foodSource(world, unit);
    return null;
}
function startTrip(world, unit) {
    const preferred = CARRY_KINDS.indexOf(unit.workKind) !== -1 ? unit.workKind : 'gold';
    let kind = preferred;
    let found = sourceFor(world, unit, kind);
    if (!found) {
        for (const alt of CARRY_KINDS) {
            if (alt === kind) continue;
            found = sourceFor(world, unit, alt);
            if (found) { kind = alt; break; }
        }
    }
    unit.gatherTime = 0; unit.workProgress = 0; unit.navigationRoute = null;
    unit.treeId = null; unit.mineId = null; unit.rockId = null; unit.farmId = null; unit.workPoint = null; unit.workReason = '';
    if (!found) {
        unit.state = 'waitResource'; unit.resourceRetry = 1;
        unit.workReason = '暂无可采来源，等待矿点恢复或新的可用资源';
        return;
    }
    unit.workPoint = found.point;
    unit.treeId = kind === 'wood' ? found.source.id : null;
    unit.mineId = kind === 'gold' ? found.source.id : null;
    unit.rockId = kind === 'stone' ? found.source.id : null;
    unit.farmId = kind === 'food' ? found.source.id : null;
    unit.state = TO_STATE[kind];
}
export function initializeWorker(world, unit) {
    const workers = world.allies.filter(item => item.alive && item.kind === 'worker');
    const gold = workers.filter(item => item.workKind === 'gold').length;
    const wood = workers.filter(item => item.workKind === 'wood').length;
    unit.workKind = gold <= wood ? 'gold' : 'wood';
    unit.carry = 0; unit.carryKind = ''; unit.carryOriginId = ''; unit.unloadRemaining = 0;
    unit.stallTime = 0; unit.navigationBlocked = false;
    startTrip(world, unit);
}
function loadSize(world, kind, source) {
    const e = world.economy;
    const income = number(world.bonus && world.bonus.incomeMul, 0, 0, 10);
    // 外部矿的占领奖励只作用于该矿产出的货物，不隔空给家矿加成。
    const owned = kind === 'gold' && ownedGoldSource(source) && source.kind === 'mine' ? e.config.mineBonus
        : kind === 'wood' && lumberOwned(world) ? e.config.lumberBonus : 0;
    const base = kind === 'gold' ? e.config.goldLoad : kind === 'wood' ? e.config.woodLoad : kind === 'stone' ? e.config.stoneLoad : e.config.foodLoad;
    return Math.max(1, Math.round(base * (1 + income) * (1 + owned)));
}
function deliveryPoint(world, unit) {
    const e = world.economy;
    if (!e.dropOff) return null;
    const index = slot(unit);
    const shift = Number(unit.deliveryShift) || 0;
    // 回城被堵过就换一个卸货点：换到王城另一侧，绕开排队的人堆。
    if (shift > 0) {
        const ring = [[0, 0], [-40, 0], [40, 0], [0, 40], [-40, 40], [40, 40], [0, 80], [-80, 80], [80, 40]];
        const pick = ring[shift % ring.length];
        const alt = validPoint(world, e.dropOff.x + pick[0], e.dropOff.y + pick[1]);
        if (alt) return alt;
    }
    return validPoint(world, e.dropOff.x + (index % 3 - 1) * 32, e.dropOff.y + Math.floor(index / 3) * 30);
}
function deposit(world, unit) {
    const kind = unit.carryKind, amount = unit.carry, e = world.economy;
    if (CARRY_KINDS.indexOf(kind) === -1 || !(amount > 0)) { startTrip(world, unit); return; }
    // 唯一采集入库写口：载货完成卸货后原样入账，拾取和行走都不改库存。
    world.resources[kind] = (Number(world.resources[kind]) || 0) + amount;
    if (kind === 'gold') {
        e.deliveredGold += amount; e.goldTrips++;
        if (unit.carrySource === 'outer') { e.deliveredOuterGold += amount; e.outerTrips++; }
    }
    else if (kind === 'wood') {
        e.deliveredWood += amount; e.woodTrips++;
        const source = (world.trees || []).find(tree => tree.id === unit.carryOriginId);
        if (source) {
            source.deliveredWood = (source.deliveredWood || 0) + amount;
            source.deliveredWoodTrips = (source.deliveredWoodTrips || 0) + 1;
        }
    }
    else if (kind === 'stone') { e.deliveredStone += amount; e.stoneTrips++; }
    else { e.deliveredFood += amount; e.foodTrips++; }
    e.deliveries.push({ id: ++e.serial, kind, amount, sourceId: unit.carryOriginId || '', x: unit.x, y: unit.y, life: 1.4, duration: 1.4 });
    if (e.deliveries.length > 12) e.deliveries.shift();
    unit.carry = 0; unit.carryKind = ''; unit.carrySource = ''; unit.carryOriginId = ''; unit.unloadRemaining = 0;
    startTrip(world, unit);
}

export function updateWorkerEconomy(world, unit, dt) {
    if (!world.economy || !unit.alive || unit.hp <= 0 || !Number.isFinite(dt) || dt <= 0) return;
    const e = world.economy, keep = structure(world, 'keep');
    if (!keep || !keep.alive) return;
    // 工人不做碰撞：不再因为站到墙体或水面格子里被钉住，直接接着按目标移动。
    if (unit.carry > 0) {
        const point = deliveryPoint(world, unit);
        if (!point) { unit.workReason = '基地卸货点暂不可通行'; return; }
        unit.deliveryPoint = point;
        if (distance(unit, point) > ARRIVE) {
            unit.state = 'haul'; unit.workProgress = 1; unit.unloadRemaining = 0;
            const beforeX = unit.x, beforeY = unit.y;
            moveCampaignUnit(world, unit, point.x, point.y, unit.speed, dt, 24);
            // 背货回城被堵住时不能干站着：累计原地不动的时间，超时就换一个卸货点重算路线，并写清卡点。
            const moved = Math.hypot(unit.x - beforeX, unit.y - beforeY);
            unit.haulStall = moved < unit.speed * dt * 0.25 ? (Number(unit.haulStall) || 0) + dt : 0;
            if (unit.haulStall > 2) {
                unit.haulStall = 0;
                unit.deliveryShift = ((Number(unit.deliveryShift) || 0) + 1) % 9;
                unit.navigationRoute = null;
                unit.workReason = '回城卸货被堵，换一个卸货点绕行';
                world.stats.blocked = (world.stats.blocked || 0) + 1;
                if (world.log && (!unit.stallLoggedAt || (world.elapsed || 0) - unit.stallLoggedAt > 8)) {
                    unit.stallLoggedAt = world.elapsed || 0;
                    world.log.push({ t: Math.round(world.elapsed || 0), kind: 'dispatch', text: '背货工人回城被堵，已换卸货点绕行' });
                    if (world.log.length > 60) world.log.shift();
                }
            }
            return;
        }
        if (unit.state !== 'unload') { unit.state = 'unload'; unit.unloadRemaining = e.config.unloadSeconds; }
        unit.unloadRemaining = Math.max(0, unit.unloadRemaining - dt);
        unit.workProgress = 1 - unit.unloadRemaining / e.config.unloadSeconds;
        if (unit.unloadRemaining <= 0) deposit(world, unit);
        return;
    }
    // 城主暂未分配岗位时原地待命，不采集、不产生收益，等下一次派工。
    if (unit.state === 'waitDispatch') { unit.workProgress = 0; return; }
    if (!unit.workKind) { initializeWorker(world, unit); return; }
    if (unit.state === 'waitResource') {
        unit.resourceRetry -= dt;
        if (unit.resourceRetry <= 0) startTrip(world, unit);
        return;
    }
    // 按当前工种分辨自己在哪条采集链上：树、矿、岩石或麦田。
    const kind = unit.state === 'toWood' || unit.state === 'chop' ? 'wood'
        : unit.state === 'toStone' || unit.state === 'quarry' ? 'stone'
        : unit.state === 'toFood' || unit.state === 'harvest' ? 'food' : 'gold';
    const source = kind === 'wood' ? world.trees.find(tree => tree.id === unit.treeId && woodAvailable(tree))
        : kind === 'stone' ? (world.rocks || []).find(rock => rock.id === unit.rockId && rock.stoneRemaining > 0)
        : kind === 'food' ? world.structures.find(item => item.id === unit.farmId && item.kind === 'farm' && item.alive && item.foodRemaining >= 1)
        : world.structures.find(mine => mine.id === unit.mineId);
    const usable = kind === 'gold' ? ownedGoldSource(source) : Boolean(source);
    if (!source || !usable || !unit.workPoint) { startTrip(world, unit); return; }
    if (distance(unit, unit.workPoint) > ARRIVE) {
        unit.state = TO_STATE[kind]; unit.workProgress = 0;
        const stepX = unit.x, stepY = unit.y;
        moveCampaignUnit(world, unit, unit.workPoint.x, unit.workPoint.y, unit.speed, dt, 24);
        // 没路、被人堆挡住不走都算卡住：累计不动的时间，超时就把这个来源暂记不可达并改派，不让人干站着。
        const stepped = Math.hypot(unit.x - stepX, unit.y - stepY);
        unit.stallTime = (unit.navigationBlocked || stepped < unit.speed * dt * 0.25) ? unit.stallTime + dt : 0;
        if (unit.stallTime > 1.2) {
            unit.stallTime = 0;
            e.blockedTrips = (e.blockedTrips || 0) + 1;
            markSourceBlocked(world, source);
            startTrip(world, unit);
        }
        return;
    }
    unit.state = WORK_STATE[kind];
    unit.gatherTime += dt;
    const seconds = kind === 'wood' ? e.config.woodSeconds : kind === 'stone' ? e.config.stoneSeconds : kind === 'food' ? e.config.foodSeconds : e.config.goldSeconds;
    unit.workProgress = Math.min(1, unit.gatherTime / seconds);
    if (unit.gatherTime < seconds) return;
    // 储量有限的来源（树、岩石、麦田）不能一趟搬空超过它剩下的量。
    let amount = loadSize(world, kind, source);
    if (kind === 'wood') amount = Math.min(amount, source.woodRemaining);
    else if (kind === 'stone') amount = Math.min(amount, Math.floor(source.stoneRemaining));
    else if (kind === 'food') amount = Math.min(amount, Math.floor(source.foodRemaining));
    if (!(amount > 0)) { startTrip(world, unit); return; }
    if (kind === 'wood') {
        source.woodRemaining -= amount;
        source.hp = Math.ceil(3 * source.woodRemaining / Math.max(1, source.initialWood));
        if (world.hooks) world.hooks.effect('chop', source, 0.3, 0);
        if (source.woodRemaining <= 0) {
            source.chopped = true; world.stats.chopped++;
            if (world.hooks && world.hooks.treeFelled) world.hooks.treeFelled(source);
        }
    } else if (kind === 'stone') {
        source.stoneRemaining = Math.max(0, source.stoneRemaining - amount);
    } else if (kind === 'food') {
        source.foodRemaining = Math.max(0, source.foodRemaining - amount);
    }
    // 采集效率/矿点加成已在来源处形成实际货物；运输途中不再次乘倍率。
    unit.carry = amount; unit.carryKind = kind;
    // 岗位改派、来源被伐倒或采空都不改变已经装载的这批货的身份。
    unit.carryOriginId = source.id;
    // 记录这批货来自树/矿/岩石/麦田，卸货时据此统计来源，不在运输中结算。
    unit.carrySource = kind === 'wood' ? 'tree' : kind === 'stone' ? 'rock' : kind === 'food' ? 'farm' : (source.kind === 'mine' ? 'outer' : 'mine');
    unit.state = 'haul'; unit.workProgress = 1; unit.gatherTime = 0;
    unit.navigationRoute = null;
}

// ── 城主派工：先保基础伐木，再按矿点容纳人数分配家矿/外矿；外矿须己方占领且路线安全。 ──
function ownedSource(world, kind) {
    return world.structures.find(item => item.kind === kind && item.alive && item.team === 'player') || null;
}
function routeSafe(world, from, to, radius) {
    if (!(radius > 0)) return true;
    for (const enemy of world.enemies) {
        if (!enemy.alive || enemy.health <= 0 || !campaignEnemyVisible(world, enemy)) continue;
        for (let i = 0; i <= 6; i++) {
            const t = i / 6;
            const x = from.x + (to.x - from.x) * t;
            const y = from.y + (to.y - from.y) * t;
            if (Math.hypot(enemy.x - x, enemy.y - y) <= radius) return false;
        }
    }
    return true;
}
function minePlan(world, unit, mine) {
    const e = world.economy, drop = e.dropOff;
    const point = validPoint(world, mine.x, mine.y + 65);
    if (!point || !drop) return { safe: false, seconds: Infinity, rate: 0 };
    const seconds = (2 * distance(point, drop)) / Math.max(1, unit.speed) + e.config.goldSeconds + e.config.unloadSeconds;
    return { safe: routeSafe(world, drop, point, e.config.routeSafeRadius), seconds, rate: loadSize(world, 'gold', mine) / Math.max(0.001, seconds) };
}
/** 分基地投资的回本估算：按当前外矿真实单趟时长与每袋金币，算多派 extraSlots 人后每秒多出的金。 */
export function subBasePayback(world, extraSlots, goldCost) {
    const e = world.economy;
    const outer = ownedSource(world, 'mine');
    if (!e || !outer) return null;
    const sample = world.allies.find(unit => unit.alive && unit.kind === 'worker') || { speed: 104 };
    const plan = minePlan(world, sample, outer);
    if (!plan.safe || !Number.isFinite(plan.seconds) || !(plan.rate > 0)) return null;
    const extra = plan.rate * Math.max(0, extraSlots);
    if (!(extra > 0)) return null;
    return {
        perSecond: plan.rate, extraPerSecond: extra,
        tripSeconds: Math.round(plan.seconds),
        seconds: Math.ceil(Math.max(0, goldCost) / extra),
    };
}
/** 只读派工预算：该招多少工人、几名伐木、家矿与外矿各容纳几人，以及外矿能否派工。 */
export function workerDemand(world) {
    const e = world.economy;
    const result = {
        wood: 0, homeSlots: 0, outerSlots: 0, target: 0,
        outerOwned: false, outerSafe: false, outerSeconds: 0, note: '', woodStock: 0,
        stone: 0, food: 0, stoneStock: 0, foodStock: 0,
    };
    if (!e) return result;
    const sample = world.allies.find(unit => unit.alive && unit.kind === 'worker') || { speed: 104 };
    const trees = world.trees.some(tree => woodAvailable(tree) && !sourceBlocked(world, tree));
    const stock = Number(world.resources && world.resources.wood) || 0;
    result.woodStock = stock;
    result.wood = trees ? (stock < e.config.woodStockTarget * 0.5 ? 2 : 1) : 0;
    result.lumber = lumberOwned(world);
    // 石料与口粮：有可采来源、库存低于目标时各留一名工人，采够/够吃后就收回岗位。
    const rocks = (world.rocks || []).filter(rock => rock.stoneRemaining > 0 && !sourceBlocked(world, rock));
    const farm = structure(world, 'farm');
    const stoneStock = Number(world.resources && world.resources.stone) || 0;
    const foodStock = Number(world.resources && world.resources.food) || 0;
    result.stoneStock = stoneStock;
    result.foodStock = foodStock;
    result.stone = rocks.length && stoneStock < e.config.stoneStockTarget ? 1 : 0;
    result.food = farm && farm.alive && farm.foodRemaining >= 1 && foodStock < e.config.foodStockTarget ? 1 : 0;
    const home = ownedSource(world, 'homeMine');
    const outer = ownedSource(world, 'mine');
    const homeBlocked = Boolean(home && sourceBlocked(world, home));
    const notes = [];
    result.homeSlots = home && !homeBlocked ? e.config.homeMineSlots : 0;
    if (homeBlocked) notes.push('家矿的路被挡住，采金工人先待派工，稍后自动重试');
    if (!outer) {
        notes.push('银脉矿点未占领：采金只到家矿（容纳 ' + e.config.homeMineSlots + ' 人），占矿后可增派工人');
    } else {
        result.outerOwned = true;
        const plan = minePlan(world, sample, outer);
        result.outerSafe = plan.safe;
        result.outerSeconds = Number.isFinite(plan.seconds) ? Math.round(plan.seconds) : 0;
        if (sourceBlocked(world, outer)) notes.push('通往银脉矿点的路被挡住，工人先留在家矿，稍后自动重试');
        else if (!plan.safe) notes.push('外矿附近有敌军，暂缓派工，威胁解除后自动恢复');
        else if (!(plan.seconds <= e.config.tripMaxSeconds)) notes.push('外矿来回约 ' + Math.round(plan.seconds) + ' 秒，太远不划算，工人留在家矿');
        else {
            result.outerSlots = e.config.outerMineSlots;
            notes.push('外矿已占领：单趟约 ' + Math.round(plan.seconds) + ' 秒，每袋金币 +' + Math.round(e.config.mineBonus * 100) + '%');
        }
    }
    result.note = notes.filter(Boolean).join('；');
    result.target = result.wood + result.homeSlots + result.outerSlots + result.stone + result.food;
    return result;
}
function workerGroup(world, unit) {
    if (unit.state === 'waitDispatch') return 'idle';
    if (unit.workKind === 'stone') return 'stone';
    if (unit.workKind === 'food') return 'food';
    if (unit.workKind !== 'gold') return 'wood';
    const id = unit.mineId || unit.minePreference || '';
    const mine = world.structures.find(item => item.id === id);
    return mine && mine.kind === 'mine' ? 'outer' : 'home';
}
function assignWorker(unit, kind, mine) {
    unit.workKind = kind;
    unit.minePreference = kind === 'gold' && mine ? mine.id : '';
    // 已合法背货的工人先送完这一趟，回城卸货后再按新岗位出发。
    if (unit.carry > 0) return false;
    unit.state = 'idle'; unit.treeId = null; unit.mineId = null; unit.rockId = null; unit.farmId = null; unit.workPoint = null;
    unit.gatherTime = 0; unit.workProgress = 0; unit.navigationRoute = null; unit.workReason = '';
    unit.stallTime = 0; unit.navigationBlocked = false;
    return true;
}
function idleWorker(unit, reason) {
    if (unit.carry > 0) return false;
    unit.workKind = ''; unit.minePreference = '';
    unit.state = 'waitDispatch'; unit.workProgress = 0; unit.navigationRoute = null;
    unit.treeId = null; unit.mineId = null; unit.rockId = null; unit.farmId = null; unit.workPoint = null; unit.workReason = reason || '';
    return true;
}
function dispatchNote(world, state, demand) {
    if (!state.workers) return '尚无工人：先招工，才能采金伐木';
    const parts = [demand.note];
    if (demand.wood >= 2) parts.push('木材 ' + Math.floor(demand.woodStock) + '/' + Math.round(world.economy.config.woodStockTarget) + '，先加派伐木');
    if (!ownedSource(world, 'homeMine')) parts.push('家矿不在己方，暂无可采金矿');
    if (state.idle > 0) parts.push(state.idle + ' 名工人待派工');
    if (state.outer > 0) parts.push('外矿 ' + state.outer + ' 人作业中');
    if (demand.lumber) parts.push('林场已占：每趟木材 +' + Math.round(world.economy.config.lumberBonus * 100) + '%');
    if (state.stone > 0) parts.push('采石 ' + state.stone + ' 人作业中');
    if (state.food > 0) parts.push('收粮 ' + state.food + ' 人作业中');
    if (state.stuck > 0) parts.push(state.stuck + ' 名背货工人被堵在回城路上，正在换卸货点绕行');
    return parts.filter(Boolean).join('；');
}
/** 执行派工：只在岗位真正变化时改绑工人，背货中的工人先完成这一趟。 */
export function updateWorkerDispatch(world, dt) {
    const e = world.economy;
    if (!e) return null;
    const state = world.dispatch || (world.dispatch = { timer: 0, moved: 0 });
    state.timer = (Number(state.timer) || 0) - dt;
    if (state.timer > 0) return state;
    state.timer = 0.5;
    const demand = workerDemand(world);
    const workers = world.allies.filter(unit => unit.alive && unit.kind === 'worker' && unit.hp > 0);
    const home = ownedSource(world, 'homeMine');
    const outer = ownedSource(world, 'mine');
    const targets = { wood: 0, home: 0, stone: 0, food: 0, outer: 0 };
    // 先保基础伐木与家矿采金，再排采石与收粮，最后才轮到已占领的外矿。
    targets.wood = Math.min(demand.wood, workers.length);
    targets.home = Math.min(demand.homeSlots, Math.max(0, workers.length - targets.wood));
    targets.stone = Math.min(demand.stone, Math.max(0, workers.length - targets.wood - targets.home));
    targets.food = Math.min(demand.food, Math.max(0, workers.length - targets.wood - targets.home - targets.stone));
    targets.outer = Math.min(demand.outerSlots, Math.max(0, workers.length - targets.wood - targets.home - targets.stone - targets.food));
    const groups = { wood: [], home: [], stone: [], food: [], outer: [], idle: [] };
    workers.forEach(unit => groups[workerGroup(world, unit)].push(unit));
    const take = key => {
        const list = groups[key];
        for (let i = list.length - 1; i >= 0; i--) {
            if (list[i].carry > 0) continue;
            return list.splice(i, 1)[0];
        }
        return null;
    };
    const donorOrder = ['idle', 'outer', 'food', 'stone', 'home', 'wood'];
    let moved = 0;
    for (const key of ['wood', 'home', 'stone', 'food', 'outer']) {
        while (groups[key].length < targets[key]) {
            const donor = donorOrder.find(other => other !== key && groups[other].length > (targets[other] || 0));
            const unit = donor ? take(donor) : null;
            if (!unit) break;
            if (key === 'wood') assignWorker(unit, 'wood', null);
            else if (key === 'stone') assignWorker(unit, 'stone', null);
            else if (key === 'food') assignWorker(unit, 'food', null);
            else assignWorker(unit, 'gold', key === 'outer' ? outer : home);
            groups[key].push(unit);
            moved++;
        }
    }
    // 外矿不安全或已失守时，先把未背货的工人召回，背完这一趟再改岗位。
    if (demand.outerSlots === 0) {
        const recall = groups.outer.splice(0);
        recall.forEach(unit => {
            if (unit.carry > 0) { if (home) unit.minePreference = home.id; groups.outer.push(unit); return; }
            if (home) { assignWorker(unit, 'gold', home); groups.home.push(unit); }
            else if (idleWorker(unit, demand.note)) groups.idle.push(unit);
            moved++;
        });
    }
    // 没有可伐的树时，多出来的伐木工转为待派工，不空跑；采金超编的工人仍在家矿继续产出。
    if (demand.wood === 0) {
        const surplus = groups.wood.splice(0);
        surplus.forEach(unit => {
            if (idleWorker(unit, '附近没有可采的树，等新树或岗位')) { groups.idle.push(unit); moved++; }
            else groups.wood.push(unit);
        });
    }
    // 石料够用或口粮够吃后收回岗位，空出来的工人再按派工需求分配。
    ['stone', 'food'].forEach(key => {
        if ((targets[key] || 0) > 0) return;
        const list = groups[key].splice(0);
        list.forEach(unit => {
            if (idleWorker(unit, key === 'stone' ? '石料够了，采石工先待派工' : '口粮够了，收粮工先待派工')) { groups.idle.push(unit); moved++; }
            else groups[key].push(unit);
        });
    });
    state.workers = workers.length;
    state.wood = groups.wood.length;
    state.home = groups.home.length;
    state.stone = groups.stone.length;
    state.food = groups.food.length;
    state.outer = groups.outer.length;
    state.idle = groups.idle.length;
    state.stuck = workers.filter(unit => (Number(unit.haulStall) || 0) > 0.5).length;
    state.target = demand.target;
    state.woodLoad = loadSize(world, 'wood', { kind: 'tree' });
    state.lumberOwned = Boolean(demand.lumber);
    state.homeSlots = demand.homeSlots;
    state.outerSlots = demand.outerSlots;
    state.outerOwned = demand.outerOwned;
    state.outerSafe = demand.outerSafe;
    state.outerSeconds = demand.outerSeconds;
    state.note = dispatchNote(world, state, demand);
    // 外矿派工真正开始/撤回时各记一条，日报据此解释扩张收益从哪来。
    const wasOuter = Number(state.loggedOuter) || 0;
    if (world.log && ((state.outer > 0 && wasOuter === 0) || (state.outer === 0 && wasOuter > 0))) {
        world.log.push({ t: Math.round(world.elapsed || 0), kind: 'dispatch', text: state.outer > 0 ? '外矿开始派工 ' + state.outer + ' 人' : '外矿工人已撤回' });
        if (world.log.length > 60) world.log.shift();
    }
    state.loggedOuter = state.outer;
    state.moved = (Number(state.moved) || 0) + moved;
    return state;
}
