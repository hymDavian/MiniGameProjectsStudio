// 随机对战的指挥层：军令、守备额度、兵种配比、招募训练、修建箭塔、国王令与军需。
// 与战役里玩家能下达的每一条战斗指令保持同一套含义，只是对象换成随机战场的多方营寨。
import { MIX_LEVELS, POINT_GUARD_RULES, pointBuildChoice } from '../config/campaign.js';
import { DEFAULT_FACTION_ID, unitsOf, randomBattleUnitsOf, randomBattleMixOf } from '../config/factions/registry.js';
import { pointGuardLimit } from './campaign.js';
import { playerAffordable, payPlayerResources, refundPlayerResources } from './vaultCore.js';
import { corpseTrainAffordable, corpseTrainShortage, resolveCorpseTrainCost } from './factionCorpses.js';
import { scaledTowerCost } from './factionSpecialization.js';
import { advanceTrainingQueue, postGuardTotal } from './ordersCore.js';
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { campaignEnemyVisible } from './campaignOrders.js';
import { isSquadCombatant, isOfficer, kingOrderUnits } from './battleRules.js';
import { supportAdjustedStation, scoutPatrolStation } from './formationAi.js';

// 随机对战可招募兵种按阵营配置动态枚举（人族含弩手；默认配比弩手为 0）；
// 随机战场没有科技建筑，所以带 unlock 的兵种也直接开放。不再写死人族兵种 id 与名称。
const LOG_LIMIT = 8;
function battleFactionId(world) {
    return world && world.faction ? world.faction.id : DEFAULT_FACTION_ID;
}
function battleKinds(world) {
    const pool = unitsOf(battleFactionId(world));
    return randomBattleUnitsOf(battleFactionId(world)).filter(id => Boolean(pool[id]) && id !== 'worker');
}
function battleKindName(world, kind) {
    const type = unitsOf(battleFactionId(world))[kind];
    return type && type.name ? type.name : (kind || '兵种');
}
function battleMix(world) {
    const base = randomBattleMixOf(battleFactionId(world));
    const own = world.mix && typeof world.mix === 'object' ? world.mix : {};
    Object.keys(own).forEach(id => {
        if (base[id] === undefined) return;
        const value = Number(own[id]);
        if (Number.isFinite(value)) base[id] = clamp(Math.round(value), 0, 3);
    });
    return base;
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
// 编制、岗位、招募都只算战斗单位：工人不进编制、不站岗、不听军令。
const squadOf = (world, team) => world.allies.filter(unit => isSquadCombatant(unit) && (!team || unit.team === team));
const keepOf = world => world.structures.find(item => item.alive && item.team === 'player' && item.kind === 'keep');
// 分点驻守岗位（mine / pass / lumber）：改王城守备额度、集合回城与国王令都不动这批人。
const postRole = role => Boolean(role) && POINT_GUARD_RULES.posts.some(post => post.role === role);
const CAPTURE_KINDS = ['mine', 'lumberCamp', 'pass'];
// 分点守备合计与资源扣退统一走共享 ordersCore/economyCore：postGuardTotal(world, pointGuardLimit) 按名额与上限取和。
// 点位探明判定：直接读随机世界那张三态迷雾表（已探索或当前可见都算探明）。
function pointSeen(world, item) {
    const fog = world.fog;
    if (!fog || !fog.state) return true;
    const x = Math.floor(item.x / fog.cell), y = Math.floor(item.y / fog.cell);
    if (!(x >= 0 && y >= 0 && x < fog.cols && y < fog.rows)) return false;
    return fog.state[y * fog.cols + x] > 0;
}

export function pushLog(world, kind, text) {
    if (!Array.isArray(world.log)) world.log = [];
    world.log.push({ t: Math.max(0, Math.round(world.elapsed || 0)), kind, text });
    if (world.log.length > LOG_LIMIT) world.log.shift();
}

export function costText(cost) {
    const parts = [];
    if (cost.gold) parts.push('金 ' + cost.gold);
    if (cost.wood) parts.push('木 ' + cost.wood);
    if (cost.stone) parts.push('石 ' + cost.stone);
    if (cost.food) parts.push('粮 ' + cost.food);
    return parts.join(' ') || '免费';
}
// 金木石粮只有一份库存：采运入库/扣费/退款统一走 economyCore（world.resources 与 world.supply 同一对象）。
/** 开局把玩家这一局的军需、编制、守备、配比与军令全部就位。 */
export function initBattleOrders(world, bonus) {
    const rules = RANDOM_BATTLE;
    const extra = bonus || {};
    // 金木石粮只有一份账本：world.resources 与战役同名同义，world.supply 指向同一个对象，
    // 军需读写、工人入库与界面读数都认这一份。
    const resMul = world.mapMeta && Number.isFinite(Number(world.mapMeta.resourceStartMul)) ? Number(world.mapMeta.resourceStartMul) : 1;
    world.resources = {
        gold: Math.round(rules.supply.start.gold * resMul),
        wood: Math.round(rules.supply.start.wood * resMul),
        stone: 0,
        food: Math.round(rules.supply.start.food * resMul),
    };
    if (extra.startResource) world.resources.gold += extra.startResource;
    world.supply = world.resources;
    world.cap = rules.cap + (extra.capBonus || 0);
    // 王城守备与矿点/关隘/林场各自一份额度，三者加机动不超过总编制（与战役同一套口径）。
    world.quotas = { guard: Math.min(world.cap, rules.quota.default), mine: 0, pass: 0, lumberCamp: 0 };
    world.pointGuard = {};
    POINT_GUARD_RULES.posts.forEach(post => { world.pointGuard[post.kind] = POINT_GUARD_RULES.defaultMode; });
    // 默认配比按本族配置（人族沿用盾弓各 2 档；新阵营取 randomBattle.mix 或前两个兵种）。
    world.mix = randomBattleMixOf(battleFactionId(world));
    world.kingOrders = rules.kingOrders + (extra.kingOrderBonus || 0);
    world.kingOrdersMax = world.kingOrders;
    world.training = [];
    world.builds = [];
    world.command = { type: 'follow', targetId: '', label: '跟随英雄', revision: 0 };
    world.trainSerial = 0;
    world.buildSerial = 0;
    world.productionCursor = 0;
    world.stats.orders = world.stats.orders || 0;
    world.stats.recruited = 0;
    world.stats.built = 0;
    world.stats.quotaChanges = 0;
    world.stats.mixChanges = 0;
}

/** 可下令的目标：敌方建筑可进攻，己方与盟友建筑可驻守，中立点位探明后可派兵占领。 */
export function randomTargets(world) {
    // 迷雾里还没探明的敌方建筑不进目标列表，和小地图、战况读数同一口径；
    // 野外点位也读同一张迷雾表，未探明之前不摆在目标列表里。
    return world.structures.filter(item => {
        if (!item.alive) return false;
        if (item.team === 'enemy') return !world.fog || campaignEnemyVisible(world, item);
        // 商路路障不是能驻守的点，也不当命令目标：英雄本人改用交互按钮攻击；跟随英雄的普通部队仍可顺手拆。
        if (item.kind === 'barricade') return false;
        // 分点箭塔不是驻守目标：守的是点位本身，塔自己开火。
        if (item.kind === 'pointTower') return false;
        if (CAPTURE_KINDS.indexOf(item.kind) !== -1) return item.team === 'player' || pointSeen(world, item);
        // 商路遗迹：未探明前要先看到它才进列表，探明后不再当目标。
        if (item.kind === 'ruins') return !item.explored && (!world.fog || pointSeen(world, item));
        return true;
    }).map(item => ({
        id: item.id, name: item.name, kind: item.kind, team: item.team, faction: item.faction,
        side: item.team === 'enemy' ? 'attack' : 'defend',
    }));
}

function resetMobileRoutes(world) {
    world.allies.forEach(unit => {
        if (!unit.alive || unit.kind === 'worker' || unit.team !== 'player' || unit.role === 'guard' || postRole(unit.role)) return;
        unit.navigationRoute = null;
        unit.state = 'march';
    });
}

export function setRandomCommand(world, type, targetId) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    if (type === 'follow' || type === 'regroup') {
        const label = type === 'follow' ? '跟随英雄' : '集合回城';
        world.command = { type, targetId: '', label, revision: (world.command ? world.command.revision : 0) + 1 };
        world.stats.commandChanges++;
        resetMobileRoutes(world);
        world.feedback = type === 'follow'
            ? '军令：机动部队跟随英雄，遇敌接战、遇敌方建筑就拆。'
            : '军令：机动部队回王城集合，守备继续留守。';
        pushLog(world, 'order', world.feedback);
        return '';
    }
    if (type !== 'attack' && type !== 'defend') return '只能选择跟随、进攻、驻守或集合。';
    const target = world.structures.find(item => item.id === targetId);
    if (!target || !target.alive) return '该建筑已不存在，请重新选择目标。';
    if (type === 'attack' && target.team !== 'enemy') return '只能进攻敌方建筑，己方与盟友建筑可以驻守。';
    if (type === 'attack' && world.fog && !campaignEnemyVisible(world, target)) return '这个敌方建筑还没探明：先派英雄或部队看一眼再下令。';
    if (type === 'defend' && target.team === 'enemy') return '敌方建筑不能驻守，请先下达进攻。';
    const label = (type === 'attack' ? '进攻 ' : '驻守 ') + target.name;
    world.command = { type, targetId: target.id, label, revision: (world.command ? world.command.revision : 0) + 1 };
    world.stats.commandChanges++;
    resetMobileRoutes(world);
    world.feedback = '军令：' + label + '（只调机动部队，守备仍守王城）。';
    pushLog(world, 'order', world.feedback);
    return '';
}

/** 守备额度：留守王城的名额，其余为随军机动；改额度只换岗位，不凭空多出兵。 */
export function setRandomQuota(world, guard) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const max = Math.min(world.cap - postGuardTotal(world, pointGuardLimit), RANDOM_BATTLE.quota.max);
    const value = clamp(Math.round(Number(guard) || 0), RANDOM_BATTLE.quota.min, Math.max(RANDOM_BATTLE.quota.min, max));
    world.quotas.guard = value;
    world.stats.quotaChanges++;
    const squad = squadOf(world, 'player');
    let guards = squad.filter(unit => unit.role === 'guard').length;
    for (let i = 0; i < squad.length && guards < value; i++) {
        if (squad[i].role === 'guard' || postRole(squad[i].role)) continue;
        squad[i].role = 'guard';
        squad[i].navigationRoute = null;
        guards++;
    }
    for (let i = squad.length - 1; i >= 0 && guards > value; i--) {
        if (squad[i].role !== 'guard') continue;
        squad[i].role = 'mobile';
        squad[i].navigationRoute = null;
        guards--;
    }
    world.feedback = '守备 ' + value + ' 名留守王城，机动 ' + Math.max(0, squad.length - value) + ' 名随军出动。';
    pushLog(world, 'quota', world.feedback);
    return '';
}

/** 分点驻守额度改动后立刻调岗：只从「回归机动部队」里抽人，王城守备与其它分点驻军都不动。 */
export function syncPointGuards(world) {
    if (!world || !Array.isArray(world.allies)) return;
    const squad = squadOf(world, 'player');
    POINT_GUARD_RULES.posts.forEach(post => {
        const want = Math.min(Math.max(0, Math.round(Number(world.quotas && world.quotas[post.kind]) || 0)), pointGuardLimit(world, post.kind));
        let have = 0;
        for (const unit of squad) {
            if (unit.role !== post.role) continue;
            if (have < want) { have++; continue; }
            unit.role = 'mobile';
            unit.navigationRoute = null;
            unit.state = 'march';
        }
        for (let i = 0; i < squad.length && have < want; i++) {
            const unit = squad[i];
            if (unit.role !== 'mobile') continue;
            unit.role = post.role;
            unit.navigationRoute = null;
            unit.state = 'march';
            have++;
        }
    });
}

export function setRandomMix(world, kind, level) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const kinds = battleKinds(world);
    if (kinds.indexOf(kind) === -1) return '本族随机对战可调兵种：' + kinds.map(id => battleKindName(world, id)).join('、') + '。';
    const value = clamp(Math.round(Number(level) || 0), 0, 3);
    const next = battleMix(world);
    next[kind] = value;
    world.mix = next;
    world.stats.mixChanges++;
    world.feedback = '兵种配比：' + kinds.map(id => battleKindName(world, id) + MIX_LEVELS[Math.max(0, Math.min(3, Number(next[id]) || 0))].label).join('、')
        + '，营寨按档位补兵。';
    pushLog(world, 'mix', world.feedback);
    return '';
}

/** 营寨按配比档位决定下一个补出来的兵种；四档全停在 0 时兜底出本族第一个可招募兵种（人族为盾兵），不会卡住生产。 */
export function pickProductionKind(world) {
    const kinds = battleKinds(world);
    if (!kinds.length) return '';
    const mix = battleMix(world);
    const weights = kinds.map(id => Math.max(0, Math.round(mix[id] || 0)));
    const total = weights.reduce((sum, value) => sum + value, 0);
    if (total <= 0) return kinds[0];
    world.productionCursor = (world.productionCursor || 0) + 1;
    let cursor = world.productionCursor % total;
    for (let i = 0; i < kinds.length; i++) {
        if (cursor < weights[i]) return kinds[i];
        cursor -= weights[i];
    }
    return kinds[0];
}

// 招兵花费与工期受发展科技影响（「船坞」打 8.5 折、「兵营」训练快 20%），没建成时就是原价原工期。
export function recruitCost(world, base) {
    const dev = world.develop;
    const mul = dev && Number.isFinite(dev.recruitCostMul) && dev.recruitCostMul > 0 ? dev.recruitCostMul : 1;
    if (mul === 1) return Object.assign({}, base);
    return {
        gold: Math.round((base.gold || 0) * mul), wood: Math.round((base.wood || 0) * mul),
        stone: Math.round((base.stone || 0) * mul), food: Math.round((base.food || 0) * mul),
    };
}
export function recruitSeconds(world, type) {
    const dev = world.develop;
    const mul = dev && Number.isFinite(dev.trainMul) && dev.trainMul > 0 ? dev.trainMul : 1;
    return Math.max(1, Math.round(type.train * mul));
}

export function recruitRandom(world, kind) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const pool = unitsOf(world.faction ? world.faction.id : DEFAULT_FACTION_ID);
    const type = pool[kind];
    if (!type || battleKinds(world).indexOf(kind) === -1) return '本族随机对战可招募：' + battleKinds(world).map(id => battleKindName(world, id)).join('、') + '。';
    const squad = squadOf(world, 'player').length;
    if (squad + world.training.length >= world.cap) return '编制已满：王城最多 ' + world.cap + ' 名，等腾出名额再招。';
    if (!corpseTrainAffordable(world, type)) return '军需不够：' + corpseTrainShortage(world, type) + '。';
    const resolved = resolveCorpseTrainCost(world, type);
    const cost = recruitCost(world, resolved.cost);
    const corpsesPaid = resolved.corpses || 0;
    if (corpsesPaid > 0) world.corpseStock = Math.max(0, (Number(world.corpseStock) || 0) - corpsesPaid);
    // 玩家招募：金币金库优先→公共库存；订单记录 paidVault，退单时按原支付构成退回。
    const paidVault = payPlayerResources(world, cost);
    const seconds = recruitSeconds(world, type);
    // 订单存下当时真正付的价与金库支付构成，退单时按同一份退回。
    world.training.push({ id: 'train:' + (++world.trainSerial), kind, cost, paidVault, corpsesPaid, remaining: seconds, total: seconds });
    world.feedback = '开始训练' + battleKindName(world, kind) + '（' + seconds + ' 秒，' + costText(cost) + '），练成后在王城旁到岗。';
    pushLog(world, 'train', '招募' + battleKindName(world, kind));
    return '';
}

export function cancelRandomTraining(world) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    if (!world.training.length) return '没有在训练的新兵。';
    const job = world.training.pop();
    const pool = unitsOf(world.faction ? world.faction.id : DEFAULT_FACTION_ID);
    const type = pool[job.kind];
    const back = job.cost || (type ? type.cost : null);
    // 玩家训练退单按原支付构成退回（paidVault 回金库、其余回公共库存）；旧订单无 paidVault 时全回库存。
    if (back) refundPlayerResources(world, back, job.paidVault, { recordRefund: true });
    if (job.corpsesPaid > 0) world.corpseStock = (Number(world.corpseStock) || 0) + job.corpsesPaid;
    world.feedback = '已退单，退回 ' + (back ? costText(back) : '军需') + '。';
    pushLog(world, 'train', '退回' + battleKindName(world, job.kind) + '训练');
    return '';
}

export function buildRandomTower(world) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const rule = RANDOM_BATTLE.tower;
    if (world.builds.some(job => job.kind === 'tower')) return '箭塔正在施工，等它落成再动工。';
    if (world.structures.filter(item => item.alive && item.built && item.kind === 'tower').length >= rule.limit) return '王城周围最多 ' + rule.limit + ' 座箭塔。';
    if (!keepOf(world)) return '王城已被攻破，无法施工。';
    const towerCost = scaledTowerCost(world, rule.cost);
    if (!playerAffordable(world, towerCost)) return '军需不够：箭塔要 ' + costText(towerCost) + '。';
    payPlayerResources(world, towerCost);
    world.builds.push({ id: 'build:' + (++world.buildSerial), kind: 'tower', remaining: rule.seconds, total: rule.seconds });
    world.feedback = '开工修建箭塔（' + rule.seconds + ' 秒），落成后会自动射击靠近王城的敌军，连飞行兵也打。';
    pushLog(world, 'build', '开工修建箭塔');
    return '';
}

/** 分点箭塔：占下的点位旁修一座塔，成本、工期与火力沿用战役那份箭塔工事；随机对战没有城主排程，由玩家直接下令。 */
export function buildPointTower(world, pointId, pointKind) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const choice = pointBuildChoice('tower');
    const point = (world.structures || []).find(item => item.alive && CAPTURE_KINDS.indexOf(item.kind) !== -1
        && ((pointId && item.id === pointId) || (!pointId && pointKind && item.kind === pointKind)));
    if (!point) return '找不到这个野外点位。';
    if (point.team !== 'player') return point.name + '还没占下来：先派部队占下，才能在点旁修箭塔。';
    if (world.structures.some(item => item.alive && item.kind === 'pointTower' && item.postId === point.id)) return point.name + '已经有箭塔了。';
    if ((world.builds || []).some(job => job.kind === 'pointTower' && job.pointId === point.id)) return point.name + '的箭塔正在施工，等它落成再动工。';
    const towerCost = scaledTowerCost(world, choice.cost);
    if (!playerAffordable(world, towerCost)) return '军需不够：' + point.name + '箭塔要 ' + costText(towerCost) + '。';
    payPlayerResources(world, towerCost);
    world.builds.push({
        id: 'build:' + (++world.buildSerial), kind: 'pointTower', pointId: point.id, pointKind: point.kind,
        remaining: choice.seconds, total: choice.seconds,
    });
    world.feedback = point.name + '箭塔开工（' + choice.seconds + ' 秒）：' + choice.brief + '；点位丢了就哑火。';
    pushLog(world, 'build', '开工修建' + point.name + '箭塔');
    return '';
}

/** 国王令：全体部队回满血，并按配比在王城补两名援兵；次数用完就没了。 */
export function useRandomKingOrder(world, spawnUnit) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    if (world.kingOrders <= 0) return '国王令已用完。';
    world.kingOrders--;
    world.stats.orders++;
    const kind = pickProductionKind(world);
    const faction = world.factions.find(item => item.team === 'player');
    let recruited = 0;
    // 编制口径与 recruitRandom/stepProduction 一致：场上小队 + 已付款在训订单都占名额，不能靠国王令超编。
    // （战役 useKingOrder 走的 spawnUnit 已把在训队列计入编制；随机战 spawnBattleUnit 不做这层校验，必须在此补。）
    let committed = squadOf(world, 'player').length + (Array.isArray(world.training) ? world.training.length : 0);
    for (let i = 0; i < 2 && faction; i++) {
        if (committed >= world.cap) break;
        if (spawnUnit && spawnUnit(world, faction, kind)) { recruited++; committed++; }
    }
    // 国王令回血用共享 kingOrderUnits：显式含带队官与工人/雇佣兵/AI 盟友，仍不含英雄（英雄另有回城/治疗手段）。
    for (const unit of kingOrderUnits(world)) unit.hp = unit.maxHp;
    world.feedback = '国王令：全体部队回满血'
        + (recruited > 0 ? '，王城增援 ' + recruited + ' 名' + battleKindName(world, kind) : '（编制已满，没有新增援兵）') + '。';
    pushLog(world, 'order', world.feedback);
    return '';
}

/** 军需按时间入库，训练与施工按子步推进；生成单位与落成建筑交给宿主实现。 */
export function stepBattleOrders(world, dt, hooks) {
    if (!world.supply) return;
    // 资源只靠工人卸货入库（见 randomBattleEconomy），这里不再按时间白给，只推进训练与施工。
    // 训练队列推进/出队统一走共享 ordersCore：随机没有建造位限制，全部订单都推进；
    // 到期项自尾向头出队并结算，顺序与旧的反向 for 循环（先尾后头 spawn/播报）一致。
    const finished = advanceTrainingQueue(world.training, dt, { slots: world.training.length, drain: 'all' });
    for (const job of finished) {
        const faction = world.factions.find(item => item.team === 'player');
        if (!hooks || !hooks.spawnUnit || !faction) continue;
        const unit = hooks.spawnUnit(world, faction, job.kind);
        if (!unit) continue;
        world.stats.recruited++;
        pushLog(world, 'train', battleKindName(world, job.kind) + '训练完成，到岗');
        world.feedback = battleKindName(world, job.kind) + '练成，已在王城旁到岗。';
    }
    for (let i = world.builds.length - 1; i >= 0; i--) {
        const job = world.builds[i];
        job.remaining -= dt;
        if (job.remaining > 0) continue;
        world.builds.splice(i, 1);
        if (hooks && hooks.completeBuild) hooks.completeBuild(world, job);
    }
}

/** 击杀与拆建筑都往军需里添一笔，打得好就补得更快；一次性奖励另记台账，不算采运入库。 */
export function rewardSupply(world, kind) {
    if (!world.supply) return;
    const reward = RANDOM_BATTLE.supply[kind];
    if (!reward) return;
    world.supply.gold += reward.gold || 0;
    world.supply.wood += reward.wood || 0;
    world.supply.food += reward.food || 0;
    const e = world.economy;
    if (e) {
        e.bonusGold = (e.bonusGold || 0) + (reward.gold || 0);
        e.bonusWood = (e.bonusWood || 0) + (reward.wood || 0);
        e.bonusFood = (e.bonusFood || 0) + (reward.food || 0);
    }
}

/** 玩家一方的军令与守备决定每个单位去哪；盟友营寨仍按自己的路线助战。 */
export function battleUnitPost(world, unit) {
    const hero = world.hero;
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    const home = keep || hero;
    if (unit.team !== 'player') {
        const own = world.structures.find(item => item.id === (unit.faction + '-keep')) || home;
        return { anchor: own, engageRadius: RANDOM_BATTLE.aggro.unit, structureReach: Infinity, autonomous: true };
    }
    if (unit.role === 'guard') return { anchor: home, engageRadius: 300, structureReach: 0, guard: true };
    // 带队官：岗位由自己的按钮定（跟随英雄 / 守王城），不占编制也不听军令；只由 stepRandomOfficer 驱动。
    if (isOfficer(unit)) {
        if (world.officerMode === 'hold') return { anchor: home, engageRadius: 320, structureReach: 0, guard: true };
        return { anchor: hero, engageRadius: RANDOM_BATTLE.aggro.heroSquad, structureReach: RANDOM_BATTLE.aggro.structure, follow: true };
    }
    // 分点驻守：只守自己被分到的那个点，按「死守 / 就近支援」决定出手范围，不跟军令与国王令跑。
    const post = POINT_GUARD_RULES.posts.find(entry => entry.role === unit.role);
    if (post) {
        const point = world.structures.find(item => item.kind === post.kind && item.alive);
        if (point) {
            const mode = (world.pointGuard && world.pointGuard[post.kind]) || POINT_GUARD_RULES.defaultMode;
            return {
                anchor: point,
                engageRadius: mode === 'hold' ? POINT_GUARD_RULES.holdLeash : POINT_GUARD_RULES.supportLeash,
                structureReach: 0, guard: true,
            };
        }
    }
    const command = world.command || { type: 'follow', targetId: '' };
    if (command.type === 'attack' || command.type === 'defend') {
        const target = world.structures.find(item => item.id === command.targetId && item.alive);
        if (target) {
            return command.type === 'attack'
                ? { anchor: target, engageRadius: 240, structureReach: Infinity, focus: target }
                : { anchor: target, engageRadius: 320, structureReach: 0, hold: true };
        }
    }
    if (command.type === 'regroup') return { anchor: home, engageRadius: 240, structureReach: 0, hold: true };
    return { anchor: hero, engageRadius: RANDOM_BATTLE.aggro.heroSquad, structureReach: RANDOM_BATTLE.aggro.structure, follow: true };
}

/** 站到锚点周围的一格；王城、建筑与英雄用不同半径，避免全部挤在同一个点。 */
export function battleStation(world, unit, anchor) {
    const index = (Number(String(unit.id).split(':')[1]) || 0) % 10;
    const angle = index / 10 * Math.PI * 2;
    let base;
    if (anchor && anchor.kind) {
        const radius = (anchor.radius || 100) + 74;
        base = { x: anchor.x + Math.cos(angle) * radius, y: anchor.y + Math.sin(angle) * radius };
    } else {
        base = { x: anchor.x + Math.cos(angle) * 115, y: anchor.y + Math.sin(angle) * 92 };
    }
    return scoutPatrolStation(world, unit, supportAdjustedStation(world, anchor, base, unit));
}
