// 共享战斗规则（15 号规划 §5.1 / 14 号 §2.4）：攻防类型克制矩阵 + 兵种角色/队形/行为标签。
// 全阵营共用这一份口径；阵营可在自己的兵种/英雄配置里覆写个别字段，不复制规则。
// 注意：能否打飞行由 canStrikeFlying（射程/工事/antiAir 能力）决定；本矩阵只描述命中后的类型倍率。

export const ATTACK_TYPES = ['normal', 'pierce', 'antiArmor', 'siege', 'magic'];
export const ARMOR_TYPES = ['light', 'heavy', 'unarmored', 'building', 'air'];
export const UNIT_ROLES = ['worker', 'frontline', 'ranged', 'mobile', 'amphibious', 'support', 'air', 'siege', 'scout'];
export const FORMATIONS = ['front', 'center', 'back'];
export const BEHAVIORS = ['hold-line', 'flank', 'skirmish', 'support', 'siege', 'scout', 'work'];

// 大招（skill3）等级门槛：对标 roadmap §6.1「6 级大招」。默认队伍 6 级解锁，
// 英雄配置可在 skill3.unlockLevel 覆盖；无 roster 的世界（如随机战）视为解锁。
export const ULTIMATE_UNLOCK_LEVEL = 6;
export function ultimateUnlockLevel(hero) {
    const skill = hero && hero.skill3;
    const configured = skill && Number(skill.unlockLevel);
    return Number.isFinite(configured) && configured >= 1 ? Math.floor(configured) : ULTIMATE_UNLOCK_LEVEL;
}
export function isUltimateUnlocked(world, hero) {
    const level = world && world.roster ? Number(world.roster.level) : Infinity;
    return (Number.isFinite(level) ? level : Infinity) >= ultimateUnlockLevel(hero);
}

// 大招充能槽：参战被动回复 + 英雄命中 + 英雄受击三类来源；充能满才允许施放，施放后清零。
// 数值为本轮自定口径（上限 100）：被动 2.5/s、命中 +6、受击 +4；冷却仍作为二次施放间隔保留。
export const ULTIMATE_CHARGE_MAX = 100;
export const ULTIMATE_CHARGE_PASSIVE_PER_SEC = 2.5;
export const ULTIMATE_CHARGE_ON_HIT = 6;
export const ULTIMATE_CHARGE_ON_TAKEN = 4;
export function ultimateCharge(world) {
    return Math.max(0, Math.min(ULTIMATE_CHARGE_MAX, Math.floor(Number(world && world.combat && world.combat.ultimateCharge) || 0)));
}
export function addUltimateCharge(world, amount) {
    if (!world || !world.combat || !(Number(amount) > 0)) return;
    world.combat.ultimateCharge = Math.min(ULTIMATE_CHARGE_MAX, ultimateCharge(world) + Number(amount));
}
export function resetUltimateCharge(world) {
    if (world && world.combat) world.combat.ultimateCharge = 0;
}
export function isUltimateCharged(world) {
    return ultimateCharge(world) >= ULTIMATE_CHARGE_MAX;
}

// 大招强化阶位（§6.1）：skill3.tier 默认 1；每阶给大招效果 ULTIMATE_TIER_STEP_MUL 的加成。
// 阶位可被 bonus.skill3Tier 覆盖（未来科技/天赋/宝物）；当前所有英雄配置默认 1，固定种子基线倍率不变。
export const ULTIMATE_TIER_STEP_MUL = 0.15;
export function ultimateTier(hero, bonus) {
    const skill = hero && hero.skill3;
    const fromBonus = Number(bonus && bonus.skill3Tier);
    const baseTier = Number(skill && skill.tier);
    const tier = Number.isFinite(fromBonus) && fromBonus >= 1 ? Math.floor(fromBonus)
        : Number.isFinite(baseTier) && baseTier >= 1 ? Math.floor(baseTier) : 1;
    return Math.max(1, tier);
}
export function ultimateTierMul(tier) {
    return 1 + ULTIMATE_TIER_STEP_MUL * (Math.max(1, Math.floor(tier)) - 1);
}

// 全队二阶进阶（老兵 → 精锐）阶位：读 world.develop.unitUpgrade（已完成次数 0/1/2）。
// 随机战/演练无 develop，返回 0；标签与 UNIT_UPGRADE_RULES.steps 的 tier 对齐。
export const UNIT_UPGRADE_TIERS = ['', '老兵', '精锐'];
export function unitUpgradeTier(world) {
    const done = world && world.develop ? Math.max(0, Math.floor(Number(world.develop.unitUpgrade) || 0)) : 0;
    const index = Math.min(done, UNIT_UPGRADE_TIERS.length - 1);
    return { index, label: UNIT_UPGRADE_TIERS[index] || '' };
}

// 风筝（skirmish 远程）最小步：只有远程游走兵种进入风筝判定；前排/机动/支援/攻城/空中不参与。
export function isKitingRanged(unit) {
    if (!unit) return false;
    const role = unit.unitRole || unit.role;
    const behavior = unit.behavior || behaviorOf({ role, behavior: unit.behavior });
    return role === 'ranged' && behavior === 'skirmish';
}
// 内圈触发比：敌兵贴进射程 × 该比例即后退；退步步长比：退后距离 = 射程 × 该比例。
export const KITING_GAP_RATIO = 0.55;
export const KITING_STEP_RATIO = 0.35;

export const ATTACK_TYPE_NAMES = {
    normal: '普通', pierce: '穿刺', antiArmor: '破甲', siege: '攻城', magic: '魔法',
};
export const ARMOR_TYPE_NAMES = {
    light: '轻甲', heavy: '重甲', unarmored: '无甲', building: '建筑', air: '空中',
};
export const ROLE_NAMES = {
    worker: '工人', frontline: '前排', ranged: '远程', mobile: '机动', amphibious: '两栖',
    support: '辅助', air: '空中', siege: '攻城', scout: '侦察',
};
export const FORMATION_NAMES = { front: '前排顶线', center: '居中策应', back: '后排输出' };
export const BEHAVIOR_NAMES = {
    'hold-line': '挡线', flank: '绕侧', skirmish: '游走射击', support: '支援',
    siege: '攻城', scout: '侦察', work: '采运',
};

// 攻击类型 × 护甲类型克制系数（全阵营共用，阵营可传 overrides 覆写个别格）。
// 原则：V0.5 现有对局会出现的组合全部维持 1.0（不动既有数值平衡与固定种子基线）；
// 破甲手对重甲/建筑 ×1.5 沿用弩手旧 pierce 口径；无甲/攻城/破甲对空等新格子给真实克制。
export const COUNTER_MATRIX = {
    normal:    { light: 1,   heavy: 1,   unarmored: 1.15, building: 1,   air: 1    },
    pierce:    { light: 1,   heavy: 1,   unarmored: 1.05, building: 1,   air: 1    },
    antiArmor: { light: 1,   heavy: 1.5, unarmored: 1,    building: 1.5, air: 0.75 },
    siege:     { light: 0.7, heavy: 0.85, unarmored: 0.85, building: 1.5, air: 0    },
    magic:     { light: 1,   heavy: 1,   unarmored: 1.2,  building: 1,   air: 1    },
};

/** 取克制系数；未知键回退 normal/light，阵营覆写优先。 */
export function damageTypeMul(attackType, armorType, overrides) {
    const atk = ATTACK_TYPES.includes(attackType) ? attackType : 'normal';
    const arm = ARMOR_TYPES.includes(armorType) ? armorType : 'light';
    const custom = overrides && overrides[atk] && Number(overrides[atk][arm]);
    if (Number.isFinite(custom) && custom >= 0) return custom;
    return COUNTER_MATRIX[atk][arm];
}

// 角色 → 默认队形与 AI 行为标签；单兵种配置可显式覆写 formation / behavior。
const ROLE_FORMATION = {
    worker: 'center', frontline: 'front', ranged: 'back', mobile: 'front',
    amphibious: 'front', support: 'center', air: 'back', siege: 'back', scout: 'front',
};
const ROLE_BEHAVIOR = {
    worker: 'work', frontline: 'hold-line', ranged: 'skirmish', mobile: 'flank',
    amphibious: 'flank', support: 'support', air: 'skirmish', siege: 'siege', scout: 'scout',
};

export function formationOf(unit) {
    if (unit && FORMATIONS.includes(unit.formation)) return unit.formation;
    const role = unit && unit.role;
    return ROLE_FORMATION[role] || 'front';
}

export function behaviorOf(unit) {
    if (unit && BEHAVIORS.includes(unit.behavior)) return unit.behavior;
    const role = unit && unit.role;
    return ROLE_BEHAVIOR[role] || 'hold-line';
}

/** 解析攻击类型：优先显式 attackType；兼容旧 pierce 倍率字段（>1 视为破甲）。 */
export function attackTypeOf(source) {
    if (!source) return 'normal';
    if (ATTACK_TYPES.includes(source.attackType)) return source.attackType;
    if (Number(source.pierce) > 1) return 'antiArmor';
    return 'normal';
}

/** 解析护甲类型：显式 armorType → 建筑 → 空中 → 重甲 → 轻甲。 */
export function armorTypeOf(target) {
    if (!target) return 'unarmored';
    if (ARMOR_TYPES.includes(target.armorType)) return target.armorType;
    if (target.hp !== undefined && target.health === undefined) return 'building';
    if (target.flying || target.air) return 'air';
    if (target.heavy || target.kind === 'brute' || target.armor === 'heavy') return 'heavy';
    return 'light';
}

/** 单次攻击的攻防类型倍率（不含地形/光环/暴击等其它乘区）。 */
export function combatMultiplier(source, target, overrides) {
    return damageTypeMul(attackTypeOf(source), armorTypeOf(target), overrides);
}

/** 供目标信息卡展示的克制提示。 */
export function counterHint(attackType, armorType, overrides) {
    const mul = damageTypeMul(attackType, armorType, overrides);
    if (mul > 1.15) return '克制（×' + mul.toFixed(2) + '）';
    if (mul < 0.85) return mul === 0 ? '无法命中' : '被抵抗（×' + mul.toFixed(2) + '）';
    return '常规（×' + mul.toFixed(2) + '）';
}

// 标签中文名读数：信息卡与兵种面板统一走这里，不再各写一份硬编码映射。
// 运行时友军 role 可能是守备/机动岗位（guard/mobile），角色标签优先取 unitRole，岗位值不在 ROLE_NAMES 时回退空串。
/** 角色标签中文名（frontline/ranged/...）；未知返回空串。 */
export function roleLabel(unit) {
    if (!unit) return '';
    return ROLE_NAMES[unit.unitRole || unit.role] || '';
}
/** 队形标签中文名（front/center/back）；未知返回空串。 */
export function formationLabel(unit) {
    if (!unit) return '';
    return FORMATION_NAMES[unit.formation] || '';
}
/** 行为标签中文名（hold-line/flank/...）；未知返回空串。 */
export function behaviorLabel(unit) {
    if (!unit) return '';
    return BEHAVIOR_NAMES[unit.behavior] || '';
}
