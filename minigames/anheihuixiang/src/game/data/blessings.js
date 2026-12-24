/**
 * 暗黑回响 · 回响祝福数据
 *
 * 原子访问器 + 祝福配方 + 稀有度/标签/神殿配置。
 * 运行时只读取这里的数据，不反向修改；所有数值都提供安全回退。
 */

export const BLESSING_VERSION = 1;

/** 稀有度：决定颜色、出现权重、预算与最多原子数量。 */
export const BLESSING_RARITIES = Object.freeze({
    common: { id: 'common', name: '普通', color: '#cfd6e6', weight: 55, maxAtoms: 1, budget: 10 },
    rare: { id: 'rare', name: '稀有', color: '#6ea8ff', weight: 30, maxAtoms: 2, budget: 20 },
    epic: { id: 'epic', name: '史诗', color: '#c07bff', weight: 12, maxAtoms: 3, budget: 32 },
    legendary: { id: 'legendary', name: '传说', color: '#ffcf5c', weight: 3, maxAtoms: 3, budget: 48 },
    curse: { id: 'curse', name: '诅咒', color: '#c04a4a', weight: 0, maxAtoms: 2, budget: -10 },
});

export const BLESSING_RARITY_ORDER = Object.freeze(['common', 'rare', 'epic', 'legendary', 'curse']);

export function blessingRarity(id) {
    return BLESSING_RARITIES[id] || BLESSING_RARITIES.common;
}

/**
 * 原子目录。key 是稳定 ID，name 是玩家可见的游戏性名称。
 * stat 有值时进入 deriveStats；否则由 world 在真实结算点读取。
 * mode: add | max；cap 是祝福侧上限（装备等其它来源仍按原规则收敛）。
 */
export const BLESSING_ATOMS = Object.freeze({
    'offense.damage': { key: 'offense.damage', name: '锋刃', unit: '%', mode: 'add', cap: 200, text: '伤害' },
    'offense.critChance': { key: 'offense.critChance', name: '猎心', unit: '%', mode: 'add', cap: 70, stat: 'critChance', text: '暴击几率' },
    'offense.critDamage': { key: 'offense.critDamage', name: '断骨', unit: '%', mode: 'add', cap: 300, stat: 'critDamage', text: '暴击伤害' },
    'offense.attackSpeed': { key: 'offense.attackSpeed', name: '疾风', unit: '%', mode: 'add', cap: 150, stat: 'attackSpeed', text: '攻击速度' },
    'offense.castSpeed': { key: 'offense.castSpeed', name: '吟唱', unit: '%', mode: 'add', cap: 150, stat: 'castSpeed', text: '施法速度' },
    'offense.cooldown': { key: 'offense.cooldown', name: '回转', unit: '%', mode: 'add', cap: 50, text: '冷却缩减' },
    'offense.lifesteal': { key: 'offense.lifesteal', name: '饮血', unit: '%', mode: 'add', cap: 25, text: '伤害吸血' },
    'offense.execute': { key: 'offense.execute', name: '斩尽', unit: '%', mode: 'max', cap: 20, text: '处决阈值' },
    'offense.armorPen': { key: 'offense.armorPen', name: '破甲', unit: '%', mode: 'add', cap: 60, text: '忽略物理减伤' },
    'offense.bossDamage': { key: 'offense.bossDamage', name: '破军', unit: '%', mode: 'add', cap: 200, text: '对精英/Boss 伤害' },
    'defense.damageTaken': { key: 'defense.damageTaken', name: '铁壁', unit: '%', mode: 'add', cap: 60, stat: 'reduceDamage', text: '受到伤害降低' },
    'defense.blockChance': { key: 'defense.blockChance', name: '格挡', unit: '%', mode: 'add', cap: 60, stat: 'blockChance', text: '格挡几率' },
    'defense.dodgeChance': { key: 'defense.dodgeChance', name: '闪身', unit: '%', mode: 'add', cap: 40, text: '闪避几率' },
    'defense.allRes': { key: 'defense.allRes', name: '守誓', unit: '%', mode: 'add', cap: 60, stat: 'allRes', text: '全抗' },
    'vital.maxLife': { key: 'vital.maxLife', name: '厚血', unit: '%', mode: 'add', cap: 150, stat: 'lifePercent', text: '最大生命' },
    'vital.maxMana': { key: 'vital.maxMana', name: '深泉', unit: '%', mode: 'add', cap: 150, stat: 'manaPercent', text: '最大法力' },
    'vital.lifeRegen': { key: 'vital.lifeRegen', name: '续燃', unit: '点/秒', mode: 'add', cap: 30, stat: 'lifeRegen', text: '生命回复' },
    'vital.manaRegen': { key: 'vital.manaRegen', name: '静流', unit: '点/秒', mode: 'add', cap: 30, stat: 'manaRegen', text: '法力回复' },
    'vital.potionPower': { key: 'vital.potionPower', name: '药引', unit: '%', mode: 'add', cap: 100, stat: 'potionPower', text: '药水恢复量' },
    'vital.deathPrevent': { key: 'vital.deathPrevent', name: '不灭', unit: '次', mode: 'max', cap: 1, text: '免死' },
    'mobility.moveSpeed': { key: 'mobility.moveSpeed', name: '踏影', unit: '%', mode: 'add', cap: 60, stat: 'moveSpeed', text: '移动速度' },
    'projectile.count': { key: 'projectile.count', name: '裂影', unit: '个', mode: 'add', cap: 3, text: '额外投射物' },
    'projectile.pierce': { key: 'projectile.pierce', name: '贯日', unit: '次', mode: 'add', cap: 5, text: '穿透' },
    'projectile.chain': { key: 'projectile.chain', name: '雷引', unit: '个', mode: 'add', cap: 3, text: '连锁目标' },
    'area.radius': { key: 'area.radius', name: '回响', unit: '%', mode: 'add', cap: 100, text: '技能范围' },
    'area.damage': { key: 'area.damage', name: '余波', unit: '%', mode: 'add', cap: 100, text: '范围伤害' },
    'summon.damage': { key: 'summon.damage', name: '兽怒', unit: '%', mode: 'add', cap: 200, text: '召唤物伤害' },
    'summon.duration': { key: 'summon.duration', name: '兽契', unit: '%', mode: 'add', cap: 100, text: '召唤物持续时间' },
    'loot.gold': { key: 'loot.gold', name: '贪火', unit: '%', mode: 'add', cap: 300, stat: 'goldFind', text: '金币获取' },
    'loot.magicFind': { key: 'loot.magicFind', name: '拾遗', unit: '%', mode: 'add', cap: 200, stat: 'magicFind', text: '魔法装备获取' },
    'loot.quantity': { key: 'loot.quantity', name: '丰饶', unit: '%', mode: 'add', cap: 50, text: '掉落数量' },
    'loot.pickupRange': { key: 'loot.pickupRange', name: '磁引', unit: '%', mode: 'add', cap: 100, text: '拾取/交互半径' },
    'progress.xp': { key: 'progress.xp', name: '速悟', unit: '%', mode: 'add', cap: 100, text: '经验获取' },
    'element.fire': { key: 'element.fire', name: '烈焰', unit: '%', mode: 'add', cap: 200, text: '火焰伤害' },
    'element.cold': { key: 'element.cold', name: '霜寒', unit: '%', mode: 'add', cap: 200, text: '冰冷伤害' },
    'element.light': { key: 'element.light', name: '雷暴', unit: '%', mode: 'add', cap: 200, text: '闪电伤害' },
    'element.poison': { key: 'element.poison', name: '蚀骨', unit: '%', mode: 'add', cap: 200, text: '毒素伤害' },
    'element.convert': { key: 'element.convert', name: '转相', unit: '%', mode: 'max', cap: 80, text: '物理转火焰' },
    'element.status': { key: 'element.status', name: '附魔', unit: '', mode: 'max', cap: 1, text: '命中附加灼烧' },
    'meta.reroll': { key: 'meta.reroll', name: '重织', unit: '次', mode: 'add', cap: 2, text: '额外重随' },
    // 分支/召唤/防御/生命移除等联动原子：只做访问器，数值封顶；结算点在 M2–M5 接入。
    'skill.branchDamage': { key: 'skill.branchDamage', name: '分支强化', unit: '%', mode: 'add', cap: 200, text: '指定分支技能伤害' },
    'summon.bearLife': { key: 'summon.bearLife', name: '熊躯', unit: '%', mode: 'add', cap: 200, text: '巨熊生命' },
    'summon.bearDamage': { key: 'summon.bearDamage', name: '熊爪', unit: '%', mode: 'add', cap: 200, text: '巨熊伤害' },
    'summon.bearRecall': { key: 'summon.bearRecall', name: '召回', unit: '%', mode: 'add', cap: 100, text: '巨熊召回治疗' },
    'defense.finalDamageReduction': { key: 'defense.finalDamageReduction', name: '终减', unit: '%', mode: 'add', cap: 60, stat: 'reduceDamage', text: '最终减伤追加' },
    'defense.trapDamage': { key: 'defense.trapDamage', name: '机关防护', unit: '%', mode: 'add', cap: 40, text: '受到的机关伤害降低' },
    'offense.maxLifePhysical': { key: 'offense.maxLifePhysical', name: '血刃', unit: '%', mode: 'add', cap: 150, text: '按最大生命附加物理伤害' },
    'vital.percentLifeRemoval': { key: 'vital.percentLifeRemoval', name: '裁决', unit: '%', mode: 'add', cap: 5, text: '生命移除增益（仅祝福之剑）' },
    'mobility.summonMoveSpeed': { key: 'mobility.summonMoveSpeed', name: '奔袭', unit: '%', mode: 'add', cap: 80, text: '召唤物移速' },
    'element.affixResistReduce': { key: 'element.affixResistReduce', name: '卸御', unit: '%', mode: 'add', cap: 40, text: '命中降低元素抗性' },
    'meta.shrineChance': { key: 'meta.shrineChance', name: '寻殿', unit: '%', mode: 'add', cap: 50, text: '神殿出现率' },
    'proc.onKill': { key: 'proc.onKill', name: '噬魂', unit: '', mode: 'add', cap: 100, text: '击杀触发' },
    'proc.onHurt': { key: 'proc.onHurt', name: '灰盾', unit: '', mode: 'add', cap: 100, text: '受伤触发' },
    'proc.onTick': { key: 'proc.onTick', name: '回响', unit: '', mode: 'add', cap: 100, text: '周期触发' },
    'proc.onCast': { key: 'proc.onCast', name: '暴响', unit: '', mode: 'add', cap: 100, text: '施法触发' },
    'risk.monsterDamage': { key: 'risk.monsterDamage', name: '代价', unit: '%', mode: 'add', cap: 100, text: '怪物伤害提高' },
});

/** 标签与共鸣：3 件激活第一层，6 件激活第二层；同标签不同祝福各计一次。 */
export const BLESSING_TAGS = Object.freeze({
    sharp: {
        name: '锋锐', color: '#f2d45c',
        tiers: [
            { count: 3, atoms: [{ key: 'offense.damage', value: 8 }, { key: 'offense.critChance', value: 5 }] },
            { count: 6, atoms: [{ key: 'offense.damage', value: 18 }, { key: 'offense.critChance', value: 10 }] },
        ],
    },
    fire: {
        name: '烈焰', color: '#ff7a3c',
        tiers: [
            { count: 3, atoms: [{ key: 'element.fire', value: 15 }, { key: 'element.status', value: 1 }] },
            { count: 6, atoms: [{ key: 'element.fire', value: 35 }, { key: 'element.status', value: 1 }] },
        ],
    },
    cold: {
        name: '霜寒', color: '#7cc8ff',
        tiers: [
            { count: 3, atoms: [{ key: 'element.cold', value: 10 }] },
            { count: 6, atoms: [{ key: 'element.cold', value: 25 }] },
        ],
    },
    storm: {
        name: '雷暴', color: '#ffe36e',
        tiers: [
            { count: 3, atoms: [{ key: 'projectile.chain', value: 1 }] },
            { count: 6, atoms: [{ key: 'projectile.chain', value: 2 }, { key: 'element.light', value: 20 }] },
        ],
    },
    blood: {
        name: '鲜血', color: '#d2475a',
        tiers: [
            { count: 3, atoms: [{ key: 'offense.lifesteal', value: 5 }] },
            { count: 6, atoms: [{ key: 'offense.lifesteal', value: 12 }] },
        ],
    },
    guard: {
        name: '守护', color: '#8a9bb8',
        tiers: [
            { count: 3, atoms: [{ key: 'defense.damageTaken', value: 8 }] },
            { count: 6, atoms: [{ key: 'defense.damageTaken', value: 18 }] },
        ],
    },
    summon: {
        name: '召唤', color: '#7fe06e',
        tiers: [
            { count: 3, atoms: [{ key: 'summon.damage', value: 20 }] },
            { count: 6, atoms: [{ key: 'summon.damage', value: 40 }] },
        ],
    },
    greed: {
        name: '贪婪', color: '#e0b050',
        tiers: [
            { count: 3, atoms: [{ key: 'loot.gold', value: 15 }] },
            { count: 6, atoms: [{ key: 'loot.gold', value: 35 }, { key: 'loot.magicFind', value: 15 }] },
        ],
    },
    swift: {
        name: '疾行', color: '#7fd8d0',
        tiers: [
            { count: 3, atoms: [{ key: 'mobility.moveSpeed', value: 6 }, { key: 'offense.attackSpeed', value: 6 }] },
            { count: 6, atoms: [{ key: 'mobility.moveSpeed', value: 15 }, { key: 'offense.attackSpeed', value: 15 }] },
        ],
    },
    echo: {
        name: '回响', color: '#b68cff',
        tiers: [
            { count: 3, atoms: [{ key: 'offense.cooldown', value: 8 }] },
            { count: 6, atoms: [{ key: 'offense.cooldown', value: 18 }, { key: 'area.radius', value: 15 }] },
        ],
    },
    life: {
        name: '生命', color: '#e07a7a',
        tiers: [
            { count: 3, atoms: [{ key: 'vital.maxLife', value: 8 }] },
            { count: 6, atoms: [{ key: 'vital.maxLife', value: 18 }, { key: 'vital.lifeRegen', value: 2 }] },
        ],
    },
    mana: {
        name: '法力', color: '#6b9bff',
        tiers: [
            { count: 3, atoms: [{ key: 'vital.manaRegen', value: 1.5 }] },
            { count: 6, atoms: [{ key: 'vital.manaRegen', value: 3 }, { key: 'offense.castSpeed', value: 12 }] },
        ],
    },
});

function atom(key, value, perRank = 0, extra = {}) {
    return Object.assign({ key, value, perRank }, extra);
}

/**
 * 手工祝福配方。name / tags / rarity 与原子共同决定卡面。
 * 数值为 1 级与每级成长；最终平衡以实测为准。
 */
export const BLESSINGS = Object.freeze([
    // ------------------------------ 普通（通用池） ------------------------------
    { id: 'ember_blade', name: '锋刃', rarity: 'common', tags: ['sharp'], flavor: '刀锋会记住每一次挥动。', atoms: [atom('offense.damage', 12, 5)] },
    { id: 'hunter_heart', name: '猎心', rarity: 'common', tags: ['sharp'], flavor: '心跳越稳，破绽越清晰。', atoms: [atom('offense.critChance', 5, 2)] },
    { id: 'swift_step', name: '疾行', rarity: 'common', tags: ['swift'], flavor: '不要停，影子就追不上你。', atoms: [atom('mobility.moveSpeed', 8, 3)] },
    { id: 'iron_bone', name: '铁骨', rarity: 'common', tags: ['guard'], flavor: '疼痛只是迟到的提醒。', atoms: [atom('defense.damageTaken', 6, 3)] },
    { id: 'thick_blood', name: '厚血', rarity: 'common', tags: ['life'], flavor: '余烬在血脉里烧得更慢。', atoms: [atom('vital.maxLife', 12, 5)] },
    { id: 'still_stream', name: '静流', rarity: 'common', tags: ['mana'], flavor: '法力像井水，越静越深。', atoms: [atom('vital.manaRegen', 1.2, 0.5)] },
    { id: 'ember_regen', name: '续燃', rarity: 'common', tags: ['life'], flavor: '伤口合拢时，火还在。', atoms: [atom('vital.lifeRegen', 1.5, 0.7)] },
    { id: 'sun_pierce', name: '贯日', rarity: 'common', tags: ['echo'], flavor: '一线光穿过两个影子。', atoms: [atom('projectile.pierce', 1, 0.5)] },
    { id: 'scavenger', name: '拾荒', rarity: 'common', tags: ['greed'], flavor: '遗落的东西总有人记得。', atoms: [atom('loot.gold', 20, 8)] },
    { id: 'lodestone', name: '磁引', rarity: 'common', tags: ['swift'], flavor: '金属与机会都会靠近。', atoms: [atom('loot.pickupRange', 25, 10)] },
    { id: 'oath_ward', name: '守誓', rarity: 'common', tags: ['guard'], flavor: '誓词挡在火焰之前。', atoms: [atom('defense.allRes', 8, 4)] },
    { id: 'quick_learn', name: '速悟', rarity: 'common', tags: ['echo'], flavor: '回响让人更快读懂死亡。', atoms: [atom('progress.xp', 25, 8)] },
    { id: 'potion_guide', name: '药引', rarity: 'common', tags: ['guard'], flavor: '药草知道该往哪里去。', atoms: [atom('vital.potionPower', 12, 6)] },

    // ------------------------------ 普通（法师池） ------------------------------
    { id: 'firewood', name: '焚薪', rarity: 'common', tags: ['fire'], classes: ['sorceress'], flavor: '把旧梦添进火里。', atoms: [atom('element.fire', 12, 5)] },
    { id: 'frostbreath', name: '霜息', rarity: 'common', tags: ['cold'], classes: ['sorceress'], flavor: '呼吸在剑尖结霜。', atoms: [atom('element.cold', 12, 5)] },
    { id: 'thunder_seal', name: '雷印', rarity: 'common', tags: ['storm'], classes: ['sorceress'], flavor: '看不见的雷在骨缝里响。', atoms: [atom('element.light', 12, 5)] },
    { id: 'bone_rot', name: '蚀骨', rarity: 'common', tags: ['blood'], classes: ['sorceress'], flavor: '最慢的伤最难忘。', atoms: [atom('element.poison', 12, 5)] },

    // ------------------------------ 稀有（通用池） ------------------------------
    { id: 'echo_arrow', name: '回响箭', rarity: 'rare', tags: ['echo'], flavor: '一支箭也会带回自己的回声。', atoms: [atom('projectile.count', 1, 1), atom('offense.damage', -8, 3)] },
    { id: 'blood_drink', name: '饮血', rarity: 'rare', tags: ['blood'], flavor: '敌人的伤口成为你的酒杯。', atoms: [atom('offense.lifesteal', 4, 2)] },
    {
        id: 'grey_shield', name: '灰盾', rarity: 'rare', tags: ['guard'], flavor: '灰烬先于血肉承受冲击。',
        atoms: [atom('proc.onHurt', 8, 4, { effect: 'shield', cooldownMs: 12000 })],
    },
    {
        id: 'thorn_mail', name: '棘甲', rarity: 'rare', tags: ['guard'], flavor: '靠近本身就是代价。',
        atoms: [atom('proc.onHurt', 12, 6, { effect: 'thorns' })],
    },
    { id: 'quake', name: '震荡', rarity: 'rare', tags: ['echo'], flavor: '回响不只存在于声音里。', atoms: [atom('area.radius', 15, 8)] },
    { id: 'greedy_fire', name: '贪火', rarity: 'rare', tags: ['greed'], flavor: '火光照见更多值钱的东西。', atoms: [atom('loot.gold', 25, 10), atom('loot.magicFind', 8, 5)] },
    { id: 'hunt', name: '猎杀', rarity: 'rare', tags: ['sharp'], flavor: '瞄准的不是身体，是破绽。', atoms: [atom('offense.critDamage', 25, 15)] },
    { id: 'bulwark', name: '坚壁', rarity: 'rare', tags: ['guard'], flavor: '守住一次，就能多走一层。', atoms: [atom('defense.blockChance', 6, 3), atom('defense.damageTaken', 3, 2)] },
    { id: 'trapward', name: '机关护符', rarity: 'rare', tags: ['guard'], flavor: '石板记得每一次踩下的声音。', atoms: [atom('defense.trapDamage', 12, 5)] },
    { id: 'wind_trace', name: '风痕', rarity: 'rare', tags: ['swift'], flavor: '刀比风更早抵达。', atoms: [atom('offense.attackSpeed', 8, 5)] },
    { id: 'relic', name: '拾遗', rarity: 'rare', tags: ['greed'], flavor: '废墟记得每一个主人。', atoms: [atom('loot.quantity', 8, 5)] },
    { id: 'breaker', name: '破军', rarity: 'rare', tags: ['sharp'], flavor: '巨物也有缝隙。', atoms: [atom('offense.bossDamage', 15, 8)] },
    { id: 'scholar_path', name: '治学', rarity: 'rare', tags: ['echo'], flavor: '读过的铭文都会替你开路。', atoms: [atom('progress.xp', 50, 15)] },

    // ------------------------------ 稀有（法师池） ------------------------------
    {
        id: 'frost_ring', name: '霜环', rarity: 'rare', tags: ['cold'], classes: ['sorceress'], flavor: '倒下的地方结出一圈白霜。',
        atoms: [atom('proc.onKill', 15, 5, { effect: 'nova', chance: true, radius: 96, element: 'cold' })],
    },
    { id: 'spell_script', name: '咒文', rarity: 'rare', tags: ['mana'], classes: ['sorceress'], flavor: '词语之间留出呼吸的缝隙。', atoms: [atom('offense.cooldown', 6, 3)] },

    // ------------------------------ 稀有（狂战池） ------------------------------
    {
        id: 'blood_repay', name: '血偿', rarity: 'rare', tags: ['blood'], classes: ['berserker'], flavor: '每一声倒下都替你续命。',
        atoms: [atom('proc.onKill', 2, 1, { effect: 'heal' })],
    },

    // ------------------------------ 史诗（通用池） ------------------------------
    {
        id: 'myriad_arrows', name: '万箭', rarity: 'epic', tags: ['echo'], flavor: '天空只落下一瞬的阴影。',
        atoms: [atom('projectile.count', 2, 1), atom('offense.damage', -15, 3), atom('offense.attackSpeed', 10, 5)],
    },
    {
        id: 'ember_wall', name: '余烬壁', rarity: 'epic', tags: ['guard'], flavor: '每隔一会儿，灰烬都会重新站起。',
        atoms: [atom('proc.onTick', 15, 5, { effect: 'shield', intervalMs: 10000 })],
    },
    {
        id: 'greed_pact', name: '贪契', rarity: 'epic', tags: ['greed'], flavor: '财富在耳边低声许诺。',
        atoms: [atom('loot.gold', 50, 15), atom('loot.magicFind', 30, 10), atom('risk.monsterDamage', 12, 5)],
    },
    { id: 'enlightened', name: '悟道', rarity: 'epic', tags: ['echo'], flavor: '死过一次的人，学得更快。', atoms: [atom('progress.xp', 100, 20)] },

    // ------------------------------ 史诗（法师池） ------------------------------
    {
        id: 'molten_heart', name: '熔火之心', rarity: 'epic', tags: ['fire'], classes: ['sorceress'], flavor: '火焰不是你的武器，是你借来的记忆。',
        atoms: [
            atom('element.convert', 40, 10, { element: 'fire' }),
            atom('element.fire', 25, 8),
            atom('element.status', 1, 0, { status: 'burn', element: 'fire' }),
        ],
    },
    {
        id: 'thunderstorm', name: '雷暴', rarity: 'epic', tags: ['storm'], classes: ['sorceress'], flavor: '雷不止落一次。',
        atoms: [atom('projectile.chain', 1, 1), atom('element.light', 20, 8)],
    },
    {
        id: 'flame_offering', name: '献焰', rarity: 'epic', tags: ['fire'], classes: ['sorceress'], flavor: '把自己的一部分交给火。',
        atoms: [atom('offense.damage', 30, 10), atom('vital.maxLife', -12, -2)],
    },

    // ------------------------------ 史诗（狂战池） ------------------------------
    {
        id: 'blood_rage', name: '血怒', rarity: 'epic', tags: ['blood'], classes: ['berserker'], flavor: '血越少，火越旺。',
        atoms: [
            atom('offense.damage', 25, 10, { when: { hpBelow: 0.35 } }),
            atom('offense.attackSpeed', 10, 5),
        ],
    },

    // ------------------------------ 史诗（德鲁伊池） ------------------------------
    {
        id: 'wolf_king', name: '狼王', rarity: 'epic', tags: ['summon'], classes: ['druid'], flavor: '群狼记得谁是王。',
        atoms: [atom('summon.damage', 30, 10), atom('summon.duration', 20, 10)],
    },

    // ------------------------------ 传说（通用池） ------------------------------
    {
        id: 'undying_ember', name: '不灭余烬', rarity: 'legendary', tags: ['guard', 'life'], flavor: '火不愿熄灭，于是它替你记住。',
        atoms: [atom('vital.deathPrevent', 1, 0), atom('vital.maxLife', -15, 0)],
    },
    {
        id: 'echo_tide', name: '回响潮汐', rarity: 'legendary', tags: ['echo'], flavor: '时间在这里打了一个结。',
        atoms: [atom('proc.onCast', 20, 5, { effect: 'echo' }), atom('offense.cooldown', -10, 0)],
    },
    {
        id: 'fate_weaver', name: '命运织者', rarity: 'legendary', tags: ['echo', 'greed'], flavor: '线头在你手里，线尾在深渊里。',
        atoms: [atom('meta.reroll', 1, 0), atom('meta.shrineChance', 10, 0)],
    },
]);

export const BLESSING_BY_ID = Object.freeze(BLESSINGS.reduce((map, def) => {
    map[def.id] = def;
    return map;
}, {}));

/** 祝福默认配置；运行时由 TUNING.blessing 覆盖，缺失时逐项回退。 */
export const BLESSING_DEFAULTS = Object.freeze({
    initialChoices: 3,
    freeRerolls: 1,
    adRerolls: 2,
    adRerollsPerRun: 6,
    extraAdPerRun: 1,
    extraEmberPerRun: 1,
    extraEmberCost: 20,
    maxBlessings: 8,
    maxRank: 3,
    shrineChance: 0.60,
    shrineChanceHighDepth: 0.75,
    secondShrineChance: 0.15,
    shrineFirstFloorGuaranteed: true,
    carryVitalsBetweenFloors: true,
    adDailyLimit: 10,
    extraEmberProduct: 'blessing_extra_draw',
});

/** 稀有度权重随深度微调；没有配置时使用默认表。 */
export const BLESSING_RARITY_WEIGHTS = Object.freeze({
    early: { common: 65, rare: 28, epic: 7, legendary: 0 },
    mid: { common: 52, rare: 34, epic: 12, legendary: 2 },
    late: { common: 42, rare: 34, epic: 19, legendary: 5 },
});

/** 解析原子数值：1 级基础 + 每级成长；负值成长也允许（代价）。 */
export function atomValue(atomDef, rank) {
    if (!atomDef) return 0;
    const base = Number(atomDef.value) || 0;
    const per = Number(atomDef.perRank) || 0;
    return base + per * Math.max(0, (Number(rank) || 1) - 1);
}

function fmt(v) {
    const rounded = Math.round(v * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** 卡面与构筑面板共用的原子文案。 */
export function atomText(atomDef, rank) {
    if (!atomDef) return '';
    const v = atomValue(atomDef, rank);
    const meta = BLESSING_ATOMS[atomDef.key] || { name: atomDef.key, unit: '' };
    const key = atomDef.key;
    switch (key) {
        case 'defense.damageTaken': return `受到伤害 -${fmt(v)}%`;
        case 'offense.cooldown': return v >= 0 ? `技能冷却 -${fmt(v)}%` : `技能冷却 +${fmt(Math.abs(v))}%`;
        case 'element.fire': return `火焰伤害 +${fmt(v)}%`;
        case 'element.cold': return `冰冷伤害 +${fmt(v)}%`;
        case 'element.light': return `闪电伤害 +${fmt(v)}%`;
        case 'element.poison': return `毒素伤害 +${fmt(v)}%`;
        case 'element.convert': return `物理伤害 ${fmt(v)}% 转为火焰`;
        case 'element.status': return '命中附加灼烧';
        case 'projectile.count': return `额外投射物 +${Math.floor(v)}`;
        case 'projectile.pierce': return `穿透 +${Math.floor(v)}`;
        case 'projectile.chain': return `连锁 +${Math.floor(v)}`;
        case 'area.radius': return `技能范围 +${fmt(v)}%`;
        case 'area.damage': return `范围伤害 +${fmt(v)}%`;
        case 'summon.damage': return `召唤物伤害 +${fmt(v)}%`;
        case 'summon.duration': return `召唤物持续 +${fmt(v)}%`;
        case 'loot.magicFind': return `MF +${fmt(v)}%`;
        case 'loot.pickupRange': return `拾取/交互半径 +${fmt(v)}%`;
        case 'loot.quantity': return `掉落数量 +${fmt(v)}%`;
        case 'progress.xp': return `经验获取 +${fmt(v)}%`;
        case 'meta.reroll': return `每次选择额外重随 +${Math.floor(v)}`;
        case 'skill.branchDamage': return `指定分支技能伤害 +${fmt(v)}%`;
        case 'summon.bearLife': return `巨熊生命 +${fmt(v)}%`;
        case 'summon.bearDamage': return `巨熊伤害 +${fmt(v)}%`;
        case 'summon.bearRecall': return `巨熊召回治疗 +${fmt(v)}%`;
        case 'defense.finalDamageReduction': return `最终减伤追加 +${fmt(v)}%`;
        case 'defense.trapDamage': return `机关伤害 -${fmt(v)}%`;
        case 'offense.maxLifePhysical': return `按最大生命附加物理伤害 +${fmt(v)}%`;
        case 'vital.percentLifeRemoval': return `生命移除比例 +${fmt(v)}%`;
        case 'mobility.summonMoveSpeed': return `召唤物移速 +${fmt(v)}%`;
        case 'element.affixResistReduce': return `命中降低元素抗性 +${fmt(v)}%`;
        case 'meta.shrineChance': return `神殿出现率 +${fmt(v)}%`;
        case 'vital.deathPrevent': return '每局免死 1 次';
        case 'proc.onHurt': {
            if (atomDef.effect === 'shield') return `受伤后获得 ${fmt(v)}% 最大生命护盾（${Math.round((atomDef.cooldownMs || 12000) / 1000)}s 冷却）`;
            if (atomDef.effect === 'thorns') return `受击反弹 ${fmt(v)}% 伤害`;
            return meta.text || '受伤触发';
        }
        case 'proc.onKill': {
            if (atomDef.effect === 'heal') return `击杀回复 ${fmt(v)}% 最大生命`;
            if (atomDef.effect === 'nova') return `${fmt(v)}% 概率击杀触发霜环`;
            return meta.text || '击杀触发';
        }
        case 'proc.onTick': {
            if (atomDef.effect === 'shield') return `每 ${Math.round((atomDef.intervalMs || 10000) / 1000)}s 获得 ${fmt(v)}% 最大生命护盾`;
            return meta.text || '周期触发';
        }
        case 'proc.onCast': {
            if (atomDef.effect === 'echo') return `${fmt(v)}% 概率技能不进入冷却`;
            return meta.text || '施法触发';
        }
        case 'risk.monsterDamage': return `怪物伤害 +${fmt(v)}%`;
        case 'offense.bossDamage': return `对精英/Boss 伤害 +${fmt(v)}%`;
        case 'offense.armorPen': return `忽略目标物理减伤 ${fmt(v)}%`;
        case 'offense.execute': return `处决生命低于 ${fmt(v)}% 的普通怪`;
        case 'offense.lifesteal': return `伤害吸血 ${fmt(v)}%`;
        default:
            return `${meta.text || meta.name || key} ${v >= 0 ? '+' : ''}${fmt(v)}${meta.unit || ''}`;
    }
}

/** 某个祝福在指定等级下的全部原子文案。 */
export function blessingAtomTexts(def, rank) {
    if (!def) return [];
    return (def.atoms || []).map((a) => atomText(a, rank)).filter(Boolean);
}

export function isBlessingRarity(value) {
    return BLESSING_RARITY_ORDER.includes(value);
}

export function tagName(id) {
    return BLESSING_TAGS[id]?.name || id;
}

export function tagColor(id) {
    return BLESSING_TAGS[id]?.color || '#9a9486';
}
