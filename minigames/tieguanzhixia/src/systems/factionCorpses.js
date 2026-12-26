import { CORPSE_RULES } from '../config/factions/boneLegion/mechanics.js';
import { moveCampaignUnit } from '../world/campaignNavigation.js';
import { playerAffordable, playerShortageText, payPlayerResources, vaultAfterDeposit } from './vaultCore.js';
import { aiPayResources } from './reserveCore.js';
import { stockOf } from './economyCore.js';

const WORKER_ARRIVE = 36;

export function isBoneLegionPlayer(world) {
    return world && world.faction && world.faction.id === 'bone-legion';
}

export function initCorpseState(world) {
    if (!world) return;
    if (!Array.isArray(world.corpses)) world.corpses = [];
    if (!Number.isFinite(Number(world.corpseStock))) world.corpseStock = 0;
}

function corpseValueOf(unit) {
    if (!unit || unit.kind === 'worker') return 0;
    if (unit.neutral) return CORPSE_RULES.neutralValue || 2;
    if (unit.raidBoss || unit.trialBoss) return CORPSE_RULES.heavyValue || 3;
    if (unit.heavy || unit.preferStructures) return CORPSE_RULES.heavyValue || 2;
    return CORPSE_RULES.defaultValue || 1;
}

export function spawnCorpse(world, x, y, value) {
    initCorpseState(world);
    const rules = CORPSE_RULES;
    const list = world.corpses;
    while (list.length >= (rules.maxOnField || 24)) list.shift();
    list.push({
        id: 'corpse:' + (++world.serial),
        x, y,
        value: Math.max(1, Math.floor(Number(value) || 1)),
        life: rules.lifeSeconds || 100,
        alive: true,
    });
}

export function noteBattleCorpse(world, unit) {
    if (!world || !unit || !isBoneLegionPlayer(world) || unit.kind === 'worker' || unit.corpseNoted) return;
    const value = corpseValueOf(unit);
    if (value <= 0) return;
    unit.corpseNoted = true;
    spawnCorpse(world, unit.x || 0, unit.y || 0, value);
}

function keepOf(world) {
    return (world.structures || []).find(item => item.alive && item.team === 'player' && item.kind === 'keep') || null;
}

/** 尸体价值换成金木石粮，并记入尸体库存供召骷髅。 */
export function convertCorpseValue(world, value, { vault = false } = {}) {
    const v = Math.max(0, Math.floor(Number(value) || 0));
    if (!world || v <= 0) return { gold: 0, wood: 0, stone: 0, food: 0, corpses: 0 };
    initCorpseState(world);
    world.corpseStock = Math.max(0, (Number(world.corpseStock) || 0) + v);
    const income = 1 + (Number(world.bonus && world.bonus.incomeMul) || 0);
    const gold = Math.max(0, Math.round(v * (Number(CORPSE_RULES.goldPerValue) || 0) * income));
    const wood = Math.max(0, Math.round(v * (Number(CORPSE_RULES.woodPerValue) || 0) * income));
    const stone = Math.max(0, Math.round(v * (Number(CORPSE_RULES.stonePerValue) || 0)));
    const food = Math.max(0, Math.round(v * (Number(CORPSE_RULES.foodPerValue) || 0)));
    const stock = stockOf(world);
    stock.gold = (Number(stock.gold) || 0) + gold;
    stock.wood = (Number(stock.wood) || 0) + wood;
    stock.stone = (Number(stock.stone) || 0) + stone;
    stock.food = (Number(stock.food) || 0) + food;
    if (vault && gold > 0) vaultAfterDeposit(world, { kind: 'gold', amount: gold });
    const e = world.economy;
    if (e) {
        e.deliveredGold = (Number(e.deliveredGold) || 0) + gold;
        e.deliveredWood = (Number(e.deliveredWood) || 0) + wood;
        e.deliveredStone = (Number(e.deliveredStone) || 0) + stone;
        e.deliveredFood = (Number(e.deliveredFood) || 0) + food;
    }
    return { gold, wood, stone, food, corpses: v };
}

function collectCorpse(world, corpse) {
    if (!corpse || !corpse.alive) return 0;
    corpse.alive = false;
    const v = Math.max(0, Math.floor(Number(corpse.value) || 0));
    convertCorpseValue(world, v);
    return v;
}

function harvestAt(world, x, y, radius) {
    let got = 0;
    for (const corpse of world.corpses || []) {
        if (!corpse.alive) continue;
        if (Math.hypot(corpse.x - x, corpse.y - y) > radius) continue;
        got += collectCorpse(world, corpse);
    }
    return got;
}

function tickGraveyard(world, dt) {
    const keep = keepOf(world);
    if (!keep) return;
    const interval = Math.max(4, Number(CORPSE_RULES.graveyardInterval) || 11);
    world.graveyardTimer = (Number(world.graveyardTimer) || interval) - dt;
    if (world.graveyardTimer > 0) return;
    world.graveyardTimer = interval;
    spawnCorpse(world, keep.x + 36, keep.y + 48, CORPSE_RULES.graveyardValue || 1);
}

/** 开局给亡骨一份尸体库存，并在王城旁放下墓场尸体，避免招魂经济空转。 */
export function seedBoneEconomy(world) {
    if (!isBoneLegionPlayer(world)) return;
    initCorpseState(world);
    const start = Math.max(0, Math.floor(Number(CORPSE_RULES.startStock) || 0));
    if ((Number(world.corpseStock) || 0) < start) world.corpseStock = start;
    world.graveyardTimer = Number(CORPSE_RULES.graveyardInterval) || 11;
    const keep = keepOf(world);
    if (!keep) return;
    if (!(world.corpses || []).some(item => item.alive)) {
        spawnCorpse(world, keep.x + 28, keep.y + 52, 1);
        spawnCorpse(world, keep.x - 24, keep.y + 58, 1);
    }
    if (world.dispatch) {
        world.dispatch.note = '掘墓工只收战场尸体，运回王城换成金木石粮；墓场会持续产出尸体。';
    }
}

/** 食尸鬼 / 英雄自动收尸；墓场按间隔在王城旁补尸体。掘墓工自己走路收尸，不在这里瞬收。 */
export function tickCorpseHarvest(world, dt) {
    if (!world || !(dt > 0) || !isBoneLegionPlayer(world)) return;
    initCorpseState(world);
    const rules = CORPSE_RULES;
    for (const corpse of world.corpses) {
        if (!corpse.alive) continue;
        corpse.life = Math.max(0, corpse.life - dt);
        if (corpse.life <= 0) corpse.alive = false;
    }
    world.corpses = world.corpses.filter(c => c.alive);
    tickGraveyard(world, dt);
    const hero = world.hero;
    if (hero && !hero.down) harvestAt(world, hero.x, hero.y, rules.heroHarvestRadius || 160);
    for (const unit of world.allies || []) {
        if (!unit.alive || !unit.corpseHarvest) continue;
        const r = Number(unit.corpseHarvest.radius) || rules.harvestRadius || 130;
        harvestAt(world, unit.x, unit.y, r);
    }
}

function nearestCorpse(world, unit) {
    let best = null, bestD = Infinity;
    for (const corpse of world.corpses || []) {
        if (!corpse.alive) continue;
        const d = Math.hypot(corpse.x - unit.x, corpse.y - unit.y);
        if (d < bestD) { bestD = d; best = corpse; }
    }
    return best;
}

/** 掘墓工：找尸体 → 背回王城 → 换成资源。不采矿、不伐木、不收粮。 */
export function updateBoneWorker(world, unit, dt) {
    if (!world || !unit || !unit.alive || !(dt > 0) || !isBoneLegionPlayer(world)) return;
    initCorpseState(world);
    const keep = keepOf(world);
    if (!keep) return;
    const drop = (world.economy && world.economy.dropOff) || { x: keep.x, y: keep.y + 60 };
    if (unit.carryKind === 'corpse' && unit.carry > 0) {
        if (Math.hypot(unit.x - drop.x, unit.y - drop.y) > WORKER_ARRIVE) {
            unit.state = 'haul';
            unit.moving = true;
            moveCampaignUnit(world, unit, drop.x, drop.y, unit.speed || 100, dt, 24);
            return;
        }
        convertCorpseValue(world, unit.carry, { vault: true });
        unit.carry = 0;
        unit.carryKind = '';
        unit.state = 'idle';
        unit.moving = false;
        return;
    }
    const corpse = nearestCorpse(world, unit);
    if (!corpse) {
        unit.state = 'idle';
        unit.moving = false;
        return;
    }
    const reach = Number(CORPSE_RULES.workerHarvestRadius) || 42;
    if (Math.hypot(unit.x - corpse.x, unit.y - corpse.y) > reach) {
        unit.state = 'harvest';
        unit.moving = true;
        moveCampaignUnit(world, unit, corpse.x, corpse.y, unit.speed || 100, dt, 28);
        return;
    }
    unit.carry = Math.max(1, Math.floor(Number(corpse.value) || 1));
    unit.carryKind = 'corpse';
    corpse.alive = false;
    unit.state = 'haul';
    unit.moving = false;
}

/** 掘墓工倒下时把背上的尸体丢回战场。 */
export function dropBoneWorkerCargo(world, worker) {
    if (!isBoneLegionPlayer(world) || !worker) return;
    if (worker.carryKind !== 'corpse' || !(worker.carry > 0)) return;
    spawnCorpse(world, worker.x || 0, worker.y || 0, worker.carry);
    worker.carry = 0;
    worker.carryKind = '';
}

/** 解析训练价：有足够尸体时扣尸体并减免口粮/金币。 */
export function resolveCorpseTrainCost(world, type) {
    const cost = Object.assign({}, type && type.cost ? type.cost : {});
    if (!isBoneLegionPlayer(world) || !type) return { cost, corpses: 0 };
    const need = Math.max(0, Math.floor(Number(type.corpseCost) || 0));
    if (need <= 0) return { cost, corpses: 0 };
    const stock = Math.floor(Number(world.corpseStock) || 0);
    const use = Math.min(need, stock);
    if (use <= 0) return { cost, corpses: type.corpseRequired ? need : 0 };
    cost.food = Math.max(0, (Number(cost.food) || 0) - use * 3);
    cost.gold = Math.max(0, (Number(cost.gold) || 0) - use * 5);
    return { cost, corpses: use };
}

export function corpseTrainAffordable(world, type) {
    if (!type) return false;
    if (isBoneLegionPlayer(world) && type.corpseRequired) {
        const need = Math.max(0, Number(type.corpseCost) || 0);
        if (need > 0 && (Number(world.corpseStock) || 0) < need) return false;
    }
    const { cost } = resolveCorpseTrainCost(world, type);
    return playerAffordable(world, cost);
}

export function corpseTrainShortage(world, type) {
    if (isBoneLegionPlayer(world) && type && type.corpseRequired) {
        const need = Math.max(0, Number(type.corpseCost) || 0);
        if (need > 0 && (Number(world.corpseStock) || 0) < need) return '尸体不足（需要 ' + need + '，现有 ' + Math.floor(Number(world.corpseStock) || 0) + '）';
    }
    const { cost } = resolveCorpseTrainCost(world, type);
    return playerShortageText(world, cost);
}

/** 玩家招兵实付：返回金库构成、实付价与尸体数，供退单按实付退回。 */
export function payCorpseTrain(world, type) {
    const { cost, corpses } = resolveCorpseTrainCost(world, type);
    const corpsesPaid = Math.max(0, Number(corpses) || 0);
    if (corpsesPaid > 0) world.corpseStock = Math.max(0, (Number(world.corpseStock) || 0) - corpsesPaid);
    const paidVault = payPlayerResources(world, cost);
    const paidCost = Object.assign({}, cost);
    return { paidVault, paidCost, corpsesPaid };
}

/** 城主 AI 招兵：尸体不足时骷髅不能下单。 */
export function aiCorpseTrainBlocked(world, type) {
    if (!isBoneLegionPlayer(world) || !type || !type.corpseRequired) return false;
    const need = Math.max(0, Number(type.corpseCost) || 0);
    return need > 0 && (Number(world.corpseStock) || 0) < need;
}

export function aiPayCorpseTrain(world, type) {
    const { cost, corpses } = resolveCorpseTrainCost(world, type);
    if (corpses > 0) world.corpseStock = Math.max(0, (Number(world.corpseStock) || 0) - corpses);
    aiPayResources(world, cost);
}
