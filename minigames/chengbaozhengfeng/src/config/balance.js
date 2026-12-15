/**
 * 数值配置读取层。
 * 所有可调平衡值来自 src/config/game.json，缺失字段时回退到原始默认值。
 * 业务层只调用这里的 getter，避免在战斗代码里散落硬编码常量。
 */
import gameConfig from "./game.js";

function readField(categoryId, fieldId) {
    const category = gameConfig && gameConfig[categoryId];
    if (!category || typeof category !== "object") return undefined;
    const field = category[fieldId];
    if (!field || typeof field !== "object" || !Object.prototype.hasOwnProperty.call(field, "value")) {
        return undefined;
    }
    return field.value;
}

function clampNumber(value, min, max, fallback) {
    const num = Number(value);
    if (!isFinite(num)) return fallback;
    if (typeof min === "number" && num < min) return min;
    if (typeof max === "number" && num > max) return max;
    return num;
}

function readNumber(categoryId, fieldId, fallback, min, max) {
    const raw = readField(categoryId, fieldId);
    if (raw === undefined || raw === null || raw === "") return fallback;
    return clampNumber(raw, min, max, fallback);
}

function readInt(categoryId, fieldId, fallback, min, max) {
    return Math.round(readNumber(categoryId, fieldId, fallback, min, max));
}

function readBool(categoryId, fieldId, fallback) {
    const raw = readField(categoryId, fieldId);
    return typeof raw === "boolean" ? raw : fallback;
}

function readArray(categoryId, fieldId) {
    const raw = readField(categoryId, fieldId);
    return Array.isArray(raw) ? raw : null;
}

function readString(categoryId, fieldId, fallback) {
    const raw = readField(categoryId, fieldId);
    return typeof raw === "string" && raw ? raw : fallback;
}

function itemHas(item, fieldId) {
    return !!(item && item[fieldId] && typeof item[fieldId] === "object" && Object.prototype.hasOwnProperty.call(item[fieldId], "value"));
}

function itemValue(item, fieldId, fallback) {
    if (!itemHas(item, fieldId)) return fallback;
    const value = item[fieldId].value;
    return value === undefined || value === null ? fallback : value;
}

function itemNumber(item, fieldId, fallback, min, max) {
    if (!itemHas(item, fieldId)) return fallback;
    return clampNumber(item[fieldId].value, min, max, fallback);
}

function itemInt(item, fieldId, fallback, min, max) {
    return Math.round(itemNumber(item, fieldId, fallback, min, max));
}

function itemBool(item, fieldId, fallback) {
    const value = itemValue(item, fieldId, fallback);
    return typeof value === "boolean" ? value : fallback;
}

function itemString(item, fieldId, fallback) {
    const value = itemValue(item, fieldId, fallback);
    return typeof value === "string" && value ? value : fallback;
}

function indexById(list) {
    const map = {};
    if (!list) return map;
    for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        const id = itemString(item, "id", "");
        if (id) map[id] = item;
    }
    return map;
}

/** 战斗节奏常量：由配置面板直接覆盖。 */
export const COMBAT = {
    handRefillSeconds: readNumber("economy", "handRefillSeconds", 1.15, 0.05, 30),
    maxUnits: readInt("economy", "maxUnits", 90, 1, 500),
    maxEffects: readInt("economy", "maxEffects", 150, 0, 1000),
    maxProjectiles: readInt("economy", "maxProjectiles", 120, 0, 1000),
    maxGold: readNumber("economy", "maxGold", 999, 0, 999999),
    incomeFloaterInterval: readNumber("economy", "incomeFloaterInterval", 4, 0.2, 60),

    buildingMaxLevel: readInt("economy", "buildingMaxLevel", 3, 1, 20),
    buildingUpgradeHpGrowth: readNumber("economy", "buildingUpgradeHpGrowth", 0.3, 0, 20),
    upgradeCostBase: readNumber("economy", "upgradeCostBase", 0.8, 0, 20),
    upgradeCostStep: readNumber("economy", "upgradeCostStep", 0.5, 0, 20),

    baseAttackRange: readNumber("combat", "baseAttackRange", 152, 0, 2000),
    baseAttackDamage: readNumber("combat", "baseAttackDamage", 13, 0, 5000),
    baseAttackInterval: readNumber("combat", "baseAttackInterval", 1.55, 0.05, 60),

    aggroPadding: readNumber("combat", "aggroPadding", 118, 0, 2000),
    heroAggroPadding: readNumber("combat", "heroAggroPadding", 6, 0, 2000),
    heroStartDelay: readNumber("combat", "heroStartDelay", 1.4, 0, 120),
    heroRespawnDefault: readNumber("combat", "heroRespawnDefault", 18, 0, 300),
    heroXpRadius: readNumber("combat", "heroXpRadius", 320, 0, 5000),
    heroXpLevelGrowth: readNumber("combat", "heroXpLevelGrowth", 1.18, 1, 10),
    heroXpKillBase: readNumber("combat", "heroXpKillBase", 8, 0, 1000),
    heroXpKillRadiusFactor: readNumber("combat", "heroXpKillRadiusFactor", 0.6, 0, 20),
    heroXpBuildingRaze: readNumber("combat", "heroXpBuildingRaze", 12, 0, 1000),
    heroXpBaseDestroy: readNumber("combat", "heroXpBaseDestroy", 30, 0, 1000),
    heroLevelHpRecoverFrac: readNumber("combat", "heroLevelHpRecoverFrac", 0.25, 0, 2),
    heroLevelHpRecoverMin: readNumber("combat", "heroLevelHpRecoverMin", 12, 0, 5000),
    heroSkillLevelGrowth: readNumber("combat", "heroSkillLevelGrowth", 0.3, 0, 10),
    heroBuffAttackFactor: readNumber("combat", "heroBuffAttackFactor", 0.78, 0.1, 2),

    slowMultiplier: readNumber("combat", "slowMultiplier", 0.62, 0.05, 1),
    frostbiteSlowDuration: readNumber("combat", "frostbiteSlowDuration", 2.2, 0, 60),
    projectileSpeed: readNumber("combat", "projectileSpeed", 430, 20, 5000),
    projectileSpeedBase: readNumber("combat", "projectileSpeedBase", 360, 20, 5000),
    projectileLifeTime: readNumber("combat", "projectileLifeTime", 2.4, 0.1, 60),
    auraBasePadding: readNumber("combat", "auraBasePadding", 38, 0, 2000),
    minimumAttackInterval: readNumber("combat", "minimumAttackInterval", 0.25, 0.05, 10),
    enemyThinkInitial: readNumber("combat", "enemyThinkInitial", 2.2, 0.2, 60),

    mechanicFortifiedMul: readNumber("combat", "mechanicFortifiedMul", 1.4, 1, 20),
    mechanicEliteMul: readNumber("combat", "mechanicEliteMul", 1.1, 1, 20),
    mechanicSwarmMul: readNumber("combat", "mechanicSwarmMul", 0.78, 0.05, 1),
    mechanicBountyMul: readNumber("combat", "mechanicBountyMul", 1.2, 1, 20),

    meteorBaseDamage: readNumber("combat", "meteorBaseDamage", 50, 0, 5000),
    meteorDamagePerLevel: readNumber("combat", "meteorDamagePerLevel", 7, 0, 1000),
    meteorIntervalBase: readNumber("combat", "meteorIntervalBase", 16, 0.5, 300),
    meteorIntervalPerLevel: readNumber("combat", "meteorIntervalPerLevel", 0.15, 0, 10),
    meteorIntervalMin: readNumber("combat", "meteorIntervalMin", 9, 0.5, 300),
    meteorWarningSec: readNumber("combat", "meteorWarningSec", 1.8, 0, 6),
    meteorRadius: readNumber("combat", "meteorRadius", 96, 20, 600),
    meteorUnitDamageScale: readNumber("combat", "meteorUnitDamageScale", 0.6, 0, 5),
    terrainWaterSlow: readNumber("combat", "terrainWaterSlow", 0.7, 0.2, 1),
    reinforcementIntervalSec: readNumber("combat", "reinforcementIntervalSec", 45, 10, 300),
    reinforcementFirstSec: readNumber("combat", "reinforcementFirstSec", 70, 10, 300),
    reinforcementWarnSec: readNumber("combat", "reinforcementWarnSec", 3, 0, 10),
    reinforcementCount: readInt("combat", "reinforcementCount", 3, 1, 12),
    supplyCartIntervalSec: readNumber("combat", "supplyCartIntervalSec", 60, 15, 300),
    supplyCartHp: readNumber("combat", "supplyCartHp", 220, 20, 5000),
    supplyCartReward: readNumber("combat", "supplyCartReward", 14, 1, 200),
    supplyCartLifeSec: readNumber("combat", "supplyCartLifeSec", 120, 20, 600),
};

/** 经济与节奏：局内初始资源、手牌和城堡。 */
export const ECONOMY = {
    startGold: readNumber("economy", "startGold", 14, 0, 99999),
    baseIncomePerSec: readNumber("economy", "baseIncomePerSec", 0.8, 0, 1000),
    basePopulation: readInt("economy", "basePopulation", 20, 0, 500),
    handSize: readInt("economy", "handSize", 4, 1, 20),
    playerCastleHpMul: readNumber("economy", "playerCastleHpMul", 1, 0.05, 50),
    enemyCastleHpMul: readNumber("economy", "enemyCastleHpMul", 1, 0.05, 50),
};

const DEFAULT_DIFFICULTIES = [
    {
        id: "recruit",
        name: "新兵",
        label: "轻松",
        desc: "敌军出手较慢，适合熟悉建造与出兵节奏",
        incomeMul: 0.8,
        thinkMin: 2.6,
        thinkMax: 3.8,
        hpMul: 0.9,
        dmgMul: 0.9,
        baseHpMul: 0.85,
        buildMul: 1.15,
        maxBuildings: 7,
    },
    {
        id: "veteran",
        name: "老兵",
        label: "普通",
        desc: "敌军会经营经济、混编兵种，标准对决",
        incomeMul: 1,
        thinkMin: 2,
        thinkMax: 3,
        hpMul: 1,
        dmgMul: 1,
        baseHpMul: 1,
        buildMul: 1,
        maxBuildings: 9,
    },
    {
        id: "warlord",
        name: "酋长",
        label: "困难",
        desc: "敌军收入更高、出兵更凶，城堡也更厚",
        incomeMul: 1.25,
        thinkMin: 1.4,
        thinkMax: 2.3,
        hpMul: 1.1,
        dmgMul: 1.1,
        baseHpMul: 1.2,
        buildMul: 0.9,
        maxBuildings: 12,
    },
];

/** 普通对局难度预设；从配置合并，缺失字段沿用原值。 */
export function createDifficultyPresets() {
    const entries = indexById(readArray("campaign", "difficulties"));
    const result = [];
    for (let i = 0; i < DEFAULT_DIFFICULTIES.length; i += 1) {
        const base = DEFAULT_DIFFICULTIES[i];
        const item = entries[base.id];
        if (!item) {
            result.push(Object.assign({}, base));
            continue;
        }
        const thinkMin = itemNumber(item, "thinkMin", base.thinkMin, 0.2, 60);
        const thinkMax = itemNumber(item, "thinkMax", base.thinkMax, 0.2, 60);
        result.push({
            id: base.id,
            name: itemString(item, "name", base.name),
            label: itemString(item, "label", base.label),
            desc: itemString(item, "desc", base.desc),
            incomeMul: itemNumber(item, "incomeMul", base.incomeMul, 0, 20),
            thinkMin: Math.min(thinkMin, thinkMax),
            thinkMax: Math.max(thinkMin, thinkMax),
            hpMul: itemNumber(item, "hpMul", base.hpMul, 0.05, 50),
            dmgMul: itemNumber(item, "dmgMul", base.dmgMul, 0.05, 50),
            baseHpMul: itemNumber(item, "baseHpMul", base.baseHpMul, 0.05, 50),
            buildMul: itemNumber(item, "buildMul", base.buildMul, 0.05, 20),
            maxBuildings: itemInt(item, "maxBuildings", base.maxBuildings, 1, 100),
        });
    }
    return result;
}

function applyUnits(data, roster) {
    const byId = indexById(roster);
    for (let i = 0; i < data.races.length; i += 1) {
        const race = data.races[i];
        if (!race.units) continue;
        for (const typeId in race.units) {
            if (!Object.prototype.hasOwnProperty.call(race.units, typeId)) continue;
            const def = race.units[typeId];
            const item = byId[race.id + "." + typeId] || byId[typeId];
            if (!item) continue;
            def.name = itemString(item, "name", def.name);
            def.hp = itemNumber(item, "hp", def.hp, 1, 1000000);
            def.dmg = itemNumber(item, "dmg", def.dmg, 0, 1000000);
            def.range = itemNumber(item, "range", def.range, 0, 5000);
            def.atkInterval = itemNumber(item, "atkInterval", def.atkInterval, 0.05, 60);
            def.speed = itemNumber(item, "speed", def.speed, 1, 2000);
            def.radius = itemNumber(item, "radius", def.radius, 1, 200);
            def.air = itemBool(item, "air", !!def.air);
            def.ranged = itemBool(item, "ranged", !!def.ranged);
            def.canAttackAir = itemBool(item, "canAttackAir", def.canAttackAir != null ? !!def.canAttackAir : !!def.ranged);
        }
    }
}

function applyBuildings(data, list) {
    const byId = indexById(list);
    for (let i = 0; i < data.races.length; i += 1) {
        const cards = data.races[i].cards || [];
        for (let c = 0; c < cards.length; c += 1) {
            const card = cards[c];
            const item = byId[card.id];
            if (!item) continue;
            card.name = itemString(item, "name", card.name);
            card.cost = itemNumber(item, "cost", card.cost, 0, 100000);
            card.buildTime = itemNumber(item, "buildTime", card.buildTime, 0.1, 600);
            card.hp = itemNumber(item, "hp", card.hp, 1, 10000000);
            if (card.incomePerSec != null || itemHas(item, "incomePerSec")) {
                card.incomePerSec = itemNumber(item, "incomePerSec", card.incomePerSec || 0, 0, 1000);
            }
            if (itemHas(item, "popCost")) {
                card.popCost = itemInt(item, "popCost", card.popCost || 0, 0, 100);
            }
            if (itemHas(item, "popPerLevel")) {
                card.popPerLevel = itemInt(item, "popPerLevel", card.popPerLevel || 0, 0, 100);
            }
            if (itemHas(item, "unlockCost")) {
                const unlockCost = itemNumber(item, "unlockCost", 0, 0, 1000000);
                if (unlockCost > 0) card.unlockCost = unlockCost;
                else delete card.unlockCost;
            }
            if (card.spawn) {
                card.spawn.interval = itemNumber(item, "spawnInterval", card.spawn.interval, 0.2, 600);
            }
            if (card.attack) {
                card.attack.dmg = itemNumber(item, "attackDmg", card.attack.dmg, 0, 1000000);
                card.attack.range = itemNumber(item, "attackRange", card.attack.range, 0, 5000);
                card.attack.interval = itemNumber(item, "attackInterval", card.attack.interval, 0.05, 60);
                card.attack.canAttackAir = itemBool(item, "canAttackAir", card.attack.canAttackAir !== false);
            }
            if (card.aura) {
                card.aura.radius = itemNumber(item, "auraRadius", card.aura.radius, 1, 5000);
                if (itemHas(item, "auraHealPerSec")) {
                    card.aura.healPerSec = itemNumber(item, "auraHealPerSec", card.aura.healPerSec || 0, 0, 100000);
                }
                if (itemHas(item, "auraMultiplier")) {
                    card.aura.multiplier = itemNumber(item, "auraMultiplier", card.aura.multiplier || 1, 0.01, 10);
                }
            }
        }
    }
}

function applyHeroSkills(skillDefs, items) {
    const byId = indexById(items);
    for (let i = 0; i < skillDefs.length; i += 1) {
        const skill = skillDefs[i];
        const item = byId[skill.id];
        if (!item) continue;
        skill.name = itemString(item, "name", skill.name);
        skill.cooldown = itemNumber(item, "cooldown", skill.cooldown != null ? skill.cooldown : 10, 0, 600);
        if (skill.type === "aoe") {
            skill.damageMul = itemNumber(item, "damageMul", skill.damageMul != null ? skill.damageMul : 1, 0, 100);
            skill.radius = itemNumber(item, "radius", skill.radius != null ? skill.radius : 140, 1, 5000);
            if (itemHas(item, "slowFactor")) skill.slowFactor = itemNumber(item, "slowFactor", skill.slowFactor || 1, 0.05, 1);
            if (itemHas(item, "slowDuration")) skill.slowDuration = itemNumber(item, "slowDuration", skill.slowDuration || 0, 0, 60);
            if (itemHas(item, "selfHealFrac")) skill.selfHealFrac = itemNumber(item, "selfHealFrac", skill.selfHealFrac || 0, 0, 5);
        } else if (skill.type === "heal") {
            skill.healMul = itemNumber(item, "healMul", skill.healMul != null ? skill.healMul : 2, 0, 100);
            skill.radius = itemNumber(item, "radius", skill.radius != null ? skill.radius : 160, 1, 5000);
        } else if (skill.type === "buff") {
            skill.dmgBonus = itemNumber(item, "dmgBonus", skill.dmgBonus != null ? skill.dmgBonus : 0.3, 0, 20);
            skill.speedBonus = itemNumber(item, "speedBonus", skill.speedBonus != null ? skill.speedBonus : 0.2, 0, 20);
            skill.duration = itemNumber(item, "duration", skill.duration != null ? skill.duration : 8, 0.1, 600);
        }
    }
}

function applyHeroes(data, list) {
    const byId = indexById(list);
    for (let i = 0; i < data.heroes.length; i += 1) {
        const hero = data.heroes[i];
        const item = byId[hero.id];
        if (!item) continue;
        hero.name = itemString(item, "name", hero.name);
        hero.respawnTime = itemNumber(item, "respawnTime", hero.respawnTime != null ? hero.respawnTime : 18, 0, 600);
        if (hero.base) {
            hero.base.hp = itemNumber(item, "baseHp", hero.base.hp, 1, 1000000);
            hero.base.dmg = itemNumber(item, "baseDmg", hero.base.dmg, 0, 1000000);
            hero.base.range = itemNumber(item, "range", hero.base.range, 0, 5000);
            hero.base.atkInterval = itemNumber(item, "atkInterval", hero.base.atkInterval, 0.05, 60);
            hero.base.speed = itemNumber(item, "speed", hero.base.speed, 1, 2000);
            hero.base.radius = itemNumber(item, "radius", hero.base.radius, 1, 200);
            hero.base.ranged = itemBool(item, "ranged", !!hero.base.ranged);
            hero.base.canAttackAir = itemBool(item, "canAttackAir", hero.base.canAttackAir != null ? !!hero.base.canAttackAir : !!hero.base.ranged);
        }
        applyHeroSkills(hero.skills || [], readArrayFieldForItem(item, "skills"));
    }
}

function readArrayFieldForItem(item, fieldId) {
    if (!item || !item[fieldId] || typeof item[fieldId] !== "object") return null;
    const value = item[fieldId].value;
    return Array.isArray(value) ? value : null;
}

function applyProgression(data) {
    const rewards = data.meta && data.meta.rewards;
    if (rewards && rewards.normal) {
        rewards.normal.victory = readNumber("progression", "normalVictory", rewards.normal.victory, 0, 1000000);
        rewards.normal.defeat = readNumber("progression", "normalDefeat", rewards.normal.defeat, 0, 1000000);
        rewards.normal.perKill = readNumber("progression", "normalPerKill", rewards.normal.perKill, 0, 10000);
        rewards.normal.perMinute = readNumber("progression", "normalPerMinute", rewards.normal.perMinute, 0, 10000);
        rewards.normal.firstClear = readNumber("progression", "normalFirstClear", rewards.normal.firstClear, 0, 1000000);
    }
    if (rewards && rewards.campaign) {
        rewards.campaign.victory = readNumber("progression", "campaignVictory", rewards.campaign.victory, 0, 1000000);
        rewards.campaign.defeat = readNumber("progression", "campaignDefeat", rewards.campaign.defeat, 0, 1000000);
        rewards.campaign.perKill = readNumber("progression", "campaignPerKill", rewards.campaign.perKill, 0, 10000);
        rewards.campaign.perMinute = readNumber("progression", "campaignPerMinute", rewards.campaign.perMinute, 0, 10000);
        rewards.campaign.firstClear = readNumber("progression", "campaignFirstClear", rewards.campaign.firstClear, 0, 1000000);
    }
    if (data.meta && data.meta.skillUpgrade) {
        data.meta.skillUpgrade.maxLevel = readInt("progression", "skillMaxLevel", data.meta.skillUpgrade.maxLevel, 1, 20);
        data.meta.skillUpgrade.costBase = readInt("progression", "skillCostBase", data.meta.skillUpgrade.costBase, 0, 1000000);
        data.meta.skillUpgrade.costStep = readInt("progression", "skillCostStep", data.meta.skillUpgrade.costStep, 0, 1000000);
    }
    if (!data.heroLeveling) data.heroLeveling = {};
    data.heroLeveling.maxLevel = readInt("progression", "heroMaxLevel", data.heroLeveling.maxLevel || 10, 1, 100);
    data.heroLeveling.xpBase = readNumber("progression", "heroXpBase", data.heroLeveling.xpBase || 70, 1, 1000000);
    data.heroLeveling.xpStep = readNumber("progression", "heroXpStep", data.heroLeveling.xpStep || 45, 0, 1000000);
    data.heroLeveling.hpPerLevel = readNumber("progression", "heroHpPerLevel", data.heroLeveling.hpPerLevel || 0.14, 0, 20);
    data.heroLeveling.dmgPerLevel = readNumber("progression", "heroDmgPerLevel", data.heroLeveling.dmgPerLevel || 0.1, 0, 20);

    const talentItems = indexById(readArray("progression", "talents"));
    const talents = (data.meta && data.meta.talents) || [];
    for (let i = 0; i < talents.length; i += 1) {
        const node = talents[i];
        const item = talentItems[node.id];
        if (!item) continue;
        node.name = itemString(item, "name", node.name);
        node.maxLevel = itemInt(item, "maxLevel", node.maxLevel || 1, 1, 100);
        node.costBase = itemInt(item, "costBase", node.costBase || 0, 0, 1000000);
        node.costStep = itemInt(item, "costStep", node.costStep || 0, 0, 1000000);
        const effect = Object.assign({}, node.effect || {});
        applyEffectFields(item, effect, [
            "incomeMul",
            "buildSpeed",
            "baseHp",
            "unitHp",
            "unitDmg",
            "heroHp",
            "heroDmg",
            "towerDmg",
            "spawnSpeed",
            "startGold",
            "currencyMul",
        ]);
        node.effect = effect;
    }
}

function applyEffectFields(item, effect, fields) {
    for (let i = 0; i < fields.length; i += 1) {
        const field = fields[i];
        if (!itemHas(item, field)) continue;
        const value = itemNumber(item, field, effect[field] || 0, -100, 10000);
        if (value === 0) delete effect[field];
        else effect[field] = value;
    }
}

function scaleCampaignLevels(campaign) {
    if (!campaign || !Array.isArray(campaign.levels)) return;
    const hpMul = readNumber("campaign", "campaignEnemyHpMul", 1, 0.05, 50);
    const dmgMul = readNumber("campaign", "campaignEnemyDmgMul", 1, 0.05, 50);
    const baseHpMul = readNumber("campaign", "campaignEnemyBaseHpMul", 1, 0.05, 50);
    const incomeMul = readNumber("campaign", "campaignEnemyIncomeMul", 1, 0.05, 50);
    const buildMul = readNumber("campaign", "campaignEnemyBuildMul", 1, 0.05, 50);
    const rewardMul = readNumber("campaign", "campaignRewardMul", 1, 0, 50);
    for (let i = 0; i < campaign.levels.length; i += 1) {
        const level = campaign.levels[i];
        if (!level || !level.enemy) continue;
        if (level.enemy.hpMul != null) level.enemy.hpMul = Math.round(level.enemy.hpMul * hpMul * 1000) / 1000;
        if (level.enemy.dmgMul != null) level.enemy.dmgMul = Math.round(level.enemy.dmgMul * dmgMul * 1000) / 1000;
        if (level.enemy.baseHpMul != null) level.enemy.baseHpMul = Math.round(level.enemy.baseHpMul * baseHpMul * 1000) / 1000;
        if (level.enemy.incomeMul != null) level.enemy.incomeMul = Math.round(level.enemy.incomeMul * incomeMul * 1000) / 1000;
        if (level.enemy.buildMul != null) level.enemy.buildMul = Math.round(level.enemy.buildMul * buildMul * 1000) / 1000;
        if (level.reward) {
            if (level.reward.currency != null) level.reward.currency = Math.max(0, Math.round(level.reward.currency * rewardMul));
            if (level.reward.firstClear != null) level.reward.firstClear = Math.max(0, Math.round(level.reward.firstClear * rewardMul));
        }
    }
    const endless = campaign.endless;
    if (endless) {
        if (endless.base) {
            endless.base.hpMul = readNumber("campaign", "endlessBaseHpMul", endless.base.hpMul || 1, 0.05, 50);
            endless.base.dmgMul = readNumber("campaign", "endlessBaseDmgMul", endless.base.dmgMul || 1, 0.05, 50);
            endless.base.baseHpMul = readNumber("campaign", "endlessBaseBaseHpMul", endless.base.baseHpMul || 1, 0.05, 50);
            endless.base.incomeMul = readNumber("campaign", "endlessBaseIncomeMul", endless.base.incomeMul || 1, 0.05, 50);
            endless.base.buildMul = readNumber("campaign", "endlessBaseBuildMul", endless.base.buildMul || 1, 0.05, 50);
            endless.base.maxBuildings = readInt("campaign", "endlessBaseMaxBuildings", endless.base.maxBuildings || 16, 1, 100);
            endless.base.thinkMin = readNumber("campaign", "endlessBaseThinkMin", endless.base.thinkMin || 1.3, 0.2, 60);
            endless.base.thinkMax = readNumber("campaign", "endlessBaseThinkMax", endless.base.thinkMax || 1.8, 0.2, 60);
        }
        if (endless.perLevel) {
            endless.perLevel.hpMul = readNumber("campaign", "endlessHpPerLevel", endless.perLevel.hpMul || 0, 0, 10);
            endless.perLevel.dmgMul = readNumber("campaign", "endlessDmgPerLevel", endless.perLevel.dmgMul || 0, 0, 10);
            endless.perLevel.baseHpMul = readNumber("campaign", "endlessBaseHpPerLevel", endless.perLevel.baseHpMul || 0, 0, 10);
            endless.perLevel.incomeMul = readNumber("campaign", "endlessIncomePerLevel", endless.perLevel.incomeMul || 0, 0, 10);
            endless.perLevel.thinkMin = readNumber("campaign", "endlessThinkPerLevel", endless.perLevel.thinkMin || 0, -1, 1);
            endless.perLevel.thinkMax = readNumber("campaign", "endlessThinkPerLevel", endless.perLevel.thinkMax || 0, -1, 1);
            endless.perLevel.buildMul = readNumber("campaign", "endlessBuildPerLevel", endless.perLevel.buildMul || 0, -1, 1);
            endless.perLevel.maxBuildings = readNumber("campaign", "endlessMaxBuildingsPerLevel", endless.perLevel.maxBuildings || 0, 0, 10);
        }
        endless.minMechanics = readInt("campaign", "endlessMinMechanics", endless.minMechanics != null ? endless.minMechanics : 2, 0, 10);
        endless.maxMechanics = readInt("campaign", "endlessMaxMechanics", endless.maxMechanics != null ? endless.maxMechanics : 4, 0, 10);
        if (endless.maxMechanics < endless.minMechanics) endless.maxMechanics = endless.minMechanics;
        endless.oneMoreMechanicEvery = readInt("campaign", "endlessOneMoreMechanicEvery", endless.oneMoreMechanicEvery || 5, 1, 100);
        endless.rewardBase = readInt("campaign", "endlessRewardBase", endless.rewardBase || 150, 0, 1000000);
        endless.rewardPerLevel = readInt("campaign", "endlessRewardPerLevel", endless.rewardPerLevel || 20, 0, 1000000);
    }
}

function applyCampaignBuffs(campaign) {
    const buffs = (campaign && campaign.buffs) || [];
    const items = indexById(readArray("campaign", "buffs"));
    for (let i = 0; i < buffs.length; i += 1) {
        const buff = buffs[i];
        const item = items[buff.id];
        if (!item) continue;
        buff.name = itemString(item, "name", buff.name);
        const effect = Object.assign({}, buff.effect || {});
        applyEffectFields(item, effect, [
            "incomeMul",
            "buildSpeed",
            "baseHp",
            "unitHp",
            "unitDmg",
            "heroHp",
            "heroDmg",
            "towerDmg",
            "spawnSpeed",
            "startGold",
            "currencyMul",
        ]);
        buff.effect = effect;
    }
}

function applyMaps(data) {
    if (!Array.isArray(data.maps)) return;
    for (let i = 0; i < data.maps.length; i += 1) {
        const map = data.maps[i];
        if (!map || !map.bases) continue;
        if (map.bases.player && map.bases.player.hp != null) {
            map.bases.player.hp = Math.max(1, Math.round(map.bases.player.hp * ECONOMY.playerCastleHpMul));
        }
        if (map.bases.enemy && map.bases.enemy.hp != null) {
            map.bases.enemy.hp = Math.max(1, Math.round(map.bases.enemy.hp * ECONOMY.enemyCastleHpMul));
        }
    }
}

/**
 * 把配置值覆盖到 public/data 加载出的运行时数据上。
 * 不修改原始 JSON 文件；缺失字段保留项目数据中的原值。
 */
export function applyBalanceToGameData(data) {
    if (!data || data.__balanceApplied) return data;
    data.__balanceApplied = true;

    data.handSize = ECONOMY.handSize;
    data.startGold = ECONOMY.startGold;
    data.baseIncomePerSec = ECONOMY.baseIncomePerSec;

    applyUnits(data, readArray("units", "roster"));
    applyBuildings(data, readArray("buildings", "list"));
    applyHeroes(data, readArray("heroes", "list"));
    applyProgression(data);
    applyCampaignBuffs(data.campaign);
    scaleCampaignLevels(data.campaign);
    applyMaps(data);
    return data;
}
