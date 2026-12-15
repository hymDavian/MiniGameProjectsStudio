/**
 * 主线推进关卡包：优先读取 campaign.json 的固定关卡，
 * 配置用尽后按最后一关的数值与机制池程序化生成无尽关卡。
 */

function randomInt(max) {
    return Math.floor(Math.random() * max);
}

function seededRandom(seed) {
    let state = (Math.floor(seed) || 1) >>> 0;
    return function () {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function pickOne(list, rng) {
    if (!list || !list.length) return null;
    const random = rng || Math.random;
    return list[Math.floor(random() * list.length)];
}

function pickDistinct(list, count, rng) {
    const pool = (list || []).slice();
    const picked = [];
    const random = rng || Math.random;
    while (pool.length && picked.length < count) {
        const index = Math.floor(random() * pool.length);
        picked.push(pool[index]);
        pool.splice(index, 1);
    }
    return picked;
}

function normalizeEnemy(enemy) {
    const source = enemy || {};
    let thinkMin = typeof source.thinkMin === "number" ? source.thinkMin : 2;
    let thinkMax = typeof source.thinkMax === "number" ? source.thinkMax : 3;
    if (thinkMax < thinkMin) {
        const tmp = thinkMax;
        thinkMax = thinkMin;
        thinkMin = tmp;
    }
    return {
        hpMul: typeof source.hpMul === "number" ? source.hpMul : 1,
        dmgMul: typeof source.dmgMul === "number" ? source.dmgMul : 1,
        baseHpMul: typeof source.baseHpMul === "number" ? source.baseHpMul : 1,
        incomeMul: typeof source.incomeMul === "number" ? source.incomeMul : 1,
        thinkMin: Math.max(0.6, thinkMin),
        thinkMax: Math.max(0.8, thinkMax),
        buildMul: typeof source.buildMul === "number" ? source.buildMul : 1,
        maxBuildings: Math.max(3, Math.round(typeof source.maxBuildings === "number" ? source.maxBuildings : 9)),
        mechanics: Array.isArray(source.mechanics) ? source.mechanics.slice() : [],
    };
}

function normalizeObjective(source) {
    if (!source || typeof source !== "object") return null;
    const type = source.type;
    if (type === "survive") {
        return { type: "survive", durationSec: Math.max(20, Number(source.durationSec) || 180) };
    }
    if (type === "raze") {
        return {
            type: "raze",
            count: Math.max(1, Math.round(Number(source.count) || 6)),
            timeLimitSec: Math.max(30, Number(source.timeLimitSec) || 240),
        };
    }
    if (type === "escort") {
        return { type: "escort", timeLimitSec: Math.max(30, Number(source.timeLimitSec) || 300) };
    }
    return null;
}

/** 目标的一句话描述，供关卡预览、战斗 HUD 与结算复用。 */
export function objectiveText(objective) {
    if (!objective) return "";
    if (objective.type === "survive") return "坚守 " + Math.round(objective.durationSec) + " 秒";
    if (objective.type === "raze") {
        return Math.round(objective.timeLimitSec) + " 秒内拆毁 " + objective.count + " 座敌方建筑";
    }
    if (objective.type === "escort") {
        return "护送英雄抵达敌方城堡（限时 " + Math.round(objective.timeLimitSec) + " 秒）";
    }
    return "拆毁敌方城堡";
}

function baseLevel(campaign, def) {
    return {
        level: def.level,
        stage: def.stage || Math.ceil(def.level / (campaign.stageSize || 5)),
        title: def.title || "第 " + def.level + " 关",
        subtitle: def.subtitle || "",
        enemyRaceId: def.enemyRace,
        mapId: def.mapId,
        objective: normalizeObjective(def.objective),
        enemy: normalizeEnemy(def.enemy),
        reward: {
            currency: def.reward && def.reward.currency != null ? def.reward.currency : 60,
            firstClear: def.reward && def.reward.firstClear != null ? def.reward.firstClear : 0,
        },
        endless: false,
    };
}

export function stageOf(level, stageSize) {
    const size = Math.max(1, stageSize || 5);
    return Math.ceil(Math.max(1, level) / size);
}

export function resolveCampaignLevel(campaign, level) {
    const conf = campaign || {};
    const levels = conf.levels || [];
    const lv = Math.max(1, Math.floor(level || 1));
    for (let i = 0; i < levels.length; i += 1) {
        if (Math.floor(levels[i].level) === lv) return baseLevel(conf, levels[i]);
    }
    const endless = conf.endless || {};
    const startLevel = Math.max(1, Math.floor(endless.startLevel || (levels.length + 1)));
    const over = Math.max(0, lv - startLevel);
    const base = endless.base || {};
    const per = endless.perLevel || {};
    const step = function (value, delta) {
        const start = typeof base[value] === "number" ? base[value] : (typeof per[value] === "number" ? 0 : 0);
        return start + (typeof per[value] === "number" ? per[value] * over : 0);
    };
    const enemy = {
        hpMul: Math.max(0.5, step("hpMul", 0)),
        dmgMul: Math.max(0.5, step("dmgMul", 0)),
        baseHpMul: Math.max(0.5, step("baseHpMul", 0)),
        incomeMul: Math.max(0.5, step("incomeMul", 0)),
        thinkMin: Math.max(0.7, step("thinkMin", 0)),
        thinkMax: Math.max(0.9, step("thinkMax", 0)),
        buildMul: Math.max(0.45, step("buildMul", 0)),
        maxBuildings: Math.min(24, Math.round(step("maxBuildings", 0))),
        mechanics: [],
    };
    const racePool = (endless.races || []).slice();
    const mapPool = (endless.maps || []).slice();
    const mechanicPool = (endless.mechanics || []).slice();
    const minMechanics = Math.max(0, Math.floor(endless.minMechanics != null ? endless.minMechanics : 2));
    const maxMechanics = Math.max(minMechanics, Math.floor(endless.maxMechanics != null ? endless.maxMechanics : 4));
    const every = Math.max(1, Math.floor(endless.oneMoreMechanicEvery || 5));
    const count = Math.min(maxMechanics, minMechanics + Math.floor(over / every));
    const rng = seededRandom(lv * 7919 + 17);
    enemy.mechanics = pickDistinct(mechanicPool, count, rng);
    const enemyRaceId = pickOne(racePool, rng) || "orc";
    const mapId = pickOne(mapPool, rng) || "emerald_pass";
    return {
        level: lv,
        stage: stageOf(lv, conf.stageSize),
        title: "无尽 · 第 " + lv + " 关",
        subtitle: "关卡包已用尽，战场按最终难度重新组合",
        enemyRaceId: enemyRaceId,
        mapId: mapId,
        enemy: normalizeEnemy(enemy),
        reward: {
            currency: Math.round((endless.rewardBase || 150) + Math.max(0, lv - startLevel) * (endless.rewardPerLevel || 20)),
            firstClear: 0,
        },
        endless: true,
    };
}

export function getMechanicDef(campaign, id) {
    const list = (campaign && campaign.mechanics) || [];
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return list[i];
    }
    return null;
}

export function getMechanicDefs(campaign, ids) {
    const result = [];
    const list = ids || [];
    for (let i = 0; i < list.length; i += 1) {
        const def = getMechanicDef(campaign, list[i]);
        if (def) result.push(def);
    }
    return result;
}

export function getBuffDef(campaign, id) {
    const list = (campaign && campaign.buffs) || [];
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return list[i];
    }
    return null;
}

export function getBuffDefs(campaign, ids) {
    const result = [];
    const list = ids || [];
    for (let i = 0; i < list.length; i += 1) {
        const def = getBuffDef(campaign, list[i]);
        if (def) result.push(def);
    }
    return result;
}

export function rollBuffChoices(campaign, count) {
    const pool = (campaign && campaign.buffs) || [];
    const amount = Math.max(1, Math.floor(count || 4));
    return pickDistinct(pool, Math.min(amount, pool.length));
}
