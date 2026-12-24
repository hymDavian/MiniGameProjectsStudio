// V1.1 局内宝物共享内核：只依赖 battleTreasures 配置与 world.roster，战役/演练共用同一套口径。
// 宝物挂在本局 roster.treasures，绝不写 progress.meta；效果分三条消费路径：
//   bonus → bonusFor 注入英雄属性；aura → tickRoster 叠到友军 auraMove/auraTaken；effect → 拾取时即时结算。
import { BATTLE_TREASURES, TREASURE_MIN_LEVEL, battleTreasureById, treasureForDrop } from '../config/battleTreasures.js';
import { INVENTORY_LIMIT } from '../config/campaignExpansion.js';

/** 本局已获得宝物的定义数组（容错旧世界无 treasures 字段）。 */
export function ownedTreasures(world) {
    const roster = world && world.roster;
    const ids = roster && Array.isArray(roster.treasures) ? roster.treasures : [];
    return ids.map(battleTreasureById).filter(Boolean);
}

/** 汇总英雄加成：与 bonusFor 的 b.heroAttackMul / heroHealthMul / heroSkillMul 同口径。 */
export function treasureBonus(world) {
    const out = { heroAttackMul: 0, heroHealthMul: 0, heroSkillMul: 0 };
    for (const def of ownedTreasures(world)) {
        const bonus = def.bonus || {};
        for (const key of Object.keys(out)) out[key] += Number(bonus[key]) || 0;
    }
    return out;
}

/** 汇总友军光环：取多件宝物累加并夹紧，避免叠到负数或超速。 */
export function treasureAura(world) {
    const out = { move: 0, taken: 0 };
    for (const def of ownedTreasures(world)) {
        const aura = def.aura || {};
        out.move += Number(aura.move) || 0;
        out.taken += Number(aura.taken) || 0;
    }
    out.move = Math.max(0, Math.min(0.6, out.move));
    out.taken = Math.max(0, Math.min(0.6, out.taken));
    return out;
}

/** 是否允许本关掉落宝物：关卡门槛 + 只认首领/精英/关底敌将。 */
export function treasureDropAllowed(world, enemy) {
    if (!world || !enemy) return false;
    if ((Number(world.levelId) || 1) < TREASURE_MIN_LEVEL) return false;
    return Boolean(enemy.kind === 'commander' || enemy.boss || enemy.elite || enemy.treasureDrop);
}

/** 往本局地上掉落列表推一件宝物；与持久装备共用 r.loot，但带 treasure:true 供拾取分支区分。 */
export function dropBattleTreasure(world, enemy) {
    const roster = world && world.roster;
    if (!roster || !treasureDropAllowed(world, enemy)) return null;
    const def = treasureForDrop(world, enemy);
    if (!def) return null;
    const loot = roster.loot || (roster.loot = []);
    const item = {
        id: 'treasure:' + (++roster.serial), treasure: true,
        definition: def.id, name: def.name, grade: 0,
        x: enemy.x, y: enemy.y,
    };
    loot.push(item);
    if (loot.length > INVENTORY_LIMIT) loot.shift();
    return item;
}

/** 即时型宝物效果：补国王令或补资源，只改本局 world，不写存档。 */
export function applyTreasureEffect(world, def) {
    if (!world || !def || !def.effect) return '';
    const effect = def.effect;
    const parts = [];
    if (effect.kingOrders > 0) {
        world.kingOrders = (Number(world.kingOrders) || 0) + effect.kingOrders;
        parts.push('国王令 +' + effect.kingOrders);
    }
    for (const key of ['gold', 'wood', 'stone', 'food']) {
        if (!(effect[key] > 0)) continue;
        if (!world.resources) world.resources = {};
        world.resources[key] = (Number(world.resources[key]) || 0) + effect[key];
        parts.push({ gold: '金', wood: '木', stone: '石', food: '粮' }[key] + ' +' + effect[key]);
    }
    return parts.join(' · ');
}

/** 拾取宝物：从地上移除、记入本局、立即结算即时效果；返回给玩家看的文案。 */
export function takeBattleTreasure(world, loot) {
    const roster = world && world.roster;
    if (!roster || !loot || !loot.treasure) return '';
    const def = battleTreasureById(loot.definition);
    if (!def) return '这件宝物已失效。';
    if (!Array.isArray(roster.treasures)) roster.treasures = [];
    const dup = roster.treasures.indexOf(def.id) !== -1;
    const instant = applyTreasureEffect(world, def);
    if (!dup) roster.treasures.push(def.id);
    const list = roster.loot || [];
    const index = list.indexOf(loot);
    if (index !== -1) list.splice(index, 1);
    return '获得本局宝物「' + def.name + '」：' + def.brief
        + (instant ? '（' + instant + '）' : '')
        + (dup ? '（已拥有，仅结算即时效果）' : '')
        + ' · 只在本局生效，不进持久背包。';
}

/** 供 UI 读数：本局宝物名清单与地上宝物件数。 */
export function treasureSummary(world) {
    const owned = ownedTreasures(world);
    const loot = (world && world.roster && world.roster.loot) || [];
    return { owned, onGround: loot.filter(item => item && item.treasure).length, total: BATTLE_TREASURES.length };
}

/**
 * HUD 小背包宝物格的只读视图（与 DOM 无关的纯逻辑，战役/随机战共用）。
 * @param {number} capacity 宝物格数量（总格数 − 消耗品格数）
 * @returns {{filled:boolean,name:string,shortName:string,tip:string}[]}
 */
export function treasureSlotViews(world, capacity) {
    const count = Math.max(0, Math.floor(Number(capacity) || 0));
    const ids = world && world.roster && Array.isArray(world.roster.treasures) ? world.roster.treasures : [];
    return Array.from({ length: count }, (_, index) => {
        const def = battleTreasureById(ids[index]);
        if (!def) return { filled: false, name: '宝物', shortName: '宝物', tip: '本局宝物栏（空）' };
        const shortName = def.name.length > 4 ? def.name.slice(0, 4) : def.name;
        return {
            filled: true, name: def.name, shortName,
            tip: '本局宝物「' + def.name + '」：' + def.brief + ' · 只在本局生效，点击可读说明',
        };
    });
}
