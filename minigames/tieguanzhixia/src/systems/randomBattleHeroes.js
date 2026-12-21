// 随机战场的英雄队伍与装备：一名带队官跟着英雄或守王城，击杀掉落装备可以拾取、装备；强度套用局外槽位强化。
// 只读写随机世界自己的字段（world.officer / world.gear / world.loot），不改战役那套英雄、成长与存档。
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { campaignCanWalk } from '../world/campaignNavigation.js';
import { pushLog } from './randomBattleOrders.js';
import { slotUpgradeMul } from '../config/campaignExpansion.js';

const GEAR_RULE = RANDOM_BATTLE.gear;

function keepOf(world) {
    return world.structures.find(item => item.alive && item.team === 'player' && item.kind === 'keep') || null;
}
function spotNear(world, x, y, radius) {
    if (campaignCanWalk(world, x, y)) return { x, y };
    for (let r = 40; r <= 260; r += 40) {
        for (let i = 0; i < 8; i++) {
            const angle = i / 8 * Math.PI * 2;
            const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r;
            if (campaignCanWalk(world, px, py)) return { x: px, y: py };
        }
    }
    const home = keepOf(world) || world.hero;
    return { x: home.x + (radius || 90), y: home.y };
}
const defOf = item => (GEAR_RULE.defs || []).find(def => def.id === item.definition) || null;
// 装备名字不再带局内档位：单件等级已移除，强化只看局外槽位。
function gearName(item) {
    const def = defOf(item);
    return def ? def.name : '战利品';
}
function gearEffect(world, item) {
    const def = defOf(item);
    if (!def) return { attack: 0, health: 0 };
    const level = world.metaSnapshot && world.metaSnapshot.slotUpgrades ? (world.metaSnapshot.slotUpgrades[def.slot] || 0) : 0;
    const mul = slotUpgradeMul(level);
    return { attack: def.attack * mul, health: def.health * mul };
}

/** 开局把带队官放到王城旁边，并建好装备账本。 */
export function createBattleHeroes(world) {
    const rule = GEAR_RULE.officer;
    const keep = keepOf(world);
    const base = keep || (world.factions || []).find(item => item.team === 'player') || world.hero;
    const spot = spotNear(world, base.x + 96, base.y + 120, 96);
    const officer = {
        id: 'officer:1', kind: 'officer', role: 'officer', faction: 'player', team: 'player',
        x: spot.x, y: spot.y, spawnX: spot.x, spawnY: spot.y,
        hp: rule.hp, maxHp: rule.hp, alive: true, down: false, retreat: 0, radius: rule.radius,
        speed: rule.speed, attack: rule.attack, range: rule.range, interval: rule.interval, cooldown: 0,
        facing: { x: 1, y: 0 }, moving: false, hurtTime: 0, state: 'march',
        targetId: '', navigationRoute: null, stallTime: 0,
    };
    world.allies.push(officer);
    world.officer = officer;
    world.officerMode = 'follow';
    // 渲染层按 world.roster.officer 用英雄造型画带队官，并显示「机动官 / 守备官」。
    world.roster = Object.assign({}, world.roster || {}, { officer });
    world.gear = {
        items: [], serial: 0, kills: 0, hero: '', officer: '',
        heroAttack: 1, heroHealth: 1, officerAttack: 1, officerHealth: 1,
    };
    world.loot = world.loot || [];
    refreshGear(world, 'hero');
    refreshGear(world, 'officer');
    return world.gear;
}

// 把某一件装备的加成乘到英雄/带队官身上：只乘倍率差，科技与成长已经乘上的加成不受影响。
function refreshGear(world, target) {
    const gear = world.gear;
    if (!gear) return;
    const item = gear.items.find(entry => entry.id === gear[target]) || null;
    const effect = item ? gearEffect(world, item) : { attack: 0, health: 0 };
    const prevAttack = Number(gear[target + 'Attack']) || 1;
    const prevHealth = Number(gear[target + 'Health']) || 1;
    const nextAttack = Math.max(0.2, 1 + effect.attack);
    const nextHealth = Math.max(0.2, 1 + effect.health);
    if (target === 'hero') {
        if (world.combatConfig) world.combatConfig.heroAttack = (Number(world.combatConfig.heroAttack) || 1) * (nextAttack / prevAttack);
        const hero = world.hero;
        if (hero && hero.maxHealth > 0) {
            const ratio = hero.maxHealth ? hero.health / hero.maxHealth : 1;
            hero.maxHealth = Math.max(1, hero.maxHealth * (nextHealth / prevHealth));
            hero.health = Math.min(hero.maxHealth, Math.max(1, Math.round(hero.maxHealth * ratio)));
        }
    } else if (target === 'officer' && world.officer) {
        const officer = world.officer;
        officer.attack = Math.max(1, officer.attack * (nextAttack / prevAttack));
        const ratio = officer.maxHp > 0 ? officer.hp / officer.maxHp : 1;
        officer.maxHp = Math.max(1, officer.maxHp * (nextHealth / prevHealth));
        officer.hp = Math.min(officer.maxHp, Math.max(1, Math.round(officer.maxHp * ratio)));
    }
    gear[target + 'Attack'] = nextAttack;
    gear[target + 'Health'] = nextHealth;
}

/** 击杀计数：每 dropEvery 个击杀在倒下的敌兵位置掉一件可拾取的装备。 */
export function noteBattleKill(world, enemy) {
    const gear = world.gear;
    if (!gear || !enemy) return;
    gear.kills = (Number(gear.kills) || 0) + 1;
    if (gear.kills % GEAR_RULE.dropEvery !== 0) return;
    const defs = GEAR_RULE.defs || [];
    if (!defs.length) return;
    const def = defs[(gear.serial + (world.options ? world.options.seed : 0)) % defs.length];
    gear.serial += 1;
    world.loot.push({
        id: 'loot:' + gear.serial, definition: def.id, grade: 0,
        x: enemy.x, y: enemy.y, at: Math.round(world.elapsed || 0),
    });
    world.feedback = '战利品掉落：' + def.name + '，带英雄或带队官走过去就能捡。';
    pushLog(world, 'gear', '掉落战利品：' + def.name);
}

function collectLoot(world, item) {
    const gear = world.gear;
    const def = defOf(item);
    if (!def) return;
    if (gear.items.length >= GEAR_RULE.maxItems) {
        world.feedback = '装备背包装满（' + GEAR_RULE.maxItems + ' 件）：先在部队页丢掉一件再捡。';
        return;
    }
    gear.items.push({
        id: 'gear:' + (gear.items.length + 1) + ':' + gear.serial, definition: def.id,
        grade: 0,
    });
    world.feedback = '捡到装备：' + def.name + '，可在部队页装上。';
    pushLog(world, 'gear', '拾取装备：' + def.name);
}

function reviveOfficer(world, officer) {
    const keep = keepOf(world);
    const base = keep || world.hero;
    const spot = spotNear(world, base.x + 96, base.y + 120, 96);
    officer.x = spot.x; officer.y = spot.y;
    officer.alive = true; officer.down = false; officer.retreat = 0;
    officer.hp = officer.maxHp;
    officer.moving = false; officer.state = 'march';
    officer.navigationRoute = null; officer.targetId = ''; officer.cooldown = 0;
    if (world.allies.indexOf(officer) === -1) world.allies.push(officer);
    world.feedback = '带队官已回到王城归队。';
    pushLog(world, 'hero', '带队官归队');
}

/** 带队官倒下：不进损失统计，改读秒，到点回城归队。 */
export function officerDown(world, officer) {
    officer.alive = false; officer.down = true; officer.moving = false;
    officer.retreat = GEAR_RULE.officer.reviveSeconds;
    officer.navigationRoute = null; officer.targetId = '';
    world.feedback = '带队官被打倒，' + GEAR_RULE.officer.reviveSeconds + ' 秒后在王城归队。';
    pushLog(world, 'hero', '带队官倒下，' + GEAR_RULE.officer.reviveSeconds + ' 秒后归队');
}

export function updateBattleHeroes(world, dt) {
    const officer = world.officer;
    if (officer && !officer.alive) {
        officer.retreat = Math.max(0, (Number(officer.retreat) || 0) - dt);
        if (officer.retreat <= 0) reviveOfficer(world, officer);
    }
    const loot = world.loot || [];
    if (!loot.length) return;
    const hero = world.hero;
    for (let i = loot.length - 1; i >= 0; i--) {
        const item = loot[i];
        const nearHero = hero && !hero.down && Math.hypot(hero.x - item.x, hero.y - item.y) <= GEAR_RULE.pickupRadius;
        const nearOfficer = officer && officer.alive && Math.hypot(officer.x - item.x, officer.y - item.y) <= GEAR_RULE.pickupRadius;
        if (!nearHero && !nearOfficer) continue;
        collectLoot(world, item);
        loot.splice(i, 1);
    }
}

export function setOfficerMode(world, mode) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    if (!world.officer) return '本局没有带队官。';
    const next = mode === 'hold' ? 'hold' : 'follow';
    world.officerMode = next;
    const officer = world.officer;
    officer.mode = next;
    // 换岗时把旧路线清掉，下一帧按新的锚点重新找路。
    if (officer.alive) { officer.navigationRoute = null; officer.state = 'march'; }
    world.feedback = next === 'hold'
        ? '带队官改为守城：站在王城周围，敌兵靠近才出手。'
        : '带队官改为跟随英雄：贴着英雄走，遇敌接战、遇敌建筑就拆。';
    pushLog(world, 'hero', next === 'hold' ? '带队官改守城' : '带队官改跟随英雄');
    return world.feedback;
}

export function equipGear(world, itemId, target) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const gear = world.gear;
    if (!gear) return '本局没有装备账本。';
    const item = gear.items.find(entry => entry.id === itemId);
    if (!item) return '没有这件装备。';
    if (target !== 'hero' && target !== 'officer') return '只能装备给英雄或带队官。';
    const other = target === 'hero' ? 'officer' : 'hero';
    if (gear[other] === itemId) gear[other] = '';
    gear[target] = gear[target] === itemId ? '' : itemId;
    refreshGear(world, 'hero');
    refreshGear(world, 'officer');
    const name = gearName(item);
    world.feedback = gear[target] === itemId
        ? name + '已装备给' + (target === 'hero' ? '英雄' : '带队官') + '。'
        : name + '已卸下。';
    pushLog(world, 'gear', world.feedback);
    return world.feedback;
}

export function scrapGear(world, itemId) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const gear = world.gear;
    if (!gear) return '本局没有装备账本。';
    const index = gear.items.findIndex(entry => entry.id === itemId);
    if (index === -1) return '没有这件装备。';
    const name = gearName(gear.items[index]);
    gear.items.splice(index, 1);
    if (gear.hero === itemId) gear.hero = '';
    if (gear.officer === itemId) gear.officer = '';
    refreshGear(world, 'hero');
    refreshGear(world, 'officer');
    world.feedback = name + '已丢掉。';
    pushLog(world, 'gear', world.feedback);
    return world.feedback;
}

/** 界面读数：带队官与装备的全部现状都在这里，界面只读不猜。 */
export function heroSummary(world) {
    const gear = world.gear;
    const officer = world.officer;
    const rule = GEAR_RULE;
    const items = (gear ? gear.items : []).map(item => {
        const effect = gearEffect(world, item);
        return {
            id: item.id, name: gearName(item),
            attack: Math.round(effect.attack * 100), health: Math.round(effect.health * 100),
            equippedBy: gear.hero === item.id ? 'hero' : gear.officer === item.id ? 'officer' : '',
        };
    });
    const equipped = who => {
        const item = items.find(entry => entry.equippedBy === who) || null;
        return item ? item.name : '未装备';
    };
    return {
        officer: officer ? {
            hp: Math.round(officer.hp), maxHp: Math.round(officer.maxHp), alive: Boolean(officer.alive),
            down: Boolean(officer.down), retreat: Math.max(0, Math.ceil(Number(officer.retreat) || 0)),
            mode: world.officerMode === 'hold' ? 'hold' : 'follow',
            modeName: world.officerMode === 'hold' ? '守城' : '跟随英雄',
            attack: Math.round(officer.attack),
        } : null,
        gear: { items, hero: equipped('hero'), officer: equipped('officer'), count: items.length, max: rule.maxItems },
        loot: (world.loot || []).length,
        kills: gear ? gear.kills || 0 : 0,
        dropEvery: rule.dropEvery,
    };
}
