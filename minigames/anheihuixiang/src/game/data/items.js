/**
 * 暗黑回响 · 装备/词缀/符文/宝石/套装/暗金数据
 *
 * 品阶不是绝对强弱：极品蓝装、黄装可以压过普通暗金；
 * 白色/灰色底材可打孔并组成符文之语；暗金与套装也有变量范围。
 */

/* ------------------------------------------------------------------ */
/* 底材                                                                */
/* ------------------------------------------------------------------ */

export const BASES = [
    // 法杖（法师 / 德鲁伊）
    { key: 'staff0', name: '短法杖', kind: 'weapon', weaponType: 'staff', tier: 0, req: 1, damage: [4, 8], speed: 1.15, sockets: 2, classes: ['sorceress', 'druid'], value: 30 },
    { key: 'staff1', name: '战法杖', kind: 'weapon', weaponType: 'staff', tier: 1, req: 12, damage: [10, 19], speed: 1.15, sockets: 3, classes: ['sorceress', 'druid'], value: 120 },
    { key: 'staff2', name: '大法师杖', kind: 'weapon', weaponType: 'staff', tier: 2, req: 26, damage: [22, 38], speed: 1.1, sockets: 4, classes: ['sorceress', 'druid'], value: 400 },
    // 剑（圣骑士 / 狂战士）
    { key: 'sword0', name: '短剑', kind: 'weapon', weaponType: 'sword', tier: 0, req: 1, damage: [6, 11], speed: 1.35, sockets: 2, classes: ['paladin', 'berserker'], value: 32 },
    { key: 'sword1', name: '长剑', kind: 'weapon', weaponType: 'sword', tier: 1, req: 12, damage: [13, 24], speed: 1.3, sockets: 3, classes: ['paladin', 'berserker'], value: 130 },
    { key: 'sword2', name: '巨剑', kind: 'weapon', weaponType: 'sword', tier: 2, req: 26, damage: [29, 49], speed: 1.25, sockets: 4, classes: ['paladin', 'berserker'], value: 430 },
    // 斧（狂战士）
    { key: 'axe0', name: '手斧', kind: 'weapon', weaponType: 'axe', tier: 0, req: 1, damage: [7, 14], speed: 1.15, sockets: 2, classes: ['berserker'], value: 34 },
    { key: 'axe1', name: '战斧', kind: 'weapon', weaponType: 'axe', tier: 1, req: 12, damage: [17, 29], speed: 1.1, sockets: 3, classes: ['berserker'], value: 140 },
    { key: 'axe2', name: '巨斧', kind: 'weapon', weaponType: 'axe', tier: 2, req: 26, damage: [33, 57], speed: 1.05, sockets: 3, classes: ['berserker'], value: 450 },
    // 钉锤（圣骑士 / 德鲁伊）
    { key: 'mace0', name: '钉头锤', kind: 'weapon', weaponType: 'mace', tier: 0, req: 1, damage: [6, 12], speed: 1.05, sockets: 2, classes: ['paladin', 'druid'], value: 33 },
    { key: 'mace1', name: '战锤', kind: 'weapon', weaponType: 'mace', tier: 1, req: 12, damage: [14, 25], speed: 1.0, sockets: 3, classes: ['paladin', 'druid'], value: 135 },
    { key: 'mace2', name: '巨锤', kind: 'weapon', weaponType: 'mace', tier: 2, req: 26, damage: [30, 50], speed: 0.95, sockets: 3, classes: ['paladin', 'druid'], value: 440 },
    // 长柄（狂战士 / 圣骑士）
    { key: 'polearm0', name: '长柄刀', kind: 'weapon', weaponType: 'polearm', tier: 0, req: 1, damage: [8, 16], speed: 1.0, sockets: 2, classes: ['berserker', 'paladin'], value: 36 },
    { key: 'polearm1', name: '战戟', kind: 'weapon', weaponType: 'polearm', tier: 1, req: 13, damage: [19, 33], speed: 0.95, sockets: 3, classes: ['berserker', 'paladin'], value: 150 },
    { key: 'polearm2', name: '巨镰', kind: 'weapon', weaponType: 'polearm', tier: 2, req: 27, damage: [37, 61], speed: 0.9, sockets: 4, classes: ['berserker', 'paladin'], value: 480 },
    // 武器 tier3（P0 扩充，需求 35 档；tier4 留 P1）
    { key: 'staff3', name: '冥想法杖', kind: 'weapon', weaponType: 'staff', tier: 3, req: 35, damage: [42, 66], speed: 1.1, sockets: 4, classes: ['sorceress', 'druid'], value: 900 },
    { key: 'sword3', name: '锋锐长剑', kind: 'weapon', weaponType: 'sword', tier: 3, req: 35, damage: [52, 84], speed: 1.3, sockets: 4, classes: ['paladin', 'berserker'], value: 960 },
    { key: 'axe3', name: '裂战斧', kind: 'weapon', weaponType: 'axe', tier: 3, req: 35, damage: [58, 92], speed: 1.05, sockets: 3, classes: ['berserker'], value: 980 },
    { key: 'mace3', name: '雷锤', kind: 'weapon', weaponType: 'mace', tier: 3, req: 35, damage: [54, 86], speed: 0.95, sockets: 3, classes: ['paladin', 'druid'], value: 950 },
    { key: 'polearm3', name: '战镰', kind: 'weapon', weaponType: 'polearm', tier: 3, req: 36, damage: [64, 100], speed: 0.9, sockets: 4, classes: ['berserker', 'paladin'], value: 1020 },
    // 防具
    { key: 'armor0', name: '皮甲', kind: 'armor', slot: 'armor', tier: 0, req: 1, defense: 20, sockets: 2, value: 40 },
    { key: 'armor1', name: '锁子甲', kind: 'armor', slot: 'armor', tier: 1, req: 12, defense: 70, sockets: 3, value: 160 },
    { key: 'armor2', name: '板甲', kind: 'armor', slot: 'armor', tier: 2, req: 26, defense: 170, sockets: 4, value: 520 },
    { key: 'armor3', name: '幽影甲', kind: 'armor', slot: 'armor', tier: 3, req: 35, defense: 300, sockets: 4, value: 980 },
    { key: 'helm0', name: '皮帽', kind: 'helm', slot: 'helm', tier: 0, req: 1, defense: 8, sockets: 1, value: 25 },
    { key: 'helm1', name: '全盔', kind: 'helm', slot: 'helm', tier: 1, req: 11, defense: 32, sockets: 2, value: 100 },
    { key: 'helm2', name: '巨盔', kind: 'helm', slot: 'helm', tier: 2, req: 23, defense: 80, sockets: 3, value: 340 },
    { key: 'helm3', name: '幽冥盔', kind: 'helm', slot: 'helm', tier: 3, req: 33, defense: 140, sockets: 3, value: 720 },
    { key: 'shield0', name: '圆盾', kind: 'shield', slot: 'shield', tier: 0, req: 1, defense: 14, sockets: 2, classes: ['paladin'], value: 30 },
    { key: 'shield1', name: '塔盾', kind: 'shield', slot: 'shield', tier: 1, req: 12, defense: 50, sockets: 3, classes: ['paladin'], value: 140 },
    { key: 'shield2', name: '鸢盾', kind: 'shield', slot: 'shield', tier: 2, req: 25, defense: 110, sockets: 4, classes: ['paladin'], value: 460 },
    { key: 'shield3', name: '圣堂塔盾', kind: 'shield', slot: 'shield', tier: 3, req: 35, defense: 190, sockets: 4, classes: ['paladin'], value: 820 },
    { key: 'gloves0', name: '皮手套', kind: 'gloves', slot: 'gloves', tier: 0, req: 1, defense: 5, sockets: 1, value: 20 },
    { key: 'gloves1', name: '锁手套', kind: 'gloves', slot: 'gloves', tier: 1, req: 10, defense: 20, sockets: 1, value: 90 },
    { key: 'gloves2', name: '板手套', kind: 'gloves', slot: 'gloves', tier: 2, req: 22, defense: 48, sockets: 2, value: 300 },
    { key: 'gloves3', name: '幽魂手套', kind: 'gloves', slot: 'gloves', tier: 3, req: 32, defense: 88, sockets: 2, value: 560 },
    { key: 'boots0', name: '皮靴', kind: 'boots', slot: 'boots', tier: 0, req: 1, defense: 5, sockets: 1, value: 20 },
    { key: 'boots1', name: '锁靴', kind: 'boots', slot: 'boots', tier: 1, req: 10, defense: 20, sockets: 1, value: 90 },
    { key: 'boots2', name: '板靴', kind: 'boots', slot: 'boots', tier: 2, req: 22, defense: 48, sockets: 2, value: 300 },
    { key: 'boots3', name: '疾风长靴', kind: 'boots', slot: 'boots', tier: 3, req: 32, defense: 88, sockets: 2, value: 560 },
    { key: 'belt0', name: '腰带', kind: 'belt', slot: 'belt', tier: 0, req: 1, defense: 4, sockets: 0, value: 20 },
    { key: 'belt1', name: '战腰带', kind: 'belt', slot: 'belt', tier: 1, req: 10, defense: 16, sockets: 0, value: 90 },
    { key: 'belt2', name: '巨腰带', kind: 'belt', slot: 'belt', tier: 2, req: 22, defense: 40, sockets: 0, value: 300 },
    { key: 'belt3', name: '锢腰带', kind: 'belt', slot: 'belt', tier: 3, req: 32, defense: 72, sockets: 0, value: 480 },
    // 首饰（项链/戒指）孔位恒 0，不允许打孔。
    { key: 'amulet0', name: '护符', kind: 'amulet', slot: 'amulet', tier: 0, req: 1, sockets: 0, value: 60 },
    { key: 'amulet1', name: '共鸣护符', kind: 'amulet', slot: 'amulet', tier: 3, req: 30, sockets: 0, value: 560 },
    { key: 'ring0', name: '戒指', kind: 'ring', slot: 'ring', tier: 0, req: 1, sockets: 0, value: 60 },
    { key: 'ring1', name: '格律戒指', kind: 'ring', slot: 'ring', tier: 3, req: 30, sockets: 0, value: 560 },
];

export const BASE_BY_KEY = Object.fromEntries(BASES.map((b) => [b.key, b]));

export function baseSlot(base) {
    return base.kind === 'weapon' ? 'weapon' : base.slot;
}

export function baseCompatibleWithClass(base, classId) {
    return !base.classes || base.classes.indexOf(classId) >= 0;
}

/* ------------------------------------------------------------------ */
/* 词缀：[最低物等, 最小值, 最大值]                                      */
/* ------------------------------------------------------------------ */

const A = (id, label, kind, stat, slots, weight, tiers, opts = {}) => ({
    id, label, kind, stat, slots, weight, tiers, legend: !!opts.legend,
});

export const AFFIXES = [
    // —— 前缀 ——
    A('life_p', '生命的', 'prefix', 'life', ['armor', 'helm', 'shield', 'belt', 'amulet', 'ring', 'gloves', 'boots'], 20,
        [[1, 10, 18], [15, 19, 32], [30, 33, 50], [50, 51, 75], [70, 76, 110]]),
    A('mana_p', '法力的', 'prefix', 'mana', ['armor', 'helm', 'shield', 'amulet', 'ring'], 16,
        [[1, 8, 14], [15, 15, 25], [30, 26, 40], [50, 41, 60], [70, 61, 85]]),
    A('def_p', '坚实的', 'prefix', 'defense', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt'], 14,
        [[1, 10, 20], [15, 21, 40], [30, 41, 70], [50, 71, 110], [70, 111, 160]]),
    A('edef_p', '加固的', 'prefix', 'enhancedDefense', ['armor', 'helm', 'shield'], 12,
        [[1, 15, 30], [20, 31, 50], [40, 51, 80], [60, 81, 120], [75, 121, 170]]),
    A('edmg_p', '残暴的', 'prefix', 'enhancedDamage', ['weapon'], 16,
        [[1, 15, 30], [20, 31, 50], [40, 51, 80], [60, 81, 120], [75, 121, 170]]),
    A('dmg_p', '锋利的', 'prefix', 'damage', ['weapon', 'ring', 'amulet'], 10,
        [[1, 3, 6], [18, 7, 12], [35, 13, 20], [55, 21, 32], [72, 33, 50]]),
    A('fire_p', '炽热的', 'prefix', 'fireDamage', ['weapon', 'ring', 'amulet'], 7,
        [[1, 2, 4], [18, 5, 9], [35, 10, 16], [55, 17, 26], [72, 27, 40]]),
    A('cold_p', '寒冷的', 'prefix', 'coldDamage', ['weapon', 'ring', 'amulet'], 7,
        [[1, 2, 4], [18, 5, 9], [35, 10, 16], [55, 17, 26], [72, 27, 40]]),
    A('light_p', '带电的', 'prefix', 'lightDamage', ['weapon', 'ring', 'amulet'], 7,
        [[1, 3, 5], [18, 6, 11], [35, 12, 20], [55, 21, 32], [72, 33, 48]]),
    A('poison_p', '剧毒的', 'prefix', 'poisonDamage', ['weapon', 'ring', 'amulet'], 6,
        [[1, 3, 7], [18, 8, 15], [35, 16, 26], [55, 27, 40], [72, 41, 60]]),
    A('fres_p', '赤焰的', 'prefix', 'fireRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 10,
        [[1, 8, 15], [18, 16, 25], [35, 26, 35], [52, 36, 45], [70, 46, 55]]),
    A('cres_p', '霜寒的', 'prefix', 'coldRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 10,
        [[1, 8, 15], [18, 16, 25], [35, 26, 35], [52, 36, 45], [70, 46, 55]]),
    A('lres_p', '风暴的', 'prefix', 'lightRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 10,
        [[1, 8, 15], [18, 16, 25], [35, 26, 35], [52, 36, 45], [70, 46, 55]]),
    A('pres_p', '翠绿的', 'prefix', 'poisonRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 10,
        [[1, 8, 15], [18, 16, 25], [35, 26, 35], [52, 36, 45], [70, 46, 55]]),
    A('allres_p', '虹彩的', 'prefix', 'allRes', ['armor', 'helm', 'shield', 'amulet', 'ring'], 4,
        [[10, 5, 8], [28, 9, 13], [45, 14, 18], [65, 19, 25]]),
    A('ias_p', '迅捷的', 'prefix', 'attackSpeed', ['weapon', 'gloves', 'ring', 'amulet'], 8,
        [[1, 8, 12], [20, 13, 18], [40, 19, 25], [62, 26, 32]]),
    A('fcr_p', '秘术的', 'prefix', 'castSpeed', ['weapon', 'helm', 'amulet', 'ring'], 8,
        [[1, 8, 12], [20, 13, 18], [40, 19, 25], [62, 26, 32]]),
    A('crit_p', '精准的', 'prefix', 'critChance', ['weapon', 'gloves', 'ring', 'amulet'], 6,
        [[1, 3, 5], [22, 6, 9], [42, 10, 14], [65, 15, 20]]),
    A('cdmg_p', '致命的', 'prefix', 'critDamage', ['weapon', 'amulet', 'ring'], 4,
        [[20, 15, 30], [45, 31, 60], [70, 61, 100]]),
    A('move_p', '轻快的', 'prefix', 'moveSpeed', ['boots'], 6,
        [[1, 10, 15], [25, 16, 25], [50, 26, 35]]),
    A('scholar_p', '学者的', 'prefix', 'reqReduction', ['weapon', 'armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 4,
        [[1, 3, 3], [18, 4, 5], [36, 6, 8]]),
    A('diligent_p', '勤奋的', 'prefix', 'xpGain', ['helm', 'amulet', 'ring', 'gloves', 'boots', 'belt', 'armor', 'shield'], 5,
        [[1, 20, 40], [18, 45, 75], [36, 80, 125], [55, 130, 175], [72, 180, 225]]),
    A('mf_p', '幸运的', 'prefix', 'magicFind', ['helm', 'amulet', 'ring'], 5,
        [[1, 10, 20], [25, 21, 35], [48, 36, 50], [70, 51, 70]]),
    A('gf_p', '贪婪的', 'prefix', 'goldFind', ['belt', 'amulet', 'ring'], 5,
        [[1, 20, 40], [28, 41, 70], [55, 71, 100]]),
    A('undead_p', '净化的', 'prefix', 'damageVsUndead', ['weapon', 'amulet', 'ring'], 4,
        [[1, 20, 35], [30, 36, 60], [58, 61, 90]]),
    A('block_p', '坚固的', 'prefix', 'blockChance', ['shield'], 5,
        [[1, 6, 10], [25, 11, 16], [50, 17, 22]]),
    A('dr_p', '守护的', 'prefix', 'reduceDamage', ['armor', 'shield'], 4,
        [[20, 3, 5], [45, 6, 9], [70, 10, 14]]),
    A('skill_p', '秘法的', 'prefix', 'allSkills', ['helm', 'amulet', 'ring'], 2,
        [[18, 1, 1], [48, 2, 2]]),
    A('lregen_p', '再生的', 'prefix', 'lifeRegen', ['armor', 'shield', 'belt', 'amulet', 'ring'], 5,
        [[1, 1, 2], [25, 3, 5], [48, 6, 9], [70, 10, 15]]),
    A('mregen_p', '冥想的', 'prefix', 'manaRegen', ['helm', 'amulet', 'ring'], 5,
        [[1, 1, 2], [25, 3, 5], [48, 6, 9], [70, 10, 15]]),

    // —— 后缀 ——
    A('life_s', '·活力', 'suffix', 'life', ['armor', 'helm', 'shield', 'belt', 'amulet', 'ring', 'gloves', 'boots'], 14,
        [[1, 6, 12], [20, 13, 25], [40, 26, 42], [62, 43, 65]]),
    A('mana_s', '·心灵', 'suffix', 'mana', ['armor', 'helm', 'shield', 'amulet', 'ring'], 12,
        [[1, 5, 10], [20, 11, 20], [40, 21, 34], [62, 35, 52]]),
    A('def_s', '·守护', 'suffix', 'defense', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt'], 10,
        [[1, 8, 16], [20, 17, 34], [40, 35, 60], [62, 61, 95]]),
    A('fres_s', '·温暖', 'suffix', 'fireRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 8,
        [[1, 6, 12], [22, 13, 20], [45, 21, 30], [68, 31, 40]]),
    A('cres_s', '·冰川', 'suffix', 'coldRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 8,
        [[1, 6, 12], [22, 13, 20], [45, 21, 30], [68, 31, 40]]),
    A('lres_s', '·雷霆', 'suffix', 'lightRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 8,
        [[1, 6, 12], [22, 13, 20], [45, 21, 30], [68, 31, 40]]),
    A('pres_s', '·毒蛇', 'suffix', 'poisonRes', ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring'], 8,
        [[1, 6, 12], [22, 13, 20], [45, 21, 30], [68, 31, 40]]),
    A('ias_s', '·迅疾', 'suffix', 'attackSpeed', ['weapon', 'gloves', 'ring', 'amulet'], 6,
        [[1, 6, 10], [25, 11, 15], [50, 16, 22]]),
    A('fcr_s', '·学徒', 'suffix', 'castSpeed', ['weapon', 'helm', 'amulet', 'ring'], 6,
        [[1, 6, 10], [25, 11, 15], [50, 16, 22]]),
    A('crit_s', '·处决', 'suffix', 'critChance', ['weapon', 'gloves', 'ring', 'amulet'], 5,
        [[1, 2, 4], [28, 5, 8], [52, 9, 12]]),
    A('mf_s', '·财富', 'suffix', 'magicFind', ['helm', 'amulet', 'ring'], 5,
        [[1, 8, 16], [28, 17, 28], [52, 29, 45]]),
    A('gf_s', '·贪欲', 'suffix', 'goldFind', ['belt', 'amulet', 'ring'], 5,
        [[1, 15, 30], [30, 31, 55], [58, 56, 85]]),
    A('lregen_s', '·复生', 'suffix', 'lifeRegen', ['armor', 'shield', 'belt', 'amulet', 'ring'], 5,
        [[1, 1, 2], [28, 3, 4], [52, 5, 8]]),
    A('mregen_s', '·潮汐', 'suffix', 'manaRegen', ['helm', 'amulet', 'ring'], 5,
        [[1, 1, 2], [28, 3, 4], [52, 5, 8]]),
    A('move_s', '·疾行', 'suffix', 'moveSpeed', ['boots'], 5,
        [[1, 8, 12], [30, 13, 20], [55, 21, 28]]),
    A('undead_s', '·驱邪', 'suffix', 'damageVsUndead', ['weapon', 'amulet', 'ring'], 4,
        [[1, 15, 30], [32, 31, 55], [60, 56, 80]]),
    // 头盔照亮不再走普通词缀池：蓝色及以上头盔由生成器按 20% 概率附加 +1/+2 格。
    A('dmg_s', '·屠戮', 'suffix', 'damage', ['weapon', 'ring', 'amulet'], 6,
        [[1, 2, 5], [25, 6, 10], [48, 11, 17], [70, 18, 28]]),

    // —— 高层一批 · 物等 40：输出突破 ——
    A('elemPen_p', '破法的', 'prefix', 'elemPen', ['weapon', 'helm', 'amulet', 'ring'], 5,
        [[40, 4, 7], [60, 8, 12], [80, 13, 18]], { legend: true }),
    A('classSkill_p', '宗师的', 'prefix', 'classSkills', ['helm', 'amulet', 'ring'], 3,
        [[40, 1, 1], [80, 2, 2]]),
    A('ias_high_p', '疾风的', 'prefix', 'attackSpeed', ['weapon', 'gloves', 'ring', 'amulet'], 6,
        [[40, 18, 24], [65, 25, 31]]),
    A('fcr_high_p', '瞬发的', 'prefix', 'castSpeed', ['weapon', 'helm', 'amulet', 'ring'], 6,
        [[40, 18, 24], [65, 25, 31]]),
    A('cdmg_high_p', '碎颅的', 'prefix', 'critDamage', ['weapon', 'amulet', 'ring'], 3,
        [[80, 101, 140]]),

    // —— 高层二批 · 物等 60：生存与触发 ——
    A('lifesteal_p', '汲血的', 'prefix', 'lifesteal', ['weapon', 'ring', 'amulet'], 5,
        [[60, 3, 5], [80, 6, 9]], { legend: true }),
    A('manaOnKill_s', '·清思', 'suffix', 'manaOnKill', ['weapon', 'helm', 'amulet', 'ring'], 5,
        [[60, 1, 2], [80, 3, 5]]),
    A('thorns_s', '·荆棘', 'suffix', 'thorns', ['armor', 'shield', 'helm', 'gloves', 'boots'], 5,
        [[60, 8, 15], [80, 16, 28]]),
    A('lifePct_p', '雄浑的', 'prefix', 'lifePercent', ['armor', 'helm', 'shield', 'belt', 'amulet', 'ring'], 5,
        [[60, 4, 6], [80, 7, 9]], { legend: true }),

    // —— 高层三批 · 物等 80：特化 build ——
    A('summon_p', '驭灵的', 'prefix', 'summonPower', ['weapon', 'helm', 'amulet'], 3,
        [[80, 1, 1]], { legend: true }),
    A('bossDmg_p', '斩将的', 'prefix', 'bossDamage', ['weapon', 'amulet', 'ring'], 4,
        [[80, 8, 14]], { legend: true }),
];

/* ------------------------------------------------------------------ */
/* 暗金                                                                */
/* ------------------------------------------------------------------ */

const V = (stat, value) => ({ stat, value });
const R = (stat, min, max) => ({ stat, min, max });

export const UNIQUES = [
    {
        key: 'chaos_eye', name: '渊瞳', baseKey: 'staff1', ilvl: 20,
        mods: [V('allSkills', 2), R('castSpeed', 20, 30), R('fireDamage', 22, 35), R('mana', 45, 70), R('magicFind', 12, 20)],
        flavor: '它看见的，不是你，而是你身后的深渊。',
    },
    {
        key: 'oathkeeper', name: '誓壁', baseKey: 'shield1', ilvl: 24,
        mods: [R('enhancedDefense', 70, 100), R('allRes', 20, 30), R('blockChance', 12, 18), R('life', 35, 55), R('damageVsUndead', 30, 50)],
        flavor: '誓言比钢铁更重。',
    },
    {
        key: 'bloodroar', name: '血啸', baseKey: 'axe1', ilvl: 24,
        mods: [R('enhancedDamage', 70, 100), R('critChance', 8, 12), R('life', 40, 65), R('attackSpeed', 10, 18)],
        flavor: '它从不渴，只会在饮血后嘶吼。',
    },
    {
        key: 'heartwood', name: '古木心核', baseKey: 'amulet0', ilvl: 22,
        mods: [V('allSkills', 1), R('life', 40, 65), R('mana', 30, 50), R('lifeRegen', 2, 4), R('manaRegen', 1, 3)],
        flavor: '一片不会枯萎的叶子，仍在跳动。',
    },
    {
        key: 'ashen_grip', name: '烬握', baseKey: 'gloves1', ilvl: 20,
        mods: [R('fireRes', 25, 40), R('fireDamage', 12, 22), R('attackSpeed', 8, 14), R('critChance', 3, 6)],
        flavor: '握住它的人，掌心永远温热。',
    },
    {
        key: 'nightwalker', name: '夜履', baseKey: 'boots1', ilvl: 22,
        mods: [R('moveSpeed', 25, 35), R('coldRes', 20, 30), R('defense', 35, 55), R('life', 18, 30)],
        flavor: '脚步声消失在黑暗之前。',
    },
    {
        key: 'greed_ring', name: '贪欲指环', baseKey: 'ring0', ilvl: 18,
        mods: [R('magicFind', 25, 40), R('goldFind', 45, 70), R('life', 10, 20)],
        flavor: '它总是比你的手指更紧。',
    },
    {
        key: 'bone_warden', name: '骨门守望者', baseKey: 'helm1', ilvl: 26,
        // 保留固定防御/抗性；照亮由生成器按蓝色以上头盔的 20% 规则追加，避免超过 +2 格。
        mods: [R('allRes', 15, 22), R('enhancedDefense', 60, 90), R('life', 30, 50), R('coldRes', 15, 25)],
        flavor: '亡者也需要一个看守。',
    },
    {
        key: 'verdant_bough', name: '青枝', baseKey: 'staff1', ilvl: 24,
        mods: [V('classSkills', 1), R('lifeRegen', 3, 5), R('poisonRes', 25, 40), R('mana', 30, 50), R('summonPower', 1, 1)],
        flavor: '折下它时，森林没有发出声音。',
    },
    {
        key: 'ashbringer', name: '烬誓', baseKey: 'sword1', ilvl: 26,
        mods: [R('enhancedDamage', 85, 120), R('damageVsUndead', 45, 70), R('fireDamage', 15, 28), R('critChance', 6, 10)],
        flavor: '灰烬之下，仍然有火。',
    },

    // —— P1 新高物等暗金 · 物等 35（中期毕业过渡，绑定 tier3 底材） ——
    {
        key: 'flame_hearth', name: '炉心', baseKey: 'staff3', ilvl: 35,
        mods: [R('enhancedDamage', 85, 120), V('classSkills', 1), R('fireDamage', 30, 45), R('castSpeed', 15, 22), R('mana', 50, 80)],
        flavor: '杖首的花苞永远烧着，却从不灼伤持杖的手。',
    },
    {
        key: 'aegis_vow', name: '誓盾', baseKey: 'shield3', ilvl: 35,
        mods: [R('enhancedDefense', 90, 130), R('blockChance', 14, 20), R('allRes', 18, 26), R('reduceDamage', 5, 8), R('life', 40, 60)],
        flavor: '誓言刻在盾背，比盾面的划痕更深。',
    },
    {
        key: 'butcher_howl', name: '屠嚎', baseKey: 'axe3', ilvl: 35,
        mods: [R('enhancedDamage', 90, 130), R('critChance', 8, 12), R('attackSpeed', 12, 18), R('lifesteal', 3, 5), R('life', 40, 60)],
        flavor: '斧口的低吼，只有猎物听得见。',
    },
    {
        key: 'wolf_antler', name: '狼角杖', baseKey: 'staff3', ilvl: 35,
        mods: [V('classSkills', 1), R('summonPower', 1, 1), R('lifeRegen', 3, 5), R('poisonRes', 20, 30), R('mana', 35, 55)],
        flavor: '鹿角上的萤火，是狼群引路的灯。',
    },

    // —— P1 新高物等暗金 · 物等 50（高层核心，带特化触发词条） ——
    {
        key: 'void_prism', name: '虚空棱镜', baseKey: 'staff3', ilvl: 50,
        mods: [R('elemPen', 8, 12), V('allSkills', 1), R('castSpeed', 18, 26), R('coldDamage', 25, 38), R('lightDamage', 25, 38), R('mana', 60, 90)],
        flavor: '棱镜折出的光，照不进任何一道抗性。',
    },
    {
        key: 'dawn_crown', name: '黎明冠', baseKey: 'helm3', ilvl: 50,
        mods: [V('allSkills', 1), R('allRes', 20, 28), R('blockChance', 10, 15), R('life', 50, 75), R('castSpeed', 10, 16)],
        flavor: '冠上的白日，是不退场的黎明。',
    },
    {
        key: 'crimson_edge', name: '血誓锋', baseKey: 'sword3', ilvl: 50,
        mods: [R('enhancedDamage', 110, 150), R('critDamage', 60, 90), R('lifesteal', 4, 6), R('damageVsUndead', 30, 50), R('attackSpeed', 10, 16)],
        flavor: '剑脊里的红光，随心跳一明一灭。',
    },
    {
        key: 'den_grip', name: '窝爪护腕', baseKey: 'gloves3', ilvl: 50,
        mods: [R('summonPower', 1, 1), R('attackSpeed', 10, 16), R('lifeRegen', 3, 5), R('critChance', 4, 7), R('poisonRes', 18, 28)],
        flavor: '狼眼宝石盯着你的手背，像盯着一只幼狼。',
    },

    // —— P1 新高物等暗金 · 物等 70（无尽追求，毕业特化） ——
    {
        key: 'storm_heart', name: '雷暴核心', baseKey: 'staff3', ilvl: 70,
        mods: [R('elemPen', 13, 18), V('allSkills', 2), R('castSpeed', 22, 30), R('lightDamage', 40, 60), R('fireDamage', 35, 55), R('mana', 70, 100)],
        flavor: '雷暴核心在杖首盘绕，整支杖都在低沉轰鸣。',
    },
    {
        key: 'death_roar', name: '殁吼巨斧', baseKey: 'axe3', ilvl: 70,
        mods: [R('enhancedDamage', 150, 200), R('critDamage', 80, 120), R('lifePercent', 6, 9), R('lifesteal', 5, 8), R('bossDamage', 10, 16), R('attackSpeed', 8, 14)],
        flavor: '斧背的脊刺竖起时，吼声已经先一步到了。',
    },

    // —— B3a 机制型暗金 · 法师 / 圣骑（2026-12-25） ——
    {
        key: 'ember_reaper', name: '烬镰杖', baseKey: 'staff2', ilvl: 26,
        uniqueEffectId: 'ember_reaper',
        mods: [R('fireDamage', 25, 38), R('castSpeed', 12, 18), R('critChance', 5, 8), R('mana', 40, 60)],
        flavor: '镰刃扫过之处，余烬会记住每一道伤口。',
    },
    {
        key: 'chain_relic', name: '索魂法典', baseKey: 'staff1', ilvl: 20,
        uniqueEffectId: 'chain_relic',
        mods: [R('lightDamage', 18, 28), R('castSpeed', 10, 16), R('manaOnKill', 2, 4), R('mana', 30, 50)],
        flavor: '翻到最后一页时，亡魂会顺着电光找到下一个目标。',
    },
    {
        key: 'ash_veil', name: '灰幕甲', baseKey: 'armor1', ilvl: 22,
        uniqueEffectId: 'ash_veil',
        mods: [R('allRes', 12, 18), R('enhancedDefense', 40, 60), R('life', 25, 40), R('coldRes', 12, 20)],
        flavor: '火光乍熄的灰雾里，你比灰烬更难被看清。',
    },
    {
        key: 'judge_circlet', name: '裁断盔', baseKey: 'helm2', ilvl: 26,
        uniqueEffectId: 'judge_circlet',
        mods: [R('blockChance', 10, 15), R('allRes', 10, 16), R('life', 30, 45), R('damageVsUndead', 25, 40)],
        flavor: '盔沿的金环垂落，像一道道落向罪人头顶的判词。',
    },
    {
        key: 'retort_grip', name: '反伤护手', baseKey: 'gloves2', ilvl: 24,
        uniqueEffectId: 'retort_grip',
        mods: [R('thorns', 12, 20), R('allRes', 8, 14), R('attackSpeed', 8, 12), R('life', 20, 35)],
        flavor: '你挡住的每一击，掌间都替你记下了仇。',
    },
    {
        key: 'sanctuary_signet', name: '圣域戒', baseKey: 'ring0', ilvl: 22,
        uniqueEffectId: 'sanctuary_signet',
        mods: [R('critChance', 5, 8), R('life', 25, 40), R('allRes', 8, 14)],
        flavor: '戒指内侧温热，像始终有一处圣所为你敞开。',
    },

    // —— B3b 机制型暗金 · 狂战 / 德鲁伊 / 通用（2026-12-25） ——
    {
        key: 'blood_ring', name: '嗜血战戒', baseKey: 'ring0', ilvl: 20,
        uniqueEffectId: 'blood_ring',
        mods: [R('lifesteal', 3, 5), R('life', 25, 40), R('critChance', 4, 7)],
        flavor: '每一颗倒下的头颅，都给指环添一分热度。',
    },
    {
        key: 'skull_splitter', name: '碎颅巨斧', baseKey: 'axe2', ilvl: 26,
        uniqueEffectId: 'skull_splitter',
        mods: [R('enhancedDamage', 80, 110), R('critChance', 8, 12), R('critDamage', 50, 80), R('attackSpeed', 8, 12)],
        flavor: '斧缝里卡着的碎片，记得每一次砸开颅骨的声响。',
    },
    {
        key: 'giant_bane', name: '诛将战镰', baseKey: 'polearm2', ilvl: 28,
        uniqueEffectId: 'giant_bane',
        mods: [R('bossDamage', 12, 18), R('enhancedDamage', 70, 100), R('attackSpeed', 8, 12), R('life', 25, 40)],
        flavor: '长镰专为高大的目标而磨，巨人也有低头的一刻。',
    },
    {
        key: 'pack_call', name: '群嚎鹿角杖', baseKey: 'staff2', ilvl: 26,
        uniqueEffectId: 'pack_call',
        mods: [V('classSkills', 1), R('summonPower', 1, 1), R('lifeRegen', 3, 5), R('mana', 35, 55)],
        flavor: '鹿角上的风一吹，远处的狼群便齐声回应。',
    },
    {
        key: 'moss_carapace', name: '苔甲', baseKey: 'armor2', ilvl: 24,
        uniqueEffectId: 'moss_carapace',
        mods: [R('allRes', 10, 16), R('enhancedDefense', 50, 80), R('lifeRegen', 3, 5), R('life', 30, 45)],
        flavor: '甲片上青苔愈浓，像林间万物替你挡住了风雨。',
    },
    {
        key: 'spring_root', name: '春根靴', baseKey: 'boots2', ilvl: 22,
        uniqueEffectId: 'spring_root',
        mods: [R('lifeRegen', 3, 5), R('manaRegen', 2, 4), R('moveSpeed', 15, 22), R('poisonRes', 15, 25)],
        flavor: '靴底缠满嫩根，踏过之处便有新的生机。',
    },
    {
        key: 'grab_line', name: '拾攫腰带', baseKey: 'belt1', ilvl: 18,
        uniqueEffectId: 'grab_line',
        mods: [R('magicFind', 18, 28), R('goldFind', 30, 50), R('life', 15, 25)],
        flavor: '腰带上的钩子，总比手先够向散落的财宝。',
    },
];

export const UNIQUE_BY_KEY = Object.fromEntries(UNIQUES.map((u) => [u.key, u]));

/* ------------------------------------------------------------------ */
/* 套装                                                                */
/* ------------------------------------------------------------------ */

export const SETS = [
    {
        key: 'emberwalker', name: '灰烬行者',
        pieces: [
            {
                key: 'ember_helm', name: '灰烬行者头冠', baseKey: 'helm1', ilvl: 18,
                mods: [R('fireRes', 15, 25), R('mana', 15, 25), R('castSpeed', 6, 10)],
            },
            {
                key: 'ember_robe', name: '灰烬行者长袍', baseKey: 'armor1', ilvl: 20,
                mods: [R('enhancedDefense', 30, 50), R('fireRes', 20, 30), R('life', 25, 40)],
            },
            {
                key: 'ember_staff', name: '灰烬行者法杖', baseKey: 'staff1', ilvl: 22,
                mods: [R('fireDamage', 15, 25), R('castSpeed', 8, 12), V('classSkills', 1)],
            },
            {
                key: 'ember_gloves', name: '烬行手套', baseKey: 'gloves1', ilvl: 18,
                mods: [R('fireRes', 15, 25), R('attackSpeed', 8, 12), R('mana', 15, 25)],
            },
        ],
        bonuses: [
            { pieces: 2, mods: [R('fireRes', 15, 25), R('castSpeed', 8, 12)] },
            { pieces: 4, mods: [V('allSkills', 1), R('fireDamage', 20, 30), R('manaRegen', 2, 4)] },
        ],
    },
    {
        key: 'deathjudge', name: '亡灵审判',
        pieces: [
            {
                key: 'judge_shield', name: '审判者壁垒', baseKey: 'shield1', ilvl: 20,
                mods: [R('enhancedDefense', 40, 60), R('blockChance', 10, 15), R('allRes', 10, 18)],
            },
            {
                key: 'judge_mace', name: '审判者钉锤', baseKey: 'mace1', ilvl: 20,
                mods: [R('enhancedDamage', 40, 60), R('damageVsUndead', 35, 60), R('life', 20, 35)],
            },
            {
                key: 'judge_belt', name: '审判者腰带', baseKey: 'belt1', ilvl: 18,
                mods: [R('defense', 25, 40), R('allRes', 8, 14), R('life', 25, 40)],
            },
            {
                key: 'judge_boots', name: '审判者靴', baseKey: 'boots1', ilvl: 18,
                mods: [R('defense', 25, 40), R('life', 20, 35), R('allRes', 8, 14)],
            },
        ],
        bonuses: [
            { pieces: 2, mods: [R('enhancedDefense', 50, 70), R('damageVsUndead', 30, 50)] },
            { pieces: 4, mods: [V('allSkills', 1), R('allRes', 15, 25), R('enhancedDamage', 30, 50)] },
        ],
    },

    // —— P1 新套装 · 狼主契约（德鲁伊召唤，3 件） ——
    {
        key: 'wolf_pact', name: '狼主契约',
        pieces: [
            {
                key: 'wolf_pact_helm', name: '狼主契约头冠', baseKey: 'helm3', ilvl: 35,
                mods: [R('lifeRegen', 2, 4), R('poisonRes', 18, 26), R('life', 35, 50)],
            },
            {
                key: 'wolf_pact_robe', name: '狼主契约皮衣', baseKey: 'armor3', ilvl: 35,
                mods: [R('enhancedDefense', 40, 60), R('life', 40, 60), R('coldRes', 18, 26)],
            },
            {
                key: 'wolf_pact_staff', name: '狼主契约角杖', baseKey: 'staff3', ilvl: 35,
                mods: [V('classSkills', 1), R('summonPower', 1, 1), R('mana', 30, 50)],
            },
            {
                key: 'wolf_pact_gloves', name: '狼主爪套', baseKey: 'gloves3', ilvl: 35,
                mods: [R('attackSpeed', 10, 14), R('lifeRegen', 2, 4), R('poisonRes', 18, 26)],
            },
        ],
        bonuses: [
            { pieces: 2, mods: [R('summonPower', 1, 1), R('life', 30, 45)] },
            { pieces: 4, mods: [V('classSkills', 1), R('summonPower', 1, 1), R('lifeRegen', 3, 5)] },
        ],
    },

    // —— P1 新套装 · 烈焰法典（法师元素，3 件） ——
    {
        key: 'flame_code', name: '烈焰法典',
        pieces: [
            {
                key: 'flame_code_helm', name: '烈焰法典兜帽', baseKey: 'helm3', ilvl: 35,
                mods: [R('castSpeed', 8, 12), R('mana', 30, 45), R('fireRes', 18, 26)],
            },
            {
                key: 'flame_code_staff', name: '烈焰法典卷杖', baseKey: 'staff3', ilvl: 35,
                mods: [R('fireDamage', 25, 38), R('castSpeed', 10, 14), V('classSkills', 1)],
            },
            {
                key: 'flame_code_amulet', name: '烈焰法典护符', baseKey: 'amulet1', ilvl: 35,
                mods: [R('allRes', 12, 18), R('mana', 35, 50), R('fireDamage', 15, 25)],
            },
            {
                key: 'flame_code_ring', name: '法典戒', baseKey: 'ring1', ilvl: 35,
                mods: [R('allRes', 12, 18), R('fireDamage', 15, 25), R('mana', 30, 45)],
            },
        ],
        bonuses: [
            { pieces: 2, mods: [R('castSpeed', 10, 14), R('fireDamage', 20, 30)] },
            { pieces: 4, mods: [V('allSkills', 1), R('elemPen', 6, 10), R('allRes', 12, 18)] },
        ],
    },

    // —— P1 新套装 · 坚誓壁垒（圣骑格挡，4 件） ——
    {
        key: 'oath_wall', name: '坚誓壁垒',
        pieces: [
            {
                key: 'oath_wall_shield', name: '坚誓壁垒塔盾', baseKey: 'shield3', ilvl: 35,
                mods: [R('enhancedDefense', 50, 70), R('blockChance', 10, 14), R('allRes', 12, 18)],
            },
            {
                key: 'oath_wall_armor', name: '坚誓壁垒甲', baseKey: 'armor3', ilvl: 35,
                mods: [R('enhancedDefense', 50, 70), R('life', 40, 55), R('allRes', 10, 16)],
            },
            {
                key: 'oath_wall_helm', name: '坚誓壁垒盔', baseKey: 'helm3', ilvl: 35,
                mods: [R('enhancedDefense', 35, 55), R('blockChance', 6, 10), R('life', 30, 45)],
            },
            {
                key: 'oath_wall_belt', name: '坚誓壁垒腰带', baseKey: 'belt3', ilvl: 35,
                mods: [R('defense', 30, 45), R('life', 30, 45), R('reduceDamage', 3, 5)],
            },
        ],
        bonuses: [
            { pieces: 2, mods: [R('blockChance', 10, 14), R('allRes', 12, 18)] },
            { pieces: 4, mods: [V('allSkills', 1), R('damageVsUndead', 30, 45), R('lifePercent', 4, 6)] },
        ],
    },

    // —— B4 新套装 · 血掠者（狂战低血/暴击/吸血，4 件雏形；6 件预留） ——
    {
        key: 'blood_reaver', name: '血掠者',
        pieces: [
            {
                key: 'reaver_axe', name: '血掠者战斧', baseKey: 'axe2', ilvl: 26,
                mods: [R('enhancedDamage', 40, 60), R('critChance', 6, 10), R('lifesteal', 3, 5)],
            },
            {
                key: 'reaver_helm', name: '血掠者盔', baseKey: 'helm2', ilvl: 26,
                mods: [R('life', 30, 45), R('lifeRegen', 2, 4), R('critDamage', 20, 35)],
            },
            {
                key: 'reaver_armor', name: '血掠者甲', baseKey: 'armor2', ilvl: 26,
                mods: [R('enhancedDefense', 40, 60), R('life', 35, 50), R('lifesteal', 2, 4)],
            },
            {
                key: 'reaver_gloves', name: '血掠者护手', baseKey: 'gloves2', ilvl: 26,
                mods: [R('attackSpeed', 10, 14), R('critChance', 5, 9), R('thorns', 15, 25)],
            },
        ],
        bonuses: [
            { pieces: 2, mods: [R('damagePercent', 6, 10), R('lifesteal', 3, 5)] },
            { pieces: 4, mods: [V('allSkills', 1), R('critDamage', 25, 40), R('lifePercent', 4, 6)] },
        ],
    },
];

export const SET_BY_KEY = Object.fromEntries(SETS.map((s) => [s.key, s]));

export function setPieceDef(setKey, pieceKey) {
    const set = SET_BY_KEY[setKey];
    if (!set) return null;
    return set.pieces.find((p) => p.key === pieceKey) || null;
}

/* ------------------------------------------------------------------ */
/* 宝石                                                                */
/* ------------------------------------------------------------------ */

export const GEM_TIER_NAMES = ['碎裂', '瑕疵', '普通', '无瑕', '完美'];
export const GEM_TIER_COLORS = ['#8b5a5a', '#b36b6b', '#d9534f', '#ff7b6b', '#ff4b3c'];

export const GEM_TYPES = [
    {
        key: 'ruby', name: '红宝石', color: '#e34b4b',
        tiers: [
            { mods: { fireRes: 6, life: 8 } }, { mods: { fireRes: 10, life: 14 } },
            { mods: { fireRes: 15, life: 20 } }, { mods: { fireRes: 20, life: 28 } },
            { mods: { fireRes: 25, life: 38 } },
        ],
    },
    {
        key: 'sapphire', name: '蓝宝石', color: '#4b8de3',
        tiers: [
            { mods: { coldRes: 6, mana: 8 } }, { mods: { coldRes: 10, mana: 14 } },
            { mods: { coldRes: 15, mana: 20 } }, { mods: { coldRes: 20, mana: 28 } },
            { mods: { coldRes: 25, mana: 38 } },
        ],
    },
    {
        key: 'topaz', name: '黄玉', color: '#e3c44b',
        tiers: [
            { mods: { lightRes: 6, magicFind: 6 } }, { mods: { lightRes: 10, magicFind: 10 } },
            { mods: { lightRes: 15, magicFind: 15 } }, { mods: { lightRes: 20, magicFind: 20 } },
            { mods: { lightRes: 25, magicFind: 25 } },
        ],
    },
    {
        key: 'emerald', name: '翡翠', color: '#4be37a',
        tiers: [
            { mods: { poisonRes: 6, defense: 8 } }, { mods: { poisonRes: 10, defense: 15 } },
            { mods: { poisonRes: 15, defense: 25 } }, { mods: { poisonRes: 20, defense: 40 } },
            { mods: { poisonRes: 25, defense: 60 } },
        ],
    },
    {
        key: 'diamond', name: '钻石', color: '#e8f4ff',
        tiers: [
            { mods: { allRes: 3, enhancedDamage: 5 } }, { mods: { allRes: 5, enhancedDamage: 8 } },
            { mods: { allRes: 7, enhancedDamage: 12 } }, { mods: { allRes: 10, enhancedDamage: 18 } },
            { mods: { allRes: 14, enhancedDamage: 25 } },
        ],
    },
    {
        key: 'skull', name: '骷髅', color: '#d8d0b8',
        tiers: [
            { mods: { lifeRegen: 1, manaRegen: 1, life: 5 } }, { mods: { lifeRegen: 2, manaRegen: 2, life: 10 } },
            { mods: { lifeRegen: 3, manaRegen: 3, life: 15 } }, { mods: { lifeRegen: 4, manaRegen: 4, life: 20 } },
            { mods: { lifeRegen: 6, manaRegen: 6, life: 30 } },
        ],
    },
];

export const GEM_BY_KEY = Object.fromEntries(GEM_TYPES.map((g) => [g.key, g]));

/* ------------------------------------------------------------------ */
/* 符文                                                                */
/* ------------------------------------------------------------------ */

const RUNE = (key, name, stat, weight) => ({ key, name, stat, weight });

export const RUNES = [
    RUNE('El', '烬纹', { critChance: 5 }, 120),
    RUNE('Eld', '霜痕', { damageVsUndead: 20 }, 110),
    RUNE('Tir', '星砂', { mana: 15 }, 100),
    RUNE('Nef', '幽砾', { defense: 15 }, 90),
    RUNE('Eth', '风髓', { moveSpeed: 5 }, 80),
    RUNE('Ith', '铁语', { damage: 5 }, 72),
    RUNE('Tal', '毒枝', { poisonRes: 15 }, 64),
    RUNE('Ral', '火印', { fireRes: 20 }, 56),
    RUNE('Ort', '雷骨', { lightRes: 20 }, 48),
    RUNE('Thul', '冰魄', { coldRes: 20 }, 40),
    RUNE('Amn', '血契', { life: 25 }, 32),
    RUNE('Sol', '日曜', { damage: 8 }, 26),
    RUNE('Shael', '疾影', { attackSpeed: 10 }, 20),
    RUNE('Dol', '苦痛', { lifeRegen: 3 }, 15),
    RUNE('Hel', '暮色', { moveSpeed: 8 }, 11),
    RUNE('Io', '生息', { life: 30 }, 8),
    RUNE('Lum', '月华', { mana: 25 }, 6),
    RUNE('Ko', '守御', { defense: 30 }, 4.5),
    RUNE('Fal', '烈风', { enhancedDamage: 20 }, 3.2),
    RUNE('Lem', '金辉', { goldFind: 30 }, 2.2),
    RUNE('Pul', '裂石', { enhancedDamage: 30 }, 1.5),
    RUNE('Um', '虹膜', { allRes: 10 }, 1.0),
    RUNE('Mal', '锐意', { critChance: 8 }, 0.7),
    RUNE('Ist', '财源', { magicFind: 25 }, 0.45),
    RUNE('Gul', '统御', { allSkills: 1 }, 0.3),
    RUNE('Vex', '秘澜', { manaRegen: 4 }, 0.2),
    RUNE('Ohm', '磐力', { enhancedDamage: 40 }, 0.13),
    RUNE('Lo', '裁决', { critDamage: 30 }, 0.08),
    RUNE('Sur', '潮汐', { mana: 40 }, 0.05),
    RUNE('Ber', '铁壁', { reduceDamage: 8 }, 0.03),
    RUNE('Jah', '疾行', { moveSpeed: 12 }, 0.02),
    RUNE('Cham', '极寒', { coldDamage: 30 }, 0.01),
    RUNE('Zod', '终焉', { enhancedDamage: 50 }, 0.005),
];

export const RUNE_BY_KEY = Object.fromEntries(RUNES.map((r) => [r.key, r]));
export const RUNE_INDEX = Object.fromEntries(RUNES.map((r, i) => [r.key, i]));

/* ------------------------------------------------------------------ */
/* 符文之语                                                            */
/* ------------------------------------------------------------------ */

export const RUNEWORDS = [
    {
        key: 'leaf', name: '萌芽', runes: ['Tir', 'Ral'], bases: ['staff'],
        mods: [V('allSkills', 1), R('fireDamage', 18, 30), R('castSpeed', 15, 25), R('fireRes', 25, 35)],
        desc: '法杖上的第一束火。',
    },
    {
        key: 'steel', name: '淬锋', runes: ['Tir', 'El'], bases: ['sword', 'axe', 'mace'],
        mods: [R('enhancedDamage', 30, 50), R('attackSpeed', 15, 25), R('critChance', 4, 7), R('damage', 3, 6)],
        desc: '简单、直接、可靠。',
    },
    {
        key: 'stealth', name: '潜影', runes: ['Tal', 'Eth'], bases: ['armor'],
        mods: [R('moveSpeed', 20, 30), R('castSpeed', 10, 20), R('enhancedDefense', 40, 60), R('poisonRes', 15, 25)],
        desc: '真正的护甲，是让人看不见你。',
    },
    {
        key: 'spirit', name: '灵息', runes: ['Tal', 'Thul', 'Ort', 'Amn'], bases: ['sword', 'shield'],
        mods: [V('allSkills', 2), R('castSpeed', 20, 30), R('mana', 40, 60), R('allRes', 15, 25)],
        desc: '意志穿过金属，成为风暴。',
    },
    {
        key: 'insight', name: '远见', runes: ['Ral', 'Tir', 'Tal', 'Sol'], bases: ['staff', 'polearm'],
        mods: [V('allSkills', 1), R('manaRegen', 4, 6), R('magicFind', 15, 25), R('mana', 25, 40)],
        desc: '看得越远，越不需要回头。',
    },
    {
        key: 'rhyme', name: '和鸣', runes: ['Shael', 'Eth'], bases: ['shield'],
        mods: [R('blockChance', 15, 25), R('allRes', 20, 30), R('magicFind', 20, 30), R('enhancedDefense', 30, 50)],
        desc: '攻与守，在同一拍上。',
    },
    {
        key: 'strength', name: '巨力', runes: ['Amn', 'Tir'], bases: ['sword', 'axe', 'mace'],
        mods: [R('enhancedDamage', 40, 60), R('critChance', 6, 10), R('life', 15, 30)],
        desc: '不是挥动武器，是让武器替你说话。',
    },
    {
        key: 'lore', name: '秘闻', runes: ['Ort', 'Sol'], bases: ['helm'],
        mods: [V('allSkills', 1), R('lightRes', 25, 35), R('mana', 15, 25), R('manaRegen', 2, 4)],
        desc: '戴上它，低语会变得清晰。',
    },
    {
        key: 'smoke', name: '烟幕', runes: ['Nef', 'Lum'], bases: ['armor'],
        mods: [R('allRes', 25, 35), R('enhancedDefense', 80, 120), R('moveSpeed', 8, 12)],
        desc: '火会熄灭，烟不会。',
    },
    {
        key: 'black', name: '墨蚀', runes: ['Thul', 'Io', 'Nef'], bases: ['mace'],
        mods: [R('enhancedDamage', 50, 70), R('critChance', 8, 12), R('reduceDamage', 4, 7)],
        desc: '它敲碎的不只是骨头。',
    },

    // —— P2 高端符文之语 · 4 孔毕业件，需高层高阶符文 ——
    {
        key: 'infinity', name: '无垠', runes: ['Gul', 'Ohm', 'Lo', 'Jah'], bases: ['staff', 'polearm'],
        mods: [V('allSkills', 2), R('elemPen', 12, 18), R('castSpeed', 22, 30), R('lightDamage', 35, 50), R('manaRegen', 4, 6)],
        desc: '符文沿杖身排开，像一条没有尽头的光路。',
    },
    {
        key: 'doom', name: '裂界', runes: ['Pul', 'Mal', 'Ohm', 'Zod'], bases: ['sword', 'polearm'],
        mods: [R('enhancedDamage', 160, 220), R('critDamage', 80, 120), R('lifesteal', 5, 8), R('bossDamage', 10, 16), R('attackSpeed', 10, 16)],
        desc: '挥出的那一斧，把空间也劈出了一道缝。',
    },
    {
        key: 'stonewall', name: '磐岩', runes: ['Um', 'Ber', 'Jah', 'Io'], bases: ['armor', 'shield'],
        mods: [R('enhancedDefense', 180, 260), R('allRes', 25, 35), R('reduceDamage', 10, 15), R('lifePercent', 6, 9)],
        desc: '穿戴者身后像立起一整面不会倒塌的岩壁。',
    },
];

export const RUNEWORD_BY_KEY = Object.fromEntries(RUNEWORDS.map((r) => [r.key, r]));

/* ------------------------------------------------------------------ */
/* 药水 / 商店                                                         */
/* ------------------------------------------------------------------ */

export const POTIONS = [
    { key: 'hp1', kind: 'hp', name: '微效治疗药水', amount: 45, price: 40, color: '#c94040' },
    { key: 'hp2', kind: 'hp', name: '治疗药水', amount: 110, price: 100, color: '#e04b4b' },
    { key: 'hp3', kind: 'hp', name: '强效治疗药水', amount: 260, price: 240, color: '#ff5a4b' },
    { key: 'mp1', kind: 'mp', name: '微效法力药水', amount: 35, price: 40, color: '#3f68c9' },
    { key: 'mp2', kind: 'mp', name: '法力药水', amount: 90, price: 100, color: '#4b7be0' },
    { key: 'mp3', kind: 'mp', name: '强效法力药水', amount: 220, price: 240, color: '#5b9bff' },
];

export const RARE_PREFIX_NAMES = ['残暴的', '冷酷的', '灼热的', '亡者的', '风暴的', '猩红的', '幽影的', '锈蚀的', '噬魂的', '破晓的'];
export const RARE_SUFFIX_NAMES = ['·屠戮', '·守护', '·低语', '·猎杀', '·寒冬', '·雷鸣', '·瘟疫', '·灰烬'];
