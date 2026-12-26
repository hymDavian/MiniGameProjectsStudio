/**
 * 可视化玩法配置的运行时读取层。
 * 所有数值都提供安全回退；面板缺失字段或旧配置不会影响游戏启动。
 */
import gameConfig from './game.js';

const SOURCE = gameConfig && typeof gameConfig === 'object' ? gameConfig : {};

function rawValue(category, id) {
    const field = SOURCE[category] ? SOURCE[category][id] : undefined;
    if (field === undefined || field === null) return undefined;
    if (typeof field === 'object' && !Array.isArray(field) && 'value' in field) return field.value;
    return field;
}

function num(category, id, fallback, min = -Infinity, max = Infinity) {
    const value = Number(rawValue(category, id));
    if (!Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
}

function integer(category, id, fallback, min, max) {
    return Math.round(num(category, id, fallback, min, max));
}

function bool(category, id, fallback) {
    const value = rawValue(category, id);
    return typeof value === 'boolean' ? value : fallback;
}

function numberMap(category, id, defaults) {
    const raw = rawValue(category, id);
    const out = Object.assign({}, defaults);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const key of Object.keys(defaults)) {
        const entry = raw[key];
        const value = entry && typeof entry === 'object' && !Array.isArray(entry) && 'value' in entry
            ? entry.value
            : entry;
        const parsed = Number(value);
        if (Number.isFinite(parsed)) out[key] = parsed;
    }
    return out;
}

function numericOverrides(category, id) {
    const raw = rawValue(category, id);
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const key of Object.keys(raw)) {
        const entry = raw[key];
        const value = entry && typeof entry === 'object' && !Array.isArray(entry) && 'value' in entry
            ? entry.value
            : entry;
        const parsed = Number(value);
        if (Number.isFinite(parsed)) out[key] = parsed;
    }
    return out;
}

function subAttrMap(defaults) {
    const out = {};
    const read = (raw, fallback, min, max) => {
        const entry = raw && typeof raw === 'object' && !Array.isArray(raw) && 'value' in raw ? raw.value : raw;
        const value = Number(entry);
        if (!Number.isFinite(value)) return fallback;
        return Math.max(min, Math.min(max, value));
    };
    for (const id of Object.keys(defaults)) {
        const def = defaults[id];
        const nested = rawValue('subAttr', id);
        const perRaw = nested && typeof nested === 'object' && !Array.isArray(nested)
            ? nested.perPoint : rawValue('subAttr', `${id}PerPoint`);
        const maxRaw = nested && typeof nested === 'object' && !Array.isArray(nested)
            ? nested.maxPoints : rawValue('subAttr', `${id}MaxPoints`);
        out[id] = Object.freeze({
            perPoint: read(perRaw, def.perPoint, 0, 1000),
            maxPoints: Math.round(read(maxRaw, def.maxPoints, 0, 99)),
        });
    }
    return Object.freeze(out);
}

const DEFAULT_RARITY = {
    normal: { normal: 1000, superior: 90, magic: 50, rare: 10, set: 3, unique: 2 },
    champion: { normal: 350, superior: 90, magic: 25, rare: 4, set: 1, unique: 1 },
    elite: { normal: 100, superior: 100, magic: 42, rare: 32, set: 11, unique: 4 },
    boss: { normal: 0, superior: 20, magic: 112, rare: 210, set: 63, unique: 56 },
};

const DEFAULT_CATEGORY_WEIGHTS = {
    weapon: 34, armor: 22, helm: 11, shield: 6, gloves: 7, boots: 7, belt: 6,
    amulet: 3.5, ring: 3.5,
};

export const TUNING = Object.freeze({
    rarity: Object.freeze({
        normal: numberMap('rarity', 'normalRarity', DEFAULT_RARITY.normal),
        champion: numberMap('rarity', 'championRarity', DEFAULT_RARITY.champion),
        elite: numberMap('rarity', 'eliteRarity', DEFAULT_RARITY.elite),
        boss: numberMap('rarity', 'bossRarity', DEFAULT_RARITY.boss),
    }),
    loot: Object.freeze({
        normalDropChance: num('loot', 'normalDropChance', 0.05, 0, 1),
        championDropChance: num('loot', 'championDropChance', 0.20, 0, 1),
        eliteDropCount: integer('loot', 'eliteDropCount', 1, 0, 10),
        bossDropCount: integer('loot', 'bossDropCount', 2, 0, 10),
        bossFirstRare: bool('loot', 'bossFirstRare', true),
        // 精英/Boss 常规装备固定为稀有保底；首杀专属奖励不受这两个开关影响。
        eliteRareGuarantee: bool('loot', 'eliteRareGuarantee', true),
        bossRareGuarantee: bool('loot', 'bossRareGuarantee', true),
        goldRandomMin: num('loot', 'goldRandomMin', 0.8, 0, 10),
        goldRandomMax: num('loot', 'goldRandomMax', 1.4, 0, 10),
        goldDepthBonus: num('loot', 'goldDepthBonus', 0.28, 0, 10),
        runeNormalChance: num('loot', 'runeNormalChance', 0.018, 0, 1),
        runeChampionChance: num('loot', 'runeChampionChance', 0.06, 0, 1),
        runeEliteChance: num('loot', 'runeEliteChance', 0.20, 0, 1),
        runeBossChance: num('loot', 'runeBossChance', 0.90, 0, 1),
        gemNormalChance: num('loot', 'gemNormalChance', 0.016, 0, 1),
        gemChampionChance: num('loot', 'gemChampionChance', 0.05, 0, 1),
        gemEliteChance: num('loot', 'gemEliteChance', 0.18, 0, 1),
        gemBossChance: num('loot', 'gemBossChance', 0.80, 0, 1),
        potionNormalChance: num('loot', 'potionNormalChance', 0.12, 0, 1),
        potionChampionChance: num('loot', 'potionChampionChance', 0.12, 0, 1),
        potionEliteChance: num('loot', 'potionEliteChance', 0.45, 0, 1),
        potionBossChance: num('loot', 'potionBossChance', 1, 0, 1),
        potionHpChance: num('loot', 'potionHpChance', 0.55, 0, 1),
        ilvlDepthFactor: num('loot', 'ilvlDepthFactor', 4, 0, 50),
        ilvlJitter: integer('loot', 'ilvlJitter', 2, 0, 20),
        bossIlvlBonus: integer('loot', 'bossIlvlBonus', 4, 0, 50),
        mfMagicMult: num('loot', 'mfMagicMult', 1, 0, 20),
        mfRareMult: num('loot', 'mfRareMult', 1.5, 0, 20),
        mfSetMult: num('loot', 'mfSetMult', 2, 0, 20),
        mfUniqueMult: num('loot', 'mfUniqueMult', 2.5, 0, 20),
    }),
    item: Object.freeze({
        etherealChance: num('item', 'etherealChance', 0.055, 0, 1),
        etherealPower: num('item', 'etherealPower', 0.35, 0, 3),
        superiorAffixMin: integer('item', 'superiorAffixMin', 8, 0, 500),
        superiorAffixMax: integer('item', 'superiorAffixMax', 16, 0, 500),
        whiteSocketChance: num('item', 'whiteSocketChance', 0.28, 0, 1),
        // 蓝色及以上装备自然掉落最多 1 孔；更多孔只能来自“工匠”词条。
        magicSocketChance: num('item', 'magicSocketChance', 0.22, 0, 1),
        rareSocketChance: num('item', 'rareSocketChance', 0.10, 0, 1),
        artisanAffixChance: num('item', 'artisanAffixChance', 0.10, 0, 1),
        durabilityWearChance: num('item', 'durabilityWearChance', 0.07, 0, 1),
        durabilityRepairGoldPerPoint: num('item', 'durabilityRepairGoldPerPoint', 2.4, 0, 1000),
        magicOneAffixChance: num('item', 'magicOneAffixChance', 0.22, 0, 1),
        rareAffixMin: integer('item', 'rareAffixMin', 3, 1, 8),
        rareAffixMax: integer('item', 'rareAffixMax', 6, 1, 8),
        maxPrefixCount: integer('item', 'maxPrefixCount', 4, 1, 6),
        maxSuffixCount: integer('item', 'maxSuffixCount', 4, 1, 6),
        // 传奇副词缀：独立槽位，不占前后缀额度；仅物等达到门槛的稀有装概率获得。
        legendAffixMinIlvl: integer('item', 'legendAffixMinIlvl', 40, 1, 99),
        legendAffixChance: num('item', 'legendAffixChance', 0.3, 0, 1),
        affixTierDowngradeChance: num('item', 'affixTierDowngradeChance', 0.25, 0, 1),
        helmetRevealChance: num('item', 'helmetRevealChance', 0.20, 0, 1),
        helmetRevealMin: integer('item', 'helmetRevealMin', 1, 1, 2),
        helmetRevealMax: integer('item', 'helmetRevealMax', 2, 1, 2),
        baseReqMargin: integer('item', 'baseReqMargin', 4, 0, 50),
        baseTierWeight: num('item', 'baseTierWeight', 2.2, 0, 20),
        uniqueIlvlWindow: integer('item', 'uniqueIlvlWindow', 8, 0, 99),
        uniqueWeightFalloff: num('item', 'uniqueWeightFalloff', 0.4, 0, 10),
        setIlvlWindow: integer('item', 'setIlvlWindow', 8, 0, 99),
        setWeightFalloff: num('item', 'setWeightFalloff', 0.35, 0, 10),
        categoryWeights: numberMap('item', 'categoryWeights', DEFAULT_CATEGORY_WEIGHTS),
        valueUniqueMult: num('item', 'valueUniqueMult', 26, 0, 200),
        valueSetMult: num('item', 'valueSetMult', 18, 0, 200),
        valueRareMult: num('item', 'valueRareMult', 8, 0, 200),
        valueMagicMult: num('item', 'valueMagicMult', 3.2, 0, 200),
        valueSuperiorMult: num('item', 'valueSuperiorMult', 1.4, 0, 200),
        valueIlvlFactor: num('item', 'valueIlvlFactor', 2, 0, 100),
        valueAffixBase: num('item', 'valueAffixBase', 8, 0, 500),
        valueAffixTier: num('item', 'valueAffixTier', 14, 0, 500),
        valueMod: num('item', 'valueMod', 20, 0, 500),
        valueRuneword: num('item', 'valueRuneword', 800, 0, 10000),
        valueEtherealMult: num('item', 'valueEtherealMult', 1.4, 0, 10),
        sellEquipMult: num('item', 'sellEquipMult', 0.35, 0, 10),
        sellMaterialMult: num('item', 'sellMaterialMult', 0.5, 0, 10),
        sellEquipMin: num('item', 'sellEquipMin', 12, 0, 10000),
        sellMaterialMin: num('item', 'sellMaterialMin', 20, 0, 10000),
        runeValueBase: num('item', 'runeValueBase', 30, 0, 10000),
        runeValueExponent: num('item', 'runeValueExponent', 1.7, 0, 10),
        gemValueBase: num('item', 'gemValueBase', 60, 0, 10000),
        runeMaxIndexBase: integer('item', 'runeMaxIndexBase', 9, 0, 32),
        runeDepthStep: num('item', 'runeDepthStep', 2.4, 0, 20),
        gemTierDepthDivisor: num('item', 'gemTierDepthDivisor', 2, 0.1, 20),
        gemTierBonusChance: num('item', 'gemTierBonusChance', 0.4, 0, 1),
        rareForLevelChance: num('item', 'rareForLevelChance', 0.72, 0, 1),
        rareLevelJitterMin: integer('item', 'rareLevelJitterMin', -3, -20, 20),
        rareLevelJitterMax: integer('item', 'rareLevelJitterMax', 5, -20, 20),
    }),
    monster: Object.freeze({
        packSizeMin: integer('monster', 'packSizeMin', 3, 0, 30),
        packSizeMax: integer('monster', 'packSizeMax', 6, 0, 30),
        eliteChanceBase: num('monster', 'eliteChanceBase', 0.16, 0, 1),
        eliteChancePerDepth: num('monster', 'eliteChancePerDepth', 0.008, 0, 1),
        eliteChanceMax: num('monster', 'eliteChanceMax', 0.60, 0, 1),
        championChance: num('monster', 'championChance', 0.20, 0, 1),
        monsterLevelPerDepth: num('monster', 'monsterLevelPerDepth', 4, 0, 20),
        monsterLevelJitter: integer('monster', 'monsterLevelJitter', 2, 0, 20),
        monsterLevelMax: integer('monster', 'monsterLevelMax', 99, 1, 200),
        hpLevelScale: num('monster', 'hpLevelScale', 0.14, 0, 5),
        damageLevelScale: num('monster', 'damageLevelScale', 0.075, 0, 5),
        defenseLevelScale: num('monster', 'defenseLevelScale', 0.06, 0, 5),
        championHpMult: num('monster', 'championHpMult', 2.0, 0.1, 50),
        championDamageMult: num('monster', 'championDamageMult', 1.1, 0.1, 50),
        championAttackCdMult: num('monster', 'championAttackCdMult', 1.05, 0.1, 5),
        eliteHpMult: num('monster', 'eliteHpMult', 3.0, 0.1, 50),
        eliteDamageMult: num('monster', 'eliteDamageMult', 1.3, 0.1, 50),
        eliteAttackSpeedMult: num('monster', 'eliteAttackSpeedMult', 0.95, 0.1, 10),
        eliteDoubleModChance: num('monster', 'eliteDoubleModChance', 0.36, 0, 1),
        expDepthScale: num('monster', 'expDepthScale', 0.35, 0, 10),
        eliteExpMult: num('monster', 'eliteExpMult', 3.2, 0.1, 100),
        championExpMult: num('monster', 'championExpMult', 1.9, 0.1, 100),
        eliteGoldMult: num('monster', 'eliteGoldMult', 4, 0.1, 100),
        championGoldMult: num('monster', 'championGoldMult', 2.2, 0.1, 100),
        bossHpBase: num('monster', 'bossHpBase', 0.95, 0, 20),
        bossHpDepthScale: num('monster', 'bossHpDepthScale', 0.22, 0, 10),
        bossDamageDepthScale: num('monster', 'bossDamageDepthScale', 0.09, 0, 10),
        bossDefenseDepthScale: num('monster', 'bossDefenseDepthScale', 0.08, 0, 10),
        bossExpDepthScale: num('monster', 'bossExpDepthScale', 0.35, 0, 10),
        bossGoldDepthScale: num('monster', 'bossGoldDepthScale', 0.40, 0, 10),
        bossLevelPerDepth: num('monster', 'bossLevelPerDepth', 5, 0, 50),
        bossLevelBase: num('monster', 'bossLevelBase', 5, 0, 200),
        bossMinionCount: integer('monster', 'bossMinionCount', 4, 0, 20),
        maxDepth: integer('monster', 'maxDepth', 99, 1, 999),
        hpGlobalMult: num('monster', 'hpGlobalMult', 1.8, 0, 100),
        damageGlobalMult: num('monster', 'damageGlobalMult', 0.8, 0, 100),
        expGlobalMult: num('monster', 'expGlobalMult', 1.5, 0, 100),
        goldGlobalMult: num('monster', 'goldGlobalMult', 1, 0, 100),
        roomRespawnEnabled: bool('monster', 'roomRespawnEnabled', true),
        roomRespawnDelayMs: num('monster', 'roomRespawnDelayMs', 20000, 1000, 300000),
    }),
    // 元素真实状态：冰冷减速 / 火焰 DoT / 闪电随机 + 禁滞；控制时长折算与抗性减免。
    // 数值为首轮建议，真机复测后定基线（见设定文档 8 节待复测项）。
    status: Object.freeze({
        cold: Object.freeze({
            slowAmount: num('status', 'coldSlowAmount', 0.30, 0.05, 0.8),
            slowDuration: num('status', 'coldSlowDuration', 2000, 300, 6000),
        }),
        fire: Object.freeze({
            dotRatio: num('status', 'fireDotRatio', 0.08, 0.01, 0.5),
            dotDuration: num('status', 'fireDotDuration', 3000, 500, 8000),
            // DoT 每跳结算间隔（ms）；伤害总量按 dps × 间隔折算，不随间隔变化。
            dotTickMs: num('status', 'fireDotTickMs', 1000, 300, 3000),
            // 伤害字聚合展示周期（ms）：多个 DoT 跳在此周期内合并飘一次；0 表示每跳都飘。
            dotFloatIntervalMs: num('status', 'fireDotFloatIntervalMs', 1000, 0, 4000),
            // B1a 燃烧叠层引爆：命中叠层上限、到期引爆所需层数、引爆半径/倍率、Boss 层数折算。
            maxStacks: integer('status', 'fireMaxStacks', 3, 1, 8),
            detonateStacks: integer('status', 'fireDetonateStacks', 2, 1, 8),
            // Boss 引爆阈值随 bossStackFactor 同步下调，否则叠层上限被折算后永远叠不满阈值。
            bossDetonateStacks: integer('status', 'fireBossDetonateStacks', 2, 1, 8),
            detonateRadius: num('status', 'fireDetonateRadius', 90, 40, 200),
            detonateRatio: num('status', 'fireDetonateRatio', 0.6, 0.1, 2),
            bossStackFactor: num('status', 'fireBossStackFactor', 0.5, 0.1, 1),
            // 引爆冷却（ms）：同一目标两次引爆之间的最小间隔；冷却内叠满只封层不炸，避免高频火攻变成每击小爆。
            detonateCooldownMs: num('status', 'fireDetonateCooldownMs', 1500, 0, 5000),
        }),
        // B1a 圣骑审判标记：命中叠层易伤，叠满触发一次圣光爆发。
        holyMark: Object.freeze({
            maxStacks: integer('status', 'holyMarkMaxStacks', 3, 1, 8),
            duration: num('status', 'holyMarkDuration', 4000, 1000, 8000),
            burstStacks: integer('status', 'holyMarkBurstStacks', 3, 1, 8),
            // Boss 叠层按 bossStackFactor 折算上限，爆发阈值需同步下调，否则永远叠不满、不会触发圣光爆发。
            bossBurstStacks: integer('status', 'holyMarkBossBurstStacks', 2, 1, 8),
            vulnPerStack: num('status', 'holyMarkVulnPerStack', 6, 0, 20),
            maxVuln: num('status', 'holyMarkMaxVuln', 18, 0, 60),
            burstRatio: num('status', 'holyMarkBurstRatio', 1.2, 0.2, 4),
            bossStackFactor: num('status', 'holyMarkBossStackFactor', 0.5, 0.1, 1),
        }),
        // B2 圣骑圣光裁断：命中后留下的圣光残焰 DoT（基础 dps + 每级 dps、持续时长）。
        holyJudge: Object.freeze({
            dpsBase: num('status', 'holyJudgeDpsBase', 5, 1, 30),
            dpsPerRank: num('status', 'holyJudgeDpsPerRank', 2, 0, 10),
            durationMs: num('status', 'holyJudgeDurationMs', 2500, 800, 6000),
        }),
        light: Object.freeze({
            jitter: num('status', 'lightJitter', 0.20, 0, 0.5),
            disableDuration: num('status', 'lightDisableDuration', 1400, 200, 4000),
            // 同一目标两次缴械的最短间隔（ms）：期间闪电伤害不再刷新/叠加禁普攻。
            disableLock: num('status', 'lightDisableLock', 1500, 0, 5000),
        }),
        // 控制时长折算：Boss 减半，精英 / 冠军按 0.75，普通怪 1。
        bossControlFactor: num('status', 'bossControlFactor', 0.5, 0.1, 1),
        eliteControlFactor: num('status', 'eliteControlFactor', 0.75, 0.1, 1),
        championControlFactor: num('status', 'championControlFactor', 0.75, 0.1, 1),
        // 抗性减免权重：状态强度 / 时长 = 基准 × (1 - 抗性/100 × 权重)。
        resistMitigationWeight: num('status', 'resistMitigationWeight', 0.6, 0, 1),
    }),
    // 四职业被动派生档位；首轮建议值，真机复测后定基线。
    passive: Object.freeze({
        // 法师：按最大蓝量百分比每秒回蓝（%/s），全元素穿透（%）。
        sorceressManaRegenPercent: num('passive', 'sorceressManaRegenPercent', 1.0, 0, 20),
        sorceressElemPen: num('passive', 'sorceressElemPen', 10, 0, 50),
        sorceressBasicCooldownMult: num('passive', 'sorceressBasicCooldownMult', 2, 1, 4),
        // 狂战：低血（hpRatio 0–50%）区间线性叠加的物理穿透 / 增伤 / 吸血上限。
        berserkerLowHpPen: num('passive', 'berserkerLowHpPen', 20, 0, 60),
        berserkerLowHpDamage: num('passive', 'berserkerLowHpDamage', 25, 0, 100),
        berserkerLowHpLifesteal: num('passive', 'berserkerLowHpLifesteal', 10, 0, 25),
        berserkerDeathSaveMs: num('passive', 'berserkerDeathSaveMs', 5000, 1000, 15000),
        berserkerReviveRatio: num('passive', 'berserkerReviveRatio', 0.30, 0.1, 0.9),
        berserkerKillHpPerKill: num('passive', 'berserkerKillHpPerKill', 0.1, 0, 2),
        // 德鲁伊：狼命中按伤害百分比回血给主人；守望自动熔岩冷却倍率 / 等级扣减。
        druidWolfHealRatio: num('passive', 'druidWolfHealRatio', 0.10, 0, 0.5),
        // B1b 狂战血怒层：叠层上限、脱战重置时长、每层增伤、击杀每层回血比例（最大生命%）、暴击是否叠层。
        berserkerRageMaxStacks: integer('passive', 'berserkerRageMaxStacks', 5, 1, 12),
        berserkerRageDurationMs: num('passive', 'berserkerRageDurationMs', 6000, 1000, 15000),
        berserkerRageDamagePerStack: num('passive', 'berserkerRageDamagePerStack', 3, 0, 15),
        berserkerRageKillHealRatio: num('passive', 'berserkerRageKillHealRatio', 1, 0, 8),
        berserkerRageCritStack: bool('passive', 'berserkerRageCritStack', true),
        // B1b 狼群协同：狼生命继承比例、每存活狼每秒回复（最大生命%）、残血回撤阈值、攻速协同（预留未挂派生）。
        druidWolfInheritLifeRatio: num('passive', 'druidWolfInheritLifeRatio', 0.25, 0, 1),
        druidWolfSynergyRegen: num('passive', 'druidWolfSynergyRegen', 0.08, 0, 0.5),
        druidWolfFleeRatio: num('passive', 'druidWolfFleeRatio', 0.35, 0, 0.9),
        druidWolfSynergyAttackSpeed: num('passive', 'druidWolfSynergyAttackSpeed', 2, 0, 10),
        // B2 德鲁伊群居凶牙：狼额外继承的生命/伤害比例（相对基准，不增加数量）。
        druidWolfPackLifeRatio: num('passive', 'druidWolfPackLifeRatio', 0.25, 0, 1),
        druidWolfPackDamageRatio: num('passive', 'druidWolfPackDamageRatio', 0.20, 0, 1),
        druidWardenCdMult: num('passive', 'druidWardenCdMult', 2, 1, 5),
        druidWardenLevelOffset: num('passive', 'druidWardenLevelOffset', 1, 0, 3),
        // 巨熊死亡后重新召唤的冷却（毫秒）。
        druidBearDeathCd: num('passive', 'druidBearDeathCd', 30000, 0, 120000),
        // 巨熊：低于该生命比例才会离队回撤；回到玩家身边半径内时残血也照常进攻。
        druidBearFleeRatio: num('passive', 'druidBearFleeRatio', 0.35, 0, 0.9),
        druidBearGuardRadius: num('passive', 'druidBearGuardRadius', 130, 60, 260),
        // 巨熊脱战回血：停止受击多少毫秒后开始，每秒回复最大生命比例。
        druidBearRegenDelayMs: num('passive', 'druidBearRegenDelayMs', 2000, 0, 10000),
        druidBearRegenRatio: num('passive', 'druidBearRegenRatio', 0.02, 0, 0.2),
        // 召唤物（狼/熊）：移速倍率、近战距离额外缓冲、攻击前摇（起手到落地锁定必中）。
        druidAllySpeedMult: num('passive', 'druidAllySpeedMult', 1.2, 1, 2),
        druidAllyAttackRangeBonus: num('passive', 'druidAllyAttackRangeBonus', 16, 0, 40),
        druidAllyWindupMs: num('passive', 'druidAllyWindupMs', 100, 0, 300),
        // 召唤狼承受怪物伤害的倍率：1 为全额，<1 更肉，>1 更脆。
        druidWolfDamageTakenMult: num('passive', 'druidWolfDamageTakenMult', 0.85, 0.2, 2),
        // 法师·地狱火引导：tick 间隔、每秒耗蓝（最大蓝量比例）、引导减速、锥形/射程、单次持续上限。
        infernoTickMs: num('passive', 'infernoTickMs', 250, 100, 600),
        infernoManaPerSecRatio: num('passive', 'infernoManaPerSecRatio', 0.09, 0, 0.2),
        infernoSlowAmount: num('passive', 'infernoSlowAmount', 0.65, 0, 0.85),
        infernoRangeBase: num('passive', 'infernoRangeBase', 260, 120, 360),
        infernoRangePerRank: num('passive', 'infernoRangePerRank', 8, 0, 24),
        infernoConeHalfDeg: num('passive', 'infernoConeHalfDeg', 40, 20, 48),
        infernoMaxChannelMs: num('passive', 'infernoMaxChannelMs', 6000, 1000, 15000),
        infernoPostChannelCdMs: num('passive', 'infernoPostChannelCdMs', 300, 0, 2000),
        // 法师·球状闪现：路径闪电 tick 间隔（伤害频率，越小越密）、每秒耗蓝（最大蓝量比例）、单次持续上限、结束后短冷却。
        // 速度恒定不随输入大小变化；移动输入只改变目标朝向，按固定角速度平滑偏转；trail 留点用于连线。
        orbFlashTickMs: num('passive', 'orbFlashTickMs', 120, 60, 600),
        orbFlashManaPerSecRatio: num('passive', 'orbFlashManaPerSecRatio', 0.12, 0, 0.2),
        orbFlashMaxChannelMs: num('passive', 'orbFlashMaxChannelMs', 3000, 1000, 5000),
        orbFlashPostChannelCdMs: num('passive', 'orbFlashPostChannelCdMs', 800, 0, 3000),
        // 飞行速度 = 玩家基础移动速度的固定倍数（像素/秒），不随技能等级或装备移速加成变化。
        orbFlashSpeedMultiplier: num('passive', 'orbFlashSpeedMultiplier', 5, 1, 10),
        orbFlashDamagePerStack: num('passive', 'orbFlashDamagePerStack', 3, 0, 10),
        // 固定转向角速度（弧度/秒）：输入只给目标朝向，实际朝向按此速率平滑转向，不会瞬间掉头。
        orbFlashTurnRate: num('passive', 'orbFlashTurnRate', 7.0, 2, 16),
        // 轨迹保留点数；叠层成长间隔（伤害 tick 可以更密，叠层仍按此节奏涨）。
        orbFlashTrailMax: num('passive', 'orbFlashTrailMax', 14, 4, 40),
        orbFlashStackEveryMs: num('passive', 'orbFlashStackEveryMs', 500, 150, 1500),
        // 圣骑士·祝福之剑（开关）：每次普攻命中扣蓝（最大蓝量比例）；双次结算单次武器伤害倍率。
        blessedBladeManaPerHitRatio: num('passive', 'blessedBladeManaPerHitRatio', 0.05, 0, 0.2),
        blessedBladeStrikeDamageMult: num('passive', 'blessedBladeStrikeDamageMult', 0.75, 0.2, 1),
        // 狂战·双刃剑（开关）：附加按最大生命比例的额外物理伤害；每次攻击自损生命比例（不致死）。
        doubleEdgeLifeRatio: num('passive', 'doubleEdgeLifeRatio', 0.025, 0.005, 0.06),
        doubleEdgeSelfLossRatio: num('passive', 'doubleEdgeSelfLossRatio', 0.04, 0.02, 0.08),
        // 狂战·狂战斧（被动）：分裂半径与每级成长、分裂倍率。
        axeSplitRadius: num('passive', 'axeSplitRadius', 90, 40, 160),
        axeSplitRadiusPerRank: num('passive', 'axeSplitRadiusPerRank', 5, 0, 12),
        axeSplitArcDeg: num('passive', 'axeSplitArcDeg', 110, 60, 160),
        axeSplitDamageMult: num('passive', 'axeSplitDamageMult', 0.55, 0.3, 0.8),
        // 狂战·伤害转化（开关）：最终伤害倍率；防御归零。
        damageConvertMult: num('passive', 'damageConvertMult', 1.9, 1.5, 2.2),
        damageConvertManaPerHitRatio: num('passive', 'damageConvertManaPerHitRatio', 0.04, 0.01, 0.15),
        // 狂战·武器掌握（被动）：武器攻击收益百分比（基础 / 每级成长 / 封顶）。
        weaponMasteryAttackBase: num('passive', 'weaponMasteryAttackBase', 15, 0, 50),
        weaponMasteryAttackPerRank: num('passive', 'weaponMasteryAttackPerRank', 1.5, 0, 6),
        weaponMasteryAttackCap: num('passive', 'weaponMasteryAttackCap', 30, 0, 60),
        // 武器掌握暴击后二次判定概率（百分比）：通过则全额税前吸血且暴伤再翻倍。
        weaponMasterySecondChance: num('passive', 'weaponMasterySecondChance', 10, 0, 100),
    }),
    progression: Object.freeze({
        maxLevel: integer('progression', 'maxLevel', 50, 1, 200),
        expBase: num('progression', 'expBase', 30, 1, 100000),
        expLinear: num('progression', 'expLinear', 24, 0, 100000),
        expQuadratic: num('progression', 'expQuadratic', 3.6, 0, 10000),
        skillPointsPerLevel: integer('progression', 'skillPointsPerLevel', 1, 0, 20),
        startingGold: num('progression', 'startingGold', 120, 0, 1000000),
        startingHpPotions: integer('progression', 'startingHpPotions', 2, 0, 99),
        startingMpPotions: integer('progression', 'startingMpPotions', 2, 0, 99),
        stashBase: integer('progression', 'stashBase', 60, 0, 600),
        stashBonus: integer('progression', 'stashBonus', 30, 0, 600),
        subAttrStartLevel: integer('progression', 'subAttrStartLevel', 40, 1, 99),
        subAttrPointsPerLevel: integer('progression', 'subAttrPointsPerLevel', 1, 0, 5),
        sharedStashBase: integer('progression', 'sharedStashBase', 60, 0, 600),
    }),
    subAttr: subAttrMap({
        vitality: { perPoint: 2, maxPoints: 10 },
        spirit: { perPoint: 3, maxPoints: 10 },
        iron_skin: { perPoint: 2.5, maxPoints: 10 },
        resilience: { perPoint: 1, maxPoints: 10 },
        breath: { perPoint: 2, maxPoints: 5 },
        brutality: { perPoint: 4, maxPoints: 10 },
        slayer: { perPoint: 2, maxPoints: 10 },
        bloodthirst: { perPoint: 0.5, maxPoints: 6 },
        agility: { perPoint: 0.6, maxPoints: 10 },
        fortune: { perPoint: 3, maxPoints: 10 },
    }),
    economy: Object.freeze({
        maxPotions: integer('economy', 'maxPotions', 12, 1, 99),
        autoHpThreshold: num('economy', 'autoHpThreshold', 0.30, 0, 1),
        autoMpThreshold: num('economy', 'autoMpThreshold', 0.30, 0, 1),
        hpPotionRatio: num('economy', 'hpPotionRatio', 0.35, 0, 1),
        mpPotionRatio: num('economy', 'mpPotionRatio', 0.40, 0, 1),
        potionCooldownMs: num('economy', 'potionCooldownMs', 900, 0, 60000),
        buyPotionCost: num('economy', 'buyPotionCost', 65, 0, 100000),
        townPortalCost: num('economy', 'townPortalCost', 200, 0, 100000),
        // 战斗内卷轴为 0 张时，确认购买并立即使用的紧急价格（不入库、即用即消）。
        townPortalEmergencyCost: num('economy', 'townPortalEmergencyCost', 500, 0, 100000),
        townPortalMax: integer('economy', 'townPortalMax', 30, 1, 99),
        shopRefreshCost: num('economy', 'shopRefreshCost', 80, 0, 100000),
        shopItemCount: integer('economy', 'shopItemCount', 5, 0, 20),
        shopRareChance: num('economy', 'shopRareChance', 0.22, 0, 1),
        shopPriceMultiplier: num('economy', 'shopPriceMultiplier', 1.25, 0, 20),
        shopMinPrice: num('economy', 'shopMinPrice', 35, 0, 100000),
        shopIlvlOffset: integer('economy', 'shopIlvlOffset', 2, 0, 50),
        shopIlvlStep: integer('economy', 'shopIlvlStep', 1, 0, 20),
        shopIlvlMax: integer('economy', 'shopIlvlMax', 90, 1, 200),
        // 一键熔炼：按装备品级产出「塑造残骸」（普通白板含优良 / 魔法 / 稀有 / 套装 / 暗金）。
        smeltRemainsNormal: integer('economy', 'smeltRemainsNormal', 1, 0, 100000),
        smeltRemainsMagic: integer('economy', 'smeltRemainsMagic', 3, 0, 100000),
        smeltRemainsRare: integer('economy', 'smeltRemainsRare', 10, 0, 100000),
        smeltRemainsSet: integer('economy', 'smeltRemainsSet', 25, 0, 100000),
        smeltRemainsUnique: integer('economy', 'smeltRemainsUnique', 25, 0, 100000),
        // 残骸兑换世界之石碎片的比例：多少残骸换 1 枚碎片。
        remainsPerShard: integer('economy', 'remainsPerShard', 500, 1, 1000000),
        gambleBaseCost: num('economy', 'gambleBaseCost', 260, 0, 100000),
        gambleLevelCost: num('economy', 'gambleLevelCost', 90, 0, 100000),
        gambleUniqueChance: num('economy', 'gambleUniqueChance', 0.02, 0, 1),
        gambleSetChance: num('economy', 'gambleSetChance', 0.04, 0, 1),
        gambleRareChance: num('economy', 'gambleRareChance', 0.40, 0, 1),
        gambleIlvlMin: integer('economy', 'gambleIlvlMin', -2, -50, 50),
        gambleIlvlMax: integer('economy', 'gambleIlvlMax', 6, -50, 50),
        gambleIlvlCap: integer('economy', 'gambleIlvlCap', 90, 1, 200),
        deathGoldLoss: num('economy', 'deathGoldLoss', 0.10, 0, 1),
    }),
    classBase: Object.freeze({
        sorceress: numericOverrides('classBase', 'sorceressBase'),
        paladin: numericOverrides('classBase', 'paladinBase'),
        berserker: numericOverrides('classBase', 'berserkerBase'),
        druid: numericOverrides('classBase', 'druidBase'),
    }),
    // S04 营地数值：布局是 content 常量，移动/交互/相机是安全可回退数值。
    camp: Object.freeze({
        moveSpeed: num('camp', 'moveSpeed', 216, 40, 800),
        playerRadius: num('camp', 'playerRadius', 13, 6, 40),
        interactRadius: num('camp', 'interactRadius', 120, 40, 400),
        cameraFollow: num('camp', 'cameraFollow', 7, 0.5, 30),
        cameraDistance: num('camp', 'cameraDistance', 14, 6, 40),
        cameraHeight: num('camp', 'cameraHeight', 13, 4, 40),
    }),
    // 玩家战场基础移动速度（像素/秒）；装备、技能、祝福提供的 moveSpeed 百分比在其上叠加。
    player: Object.freeze({
        moveSpeed: num('player', 'moveSpeed', 240, 40, 800),
        // 跑动模式：推到摇杆外圈触发，移速在基础移速上提高 75%；体力按最大生命值折算，每秒消耗与脱战回复比例。
        // 体力池放宽：上限由 35% 最大生命提高到 50%，跑动消耗由每秒 8% 降到「1% + 每秒固定 5 点」，脱战回复由 5% 提到 6%，
        // 让「冲刺—脱战回气」的循环更宽松，减少刚起步就被锁死的挫败感。
        sprintSpeedMult: num('player', 'sprintSpeedMult', 1.75, 1, 3),
        sprintStaminaMaxLifeRatio: num('player', 'sprintStaminaMaxLifeRatio', 0.5, 0.05, 1),
        sprintDrainLifeRatioPerSec: num('player', 'sprintDrainLifeRatioPerSec', 0.01, 0.01, 0.5),
        sprintDrainFlatPerSec: num('player', 'sprintDrainFlatPerSec', 5, 0, 100),
        sprintRegenLifeRatioPerSec: num('player', 'sprintRegenLifeRatioPerSec', 0.06, 0, 0.3),
    }),
    // 回响祝福：全部有安全回退，缺失/非法值不阻止游戏启动。
    blessing: Object.freeze({
        initialChoices: integer('blessing', 'initialChoices', 3, 1, 5),
        freeRerolls: integer('blessing', 'freeRerolls', 1, 0, 5),
        adRerolls: integer('blessing', 'adRerolls', 2, 0, 5),
        adRerollsPerRun: integer('blessing', 'adRerollsPerRun', 6, 0, 30),
        extraAdPerRun: integer('blessing', 'extraAdPerRun', 1, 0, 3),
        extraEmberPerRun: integer('blessing', 'extraEmberPerRun', 1, 0, 3),
        extraEmberCost: integer('blessing', 'extraEmberCost', 20, 0, 9999),
        maxBlessings: integer('blessing', 'maxBlessings', 8, 1, 20),
        maxRank: integer('blessing', 'maxRank', 3, 1, 5),
        shrineChance: num('blessing', 'shrineChance', 0.60, 0, 1),
        shrineChanceHighDepth: num('blessing', 'shrineChanceHighDepth', 0.75, 0, 1),
        secondShrineChance: num('blessing', 'secondShrineChance', 0.15, 0, 1),
        shrineFirstFloorGuaranteed: bool('blessing', 'shrineFirstFloorGuaranteed', true),
        carryVitalsBetweenFloors: bool('blessing', 'carryVitalsBetweenFloors', true),
        adDailyLimit: integer('blessing', 'adDailyLimit', 10, 0, 30),
        extraEmberProduct: 'blessing_extra_draw',
    }),
    // B3 机制型暗金：触发冷却、概率、半径与数值上限集中在此，执行器只读不散落渲染逻辑。
    itemEffect: Object.freeze({
        // B3a 法师 · 烬镰杖：普攻命中叠燃烧层（复用 fire DoT）。
        emberReaper: Object.freeze({
            cooldownMs: num('itemEffect', 'emberReaperCooldownMs', 400, 0, 5000),
            fireAmount: num('itemEffect', 'emberReaperFireAmount', 18, 1, 100),
        }),
        // B3a 法师 · 索魂法典：击杀概率触发范围闪电 AoE。
        chainRelic: Object.freeze({
            cooldownMs: num('itemEffect', 'chainRelicCooldownMs', 1500, 0, 6000),
            chance: num('itemEffect', 'chainRelicChance', 25, 0, 100),
            radius: num('itemEffect', 'chainRelicRadius', 90, 40, 200),
            amountBase: num('itemEffect', 'chainRelicAmountBase', 12, 1, 100),
            amountPerLevel: num('itemEffect', 'chainRelicAmountPerLevel', 1.5, 0, 10),
        }),
        // B3a 法师 · 灰幕甲：受伤后短时全抗 + 移速 Buff。
        ashVeil: Object.freeze({
            cooldownMs: num('itemEffect', 'ashVeilCooldownMs', 6000, 0, 15000),
            duration: num('itemEffect', 'ashVeilDurationMs', 3000, 500, 8000),
            allRes: num('itemEffect', 'ashVeilAllRes', 12, 0, 60),
            moveSpeed: num('itemEffect', 'ashVeilMoveSpeed', 8, 0, 40),
        }),
        // B3a 圣骑 · 裁断盔：神圣命中概率叠审判标记。
        judgeCirclet: Object.freeze({
            cooldownMs: num('itemEffect', 'judgeCircletCooldownMs', 500, 0, 5000),
            chance: num('itemEffect', 'judgeCircletChance', 30, 0, 100),
        }),
        // B3a 圣骑 · 反伤护手：受击反弹神圣 AoE。
        retortGrip: Object.freeze({
            cooldownMs: num('itemEffect', 'retortGripCooldownMs', 800, 0, 6000),
            radius: num('itemEffect', 'retortGripRadius', 80, 40, 200),
            amountBase: num('itemEffect', 'retortGripAmountBase', 10, 1, 100),
            amountPerLevel: num('itemEffect', 'retortGripAmountPerLevel', 1.2, 0, 10),
        }),
        // B3a 圣骑 · 圣域戒：施法后短时增伤 Buff。
        sanctuarySignet: Object.freeze({
            cooldownMs: num('itemEffect', 'sanctuarySignetCooldownMs', 3000, 0, 10000),
            duration: num('itemEffect', 'sanctuarySignetDurationMs', 2500, 500, 8000),
            damagePercent: num('itemEffect', 'sanctuarySignetDamagePercent', 12, 0, 60),
        }),
        // B3b 狂战 · 嗜血战戒：击杀叠血怒（复用 addRage，仅狂战）。
        bloodRing: Object.freeze({
            cooldownMs: num('itemEffect', 'bloodRingCooldownMs', 1000, 0, 6000),
            stacks: integer('itemEffect', 'bloodRingStacks', 1, 1, 3),
        }),
        // B3b 狂战 · 碎颅巨斧：暴击附加按本次伤害比例的物理小伤。
        skullSplitter: Object.freeze({
            cooldownMs: num('itemEffect', 'skullSplitterCooldownMs', 600, 0, 5000),
            damageRatio: num('itemEffect', 'skullSplitterDamageRatio', 0.25, 0.05, 1),
        }),
        // B3b 狂战 · 诛将战镰：对 Boss/精英叠破甲层，每层提高受到的伤害。
        giantBane: Object.freeze({
            cooldownMs: num('itemEffect', 'giantBaneCooldownMs', 1000, 0, 6000),
            maxStacks: integer('itemEffect', 'giantBaneMaxStacks', 5, 1, 12),
            perStackDamage: num('itemEffect', 'giantBanePerStackDamage', 4, 0, 20),
            durationMs: num('itemEffect', 'giantBaneDurationMs', 4000, 500, 10000),
        }),
        // B3b 德鲁伊 · 群嚎鹿角杖：存活狼获得临时攻击/生命强化。
        packCall: Object.freeze({
            cooldownMs: num('itemEffect', 'packCallCooldownMs', 2000, 0, 8000),
            boostRatio: num('itemEffect', 'packCallBoostRatio', 0.20, 0, 1),
            durationMs: num('itemEffect', 'packCallDurationMs', 4000, 500, 10000),
            healRatio: num('itemEffect', 'packCallHealRatio', 0.10, 0, 0.5),
        }),
        // B3b 德鲁伊 · 苔甲：受伤时按存活狼数回复主人生命。
        mossCarapace: Object.freeze({
            cooldownMs: num('itemEffect', 'mossCarapaceCooldownMs', 4000, 0, 12000),
            healPerWolfRatio: num('itemEffect', 'mossCarapaceHealPerWolfRatio', 0.04, 0, 0.2),
        }),
        // B3b 德鲁伊 · 春根靴：击杀回复少量生命与法力。
        springRoot: Object.freeze({
            cooldownMs: num('itemEffect', 'springRootCooldownMs', 2000, 0, 8000),
            healAmount: num('itemEffect', 'springRootHealAmount', 20, 1, 200),
            manaAmount: num('itemEffect', 'springRootManaAmount', 8, 1, 100),
        }),
        // B3b 通用 · 拾攫腰带：击杀短时提升寻宝/金币。
        grabLine: Object.freeze({
            cooldownMs: num('itemEffect', 'grabLineCooldownMs', 5000, 0, 15000),
            durationMs: num('itemEffect', 'grabLineDurationMs', 6000, 1000, 12000),
            magicFind: num('itemEffect', 'grabLineMagicFind', 15, 0, 60),
            goldFind: num('itemEffect', 'grabLineGoldFind', 25, 0, 80),
        }),
    }),
    worldstone: Object.freeze({
        dropMinDepth: integer('worldstone', 'dropMinDepth', 20, 1, 200),
        dropBaseChance: num('worldstone', 'dropBaseChance', 0.06, 0, 1),
        dropChancePerDepth: num('worldstone', 'dropChancePerDepth', 0.003, 0, 1),
        dropChanceCap: num('worldstone', 'dropChanceCap', 0.24, 0, 1),
        dropPityKills: integer('worldstone', 'dropPityKills', 12, 1, 99),
        enhanceCost1: integer('worldstone', 'enhanceCost1', 1, 1, 7),
        enhanceCost2: integer('worldstone', 'enhanceCost2', 2, 1, 7),
        enhanceCost3: integer('worldstone', 'enhanceCost3', 4, 1, 7),
        enhanceStageMult: integer('worldstone', 'enhanceStageMult', 2, 1, 8),
        levelReqCost: integer('worldstone', 'levelReqCost', 3, 1, 7),
        cycleCost: integer('worldstone', 'cycleCost', 7, 1, 7),
        cycleMax: integer('worldstone', 'cycleMax', 20, 1, 99),
        cycleMinDepth: integer('worldstone', 'cycleMinDepth', 20, 1, 200),
        cycleSkillBonus: integer('worldstone', 'cycleSkillBonus', 1, 0, 10),
        cycleMonsterHp: num('worldstone', 'cycleMonsterHp', 0.08, 0, 2),
        cycleMonsterDamage: num('worldstone', 'cycleMonsterDamage', 0.05, 0, 2),
        cycleMonsterDefense: num('worldstone', 'cycleMonsterDefense', 0.05, 0, 2),
    }),
});

export function applyClassBase(classId, base) {
    const overrides = TUNING.classBase[classId];
    if (!overrides) return base;
    return Object.assign({}, base, overrides);
}
