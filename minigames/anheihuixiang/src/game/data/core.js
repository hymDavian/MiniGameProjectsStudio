/**
 * 暗黑回响 · 基础规则常量
 * 装备品阶、装备槽、属性名与格式化。
 */

export const RARITIES = {
    normal: { key: 'normal', name: '普通', color: '#d8d4c8', power: 0 },
    superior: { key: 'superior', name: '精良', color: '#f1eee4', power: 1 },
    magic: { key: 'magic', name: '魔法', color: '#6f8cff', power: 2 },
    rare: { key: 'rare', name: '稀有', color: '#f2d45c', power: 3 },
    set: { key: 'set', name: '套装', color: '#46e08a', power: 4 },
    unique: { key: 'unique', name: '暗金', color: '#b07a24', power: 5 },
    rune: { key: 'rune', name: '符文', color: '#f08a3c', power: 3 },
    gem: { key: 'gem', name: '宝石', color: '#c07bff', power: 3 },
    potion: { key: 'potion', name: '药水', color: '#f5f0e6', power: 0 },
};

export const RARITY_ORDER = ['normal', 'superior', 'magic', 'rare', 'set', 'unique'];

export const ELEMENTS = {
    physical: { key: 'physical', name: '物理', color: '#e9e2d2' },
    fire: { key: 'fire', name: '火焰', color: '#ff7a3c' },
    cold: { key: 'cold', name: '冰冷', color: '#7cc8ff' },
    light: { key: 'light', name: '闪电', color: '#ffe36e' },
    poison: { key: 'poison', name: '毒素', color: '#7fe06e' },
    magic: { key: 'magic', name: '魔法', color: '#b68cff' },
    holy: { key: 'holy', name: '圣光', color: '#ffe9a8' },
    nature: { key: 'nature', name: '自然', color: '#8ad86a' },
};

export const EQUIP_SLOTS = ['helm', 'amulet', 'armor', 'weapon', 'shield', 'gloves', 'belt', 'boots', 'ring1', 'ring2'];

export const SLOT_LABELS = {
    helm: '头盔',
    amulet: '项链',
    armor: '胸甲',
    weapon: '武器',
    shield: '盾牌',
    gloves: '手套',
    belt: '腰带',
    boots: '靴子',
    ring1: '戒指一',
    ring2: '戒指二',
    ring: '戒指',
    weapon2: '副手',
};

export const SLOT_ICONS = {
    helm: '盔',
    amulet: '符',
    armor: '甲',
    weapon: '刃',
    shield: '盾',
    gloves: '手',
    belt: '带',
    boots: '靴',
    ring1: '戒',
    ring2: '戒',
};

/** 百分比显示的属性。 */
export const PERCENT_STATS = new Set([
    'enhancedDamage', 'enhancedDefense', 'attackSpeed', 'castSpeed', 'moveSpeed',
    'magicFind', 'goldFind', 'critChance', 'critDamage', 'damageVsUndead',
    'blockChance', 'reduceDamage', 'lifePercent', 'manaPercent', 'damagePercent',
    'fireRes', 'coldRes', 'lightRes', 'poisonRes', 'allRes', 'defensePercent', 'xpGain',
    'elemPen', 'manaRegenPercent', 'lifesteal', 'bossDamage',
]);

export const STAT_NAMES = {
    life: '生命',
    mana: '法力',
    lifePercent: '生命',
    manaPercent: '法力',
    defense: '防御',
    defensePercent: '防御',
    enhancedDefense: '增强防御',
    enhancedDamage: '增强伤害',
    damage: '伤害',
    damagePercent: '伤害',
    damageMin: '最小伤害',
    damageMax: '最大伤害',
    fireDamage: '火焰伤害',
    coldDamage: '冰冷伤害',
    lightDamage: '闪电伤害',
    poisonDamage: '毒素伤害',
    fireRes: '火焰抗性',
    coldRes: '冰冷抗性',
    lightRes: '闪电抗性',
    poisonRes: '毒素抗性',
    allRes: '全抗',
    attackSpeed: '攻击速度',
    castSpeed: '施法速度',
    moveSpeed: '移动速度',
    magicFind: '魔法装备寻找',
    goldFind: '金币寻找',
    critChance: '暴击几率',
    critDamage: '暴击伤害',
    allSkills: '所有技能',
    classSkills: '职业技能',
    lifeRegen: '生命回复',
    manaRegen: '法力回复',
    damageVsUndead: '对亡灵伤害',
    blockChance: '格挡几率',
    reduceDamage: '伤害减免',
    lightRadius: '光照范围',
    revealBonus: '照亮范围',
    sockets: '孔位',
    thorns: '荆棘反伤',
    summonPower: '召唤物强度',
    reqReduction: '需求等级',
    xpGain: '经验获取',
    elemPen: '元素穿透',
    manaRegenPercent: '法力回复',
    lifesteal: '命中回血',
    bossDamage: '对首领伤害',
    manaOnKill: '击杀回蓝',
};

export function formatStat(stat, value) {
    const name = STAT_NAMES[stat] || stat;
    const rounded = Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value);
    if (stat === 'reqReduction') return `需求等级 -${Math.round(value)}`;
    if (stat === 'allSkills' || stat === 'classSkills') {
        return `+${rounded} ${name}`;
    }
    if (stat === 'lifeRegen' || stat === 'manaRegen') {
        return `+${rounded} ${name}/秒`;
    }
    if (stat === 'revealBonus') {
        return `照亮范围 +${Math.round(value)} 格`;
    }
    if (PERCENT_STATS.has(stat)) {
        return `+${rounded}% ${name}`;
    }
    return `+${rounded} ${name}`;
}

export function rarityOf(item) {
    return RARITIES[item?.rarity] || RARITIES.normal;
}

export function itemColor(item) {
    if (!item) return RARITIES.normal.color;
    if (item.rarity === 'normal' && item.sockets && item.sockets.length > 0) return '#a9a9a9';
    return rarityOf(item).color;
}

export function clamp(n, low, high) {
    return Math.max(low, Math.min(high, n));
}

export function lerp(a, b, t) {
    return a + (b - a) * t;
}
