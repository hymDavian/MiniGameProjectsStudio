// 随机战场的英雄队伍与装备：一名带队官跟着英雄或守王城，击杀掉落装备可以拾取、装备；只使用本局强度，不继承战役局外成长。
// 只读写随机世界自己的字段（world.officer / world.gear / world.loot），不改战役那套英雄、成长与存档。
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { campaignCanWalk } from '../world/campaignNavigation.js';
import { pushLog } from './randomBattleOrders.js';
import { DEFAULT_FACTION_ID, resolveHero, heroIdsOf } from '../config/factions/registry.js';
import { heroUnlocked } from './progress.js';
import { tickOfficerSkillTimers, castOfficerAutoSkill } from './officerControl.js';
import { chooseStandbyHeroId, createOfficer, assignOfficer, officerOf, OFFICER_BASE, OFFICER_REVIVE_SECONDS } from './officerUnit.js';

const GEAR_RULE = RANDOM_BATTLE.gear;
const GEAR_SLOTS = ['weapon', 'armor', 'trinket'];
const emptyGearSlots = () => ({ weapon: '', armor: '', trinket: '' });
// 随机 3 槽：旧测试/旧对象若传入字符串或缺失槽位，就地升级成空槽对象，避免读 .weapon 崩。
function ensureGearSlots(gear, target) {
    if (!gear) return emptyGearSlots();
    if (!gear[target] || typeof gear[target] !== 'object' || Array.isArray(gear[target])) gear[target] = emptyGearSlots();
    GEAR_SLOTS.forEach(slot => { if (typeof gear[target][slot] !== 'string') gear[target][slot] = ''; });
    return gear[target];
}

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
// 装备名字不再带局内档位：单件等级已移除，随机战不套用战役的局外槽位强化。
function gearName(item) {
    const def = defOf(item);
    return def ? def.name : '战利品';
}
function gearEffect(world, item) {
    const def = defOf(item);
    if (!def) return { attack: 0, health: 0 };
    // 随机战不继承战役局外成长：局外装备槽位强化不套用到随机战临时装备。
    return { attack: def.attack, health: def.health };
}

/** 开局把带队官放到王城旁边，并建好装备账本；带队官使用玩家真实待命英雄，没有则本局无带队官。 */
export function createBattleHeroes(world, progress) {
    const keep = keepOf(world);
    const base = keep || (world.factions || []).find(item => item.team === 'player') || world.hero;
    const spot = spotNear(world, base.x + 96, base.y + 120, 96);
    const fId = world.faction && world.faction.id ? world.faction.id : (progress && progress.factionId) || DEFAULT_FACTION_ID;
    // 已拥有英雄由本模块自己按战役进度算（officerUnit 不 import progress，避免循环依赖）。
    const progressView = Object.assign({ factionId: fId, cleared: [], meta: {} }, progress && typeof progress === 'object' ? progress : {});
    if (!Array.isArray(progressView.cleared)) progressView.cleared = [];
    if (!progressView.meta || typeof progressView.meta !== 'object') progressView.meta = {};
    const owned = heroIdsOf(fId).filter(id => heroUnlocked(progressView, id));
    const heroId = chooseStandbyHeroId({ activeHeroId: progressView.hero || world.heroId || '', standby: progressView.standby, ownedHeroIds: owned });
    let officer = null;
    if (heroId) {
        officer = createOfficer({
            heroId, factionId: fId, role: 'officer', mode: 'follow', team: 'player',
            x: spot.x, y: spot.y,
            // Phase 2B：两模式带队官共享基础值；随机只在其上乘本局临时装备/光环，不读局外成长。
            base: OFFICER_BASE,
        });
        // Phase 3A（方案 A）：带队官不进 world.allies，只以 world.officer / world.roster.officer 为权威别名；
        // 需要包含带队官的系统显式调用 battleRules 的共享 helper，stepRandomOfficer 单独驱动其移动/普攻。
    }
    world.roster = Object.assign({}, world.roster || {});
    // 两个别名都指向同一对象；没有待命英雄时两边都为 null。
    assignOfficer(world, officer);
    world.officerMode = 'follow';
    world.gear = {
        items: [], serial: 0, kills: 0,
        hero: emptyGearSlots(), officer: emptyGearSlots(),
        heroAttack: 1, heroHealth: 1, officerAttack: 1, officerHealth: 1,
    };
    world.loot = world.loot || [];
    refreshGear(world, 'hero');
    if (officer) refreshGear(world, 'officer');
    if (!officer) world.feedback = '本局无带队官：没有可用的待命英雄（需在战役中解锁第二名英雄并设为待命）';
    return world.gear;
}

// 把某目标三槽装备的加成汇总后乘到英雄/带队官身上：只乘倍率差，科技/成长已乘上的加成不受影响。
// 卸下/替换/丢掉后按 prev/next 差值回落；不读战役持久装备、槽位强化、熟练或圣物。
function refreshGear(world, target) {
    const gear = world.gear;
    if (!gear || (target !== 'hero' && target !== 'officer')) return;
    const slots = ensureGearSlots(gear, target);
    let attack = 0, health = 0;
    GEAR_SLOTS.forEach(slot => {
        const id = slots[slot];
        if (!id) return;
        const item = gear.items.find(entry => entry.id === id);
        if (!item) return;
        const effect = gearEffect(world, item);
        attack += effect.attack;
        health += effect.health;
    });
    const prevAttack = Number(gear[target + 'Attack']) || 1;
    const prevHealth = Number(gear[target + 'Health']) || 1;
    const nextAttack = Math.max(0.2, 1 + attack);
    const nextHealth = Math.max(0.2, 1 + health);
    if (target === 'hero') {
        if (world.combatConfig) {
            world.combatConfig.heroAttack = (Number(world.combatConfig.heroAttack) || 1) * (nextAttack / prevAttack);
            // heroCombat.resetHeroAtSpawn 复活时用 combatConfig.heroHealth 重置最大/当前生命；
            // 装备生命倍率必须同步进配置，否则自然复活会把已装备的护甲/饰品生命加成永久抹掉。
            const baseHealth = Number(world.combatConfig.heroHealth);
            if (Number.isFinite(baseHealth) && baseHealth > 0) {
                world.combatConfig.heroHealth = baseHealth * (nextHealth / prevHealth);
            }
        }
        const hero = world.hero;
        if (hero && hero.maxHealth > 0) {
            const ratio = hero.maxHealth ? hero.health / hero.maxHealth : 1;
            hero.maxHealth = Math.max(1, hero.maxHealth * (nextHealth / prevHealth));
            hero.health = Math.min(hero.maxHealth, Math.max(1, Math.round(hero.maxHealth * ratio)));
        }
    } else {
        const officer = officerOf(world);
        if (!officer) return;
        officer.attack = Math.max(1, officer.attack * (nextAttack / prevAttack));
        // 随机带队官的技能伤害读 attackDamage（heroAutoSkills），装备改动后必须与 attack 同步。
        officer.attackDamage = officer.attack;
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
    if (!def) return false;
    if (gear.items.length >= GEAR_RULE.maxItems) {
        world.feedback = '装备背包装满（' + GEAR_RULE.maxItems + ' 件）：先在部队页丢掉一件再捡（地面装备保留）。';
        return false;
    }
    gear.items.push({
        id: 'gear:' + (gear.items.length + 1) + ':' + gear.serial, definition: def.id,
        grade: 0,
    });
    world.feedback = '捡到装备：' + def.name + '，可在部队页装上。';
    pushLog(world, 'gear', '拾取装备：' + def.name);
    return true;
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
    // Phase 3A（方案 A）：复活只恢复别名上的同一个 officer，不再 push 进 world.allies。
    world.feedback = '带队官已回到王城归队。';
    pushLog(world, 'hero', '带队官归队');
}

/** 带队官倒下：不进损失统计，改读秒，到点回城归队。 */
export function officerDown(world, officer) {
    officer.alive = false; officer.down = true; officer.moving = false;
    officer.retreat = OFFICER_REVIVE_SECONDS;
    officer.navigationRoute = null; officer.targetId = '';
    world.feedback = '带队官被打倒，' + OFFICER_REVIVE_SECONDS + ' 秒后在王城归队。';
    pushLog(world, 'hero', '带队官倒下，' + OFFICER_REVIVE_SECONDS + ' 秒后归队');
}

// 带队官副技能自动施放：计时/解析/施放复用 officerControl 与 heroAutoSkills，与战役同一份实现。
// 随机带队官是真实待命英雄，因此用 officer.heroId（兼容旧 id）解析本族完整英雄配置，取该英雄自己的 skill2。
// 这里只扣技能/坚壁阵计时；普攻冷却由 randomBattle.stepRandomOfficer 的 tickOfficerCooldown 负责，两处不重复扣。
function officerAutoSkill(world, officer, dt) {
    tickOfficerSkillTimers(officer, dt);
    if ((Number(officer.skillCooldown) || 0) > 0) return;
    let foe = null, gap = Infinity;
    for (const enemy of world.enemies || []) {
        if (!enemy.alive) continue;
        const d = Math.hypot(enemy.x - officer.x, enemy.y - officer.y);
        if (d < gap) { gap = d; foe = enemy; }
    }
    const result = castOfficerAutoSkill(world, officer, { foe, foeGap: gap, guardRange: 120 });
    if (result.ok) pushLog(world, 'hero', '带队官施放' + result.skill.name + '。');
}

export function updateBattleHeroes(world, dt) {
    const officer = officerOf(world);
    if (officer && !officer.alive) {
        officer.retreat = Math.max(0, (Number(officer.retreat) || 0) - dt);
        if (officer.retreat <= 0) reviveOfficer(world, officer);
    }
    if (officer && officer.alive) officerAutoSkill(world, officer, dt);
    const loot = world.loot || [];
    if (!loot.length) return;
    const hero = world.hero;
    for (let i = loot.length - 1; i >= 0; i--) {
        const item = loot[i];
        const nearHero = hero && !hero.down && Math.hypot(hero.x - item.x, hero.y - item.y) <= GEAR_RULE.pickupRadius;
        const nearOfficer = officer && officer.alive && Math.hypot(officer.x - item.x, officer.y - item.y) <= GEAR_RULE.pickupRadius;
        if (!nearHero && !nearOfficer) continue;
        // 背包已满时保留地面装备，只有真正入包才从掉落列表移除。
        if (collectLoot(world, item)) loot.splice(i, 1);
    }
}

export function setOfficerMode(world, mode) {
    if (!world || world.mode !== 'random' || world.outcome) return '随机对战不在进行中。';
    const officer = officerOf(world);
    if (!officer) return '本局没有带队官。';
    const next = mode === 'hold' ? 'hold' : 'follow';
    world.officerMode = next;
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
    if (target === 'officer' && !officerOf(world)) return '本局没有带队官，不能装备给带队官。';
    const def = defOf(item);
    const slot = def && def.slot;
    if (!slot || GEAR_SLOTS.indexOf(slot) === -1) return '这件装备没有可用的槽位。';
    const targetSlots = ensureGearSlots(gear, target);
    const name = gearName(item);
    // 点击已装在目标同一槽的同一件装备 = 卸下（旧装备仍留在 items 背包里）。
    if (targetSlots[slot] === itemId) {
        for (const who of ['hero', 'officer']) {
            const slots = ensureGearSlots(gear, who);
            GEAR_SLOTS.forEach(s => { if (slots[s] === itemId) slots[s] = ''; });
        }
        refreshGear(world, 'hero');
        refreshGear(world, 'officer');
        world.feedback = name + '已卸下。';
        pushLog(world, 'gear', world.feedback);
        return world.feedback;
    }
    // 同一物品只能占一个槽：先从其他槽/另一目标移除；目标槽旧装备被换下但仍留在 items。
    for (const who of ['hero', 'officer']) {
        const slots = ensureGearSlots(gear, who);
        GEAR_SLOTS.forEach(s => { if (slots[s] === itemId) slots[s] = ''; });
    }
    targetSlots[slot] = itemId;
    refreshGear(world, 'hero');
    refreshGear(world, 'officer');
    world.feedback = name + '已装备给' + (target === 'hero' ? '英雄' : '带队官') + '。';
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
    // 从英雄/带队官的所有槽清掉，再按倍率差回落属性。
    for (const who of ['hero', 'officer']) {
        const slots = ensureGearSlots(gear, who);
        GEAR_SLOTS.forEach(slot => { if (slots[slot] === itemId) slots[slot] = ''; });
    }
    refreshGear(world, 'hero');
    refreshGear(world, 'officer');
    world.feedback = name + '已丢掉。';
    pushLog(world, 'gear', world.feedback);
    return world.feedback;
}

/** 界面读数：带队官与装备的全部现状都在这里，界面只读不猜。 */
export function heroSummary(world) {
    const gear = world.gear;
    const officer = officerOf(world);
    const rule = GEAR_RULE;
    const fId = world.faction && world.faction.id ? world.faction.id : DEFAULT_FACTION_ID;
    const items = (gear ? gear.items : []).map(item => {
        const effect = gearEffect(world, item);
        const def = defOf(item);
        let equippedBy = '';
        for (const who of ['hero', 'officer']) {
            const slots = gear && gear[who] && typeof gear[who] === 'object' ? gear[who] : null;
            if (!slots) continue;
            if (GEAR_SLOTS.some(slot => slots[slot] === item.id)) { equippedBy = who; break; }
        }
        return {
            id: item.id, name: gearName(item),
            attack: Math.round(effect.attack * 100), health: Math.round(effect.health * 100),
            // slot 始终是物品定义槽位（未装备也给）；equippedBy 表示当前穿在谁身上。
            slot: def ? def.slot : '', equippedBy,
        };
    });
    const slotNames = who => {
        const slots = gear && gear[who] && typeof gear[who] === 'object' ? gear[who] : null;
        const out = {};
        GEAR_SLOTS.forEach(slot => {
            const id = slots ? slots[slot] : '';
            const item = id ? items.find(entry => entry.id === id) : null;
            out[slot] = item ? item.name : '未装备';
        });
        return out;
    };
    const heroSlots = slotNames('hero');
    // Phase 3A：无带队官时 gear.officer 直接返回 null（gear.officerCount=0），UI 按 officer===null 判空；
    // world.gear.officer 内部仍保留空槽对象，不改变装备账本结构。
    const officerSlots = officer ? slotNames('officer') : null;
    const countSlots = obj => obj ? GEAR_SLOTS.filter(slot => obj[slot] !== '未装备').length : 0;
    return {
        officer: officer ? {
            heroId: officer.heroId || officer.id,
            name: officer.name || (resolveHero(fId, officer.heroId || officer.id) || {}).name || '',
            hp: Math.round(officer.hp), maxHp: Math.round(officer.maxHp), alive: Boolean(officer.alive),
            down: Boolean(officer.down), retreat: Math.max(0, Math.ceil(Number(officer.retreat) || 0)),
            mode: world.officerMode === 'hold' ? 'hold' : 'follow',
            modeName: world.officerMode === 'hold' ? '守城' : '跟随英雄',
            attack: Math.round(officer.attack),
        } : null,
        gear: {
            // hero 为槽位名字对象（空槽 '未装备'）；无 officer 时 officer 为 null、officerCount=0（world.gear.officer 仍为空槽对象）。
            items, hero: heroSlots, officer: officerSlots,
            heroCount: countSlots(heroSlots), officerCount: officer ? countSlots(officerSlots) : 0,
            count: items.length, max: rule.maxItems,
        },
        loot: (world.loot || []).length,
        kills: gear ? gear.kills || 0 : 0,
        dropEvery: rule.dropEvery,
    };
}
